import { env } from "@/server/env";
import { SsrfError, assertUrlAllowed, resolvePublicAddresses } from "@/server/http/probe";
import type { FormattedNotification } from "@/server/notifications/format";

export interface DeliveryResult {
  ok: boolean;
  provider: string;
  /** Provider HTTP status when applicable. */
  httpStatus?: number;
  message: string;
}

export interface EmailConfig {
  to: string;
  /** Optional per-channel override of the "from" address. */
  from?: string;
}

export interface WebhookConfig {
  webhookUrl: string;
}

/**
 * Return the status of every notification transport based purely on environment
 * configuration — used by the UI to show "Not configured" honestly.
 */
export function transportStatus() {
  return {
    email: {
      configured: Boolean(env.resendApiKey) || Boolean(env.smtpHost),
      provider: env.resendApiKey ? "resend" : env.smtpHost ? "smtp" : null,
    },
    discord: { configured: Boolean(env.discordWebhookUrl) },
    slack: { configured: Boolean(env.slackWebhookUrl) },
  } as const;
}

async function withRetries(
  attempt: () => Promise<DeliveryResult>,
  retries = 2,
): Promise<DeliveryResult> {
  let last: DeliveryResult = { ok: false, provider: "unknown", message: "No attempt made" };
  for (let i = 0; i <= retries; i += 1) {
    try {
      last = await attempt();
    } catch (cause) {
      last = {
        ok: false,
        provider: last.provider,
        message: cause instanceof Error ? cause.message : "Network error",
      };
    }
    if (last.ok) return last;
    // Retry on transient failures (network errors or 5xx); not on 4xx.
    if (last.httpStatus && last.httpStatus < 500) return last;
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  return last;
}

/**
 * Guard outgoing webhook deliveries with the same SSRF rules used by the
 * monitor probe: https-only, no blocked hostnames, and every resolved address
 * must be globally routable. This stops a channel from being aimed at internal
 * services or a cloud-metadata endpoint.
 */
async function assertSafeWebhook(url: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SsrfError("Webhook URL is not a valid URL");
  }
  // Self-hosted opt-in: permit private/loopback webhooks (e.g. an internal
  // relay). Disabled by default; see SENTINEL_ALLOW_PRIVATE_WEBHOOKS.
  if (env.allowPrivateWebhooks) return;
  assertUrlAllowed(parsed);
  if (parsed.protocol !== "https:") throw new SsrfError("Webhook URL must use https");
  await resolvePublicAddresses(parsed.hostname);
}

async function sendDiscord(config: WebhookConfig, notification: FormattedNotification): Promise<DeliveryResult> {
  await assertSafeWebhook(config.webhookUrl);
  const res = await fetch(config.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: notification.body.slice(0, 1900) }),
  });
  const text = await res.text().catch(() => "");
  return {
    ok: res.ok,
    provider: "discord",
    httpStatus: res.status,
    message: res.ok ? "Delivered to Discord" : `Discord responded ${res.status}: ${text.slice(0, 200)}`,
  };
}

async function sendSlack(config: WebhookConfig, notification: FormattedNotification): Promise<DeliveryResult> {
  await assertSafeWebhook(config.webhookUrl);
  const res = await fetch(config.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: notification.body }),
  });
  // Slack returns HTTP 200 with body "ok" on success.
  const text = await res.text().catch(() => "");
  const ok = res.ok && text.trim().toLowerCase() === "ok";
  return {
    ok,
    provider: "slack",
    httpStatus: res.status,
    message: ok ? "Delivered to Slack" : `Slack responded ${res.status}: ${text.slice(0, 200)}`,
  };
}

async function sendEmail(config: EmailConfig, notification: FormattedNotification): Promise<DeliveryResult> {
  const from = config.from ?? env.resendFrom ?? env.smtpUsername;

  if (env.resendApiKey) {
    if (!from) {
      return {
        ok: false,
        provider: "resend",
        message: "RESEND_FROM (or a channel 'from') is required to send email via Resend",
      };
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [config.to],
        subject: notification.title,
        text: notification.body,
      }),
    });
    const payload = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    return {
      ok: res.ok,
      provider: "resend",
      httpStatus: res.status,
      message: res.ok
        ? `Delivered via Resend (id ${payload?.id ?? "unknown"})`
        : `Resend responded ${res.status}: ${payload?.message ?? "unknown error"}`,
    };
  }

  if (env.smtpHost) {
    // Loaded lazily so the web bundle never pulls in nodemailer.
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth:
        env.smtpUsername && env.smtpPassword
          ? { user: env.smtpUsername, pass: env.smtpPassword }
          : undefined,
    });
    const info = await transport.sendMail({
      from: from ?? `Sentinel <no-reply@${env.smtpHost}>`,
      to: config.to,
      subject: notification.title,
      text: notification.body,
    });
    return {
      ok: true,
      provider: "smtp",
      message: `Delivered via SMTP (${info.messageId})`,
    };
  }

  return {
    ok: false,
    provider: "email",
    message: "Email is not configured. Set RESEND_API_KEY or SMTP_HOST.",
  };
}

/** Send one notification through a single channel, with retries. */
export function deliver(
  type: "email" | "discord" | "slack",
  config: EmailConfig | WebhookConfig,
  notification: FormattedNotification,
): Promise<DeliveryResult> {
  return withRetries(() => {
    switch (type) {
      case "discord":
        return sendDiscord(config as WebhookConfig, notification);
      case "slack":
        return sendSlack(config as WebhookConfig, notification);
      case "email":
        return sendEmail(config as EmailConfig, notification);
    }
  });
}
