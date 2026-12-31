import type { Point } from "@/lib/metrics";

import { cn } from "@/lib/utils";

interface SparklineProps {
  points: Point[];
  className?: string;
  /** Fill the area under the line. */
  fill?: boolean;
  strokeWidth?: number;
  /** Fixed max for the y-axis (defaults to the series max). */
  max?: number;
}

const W = 100;
const H = 32;

/** Dependency-free SVG sparkline that stretches to its container. */
export function Sparkline({ points, className, fill = true, strokeWidth = 1.6, max }: SparklineProps) {
  if (points.length === 0) {
    return <div className={cn("h-8 w-full rounded bg-muted/50", className)} aria-hidden />;
  }

  const values = points.map((p) => p.v);
  const top = max ?? Math.max(...values, 0.0001);
  const bottom = Math.min(...values, 0);
  const range = top - bottom || 1;
  const step = values.length > 1 ? W / (values.length - 1) : W;

  const coords = values.map((value, index) => {
    const x = index * step;
    const y = H - 2 - ((value - bottom) / range) * (H - 4);
    return [x, y] as const;
  });

  const line = coords
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn("h-8 w-full text-accent", className)}
      aria-hidden
    >
      {fill && <path d={area} fill="currentColor" opacity={0.12} />}
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r={1.6} fill="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
