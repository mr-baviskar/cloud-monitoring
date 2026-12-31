"use client";

import { ChevronRight, Loader2, Pause, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { StatusDot, StatusPill } from "@/components/status/status-pill";
import { Button } from "@/components/ui/button";
import { Sparkline } from "@/components/ui/sparkline";
import { Tooltip } from "@/components/ui/tooltip";
import type { Point } from "@/lib/metrics";
import { resolveStatus } from "@/lib/status";
import { summarize } from "@/lib/stats";
import type { CheckResult, Target } from "@/lib/types";
import { cn, formatMs, formatPercent, formatRelative, hostOf, pathOf } from "@/lib/utils";
import { useMonitor } from "@/providers/monitor-provider";

const SPARK_TONE: Record<string, string> = {
  up: "text-success",
  degraded: "text-warning",
  down: "text-danger",
  pending: "text-info",
  paused: "text-muted-foreground",
};

export function TargetRow({
  target,
  checks,
  now,
}: {
  target: Target;
  checks: CheckResult[];
  now: number;
}) {
  const { toggleTarget, removeTarget, pending } = useMonitor();
  const status = resolveStatus(target, checks);
  const summary = useMemo(() => summarize(checks), [checks]);
  const series = useMemo<Point[]>(
    () =>
      checks
        .filter((check) => check.latencyMs !== null)
        .map((check) => ({ t: check.t, v: check.latencyMs as number })),
    [checks],
  );
  const busy = Boolean(pending[target.id]);
  const last = summary.lastCheck;

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 overflow-hidden rounded-xl border bg-surface/60 p-3.5 transition-colors",
        status === "down"
          ? "border-danger/40 bg-danger/[0.04]"
          : "border-border hover:border-border-strong hover:bg-surface",
      )}
    >
      <Link
        href={`/watch/${target.id}`}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Open monitoring for ${target.name}`}
      />

      <StatusDot status={status} size={10} className="relative" />

      <div className="relative min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground">{target.name}</span>
          {busy ? <Loader2 className="size-3 animate-spin text-muted-foreground" /> : null}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[0.68rem] text-muted-foreground">
          <span className="truncate">{hostOf(target.url)}</span>
          {pathOf(target.url) ? (
            <span className="hidden truncate text-muted-foreground/70 sm:inline">
              {pathOf(target.url)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="hidden w-24 shrink-0 md:block">
        <Sparkline points={series} className={cn("h-7", SPARK_TONE[status])} />
      </div>

      <div className="shrink-0 text-right">
        <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
          {last?.latencyMs != null ? formatMs(last.latencyMs) : "-"}
        </div>
        <div className="font-mono text-[0.62rem] text-muted-foreground">
          {Number.isFinite(summary.uptime) ? `${formatPercent(summary.uptime, 1)} up` : "no data"}
        </div>
      </div>

      {last ? (
        <span className="hidden shrink-0 font-mono text-[0.62rem] text-muted-foreground lg:block">
          {formatRelative(last.t, now)}
        </span>
      ) : null}

      <StatusPill status={status} className="hidden shrink-0 sm:inline-flex" />

      <div className="relative z-10 flex shrink-0 items-center gap-0.5">
        <Tooltip label={target.enabled ? "Pause checks" : "Resume checks"}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={target.enabled ? "Pause checks" : "Resume checks"}
            onClick={() => toggleTarget(target.id)}
          >
            {target.enabled ? <Pause /> : <Play />}
          </Button>
        </Tooltip>
        <Tooltip label="Stop monitoring">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Stop monitoring ${target.name}`}
            className="text-muted-foreground hover:text-danger"
            onClick={() => removeTarget(target.id)}
          >
            <Trash2 />
          </Button>
        </Tooltip>
        <ChevronRight className="ml-0.5 hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block" />
      </div>
    </div>
  );
}
