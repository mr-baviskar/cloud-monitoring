"use client";

import {
  Activity,
  LineChart,
  Lock,
  Play,
  ShieldCheck,
  Smartphone,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { Reveal } from "@/components/motion/reveal";

interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
}

const FEATURES: Feature[] = [
  {
    icon: Play,
    title: "Instant checks",
    body: "Probe a URL once and read its status, latency and response facts before you even commit to tracking it.",
  },
  {
    icon: Activity,
    title: "Live status",
    body: "Every target resolves to Operational, Degraded, Down or Paused - with a pulsing orb and a colour-coded timeline.",
  },
  {
    icon: LineChart,
    title: "Interactive latency chart",
    body: "A dependency-free SVG chart with a hover cursor, latency-budget line and outage markers baked right in.",
  },
  {
    icon: TriangleAlert,
    title: "Incident log",
    body: "Outages are derived from check transitions - start time, duration and reason (timeout, 5xx, network error).",
  },
  {
    icon: ShieldCheck,
    title: "SSRF-safe probing",
    body: "The probe refuses non-HTTP schemes and any host that resolves to a private, loopback or metadata address.",
  },
  {
    icon: Lock,
    title: "Private by default",
    body: "Targets and history live in your browser's localStorage. Nothing is uploaded and nothing is shared.",
  },
  {
    icon: Timer,
    title: "Flexible intervals",
    body: "Choose 10s, 30s, 60s or 5m per target. Pause any one of them without losing its history.",
  },
  {
    icon: Smartphone,
    title: "Responsive everywhere",
    body: "A layout that adapts from a phone in your pocket to an ultrawide monitor - light and dark themes included.",
  },
];

export function FeatureGrid() {
  return (
    <section className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <Reveal className="max-w-2xl">
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-muted-foreground">
          everything you need
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          A monitoring tool that stays out of your way.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          No dashboards to learn, no agents to deploy. Sentinel does one job well and gets out of the
          way while it does it.
        </p>
      </Reveal>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature, i) => (
          <Reveal key={feature.title} delay={(i % 4) * 0.06} y={24}>
            <div className="group h-full rounded-2xl border border-border bg-surface/50 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-border-strong hover:bg-surface hover:shadow-[0_24px_50px_-30px_oklch(0_0_0/0.7)]">
              <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface-2 text-primary transition-colors group-hover:border-primary/40 group-hover:text-primary">
                <feature.icon className="size-[18px]" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-foreground">{feature.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
