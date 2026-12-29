/**
 * Centralised, validated environment configuration.
 *
 * Values are read lazily so that importing a module never throws during
 * `next build` (where secrets are intentionally absent) — only code paths that
 * actually need a value validate it, and the worker calls {@link assertWorkerEnv}
 * at startup to fail fast.
 */

function read(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function readInt(name: string, fallback: number): number {
  const raw = read(name);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function required(name: string): string {
  const value = read(name);
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example for the full list.`,
    );
  }
  return value;
}

export const env = {
  get nodeEnv(): string {
    return read("NODE_ENV") ?? "development";
  },
  get isProduction(): boolean {
    return this.nodeEnv === "production";
  },
  /** Public base URL used to build links in notifications. */
  get appUrl(): string {
    return read("APP_URL") ?? read("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000";
  },

  // ---- Persistence -------------------------------------------------------
  get databaseUrl(): string | undefined {
    return read("DATABASE_URL");
  },

  // ---- Auth / crypto -----------------------------------------------------
  get sessionSecret(): string | undefined {
    return read("SESSION_SECRET");
  },
  /** Optional dedicated key (base64/hex, 32 bytes) used for config encryption. */
  get encryptionKey(): string | undefined {
    return read("ENCRYPTION_KEY");
  },

  // ---- Notifications (all optional) -------------------------------------
  get resendApiKey(): string | undefined {
    return read("RESEND_API_KEY");
  },
  get resendFrom(): string | undefined {
    return read("RESEND_FROM");
  },
  get smtpHost(): string | undefined {
    return read("SMTP_HOST");
  },
  get smtpPort(): number {
    return readInt("SMTP_PORT", 587);
  },
  get smtpUsername(): string | undefined {
    return read("SMTP_USER");
  },
  get smtpPassword(): string | undefined {
    return read("SMTP_PASSWORD");
  },
  get smtpSecure(): boolean {
    const raw = read("SMTP_SECURE");
    if (raw !== undefined) return raw === "true" || raw === "1";
    return this.smtpPort === 465;
  },
  get discordWebhookUrl(): string | undefined {
    return read("DISCORD_WEBHOOK_URL");
  },
  get slackWebhookUrl(): string | undefined {
    return read("SLACK_WEBHOOK_URL");
  },
  /**
   * Self-hosted escape hatch: when "true", notification webhooks may target
   * private/loopback hosts (e.g. an internal alerting relay on a private
   * network). Off by default — never enable this on a public multi-tenant
   * deployment, as it re-opens SSRF to internal services.
   */
  get allowPrivateWebhooks(): boolean {
    return read("SENTINEL_ALLOW_PRIVATE_WEBHOOKS") === "true";
  },

  // ---- Worker / engine ---------------------------------------------------
  get workerConcurrency(): number {
    return Math.max(1, readInt("WORKER_CONCURRENCY", 5));
  },
  get workerPollIntervalMs(): number {
    return Math.max(1_000, readInt("WORKER_POLL_INTERVAL_MS", 5_000));
  },
  get defaultTimeoutMs(): number {
    return Math.max(1_000, readInt("MONITOR_DEFAULT_TIMEOUT_MS", 10_000));
  },
  get workerId(): string {
    return read("WORKER_ID") ?? `worker-${process.pid}`;
  },
  /** Region label recorded on every check produced by this worker. */
  get workerRegion(): string {
    return read("WORKER_REGION") ?? read("FLY_REGION") ?? read("AWS_REGION") ?? "local";
  },

  // ---- Observability -----------------------------------------------------
  /** When set, `GET /api/metrics` requires `Authorization: Bearer <token>`. */
  get metricsToken(): string | undefined {
    return read("PROMETHEUS_METRICS_TOKEN");
  },
} as const;

/** Fail-fast validation for the worker process. Returns the resolved config. */
export function assertWorkerEnv(): { databaseUrl: string } {
  const errors: string[] = [];
  const databaseUrl = env.databaseUrl;
  if (!databaseUrl) errors.push("DATABASE_URL");
  if (!env.sessionSecret && !env.encryptionKey) {
    // Not fatal for the worker, but channel secrets can't be decrypted without it.
    errors.push("SESSION_SECRET or ENCRYPTION_KEY (needed to decrypt notification channel configs)");
  }
  if (errors.length > 0) {
    throw new Error(
      `Worker cannot start — missing required configuration:\n  - ${errors.join(
        "\n  - ",
      )}\nPopulate these in your environment (see .env.example).`,
    );
  }
  return { databaseUrl: databaseUrl as string };
}

/** True when a reservation-grade secret exists for signing sessions. */
export function hasSessionSecret(): boolean {
  return Boolean(env.sessionSecret && env.sessionSecret.length >= 16);
}

export { required as requireEnv };
