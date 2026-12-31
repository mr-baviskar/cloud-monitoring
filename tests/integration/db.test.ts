import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  incidents,
  monitoringChecks,
  monitors,
  notificationChannels,
  users,
} from "../../src/server/db/schema";
import { getMonitorSummary, listMonitorViews } from "../../src/server/monitors";
import { createTestDatabase, seedMonitor, seedUser, type TestDatabase } from "../helpers/db";

let ctx: TestDatabase;

beforeEach(async () => {
  ctx = await createTestDatabase();
});

afterEach(async () => {
  await ctx.close();
});

let checkSeq = 0;

async function recordCheck(
  monitorId: string,
  status: "up" | "degraded" | "down",
  latencyMs: number | null,
) {
  // Real checks for one monitor never overlap, so `checked_at` is always
  // distinct. Assign explicit, strictly increasing timestamps so "latest check"
  // is deterministic instead of relying on millisecond resolution.
  const checkedAt = new Date(Date.now() - 60_000 + checkSeq * 1_000);
  checkSeq += 1;
  await ctx.db.insert(monitoringChecks).values({
    monitorId,
    status,
    latencyMs,
    statusCode: status === "down" ? 500 : 200,
    checkedAt,
  });
}

describe("monitor views (real PostgreSQL via PGlite)", () => {
  it("reports an empty state for a user with no monitors", async () => {
    const user = await seedUser(ctx.db);
    const views = await listMonitorViews(ctx.db, user.id);
    expect(views).toEqual([]);
  });

  it("marks a freshly created monitor as 'pending' with no checks", async () => {
    const user = await seedUser(ctx.db);
    await seedMonitor(ctx.db, user.id, { name: "API", targetUrl: "https://example.com/" });

    const [view] = await listMonitorViews(ctx.db, user.id);
    expect(view.status).toBe("pending");
    expect(view.lastCheck).toBeNull();
    expect(view.lastCheckedAt).toBeNull();
    expect(view.uptime24h).toBeNull();
    expect(view.openIncident).toBeNull();
  });

  it("uses the latest check for status and computes 24h uptime", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);

    await recordCheck(monitor.id, "up", 120);
    await recordCheck(monitor.id, "up", 140);
    await recordCheck(monitor.id, "down", null);

    const [view] = await listMonitorViews(ctx.db, user.id);
    expect(view.status).toBe("down");
    expect(view.lastCheck?.latencyMs).toBeNull();
    // 2 of 3 checks reached the service.
    expect(view.uptime24h).toBeCloseTo(2 / 3, 5);
    expect(view.nextCheckAt).not.toBeNull();
  });

  it("reports a paused monitor without a next-check time", async () => {
    const user = await seedUser(ctx.db);
    await seedMonitor(ctx.db, user.id, { enabled: false });
    const [view] = await listMonitorViews(ctx.db, user.id);
    expect(view.status).toBe("paused");
    expect(view.nextCheckAt).toBeNull();
  });

  it("attaches the open incident to its monitor", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await ctx.db.insert(incidents).values({
      monitorId: monitor.id,
      cause: "Server error (HTTP 500)",
      status: "open",
    });
    const [view] = await listMonitorViews(ctx.db, user.id);
    expect(view.openIncident?.cause).toBe("Server error (HTTP 500)");
    expect(view.openIncident?.status).toBe("open");
  });

  it("never lists another user's monitors", async () => {
    const alice = await seedUser(ctx.db, { email: "alice@example.com" });
    const bob = await seedUser(ctx.db, { email: "bob@example.com" });
    await seedMonitor(ctx.db, alice.id, { name: "Alice monitor" });
    expect(await listMonitorViews(ctx.db, bob.id)).toEqual([]);
  });
});

describe("getMonitorSummary statistics", () => {
  it("computes real uptime, average latency and percentiles", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);

    await recordCheck(monitor.id, "up", 100);
    await recordCheck(monitor.id, "up", 200);
    await recordCheck(monitor.id, "degraded", 300);
    await recordCheck(monitor.id, "down", null);

    const summary = await getMonitorSummary(ctx.db, monitor.id);
    expect(summary.total).toBe(4);
    expect(summary.up).toBe(2);
    expect(summary.degraded).toBe(1);
    expect(summary.down).toBe(1);
    expect(summary.uptimeRatio).toBeCloseTo(0.75, 5);
    expect(summary.avgLatency).toBeCloseTo(200, 5);
    expect(summary.p50).toBeCloseTo(200, 5);
    expect(summary.minLatency).toBe(100);
    expect(summary.maxLatency).toBe(300);
  });

  it("returns NaN metrics when there are no checks", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    const summary = await getMonitorSummary(ctx.db, monitor.id);
    expect(summary.total).toBe(0);
    expect(Number.isNaN(summary.uptimeRatio)).toBe(true);
    expect(Number.isNaN(summary.avgLatency)).toBe(true);
  });
});

describe("schema integrity", () => {
  it("enforces at most one open incident per monitor", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await ctx.db.insert(incidents).values({ monitorId: monitor.id, cause: "first", status: "open" });
    await expect(
      ctx.db.insert(incidents).values({ monitorId: monitor.id, cause: "second", status: "open" }),
    ).rejects.toThrow();
  });

  it("allows a new incident after the previous one was resolved", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await ctx.db
      .insert(incidents)
      .values({ monitorId: monitor.id, cause: "first", status: "resolved", resolvedAt: new Date() });
    await ctx.db.insert(incidents).values({ monitorId: monitor.id, cause: "second", status: "open" });
    const rows = await ctx.db.select().from(incidents).where(eq(incidents.monitorId, monitor.id));
    expect(rows).toHaveLength(2);
  });

  it("cascades deletes from monitors to checks and incidents", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await recordCheck(monitor.id, "up", 50);
    await ctx.db.insert(incidents).values({ monitorId: monitor.id, cause: "x", status: "open" });
    // Channels belong to the *user*, so removing a monitor must not remove them.
    await ctx.db.insert(notificationChannels).values({
      userId: user.id,
      type: "discord",
      label: "ops",
      configuration: "v1:iv:tag:ct",
    });

    await ctx.db.delete(monitors).where(and(eq(monitors.id, monitor.id), eq(monitors.userId, user.id)));

    expect(await ctx.db.select().from(monitoringChecks)).toHaveLength(0);
    expect(await ctx.db.select().from(incidents)).toHaveLength(0);
    expect(await ctx.db.select().from(notificationChannels)).toHaveLength(1);
  });

  it("cascades deletes from users to their channels", async () => {
    const user = await seedUser(ctx.db);
    await ctx.db.insert(notificationChannels).values({
      userId: user.id,
      type: "slack",
      label: "ops",
      configuration: "v1:iv:tag:ct",
    });
    await ctx.db.delete(users).where(eq(users.id, user.id));
    expect(await ctx.db.select().from(notificationChannels)).toHaveLength(0);
  });

  it("rejects duplicate emails case-insensitively", async () => {
    await seedUser(ctx.db, { email: "dup@example.com" });
    await expect(seedUser(ctx.db, { email: "DUP@example.com" })).rejects.toThrow();
  });
});
