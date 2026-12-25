# Sentinel - Production URL Monitor

A focused command center for your production endpoints. Paste a URL and Sentinel probes it on a
schedule, charts its latency, and logs every outage - live, in your browser. No sign-in, no agents,
no demo data: you point it at **your** real URLs.

Built with **Next.js (App Router) + React 19 + TypeScript + Tailwind v4**, animated with
[**Motion**](https://motion.dev). The whole project is Next.js - there is no separate backend.

> **No login required.** Sentinel is a browser-local tool - there is no account, sign-in or server
> session. Your targets and history live in `localStorage` on your own device.

---

## Pages

| Route | What it is |
| :--- | :--- |
| [`/`](file:///workspace/src/app/page.tsx) | **Landing / showcase** - a 3D, scroll-driven product tour (sticky-scroll storytelling, parallax hero, animated feature grid). |
| [`/monitor`](file:///workspace/src/app/monitor/page.tsx) | **Command center** - the actual tool: paste a URL, watch it live, open focus mode. |
| [`/watch/[id]`](file:///workspace/src/app/watch/[id]/page.tsx) | **Focus mode** for a single target - status orb, latency chart, incidents, response details. |
| [`/docs`](file:///workspace/src/app/docs/page.tsx) | **Documentation** - overview, quick start, how it works, statuses, intervals, data, self-hosting, troubleshooting, FAQ. |

The landing page and docs are **cross-platform responsive** (mobile-first layouts, horizontal-scroll
TOC chips on phones, sticky sidebar on desktop), respect `prefers-reduced-motion`, and site-wide
**scrollbars are hidden** while scrolling stays fully native.

---

## What it does

| Capability | Detail |
| :--- | :--- |
| **Track any URL** | Paste a production URL; it is monitored instantly and on a schedule. Choose 10s / 30s / 60s / 5m intervals per target. |
| **Instant check** | Hit **Check** to probe a URL once and see status, latency and response facts before you even track it. |
| **Live status** | Every target resolves to **Operational / Degraded / Down / Paused**, with a pulsing status orb and colour-coded timeline. |
| **Latency chart** | An interactive, dependency-free SVG chart with a hover cursor, latency-budget line and outage markers. |
| **Uptime & percentiles** | Uptime %, p50, p95, average, min and max latency derived from real checks. |
| **Incident log** | Outages are derived from check transitions, with start time, duration and reason (network error, timeout, HTTP 5xx, …). |
| **Response inspector** | Status code, latency, server, content-type, payload size, redirect hops and the final URL. |
| **Responsive, themed** | Full desktop and mobile layouts, light & dark themes (no flash), reduced-motion support. |

---

## How it works

```mermaid
graph LR
    Browser["Browser<br/>(targets + checks in localStorage)"] -->|POST /api/probe| Route["Next.js Route Handler<br/>/api/probe"]
    Route -->|server-side fetch| Target["Your production URL"]
    Target -->|status · latency · headers| Route
    Route -->|ProbeOutcome JSON| Browser
```

* **Probing** happens **server-side** in the [`/api/probe`](file:///workspace/src/app/api/probe/route.ts)
  Route Handler, so there are no browser CORS limits. It follows redirects manually, timing the
  full round-trip, and captures status, latency, `server`, `content-type`, payload size and hop count.
* **SSRF protection** - the probe refuses non-`http(s)` schemes and any host that resolves to a
  private, loopback, link-local or cloud-metadata address (IPv4 and IPv6), re-checking every redirect.
* **State** lives entirely in the browser (`localStorage`): your targets and a rolling window of
  checks per target. Nothing is sent to a third party.

---

## Project structure

```text
├── src/
│   ├── app/
│   │   ├── api/probe/route.ts   # SSRF-safe server-side probe
│   │   ├── page.tsx             # landing / showcase (3D scroll tour)
│   │   ├── monitor/page.tsx     # command center (track + list)
│   │   ├── docs/page.tsx        # documentation
│   │   ├── watch/[id]/page.tsx  # focus mode for one target
│   │   ├── layout.tsx           # shell, theme boot, providers
│   │   └── globals.css          # Tailwind v4 tokens, 3D helpers, animations
│   ├── components/
│   │   ├── landing/             # hero, scroll-story, feature grid, stats, CTA
│   │   ├── motion/              # Reveal (whileInView) + Counter
│   │   ├── command/             # command bar, target list & rows
│   │   ├── focus/               # status orb, latency chart, tiles, incidents…
│   │   ├── shell/               # top bar, theme toggle
│   │   ├── status/              # status pill / dot
│   │   └── ui/                  # button, card, badge, dialog, tooltip, …
│   ├── hooks/                   # useNow, useTheme, useMediaQuery
│   ├── lib/                     # probe client, monitor stats, storage, types
│   └── providers/               # theme + monitor (scheduler & persistence)
├── Dockerfile                   # multi-stage, standalone, non-root
└── .github/workflows/ci.yml     # type-check + build
```

### 3D scroll-driven animation

The landing page is a **sticky-scroll story**: a tall section (`280vh`+) pins a `100svh` viewport,
and scroll progress drives the scene with Motion's `useScroll` → `useSpring` → `useTransform`.
As you scroll, the centre panel **rotates in 3D** (`rotateX` / `rotateY` / `translateZ`), scales and
changes its content, while the surrounding copy cross-fades via `AnimatePresence`. The hero adds a
perspective grid floor and parallax copy; the feature grid reveals on `whileInView`. All of it is
gated behind `useReducedMotion`, so motion-sensitive users get a static, fully readable page.

---

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run typecheck  # tsc --noEmit
npm run build      # production build
npm run start      # serve the production build
```

---

## Deploying

**Vercel (recommended).** Import the repo and deploy - Next.js is auto-detected at the repository
root. No environment variables are required.

> [!IMPORTANT]
> If you previously deployed the older project, its Vercel **Root Directory** was still set to
> `frontend`. This app now lives at the repository **root**.
>
> **Fix it in the Vercel dashboard:**
>
> 1. Open the project → **Settings** → **Build and Deployment**.
> 2. Clear **Root Directory** so it is **completely blank** (→ repo root).
> 3. Confirm **Framework Preset** is **Next.js**.
> 4. **Save**, then **Deployments → ⋯ → Redeploy** (or push a new commit).
>
> Leaving Root Directory on any subfolder (or on a stale `frontend` path) produces one of:
>
> ```text
> The specified Root Directory "frontend" does not exist. Please update your Project Settings.
> ```
>
> ```text
> No Next.js version detected. Make sure your package.json has "next" in either
> "dependencies" or "devDependencies". Also check your Root Directory setting matches
> the directory of your package.json file.
> ```
>
> The repo ships a [`vercel.json`](file:///workspace/vercel.json) that pins the framework to
> Next.js, so once Root Directory is blank the deploy is deterministic.

| Setting | Value |
| :--- | :--- |
| Root Directory | *(blank - repository root)* |
| Framework Preset | Next.js |
| Build Command | default (`next build`) |
| Install Command | default (`npm install`) |
| Output Directory | default (`.next`) |

**Docker.**

```bash
docker build -t sentinel .
docker run -p 3000:3000 sentinel
```

**Production note.** On serverless platforms the probe runs per-request with a short timeout; a
platform with a long-running Node server (Docker, a VM, Fly/Render) is a better fit for aggressive
intervals across many targets. Scheduled monitoring only runs while the dashboard tab is open -
this is a browser-driven tool, not a background daemon.

---

## Known limitations (stated honestly)

* Checks run **while the app is open** - the scheduler lives in the browser tab, so closing it pauses
  monitoring. There is no server-side job runner or alert delivery yet.
* History is stored per-browser in `localStorage`; it is not synced across devices.
* Latency is measured server-side from the Next.js host to your URL, so it reflects network
  conditions from the deployment region.
