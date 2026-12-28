/** Supported analytics time ranges and their durations in seconds. */
export const RANGE_SECONDS = {
  "1h": 3_600,
  "24h": 86_400,
  "7d": 604_800,
  "30d": 2_592_000,
} as const;

export type RangeKey = keyof typeof RANGE_SECONDS;

export const DEFAULT_RANGE: RangeKey = "24h";

/** Resolve a range key to seconds, falling back to the default. */
export function resolveRange(value: string | null | undefined): number {
  if (value && value in RANGE_SECONDS) return RANGE_SECONDS[value as RangeKey];
  return RANGE_SECONDS[DEFAULT_RANGE];
}

/** Bucket size (seconds) used to aggregate a chart series for a given range. */
export function bucketSecondsFor(rangeSeconds: number): number {
  if (rangeSeconds <= 3_600) return 60; // 1 minute
  if (rangeSeconds <= 86_400) return 900; // 15 minutes
  if (rangeSeconds <= 604_800) return 3_600; // 1 hour
  return 21_600; // 6 hours
}

export function isRangeKey(value: string): value is RangeKey {
  return value in RANGE_SECONDS;
}
