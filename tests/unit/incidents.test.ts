import { describe, expect, it } from "vitest";

import { evaluateIncidentTransition } from "@/server/incidents";

const base = { hasActiveIncident: false, failureThreshold: 3, recoveryThreshold: 2 } as const;

describe("evaluateIncidentTransition", () => {
  it("opens after the configured number of consecutive failures", () => {
    expect(
      evaluateIncidentTransition({ ...base, recentStatuses: ["up", "down", "down", "down"] }),
    ).toEqual({ action: "open", consecutiveFailures: 3, consecutiveSuccesses: 0 });
  });

  it("does not open before the failure threshold is met", () => {
    expect(
      evaluateIncidentTransition({ ...base, recentStatuses: ["down", "down"] }).action,
    ).toBe("none");
  });

  it("does not open a duplicate incident when one is already active", () => {
    expect(
      evaluateIncidentTransition({
        ...base,
        hasActiveIncident: true,
        recentStatuses: ["down", "down", "down", "down"],
      }).action,
    ).toBe("none");
  });

  it("resolves after the configured number of consecutive successes", () => {
    expect(
      evaluateIncidentTransition({
        ...base,
        hasActiveIncident: true,
        recentStatuses: ["down", "up", "up"],
      }),
    ).toEqual({ action: "resolve", consecutiveFailures: 0, consecutiveSuccesses: 2 });
  });

  it("does not resolve a healthy monitor that has no active incident", () => {
    expect(
      evaluateIncidentTransition({ ...base, recentStatuses: ["up", "up", "up"] }).action,
    ).toBe("none");
  });

  it("resets the streak when the newest status flips", () => {
    // Newest is "up", so the failable streak is 0 even though older rows are down.
    const t = evaluateIncidentTransition({
      ...base,
      hasActiveIncident: true,
      recentStatuses: ["down", "down", "up"],
    });
    expect(t.consecutiveSuccesses).toBe(1);
    expect(t.consecutiveFailures).toBe(0);
    expect(t.action).toBe("none");
  });

  it("treats degraded as success for recovery", () => {
    expect(
      evaluateIncidentTransition({
        ...base,
        hasActiveIncident: true,
        recentStatuses: ["down", "degraded", "up"],
      }).action,
    ).toBe("resolve");
  });
});
