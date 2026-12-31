import tls from "node:tls";

import { assertUrlAllowed, pinningLookup, resolvePublicAddresses } from "@/server/http/probe";

export interface SslCertificateInfo {
  ok: boolean;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  /** Human-readable error when the TLS handshake failed. */
  error: string | null;
}

const DEFAULT_PORT = 443;

const MS_PER_DAY = 86_400_000;

/** Whole days from `from` until `validTo` (negative when already expired). */
export function daysUntil(validTo: Date, from: Date = new Date()): number {
  return Math.floor((validTo.getTime() - from.getTime()) / MS_PER_DAY);
}

/**
 * Perform a real TLS handshake and read the peer certificate. The hostname is
 * resolved through the same SSRF guard as HTTP probes, so certificates for
 * private/internal hosts are never inspected.
 */
export async function inspectCertificate(
  targetUrl: string,
  timeoutMs = 10_000,
): Promise<SslCertificateInfo> {
  const empty: SslCertificateInfo = {
    ok: false,
    issuer: null,
    subject: null,
    validFrom: null,
    validTo: null,
    daysRemaining: null,
    error: null,
  };

  let url: URL;
  try {
    url = new URL(targetUrl);
  } catch {
    return { ...empty, error: "Invalid URL" };
  }
  if (url.protocol !== "https:") {
    return { ...empty, error: "Target is not HTTPS" };
  }

  let hostname: string;
  try {
    assertUrlAllowed(url);
    hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    await resolvePublicAddresses(hostname);
  } catch (cause) {
    return { ...empty, error: cause instanceof Error ? cause.message : "Blocked by SSRF guard" };
  }

  return new Promise<SslCertificateInfo>((resolve) => {
    const socket = tls.connect(
      {
        host: hostname,
        servername: hostname,
        port: url.port ? Number(url.port) : DEFAULT_PORT,
        rejectUnauthorized: true,
        lookup: pinningLookup as never,
        timeout: timeoutMs,
      },
      () => {
        const cert = socket.getPeerCertificate(false);
        socket.end();
        if (!cert || Object.keys(cert).length === 0) {
          resolve({ ...empty, error: "No certificate presented" });
          return;
        }
        const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
        const validFrom = cert.valid_from ? new Date(cert.valid_from) : null;
        const daysRemaining = validTo !== null ? daysUntil(validTo) : null;
        const issuerParts = cert.issuer ? Object.values(cert.issuer).filter(Boolean) : [];
        const subjectParts = cert.subject ? Object.values(cert.subject).filter(Boolean) : [];
        resolve({
          ok: true,
          issuer: issuerParts.length > 0 ? issuerParts.join(", ") : null,
          subject: subjectParts.length > 0 ? subjectParts.join(", ") : null,
          validFrom: validFrom ? validFrom.toISOString() : null,
          validTo: validTo ? validTo.toISOString() : null,
          daysRemaining,
          error: null,
        });
      },
    );

    const fail = (message: string) => {
      socket.destroy();
      resolve({ ...empty, error: message });
    };
    socket.on("error", (err: Error) => fail(err.message));
    socket.on("timeout", () => fail("TLS handshake timed out"));
  });
}
