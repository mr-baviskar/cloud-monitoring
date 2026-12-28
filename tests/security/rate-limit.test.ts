import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clientKey, rateLimit, resetRateLimits } from "@/server/rate-limit";

describe("fixed-window rate limiter (abuse protection)", () => {
  beforeEach(() => resetRateLimits());
  afterEach(() => vi.restoreAllMocks());

  it("allows up to the limit and then blocks", () => {
    for (let i = 0; i < 5; i += 1) {
      expect(rateLimit("k", 5, 60_000).ok, `attempt ${i}`).toBe(true);
    }
    const blocked = rateLimit("k", 5, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("isolates independent keys", () => {
    rateLimit("a", 1, 1_000);
    expect(rateLimit("b", 1, 1_000).ok).toBe(true);
  });

  it("resets after the window elapses", () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    resetRateLimits();

    expect(rateLimit("w", 1, 1_000).ok).toBe(true);
    expect(rateLimit("w", 1, 1_000).ok).toBe(false);

    now += 1_001; // move past the window
    expect(rateLimit("w", 1, 1_000).ok).toBe(true);
  });

  it("derives a scoped client key from proxy headers and user id", () => {
    const request = new Request("http://localhost", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(clientKey(request, "login")).toBe("login:ip:1.2.3.4");
    expect(clientKey(request, "monitor-create", "user-1")).toBe("monitor-create:user:user-1");
  });
});
