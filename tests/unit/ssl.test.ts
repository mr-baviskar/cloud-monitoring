import { describe, expect, it } from "vitest";

import { daysUntil, inspectCertificate } from "@/server/http/ssl";

describe("daysUntil (SSL expiry)", () => {
  const from = new Date("2026-01-01T00:00:00.000Z");

  it("counts whole days until expiry", () => {
    expect(daysUntil(new Date("2026-01-31T00:00:00.000Z"), from)).toBe(30);
    expect(daysUntil(new Date("2026-01-01T23:59:59.000Z"), from)).toBe(0);
  });

  it("is negative when already expired", () => {
    expect(daysUntil(new Date("2025-12-31T00:00:00.000Z"), from)).toBe(-1);
  });
});

describe("inspectCertificate (guard behaviour, no network)", () => {
  it("refuses non-https targets", async () => {
    const info = await inspectCertificate("http://example.com/");
    expect(info.ok).toBe(false);
    expect(info.error).toBe("Target is not HTTPS");
  });

  it("refuses an invalid URL", async () => {
    const info = await inspectCertificate("not a url");
    expect(info.ok).toBe(false);
    expect(info.error).toBe("Invalid URL");
  });

  it("refuses private/internal hosts via the SSRF guard", async () => {
    const info = await inspectCertificate("https://localhost/");
    expect(info.ok).toBe(false);
    expect(info.error).toMatch(/not allowed|private|reserved/i);
  });
});
