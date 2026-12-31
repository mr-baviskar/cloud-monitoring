/** App-wide constants for the Sentinel URL monitor. */

/** How many checks we retain per target (ring buffer). */
export const MAX_CHECKS_PER_TARGET = 240;

/** Default time between checks for a newly tracked URL. */
export const DEFAULT_INTERVAL_MS = 30_000;

/** A healthy response slower than this (ms) is flagged "degraded". */
export const DEFAULT_LATENCY_BUDGET_MS = 800;

/** Selectable check intervals. */
export const INTERVAL_PRESETS: { value: number; label: string }[] = [
  { value: 10_000, label: "10s" },
  { value: 30_000, label: "30s" },
  { value: 60_000, label: "60s" },
  { value: 300_000, label: "5m" },
];

/** Request timeout for a single probe. */
export const PROBE_TIMEOUT_MS = 9_000;

/** Scheduler resolution - how often we look for due checks. */
export const SCHEDULER_TICK_MS = 1_000;

/** localStorage keys. */
export const STORAGE_KEYS = {
  targets: "sentinel.targets.v1",
  checks: "sentinel.checks.v1",
} as const;
