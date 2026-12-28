import { describe, expect, it } from "vitest";

import { RANGE_SECONDS, bucketSecondsFor, resolveRange } from "@/server/analytics-range";

describe("resolveRange", () => {
  it("maps known ranges to seconds", () => {
    expect(resolveRange("1h")).toBe(3_600);
    expect(resolveRange("24h")).toBe(86_400);
    expect(resolveRange("7d")).toBe(604_800);
    expect(resolveRange("30d")).toBe(2_592_000);
  });

  it("falls back to 24h for unknown or missing ranges", () => {
    expect(resolveRange("bogus")).toBe(RANGE_SECONDS["24h"]);
    expect(resolveRange(null)).toBe(RANGE_SECONDS["24h"]);
    expect(resolveRange(undefined)).toBe(RANGE_SECONDS["24h"]);
  });
});

describe("bucketSecondsFor", () => {
  it("chooses a sensible bucket per range", () => {
    expect(bucketSecondsFor(RANGE_SECONDS["1h"])).toBe(60);
    expect(bucketSecondsFor(RANGE_SECONDS["24h"])).toBe(900);
    expect(bucketSecondsFor(RANGE_SECONDS["7d"])).toBe(3_600);
    expect(bucketSecondsFor(RANGE_SECONDS["30d"])).toBe(21_600);
  });

  it("keeps the number of buckets bounded across every range", () => {
    for (const seconds of Object.values(RANGE_SECONDS)) {
      const buckets = seconds / bucketSecondsFor(seconds);
      // Bounded so charts stay lightweight, but detailed enough to be useful.
      expect(buckets).toBeLessThanOrEqual(200);
      expect(buckets).toBeGreaterThanOrEqual(24);
    }
  });
});
