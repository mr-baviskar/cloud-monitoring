"use client";

import {
  Activity,
  Globe,
  HardDrive,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { useRef, useState } from "react";

import { EASE } from "@/components/motion/reveal";
import { StatusDot } from "@/components/status/status-pill";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  tag: string;
  title: string;
  body: string;
  icon: LucideIcon;
}

const STEPS: Step[] = [
  {
    key: "paste",
    tag: "01",
    title: "Paste any URL",
    body: "Drop in a production endpoint. Sentinel normalises it and is ready to probe in a single keystroke - nothing to install, nothing to sign up for.",
    icon: Globe,
  },
  {
    key: "probe",
    tag: "02",
    title: "Probe it server-side",
    body: "The request leaves from the edge, so there are no CORS limits. Sentinel follows redirects and captures status, latency, server and payload size.",
    icon: Activity,
  },
  {
    key: "watch",
    tag: "03",
    title: "Watch latency & incidents",
    body: "Every check becomes a data point. Sentinel charts the trend, flags slow responses against your latency budget and derives outages automatically.",
    icon: TriangleAlert,
  },
  {
    key: "own",
    tag: "04",
    title: "Your data stays yours",
    body: "Targets and checks live in localStorage on your device. Sentinel stores nothing on a server and shares nothing with a third party.",
    icon: HardDrive,
  },
];

const MINI = Array.from({ length: 28 }, (_, i) => ({
  x: (i / 27) * 300,
  y: 60 - (Math.sin(i * 0.6) * 16 + Math.cos(i * 0.25) * 10 + (i % 8 === 0 ? 26 : 0)),
}));
const MINI_PATH = MINI.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

export function ScrollStory() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const mobile = useIsMobile();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });

  // Phones get a gentler 3D tilt so the panel never swings outside the clipped
  // viewport (which made the story look broken / cut off on small screens).
  const amp = mobile ? { ry: 10, rx: 6, z: 34, scale: 0.96 } : { ry: 24, rx: 14, z: 70, scale: 0.88 };

  const rotateY = useTransform(smooth, [0, 0.5, 1], [reduce ? 0 : amp.ry, 0, reduce ? 0 : -amp.ry]);
  const rotateX = useTransform(smooth, [0, 0.5, 1], [reduce ? 0 : amp.rx, 0, reduce ? 0 : amp.rx]);
  const scale = useTransform(smooth, [0, 0.5, 1], [reduce ? 1 : amp.scale, 1, reduce ? 1 : amp.scale]);
  const z = useTransform(smooth, [0, 0.5, 1], [reduce ? 0 : -amp.z, amp.z * 0.6, reduce ? 0 : -amp.z]);

  const [index, setIndex] = useState(0);
  useMotionValueEvent(smooth, "change", (v) => {
    const next = Math.min(STEPS.length - 1, Math.max(0, Math.floor(v * STEPS.length)));
    setIndex((current) => (current === next ? current : next));
  });

  const step = STEPS[index];

  return (
    <section ref={ref} className="relative h-[260vh] sm:h-[320vh]">
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-1/2 top-1/2 size-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/[0.07] blur-[120px]" />
        </div>

        <div className="mx-auto grid w-full max-w-6xl items-center gap-6 px-4 sm:gap-8 sm:px-6 lg:grid-cols-2 lg:gap-14">
          <div className="order-2 lg:order-1">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-muted-foreground">
              how it works
            </p>

            <div className="relative mt-4 min-h-[12.5rem] sm:mt-5 sm:min-h-[13rem]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step.key}
                  initial={reduce ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -18 }}
                  transition={{ duration: 0.4, ease: EASE }}
                >
                  <span className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface-2 text-primary">
                      <step.icon className="size-4" />
                    </span>
                    <span className="font-mono text-xs tracking-[0.2em] text-muted-foreground">
                      {step.tag} / {String(STEPS.length).padStart(2, "0")}
                    </span>
                  </span>
                  <h3 className="mt-3 text-xl font-semibold tracking-tight text-foreground sm:mt-4 sm:text-3xl">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground sm:mt-3 sm:text-base">
                    {step.body}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="mt-5 flex items-center gap-3 sm:mt-6">
              <div className="relative h-1 w-40 overflow-hidden rounded-full bg-border sm:w-56">
                <motion.div
                  className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-primary"
                  style={{ scaleX: smooth }}
                />
              </div>
              <div className="flex items-center gap-1.5">
                {STEPS.map((s, i) => (
                  <span
                    key={s.key}
                    className={cn(
                      "size-1.5 rounded-full transition-colors",
                      i === index ? "bg-primary" : "bg-border-strong",
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="perspective order-1 lg:order-2">
            <motion.div
              className="preserve-3d mx-auto w-full max-w-[16.5rem] sm:max-w-sm lg:max-w-md"
              style={{ rotateX, rotateY, scale, z }}
            >
              <DeviceFrame index={index} />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

function DeviceFrame({ index }: { index: number }) {
  const step = STEPS[index];
  return (
    <div className="preserve-3d overflow-hidden rounded-2xl border border-border-strong bg-surface/85 shadow-[0_50px_130px_-50px_oklch(0_0_0/0.85)] backdrop-blur-xl">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <StatusDot status="up" size={8} />
        <span className="font-mono text-[0.66rem] uppercase tracking-[0.18em] text-muted-foreground">
          sentinel
        </span>
        <span className="ml-auto flex items-center gap-1">
          <span className="size-2 rounded-full bg-border-strong" />
          <span className="size-2 rounded-full bg-border-strong" />
          <span className="size-2 rounded-full bg-border-strong" />
        </span>
      </div>

      <div className="relative h-[14rem] p-4 sm:h-[20rem] sm:p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={step.key}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="h-full"
          >
            {index === 0 ? <PastePanel /> : null}
            {index === 1 ? <ProbePanel /> : null}
            {index === 2 ? <WatchPanel /> : null}
            {index === 3 ? <OwnPanel /> : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function PastePanel() {
  return (
    <div className="flex h-full flex-col justify-center">
      <div className="rounded-xl border border-border-strong bg-background/70 p-2">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <Globe className="size-4 shrink-0 text-muted-foreground" />
          <span className="caret font-mono text-sm text-foreground">https://acme.dev/api</span>
        </div>
        <div className="mt-1 flex gap-1.5 px-1 pb-1">
          <span className="rounded-md bg-primary px-3 py-1.5 font-mono text-[0.66rem] text-primary-foreground">
            Track
          </span>
          <span className="rounded-md border border-border px-3 py-1.5 font-mono text-[0.66rem] text-muted-foreground">
            Check
          </span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {["vercel.com", "github.com", "openai.com"].map((chip) => (
          <span
            key={chip}
            className="rounded-full border border-border bg-surface-2/60 px-2.5 py-1 font-mono text-[0.64rem] text-muted-foreground"
          >
            {chip}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProbePanel() {
  return (
    <div className="flex h-full flex-col justify-center">
      <div className="flex items-center gap-4">
        <span className="relative flex size-16 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-signal/15" />
          <span className="absolute inset-0 rounded-full bg-signal/30 animate-ring" />
          <StatusDot status="up" size={22} />
        </span>
        <div>
          <div className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">
            status
          </div>
          <div className="font-mono text-lg font-semibold text-success">Operational</div>
          <div className="font-mono text-xs text-muted-foreground">200 · 182 ms</div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {[
          ["server", "cloudflare"],
          ["type", "text/html"],
          ["size", "577 B"],
          ["redirects", "0"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border bg-surface-2/50 px-3 py-2">
            <div className="font-mono text-[0.58rem] uppercase tracking-[0.16em] text-muted-foreground">
              {k}
            </div>
            <div className="mt-0.5 truncate font-mono text-xs text-foreground">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WatchPanel() {
  return (
    <div className="flex h-full flex-col justify-center">
      <div className="rounded-lg border border-border bg-surface-2/40 p-3">
        <svg viewBox="0 0 300 70" className="h-20 w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="story-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${MINI_PATH} L300,70 L0,70 Z`} fill="url(#story-fill)" />
          <path d={MINI_PATH} fill="none" stroke="var(--primary)" strokeWidth="2" />
        </svg>
      </div>
      <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-danger/30 bg-danger/[0.06] px-3 py-2.5">
        <TriangleAlert className="size-4 shrink-0 text-danger" />
        <span className="font-mono text-xs text-foreground">checkout.acme.dev</span>
        <span className="ml-auto font-mono text-[0.66rem] text-danger">down · 503</span>
      </div>
      <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-border bg-surface-2/40 px-3 py-2.5">
        <Activity className="size-4 shrink-0 text-success" />
        <span className="font-mono text-xs text-foreground">api.acme.dev</span>
        <span className="ml-auto font-mono text-[0.66rem] text-success">recovered · 4m</span>
      </div>
    </div>
  );
}

function OwnPanel() {
  return (
    <div className="flex h-full flex-col justify-center">
      <div className="rounded-xl border border-border bg-background/60 p-4">
        <div className="flex items-center gap-2">
          <HardDrive className="size-4 text-accent" />
          <span className="font-mono text-[0.66rem] uppercase tracking-[0.18em] text-muted-foreground">
            local storage
          </span>
        </div>
        <div className="mt-3 space-y-2 font-mono text-xs">
          <div className="flex items-center justify-between rounded-md bg-surface-2/60 px-3 py-2">
            <span className="text-muted-foreground">sentinel.targets.v1</span>
            <span className="text-foreground">3</span>
          </div>
          <div className="flex items-center justify-between rounded-md bg-surface-2/60 px-3 py-2">
            <span className="text-muted-foreground">sentinel.checks.v1</span>
            <span className="text-foreground">240</span>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center font-mono text-[0.68rem] text-muted-foreground">
        nothing is uploaded · clear at any time
      </p>
    </div>
  );
}
