import type { ReactNode } from "react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Sparkline } from "@/components/ui/sparkline";
import type { Point } from "@/lib/metrics";
import { cn } from "@/lib/utils";

interface StatProps {
  label: string;
  value: string;
  unit?: string;
  hint?: ReactNode;
  series?: Point[];
  sparkClass?: string;
  max?: number;
  tone?: BadgeProps["tone"];
  icon?: ReactNode;
  className?: string;
}

/** A dense metric tile: label, value, optional sparkline and hint. */
export function Stat({
  label,
  value,
  unit,
  hint,
  series,
  sparkClass,
  max,
  tone = "neutral",
  icon,
  className,
}: StatProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-surface/80 p-3.5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted-foreground">
          {icon}
          {label}
        </span>
        {hint ? (
          typeof hint === "string" ? (
            <Badge tone={tone}>{hint}</Badge>
          ) : (
            hint
          )
        ) : null}
      </div>

      <div className="flex items-baseline gap-1">
        <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {value}
        </span>
        {unit ? <span className="font-mono text-xs text-muted-foreground">{unit}</span> : null}
      </div>

      {series ? <Sparkline points={series} max={max} className={cn("h-8", sparkClass)} /> : null}
    </div>
  );
}
