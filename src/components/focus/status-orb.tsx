"use client";

import { statusMeta, type DisplayStatus } from "@/lib/status";
import { cn, formatMs } from "@/lib/utils";

interface StatusOrbProps {
  status: DisplayStatus;
  latencyMs: number | null;
  size?: number;
  className?: string;
}

/** A large, animated status orb showing the latest latency at its core. */
export function StatusOrb({ status, latencyMs, size = 220, className }: StatusOrbProps) {
  const meta = statusMeta(status);
  const active = status === "up" || status === "degraded" || status === "down";
  const hasLatency = latencyMs != null;
  const formatted = hasLatency ? formatMs(latencyMs) : null;
  const numeric = hasLatency ? formatted!.replace(/[a-z]+$/i, "") : null;
  const unit = hasLatency ? formatted!.slice(numeric!.length) : null;

  return (
    <div
      role="img"
      aria-label={
        hasLatency
          ? `Status ${meta.tag}: last response ${formatted}`
          : `Status ${meta.tag}: awaiting first check`
      }
      className={cn("relative flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      {/* Soft colour glow */}
      <div
        className="absolute inset-0 rounded-full blur-2xl"
        style={{ background: meta.color, opacity: 0.28 }}
      />

      {/* Expanding rings */}
      {active
        ? [0, 1, 2].map((i) => (
            <span
              key={i}
              className="animate-ring absolute rounded-full border-2"
              style={{
                width: size * 0.62,
                height: size * 0.62,
                borderColor: meta.color,
                animationDelay: `${i * 0.85}s`,
              }}
            />
          ))
        : null}

      {/* Core disc */}
      <div
        className="relative flex flex-col items-center justify-center rounded-full border-2"
        style={{
          width: size * 0.62,
          height: size * 0.62,
          borderColor: meta.color,
          background:
            "radial-gradient(circle at 50% 30%, color-mix(in oklab, " +
            meta.color +
            " 26%, var(--surface)), var(--surface) 72%)",
          boxShadow: `0 0 60px -18px ${meta.color}`,
        }}
      >
        {hasLatency ? (
          <>
            <span
              className="font-mono text-4xl font-semibold tabular-nums leading-none text-foreground sm:text-[2.6rem]"
              style={{ textShadow: `0 0 24px ${meta.color}` }}
            >
              {numeric}
              <span className="ml-0.5 text-lg text-muted-foreground">{unit}</span>
            </span>
            <span className="mt-1.5 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-muted-foreground">
              last response
            </span>
          </>
        ) : (
          <>
            <span
              className="font-mono text-2xl font-semibold uppercase tracking-[0.12em]"
              style={{ color: meta.color }}
            >
              {meta.tag}
            </span>
            <span className="mt-1.5 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-muted-foreground">
              awaiting check
            </span>
          </>
        )}
      </div>
    </div>
  );
}
