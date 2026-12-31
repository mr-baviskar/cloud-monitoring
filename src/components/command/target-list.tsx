"use client";

import { Radar } from "lucide-react";
import { useMemo } from "react";

import { TargetRow } from "@/components/command/target-row";
import { useNow } from "@/hooks/useNow";
import { useMonitor } from "@/providers/monitor-provider";

export function TargetList() {
  const { targets, checks, hydrated } = useMonitor();
  const now = useNow(1000);

  const ordered = useMemo(
    () => [...targets].sort((a, b) => a.createdAt - b.createdAt),
    [targets],
  );

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-mono text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">
          <Radar className="size-3.5" />
          Monitored URLs
          {hydrated && ordered.length > 0 ? (
            <span className="rounded-full border border-border bg-surface-2 px-1.5 py-0.5 text-[0.62rem] text-foreground">
              {ordered.length}
            </span>
          ) : null}
        </h2>
      </div>

      {!hydrated ? (
        <div className="space-y-2">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-[68px] animate-shimmer rounded-xl border border-border bg-surface-2/40"
            />
          ))}
        </div>
      ) : ordered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-2">
          {ordered.map((target) => (
            <TargetRow
              key={target.id}
              target={target}
              checks={checks[target.id] ?? []}
              now={now}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-12 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-border bg-surface-2">
        <Radar className="size-5 text-muted-foreground" />
      </div>
      <p className="mt-4 text-sm font-medium text-foreground">No URLs monitored yet</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
        Paste a production URL above and hit <span className="font-mono text-foreground">Track</span>.
        Sentinel will probe it on a schedule, chart its latency, and log every outage - right here in
        your browser.
      </p>
    </div>
  );
}
