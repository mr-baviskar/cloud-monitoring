/**
 * Lightweight in-memory fixed-window rate limiter.
 *
 * Sufficient for a single worker/instance and for protecting the auth and
 * write endpoints from abuse. In a horizontally-scaled serverless deployment
 * each instance enforces its own window (documented in the README); a shared
 * Redis/DB limiter can be layered in without changing callers.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  /** Epoch ms when the current window resets. */
  resetAt: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { ok: true, limit, remaining: limit - 1, resetAt };
  }
  bucket.count += 1;
  const ok = bucket.count <= limit;
  return { ok, limit, remaining: Math.max(0, limit - bucket.count), resetAt: bucket.resetAt };
}

/** Best-effort client identifier for rate limiting (proxy headers first). */
export function clientKey(request: Request, scope: string, userId?: string): string {
  if (userId) return `${scope}:user:${userId}`;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "unknown";
  return `${scope}:ip:${ip}`;
}

/** Test helper: clear all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}

/** Periodically drop expired buckets so the map cannot grow unbounded. */
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 60_000);
// Do not keep the process alive purely for the sweeper.
if (typeof sweep.unref === "function") sweep.unref();
