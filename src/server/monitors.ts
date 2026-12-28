import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";

import type { Db } from "@/server/db/client";
import { incidents, monitoringChecks, monitors, type Incident, type Monitor, type MonitoringCheck } from "@/server/db/schema";
import { nextCheckAt, summarizeChecks, type UptimeSummary } from "@/server/stats";
import type { CheckStatus } from "@/lib/types";

export type MonitorDisplayStatus = CheckStatus | "pending" | "paused";

export interface MonitorView {
  id: string;
  name: string;
  targetUrl: string;
  method: "GET" | "HEAD";
  expectedStatusCode: number;
  intervalSeconds: number;
  timeoutMs: number;
  latencyThresholdMs: number | null;
  failureThreshold: number;
  recoveryThreshold: number;
  sslMonitoringEnabled: boolean;
  sslExpiryThresholdDays: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  status: MonitorDisplayStatus;
  lastCheck: {
    status: CheckStatus;
    statusCode: number | null;
    latencyMs: number | null;
    responseSize: number | null;
    checkedAt: string;
    errorMessage: string | null;
    region: string | null;
    resolvedIps: string[] | null;
    sslDaysRemaining: number | null;
    sslIssuer: string | null;
    finalUrl: string | null;
  } | null;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  openIncident: Pick<Incident, "id" | "startedAt" | "cause" | "status"> | null;
  uptime24h: number | null;
}

function resolveStatus(enabled: boolean, lastStatus: CheckStatus | null): MonitorDisplayStatus {
  if (!enabled) return "paused";
  return lastStatus ?? "pending";
}

/** Latest check per monitor using a windowed subquery (single round-trip). */
async function latestChecks(db: Db, ids: string[]): Promise<Map<string, MonitoringCheck>> {
  if (ids.length === 0) return new Map();
  const ranked = db.$with("ranked_checks").as(
    db
      .select({
        id: monitoringChecks.id,
        monitorId: monitoringChecks.monitorId,
        status: monitoringChecks.status,
        statusCode: monitoringChecks.statusCode,
        latencyMs: monitoringChecks.latencyMs,
        responseSize: monitoringChecks.responseSize,
        checkedAt: monitoringChecks.checkedAt,
        errorMessage: monitoringChecks.errorMessage,
        region: monitoringChecks.region,
        resolvedIps: monitoringChecks.resolvedIps,
        dnsLookupMs: monitoringChecks.dnsLookupMs,
        sslExpiresAt: monitoringChecks.sslExpiresAt,
        sslDaysRemaining: monitoringChecks.sslDaysRemaining,
        sslIssuer: monitoringChecks.sslIssuer,
        finalUrl: monitoringChecks.finalUrl,
        redirectCount: monitoringChecks.redirectCount,
        rn: sql<number>`row_number() over (partition by ${monitoringChecks.monitorId} order by ${monitoringChecks.checkedAt} desc)`.as(
          "rn",
        ),
      })
      .from(monitoringChecks)
      .where(inArray(monitoringChecks.monitorId, ids)),
  );
  const rows = await db.with(ranked).select().from(ranked).where(eq(ranked.rn, 1));
  const map = new Map<string, MonitoringCheck>();
  for (const row of rows) {
    const { rn: _rn, ...check } = row;
    map.set(check.monitorId, check as MonitoringCheck);
  }
  return map;
}

/** Open incidents for a set of monitors. */
async function openIncidents(db: Db, ids: string[]): Promise<Map<string, Incident>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select()
    .from(incidents)
    .where(and(inArray(incidents.monitorId, ids), isNull(incidents.resolvedAt)));
  return new Map(rows.map((row) => [row.monitorId, row]));
}

/** Rolling 24h uptime ratio per monitor. */
async function uptime24h(db: Db, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const since = new Date(Date.now() - 24 * 3_600_000);
  const rows = await db
    .select({
      monitorId: monitoringChecks.monitorId,
      total: sql<number>`count(*)::int`,
      reached: sql<number>`count(*) filter (where ${monitoringChecks.status} <> 'down')::int`,
    })
    .from(monitoringChecks)
    .where(and(inArray(monitoringChecks.monitorId, ids), gte(monitoringChecks.checkedAt, since)))
    .groupBy(monitoringChecks.monitorId);
  return new Map(rows.map((r) => [r.monitorId, r.total > 0 ? r.reached / r.total : Number.NaN]));
}

function toView(
  monitor: Monitor,
  check: typeof monitoringChecks.$inferSelect | undefined,
  incident: Incident | undefined,
  uptimeRatio: number | undefined,
): MonitorView {
  const lastStatus = check?.status ?? null;
  return {
    id: monitor.id,
    name: monitor.name,
    targetUrl: monitor.targetUrl,
    method: monitor.method,
    expectedStatusCode: monitor.expectedStatusCode,
    intervalSeconds: monitor.intervalSeconds,
    timeoutMs: monitor.timeoutMs,
    latencyThresholdMs: monitor.latencyThresholdMs,
    failureThreshold: monitor.failureThreshold,
    recoveryThreshold: monitor.recoveryThreshold,
    sslMonitoringEnabled: monitor.sslMonitoringEnabled,
    sslExpiryThresholdDays: monitor.sslExpiryThresholdDays,
    enabled: monitor.enabled,
    createdAt: monitor.createdAt.toISOString(),
    updatedAt: monitor.updatedAt.toISOString(),
    status: resolveStatus(monitor.enabled, lastStatus),
    lastCheck: check
      ? {
          status: check.status,
          statusCode: check.statusCode,
          latencyMs: check.latencyMs,
          responseSize: check.responseSize,
          checkedAt: check.checkedAt.toISOString(),
          errorMessage: check.errorMessage,
          region: check.region,
          resolvedIps: check.resolvedIps ?? null,
          sslDaysRemaining: check.sslDaysRemaining,
          sslIssuer: check.sslIssuer,
          finalUrl: check.finalUrl,
        }
      : null,
    lastCheckedAt: check ? check.checkedAt.toISOString() : null,
    nextCheckAt: monitor.enabled
      ? new Date(nextCheckAt(check?.checkedAt ?? null, monitor.intervalSeconds)).toISOString()
      : null,
    openIncident: incident
      ? {
          id: incident.id,
          startedAt: incident.startedAt,
          cause: incident.cause,
          status: incident.status,
        }
      : null,
    uptime24h:
      uptimeRatio === undefined || Number.isNaN(uptimeRatio) ? null : uptimeRatio,
  };
}

/** All monitors for a user, decorated with live status. */
export async function listMonitorViews(db: Db, userId: string): Promise<MonitorView[]> {
  const rows = await db
    .select()
    .from(monitors)
    .where(eq(monitors.userId, userId))
    .orderBy(desc(monitors.createdAt));
  const ids = rows.map((r) => r.id);
  const [latest, open, uptime] = await Promise.all([
    latestChecks(db, ids),
    openIncidents(db, ids),
    uptime24h(db, ids),
  ]);
  return rows.map((m) => toView(m, latest.get(m.id), open.get(m.id), uptime.get(m.id)));
}

/** A single monitor with its summary statistics. */
export async function getMonitorSummary(db: Db, monitorId: string): Promise<UptimeSummary> {
  const rows = await db
    .select({ status: monitoringChecks.status, latencyMs: monitoringChecks.latencyMs })
    .from(monitoringChecks)
    .where(eq(monitoringChecks.monitorId, monitorId))
    .orderBy(desc(monitoringChecks.checkedAt))
    .limit(1000);
  return summarizeChecks(rows);
}
