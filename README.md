# Sentinel - Production URL Monitor

**Sentinel** is a production-oriented uptime and URL monitoring platform. It performs **real
HTTP/HTTPS checks** from an **independent background worker**, stores every result in
**PostgreSQL**, opens and resolves **incidents** from real failure/success transitions, and
delivers **real alerts** to email, Discord and Slack. The dashboard reads **only real data** —
there is no demo data, no simulated uptime and no decorative buttons.

- **Live (frontend):** <https://sentinel.yashbaviskar.me/>
- **Repository:** <https://github.com/mr-baviskar/sentinel>

> **Honesty first.** Every number in the UI is computed from rows the worker actually wrote. When
> there is no data, the UI says so. When an integration is not configured, it says
> **"Not configured"** with the exact setup requirement. Uptime is never invented.

---

## Problem & solution

**Problem.** Most "monitoring" side-projects are front-ends with fake numbers: hardcoded uptime,
random latency, simulated incidents. They cannot tell you whether *your* endpoint is up, because
nothing actually runs when the browser is closed.

**Solution.** Sentinel separates the two concerns that actually matter:

1. A **stateless Next.js frontend** (deployable to Vercel) that renders real data and accepts
   configuration.
2. An **independent, long-running Node.js worker** that probes URLs on their configured cadence,
   records results, evaluates incidents and dispatches notifications — **24/7, with no browser
   open**.

---

## Features

### Monitoring
- Real `GET`/`HEAD` requests executed server-side by the worker (never the browser).
- Configurable **interval** (30s, 1m, 5m, 10m, 30m, 1h), **timeout**, **expected status code**,
  **latency budget**, and **failure/recovery thresholds**.
- Real **latency** and **response size** measured per check.
- Failure classification: **DNS**, **TCP/connect**, **TLS**, **timeout**, **HTTP status mismatch**.
- Overlap prevention (one in-flight check per monitor), bounded **concurrency**, **graceful
  shutdown** and restart safety.
- **Manual "Check now"** that performs a genuine request and persists the result.
- Last-check and next-scheduled-check are shown from the database.

### Incidents
- Incidents **open** after N consecutive real failures and **resolve** after M consecutive real
  successes (both configurable per monitor).
- No duplicate active incident per monitor; real start/resolve timestamps and durations; real
  error cause captured.
- **Acknowledgement**, **manual resolve**, and **maintenance windows** that suppress alerts while
  preserving the incident record.

### Dashboard & analytics
- Overview: total / operational / down / paused monitors, active & resolved incidents, average
  response time, and real uptime.
- Monitor detail: current status, config, last/next check, HTTP code, latency, response size, error
  reason, check history and incident history.
- Analytics: response-time and uptime series, success/failure distribution, incident timeline, and
  mathematically correct **P50/P95/P99** (`percentile_cont`) over selectable ranges (1h/24h/7d/30d).
  Gaps are shown as gaps — never back-filled with random values.

### Interface & UX
- **Fully responsive shell** — adaptive sidebar/drawer navigation, mobile top-bar menu, and
  layouts that reflow cleanly from small phones to wide desktops (tables degrade to stacked cards on
  mobile instead of overflowing).
- **Animated, honest metrics** — KPI values use a SmoothUI-style number-flow tween on mount and morph
  when live data updates; motion respects `prefers-reduced-motion` and renders at rest for users who
  opt out.
- **Interactive charts** — crosshair tooltips, keyboard navigation and `aria-label`s, so the data is
  usable by pointer, keyboard and screen-reader users alike.
- **Live data** — the dashboards and the monitor detail view auto-refresh on a short interval
  (15–30s) and re-fetch on focus, with a manual **Refresh** button always available; polling pauses
  while the tab is hidden.
- **Consistent, compact components** — tone-role chips, dense stat tiles that never overflow, and a
  unified dark/light token system.
- **Accessibility foundations** — visible `focus-visible` rings on every interactive control
  (buttons, links, switches, dialogs, segmented tabs, charts), arrow-key navigation for segmented
  tabs, semantic labels on the status orb and charts, an `sr-only` caption on the check log, and slim
  themed scrollbars so scrollable regions keep a scroll affordance.

### Validation & input safety
- **Two-layer validation** — every form validates inline in the browser for instant, per-field
  feedback, and the server re-validates every request authoritatively with Zod in
  [`server/validation.ts`](file:///workspace/src/server/validation.ts).
- Client rules in [`src/lib/validation.ts`](file:///workspace/src/lib/validation.ts) mirror the
  server constraints (URL scheme + blocked-host checks, numeric ranges, interval allow-list, email
  format, https-only webhooks, maintenance `end > start`).
- Invalid fields get an inline message and `aria-invalid`, errors clear as you type, and the client is
  never trusted — a request that slips past the browser is still rejected with a `400` + `details`.

### SSL & DNS
- Live **TLS certificate** inspection: validity, issuer, subject, expiry and days remaining.
- Live **DNS** resolution: status, public A/AAAA addresses and lookup time. Private/internal
  addresses are never displayed.

### Notifications
- Channels: **Email** (Resend or SMTP), **Discord** webhooks, **Slack** incoming webhooks.
- Events: **monitor down**, **monitor recovered**, **SSL expiring**, optional latency threshold.
- Real delivery with provider response validation — **"Delivered" is only shown when the provider
  accepted the message**.
- Duplicate-alert suppression, delivery history, per-channel **Test** button, and encrypted-at-rest
  channel configuration.

### Security
- **SSRF-hardened probe**: only `http(s)`, blocks loopback/private/link-local/reserved/cloud-metadata
  addresses (IPv4 **and** IPv6), validates DNS results, pins resolution to defeat **DNS rebinding**,
  re-validates **every redirect**, caps redirect count and response size, and enforces timeouts.
- **Hardened HTTP surface**: a strict `Content-Security-Policy` plus `Strict-Transport-Security`,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` on every
  response; a same-origin (CSRF) guard on all state-changing API routes.
- **Outbound webhook SSRF guard**: notification webhooks must be `https` and resolve only to
  globally-routable addresses, so a channel can't be aimed at internal services or cloud metadata.
- **Auth**: bcrypt password hashing, HS256 JWT session cookies, per-user ownership checks on every
  route.
- API **rate limiting** (including the anonymous `/api/probe`), Zod request-body validation,
  sanitized error responses, and AES-256-GCM encryption of stored channel secrets.

### Platform
- Drizzle ORM schema + SQL **migrations**; indexed, FK-constrained, paginated queries.
- **Prometheus** metrics + optional **Grafana** dashboard.
- **Docker / Docker Compose** (web + worker + Postgres, optional observability profile).
- **Terraform** for an AWS worker host (VPC, security groups, EC2, IAM, CloudWatch logs).
- **GitHub Actions** CI: typecheck, lint, build, tests, Docker build, Terraform fmt/validate,
  `npm audit`, Gitleaks, Trivy, Checkov, TFLint.

---

## Architecture

The frontend can run on Vercel (ephemeral serverless functions) while the worker runs on any
always-on host. They share one PostgreSQL database.

```mermaid
graph TD
    subgraph Client
        Browser["Browser<br/>dashboard · charts · forms"]
    end

    subgraph Vercel["Vercel (serverless)"]
        Web["Next.js App Router<br/>Route Handlers<br/>auth · CRUD · analytics"]
    end

    subgraph Host["Always-on host (Docker / VM / AWS)"]
        Worker["Monitoring Worker<br/>scheduler · probe · incidents · alerts"]
        Metrics["/metrics · /health"]
    end

    DB[("PostgreSQL")]
    Targets["Monitored URLs"]
    Providers["Email (Resend/SMTP)<br/>Discord · Slack"]

    Browser -->|HTTPS + session cookie| Web
    Web -->|Drizzle| DB
    Worker -->|Drizzle| DB
    Worker -->|real HTTP/HTTPS| Targets
    Worker -->|real alerts| Providers
    Worker --> Metrics
    Prometheus["Prometheus"] --> Metrics
    Prometheus --> Grafana["Grafana"]
```

**Why the split?** Vercel serverless functions are not permanent background workers — they only run
on a request. Monitoring that must continue when the browser is closed therefore lives in the
independent worker, which is deployed separately.

---

## Technology stack

| Layer | Choice |
| :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript 5.8 |
| Styling | Tailwind CSS v4 design system + `motion/react` (SmoothUI-inspired: animated number-flow, tone-role chips, accessible charts) |
| Database | PostgreSQL (Supabase-compatible) via Drizzle ORM + `postgres` |
| Validation | Zod v4 (server) + shared client rules in `src/lib/validation.ts` |
| Auth | `jose` (HS256 JWT cookie) + `bcryptjs` |
| Metrics | `prom-client` |
| Email | `nodemailer` (SMTP) and Resend HTTP API |
| Worker | Node.js 22 + `tsx` |
| Tests | Vitest 5 with PGlite (in-process PostgreSQL) |
| Infra | Docker, Docker Compose, Terraform, Prometheus, Grafana |

---

## Screenshots

Sentinel is a live application. Rather than commit stale or mock images, view the running product
at **<https://sentinel.yashbaviskar.me/>**. (The dashboard requires `DATABASE_URL` + `SESSION_SECRET` to
be configured on the deployment.)

---

## Project structure

```text
.
├── src/
│   ├── app/
│   │   ├── api/                     # Route handlers (see API reference below)
│   │   ├── dashboard/               # Authenticated app (overview, analytics, incidents, settings)
│   │   ├── login/ · register/       # Auth pages
│   │   ├── monitor/ · watch/[id]/   # Anonymous, browser-local monitoring (clearly limited mode)
│   │   └── docs/                    # In-app documentation
│   ├── components/                  # dashboard, landing, focus, shell, status, ui primitives, motion
│   ├── hooks/ · lib/ · providers/   # client utils, typed API client, form validation, session/theme
│   └── server/
│       ├── auth/                    # sessions, password hashing, ownership guards
│       ├── db/                      # Drizzle schema + client
│       ├── http/                    # probe, SSRF/IP classification, DNS, TLS
│       ├── notifications/           # providers, formatting, dispatch service
│       ├── analytics.ts · monitors.ts · incidents.ts · metrics.ts
│       └── env.ts · validation.ts · crypto.ts · rate-limit.ts
├── worker/                          # independent monitoring worker (scheduler + entry)
├── tests/                           # unit · integration · security (Vitest)
├── drizzle/                         # SQL migrations
├── terraform/                       # modules + dev/prod environments
├── docker/                          # Prometheus + Grafana provisioning
├── Dockerfile · docker-compose.yml
└── .github/workflows/ci.yml
```

---

## Installation (local development)

Requirements: **Node.js 22+** and a PostgreSQL database (local, Docker or Supabase).

```bash
git clone https://github.com/mr-baviskar/cloud-monitoring.git
cd cloud-monitoring
npm install
cp .env.example .env          # then edit DATABASE_URL and SESSION_SECRET
npm run migrate               # apply migrations
npm run dev                   # http://localhost:3000
```

Open a second terminal for the background worker:

```bash
npm run worker
```

Scripts:

```bash
npm run dev            # Next.js dev server
npm run build          # production build
npm run start          # serve the production build
npm run worker         # run the monitoring worker
npm run migrate        # apply Drizzle migrations
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm run test           # Vitest (unit + integration + security)
npm run db:generate    # generate a migration from the schema
```

---

## Environment variables

See [`.env.example`](file:///workspace/.env.example) for the full, commented list.

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | **Yes** (persistence + worker) | PostgreSQL / Supabase connection string. Without it, APIs return an honest `503`. |
| `SESSION_SECRET` | **Yes** (auth + channel encryption) | Signs session JWTs. Generate with `openssl rand -base64 32`. |
| `ENCRYPTION_KEY` | Optional | Dedicated AES-256-GCM key for channel configs; falls back to `SESSION_SECRET`. |
| `APP_URL` | Optional | Base URL used in notification links. |
| `WORKER_CONCURRENCY` | Optional | Concurrent checks (default `5`). |
| `WORKER_POLL_INTERVAL_MS` | Optional | Scheduler poll cadence (default `5000`). |
| `WORKER_METRICS_PORT` | Optional | Worker `GET /metrics` + `GET /health` port (default `9464`). |
| `WORKER_REGION` | Optional | Informational region label recorded on checks. |
| `MONITOR_DEFAULT_TIMEOUT_MS` | Optional | Default per-request timeout. |
| `RESEND_API_KEY` + `RESEND_FROM` | Optional | Email via Resend. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` | Optional | Email via SMTP. |
| `DISCORD_WEBHOOK_URL` / `SLACK_WEBHOOK_URL` | Optional | Workspace-default webhooks. |
| `SENTINEL_ALLOW_PRIVATE_WEBHOOKS` | Optional | Self-hosted opt-in (`true`) to allow webhooks to private/loopback hosts. Off by default. |
| `PROMETHEUS_METRICS_TOKEN` | Optional | Protects `GET /api/metrics` with `Authorization: Bearer`. |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Optional | Only if you deploy on Supabase. **Never expose the service-role key to the browser.** |

**Required vs. optional.** Only `DATABASE_URL` and `SESSION_SECRET` are required. Every notification
integration is optional; when absent, its channel shows **"Not configured"** and test sends report
the exact missing requirement instead of a false success.

---

## Database setup

```bash
# Local Postgres via Docker
docker run -d --name sentinel-pg -p 5432:5432 \
  -e POSTGRES_USER=sentinel -e POSTGRES_PASSWORD=sentinel -e POSTGRES_DB=sentinel \
  postgres:16-alpine

# then
npm run migrate
```

Tables (all with foreign keys and indexes): `users`, `monitors`, `monitoring_checks`, `incidents`,
`notification_channels`, `notification_events`, `maintenance_windows`. Migrations live in
[`drizzle/`](file:///workspace/drizzle). No seed data is inserted — the dashboards stay empty until
the worker records real checks.

---

## Docker

The image is multi-stage and ships **two targets**: `web` (default, Next.js standalone) and
`worker`.

```bash
# Build images
docker build -t sentinel-web .                     # web (default target)
docker build --target worker -t sentinel-worker .  # worker

# Full stack (web + worker + Postgres)
cp .env.example .env
docker compose up -d --build

# Apply migrations inside the stack
docker compose run --rm worker npm run migrate

# With observability (Prometheus + Grafana)
docker compose --profile observability up -d --build

# Stop
docker compose --profile observability down
```

Both images run as a **non-root user**, expose **health checks**, and handle **graceful shutdown**.
Services: `web` (:3000), `worker` (:9464 metrics), `postgres` (:5432), optional `prometheus` (:9090)
and `grafana` (:3001).

---

## Worker setup

The worker is a standalone Node process — deploy it anywhere that stays running:

```bash
# Development
npm run worker

# Docker (worker target)
docker run --env-file .env sentinel-worker

# systemd (VPS) — see docs for a unit file
```

It performs real checks on each monitor's cadence, records results, transitions incidents and
sends alerts. **Sentinel only claims 24/7 monitoring while this process is actually running.**

---

## API reference

All endpoints are Next.js Route Handlers under `/api`. Authenticated routes read the
`sentinel_session` cookie and scope every query to the signed-in user. Errors use a consistent
`{ "error": string, "details"?: unknown }` shape. List endpoints accept `?limit` and `?offset`.

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Liveness + configuration summary. |
| `GET` | `/api/config/status` | Which integrations are configured (booleans only). |
| `GET` | `/api/metrics` | Prometheus exposition (token-protected when configured). |
| `POST` | `/api/auth/register` | Create an account (rate limited). |
| `POST` | `/api/auth/login` | Start a session. |
| `POST` | `/api/auth/logout` | End the session. |
| `GET` | `/api/auth/me` | Current user. |
| `GET` `POST` | `/api/monitors` | List / create monitors. |
| `GET` `PATCH` `DELETE` | `/api/monitors/:id` | Read / update / delete a monitor. |
| `GET` | `/api/monitors/:id/checks` | Paginated check history. |
| `GET` | `/api/monitors/:id/incidents` | Incidents for a monitor. |
| `POST` | `/api/monitors/:id/check` | Run a **real** check immediately. |
| `GET` | `/api/monitors/:id/ssl` | Live TLS certificate inspection. |
| `GET` | `/api/monitors/:id/dns` | Live DNS resolution. |
| `GET` `POST` | `/api/monitors/:id/maintenance` | List / create maintenance windows. |
| `GET` | `/api/incidents` | List incidents (`?status=open\|resolved`). |
| `PATCH` | `/api/incidents/:id` | Acknowledge or resolve (`{ action }`). |
| `GET` `POST` | `/api/notifications` | List / create notification channels. |
| `PATCH` `DELETE` | `/api/notifications/:id` | Toggle / delete a channel. |
| `POST` | `/api/notifications/test` | Send a **real** test notification. |
| `GET` | `/api/analytics` | Analytics (`?range=1h\|24h\|7d\|30d`, optional `?monitorId`). |
| `POST` | `/api/probe` | Anonymous one-off probe (SSRF-hardened). |

In-app documentation: [`/docs`](file:///workspace/src/app/docs/page.tsx).

---

## Security

- **SSRF protection** is the core concern, since Sentinel fetches arbitrary URLs. See
  [§9 of the probe implementation](file:///workspace/src/server/http/probe.ts) and
  [`ip.ts`](file:///workspace/src/server/http/ip.ts): scheme allow-listing, IPv4/IPv6 private-range
  blocking, cloud-metadata blocking, DNS validation, **DNS-rebinding pinning**, redirect
  re-validation with a hop cap, response-size caps and enforced timeouts. The anonymous
  [`/api/probe`](file:///workspace/src/app/api/probe/route.ts) endpoint reuses the same engine and is
  rate-limited per client.
- **Outbound webhook SSRF guard**: notification delivery (Discord/Slack) validates the channel URL
  through the same SSRF rules — `https` only, no blocked hostnames, and every resolved address must
  be globally routable — so a channel can't be pointed at internal services or cloud metadata. For
  self-hosted deployments that intentionally target an internal relay, set
  `SENTINEL_ALLOW_PRIVATE_WEBHOOKS=true` (off by default; never enable it on a public deployment).
- **Security headers / CSP**: [`next.config.ts`](file:///workspace/next.config.ts) sets a strict
  `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy` and a locked-down `Permissions-Policy` on every route.
- **CSRF / same-origin guard**: [`route()`](file:///workspace/src/server/api.ts) rejects
  cross-origin state-changing requests before any handler runs.
- **Authentication** with bcrypt and signed JWT cookies; every monitor/incident/channel is scoped to
  its owner.
- **Rate limiting** on registration, monitor creation, channel creation, test sends, manual
  checks and the anonymous probe.
- **Two-layer input validation** — inline client checks for instant feedback plus authoritative
  server-side Zod validation; the browser is never trusted.
- **Secrets** are read only from the environment; channel configurations are encrypted with
  AES-256-GCM; API status endpoints expose booleans, never keys, and errors are sanitized (for
  example `/api/health` reports "Database unavailable" rather than a driver message).
- The anonymous browser-local mode ([/monitor](file:///workspace/src/app/monitor/page.tsx)) is
  clearly labelled as **not** persistent 24/7 monitoring.

---

## Testing

```bash
npm run test            # all suites
npm run test:coverage   # with coverage
```

- **Unit** — client & server URL/form validation, IP classification, uptime & percentile math, status
  evaluation, incident transitions, notification formatting, SSL expiry.
- **Integration** — DB operations, API endpoints, auth, monitor lifecycle, real check execution
  against controlled targets, incident open/recovery, notification handling (PGlite-backed).
- **Security** — SSRF cases (localhost, `127.0.0.1`, IPv6 loopback, private ranges, metadata
  endpoints, private redirects, unsupported protocols, invalid URLs), outbound webhook SSRF
  rejection (loopback, non-`https`, cloud-metadata, malformed URLs), authorization and rate limits.

Tests run against an isolated in-process PostgreSQL (PGlite) and **never send real alerts**.

---

## CI/CD

[`.github/workflows/ci.yml`](file:///workspace/.github/workflows/ci.yml) runs on every push/PR:

1. **Quality** — install (cached), `tsc --noEmit`, ESLint, production build.
2. **Tests** — Vitest unit + integration + security (no production credentials).
3. **Docker** — build both `web` and `worker` targets.
4. **Terraform** — `fmt -check` and `validate` (backend disabled) per environment.
5. **Security** — `npm audit`, Gitleaks, Trivy, Checkov, TFLint.

---

## Deployment

**Frontend — Vercel.** Import the repo (Root Directory = repository root), set the environment
variables, deploy. `vercel.json` pins the framework to Next.js.

**Worker + Postgres — any always-on host.**

```bash
# VPS (Docker)
docker compose up -d --build
docker compose run --rm worker npm run migrate

# AWS — Terraform provisions a worker host (see terraform/)
cd terraform/environments/prod
cp terraform.tfvars.example terraform.tfvars   # fill in values
terraform init && terraform plan && terraform apply
```

> Terraform is **defined, not applied** in this repository. No cloud resources are created
> automatically, and applying it incurs AWS costs — review the plan first.

See [`docs/deployment-troubleshooting.md`](file:///workspace/docs/deployment-troubleshooting.md) for
Vercel Root Directory and background-monitoring notes.

---

## Limitations (stated honestly)

- The **worker must be running** for continuous monitoring. If you only deploy the Vercel frontend,
  the dashboard shows stored data but **no new checks occur** until a worker is deployed.
- The anonymous `/monitor` mode is **browser-local** (localStorage) and is not 24/7 monitoring.
- Notification delivery depends on the provider being reachable; failures are recorded honestly in
  delivery history rather than silently retried forever.
- DNS/TLS inspection exposes only **public** information for the target host.

---

## Roadmap

- Distributed multi-region workers with per-region latency comparison.
- Status pages and public uptime badges per monitor.
- Webhook (generic) and PagerDuty/Opsgenie channels.
- Response-body content assertions and keyword checks.
- Retention policies and automated data archival.

---

## License

Provided as a portfolio project. Add a license file before any commercial use.
