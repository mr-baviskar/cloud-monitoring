import { resolve4, resolve6 } from "node:dns/promises";

import { isPublicIp } from "@/server/http/ip";

export interface DnsLookupResult {
  ok: boolean;
  /** Public A/AAAA records only — private/internal addresses are never returned. */
  addresses: string[];
  lookupMs: number | null;
  error: string | null;
}

/**
 * Resolve a hostname's public A/AAAA records and time the lookup. Private and
 * internal addresses are filtered out so the API never exposes internal network
 * topology.
 */
export async function resolveDns(hostname: string): Promise<DnsLookupResult> {
  const clean = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const started = performance.now();
  const errors: string[] = [];
  const addresses: string[] = [];

  const [v4, v6] = await Promise.allSettled([
    resolve4(clean, { ttl: true }),
    resolve6(clean, { ttl: true }),
  ]);

  for (const result of [v4, v6]) {
    if (result.status === "fulfilled") {
      for (const record of result.value) {
        if (isPublicIp(record.address)) addresses.push(record.address);
      }
    } else {
      const code = (result.reason as NodeJS.ErrnoException)?.code ?? "ERROR";
      // ENODATA just means "no records of this family" — not a failure.
      if (code !== "ENODATA" && code !== "ENOTFOUND") errors.push(code);
    }
  }

  const lookupMs = Math.round(performance.now() - started);
  const unique = Array.from(new Set(addresses));

  if (unique.length === 0) {
    return {
      ok: false,
      addresses: [],
      lookupMs,
      error: errors[0] ?? "No public DNS records found",
    };
  }
  return { ok: true, addresses: unique, lookupMs, error: null };
}
