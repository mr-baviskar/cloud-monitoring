"use client";

import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { cn } from "@/lib/utils";

export interface ChartPoint {
  t: number;
  v: number | null;
}

interface InteractiveChartProps {
  series: ChartPoint[];
  /** Format the hovered value (e.g. "123 ms"). */
  renderValue: (value: number) => string;
  /** Format the hovered timestamp (e.g. "12 Mar, 14:05"). */
  renderLabel?: (t: number) => string;
  /** CSS color used for the line, dot and fill tint. */
  color?: string;
  /** Fixed axis bounds — pass for ratios (0–1). */
  min?: number;
  max?: number;
  /** Chart height in pixels. */
  height?: number;
  emptyLabel?: string;
  className?: string;
  "aria-label"?: string;
}

const PAD = 6; // vertical inset in the 0–100 viewBox

function defaultLabel(t: number): string {
  return new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Dependency-free interactive area chart: hover (or drag on touch, or focus +
 * arrow keys) to read exact values with a crosshair and tooltip.
 */
export function InteractiveChart({
  series,
  renderValue,
  renderLabel = defaultLabel,
  color = "var(--accent)",
  min,
  max,
  height = 160,
  emptyLabel = "No data available yet.",
  className,
  "aria-label": ariaLabel,
}: InteractiveChartProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<number | null>(null);

  const values = useMemo(
    () => series.map((p) => p.v).filter((v): v is number => v !== null && Number.isFinite(v)),
    [series],
  );

  const geom = useMemo(() => {
    const n = series.length;
    if (n === 0 || values.length === 0) return null;

    const dataMin = Math.min(...values);
    const dataMax = Math.max(...values);
    let lo = min ?? dataMin;
    let hi = max ?? dataMax;
    if (hi === lo) {
      const bump = Math.abs(lo) * 0.2 || 1;
      hi = lo + bump;
      lo = lo - bump;
    } else if (min === undefined && max === undefined) {
      const pad = (hi - lo) * 0.12;
      lo -= pad;
      hi += pad;
    }
    const span = hi - lo || 1;

    const xFor = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
    const yFor = (v: number) => PAD + (1 - (v - lo) / span) * (100 - PAD * 2);

    // Contiguous runs of real values → separate sub-paths (gaps stay blank).
    const runs: { line: string; area: string; lastX: number; lastY: number }[] = [];
    let current: [number, number][] = [];
    const flush = () => {
      if (current.length === 0) return;
      const line = current.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
      const first = current[0];
      const last = current[current.length - 1];
      const area = `${line} L${last[0].toFixed(2)},100 L${first[0].toFixed(2)},100 Z`;
      runs.push({ line, area, lastX: last[0], lastY: last[1] });
      current = [];
    };
    series.forEach((p, i) => {
      if (p.v === null || !Number.isFinite(p.v)) {
        flush();
      } else {
        current.push([xFor(i), yFor(p.v)]);
      }
    });
    flush();

    const lastRun = runs[runs.length - 1] ?? null;
    return { n, xFor, yFor, runs, lastRun };
  }, [series, values, min, max]);

  const pick = useCallback(
    (clientX: number) => {
      const el = ref.current;
      if (!el || !geom) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0) return;
      const ratio = (clientX - rect.left) / rect.width;
      const index = Math.round(ratio * (geom.n - 1));
      setActive(Math.min(geom.n - 1, Math.max(0, index)));
    },
    [geom],
  );

  const onPointer = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      pick(event.clientX);
    },
    [pick],
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!geom) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        setActive((prev) => {
          const base = prev ?? geom.n - 1;
          const next = event.key === "ArrowRight" ? base + 1 : base - 1;
          return Math.min(geom.n - 1, Math.max(0, next));
        });
      } else if (event.key === "Escape") {
        setActive(null);
      }
    },
    [geom],
  );

  if (!geom) {
    return (
      <div
        className={cn("flex items-center justify-center rounded-lg border border-border bg-surface-2", className)}
        style={{ height }}
      >
        <p className="text-xs text-muted-foreground">{emptyLabel}</p>
      </div>
    );
  }

  const point = active !== null ? series[active] : null;
  const activeValue = point && point.v !== null ? point.v : null;
  const activeX = active !== null ? geom.xFor(active) : null;
  const activeY = activeValue !== null ? geom.yFor(activeValue) : null;
  const flairX = activeX ?? geom.lastRun?.lastX ?? null;
  const flairY = activeY ?? geom.lastRun?.lastY ?? null;
  const gradientId = `chart-fill-${color.replace(/[^a-z0-9]/gi, "")}`;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={ariaLabel}
      tabIndex={0}
      className={cn(
        "group relative w-full cursor-crosshair select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
      style={{ height }}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={() => setActive(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((y) => (
          <line
            key={y}
            x1="0"
            x2="100"
            y1={y}
            y2={y}
            stroke="var(--border)"
            strokeWidth="0.5"
            opacity="0.35"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {geom.runs.map((run, i) => (
          <g key={i}>
            <path d={run.area} fill={`url(#${gradientId})`} />
            <path
              d={run.line}
              fill="none"
              stroke={color}
              strokeWidth="1.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}

        {activeX !== null ? (
          <line
            x1={activeX}
            x2={activeX}
            y1="0"
            y2="100"
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>

      {/* Endpoint / hovered marker (rendered in HTML so it never distorts). */}
      {flairX !== null && flairY !== null ? (
        <span
          aria-hidden
          className="pointer-events-none absolute z-10 block size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm transition-transform duration-100"
          style={{
            left: `${flairX}%`,
            top: `${flairY}%`,
            borderColor: color,
            background: "var(--surface)",
            transform: active !== null ? "translate(-50%, -50%) scale(1.25)" : undefined,
          }}
        />
      ) : null}

      {/* Tooltip */}
      {activeValue !== null && activeX !== null && activeY !== null ? (
        <div
          className="animate-fade pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full"
          style={{
            left: `${Math.min(90, Math.max(10, activeX))}%`,
            top: `${activeY}%`,
            marginTop: -14,
          }}
        >
          <div className="whitespace-nowrap rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-center shadow-lg">
            <p className="font-mono text-xs font-medium text-foreground tabular-nums">
              {renderValue(activeValue)}
            </p>
            <p className="mt-0.5 font-mono text-[0.58rem] text-muted-foreground">
              {renderLabel(series[active as number].t)}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
