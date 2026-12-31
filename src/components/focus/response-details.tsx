"use client";

import type { CheckResult, Target } from "@/lib/types";
import { cn, formatBytes, formatClock, formatMs } from "@/lib/utils";

function Row({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 last:border-0">
      <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 truncate text-right text-sm text-foreground",
          mono && "font-mono tabular-nums",
        )}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}

export function ResponseDetails({ target, check }: { target: Target; check: CheckResult | null }) {
  if (!check) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface/40 px-4 py-6 text-center font-mono text-xs text-muted-foreground">
        No response captured yet
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-surface/50 px-4 py-1">
      <Row label="status" value={check.status === null ? "no response" : String(check.status)} />
      <Row label="latency" value={check.latencyMs != null ? formatMs(check.latencyMs) : "-"} />
      <Row label="server" value={check.server ?? "-"} />
      <Row label="type" value={check.contentType ?? "-"} />
      <Row label="size" value={formatBytes(check.sizeBytes)} />
      <Row label="redirects" value={String(check.hops ?? 0)} />
      <Row label="budget" value={formatMs(target.latencyBudgetMs)} />
      <Row label="checked" value={formatClock(check.t)} />
      <Row label="final url" value={check.finalUrl ?? target.url} mono={false} />
      {check.error ? <Row label="error" value={check.error} mono={false} /> : null}
    </div>
  );
}
