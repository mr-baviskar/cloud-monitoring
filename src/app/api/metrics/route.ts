import { isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { jsonError, route } from "@/server/api";
import { safeEqual } from "@/server/crypto";
import { getDb, isDbConfigured } from "@/server/db/client";
import { incidents, monitors } from "@/server/db/schema";
import { env } from "@/server/env";
import { activeIncidents, monitorsTotal, registry } from "@/server/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Prometheus scrape endpoint. When `PROMETHEUS_METRICS_TOKEN` is set the request
 * must present `Authorization: Bearer <token>`. Gauge values that describe
 * current state (monitor counts, active incidents) are refreshed from the
 * database on each scrape so they are never stale.
 */
export const GET = route(async (request: Request) => {
  const token = env.metricsToken;
  if (token) {
    const auth = request.headers.get("authorization") ?? "";
    if (!safeEqual(auth, `Bearer ${token}`)) {
      return jsonError(401, "Unauthorized");
    }
  }

  if (isDbConfigured()) {
    try {
      const db = getDb();
      const [monitorCounts, incidentCounts] = await Promise.all([
        db
          .select({
            total: sql<number>`count(*)::int`,
            enabled: sql<number>`count(*) filter (where ${monitors.enabled})::int`,
          })
          .from(monitors),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(incidents)
          .where(isNull(incidents.resolvedAt)),
      ]);
      const total = monitorCounts[0]?.total ?? 0;
      const enabled = monitorCounts[0]?.enabled ?? 0;
      monitorsTotal.set({ state: "enabled" }, enabled);
      monitorsTotal.set({ state: "disabled" }, total - enabled);
      activeIncidents.set(incidentCounts[0]?.count ?? 0);
    } catch {
      // A scrape should still succeed if the DB is momentarily unavailable.
    }
  }

  const body = await registry.metrics();
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": registry.contentType,
      "Cache-Control": "no-store",
    },
  });
});
