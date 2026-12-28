# syntax=docker/dockerfile:1

# =============================================================================
# Sentinel — multi-stage build with two named targets:
#   * web    (final, default) — minimal Next.js standalone production image
#   * worker                  — long-running monitor worker + migration runner
#
# Build the default (web) image:   docker build -t sentinel-web .
# Build the worker image:          docker build --target worker -t sentinel-worker .
# =============================================================================

########## Stage 1: dependencies ##########
# Installs BOTH dependencies and devDependencies (tsx, drizzle-kit, typescript).
# The worker image relies on this so it can run the TypeScript entry directly.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

########## Stage 2: build (web) ##########
FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    DOCKER_BUILD=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

########## Stage 3: worker ##########
# Runs the monitoring worker (`tsx worker/index.ts`) and can also apply
# migrations (`npm run migrate`). It needs the full node_modules (tsx +
# drizzle-orm) plus the tsconfig (for the `@/*` path alias), src, worker,
# scripts and the drizzle migrations folder.
FROM node:22-alpine AS worker
WORKDIR /app
ENV NODE_ENV=production \
    WORKER_METRICS_PORT=9464

RUN addgroup -g 1001 -S nodejs && adduser -S sentinel -u 1001

COPY --from=deps --chown=sentinel:nodejs /app/node_modules ./node_modules
COPY --chown=sentinel:nodejs package.json package-lock.json ./
COPY --chown=sentinel:nodejs tsconfig.json drizzle.config.ts ./
COPY --chown=sentinel:nodejs src ./src
COPY --chown=sentinel:nodejs worker ./worker
COPY --chown=sentinel:nodejs scripts ./scripts
COPY --chown=sentinel:nodejs drizzle ./drizzle

USER sentinel
EXPOSE 9464

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:9464/health >/dev/null 2>&1 || exit 1

CMD ["node", "--import", "tsx", "worker/index.ts"]

########## Stage 4: web (final) ##########
# Minimal runtime for the Next.js standalone server. Kept LAST so a plain
# `docker build` produces the web image.
FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
