import { Badge } from "@/components/ui/badge";
import { statusMeta, type DisplayStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

interface StatusPillProps {
  status: DisplayStatus;
  compact?: boolean;
  className?: string;
}

/** A tinted pill with a leading status dot. */
export function StatusPill({ status, compact = false, className }: StatusPillProps) {
  const meta = statusMeta(status);
  return (
    <Badge tone={meta.tone} className={cn("gap-1.5", className)}>
      <span
        className={cn(
          "size-1.5 rounded-full bg-current",
          (status === "down" || status === "degraded") && "animate-pulse-dot",
        )}
      />
      {compact ? meta.tag : meta.label}
    </Badge>
  );
}

/** A standalone, optionally pulsing status dot. */
export function StatusDot({
  status,
  size = 8,
  className,
}: {
  status: DisplayStatus;
  size?: number;
  className?: string;
}) {
  const meta = statusMeta(status);
  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <span className="absolute inset-0 rounded-full" style={{ background: meta.color }} />
      {status !== "paused" && status !== "pending" ? (
        <span
          className="absolute inset-0 rounded-full animate-ring"
          style={{ background: meta.color }}
        />
      ) : null}
    </span>
  );
}
