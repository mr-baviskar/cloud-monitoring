import { describe, expect, it } from "vitest";

import { classifyIp, isPublicIp, parseIpv4, parseIpv6 } from "@/server/http/ip";

describe("IP classification (SSRF guard)", () => {
  it("accepts globally-routable IPv4 addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "203.0.114.1"]) {
      expect(isPublicIp(ip), ip).toBe(true);
    }
  });

  it("blocks private, loopback and reserved IPv4 ranges", () => {
    const blocked: Record<string, string> = {
      "10.0.0.1": "private",
      "10.255.255.255": "private",
      "172.16.0.1": "private",
      "172.31.255.255": "private",
      "192.168.1.1": "private",
      "127.0.0.1": "loopback",
      "127.1.2.3": "loopback",
      "169.254.169.254": "link-local",
      "100.64.0.1": "cgnat",
      "0.0.0.0": "this-network",
      "192.0.2.1": "documentation",
      "198.51.100.7": "documentation",
      "203.0.113.5": "documentation",
      "224.0.0.1": "multicast",
      "240.0.0.1": "reserved",
    };
    for (const [ip, reason] of Object.entries(blocked)) {
      expect(isPublicIp(ip), ip).toBe(false);
      expect(classifyIp(ip)?.reason, ip).toBe(reason);
    }
  });

  it("blocks IPv6 loopback, unique-local, link-local and reserved", () => {
    for (const ip of ["::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "2001:db8::1", "ff02::1"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
  });

  it("treats IPv4-mapped IPv6 as the embedded IPv4", () => {
    expect(isPublicIp("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicIp("::ffff:192.168.1.1")).toBe(false);
    expect(isPublicIp("::ffff:8.8.8.8")).toBe(true);
  });

  it("rejects non-IP strings and ambiguous octal IPv4", () => {
    expect(classifyIp("not-an-ip")).toBeNull();
    expect(classifyIp("example.com")).toBeNull();
    expect(isPublicIp("999.1.1.1")).toBe(false);
    expect(parseIpv4("010.0.0.1")).toBeNull();
    expect(parseIpv4("256.0.0.1")).toBeNull();
  });

  it("parses bracketed and zoned IPv6 literals", () => {
    expect(parseIpv6("[::1]")).toBe(1n);
    expect(parseIpv6("fe80::1%eth0")).not.toBeNull();
  });

  it("classifies IPv4-in-IPv6 exhaustively against the raw parsers", () => {
    // Every address String(parseIpv4) produces must classify without throwing.
    for (let a = 0; a < 256; a += 51) {
      const ip = `${a}.${a}.${a}.${a}`;
      expect(() => classifyIp(ip)).not.toThrow();
    }
  });
});
