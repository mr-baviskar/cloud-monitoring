import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";

import type { Db } from "@/server/db/client";
import { incidents, maintenanceWindows, type Incident, type Monitor } from "@/server/db/schema";
import { failureCause } from "@/server/stats";
import type { CheckStatus } from "@/lib/types";

export type IncidentAction = "open" | "resolve" | "none";

export interface IncidentTransition {
  action: IncidentAction;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
}

/** Count how many of the trailing entries satisfy `predicate`. */
function trailingCount<T>(items: T[], predicate: (item: T) => boolean): number {
  let count = 0;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (predicate(items[i])) count += 1;
    else break;
  }
  return count;
}

/**
 * Pure incident state machine. Given the recent statuses (oldest → newest), the
 * current status and thresholds, decide whether an incident should open or
 * resolve. Kept side-effect free so it can be unit-tested exhaustively.
 */
export function evaluateIncidentTransition(params: {
  recentStatuses: CheckStatus[];
  hasActiveIncident: boolean;
  failureThreshold: number;
  recoveryThreshold: number;
}): IncidentTransition {
  const { recentStatuses, hasActiveIncident, failureThreshold, recoveryThreshold } = params;
  const consecutiveFailures = trailingCount(recentStatuses, (s) => s === "down");
  const consecutiveSuccesses = trailingCount(recentStatuses, (s) => s !== "down");

  if (!hasActiveIncident && consecutiveFailures >= failureThreshold) {
    return { action: "open", consecutiveFailures, consecutiveSuccesses };
  }
  if (hasActiveIncident && consecutiveSuccesses >= recoveryThreshold) {
    return { action: "resolve", consecutiveFailures, consecutiveSuccesses };
  }
  return { action: "none", consecutiveFailures, consecutiveSuccesses };
}

/** Fetch the single unresolved incident for a monitor, if any. */
export async function getActiveIncident(db: Db, monitorId: string): Promise<Incident | null> {
  const rows = await db
    .select()
    .from(incidents)
    .where(and(eq(incidents.monitorId, monitorId), isNull(incidents.resolvedAt)))
    .orderBy(desc(incidents.startedAt))
    .limit(1);
  return rows[0] ?? null;
}

/** True when `at` falls inside a maintenance window for the monitor. */
export async function isInMaintenance(db: Db, monitorId: string, at = new Date()): Promise<boolean> {
  const rows = await db
    .select({ id: maintenanceWindows.id })
    .from(maintenanceWindows)
    .where(
      and(
        eq(maintenanceWindows.monitorId, monitorId),
        lte(maintenanceWindows.startTime, at),
        gte(maintenanceWindows.endTime, at),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export interface ApplyIncidentResult {
  transition: IncidentTransition;
  opened: Incident | null;
  resolved: Incident | null;
  duringMaintenance: boolean;
}

/**
 * Apply the incident state machine for a freshly-recorded check: open an
 * incident after N consecutive failures, resolve it after M consecutive
 * successes. Never creates a duplicate active incident (also enforced by a
 * partial unique index).
 */
export async function applyIncidentTransition(params: {
  db: Db;
  monitor: Monitor;
  recentStatuses: CheckStatus[];
  latest: { statusCode: number | null; errorMessage: string | null; errorKind?: string };
}): Promise<ApplyIncidentResult> {
  const { db, monitor, recentStatuses, latest } = params;
  const active = await getActiveIncident(db, monitor.id);
  const transition = evaluateIncidentTransition({
    recentStatuses,
    hasActiveIncident: active !== null,
    failureThreshold: monitor.failureThreshold,
    recoveryThreshold: monitor.recoveryThreshold,
  });

  if (transition.action === "none") {
    return { transition, opened: null, resolved: null, duringMaintenance: false };
  }

  const now = new Date();

  if (transition.action === "open") {
    const duringMaintenance = await isInMaintenance(db, monitor.id, now);
    const cause = failureCause({
      statusCode: latest.statusCode,
      errorMessage: latest.errorMessage,
      errorKind: latest.errorKind,
    });
    const inserted = await db
      .insert(incidents)
      .values({
        monitorId: monitor.id,
        startedAt: now,
        cause,
        status: "open",
        duringMaintenance,
      })
      .onConflictDoNothing()
      .returning();
    return {
      transition,
      opened: inserted[0] ?? null,
      resolved: null,
      duringMaintenance,
    };
  }

  // resolve
  const resolvedAt = now;
  const durationSeconds = active
    ? Math.max(0, Math.round((resolvedAt.getTime() - active.startedAt.getTime()) / 1000))
    : null;
  const updated = await db
    .update(incidents)
    .set({ resolvedAt, durationSeconds, status: "resolved" })
    .where(and(eq(incidents.id, active!.id), isNull(incidents.resolvedAt)))
    .returning();
  return {
    transition,
    opened: null,
    resolved: updated[0] ?? null,
    duringMaintenance: active?.duringMaintenance ?? false,
  };
}
