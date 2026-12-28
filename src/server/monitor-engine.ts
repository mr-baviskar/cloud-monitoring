import { desc, eq } from "drizzle-orm";

import type { Db } from "@/server/db/client";
import { monitoringChecks, type Incident, type Monitor, type MonitoringCheck } from "@/server/db/schema";
import { env } from "@/server/env";
import { probeUrl } from "@/server/http/probe";
import { inspectCertificate } from "@/server/http/ssl";
import { applyIncidentTransition } from "@/server/incidents";
import { checkDuration, checksTotal, incidentsTotal } from "@/server/metrics";
import {
  dispatchNotification,
  notifyIncidentOpened,
  notifyIncidentResolved,
  notifySslExpiring,
  type DispatchResult,
} from "@/server/notifications/service";
import { evaluateStatus } from "@/server/stats";
import type { CheckStatus } from "@/lib/types";

export interface CheckExecution {
  check: MonitoringCheck;
  status: CheckStatus;
  incidentOpened: Incident | null;
  incidentResolved: Incident | null;
  notifications: DispatchResult[];
}

/** Load the most recent status labels for a monitor (oldest → newest). */
async function recentStatuses(db: Db, monitorId: string, limit: number): Promise<CheckStatus[]> {
  const rows = await db
    .select({ status: monitoringChecks.status })
    .from(monitoringChecks)
    .where(eq(monitoringChecks.monitorId, monitorId))
    .orderBy(desc(monitoringChecks.checkedAt))
    .limit(limit);
  return rows.map((r) => r.status).reverse();
}

/**
 * Execute a single real check for a monitor, persist it, advance the incident
 * state machine and fire notifications. This is the one place a monitor's
 * health is decided — it always reflects an actual HTTP request.
 */
export async function runMonitorCheck(db: Db, monitor: Monitor): Promise<CheckExecution> {
  const probe = await probeUrl(monitor.targetUrl, {
    method: monitor.method,
    timeoutMs: monitor.timeoutMs,
  });

  const status = evaluateStatus({
    reachable: probe.reachable,
    statusCode: probe.statusCode,
    latencyMs: probe.latencyMs,
    expectedStatusCode: monitor.expectedStatusCode,
    latencyThresholdMs: monitor.latencyThresholdMs,
    errorMessage: probe.errorMessage,
  });

  // Inspect the TLS certificate for healthy https targets.
  let ssl:
    | { ok: boolean; issuer: string | null; validTo: string | null; daysRemaining: number | null; error: string | null }
    | null = null;
  if (monitor.sslMonitoringEnabled && monitor.targetUrl.startsWith("https://") && probe.reachable) {
    ssl = await inspectCertificate(monitor.targetUrl, monitor.timeoutMs);
  }

  const checkedAt = new Date();
  const inserted = await db
    .insert(monitoringChecks)
    .values({
      monitorId: monitor.id,
      status,
      statusCode: probe.statusCode,
      latencyMs: probe.latencyMs,
      responseSize: probe.responseSize,
      checkedAt,
      errorMessage: probe.errorMessage,
      region: env.workerRegion,
      resolvedIps: probe.resolvedIps.length > 0 ? probe.resolvedIps : null,
      dnsLookupMs: probe.dnsLookupMs,
      sslExpiresAt: ssl?.validTo ? new Date(ssl.validTo) : null,
      sslDaysRemaining: ssl?.daysRemaining ?? null,
      sslIssuer: ssl?.issuer ?? null,
      finalUrl: probe.finalUrl,
      redirectCount: probe.redirectCount,
    })
    .returning();

  const check = inserted[0];

  // Metrics for this check.
  checksTotal.inc({ status });
  if (probe.latencyMs !== null) {
    checkDuration.observe({ status }, probe.latencyMs / 1000);
  }

  // Incident state machine.
  const history = await recentStatuses(db, monitor.id, 50);
  const incident = await applyIncidentTransition({
    db,
    monitor,
    recentStatuses: history,
    latest: {
      statusCode: probe.statusCode,
      errorMessage: probe.errorMessage,
      errorKind: probe.errorKind,
    },
  });

  const notifications: DispatchResult[] = [];
  if (incident.opened) {
    incidentsTotal.inc({ action: "opened" });
    notifications.push(
      ...(await notifyIncidentOpened(db, monitor, incident.opened, {
        statusCode: probe.statusCode,
        latencyMs: probe.latencyMs,
        cause: incident.opened.cause,
      })),
    );
  }
  if (incident.resolved) {
    incidentsTotal.inc({ action: "resolved" });
    notifications.push(
      ...(await notifyIncidentResolved(db, monitor, incident.resolved, {
        latencyMs: probe.latencyMs,
      })),
    );
  }

  // SSL expiry alerting (deduped to one per day per channel).
  if (
    ssl?.ok &&
    ssl.daysRemaining !== null &&
    ssl.daysRemaining <= monitor.sslExpiryThresholdDays
  ) {
    notifications.push(
      ...(await notifySslExpiring(db, monitor, {
        daysRemaining: ssl.daysRemaining,
        validTo: ssl.validTo,
      })),
    );
  }

  // Optional latency-threshold alert while still healthy.
  if (status !== "down" && monitor.latencyThresholdMs !== null && probe.latencyMs !== null) {
    const threshold = Math.round(monitor.latencyThresholdMs * 2);
    if (probe.latencyMs > threshold) {
      notifications.push(
        ...(await dispatchNotification(db, {
          userId: monitor.userId,
          monitor,
          context: {
            eventType: "latency_threshold",
            status: "Slow",
            latencyMs: probe.latencyMs,
          },
          dedupeWindowHours: 1,
        })),
      );
    }
  }

  return {
    check,
    status,
    incidentOpened: incident.opened,
    incidentResolved: incident.resolved,
    notifications,
  };
}
