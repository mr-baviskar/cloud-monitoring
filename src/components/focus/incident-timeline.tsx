"use client";

import { CheckCircle2, Radio } from "lucide-react";

import { useNow } from "@/hooks/useNow";
import type { Incident } from "@/lib/types";
import { cn, formatDateTime, formatDurationMs, formatRelative } from "@/lib/utils";

export function IncidentTimeline({ incidents }: { incidents: Incident[] }) {
  const now = useNow(1000);

  if (incidents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface/40 px-6 py-10 text-center">
        <CheckCircle2 className="size-5 text-success" />
        <p className="text-sm text-foreground">No outages recorded</p>
        <p className="font-mono text-[0.68rem] text-muted-foreground">
          every check has been reachable
        </p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-3 pl-5">
      <span className="absolute inset-y-1 left-[5px] w-px bg-border" aria-hidden />
      {incidents.map((incident) => {
        const ongoing = incident.resolvedAt === null;
        return (
          <li key={incident.id} className="relative">
            <span
              className={cn(
                "absolute -left-5 top-1.5 size-2.5 rounded-full ring-4 ring-background",
                ongoing ? "bg-danger animate-pulse-dot" : "bg-warning",
              )}
              aria-hidden
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className={cn("text-sm font-medium", ongoing ? "text-danger" : "text-foreground")}>
                {ongoing ? "Ongoing outage" : "Recovered"}
              </span>
              <span className="font-mono text-[0.68rem] text-muted-foreground">
                {formatDateTime(incident.startedAt)}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 font-mono text-[0.68rem] text-muted-foreground">
              <span>{incident.reason}</span>
              <span className="flex items-center gap-1">
                <Radio className="size-3" />
                {ongoing
                  ? `down for ${formatDurationMs(now - incident.startedAt)}`
                  : `lasted ${formatDurationMs(incident.durationMs ?? 0)}`}
              </span>
              {!ongoing && incident.resolvedAt ? (
                <span>{formatRelative(incident.resolvedAt, now)}</span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
