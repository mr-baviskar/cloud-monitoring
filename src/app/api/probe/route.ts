import { NextResponse } from "next/server";

import { PROBE_TIMEOUT_MS } from "@/lib/config";
import type { ProbeOutcome } from "@/lib/types";
import { probeUrl } from "@/server/http/probe";
import { clientKey, rateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Anonymous one-off probe used by the landing-page demo and command bar.
 *
 * It reuses the same hardened engine as the monitor worker — scheme allow-list,
 * blocked hostnames, literal-IP classification, DNS resolution pinning (defeats
 * DNS-rebinding) and certificate validation. Because the endpoint performs a
 * real outbound request on behalf of an unauthenticated caller, it is rate
 * limited per client to prevent it being used as a request amplifier or scanner.
 */
export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, "probe"), 30, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many probes. Please slow down and try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))) },
      },
    );
  }

  let body: { url?: unknown };
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof body.url !== "string" || body.url.trim() === "") {
    return NextResponse.json({ error: "A url is required" }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(body.url);
  } catch {
    return NextResponse.json({ error: "That does not look like a valid URL" }, { status: 400 });
  }

  const result = await probeUrl(target, { timeoutMs: PROBE_TIMEOUT_MS });

  // A refused target is an API error, not a monitor result.
  if (result.errorKind === "blocked") {
    return NextResponse.json(
      { error: result.errorMessage ?? "Target is not allowed" },
      { status: 403 },
    );
  }

  const outcome: ProbeOutcome = {
    ok: result.reachable && result.statusCode !== null && result.statusCode < 400,
    status: result.statusCode,
    latencyMs: result.latencyMs ?? PROBE_TIMEOUT_MS,
    finalUrl: result.finalUrl,
    redirected: result.redirectCount > 0,
    hops: result.redirectCount,
    server: result.server,
    contentType: result.contentType,
    sizeBytes: result.responseSize,
    error: result.errorMessage,
    checkedAt: result.checkedAt,
  };

  return NextResponse.json(outcome, { headers: { "Cache-Control": "no-store" } });
}
