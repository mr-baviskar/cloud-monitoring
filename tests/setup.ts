/**
 * Global test setup. Runs before every test file.
 *
 * - Provides deterministic secrets so auth/encryption code paths can run.
 * - Removes DATABASE_URL so no test can ever touch a real PostgreSQL server;
 *   integration tests inject an in-process PGlite database instead.
 */

(process.env as Record<string, string>).NODE_ENV = "test";
process.env.SESSION_SECRET =
  process.env.SESSION_SECRET ?? "test-session-secret-0123456789abcdef0123456789abcdef";
process.env.ENCRYPTION_KEY =
  process.env.ENCRYPTION_KEY ?? "test-encryption-key-0123456789abcdef0123456789abcdef";
process.env.APP_URL = process.env.APP_URL ?? "http://localhost:3000";
delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;
delete process.env.SMTP_HOST;
delete process.env.DISCORD_WEBHOOK_URL;
delete process.env.SLACK_WEBHOOK_URL;
// Integration suites deliver to an in-process loopback webhook, which the
// outbound-webhook SSRF guard blocks unless this escape hatch is enabled.
process.env.SENTINEL_ALLOW_PRIVATE_WEBHOOKS = "true";
