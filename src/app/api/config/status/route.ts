import { jsonOk, route } from "@/server/api";
import { isDbConfigured } from "@/server/db/client";
import { env, hasSessionSecret } from "@/server/env";
import { transportStatus } from "@/server/notifications/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Report which optional integrations are configured, so the UI can show honest
 * "Not configured" states with setup requirements. Contains only booleans and
 * non-secret labels — never a key, token or URL.
 */
export const GET = route(async () => {
  const transports = transportStatus();
  return jsonOk({
    database: { configured: isDbConfigured() },
    auth: { configured: hasSessionSecret() },
    encryption: { configured: Boolean(env.encryptionKey || env.sessionSecret) },
    notifications: {
      email: {
        configured: transports.email.configured,
        provider: transports.email.provider,
        requirement: "Set RESEND_API_KEY (+ RESEND_FROM) or SMTP_HOST.",
      },
      discord: {
        configured: transports.discord.configured,
        requirement: "Create a Discord channel webhook and add it under Settings.",
      },
      slack: {
        configured: transports.slack.configured,
        requirement: "Create a Slack incoming webhook and add it under Settings.",
      },
    },
    worker: {
      region: env.workerRegion,
      pollIntervalMs: env.workerPollIntervalMs,
      concurrency: env.workerConcurrency,
    },
    metrics: { protected: Boolean(env.metricsToken) },
  });
});
