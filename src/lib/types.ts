/** Shared domain types for the Sentinel URL monitor. */

export type CheckStatus = "up" | "degraded" | "down";

/** A URL the operator has chosen to watch. */
export interface Target {
  id: string;
  name: string;
  url: string;
  /** Time between checks, ms. */
  intervalMs: number;
  /** Whether the scheduler should actively check this target. */
  enabled: boolean;
  createdAt: number;
  /** A healthy response slower than this (ms) is flagged "degraded". */
  latencyBudgetMs: number;
}

/** The result of a single probe against a target. */
export interface CheckResult {
  id: string;
  targetId: string;
  /** Completion time, epoch ms. */
  t: number;
  /** The request reached the host and received *some* response. */
  ok: boolean;
  /** HTTP status code, or null on a network error / timeout. */
  status: number | null;
  /** Total round-trip time, ms, or null when the request never completed. */
  latencyMs: number | null;
  statusLabel: CheckStatus;
  error?: string;
  finalUrl?: string;
  server?: string;
  contentType?: string;
  sizeBytes?: number | null;
  redirected?: boolean;
  hops?: number;
}

/** Server response from `POST /api/probe`. */
export interface ProbeOutcome {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  finalUrl: string;
  redirected: boolean;
  hops: number;
  server: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  error: string | null;
  checkedAt: number;
}

/** A contiguous span during which a target was down. */
export interface Incident {
  id: string;
  targetId: string;
  startedAt: number;
  resolvedAt: number | null;
  /** Human reason for the current/last failure. */
  reason: string;
  statusCode: number | null;
  durationMs: number | null;
}

/** Aggregate metrics derived from a target's recent checks. */
export interface TargetSummary {
  count: number;
  up: number;
  degraded: number;
  down: number;
  /** Fraction of checks that were reachable (up + degraded / total). */
  uptime: number;
  p50: number;
  p95: number;
  avgLatency: number;
  minLatency: number;
  maxLatency: number;
  current: CheckStatus | "pending";
  lastCheck: CheckResult | null;
}
