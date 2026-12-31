import { describe, expect, it } from "vitest";

import { formatNotification } from "@/server/notifications/format";

const base = {
  monitorName: "Checkout API",
  monitorUrl: "https://api.example.com/health",
  appUrl: "https://sentinel.example.com",
} as const;

describe("formatNotification", () => {
  it("formats a monitor-down alert with cause and status code", () => {
    const n = formatNotification({
      ...base,
      eventType: "monitor_down",
      status: "Down",
      cause: "Server error (HTTP 503)",
      statusCode: 503,
      latencyMs: 812,
      startedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(n.severity).toBe("critical");
    expect(n.title).toContain("Checkout API");
    expect(n.title).toContain("DOWN");
    expect(n.body).toContain("https://api.example.com/health");
    expect(n.body).toContain("Server error (HTTP 503)");
    expect(n.body).toContain("HTTP status: 503");
    expect(n.body).toContain("Latency: 812ms");
    expect(n.body).toContain("https://sentinel.example.com/dashboard");
  });

  it("formats a recovery alert with a human duration", () => {
    const n = formatNotification({
      ...base,
      eventType: "monitor_recovered",
      status: "Operational",
      latencyMs: 95,
      durationSeconds: 3_725, // 1h 2m
    });
    expect(n.severity).toBe("resolved");
    expect(n.title).toContain("recovered");
    expect(n.body).toContain("Duration: 1h 2m");
  });

  it("formats an SSL expiry warning", () => {
    const n = formatNotification({
      ...base,
      eventType: "ssl_expiring",
      status: "Certificate expiring",
      daysRemaining: 9,
      sslValidTo: "2026-02-01T00:00:00.000Z",
    });
    expect(n.severity).toBe("warning");
    expect(n.body).toContain("Certificate expires in: 9 day(s)");
    expect(n.body).toContain("Valid until: 2026-02-01T00:00:00.000Z");
  });

  it("formats a short duration in seconds", () => {
    const n = formatNotification({
      ...base,
      eventType: "monitor_recovered",
      durationSeconds: 45,
    });
    expect(n.body).toContain("Duration: 45s");
  });
});
