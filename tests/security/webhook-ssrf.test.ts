import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FormattedNotification } from "../../src/server/notifications/format";
import { deliver } from "../../src/server/notifications/providers";

/**
 * The outbound-webhook guard must, by default, refuse to deliver to private,
 * loopback, cloud-metadata or non-https destinations. `tests/setup.ts` enables
 * the SENTINEL_ALLOW_PRIVATE_WEBHOOKS escape hatch globally, so this suite
 * turns it back off to assert the secure default.
 */

const notification: FormattedNotification = {
  title: "api is DOWN",
  lines: ["URL: https://example.com/"],
  body: "api is DOWN\nURL: https://example.com/",
  emoji: "🔴",
  severity: "critical",
};

describe("outbound webhook SSRF guard (secure default)", () => {
  beforeEach(() => {
    process.env.SENTINEL_ALLOW_PRIVATE_WEBHOOKS = "false";
  });
  afterEach(() => {
    process.env.SENTINEL_ALLOW_PRIVATE_WEBHOOKS = "true";
  });

  it("refuses a loopback webhook", async () => {
    const result = await deliver("discord", { webhookUrl: "http://127.0.0.1:9/hook" }, notification);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/private or reserved/i);
  });

  it("refuses a plaintext (non-https) webhook", async () => {
    const result = await deliver("slack", { webhookUrl: "http://example.com/hook" }, notification);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/https/i);
  });

  it("refuses a cloud-metadata address", async () => {
    const result = await deliver(
      "discord",
      { webhookUrl: "https://169.254.169.254/latest/meta-data/" },
      notification,
    );
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/private or reserved/i);
  });

  it("refuses a malformed webhook URL", async () => {
    const result = await deliver("slack", { webhookUrl: "not-a-url" }, notification);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/valid URL/i);
  });
});
