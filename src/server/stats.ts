import type { CheckStatus } from "@/lib/types";

/** Linear-interpolation percentile (matches `src/lib/stats.ts` used by the UI). */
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

/**
 * Decide whether an HTTP response counts as a success for a monitor.
 *
 * A response is successful when its status equals the configured
 * `expectedStatusCode`, or when both the expected and actual codes fall in the
 * 2xx range (so a monitor expecting `200` still accepts `201`/`204`).
 */
export function isSuccessStatus(actual: number | null, expected: number): boolean {
  if (actual === null) return false;
  if (actual === expected) return true;
  const both2xx = actual >= 200 && actual < 300 && expected >= 200 && expected < 300;
  return both2xx;
}

export interface StatusEvaluationInput {
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  expectedStatusCode: number;
  latencyThresholdMs: number | null;
  errorMessage?: string | null;
}

/** Evaluate a completed probe into an up/degraded/down status. */
export function evaluateStatus(input: StatusEvaluationInput): CheckStatus {
  if (!input.reachable || !isSuccessStatus(input.statusCode, input.expectedStatusCode)) {
    return "down";
  }
  if (
    input.latencyThresholdMs !== null &&
    input.latencyMs !== null &&
    input.latencyMs >= input.latencyThresholdMs
  ) {
    return "degraded";
  }
  return "up";
}

/** A readable cause for an incident, derived from the failing check. */
export function failureCause(input: {
  statusCode: number | null;
  errorMessage: string | null;
  errorKind?: string;
}): string {
  if (input.statusCode !== null && input.statusCode >= 400) {
    if (input.statusCode >= 500) return `Server error (HTTP ${input.statusCode})`;
    return `Unexpected response (HTTP ${input.statusCode})`;
  }
  if (input.errorMessage) return input.errorMessage;
  if (input.statusCode !== null) return `Unexpected response (HTTP ${input.statusCode})`;
  return "Connection failed";
}

export interface UptimeSummary {
  total: number;
  up: number;
  degraded: number;
  down: number;
  /** Fraction of checks that were reachable (up+degraded / total). */
  uptimeRatio: number;
  avgLatency: number;
  minLatency: number;
  maxLatency: number;
  p50: number;
  p95: number;
  p99: number;
}

/** Aggregate a list of stored checks into uptime and latency statistics. */
export function summarizeChecks(
  checks: { status: CheckStatus; latencyMs: number | null }[],
): UptimeSummary {
  const latencies: number[] = [];
  let up = 0;
  let degraded = 0;
  let down = 0;
  for (const check of checks) {
    if (check.status === "up") up += 1;
    else if (check.status === "degraded") degraded += 1;
    else down += 1;
    if (check.latencyMs !== null) latencies.push(check.latencyMs);
  }
  const total = checks.length;
  const reached = up + degraded;
  const avg = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : Number.NaN;
  return {
    total,
    up,
    degraded,
    down,
    uptimeRatio: total > 0 ? reached / total : Number.NaN,
    avgLatency: avg,
    minLatency: latencies.length ? Math.min(...latencies) : Number.NaN,
    maxLatency: latencies.length ? Math.max(...latencies) : Number.NaN,
    p50: percentile(latencies, 0.5),
    p95: percentile(latencies, 0.95),
    p99: percentile(latencies, 0.99),
  };
}

/** Compute a monitor's next scheduled check time. */
export function nextCheckAt(lastCheckAt: Date | null, intervalSeconds: number, from = Date.now()): number {
  if (!lastCheckAt) return from;
  return lastCheckAt.getTime() + intervalSeconds * 1000;
}
