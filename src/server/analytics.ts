import { and, desc, gte, inArray, isNotNull, sql } from "drizzle-orm";

import { bucketSecondsFor, resolveRange, type RangeKey } from "@/server/analytics-range";
import type { Db } from "@/server/db/client";
import { incidents, monitoringChecks } from "@/server/db/schema";
import { listMonitorViews, type MonitorView } from "@/server/monitors";

export interface AnalyticsSeriesPoint {
  /** Bucket start, epoch ms. */
  t: number;
  avgLatencyMs: number | null;
  checks: number;
  uptimeRatio: number;
}

export interface AnalyticsIncident {
  id: string;
  monitorId: string;
  monitorName: string;
  startedAt: string;
  resolvedAt: string | null;
  durationSeconds: number | null;
  cause: string;
  status: string;
}

export interface AnalyticsResult {
  range: RangeKey;
  rangeSeconds: number;
  bucketSeconds: number;
  from: string;
  overview: {
    total: number;
    operational: number;
    down: number;
    paused: number;
    pending: number;
    activeIncidents: number;
    resolvedIncidents: number;
    avgResponseMs: number | null;
    uptimeRatio: number | null;
  };
  distribution: { up: number; degraded: number; down: number };
  latency: {
    avg: number | null;
    min: number | null;
    max: number | null;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    samples: number;
  };
  series: AnalyticsSeriesPoint[];
  incidentTimeline: AnalyticsIncident[];
  monitors: MonitorView[];
}

function num(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Compute dashboard analytics from stored checks only. Empty windows produce
 * gaps rather than fabricated points, and every percentile is a real
 * `percentile_cont` aggregation over the stored rows.
 */
export async function computeAnalytics(
  db: Db,
  userId: string,
  options: { range?: string | null; monitorId?: string | null } = {},
): Promise<AnalyticsResult> {
  const rangeKey = (options.range ?? "24h") as RangeKey;
  const rangeSeconds = resolveRange(options.range);
  const bucketSeconds = bucketSecondsFor(rangeSeconds);
  const since = new Date(Date.now() - rangeSeconds * 1000);

  const allViews = await listMonitorViews(db, userId);
  const views = options.monitorId ? allViews.filter((m) => m.id === options.monitorId) : allViews;
  const monitorIds = views.map((m) => m.id);
  const nameById = new Map(views.map((m) => [m.id, m.name]));

  const emptyLatency = { avg: null, min: null, max: null, p50: null, p95: null, p99: null, samples: 0 };
  const baseOverview = {
    total: views.length,
    operational: views.filter((m) => m.status === "up" || m.status === "degraded").length,
    down: views.filter((m) => m.status === "down").length,
    paused: views.filter((m) => m.status === "paused").length,
    pending: views.filter((m) => m.status === "pending").length,
    activeIncidents: views.filter((m) => m.openIncident !== null).length,
    resolvedIncidents: 0,
    avgResponseMs: null as number | null,
    uptimeRatio: null as number | null,
  };

  if (monitorIds.length === 0) {
    return {
      range: rangeKey,
      rangeSeconds,
      bucketSeconds,
      from: since.toISOString(),
      overview: baseOverview,
      distribution: { up: 0, degraded: 0, down: 0 },
      latency: emptyLatency,
      series: [],
      incidentTimeline: [],
      monitors: views,
    };
  }

  const scope = and(
    inArray(monitoringChecks.monitorId, monitorIds),
    gte(monitoringChecks.checkedAt, since),
  );
  // `bucketSeconds` is an internally-derived, allow-listed integer, so it is
  // inlined as a literal. SELECT, GROUP BY and ORDER BY must use a byte-identical
  // expression for PostgreSQL to match them — a bound parameter would not.
  const bucketLiteral = sql.raw(String(bucketSeconds));
  const bucketExpr = sql<number>`floor(extract(epoch from ${monitoringChecks.checkedAt}) / ${bucketLiteral})::bigint`;

  const [distributionRows, latencyRows, seriesRows, incidentRows, resolvedRows] = await Promise.all([
    db
      .select({ status: monitoringChecks.status, count: sql<number>`count(*)::int` })
      .from(monitoringChecks)
      .where(scope)
      .groupBy(monitoringChecks.status),
    db
      .select({
        avg: sql<number | null>`avg(${monitoringChecks.latencyMs})`,
        min: sql<number | null>`min(${monitoringChecks.latencyMs})`,
        max: sql<number | null>`max(${monitoringChecks.latencyMs})`,
        p50: sql<number | null>`percentile_cont(0.5) within group (order by ${monitoringChecks.latencyMs})`,
        p95: sql<number | null>`percentile_cont(0.95) within group (order by ${monitoringChecks.latencyMs})`,
        p99: sql<number | null>`percentile_cont(0.99) within group (order by ${monitoringChecks.latencyMs})`,
        samples: sql<number>`count(${monitoringChecks.latencyMs})::int`,
      })
      .from(monitoringChecks)
      .where(scope),
    db
      .select({
        bucket: bucketExpr,
        checks: sql<number>`count(*)::int`,
        avgLatency: sql<number | null>`avg(${monitoringChecks.latencyMs})`,
        reached: sql<number>`count(*) filter (where ${monitoringChecks.status} <> 'down')::int`,
      })
      .from(monitoringChecks)
      .where(scope)
      .groupBy(bucketExpr)
      .orderBy(bucketExpr),
    db
      .select({
        id: incidents.id,
        monitorId: incidents.monitorId,
        startedAt: incidents.startedAt,
        resolvedAt: incidents.resolvedAt,
        durationSeconds: incidents.durationSeconds,
        cause: incidents.cause,
        status: incidents.status,
      })
      .from(incidents)
      .where(and(inArray(incidents.monitorId, monitorIds), gte(incidents.startedAt, since)))
      .orderBy(desc(incidents.startedAt))
      .limit(100),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(incidents)
      .where(
        and(
          inArray(incidents.monitorId, monitorIds),
          isNotNull(incidents.resolvedAt),
          gte(incidents.resolvedAt, since),
        ),
      ),
  ]);

  const distribution = { up: 0, degraded: 0, down: 0 };
  for (const row of distributionRows) distribution[row.status] = row.count;

  const latencyRow = latencyRows[0];
  const latency = {
    avg: num(latencyRow?.avg),
    min: num(latencyRow?.min),
    max: num(latencyRow?.max),
    p50: num(latencyRow?.p50),
    p95: num(latencyRow?.p95),
    p99: num(latencyRow?.p99),
    samples: latencyRow?.samples ?? 0,
  };

  const series: AnalyticsSeriesPoint[] = seriesRows.map((row) => {
    const checks = Number(row.checks);
    const reached = Number(row.reached);
    return {
      t: Number(row.bucket) * bucketSeconds * 1000,
      avgLatencyMs: num(row.avgLatency),
      checks,
      uptimeRatio: checks > 0 ? reached / checks : 0,
    };
  });

  const incidentTimeline: AnalyticsIncident[] = incidentRows.map((row) => ({
    id: row.id,
    monitorId: row.monitorId,
    monitorName: nameById.get(row.monitorId) ?? "Unknown monitor",
    startedAt: row.startedAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    durationSeconds: row.durationSeconds,
    cause: row.cause,
    status: row.status,
  }));

  const totalChecks = distribution.up + distribution.degraded + distribution.down;
  const reached = distribution.up + distribution.degraded;

  return {
    range: rangeKey,
    rangeSeconds,
    bucketSeconds,
    from: since.toISOString(),
    overview: {
      ...baseOverview,
      resolvedIncidents: resolvedRows[0]?.count ?? 0,
      avgResponseMs: latency.avg,
      uptimeRatio: totalChecks > 0 ? reached / totalChecks : null,
    },
    distribution,
    latency,
    series,
    incidentTimeline,
    monitors: views,
  };
}
