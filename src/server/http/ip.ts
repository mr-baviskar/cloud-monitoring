import { isIP } from "node:net";

/**
 * IP address classification used by the SSRF guard.
 *
 * `isPublicIp` returns `true` only for globally-routable addresses. Everything
 * else (loopback, private, link-local, CGNAT, unique-local, multicast, reserved,
 * NAT64 and IPv4-mapped forms of the above) is blocked. This is deliberately
 * allow-listed-by-exclusion and is covered by tests.
 */

type Ipv4 = [number, number, number, number];

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function parseIpv4(input: string): Ipv4 | null {
  const match = IPV4_RE.exec(input.trim());
  if (!match) return null;
  const octets = match.slice(1).map((part) => Number.parseInt(part, 10));
  if (octets.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return null;
  // Reject leading zeros (e.g. 010.0.0.1) — ambiguous octal forms.
  if (match.slice(1).some((part) => part.length > 1 && part.startsWith("0"))) return null;
  return octets as Ipv4;
}

function ipv4InCidr(octets: Ipv4, base: Ipv4, prefix: number): boolean {
  const toInt = (o: Ipv4) => ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (toInt(octets) & mask) === (toInt(base) & mask);
}

const BLOCKED_IPV4: { base: Ipv4; prefix: number; label: string }[] = [
  { base: [0, 0, 0, 0], prefix: 8, label: "this-network" },
  { base: [10, 0, 0, 0], prefix: 8, label: "private" },
  { base: [100, 64, 0, 0], prefix: 10, label: "cgnat" },
  { base: [127, 0, 0, 0], prefix: 8, label: "loopback" },
  { base: [169, 254, 0, 0], prefix: 16, label: "link-local" },
  { base: [172, 16, 0, 0], prefix: 12, label: "private" },
  { base: [192, 0, 0, 0], prefix: 24, label: "reserved" },
  { base: [192, 0, 2, 0], prefix: 24, label: "documentation" },
  { base: [192, 88, 99, 0], prefix: 24, label: "reserved" },
  { base: [192, 168, 0, 0], prefix: 16, label: "private" },
  { base: [198, 18, 0, 0], prefix: 15, label: "benchmark" },
  { base: [198, 51, 100, 0], prefix: 24, label: "documentation" },
  { base: [203, 0, 113, 0], prefix: 24, label: "documentation" },
  { base: [224, 0, 0, 0], prefix: 4, label: "multicast" },
  { base: [240, 0, 0, 0], prefix: 4, label: "reserved" },
];

/** Parse an IPv6 string into a 128-bit bigint, or null when invalid. */
export function parseIpv6(input: string): bigint | null {
  let text = input.trim().toLowerCase();
  if (text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1);
  // Strip a zone id (fe80::1%eth0).
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);
  if (text === "") return null;

  // Handle an embedded IPv4 tail (e.g. ::ffff:192.168.0.1).
  let ipv4Groups: number[] | null = null;
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = parseIpv4(tail);
    if (!v4) return null;
    ipv4Groups = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    text = `${text.slice(0, lastColon + 1)}${ipv4Groups[0].toString(16)}:${ipv4Groups[1].toString(16)}`;
  }

  const doubleColon = text.indexOf("::");
  let groups: string[];
  if (doubleColon !== -1) {
    const head = text.slice(0, doubleColon);
    const rest = text.slice(doubleColon + 2);
    const headGroups = head === "" ? [] : head.split(":");
    const restGroups = rest === "" ? [] : rest.split(":");
    const missing = 8 - headGroups.length - restGroups.length;
    if (missing < 0) return null;
    groups = [...headGroups, ...Array(missing).fill("0"), ...restGroups];
  } else {
    groups = text.split(":");
  }
  if (groups.length !== 8) return null;

  let value = 0n;
  for (const group of groups) {
    if (group.length === 0 || group.length > 4 || !/^[0-9a-f]+$/.test(group)) return null;
    value = (value << 16n) | BigInt(Number.parseInt(group, 16));
  }
  return value;
}

function ipv6InPrefix(value: bigint, base: bigint, prefix: number): boolean {
  const shift = BigInt(128 - prefix);
  return value >> shift === base >> shift;
}

/** Parse a known-valid IPv6 literal used as a CIDR base into a 128-bit bigint. */
function ipv6Base(addr: string): bigint {
  const value = parseIpv6(addr);
  if (value === null) throw new Error(`invalid IPv6 base literal: ${addr}`);
  return value;
}

const BLOCKED_IPV6: { base: bigint; prefix: number }[] = [
  { base: 0n, prefix: 128 }, // ::
  { base: 1n, prefix: 128 }, // ::1
  { base: ipv6Base("64:ff9b::"), prefix: 96 }, // NAT64
  { base: ipv6Base("100::"), prefix: 64 }, // discard-only
  { base: ipv6Base("2001:db8::"), prefix: 32 }, // documentation
  { base: ipv6Base("fc00::"), prefix: 7 }, // unique local
  { base: ipv6Base("fe80::"), prefix: 10 }, // link local
  { base: ipv6Base("ff00::"), prefix: 8 }, // multicast
];

export interface IpClassification {
  family: 4 | 6;
  public: boolean;
  reason?: string;
}

/** Classify an IP literal; returns null when the string isn't an IP. */
export function classifyIp(input: string): IpClassification | null {
  const ip = input.trim().replace(/^\[|\]$/g, "");
  const version = isIP(ip);

  if (version === 4 || (version === 0 && parseIpv4(ip))) {
    const octets = parseIpv4(ip);
    if (!octets) return null;
    for (const range of BLOCKED_IPV4) {
      if (ipv4InCidr(octets, range.base, range.prefix)) {
        return { family: 4, public: false, reason: range.label };
      }
    }
    return { family: 4, public: true };
  }

  if (version === 6 || (version === 0 && parseIpv6(ip) !== null)) {
    const value = parseIpv6(ip);
    if (value === null) return null;

    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible forms — recurse on v4.
    const v4mappedBase = ipv6Base("::ffff:0:0");
    if (ipv6InPrefix(value, v4mappedBase, 96)) {
      const embedded = Number(value & 0xffffffffn);
      const octets: Ipv4 = [
        (embedded >>> 24) & 0xff,
        (embedded >>> 16) & 0xff,
        (embedded >>> 8) & 0xff,
        embedded & 0xff,
      ];
      for (const range of BLOCKED_IPV4) {
        if (ipv4InCidr(octets, range.base, range.prefix)) {
          return { family: 6, public: false, reason: `ipv4-mapped ${range.label}` };
        }
      }
      return { family: 6, public: true };
    }

    for (const range of BLOCKED_IPV6) {
      if (ipv6InPrefix(value, range.base, range.prefix)) {
        return { family: 6, public: false, reason: "reserved" };
      }
    }
    return { family: 6, public: true };
  }

  return null;
}

/** True only when `input` is an IP literal in a globally-routable range. */
export function isPublicIp(input: string): boolean {
  return classifyIp(input)?.public === true;
}
