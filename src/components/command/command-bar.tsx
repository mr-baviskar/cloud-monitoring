"use client";

import { ArrowRight, Globe, Loader2, Play, Radar, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";

import { StatusDot } from "@/components/status/status-pill";
import { Button } from "@/components/ui/button";
import { DEFAULT_LATENCY_BUDGET_MS } from "@/lib/config";
import { normalizeUrl, probe } from "@/lib/probe-client";
import type { DisplayStatus } from "@/lib/status";
import { statusMeta } from "@/lib/status";
import type { ProbeOutcome } from "@/lib/types";
import { cn, formatClock, formatMs } from "@/lib/utils";
import { useMonitor } from "@/providers/monitor-provider";

const EXAMPLES = ["https://vercel.com", "https://github.com", "https://openai.com"];

function outcomeStatus(outcome: ProbeOutcome): DisplayStatus {
  if (!outcome.ok || outcome.status === null || outcome.status >= 400) return "down";
  return outcome.latencyMs >= DEFAULT_LATENCY_BUDGET_MS ? "degraded" : "up";
}

export function CommandBar() {
  const { addTarget } = useMonitor();
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ProbeOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runInstantCheck(raw: string) {
    const url = normalizeUrl(raw);
    if (!url) {
      setError("Enter a valid URL, e.g. https://your-app.com");
      setResult(null);
      return;
    }
    setError(null);
    setChecking(true);
    setResult(null);
    try {
      setResult(await probe(url));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check failed");
    } finally {
      setChecking(false);
    }
  }

  function handleTrack(event?: FormEvent) {
    event?.preventDefault();
    const url = normalizeUrl(value);
    if (!url) {
      setError("Enter a valid URL, e.g. https://your-app.com");
      return;
    }
    addTarget({ url });
    setValue("");
    setResult(null);
    setError(null);
  }

  const status = result ? outcomeStatus(result) : null;
  const meta = status ? statusMeta(status) : null;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-x-6 -top-10 h-32 bg-aurora opacity-70 blur-2xl" />
      <form
        onSubmit={handleTrack}
        className="group relative rounded-2xl border border-border-strong bg-surface/80 p-1.5 shadow-[0_1px_0_0_oklch(1_0_0/0.05)_inset,0_24px_60px_-32px_oklch(0_0_0/0.6)] backdrop-blur-md transition-colors focus-within:border-primary/60"
      >
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3.5">
            <Globe className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste your production URL…"
              aria-label="URL to monitor"
              className="h-11 w-full min-w-0 bg-transparent font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />
          </div>

          <div className="flex items-center gap-1.5 px-0.5 pb-0.5 sm:px-0 sm:pb-0">
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={checking || value.trim() === ""}
              onClick={() => runInstantCheck(value)}
              className="flex-1 gap-1.5 sm:flex-none"
            >
              {checking ? <Loader2 className="animate-spin" /> : <Play />}
              Check
            </Button>
            <Button type="submit" variant="primary" size="md" className="flex-1 gap-1.5 sm:flex-none">
              <Radar />
              Track
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </form>

      {error ? (
        <p className="mt-2.5 flex items-center gap-1.5 font-mono text-xs text-danger">
          <TriangleAlert className="size-3.5" />
          {error}
        </p>
      ) : null}

      {result && status && meta ? (
        <div className="animate-scale mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-surface/70 px-4 py-3 backdrop-blur-sm">
          <span className="flex items-center gap-2">
            <StatusDot status={status} size={9} />
            <span className="font-mono text-sm font-semibold" style={{ color: meta.color }}>
              {meta.label}
            </span>
          </span>
          <Fact label="latency" value={formatMs(result.latencyMs)} />
          <Fact label="status" value={result.status === null ? "-" : String(result.status)} />
          {result.server ? <Fact label="server" value={result.server} mono /> : null}
          <Fact label="checked" value={formatClock(result.checkedAt)} />
          {result.redirected ? <Fact label="redirects" value={`${result.hops}`} /> : null}
          {result.error ? (
            <span className="font-mono text-xs text-danger">{result.error}</span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
          try
        </span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setValue(example);
              setError(null);
              void runInstantCheck(example);
            }}
            className="rounded-full border border-border bg-surface-2/70 px-2.5 py-1 font-mono text-[0.68rem] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
          >
            {example.replace(/^https?:\/\//, "")}
          </button>
        ))}
      </div>
    </div>
  );
}

function Fact({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </span>
      <span className={cn("text-sm text-foreground", mono ? "font-mono" : "font-medium tabular-nums")}>
        {value}
      </span>
    </span>
  );
}
