"use client";

import { useMemo, useRef, useState } from "react";

import type { CheckResult } from "@/lib/types";
import { cn, formatClock, formatMs } from "@/lib/utils";

const W = 640;
const H = 200;
const PAD_TOP = 18;
const PAD_BOTTOM = 24;

interface LatencyChartProps {
  checks: CheckResult[];
  budgetMs: number;
  className?: string;
}

/** Interactive, dependency-free latency chart with outage markers. */
export function LatencyChart({ checks, budgetMs, className }: LatencyChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const model = useMemo(() => {
    const n = checks.length;
    const latencies = checks
      .map((check) => check.latencyMs)
      .filter((value): value is number => value !== null);
    const peak = Math.max(budgetMs, ...latencies, 10) * 1.12;
    const xAt = (index: number) => (n <= 1 ? W / 2 : (index / (n - 1)) * W);
    const yFor = (value: number) => PAD_TOP + (1 - value / peak) * (H - PAD_TOP - PAD_BOTTOM);
    const baseline = H - PAD_BOTTOM;

    const coords = checks.map((check, index) => ({
      x: xAt(index),
      y: check.latencyMs !== null ? yFor(check.latencyMs) : baseline,
      down: check.statusLabel === "down",
      check,
    }));

    const line = coords
      .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(" ");
    const area =
      coords.length > 0
        ? `${line} L${coords[coords.length - 1].x.toFixed(1)},${baseline} L${coords[0].x.toFixed(1)},${baseline} Z`
        : "";

    return { n, peak, coords, line, area, baseline, budgetY: yFor(budgetMs) };
  }, [checks, budgetMs]);

  const hoverPoint = hover !== null ? model.coords[hover] : null;

  function handleMove(event: React.MouseEvent<HTMLDivElement>) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || model.n === 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    setHover(Math.round(ratio * (model.n - 1)));
  }

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (model.n === 0) return;
    const max = model.n - 1;
    const current = hover ?? max;
    let next = current;
    switch (event.key) {
      case "ArrowRight":
        next = Math.min(max, current + 1);
        break;
      case "ArrowLeft":
        next = Math.max(0, current - 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    setHover(next);
  }

  if (checks.length === 0) {
    return (
      <div
        className={cn(
          "flex h-56 items-center justify-center rounded-xl border border-dashed border-border bg-surface/40 font-mono text-xs text-muted-foreground",
          className,
        )}
      >
        Waiting for the first check…
      </div>
    );
  }

  const gridValues = [1, 2 / 3, 1 / 3, 0].map((fraction) => Math.round(model.peak * fraction));

  return (
    <div className={cn("flex gap-2", className)}>
      <div className="flex h-56 flex-col justify-between py-1.5 text-right font-mono text-[0.6rem] text-muted-foreground">
        {gridValues.map((value) => (
          <span key={value}>{formatMs(value)}</span>
        ))}
      </div>

      <div className="relative h-56 flex-1">
        <div
          ref={wrapRef}
          tabIndex={0}
          role="img"
          aria-label={`Latency over the last ${checks.length} checks versus a ${formatMs(budgetMs)} budget. Use the left and right arrow keys to inspect individual checks.`}
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
          onKeyDown={handleKey}
          onBlur={() => setHover(null)}
          className="relative h-full w-full select-none rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            aria-hidden
          >
            {gridValues.map((value, index) => {
              const y = PAD_TOP + (index / (gridValues.length - 1)) * (H - PAD_TOP - PAD_BOTTOM);
              return (
                <line
                  key={value}
                  x1={0}
                  x2={W}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            {/* latency budget */}
            <line
              x1={0}
              x2={W}
              y1={model.budgetY}
              y2={model.budgetY}
              stroke="var(--warning)"
              strokeWidth={1}
              strokeDasharray="5 6"
              opacity={0.6}
              vectorEffect="non-scaling-stroke"
            />

            <path d={model.area} fill="var(--accent)" opacity={0.12} />
            <path
              d={model.line}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />

            {hoverPoint ? (
              <line
                x1={hoverPoint.x}
                x2={hoverPoint.x}
                y1={PAD_TOP - 6}
                y2={model.baseline}
                stroke="var(--border-strong)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>

          {/* Outage markers + hover dot rendered as crisp HTML overlays */}
          {model.coords.map((point, index) =>
            point.down ? (
              <span
                key={index}
                className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-danger ring-2 ring-danger/30"
                style={{ left: `${(point.x / W) * 100}%`, top: `${(point.y / H) * 100}%` }}
                aria-hidden
              />
            ) : null,
          )}
          {hoverPoint ? (
            <span
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background"
              style={{
                left: `${(hoverPoint.x / W) * 100}%`,
                top: `${(hoverPoint.y / H) * 100}%`,
                background: hoverPoint.down ? "var(--danger)" : "var(--accent)",
              }}
              aria-hidden
            />
          ) : null}
        </div>

        {hoverPoint ? (
          <div
            className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-lg border border-border bg-elevated px-2.5 py-1.5 font-mono text-[0.65rem] shadow-xl"
            style={{ left: `${Math.min(90, Math.max(10, (hoverPoint.x / W) * 100))}%` }}
          >
            <div className="text-foreground">
              {hoverPoint.down
                ? "outage"
                : formatMs(hoverPoint.check.latencyMs ?? 0)}
            </div>
            <div className="text-muted-foreground">{formatClock(hoverPoint.check.t)}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

