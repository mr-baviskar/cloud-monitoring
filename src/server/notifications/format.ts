/**
 * Pure notification formatting. Kept separate from delivery so it can be unit
 * tested without any network access.
 */

export type NotificationEventType =
  | "monitor_down"
  | "monitor_recovered"
  | "ssl_expiring"
  | "latency_threshold";

export interface NotificationContext {
  monitorName: string;
  monitorUrl: string;
  eventType: NotificationEventType;
  appUrl: string;
  /** Human status label, e.g. "Down". */
  status?: string;
  cause?: string | null;
  statusCode?: number | null;
  latencyMs?: number | null;
  startedAt?: Date | string | null;
  durationSeconds?: number | null;
  daysRemaining?: number | null;
  sslValidTo?: string | null;
}

export interface FormattedNotification {
  title: string;
  lines: string[];
  /** Single-block text used by Slack/Discord. */
  body: string;
  emoji: string;
  severity: "critical" | "warning" | "resolved";
}

const EVENT_META: Record<
  NotificationEventType,
  { emoji: string; severity: FormattedNotification["severity"]; verb: string }
> = {
  monitor_down: { emoji: "🔴", severity: "critical", verb: "is DOWN" },
  monitor_recovered: { emoji: "🟢", severity: "resolved", verb: "has recovered" },
  ssl_expiring: { emoji: "🟠", severity: "warning", verb: "has an SSL certificate expiring soon" },
  latency_threshold: { emoji: "🟡", severity: "warning", verb: "exceeded its latency threshold" },
};

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}m ${seconds % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** Build a provider-agnostic notification from an event context. */
export function formatNotification(ctx: NotificationContext): FormattedNotification {
  const meta = EVENT_META[ctx.eventType];
  const title = `${meta.emoji} ${ctx.monitorName} ${meta.verb}`;
  const lines: string[] = [`URL: ${ctx.monitorUrl}`];

  if (ctx.status) lines.push(`Status: ${ctx.status}`);
  if (ctx.cause) lines.push(`Cause: ${ctx.cause}`);
  if (ctx.statusCode !== null && ctx.statusCode !== undefined) {
    lines.push(`HTTP status: ${ctx.statusCode}`);
  }
  if (ctx.latencyMs !== null && ctx.latencyMs !== undefined) {
    lines.push(`Latency: ${Math.round(ctx.latencyMs)}ms`);
  }
  if (ctx.startedAt) {
    lines.push(`Started: ${new Date(ctx.startedAt).toISOString()}`);
  }
  const duration = formatDuration(ctx.durationSeconds);
  if (duration) lines.push(`Duration: ${duration}`);
  if (ctx.daysRemaining !== null && ctx.daysRemaining !== undefined) {
    lines.push(`Certificate expires in: ${ctx.daysRemaining} day(s)`);
    if (ctx.sslValidTo) lines.push(`Valid until: ${ctx.sslValidTo}`);
  }
  lines.push(`Dashboard: ${ctx.appUrl}/dashboard`);

  return {
    title,
    lines,
    body: `${title}\n${lines.join("\n")}`,
    emoji: meta.emoji,
    severity: meta.severity,
  };
}
