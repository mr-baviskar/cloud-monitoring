import type { AddressInfo } from "node:net";
import http from "node:http";

import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { incidents, monitoringChecks, notificationEvents } from "../../src/server/db/schema";
import { runMonitorCheck } from "../../src/server/monitor-engine";
import { createChannel } from "../../src/server/notifications/service";
import { probeUrl, type ProbeResult } from "../../src/server/http/probe";
import { createTestDatabase, seedMonitor, seedUser, type TestDatabase } from "../helpers/db";

/**
 * Network boundary is stubbed here so the incident state machine, persistence
 * and notification pipeline can be driven deterministically. Everything below
 * the probe (DB writes, transitions, real webhook delivery) is genuine — the
 * real network path is covered by engine-real.test.ts and the SSRF suite.
 */
vi.mock("../../src/server/http/probe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/server/http/probe")>();
  return { ...actual, probeUrl: vi.fn() };
});

const mockedProbe = vi.mocked(probeUrl);

let ctx: TestDatabase;
let server: http.Server;
let port: number;
let webhookHits = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    webhookHits += 1;
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(async () => {
  ctx = await createTestDatabase();
  webhookHits = 0;
  mockedProbe.mockReset();
});

afterEach(async () => {
  await ctx.close();
});

function probeResult(overrides: Partial<ProbeResult>): ProbeResult {
  const now = Date.now();
  return {
    reachable: true,
    statusCode: 200,
    latencyMs: 42,
    responseSize: 128,
    finalUrl: "https://example.com/",
    redirectCount: 0,
    resolvedIps: ["93.184.216.34"],
    dnsLookupMs: 5,
    contentType: "text/html",
    server: null,
    errorKind: "none",
    errorMessage: null,
    checkedAt: now,
    ...overrides,
  };
}

describe("monitor engine flow (probe stubbed, DB + incidents + notifications real)", () => {
  it("records checks and opens then resolves an incident across real transitions", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, {
      targetUrl: "https://example.com/",
      failureThreshold: 1,
      recoveryThreshold: 1,
      sslMonitoringEnabled: false,
    });
    await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Ops",
      enabled: true,
      config: { webhookUrl: `http://127.0.0.1:${port}/hook` },
    });

    // 1) A real (stubbed-network) failure opens an incident and notifies.
    mockedProbe.mockResolvedValueOnce(
      probeResult({ reachable: false, statusCode: null, latencyMs: 30, errorKind: "tcp", errorMessage: "connect ECONNREFUSED" }),
    );
    const down = await runMonitorCheck(ctx.db, monitor);
    expect(down.status).toBe("down");
    expect(down.incidentOpened).not.toBeNull();
    expect(down.notifications).toHaveLength(1);
    expect(down.notifications[0].ok).toBe(true);
    expect(down.notifications[0].eventType).toBe("monitor_down");
    expect(webhookHits).toBe(1);

    // 2) A successful check resolves the incident and notifies recovery.
    mockedProbe.mockResolvedValueOnce(probeResult({ latencyMs: 55 }));
    const up = await runMonitorCheck(ctx.db, monitor);
    expect(up.status).toBe("up");
    expect(up.incidentResolved).not.toBeNull();
    expect(up.notifications.some((n) => n.eventType === "monitor_recovered")).toBe(true);
    expect(webhookHits).toBe(2);

    // Both checks persisted, in order.
    const checks = await ctx.db
      .select()
      .from(monitoringChecks)
      .where(eq(monitoringChecks.monitorId, monitor.id));
    expect(checks).toHaveLength(2);

    // Exactly one incident, now resolved with a real duration.
    const incidentRows = await ctx.db.select().from(incidents).where(eq(incidents.monitorId, monitor.id));
    expect(incidentRows).toHaveLength(1);
    expect(incidentRows[0].status).toBe("resolved");
    expect(incidentRows[0].resolvedAt).not.toBeNull();
    expect(incidentRows[0].durationSeconds).toBeGreaterThanOrEqual(0);

    // Notification history recorded for both events.
    const events = await ctx.db.select().from(notificationEvents);
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.deliveryStatus === "delivered")).toBe(true);
  });

  it("classifies a slow-but-successful response as degraded when above the latency budget", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, {
      targetUrl: "https://example.com/",
      latencyThresholdMs: 100,
      sslMonitoringEnabled: false,
    });
    mockedProbe.mockResolvedValueOnce(probeResult({ latencyMs: 250 }));
    const result = await runMonitorCheck(ctx.db, monitor);
    expect(result.status).toBe("degraded");
    expect(result.incidentOpened).toBeNull();
  });
});
