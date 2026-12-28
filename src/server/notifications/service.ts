import { and, desc, eq, gte } from "drizzle-orm";

import { decryptJson, encryptJson, maskSecret } from "@/server/crypto";
import type { Db } from "@/server/db/client";
import {
  notificationChannels,
  notificationEvents,
  type Incident,
  type Monitor,
  type NotificationChannel,
} from "@/server/db/schema";
import { env } from "@/server/env";
import {
  formatNotification,
  type NotificationContext,
  type NotificationEventType,
} from "@/server/notifications/format";
import { deliver, type EmailConfig, type WebhookConfig } from "@/server/notifications/providers";
import { notificationDeliveryTotal } from "@/server/metrics";
import type { ChannelCreateInput } from "@/server/validation";

/** Parse a channel's encrypted configuration into a provider-specific shape. */
export function parseChannelConfig(channel: NotificationChannel): EmailConfig | WebhookConfig {
  return decryptJson<EmailConfig & WebhookConfig>(channel.configuration);
}

/** Has an identical alert already been delivered for this monitor/channel? */
async function alreadyNotified(
  db: Db,
  params: { channelId: string; monitorId: string; eventType: NotificationEventType; withinHours?: number },
): Promise<boolean> {
  const conditions = [
    eq(notificationEvents.channelId, params.channelId),
    eq(notificationEvents.monitorId, params.monitorId),
    eq(notificationEvents.eventType, params.eventType),
    eq(notificationEvents.deliveryStatus, "delivered"),
  ];
  if (params.withinHours) {
    conditions.push(
      gte(notificationEvents.attemptedAt, new Date(Date.now() - params.withinHours * 3_600_000)),
    );
  }
  const rows = await db
    .select({ id: notificationEvents.id })
    .from(notificationEvents)
    .where(and(...conditions))
    .limit(1);
  return rows.length > 0;
}

export interface DispatchResult {
  channelId: string;
  type: string;
  eventType: NotificationEventType;
  ok: boolean;
  skipped: boolean;
  message: string;
}

/**
 * Deliver a notification to every enabled channel for a user, recording a
 * notification_events row per attempt. Duplicate alerts for the same
 * monitor/channel/event are suppressed unless `dedupeWindowHours` is 0.
 */
export async function dispatchNotification(
  db: Db,
  params: {
    userId: string;
    monitor: Monitor;
    context: Omit<NotificationContext, "monitorName" | "monitorUrl" | "appUrl">;
    incidentId?: string | null;
    dedupeWindowHours?: number;
  },
): Promise<DispatchResult[]> {
  const channels = await db
    .select()
    .from(notificationChannels)
    .where(and(eq(notificationChannels.userId, params.userId), eq(notificationChannels.enabled, true)));

  const notification = formatNotification({
    ...params.context,
    monitorName: params.monitor.name,
    monitorUrl: params.monitor.targetUrl,
    appUrl: env.appUrl,
  });

  const results: DispatchResult[] = [];
  for (const channel of channels) {
    const base = {
      channelId: channel.id,
      type: channel.type,
      eventType: params.context.eventType,
    };

    if (params.dedupeWindowHours && params.dedupeWindowHours > 0) {
      const dup = await alreadyNotified(db, {
        channelId: channel.id,
        monitorId: params.monitor.id,
        eventType: params.context.eventType,
        withinHours: params.dedupeWindowHours,
      });
      if (dup) {
        notificationDeliveryTotal.inc({ channel: channel.type, status: "skipped" });
        results.push({ ...base, ok: true, skipped: true, message: "Duplicate suppressed" });
        continue;
      }
    }

    let result: { ok: boolean; message: string };
    try {
      const config = parseChannelConfig(channel);
      const outcome = await deliver(channel.type, config, notification);
      result = { ok: outcome.ok, message: outcome.message };
    } catch (cause) {
      result = { ok: false, message: cause instanceof Error ? cause.message : "Delivery failed" };
    }

    await db.insert(notificationEvents).values({
      incidentId: params.incidentId ?? null,
      monitorId: params.monitor.id,
      channelId: channel.id,
      eventType: params.context.eventType,
      deliveryStatus: result.ok ? "delivered" : "failed",
      deliveredAt: result.ok ? new Date() : null,
      errorMessage: result.ok ? null : result.message.slice(0, 500),
      providerResponse: result.message.slice(0, 500),
    });

    results.push({ ...base, ok: result.ok, skipped: false, message: result.message });
    notificationDeliveryTotal.inc({ channel: channel.type, status: result.ok ? "delivered" : "failed" });
  }
  return results;
}

/** Fire the monitor-down alert for a newly opened incident. */
export async function notifyIncidentOpened(
  db: Db,
  monitor: Monitor,
  incident: Incident,
  latest: { statusCode: number | null; latencyMs: number | null; cause: string },
): Promise<DispatchResult[]> {
  if (incident.duringMaintenance) {
    // Suppress alerts during declared maintenance, but keep the incident record.
    return [];
  }
  return dispatchNotification(db, {
    userId: monitor.userId,
    monitor,
    incidentId: incident.id,
    context: {
      eventType: "monitor_down",
      status: "Down",
      cause: latest.cause,
      statusCode: latest.statusCode,
      latencyMs: latest.latencyMs,
      startedAt: incident.startedAt,
    },
    // One "down" alert per 5 minutes per channel, per monitor.
    dedupeWindowHours: 1 / 12,
  });
}

/** Fire the recovery alert when an incident resolves. */
export async function notifyIncidentResolved(
  db: Db,
  monitor: Monitor,
  incident: Incident,
  latest: { latencyMs: number | null },
): Promise<DispatchResult[]> {
  return dispatchNotification(db, {
    userId: monitor.userId,
    monitor,
    incidentId: incident.id,
    context: {
      eventType: "monitor_recovered",
      status: "Operational",
      latencyMs: latest.latencyMs,
      startedAt: incident.startedAt,
      durationSeconds: incident.durationSeconds,
    },
    dedupeWindowHours: 1 / 12,
  });
}

/** Fire the SSL-expiry warning (deduped to one alert per day per channel). */
export async function notifySslExpiring(
  db: Db,
  monitor: Monitor,
  ssl: { daysRemaining: number; validTo: string | null },
): Promise<DispatchResult[]> {
  return dispatchNotification(db, {
    userId: monitor.userId,
    monitor,
    context: {
      eventType: "ssl_expiring",
      status: "Certificate expiring",
      daysRemaining: ssl.daysRemaining,
      sslValidTo: ssl.validTo,
    },
    dedupeWindowHours: 24,
  });
}

/** Recent delivery history for a user's channels. */
export async function recentDeliveries(db: Db, userId: string, limit = 50) {
  return db
    .select({
      id: notificationEvents.id,
      channelId: notificationEvents.channelId,
      monitorId: notificationEvents.monitorId,
      incidentId: notificationEvents.incidentId,
      eventType: notificationEvents.eventType,
      deliveryStatus: notificationEvents.deliveryStatus,
      attemptedAt: notificationEvents.attemptedAt,
      errorMessage: notificationEvents.errorMessage,
    })
    .from(notificationEvents)
    .innerJoin(notificationChannels, eq(notificationEvents.channelId, notificationChannels.id))
    .where(eq(notificationChannels.userId, userId))
    .orderBy(desc(notificationEvents.attemptedAt))
    .limit(limit);
}

/** A channel as shown in the UI — never exposes the encrypted configuration. */
export interface ChannelView {
  id: string;
  type: "email" | "discord" | "slack";
  label: string;
  enabled: boolean;
  createdAt: string;
  /** Non-secret destination summary (email address or webhook host). */
  destination: string;
}

function channelDestination(
  type: NotificationChannel["type"],
  config: EmailConfig | WebhookConfig,
): string {
  if (type === "email") return (config as EmailConfig).to ?? "";
  const url = (config as WebhookConfig).webhookUrl ?? "";
  try {
    return new URL(url).host;
  } catch {
    return maskSecret(url);
  }
}

/** List a user's notification channels with masked destinations. */
export async function listChannels(db: Db, userId: string): Promise<ChannelView[]> {
  const rows = await db
    .select()
    .from(notificationChannels)
    .where(eq(notificationChannels.userId, userId))
    .orderBy(desc(notificationChannels.createdAt));
  return rows.map((row) => {
    let destination = "(configuration unreadable)";
    try {
      destination = channelDestination(row.type, parseChannelConfig(row));
    } catch {
      // Leave the honest fallback when decryption fails (e.g. key rotated).
    }
    return {
      id: row.id,
      type: row.type,
      label: row.label,
      enabled: row.enabled,
      createdAt: row.createdAt.toISOString(),
      destination,
    };
  });
}

/** Load one channel owned by the user. */
export async function getOwnedChannel(
  db: Db,
  userId: string,
  channelId: string,
): Promise<NotificationChannel | null> {
  const rows = await db
    .select()
    .from(notificationChannels)
    .where(and(eq(notificationChannels.id, channelId), eq(notificationChannels.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Create a channel, encrypting its configuration at rest. */
export async function createChannel(
  db: Db,
  userId: string,
  input: ChannelCreateInput,
): Promise<ChannelView> {
  const inserted = await db
    .insert(notificationChannels)
    .values({
      userId,
      type: input.type,
      label: input.label,
      configuration: encryptJson(input.config),
      enabled: input.enabled,
    })
    .returning();
  const row = inserted[0];
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    destination: channelDestination(row.type, input.config),
  };
}

/** Enable/disable a channel. Returns false when it isn't the user's. */
export async function setChannelEnabled(
  db: Db,
  userId: string,
  channelId: string,
  enabled: boolean,
): Promise<boolean> {
  const updated = await db
    .update(notificationChannels)
    .set({ enabled })
    .where(and(eq(notificationChannels.id, channelId), eq(notificationChannels.userId, userId)))
    .returning({ id: notificationChannels.id });
  return updated.length > 0;
}

/** Delete a channel (cascades its delivery history). Returns false if not owned. */
export async function deleteChannel(
  db: Db,
  userId: string,
  channelId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(notificationChannels)
    .where(and(eq(notificationChannels.id, channelId), eq(notificationChannels.userId, userId)))
    .returning({ id: notificationChannels.id });
  return deleted.length > 0;
}
