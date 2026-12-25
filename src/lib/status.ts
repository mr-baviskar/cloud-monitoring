import type { CheckResult, CheckStatus, Target } from "@/lib/types";

export type DisplayStatus = CheckStatus | "pending" | "paused";

export interface StatusMeta {
  label: string;
  /** Short uppercase tag for dense UI. */
  tag: string;
  tone: "success" | "warning" | "danger" | "neutral" | "info";
  /** CSS custom-property reference for the status colour. */
  color: string;
}

const META: Record<DisplayStatus, StatusMeta> = {
  up: { label: "Operational", tag: "UP", tone: "success", color: "var(--success)" },
  degraded: { label: "Degraded", tag: "SLOW", tone: "warning", color: "var(--warning)" },
  down: { label: "Down", tag: "DOWN", tone: "danger", color: "var(--danger)" },
  pending: { label: "Pending", tag: "WAIT", tone: "info", color: "var(--info)" },
  paused: { label: "Paused", tag: "PAUSED", tone: "neutral", color: "var(--muted-foreground)" },
};

export function statusMeta(status: DisplayStatus): StatusMeta {
  return META[status];
}

/** Resolve the current display status for a target from its recent checks. */
export function resolveStatus(target: Target, checks: CheckResult[]): DisplayStatus {
  if (!target.enabled) return "paused";
  const last = checks[checks.length - 1];
  return last ? last.statusLabel : "pending";
}

/** Human label for an HTTP status code. */
export function statusClassLabel(status: number | null): string {
  if (status === null) return "-";
  return `${status}`;
}
