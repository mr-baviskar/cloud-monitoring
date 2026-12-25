import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Standalone output keeps the self-hosted Docker image small. It is only
  // enabled for Docker builds (DOCKER_BUILD=1); Vercel builds normally.
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  // ESLint is not part of the build pipeline here; `tsc --noEmit`
  // (npm run typecheck) is the source of truth for correctness.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
