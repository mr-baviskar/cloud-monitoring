import { ArrowUpRight, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { INTERVAL_PRESETS, MAX_CHECKS_PER_TARGET } from "@/lib/config";
import { statusMeta, type DisplayStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Docs",
  description:
    "How Sentinel monitors your production URLs: quick start, statuses, intervals, data model, self-hosting and troubleshooting.",
};

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "quick-start", title: "Quick start" },
  { id: "how-it-works", title: "How it works" },
  { id: "statuses", title: "Statuses" },
  { id: "intervals", title: "Intervals & budget" },
  { id: "data", title: "Data & privacy" },
  { id: "self-hosting", title: "Self-hosting" },
  { id: "troubleshooting", title: "Troubleshooting" },
  { id: "limitations", title: "Limitations" },
  { id: "faq", title: "FAQ" },
] as const;

const STATUS_ORDER: DisplayStatus[] = ["up", "degraded", "down", "pending", "paused"];

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
      <Reveal>
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.24em] text-muted-foreground">
          documentation
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
          How Sentinel works
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Everything you need to go from a raw URL to a live status page - plus how the probe, the
          scheduler and your data actually behave under the hood.
        </p>
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-[15rem_1fr]">
        {/* TOC */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <nav className="mask-fade-x -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0 lg:[mask-image:none]">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="shrink-0 rounded-lg border border-border px-3 py-1.5 font-mono text-[0.7rem] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground lg:block lg:border-transparent lg:px-3 lg:text-sm"
              >
                {section.title}
              </a>
            ))}
          </nav>

          <div className="mt-6 hidden lg:block">
            <Button asChild variant="outline" size="sm" className="w-full gap-1.5">
              <Link href="/monitor">
                Open the monitor
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </aside>

        {/* Content */}
        <div className="min-w-0 space-y-14">
          <Section id="overview" title="Overview">
            <p>
              Sentinel is a browser-local uptime and latency monitor. It has one job: take a
              production URL, probe it on a schedule, and show you whether it is healthy - with the
              latency trend and every outage in one place.
            </p>
            <p>
              There is no account, no demo data and no background agent. You point Sentinel at your
              own URLs and it starts working immediately.
            </p>
          </Section>

          <Section id="quick-start" title="Quick start">
            <ol className="ml-4 list-decimal space-y-2">
              <li>
                Open the <Link className="link" href="/monitor">monitor</Link>.
              </li>
              <li>
                Paste a production URL into the field, e.g.{" "}
                <Code>https://your-app.com/health</Code>.
              </li>
              <li>
                Press <Kbd>Track</Kbd> to start scheduled monitoring, or <Kbd>Check</Kbd> for a
                one-off probe.
              </li>
              <li>
                Click any tracked URL to open its <strong>focus view</strong> - latency chart,
                incidents, percentiles and recent checks.
              </li>
            </ol>
            <Callout tone="info" icon={Info}>
              Scheduled checks only run while the tab is open. Sentinel is a browser-driven tool, not
              a server daemon - see <A href="#limitations">Limitations</A>.
            </Callout>
          </Section>

          <Section id="how-it-works" title="How it works">
            <p>
              Every probe is a server-side <Code>fetch</Code> executed by a Next.js Route Handler at{" "}
              <Code>/api/probe</Code>. Running it on the server means there are no browser CORS
              limits, and the round-trip time is measured from the deployment edge to your URL.
            </p>
            <ul className="ml-4 list-disc space-y-2">
              <li>Redirects are followed manually - up to 5 hops - timing the whole chain.</li>
              <li>Each response captures status, latency, <Code>server</Code>, content-type, payload size and hop count.</li>
              <li>
                A latency budget classifies a reachable-but-slow response as{" "}
                <Badge status="degraded" />.
              </li>
              <li>
                The probe is SSRF-hardened: it rejects non-HTTP schemes and blocks any host that
                resolves to a private, loopback, link-local or cloud-metadata address (IPv4 and
                IPv6), re-checking on every hop.
              </li>
            </ul>
          </Section>

          <Section id="statuses" title="Statuses">
            <p>A target always resolves to one of five states:</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {STATUS_ORDER.map((status) => {
                const meta = statusMeta(status);
                return (
                  <div
                    key={status}
                    className="flex items-center gap-3 rounded-xl border border-border bg-surface/50 px-4 py-3"
                  >
                    <Badge status={status} />
                    <span className="text-xs text-muted-foreground">{STATUS_HELP[status]}</span>
                  </div>
                );
              })}
            </div>
          </Section>

          <Section id="intervals" title="Intervals & budget">
            <p>
              Each target has its own cadence and its own latency budget. The interval controls how
              often the scheduler probes it:
            </p>
            <div className="flex flex-wrap gap-2">
              {INTERVAL_PRESETS.map((preset) => (
                <span
                  key={preset.value}
                  className="rounded-lg border border-border bg-surface-2/60 px-3 py-1.5 font-mono text-xs text-foreground"
                >
                  {preset.label}
                </span>
              ))}
            </div>
            <p>
              The <strong>latency budget</strong> is the threshold (default 800 ms) above which a
              healthy <Code>2xx</Code> response is still marked <Badge status="degraded" /> - useful
              for catching a service that is technically up but noticeably slow.
            </p>
          </Section>

          <Section id="data" title="Data & privacy">
            <p>
              Targets and check history are stored in your browser&apos;s{" "}
              <Code>localStorage</Code>. Sentinel keeps a rolling window of{" "}
              <strong>{MAX_CHECKS_PER_TARGET} checks per URL</strong>, then discards the oldest - so
              memory stays bounded no matter how long you monitor.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <CodeRow k="sentinel.targets.v1" v="your tracked URLs + settings" />
              <CodeRow k="sentinel.checks.v1" v="recent checks for each URL" />
            </div>
            <p>
              Nothing is uploaded to a server and nothing is shared with a third party. Clearing
              your browser storage clears Sentinel completely.
            </p>
          </Section>

          <Section id="self-hosting" title="Self-hosting">
            <p>
              Sentinel is a single Next.js app - deploy it anywhere Next.js runs. On Vercel it
              deploys as-is; with Docker it ships a small standalone image:
            </p>
            <CodeBlock>{`docker build -t sentinel .
docker run -p 3000:3000 sentinel`}</CodeBlock>
            <Callout tone="warn" icon={TriangleAlert}>
              Building on Vercel from this repo? Leave the project&apos;s <strong>Root Directory
              blank</strong> (the app lives at the repository root) and keep the{" "}
              <strong>Framework Preset</strong> set to Next.js.
            </Callout>
          </Section>

          <Section id="troubleshooting" title="Troubleshooting">
            <Faq
              q="Vercel: “The specified Root Directory 'frontend' does not exist.”"
              a="The app moved from frontend/ to the repository root. In Vercel → Settings → Build and Deployment, clear Root Directory (leave it blank) and confirm the framework preset is Next.js."
            />
            <Faq
              q="Vercel: “No Next.js version detected.”"
              a="Root Directory is still pointing at a folder without a package.json. Clear it so it points at the repository root, where the package.json with the next dependency lives."
            />
            <Faq
              q="My URL shows Down but it loads fine in my browser."
              a="The probe runs server-side from the deployment region. If your URL blocks non-browser user agents or restricts by region/IP, the probe can be refused while your browser succeeds."
            />
            <Faq
              q="Checks stopped updating."
              a="Monitoring only runs while the tab is open. Reopen the monitor tab, or run Sentinel on a long-lived Node host (Docker/VM) for continuous coverage."
            />
          </Section>

          <Section id="limitations" title="Limitations">
            <ul className="ml-4 list-disc space-y-2">
              <li>
                Checks run <strong>while the app is open</strong> - the scheduler lives in the browser
                tab, so closing it pauses monitoring.
              </li>
              <li>History is per-browser in localStorage; it is not synced across devices.</li>
              <li>
                Latency reflects the network path from the deployment region to your URL, not from
                your own machine.
              </li>
            </ul>
          </Section>

          <Section id="faq" title="FAQ">
            <Faq q="Do I need to sign in?" a="No. Sentinel has no accounts - your data is stored locally in your browser." />
            <Faq q="Can I monitor a URL behind auth?" a="Not directly. The probe makes an anonymous request, so any URL that requires a session or token will report Down." />
            <Faq q="Is any demo data included?" a="No. The list starts empty and only shows the URLs you add." />
          </Section>
        </div>
      </div>
    </div>
  );
}

const STATUS_HELP: Record<DisplayStatus, string> = {
  up: "Reachable and inside its latency budget.",
  degraded: "Reachable, but slower than the latency budget.",
  down: "Network error, timeout, or an HTTP 4xx/5xx response.",
  pending: "Tracked, waiting for the first check to finish.",
  paused: "Monitoring temporarily stopped for this target.",
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Reveal>
      <section id={id} className="scroll-mt-20">
        <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h2>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
      </section>
    </Reveal>
  );
}

function Badge({ status }: { status: DisplayStatus }) {
  const meta = statusMeta(status);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 font-mono text-[0.66rem] font-medium"
      style={{ color: meta.color }}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {meta.label}
    </span>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded border border-border bg-surface-2/70 px-1.5 py-0.5 font-mono text-[0.72rem] text-foreground">
      {children}
    </code>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-border bg-surface/60 p-4 font-mono text-[0.72rem] leading-relaxed text-foreground">
      {children}
    </pre>
  );
}

function CodeRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface/50 px-3 py-2">
      <code className="font-mono text-[0.7rem] text-foreground">{k}</code>
      <span className="text-right font-mono text-[0.66rem] text-muted-foreground">{v}</span>
    </div>
  );
}

function Callout({
  tone,
  icon: Icon,
  children,
}: {
  tone: "info" | "warn";
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed",
        tone === "warn"
          ? "border-warning/30 bg-warning/[0.06] text-foreground"
          : "border-border bg-surface/60 text-muted-foreground",
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warn" ? "text-warning" : "text-info")} />
      <div>{children}</div>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-xl border border-border bg-surface/50 px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-foreground">
        {q}
        <span className="font-mono text-muted-foreground transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{a}</p>
    </details>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[0.7rem] text-foreground">
      {children}
    </kbd>
  );
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="link">
      {children}
    </a>
  );
}
