import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Sentinel persistence layer (PostgreSQL).
 *
 * Design notes:
 *  - Every health/time-series row is produced by a real HTTP request; there is
 *    no synthetic/seed data anywhere in this schema.
 *  - Foreign keys cascade on delete so removing a monitor/user cannot orphan
 *    checks, incidents or delivery records.
 *  - Checks are indexed by `(monitor_id, checked_at DESC)` — the access pattern
 *    for both "latest status" and analytics range scans.
 */

export const checkStatusEnum = pgEnum("check_status", ["up", "degraded", "down"]);
export const httpMethodEnum = pgEnum("http_method", ["GET", "HEAD"]);
export const incidentStatusEnum = pgEnum("incident_status", [
  "open",
  "acknowledged",
  "resolved",
]);
export const channelTypeEnum = pgEnum("channel_type", ["email", "discord", "slack"]);
export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "delivered",
  "failed",
]);

const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("users_email_unique").on(sql`lower(${table.email})`)],
);

export const monitors = pgTable(
  "monitors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    targetUrl: text("target_url").notNull(),
    method: httpMethodEnum("method").notNull().default("GET"),
    expectedStatusCode: integer("expected_status_code").notNull().default(200),
    intervalSeconds: integer("interval_seconds").notNull().default(300),
    timeoutMs: integer("timeout_ms").notNull().default(10_000),
    /** Optional latency budget; a healthy response slower than this is "degraded". */
    latencyThresholdMs: integer("latency_threshold_ms"),
    /** Consecutive failures required before an incident opens. */
    failureThreshold: integer("failure_threshold").notNull().default(3),
    /** Consecutive successes required before an incident resolves. */
    recoveryThreshold: integer("recovery_threshold").notNull().default(2),
    /** Whether to inspect the TLS certificate for https targets. */
    sslMonitoringEnabled: boolean("ssl_monitoring_enabled").notNull().default(true),
    /** Warn when the certificate has fewer than this many days left. */
    sslExpiryThresholdDays: integer("ssl_expiry_threshold_days").notNull().default(14),
    enabled: boolean("enabled").notNull().default(true),
    /** Region label for the worker that created this monitor (informational). */
    region: text("region"),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("monitors_user_idx").on(table.userId),
    index("monitors_enabled_idx").on(table.enabled),
  ],
);

export const monitoringChecks = pgTable(
  "monitoring_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    status: checkStatusEnum("status").notNull(),
    statusCode: integer("status_code"),
    latencyMs: integer("latency_ms"),
    responseSize: integer("response_size"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
    errorMessage: text("error_message"),
    region: text("region"),
    /** Public IPs the hostname resolved to (never private/internal addresses). */
    resolvedIps: jsonb("resolved_ips").$type<string[]>(),
    dnsLookupMs: integer("dns_lookup_ms"),
    /** TLS certificate facts, recorded for https targets. */
    sslExpiresAt: timestamp("ssl_expires_at", { withTimezone: true }),
    sslDaysRemaining: integer("ssl_days_remaining"),
    sslIssuer: text("ssl_issuer"),
    finalUrl: text("final_url"),
    redirectCount: integer("redirect_count"),
  },
  (table) => [
    index("checks_monitor_time_idx").on(table.monitorId, table.checkedAt.desc()),
    index("checks_time_idx").on(table.checkedAt.desc()),
  ],
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds"),
    cause: text("cause").notNull(),
    status: incidentStatusEnum("status").notNull().default("open"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    /** True when the outage started inside a maintenance window. */
    duringMaintenance: boolean("during_maintenance").notNull().default(false),
    createdAt: now(),
  },
  (table) => [
    index("incidents_monitor_idx").on(table.monitorId, table.startedAt.desc()),
    // At most one unresolved incident per monitor.
    uniqueIndex("incidents_one_active_per_monitor")
      .on(table.monitorId)
      .where(sql`${table.resolvedAt} IS NULL`),
  ],
);

export const notificationChannels = pgTable(
  "notification_channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: channelTypeEnum("type").notNull(),
    /** Human label shown in the UI. */
    label: text("label").notNull(),
    /** AES-256-GCM encrypted JSON blob of provider config (webhook URL, address…). */
    configuration: text("configuration").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: now(),
  },
  (table) => [index("channels_user_idx").on(table.userId)],
);

export const notificationEvents = pgTable(
  "notification_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "set null" }),
    monitorId: uuid("monitor_id").references(() => monitors.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => notificationChannels.id, { onDelete: "cascade" }),
    /** The logical event type, e.g. "monitor_down" / "monitor_recovered". */
    eventType: text("event_type").notNull(),
    deliveryStatus: deliveryStatusEnum("delivery_status").notNull().default("pending"),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).defaultNow().notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(1),
    errorMessage: text("error_message"),
    /** Provider HTTP status / message for auditing. */
    providerResponse: text("provider_response"),
  },
  (table) => [
    index("events_channel_idx").on(table.channelId, table.attemptedAt.desc()),
    index("events_incident_idx").on(table.incidentId),
  ],
);

export const maintenanceWindows = pgTable(
  "maintenance_windows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    description: text("description"),
    createdAt: now(),
  },
  (table) => [index("maintenance_monitor_idx").on(table.monitorId, table.startTime)],
);

// ---- Relations ------------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  monitors: many(monitors),
  channels: many(notificationChannels),
}));

export const monitorsRelations = relations(monitors, ({ one, many }) => ({
  user: one(users, { fields: [monitors.userId], references: [users.id] }),
  checks: many(monitoringChecks),
  incidents: many(incidents),
  maintenanceWindows: many(maintenanceWindows),
}));

export const checksRelations = relations(monitoringChecks, ({ one }) => ({
  monitor: one(monitors, {
    fields: [monitoringChecks.monitorId],
    references: [monitors.id],
  }),
}));

export const incidentsRelations = relations(incidents, ({ one, many }) => ({
  monitor: one(monitors, { fields: [incidents.monitorId], references: [monitors.id] }),
  events: many(notificationEvents),
}));

export const channelsRelations = relations(notificationChannels, ({ one, many }) => ({
  user: one(users, { fields: [notificationChannels.userId], references: [users.id] }),
  events: many(notificationEvents),
}));

export const eventsRelations = relations(notificationEvents, ({ one }) => ({
  incident: one(incidents, {
    fields: [notificationEvents.incidentId],
    references: [incidents.id],
  }),
  channel: one(notificationChannels, {
    fields: [notificationEvents.channelId],
    references: [notificationChannels.id],
  }),
}));

export const maintenanceRelations = relations(maintenanceWindows, ({ one }) => ({
  monitor: one(monitors, {
    fields: [maintenanceWindows.monitorId],
    references: [monitors.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type Monitor = typeof monitors.$inferSelect;
export type NewMonitor = typeof monitors.$inferInsert;
export type MonitoringCheck = typeof monitoringChecks.$inferSelect;
export type NewMonitoringCheck = typeof monitoringChecks.$inferInsert;
export type Incident = typeof incidents.$inferSelect;
export type NotificationChannel = typeof notificationChannels.$inferSelect;
export type NotificationEvent = typeof notificationEvents.$inferSelect;
export type MaintenanceWindow = typeof maintenanceWindows.$inferSelect;
