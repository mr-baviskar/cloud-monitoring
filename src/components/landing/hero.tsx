"use client";

import { Activity, ArrowRight, BellRing, BookOpen, ShieldCheck, Zap } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform, type Variants } from "motion/react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { EASE } from "@/components/motion/reveal";
import { StatusDot } from "@/components/status/status-pill";
import { Button } from "@/components/ui/button";
import { Sparkline } from "@/components/ui/sparkline";
import type { Point } from "@/lib/metrics";
import type { DisplayStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

const SPARK: Point[] = Array.from({ length: 40 }, (_, i) => ({
  t: i,
  v: Math.round(
    150 + Math.sin(i * 0.5) * 46 + Math.cos(i * 0.23) * 30 + (i % 9 === 0 ? 150 : 0),
  ),
}));

const ROWS: { name: string; status: DisplayStatus; latency: string }[] = [
  { name: "api.acme.dev", status: "up", latency: "182 ms" },
  { name: "checkout.acme.dev", status: "degraded", latency: "912 ms" },
  { name: "docs.acme.dev", status: "up", latency: "96 ms" },
];

const TICKER = [
  "uptime 99.98%",
  "p95 · 182 ms",
  "0 agents",
  "SSRF-safe probing",
  "local-first storage",
  "10s → 5m intervals",
  "live status orbs",
  "incident timeline",
];

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.085, delayChildren: 0.05 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE } },
};

export function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const copyY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -90]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.85], [1, reduce ? 1 : 0]);
  const cardY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 90]);
  const cardRotateX = useTransform(scrollYProgress, [0, 1], [6, reduce ? 6 : 15]);
  const cardRotateY = useTransform(scrollYProgress, [0, 1], [-6, reduce ? -6 : -13]);
  const cardFade = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 0.25]);
  const floorZ = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 280]);

  return (
    <section ref={ref} className="relative overflow-hidden pb-16 pt-14 sm:pb-20 sm:pt-20">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[75%] bg-aurora opacity-80" />
        <div className="absolute left-1/2 top-[-14%] size-[44rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[130px] animate-drift" />
        <div className="perspective absolute inset-x-0 bottom-0 h-[42%]">
          <motion.div
            className="preserve-3d mask-fade-b absolute inset-x-[-35%] bottom-[-40%] h-[130%] bg-grid opacity-60"
            style={{ rotateX: 75, z: floorZ }}
          />
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[0.98fr_1.02fr] lg:gap-14">
        <motion.div
          variants={container}
          initial={reduce ? false : "hidden"}
          animate="show"
          style={{ y: copyY, opacity: copyOpacity }}
          className="order-1 lg:order-2"
        >
          <motion.span
            variants={item}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-3 py-1 font-mono text-[0.66rem] uppercase tracking-[0.2em] text-muted-foreground backdrop-blur-sm"
          >
            <span className="size-1.5 rounded-full bg-signal shadow-[0_0_12px_var(--glow)]" />
            production url monitoring
          </motion.span>

          <motion.h1
            variants={item}
            className="mt-5 text-balance text-4xl font-semibold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-[3.4rem]"
          >
            Know the moment your product{" "}
            <span className="text-gradient animate-pan">goes down.</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-5 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base"
          >
            Paste a production URL. Sentinel probes it on a schedule, charts its latency and logs
            every outage - live in your browser. No sign-in, no agents, no demo data.
          </motion.p>

          <motion.div variants={item} className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild variant="primary" size="lg" className="gap-2">
              <Link href="/monitor">
                Open the monitor
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="gap-2">
              <Link href="/docs">
                <BookOpen className="size-4" />
                Read the docs
              </Link>
            </Button>
          </motion.div>

          <motion.div
            variants={item}
            className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[0.68rem] text-muted-foreground"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-3.5 text-signal" />
              SSRF-safe probing
            </span>
            <span className="hidden h-3 w-px bg-border sm:block" />
            <span className="flex items-center gap-2">
              <Zap className="size-3.5 text-signal" />
              0 agents · local-first
            </span>
          </motion.div>
        </motion.div>

        <div className="perspective relative order-2 lg:order-1">
          <motion.div
            className="preserve-3d relative mx-auto w-full max-w-md lg:mx-0"
            style={{ y: cardY, rotateX: cardRotateX, rotateY: cardRotateY, opacity: cardFade }}
          >
            <div className="pointer-events-none absolute -inset-8 rounded-[2rem] bg-primary/10 blur-3xl" />

            <FloatChip
              className="-top-8 -right-4 hidden xl:flex"
              icon={<Activity className="size-3.5 text-primary" />}
              title="182 ms p95"
              detail="last 200 checks"
              delay={0.8}
              reduce={!!reduce}
            />
            <FloatChip
              className="-bottom-8 -left-4 hidden xl:flex"
              icon={<ShieldCheck className="size-3.5 text-signal" />}
              title="SSRF blocked"
              detail="private host refused"
              delay={1}
              reduce={!!reduce}
            />
            <FloatChip
              className="-bottom-8 -right-4 hidden xl:flex"
              icon={<BellRing className="size-3.5 text-warning" />}
              title="Incident resolved"
              detail="checkout · 2m ago"
              delay={1.2}
              reduce={!!reduce}
            />

            <MonitorCard />
          </motion.div>
        </div>
      </div>

      <motion.div
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9, duration: 0.8, ease: EASE }}
        className="mask-fade-x relative mx-auto mt-16 max-w-6xl overflow-hidden px-4 sm:px-6"
      >
        <div className="flex w-max animate-marquee gap-8">
          {[...TICKER, ...TICKER].map((label, i) => (
            <span
              key={`${label}-${i}`}
              className="flex items-center gap-3 whitespace-nowrap font-mono text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground"
            >
              <span className="size-1 rounded-full bg-border-strong" />
              {label}
            </span>
          ))}
        </div>
      </motion.div>
    </section>
  );
}

function FloatChip({
  className,
  icon,
  title,
  detail,
  delay,
  reduce,
}: {
  className?: string;
  icon: ReactNode;
  title: string;
  detail: string;
  delay: number;
  reduce: boolean;
}) {
  return (
    <motion.div
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, duration: 0.55, ease: EASE }}
      className={cn(
        "pointer-events-none absolute z-10 flex items-center gap-2.5 rounded-xl border border-border-strong bg-surface/90 px-3 py-2 shadow-[0_24px_60px_-30px_oklch(0_0_0/0.8)] backdrop-blur-xl",
        className,
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-lg border border-border bg-surface-2">
        {icon}
      </span>
      <span className="leading-tight">
        <span className="block text-xs font-medium text-foreground">{title}</span>
        <span className="block font-mono text-[0.6rem] text-muted-foreground">{detail}</span>
      </span>
    </motion.div>
  );
}

function MonitorCard() {
  return (
    <div className="preserve-3d relative rounded-2xl border border-border-strong bg-surface/80 p-5 shadow-[0_50px_120px_-50px_oklch(0_0_0/0.8)] backdrop-blur-xl">
      <div className="flex items-center gap-2">
        <StatusDot status="up" size={9} />
        <span className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">
          sentinel · live
        </span>
        <span className="ml-auto flex items-center gap-1">
          <span className="size-2 rounded-full bg-danger/70" />
          <span className="size-2 rounded-full bg-warning/70" />
          <span className="size-2 rounded-full bg-signal/70" />
        </span>
      </div>

      <div className="mt-4 rounded-xl border border-border bg-background/60 p-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">
              p95 latency
            </div>
            <div className="mt-1 font-mono text-3xl font-semibold tabular-nums text-foreground">
              182
              <span className="ml-1 text-sm text-muted-foreground">ms</span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">
              uptime
            </div>
            <div className="mt-1 font-mono text-lg font-semibold text-success">99.98%</div>
          </div>
        </div>
        <Sparkline points={SPARK} className="mt-3 h-16 text-primary" />
      </div>

      <div className="mt-3 space-y-2">
        {ROWS.map((row) => (
          <div
            key={row.name}
            className={cn(
              "flex items-center gap-2.5 rounded-lg border px-3 py-2",
              row.status === "degraded"
                ? "border-warning/30 bg-warning/[0.05]"
                : "border-border bg-surface-2/50",
            )}
          >
            <StatusDot status={row.status} size={8} />
            <span className="truncate font-mono text-xs text-foreground">{row.name}</span>
            <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
              {row.latency}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
