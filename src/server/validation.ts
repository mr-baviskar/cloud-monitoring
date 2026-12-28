import { z } from "zod";

import { assertUrlAllowed } from "@/server/http/probe";

/** Check intervals supported by the scheduler (seconds). */
export const INTERVAL_OPTIONS = [30, 60, 300, 600, 1800, 3600] as const;

const urlSchema = z
  .string()
  .trim()
  .min(1, "A target URL is required")
  .max(2048)
  .superRefine((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a valid absolute URL (https://…)" });
      return;
    }
    try {
      // Reject non-http(s) schemes and obviously-private hosts at creation time.
      assertUrlAllowed(parsed);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : "URL is not allowed",
      });
    }
  });

export const monitorCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  targetUrl: urlSchema,
  method: z.enum(["GET", "HEAD"]).default("GET"),
  expectedStatusCode: z.number().int().min(100).max(599).default(200),
  intervalSeconds: z
    .number()
    .int()
    .refine((v) => (INTERVAL_OPTIONS as readonly number[]).includes(v), {
      message: `Interval must be one of: ${INTERVAL_OPTIONS.join(", ")} seconds`,
    })
    .default(300),
  timeoutMs: z.number().int().min(1000).max(60_000).default(10_000),
  latencyThresholdMs: z.number().int().min(1).max(120_000).nullable().optional(),
  failureThreshold: z.number().int().min(1).max(10).default(3),
  recoveryThreshold: z.number().int().min(1).max(10).default(2),
  sslMonitoringEnabled: z.boolean().default(true),
  sslExpiryThresholdDays: z.number().int().min(1).max(365).default(14),
  enabled: z.boolean().default(true),
});

export const monitorUpdateSchema = monitorCreateSchema.partial();

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  name: z.string().trim().min(1, "Name is required").max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const webhookSchema = z.object({
  webhookUrl: z
    .string()
    .trim()
    .min(1, "A webhook URL is required")
    .max(2048)
    .refine((v) => /^https:\/\//i.test(v), "Webhook URL must use https"),
});

const emailConfigSchema = z.object({
  to: z.string().trim().email("Enter a valid recipient email"),
  from: z.string().trim().email("Enter a valid sender email").optional(),
});

export const channelCreateSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("discord"), label: z.string().trim().min(1).max(80), enabled: z.boolean().default(true), config: webhookSchema }),
  z.object({ type: z.literal("slack"), label: z.string().trim().min(1).max(80), enabled: z.boolean().default(true), config: webhookSchema }),
  z.object({ type: z.literal("email"), label: z.string().trim().min(1).max(80), enabled: z.boolean().default(true), config: emailConfigSchema }),
]);

export const channelTestSchema = z.object({
  /** When provided, test this saved channel; otherwise requires an inline `type`. */
  channelId: z.string().uuid().optional(),
  type: z.enum(["email", "discord", "slack"]).optional(),
  config: z.union([webhookSchema, emailConfigSchema]).optional(),
});

export const maintenanceSchema = z
  .object({
    monitorId: z.string().uuid(),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    description: z.string().trim().max(200).optional(),
  })
  .refine((v) => new Date(v.endTime) > new Date(v.startTime), {
    message: "endTime must be after startTime",
    path: ["endTime"],
  });

export type MonitorCreateInput = z.infer<typeof monitorCreateSchema>;
export type ChannelCreateInput = z.infer<typeof channelCreateSchema>;
