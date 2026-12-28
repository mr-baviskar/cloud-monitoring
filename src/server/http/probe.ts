import { lookup as dnsLookupRaw } from "node:dns";
import type { LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { RequestOptions } from "node:https";
import { isIP } from "node:net";

import { classifyIp, isPublicIp } from "@/server/http/ip";

/** Raised when a target is refused by the SSRF guard (as opposed to failing). */
export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

export const MAX_REDIRECTS = 5;
export const MAX_BODY_BYTES = 256 * 1024;
export const DEFAULT_TIMEOUT_MS = 10_000;
export const USER_AGENT = "Sentinel-Monitor/2.0 (+https://github.com/mr-baviskar/cloud-monitoring)";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "metadata.aws.internal",
]);
const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

export interface ResolvedTarget {
  hostname: string;
  addresses: string[];
  dnsLookupMs: number | null;
}

/** Extract hostname from a URL, unwrapping IPv6 brackets and lower-casing. */
function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

/**
 * Reject a URL whose scheme or hostname is disallowed. Does not perform DNS —
 * that happens (again) at connection time in {@link pinningLookup}.
 */
export function assertUrlAllowed(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError("Only http(s) URLs can be monitored");
  }
  const hostname = hostOf(url);
  if (!hostname) throw new SsrfError("Target URL has no host");
  if (BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_SUFFIXES.some((s) => hostname.endsWith(s))) {
    throw new SsrfError("Target host is not allowed");
  }
  const literal = isIP(hostname);
  if (literal !== 0) {
    const classification = classifyIp(hostname);
    if (!classification || !classification.public) {
      throw new SsrfError("Target resolves to a private or reserved address");
    }
  }
}

/** Resolve a hostname and require every address to be public. */
export function resolvePublicAddresses(hostname: string): Promise<ResolvedTarget> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    dnsLookupRaw(hostname, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
      const dnsLookupMs = Math.round(performance.now() - started);
      if (err) {
        reject(Object.assign(new Error(err.message), { code: err.code, kind: "dns" }));
        return;
      }
      const blocked = addresses.map((a) => a.address).filter((a) => !isPublicIp(a));
      if (blocked.length > 0) {
        reject(new SsrfError("Target resolves to a private or reserved address"));
        return;
      }
      if (addresses.length === 0) {
        reject(Object.assign(new Error("No DNS records found"), { kind: "dns" }));
        return;
      }
      resolve({ hostname, addresses: addresses.map((a) => a.address), dnsLookupMs });
    });
  });
}

/**
 * A `lookup` function handed to Node's http(s).request. It resolves once,
 * validates every address, and returns only public addresses — so the socket
 * connects to an address that was checked in the same instant it was resolved
 * (defeating DNS-rebinding TOCTOU attacks).
 */
type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

export function pinningLookup(
  hostname: string,
  options: { all?: boolean; family?: number },
  callback: LookupCallback,
): void {
  dnsLookupRaw(hostname, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
    if (err) {
      callback(err, "", 4);
      return;
    }
    const safe = addresses.filter((a) => isPublicIp(a.address));
    if (safe.length === 0) {
      const ssrf = new SsrfError("Target resolves to a private or reserved address") as NodeJS.ErrnoException;
      ssrf.code = "SSRF_BLOCKED";
      callback(ssrf, "", 4);
      return;
    }
    const requestedFamily =
      options.family === 6 || options.family === 4 ? options.family : undefined;
    const filtered = requestedFamily ? safe.filter((a) => a.family === requestedFamily) : safe;
    const chosen = filtered.length > 0 ? filtered : safe;
    if (options.all) {
      callback(null, chosen);
    } else {
      callback(null, chosen[0].address, chosen[0].family);
    }
  });
}

export type ProbeErrorKind =
  | "none"
  | "dns"
  | "tcp"
  | "tls"
  | "timeout"
  | "http"
  | "blocked"
  | "redirect"
  | "unknown";

export interface ProbeResult {
  /** True when an HTTP response was received (regardless of status code). */
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  responseSize: number | null;
  finalUrl: string;
  redirectCount: number;
  resolvedIps: string[];
  dnsLookupMs: number | null;
  contentType: string | null;
  server: string | null;
  errorKind: ProbeErrorKind;
  errorMessage: string | null;
  checkedAt: number;
}

export interface ProbeOptions {
  method?: "GET" | "HEAD";
  timeoutMs?: number;
  maxRedirects?: number;
  maxBodyBytes?: number;
  /** Follow redirects (default true). */
  followRedirects?: boolean;
}

interface HopResponse {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  location: string | null;
  size: number | null;
}

/** Collapse a possibly-repeated header into a single string. */
function headerString(headers: http.IncomingHttpHeaders, name: string): string | null {
  const raw = headers[name];
  if (raw === undefined) return null;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value ?? null;
}

function classifyNetworkError(error: NodeJS.ErrnoException): ProbeErrorKind {
  const code = error.code ?? "";
  const message = error.message ?? "";
  if (code === "SSRF_BLOCKED" || error instanceof SsrfError) return "blocked";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (code === "ETIMEDOUT" || /timed? ?out/i.test(message)) return "timeout";
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH" || code === "ENETUNREACH") {
    return "tcp";
  }
  if (
    /CERT|certificate|self[- ]signed|unable to verify|TLS|SSL|EPROTO/i.test(`${code} ${message}`)
  ) {
    return "tls";
  }
  return "unknown";
}

/** Redact a possibly-sensitive URL down to scheme+host+path for error messages. */
export function safeUrlForLog(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    return "<invalid-url>";
  }
}

/** Perform one HTTP hop (no redirect following) with DNS pinning and a size cap. */
function requestHop(url: URL, opts: ProbeOptions, deadline: number): Promise<HopResponse> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const hostname = hostOf(url);
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reject(Object.assign(new Error("Probe timed out"), { code: "ETIMEDOUT" }));
      return;
    }

    const options: RequestOptions = {
      method: opts.method ?? "GET",
      protocol: url.protocol,
      hostname,
      port: url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80,
      path: `${url.pathname}${url.search}`,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "*/*",
        // Never forward cookies or auth headers to arbitrary targets.
        "Accept-Encoding": "identity",
        Connection: "close",
      },
      // Pin DNS: only public addresses are ever returned to the socket.
      lookup: pinningLookup as unknown as RequestOptions["lookup"],
      // Enforce certificate validation explicitly.
      rejectUnauthorized: true,
      agent: false,
      timeout: remaining,
    };

    const req = transport.request(options, (res) => {
      const statusCode = res.statusCode ?? 0;
      const headers = res.headers;
      const rawLocation = headers.location;
      const location = Array.isArray(rawLocation) ? (rawLocation[0] ?? null) : (rawLocation ?? null);
      const contentLength = headers["content-length"];
      const declaredSize = contentLength && /^\d+$/.test(contentLength) ? Number(contentLength) : null;

      // HEAD responses carry no body.
      if ((opts.method ?? "GET") === "HEAD") {
        res.resume();
        res.on("end", () => resolve({ statusCode, headers, location, size: declaredSize }));
        res.on("error", reject);
        return;
      }

      const cap = opts.maxBodyBytes ?? MAX_BODY_BYTES;
      if (declaredSize !== null && declaredSize > cap) {
        // Don't download an oversized body; report the declared size.
        res.destroy();
        resolve({ statusCode, headers, location, size: declaredSize });
        return;
      }

      let size = 0;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        resolve({ statusCode, headers, location, size });
      };
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size >= cap) {
          res.destroy();
          done();
        }
      });
      res.on("end", done);
      res.on("close", done);
      res.on("error", reject);
    });

    req.on("timeout", () => {
      req.destroy(Object.assign(new Error("Probe timed out"), { code: "ETIMEDOUT" }));
    });
    req.on("error", reject);
    req.end();
  });
}

/**
 * Probe a URL end-to-end: validate, follow redirects (revalidating each hop),
 * measure real latency and payload size. Never throws for reachability failures —
 * those are returned as a {@link ProbeResult} with `reachable: false`.
 */
export async function probeUrl(target: string | URL, options: ProbeOptions = {}): Promise<ProbeResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const followRedirects = options.followRedirects ?? true;
  const started = performance.now();
  const deadline = Date.now() + timeoutMs;

  const base: ProbeResult = {
    reachable: false,
    statusCode: null,
    latencyMs: null,
    responseSize: null,
    finalUrl: typeof target === "string" ? target : target.toString(),
    redirectCount: 0,
    resolvedIps: [],
    dnsLookupMs: null,
    contentType: null,
    server: null,
    errorKind: "none",
    errorMessage: null,
    checkedAt: Date.now(),
  };

  let current: URL;
  try {
    current = target instanceof URL ? target : new URL(target);
  } catch {
    return { ...base, errorKind: "unknown", errorMessage: "Invalid URL" };
  }

  try {
    let hops = 0;
    // Follow redirects manually, re-validating every destination.
    for (;;) {
      assertUrlAllowed(current);

      // Resolve up front so we can record the public IPs even for failures.
      const resolved = await resolvePublicAddresses(hostOf(current));
      base.resolvedIps = resolved.addresses;
      base.dnsLookupMs = resolved.dnsLookupMs;

      const hop = await requestHop(current, options, deadline);

      if (followRedirects && hop.statusCode >= 300 && hop.statusCode < 400 && hop.location) {
        if (hops >= maxRedirects) {
          return {
            ...base,
            reachable: true,
            statusCode: hop.statusCode,
            latencyMs: Math.round(performance.now() - started),
            redirectCount: hops,
            contentType: headerString(hop.headers, "content-type")?.split(";")[0]?.trim() ?? null,
            server: headerString(hop.headers, "server"),
            errorKind: "redirect",
            errorMessage: `Exceeded ${maxRedirects} redirects`,
            checkedAt: Date.now(),
          };
        }
        let next: URL;
        try {
          next = new URL(hop.location, current);
        } catch {
          return {
            ...base,
            reachable: true,
            statusCode: hop.statusCode,
            latencyMs: Math.round(performance.now() - started),
            redirectCount: hops,
            errorKind: "redirect",
            errorMessage: "Invalid redirect target",
            checkedAt: Date.now(),
          };
        }
        if (next.protocol !== "http:" && next.protocol !== "https:") {
          return {
            ...base,
            reachable: true,
            statusCode: hop.statusCode,
            latencyMs: Math.round(performance.now() - started),
            redirectCount: hops,
            errorKind: "redirect",
            errorMessage: `Refused redirect to ${next.protocol} URL`,
            checkedAt: Date.now(),
          };
        }
        current = next;
        hops += 1;
        continue;
      }

      return {
        ...base,
        reachable: true,
        statusCode: hop.statusCode,
        latencyMs: Math.round(performance.now() - started),
        responseSize: hop.size,
        finalUrl: current.toString(),
        redirectCount: hops,
        contentType: headerString(hop.headers, "content-type")?.split(";")[0]?.trim() ?? null,
        server: headerString(hop.headers, "server"),
        errorKind: "none",
        errorMessage: null,
        checkedAt: Date.now(),
      };
    }
  } catch (cause) {
    const error = cause as NodeJS.ErrnoException;
    const kind = classifyNetworkError(error);
    return {
      ...base,
      latencyMs: kind === "timeout" ? timeoutMs : Math.round(performance.now() - started),
      errorKind: kind,
      errorMessage:
        kind === "timeout"
          ? "Request timed out"
          : kind === "blocked"
            ? error.message
            : error.message || "Request failed",
      checkedAt: Date.now(),
    };
  }
}
