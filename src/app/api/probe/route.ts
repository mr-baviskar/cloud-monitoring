import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse } from "next/server";

import { PROBE_TIMEOUT_MS } from "@/lib/config";
import type { ProbeOutcome } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const USER_AGENT =
  "Sentinel-Monitor/1.0 (+https://github.com/mr-baviskar/cloud-monitoring)";
const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 512 * 1024;
const BODY_READ_BUDGET_MS = 1_500;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
]);

/** Reject private / loopback / link-local IPv4 ranges. */
function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

/** Reject loopback / unique-local / link-local IPv6 ranges. */
function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80") || lower.startsWith("fc") || lower.startsWith("fd")) return true;
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  return false;
}

/**
 * Resolve a URL and confirm every address it maps to is public. Throws a
 * descriptive error for blocked targets so the caller can return 403.
 */
async function assertPublicUrl(target: URL): Promise<void> {
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    throw new Error("Only http(s) URLs can be monitored");
  }
  const hostname = target.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Target host is not allowed");
  }

  const literal = isIP(hostname);
  if (literal === 4) {
    if (isPrivateIpv4(hostname)) throw new Error("Target resolves to a private address");
    return;
  }
  if (literal === 6) {
    if (isPrivateIpv6(hostname)) throw new Error("Target resolves to a private address");
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    // Unresolvable hosts are fine to attempt - the probe will report the failure.
    return;
  }
  for (const { address } of addresses) {
    if (isIP(address) === 6 ? isPrivateIpv6(address) : isPrivateIpv4(address)) {
      throw new Error("Target resolves to a private address");
    }
  }
}

/** Read up to a byte cap from a body to estimate payload size. */
async function measureBodySize(response: Response): Promise<number | null> {
  const header = response.headers.get("content-length");
  if (header && /^\d+$/.test(header)) return Number(header);
  if (!response.body) return null;
  try {
    const reader = response.body.getReader();
    let total = 0;
    const deadline = Date.now() + BODY_READ_BUDGET_MS;
    while (Date.now() < deadline && total < MAX_BODY_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value?.byteLength ?? 0;
      if (total >= MAX_BODY_BYTES) break;
    }
    await reader.cancel().catch(() => undefined);
    return total;
  } catch {
    return null;
  }
}

/** Fetch a single hop without following redirects, measuring wall time. */
async function fetchHop(url: string, budgetMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  try {
    return await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "*/*" },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Probe a URL end-to-end, following redirects manually and timing the result. */
async function runProbe(target: URL): Promise<ProbeOutcome> {
  const started = performance.now();
  const deadline = Date.now() + PROBE_TIMEOUT_MS;
  let current = target;
  let hops = 0;
  let response: Response | null = null;

  while (hops <= MAX_REDIRECTS) {
    if (Date.now() >= deadline) throw new Error("Probe timed out");
    await assertPublicUrl(current);
    const remaining = Math.max(1, deadline - Date.now());
    response = await fetchHop(current.toString(), remaining);

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      if (hops === MAX_REDIRECTS) break;
      current = new URL(location, current);
      hops += 1;
      continue;
    }
    break;
  }

  const latencyMs = Math.round(performance.now() - started);
  if (!response) throw new Error("No response received");

  const sizeBytes = await measureBodySize(response);

  return {
    ok: response.status < 400,
    status: response.status,
    latencyMs,
    finalUrl: current.toString(),
    redirected: hops > 0,
    hops,
    server: response.headers.get("server"),
    contentType: response.headers.get("content-type")?.split(";")[0]?.trim() ?? null,
    sizeBytes,
    error: null,
    checkedAt: Date.now(),
  };
}

export async function POST(request: Request) {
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

  try {
    const outcome = await runProbe(target);
    return NextResponse.json(outcome, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Probe failed";
    const blocked = /not allowed|private address|http\(s\)/i.test(message);
    if (blocked) {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    // A genuine reachability failure is a valid monitor result, not an API error.
    const outcome: ProbeOutcome = {
      ok: false,
      status: null,
      latencyMs: Math.round(PROBE_TIMEOUT_MS),
      finalUrl: target.toString(),
      redirected: false,
      hops: 0,
      server: null,
      contentType: null,
      sizeBytes: null,
      error:
        cause instanceof Error && cause.name === "AbortError" ? "Timed out" : message,
      checkedAt: Date.now(),
    };
    return NextResponse.json(outcome, { headers: { "Cache-Control": "no-store" } });
  }
}
