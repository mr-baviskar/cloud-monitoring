"use client";

import { Activity, Gauge, ListChecks, Timer, TrendingUp, TriangleAlert } from "lucide-react";

import { Stat } from "@/components/ui/stat";
import type { BadgeProps } from "@/components/ui/badge";
import type { TargetSummary } from "@/lib/types";
import { formatInt, formatMs, formatPercent } from "@/lib/utils";

function uptimeTone(uptime: number): BadgeProps["tone"] {
  if (!Number.isFinite(uptime)) return "neutral";
  if (uptime >= 0.995) return "success";
  if (uptime >= 0.98) return "warning";
  return "danger";
}

export function StatTiles({ summary, outages }: { summary: TargetSummary; outages: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Stat
        label="Uptime"
        value={Number.isFinite(summary.uptime) ? formatPercent(summary.uptime, 2) : "--"}
        tone={uptimeTone(summary.uptime)}
        hint={Number.isFinite(summary.uptime) ? "reached" : undefined}
        icon={<Activity className="size-3" />}
      />
      <Stat label="p50" value={formatMs(summary.p50)} icon={<Timer className="size-3" />} />
      <Stat label="p95" value={formatMs(summary.p95)} icon={<TrendingUp className="size-3" />} />
      <Stat label="avg" value={formatMs(summary.avgLatency)} icon={<Gauge className="size-3" />} />
      <Stat label="checks" value={formatInt(summary.count)} icon={<ListChecks className="size-3" />} />
      <Stat
        label="outages"
        value={formatInt(outages)}
        tone={outages > 0 ? "danger" : "neutral"}
        icon={<TriangleAlert className="size-3" />}
      />
    </div>
  );
}
