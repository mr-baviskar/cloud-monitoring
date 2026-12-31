import { ApiError, jsonError, jsonOk, parseBody, route } from "@/server/api";
import { requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { notificationEvents } from "@/server/db/schema";
import { env } from "@/server/env";
import type { FormattedNotification } from "@/server/notifications/format";
import { deliver, type EmailConfig, type WebhookConfig } from "@/server/notifications/providers";
import { getOwnedChannel, parseChannelConfig } from "@/server/notifications/service";
import { notificationDeliveryTotal } from "@/server/metrics";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { channelTestSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Send a real test notification through a saved channel (by id) or an inline
 * configuration, and report exactly what the provider returned. "Delivered" is
 * only shown when the provider actually accepted the message.
 */
export const POST = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);

  const limit = rateLimit(clientKey(request, "notify-test", user.id), 10, 5 * 60_000);
  if (!limit.ok) return jsonError(429, "Test notifications are limited to 10 per 5 minutes.");

  const input = await parseBody(request, channelTestSchema);

  let type: "email" | "discord" | "slack";
  let config: EmailConfig | WebhookConfig;
  let channelId: string | null = null;

  if (input.channelId) {
    const channel = await getOwnedChannel(db, user.id, input.channelId);
    if (!channel) return jsonError(404, "Notification channel not found");
    type = channel.type;
    try {
      config = parseChannelConfig(channel);
    } catch {
      throw new ApiError(500, "Stored channel configuration could not be decrypted.");
    }
    channelId = channel.id;
  } else if (input.type && input.config) {
    type = input.type;
    config = input.config as EmailConfig & WebhookConfig;
  } else {
    throw new ApiError(400, "Provide a channelId, or both type and config for an inline test.");
  }

  const now = new Date();
  const notification: FormattedNotification = {
    title: "🔔 Sentinel test notification",
    lines: [
      "This is a test alert from your Sentinel dashboard.",
      `Channel type: ${type}`,
      `Sent at: ${now.toISOString()}`,
    ],
    body: [
      "🔔 Sentinel test notification",
      "This is a test alert from your Sentinel dashboard.",
      `Channel type: ${type}`,
      `Sent at: ${now.toISOString()}`,
    ].join("\n"),
    emoji: "🔔",
    severity: "warning",
  };

  let outcome;
  try {
    outcome = await deliver(type, config, notification);
  } catch (cause) {
    outcome = {
      ok: false,
      provider: type,
      message: cause instanceof Error ? cause.message : "Delivery failed",
    };
  }

  // Record the real attempt for saved channels so it appears in delivery history.
  if (channelId) {
    await db.insert(notificationEvents).values({
      channelId,
      eventType: "test",
      deliveryStatus: outcome.ok ? "delivered" : "failed",
      deliveredAt: outcome.ok ? new Date() : null,
      errorMessage: outcome.ok ? null : outcome.message.slice(0, 500),
      providerResponse: outcome.message.slice(0, 500),
    });
  }
  notificationDeliveryTotal.inc({ channel: type, status: outcome.ok ? "delivered" : "failed" });

  return jsonOk({
    ok: outcome.ok,
    provider: outcome.provider,
    httpStatus: outcome.httpStatus ?? null,
    message: outcome.message,
    appUrl: env.appUrl,
  });
});
