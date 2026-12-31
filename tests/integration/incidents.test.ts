import { desc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { incidents, maintenanceWindows } from "../../src/server/db/schema";
import {
  applyIncidentTransition,
  getActiveIncident,
  isInMaintenance,
} from "../../src/server/incidents";
import { notifyIncidentOpened } from "../../src/server/notifications/service";
import { createTestDatabase, seedMonitor, seedUser, type TestDatabase } from "../helpers/db";
import type { CheckStatus } from "../../src/lib/types";

let ctx: TestDatabase;

beforeEach(async () => {
  ctx = await createTestDatabase();
});

afterEach(async () => {
  await ctx.close();
});

async function apply(
  monitor: Awaited<ReturnType<typeof seedMonitor>>,
  recentStatuses: CheckStatus[],
  latest: { statusCode: number | null; errorMessage: string | null; errorKind?: string } = {
    statusCode: 500,
    errorMessage: "Server error",
    errorKind: "http",
  },
) {
  return applyIncidentTransition({ db: ctx.db, monitor, recentStatuses, latest });
}

describe("incident lifecycle (real DB transitions)", () => {
  it("opens an incident only after the configured consecutive failures", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, { failureThreshold: 3, recoveryThreshold: 2 });

    let result = await apply(monitor, ["down"]);
    expect(result.opened).toBeNull();
    result = await apply(monitor, ["down", "down"]);
    expect(result.opened).toBeNull();

    result = await apply(monitor, ["down", "down", "down"]);
    expect(result.opened).not.toBeNull();
    expect(result.opened?.status).toBe("open");
    expect(result.opened?.cause).toContain("500");
    expect(await getActiveIncident(ctx.db, monitor.id)).not.toBeNull();
  });

  it("does not create a duplicate incident while one is open", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, { failureThreshold: 1, recoveryThreshold: 2 });

    const first = await apply(monitor, ["down"]);
    expect(first.opened).not.toBeNull();
    const second = await apply(monitor, ["down", "down"]);
    expect(second.opened).toBeNull();

    const all = await ctx.db.select().from(incidents).where(eq(incidents.monitorId, monitor.id));
    expect(all).toHaveLength(1);
  });

  it("resolves an incident after the configured consecutive successes and records duration", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, { failureThreshold: 1, recoveryThreshold: 2 });

    await apply(monitor, ["down"]);
    const open = await getActiveIncident(ctx.db, monitor.id);
    expect(open).not.toBeNull();

    // Back-date the incident so a non-zero duration can be observed.
    const startedAt = new Date(Date.now() - 90_000);
    await ctx.db.update(incidents).set({ startedAt }).where(eq(incidents.id, open!.id));

    let result = await apply(monitor, ["down", "up"], { statusCode: 200, errorMessage: null });
    expect(result.resolved).toBeNull();

    result = await apply(monitor, ["down", "up", "up"], { statusCode: 200, errorMessage: null });
    expect(result.resolved).not.toBeNull();
    expect(result.resolved?.status).toBe("resolved");
    expect(result.resolved?.durationSeconds).toBeGreaterThanOrEqual(85);
    expect(await getActiveIncident(ctx.db, monitor.id)).toBeNull();
  });

  it("treats 'degraded' as a success for recovery purposes", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, { failureThreshold: 1, recoveryThreshold: 1 });
    await apply(monitor, ["down"]);
    const result = await apply(monitor, ["down", "degraded"], { statusCode: 200, errorMessage: null });
    expect(result.transition.action).toBe("resolve");
  });

  it("suppresses alerts (but keeps the incident) during a maintenance window", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id, { failureThreshold: 1, recoveryThreshold: 1 });
    await ctx.db.insert(maintenanceWindows).values({
      monitorId: monitor.id,
      startTime: new Date(Date.now() - 60_000),
      endTime: new Date(Date.now() + 60_000),
      description: "deploy",
    });

    expect(await isInMaintenance(ctx.db, monitor.id)).toBe(true);

    const result = await apply(monitor, ["down"]);
    expect(result.duringMaintenance).toBe(true);
    expect(result.opened?.duringMaintenance).toBe(true);

    // The incident is still recorded...
    const rows = await ctx.db
      .select()
      .from(incidents)
      .where(eq(incidents.monitorId, monitor.id))
      .orderBy(desc(incidents.startedAt));
    expect(rows).toHaveLength(1);
    // ...but no notifications are dispatched for it.
    const dispatched = await notifyIncidentOpened(ctx.db, monitor, rows[0], {
      statusCode: 500,
      latencyMs: null,
      cause: rows[0].cause,
    });
    expect(dispatched).toEqual([]);
  });

  it("does not consider time outside the window as maintenance", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await ctx.db.insert(maintenanceWindows).values({
      monitorId: monitor.id,
      startTime: new Date(Date.now() + 3_600_000),
      endTime: new Date(Date.now() + 7_200_000),
    });
    expect(await isInMaintenance(ctx.db, monitor.id)).toBe(false);
  });
});
