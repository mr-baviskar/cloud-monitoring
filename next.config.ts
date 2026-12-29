import type { NextConfig } from "next";

/**
 * Content-Security-Policy.
 *
 * Next.js injects inline bootstrap/hydration scripts and inline styles, so
 * `'unsafe-inline'` (and `'unsafe-eval'`, required by the dev overlay and some
 * runtime paths) remain necessary without a nonce pipeline. Everything that
 * *can* be locked down is: framing, object/embed, base-tag hijacking, form
 * targets and the resource origins the app is allowed to talk to.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Standalone output keeps the self-hosted Docker image small. It is only
  // enabled for Docker builds (DOCKER_BUILD=1); Vercel builds normally.
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  // ESLint is not part of the build pipeline here; `tsc --noEmit`
  // (npm run typecheck) is the source of truth for correctness.
  eslint: { ignoreDuringBuilds: true },
  // Security headers applied to every response. A strict, nonce-free CSP that
  // still blocks framing, plugins and base-tag injection; plus the standard
  // hardening headers (nosniff, referrer policy, HSTS, permissions policy).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
