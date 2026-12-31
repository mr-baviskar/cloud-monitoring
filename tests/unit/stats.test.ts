import { describe, expect, it } from "vitest";

import {
  evaluateStatus,
  failureCause,
  isSuccessStatus,
  nextCheckAt,
  percentile,
  summarizeChecks,
} from "@/server/stats";

describe("percentile", () => {
  it("returns NaN for an empty sample", () => {
    expect(Number.isNaN(percentile([], 0.5))).toBe(true);
  });

  it("interpolates linearly between ranks", () => {
    expect(percentile([10], 0.5)).toBe(10);
    expect(percentile([0, 10], 0.5)).toBe(5);
    expect(percentile([0, 10], 0.25)).toBe(2.5);
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
  });

  it("matches known p50/p95/p99 values", () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
    expect(percentile(values, 0.5)).toBeCloseTo(50.5, 5);
    expect(percentile(values, 0.95)).toBeCloseTo(95.05, 5);
    expect(percentile(values, 0.99)).toBeCloseTo(99.01, 5);
  });

  it("does not mutate the input array", () => {
    const input = [3, 1, 2];
    percentile(input, 0.5);
    expect(input).toEqual([3, 1, 2]);
  });
});

describe("isSuccessStatus", () => {
  it("accepts the exact expected code", () => {
    expect(isSuccessStatus(200, 200)).toBe(true);
    expect(isSuccessStatus(204, 204)).toBe(true);
  });

  it("accepts any 2xx when the expectation is 2xx", () => {
    expect(isSuccessStatus(201, 200)).toBe(true);
    expect(isSuccessStatus(204, 200)).toBe(true);
  });

  it("rejects non-2xx, mismatches and null", () => {
    expect(isSuccessStatus(301, 200)).toBe(false);
    expect(isSuccessStatus(404, 200)).toBe(false);
    expect(isSuccessStatus(500, 200)).toBe(false);
    expect(isSuccessStatus(200, 301)).toBe(false);
    expect(isSuccessStatus(null, 200)).toBe(false);
  });
});

describe("evaluateStatus", () => {
  const base = { reachable: true, statusCode: 200, latencyMs: 120, expectedStatusCode: 200, latencyThresholdMs: null };

  it("is up for a healthy response", () => {
    expect(evaluateStatus(base)).toBe("up");
  });

  it("is down when unreachable or unexpected status", () => {
    expect(evaluateStatus({ ...base, reachable: false })).toBe("down");
    expect(evaluateStatus({ ...base, statusCode: 500 })).toBe("down");
    expect(evaluateStatus({ ...base, statusCode: null })).toBe("down");
  });

  it("is degraded when slower than the latency threshold", () => {
    expect(evaluateStatus({ ...base, latencyThresholdMs: 100 })).toBe("degraded");
    expect(evaluateStatus({ ...base, latencyMs: 99, latencyThresholdMs: 100 })).toBe("up");
  });
});

describe("failureCause", () => {
  it("prefers the HTTP error class over a generic message", () => {
    expect(failureCause({ statusCode: 503, errorMessage: null })).toBe("Server error (HTTP 503)");
    expect(failureCause({ statusCode: 404, errorMessage: null })).toBe("Unexpected response (HTTP 404)");
  });

  it("falls back to the error message then a generic cause", () => {
    expect(failureCause({ statusCode: null, errorMessage: "getaddrinfo ENOTFOUND" })).toBe(
      "getaddrinfo ENOTFOUND",
    );
    expect(failureCause({ statusCode: null, errorMessage: null })).toBe("Connection failed");
  });
});

describe("summarizeChecks", () => {
  it("computes an honest empty summary", () => {
    const s = summarizeChecks([]);
    expect(s.total).toBe(0);
    expect(Number.isNaN(s.uptimeRatio)).toBe(true);
    expect(Number.isNaN(s.avgLatency)).toBe(true);
  });

  it("computes uptime ratio and latency stats from real checks", () => {
    const s = summarizeChecks([
      { status: "up", latencyMs: 100 },
      { status: "up", latencyMs: 200 },
      { status: "degraded", latencyMs: 300 },
      { status: "down", latencyMs: null },
    ]);
    expect(s.total).toBe(4);
    expect(s.down).toBe(1);
    expect(s.uptimeRatio).toBeCloseTo(0.75, 5);
    expect(s.avgLatency).toBeCloseTo(200, 5);
    expect(s.minLatency).toBe(100);
    expect(s.maxLatency).toBe(300);
  });
});

describe("nextCheckAt", () => {
  it("returns the last check plus the interval", () => {
    const last = new Date("2026-01-01T00:00:00.000Z");
    expect(nextCheckAt(last, 300)).toBe(last.getTime() + 300_000);
  });

  it("returns now when there is no previous check", () => {
    expect(nextCheckAt(null, 60, 1_234)).toBe(1_234);
  });
});
