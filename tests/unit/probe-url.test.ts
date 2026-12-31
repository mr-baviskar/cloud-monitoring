import { describe, expect, it } from "vitest";

import { SsrfError, assertUrlAllowed } from "@/server/http/probe";

function allow(url: string) {
  assertUrlAllowed(new URL(url));
}

describe("assertUrlAllowed (scheme + host validation)", () => {
  it("allows http and https URLs on public hosts", () => {
    expect(() => allow("https://example.com/health")).not.toThrow();
    expect(() => allow("http://example.com:8080/path?x=1")).not.toThrow();
    expect(() => allow("https://8.8.8.8/")).not.toThrow();
    expect(() => allow("https://[2606:4700:4700::1111]/")).not.toThrow();
  });

  it("rejects non-http(s) schemes", () => {
    for (const url of [
      "ftp://example.com/",
      "file:///etc/passwd",
      "gopher://example.com/",
      "ws://example.com/",
    ]) {
      expect(() => allow(url), url).toThrow(SsrfError);
    }
  });

  it("rejects localhost, loopback and internal names", () => {
    for (const url of [
      "http://localhost/",
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://app.localhost/",
      "http://service.internal/",
      "http://host.local/",
    ]) {
      expect(() => allow(url), url).toThrow(SsrfError);
    }
  });

  it("rejects cloud metadata endpoints by IP and hostname", () => {
    for (const url of [
      "http://169.254.169.254/latest/meta-data/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://[fe80::1]/",
    ]) {
      expect(() => allow(url), url).toThrow(SsrfError);
    }
  });

  it("rejects private IPv4 and IPv6 literals", () => {
    for (const url of [
      "http://10.0.0.1/",
      "http://192.168.1.1/",
      "http://172.20.0.1/",
      "http://100.64.0.1/",
      "http://[fc00::1]/",
    ]) {
      expect(() => allow(url), url).toThrow(SsrfError);
    }
  });

  it("rejects URLs without a host", () => {
    // `new URL("http://")` throws before we even reach the guard.
    expect(() => new URL("http://")).toThrow();
  });
});
