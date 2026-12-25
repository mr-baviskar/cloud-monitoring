import type { ProbeOutcome } from "@/lib/types";

export class ProbeError extends Error {
  constructor(
    message: string,
    readonly code: number | string,
  ) {
    super(message);
    this.name = "ProbeError";
  }
}

/**
 * Best-effort normalisation of user input into an absolute http(s) URL.
 * Bare hosts get `https://`; anything else is rejected.
 */
export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Call the server-side probe endpoint for a single URL. */
export async function probe(url: string, signal?: AbortSignal): Promise<ProbeOutcome> {
  let res: Response;
  try {
    res = await fetch("/api/probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
      signal,
      cache: "no-store",
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ProbeError("Network unreachable", 0);
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ProbeError(data?.error ?? `Probe failed (${res.status})`, res.status);
  }
  return (await res.json()) as ProbeOutcome;
}
