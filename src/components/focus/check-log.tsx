"use client";

import { statusMeta } from "@/lib/status";
import type { CheckResult } from "@/lib/types";
import { cn, formatClock, formatMs } from "@/lib/utils";

export function CheckLog({ checks }: { checks: CheckResult[] }) {
  if (checks.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface/40 px-4 py-6 text-center font-mono text-xs text-muted-foreground">
        No checks yet
      </div>
    );
  }

  const rows = [...checks].reverse().slice(0, 40);

  return (
    <div className="max-h-[22rem] overflow-y-auto rounded-xl border border-border bg-surface/50">
      <table className="w-full border-collapse text-left font-mono text-xs">
        <caption className="sr-only">
          Recent check results, newest first: time, status, HTTP status code, and latency.
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-2/95 backdrop-blur">
          <tr className="text-[0.6rem] uppercase tracking-[0.14em] text-muted-foreground">
            <th className="px-3 py-2 font-medium">time</th>
            <th className="px-3 py-2 font-medium">status</th>
            <th className="px-3 py-2 text-right font-medium">code</th>
            <th className="px-3 py-2 text-right font-medium">latency</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((check) => {
            const meta = statusMeta(check.statusLabel);
            return (
              <tr key={check.id} className="border-t border-border/60">
                <td className="px-3 py-1.5 text-muted-foreground">{formatClock(check.t)}</td>
                <td className="px-3 py-1.5">
                  <span className="inline-flex items-center gap-1.5" style={{ color: meta.color }}>
                    <span className="size-1.5 rounded-full bg-current" />
                    {meta.tag}
                  </span>
                </td>
                <td className="px-3 py-1.5 text-right text-foreground">
                  {check.status ?? "-"}
                </td>
                <td
                  className={cn(
                    "px-3 py-1.5 text-right tabular-nums",
                    check.latencyMs != null ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {check.latencyMs != null ? formatMs(check.latencyMs) : "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
