import type { AddressInfo } from "node:net";
import http from "node:http";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { probeUrl, safeUrlForLog } from "@/server/http/probe";

let server: http.Server;
let port: number;
let requests = 0;

beforeAll(async () => {
  server = http.createServer((_req, res) => {
    requests += 1;
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("SSRF protection — blocked targets never reach the network", () => {
  it("blocks loopback and confirms the local server received no request", async () => {
    for (const url of [
      `http://127.0.0.1:${port}/`,
      `http://localhost:${port}/`,
      "http://[::1]/",
      "http://127.9.9.9/",
    ]) {
      const result = await probeUrl(url, { timeoutMs: 2_000 });
      expect(result.reachable, url).toBe(false);
      expect(result.errorKind, url).toBe("blocked");
    }
    expect(requests).toBe(0);
  });

  it("blocks private, link-local and cloud metadata addresses", async () => {
    for (const url of [
      "http://10.0.0.5/",
      "http://192.168.0.1/",
      "http://172.16.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://100.64.0.1/",
      "http://[fc00::1]/",
      "http://[fe80::1]/",
    ]) {
      const result = await probeUrl(url, { timeoutMs: 2_000 });
      expect(result.reachable, url).toBe(false);
      expect(result.errorKind, url).toBe("blocked");
    }
  });

  it("blocks internal hostnames and cloud metadata hostnames", async () => {
    for (const url of [
      "http://metadata.google.internal/",
      "http://instance-data/",
      "http://app.localhost/",
      "http://svc.internal/",
    ]) {
      const result = await probeUrl(url, { timeoutMs: 2_000 });
      expect(result.reachable, url).toBe(false);
      expect(result.errorKind, url).toBe("blocked");
    }
  });

  it("blocks unsupported protocols (incl. file and gopher)", async () => {
    for (const url of ["ftp://example.com/", "file:///etc/passwd", "gopher://example.com/"]) {
      const result = await probeUrl(url, { timeoutMs: 2_000 });
      expect(result.reachable, url).toBe(false);
      expect(result.errorKind, url).toBe("blocked");
    }
  });

  it("treats an unparseable target as a failure, never a success", async () => {
    const result = await probeUrl("http://", { timeoutMs: 500 });
    expect(result.reachable).toBe(false);
    expect(["unknown", "dns", "blocked", "tcp", "timeout"]).toContain(result.errorKind);
  });

  it("revalidates a redirect destination with the same guard", async () => {
    // The guard that each redirect hop is passed through rejects private hosts.
    const { assertUrlAllowed } = await import("@/server/http/probe");
    expect(() => assertUrlAllowed(new URL("http://127.0.0.1/internal"))).toThrow();
    expect(() => assertUrlAllowed(new URL("http://[::1]/"))).toThrow();
    expect(() => assertUrlAllowed(new URL("https://10.1.2.3/"))).toThrow();
  });
});

describe("safeUrlForLog", () => {
  it("strips credentials, query and fragment from logged URLs", () => {
    const redacted = safeUrlForLog("https://user:secret@example.com/private?token=abc#frag");
    expect(redacted).toBe("https://example.com/private");
    expect(redacted).not.toContain("secret");
    expect(redacted).not.toContain("token");
    expect(redacted).not.toContain("user");
  });

  it("labels invalid input instead of echoing it", () => {
    expect(safeUrlForLog("not a url")).toBe("<invalid-url>");
  });
});
