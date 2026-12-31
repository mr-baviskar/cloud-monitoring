import { sql } from "drizzle-orm";

import { jsonOk, route } from "@/server/api";
import { getDb, isDbConfigured } from "@/server/db/client";
import { monitoringChecks } from "@/server/db/schema";
import { env } from "@/server/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Liveness/readiness probe. Reports database reachability and how recently a
 * real check was recorded, so an operator can see whether the worker is alive.
 * Never returns secrets.
 */
export const GET = route(async () => {
  const database: { configured: boolean; reachable: boolean; error: string | null } = {
    configured: isDbConfigured(),
    reachable: false,
    error: null,
  };
  let lastCheckAt: string | null = null;
  let secondsSinceLastCheck: number | null = null;

  if (database.configured) {
    try {
      const db = getDb();
      await db.execute(sql`select 1`);
      database.reachable = true;
      const rows = await db
        .select({ at: sql<Date | string | null>`max(${monitoringChecks.checkedAt})` })
        .from(monitoringChecks);
      const raw = rows[0]?.at ?? null;
      if (raw) {
        const at = raw instanceof Date ? raw : new Date(raw);
        lastCheckAt = at.toISOString();
        secondsSinceLastCheck = Math.round((Date.now() - at.getTime()) / 1000);
      }
    } catch (cause) {
      // Log the real error server-side; never return it (it can contain
      // connection strings/hostnames).
      console.error(
        `[health] database check failed — ${cause instanceof Error ? cause.message : String(cause)}`,
      );
      database.error = "Database unavailable";
    }
  }

  const status: "ok" | "degraded" | "unconfigured" = !database.configured
    ? "unconfigured"
    : database.reachable
      ? "ok"
      : "degraded";

  return jsonOk({
    status,
    time: new Date().toISOString(),
    database,
    worker: {
      region: env.workerRegion,
      pollIntervalMs: env.workerPollIntervalMs,
      lastCheckAt,
      secondsSinceLastCheck,
    },
  });
});
