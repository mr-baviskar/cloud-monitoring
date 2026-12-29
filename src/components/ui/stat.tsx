import type { ReactNode } from "react";

import type { BadgeProps } from "@/components/ui/badge";
import { Sparkline } from "@/components/ui/sparkline";
import type { Point } from "@/lib/metrics";
import { cn } from "@/lib/utils";

type Tone = NonNullable<BadgeProps["tone"]>;

interface StatProps {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  series?: Point[];
  sparkClass?: string;
  max?: number;
  tone?: Tone | null;
  icon?: ReactNode;
  className?: string;
}

/** Subtle tinted chip per tone — used for the hint pill so it never overflows. */
const TONE_CHIP: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  info: "bg-info/10 text-info",
};

/** A dense metric tile: label, value, optional hint and sparkline. */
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
  const chipTone: Tone = tone ?? "neutral";
  return (
    <div
      className={cn(
        "group flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface/80 p-4 transition-colors duration-200 hover:border-border-strong hover:bg-surface",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted-foreground">
        {icon ? <span className="shrink-0">{icon}</span> : null}
        <span className="truncate" title={label}>
          {label}
        </span>
      </span>

      <div className="flex items-baseline gap-1">
        <span className="font-mono text-2xl font-semibold leading-none tabular-nums tracking-tight text-foreground">
          {value}
        </span>
        {unit ? <span className="font-mono text-xs text-muted-foreground">{unit}</span> : null}
      </div>

      {hint ? (
        typeof hint === "string" ? (
          <span
            className={cn(
              "inline-flex w-fit shrink-0 items-center rounded-md px-1.5 py-0.5 font-mono text-[0.6rem] font-medium uppercase tracking-wider",
              TONE_CHIP[chipTone],
            )}
          >
            {hint}
          </span>
        ) : (
          hint
        )
      ) : null}

      {series ? <Sparkline points={series} max={max} className={cn("h-8", sparkClass)} /> : null}
    </div>
  );
}
