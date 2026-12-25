import type { CheckResult, CheckStatus, Incident, Target, TargetSummary } from "@/lib/types";

/** Classify a probe result into a base status (up/down) before budgets apply. */
export function classify(outcome: { ok: boolean; status: number | null }): CheckStatus {
  if (!outcome.ok || outcome.status === null || outcome.status >= 400) return "down";
  return "up";
}

/**
 * Turn a probe outcome into a stored check for a target, applying the
 * target's latency budget to decide between "up" and "degraded".
 */
export function toCheck(target: Target, outcome: {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  error: string | null;
  finalUrl?: string;
  server?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  redirected?: boolean;
  hops?: number;
  checkedAt: number;
}): CheckResult {
  const base = classify(outcome);
  const degraded =
    base === "up" &&
    outcome.latencyMs >= target.latencyBudgetMs;

  return {
    id: `${target.id}-${outcome.checkedAt}-${Math.random().toString(36).slice(2, 7)}`,
    targetId: target.id,
    t: outcome.checkedAt,
    ok: outcome.ok,
    status: outcome.status,
    latencyMs: outcome.ok ? outcome.latencyMs : null,
    statusLabel: degraded ? "degraded" : base,
    error: outcome.error ?? undefined,
    finalUrl: outcome.finalUrl,
    server: outcome.server ?? undefined,
    contentType: outcome.contentType ?? undefined,
    sizeBytes: outcome.sizeBytes ?? null,
    redirected: outcome.redirected,
    hops: outcome.hops,
  };
}

/** Linear-interpolation percentile over an unsorted list. */
export function percentile(values: number[], q: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const rank = (sorted.length - 1) * q;
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo);
}

/** Whether a check counts as an outage. */
export function isDown(check: CheckResult): boolean {
  return check.statusLabel === "down";
}

/** Aggregate a chronological list of checks (oldest → newest). */
export function summarize(checks: CheckResult[]): TargetSummary {
  const empty: TargetSummary = {
    count: 0,
    up: 0,
    degraded: 0,
    down: 0,
    uptime: Number.NaN,
    p50: Number.NaN,
    p95: Number.NaN,
    avgLatency: Number.NaN,
    minLatency: Number.NaN,
    maxLatency: Number.NaN,
    current: "pending",
    lastCheck: null,
  };
  if (checks.length === 0) return empty;

  let up = 0;
  let degraded = 0;
  let down = 0;
  const latencies: number[] = [];

  for (const check of checks) {
    if (check.statusLabel === "up") up += 1;
    else if (check.statusLabel === "degraded") degraded += 1;
    else down += 1;
    if (check.latencyMs !== null) latencies.push(check.latencyMs);
  }

  const reached = up + degraded;
  const avgLatency =
    latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : Number.NaN;

  return {
    count: checks.length,
    up,
    degraded,
    down,
    uptime: reached / checks.length,
    p50: percentile(latencies, 0.5),
    p95: percentile(latencies, 0.95),
    avgLatency,
    minLatency: latencies.length ? Math.min(...latencies) : Number.NaN,
    maxLatency: latencies.length ? Math.max(...latencies) : Number.NaN,
    current: checks[checks.length - 1].statusLabel,
    lastCheck: checks[checks.length - 1],
  };
}

/**
 * Derive outage incidents from a chronological list of checks by tracking
 * transitions into and out of the "down" state.
 */
export function deriveIncidents(targetId: string, checks: CheckResult[]): Incident[] {
  const incidents: Incident[] = [];
  let open: Incident | null = null;

  for (const check of checks) {
    if (isDown(check)) {
      if (!open) {
        open = {
          id: `${targetId}-${check.t}`,
          targetId,
          startedAt: check.t,
          resolvedAt: null,
          reason: check.error ?? statusReason(check.status),
          statusCode: check.status,
          durationMs: null,
        };
      } else {
        // keep the most recent failure detail
        open.reason = check.error ?? statusReason(check.status);
        open.statusCode = check.status;
      }
    } else if (open) {
      open.resolvedAt = check.t;
      open.durationMs = check.t - open.startedAt;
      incidents.push(open);
      open = null;
    }
  }

  if (open) incidents.push(open);

  return incidents.sort((a, b) => b.startedAt - a.startedAt);
}

/** Readable reason for a failure given an HTTP status. */
export function statusReason(status: number | null): string {
  if (status === null) return "Connection failed";
  if (status >= 500) return `Server error (${status})`;
  if (status >= 400) return `Client error (${status})`;
  if (status >= 300) return `Unexpected redirect (${status})`;
  return `HTTP ${status}`;
}
