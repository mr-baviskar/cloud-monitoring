import type { AddressInfo } from "node:net";
import http from "node:http";

import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { incidents, monitoringChecks } from "../../src/server/db/schema";
import { runMonitorCheck } from "../../src/server/monitor-engine";
import { createTestDatabase, seedMonitor, seedUser, type TestDatabase } from "../helpers/db";

let ctx: TestDatabase;
let server: http.Server;
let port: number;
let requests = 0;

beforeAll(async () => {
  server = http.createServer((_req, res) => {
    requests += 1;
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(async () => {
  ctx = await createTestDatabase();
  requests = 0;
});

afterEach(async () => {
  await ctx.close();
});

describe("runMonitorCheck with the real probe", () => {
  it("records an honest failure for a private target and never touches the network", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, {
      targetUrl: `http://127.0.0.1:${port}/`,
      failureThreshold: 5,
      sslMonitoringEnabled: false,
    });

    const result = await runMonitorCheck(ctx.db, monitor);

    expect(result.status).toBe("down");
    expect(result.check.statusCode).toBeNull();
    expect(result.check.errorMessage).toMatch(/private|reserved/i);
    // The SSRF guard stopped the request before it reached the socket.
    expect(requests).toBe(0);

    const stored = await ctx.db
      .select()
      .from(monitoringChecks)
      .where(eq(monitoringChecks.monitorId, monitor.id));
    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe("down");
  });

  it("opens an incident once consecutive real failures reach the threshold", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, {
      targetUrl: `http://10.0.0.1/`,
      failureThreshold: 3,
      recoveryThreshold: 2,
      sslMonitoringEnabled: false,
    });

    let incidentOpened = null;
    for (let i = 0; i < 3; i += 1) {
      const result = await runMonitorCheck(ctx.db, monitor);
      expect(result.status).toBe("down");
      incidentOpened = result.incidentOpened;
    }

    expect(incidentOpened).not.toBeNull();
    const rows = await ctx.db.select().from(incidents).where(eq(incidents.monitorId, monitor.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("open");
    expect(rows[0].resolvedAt).toBeNull();
  });

  it("stays healthy-grade open=false below the failure threshold", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, {
      targetUrl: `http://169.254.169.254/`,
      failureThreshold: 3,
      sslMonitoringEnabled: false,
    });
    const result = await runMonitorCheck(ctx.db, monitor);
    expect(result.status).toBe("down");
    expect(result.incidentOpened).toBeNull();
    expect(await ctx.db.select().from(incidents)).toHaveLength(0);
  });
});
