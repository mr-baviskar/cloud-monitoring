import { describe, expect, it } from "vitest";

import {
  validateAuthForm,
  validateChannelForm,
  validateMaintenanceForm,
  validateMonitorForm,
  validateUrl,
  validateWebhookUrl,
} from "@/lib/validation";

const validMonitor = {
  name: "Production API",
  targetUrl: "https://api.example.com/health",
  expectedStatusCode: 200,
  intervalSeconds: 300,
  timeoutMs: 10_000,
  latencyThresholdMs: "",
  failureThreshold: 3,
  recoveryThreshold: 2,
  sslMonitoringEnabled: true,
  sslExpiryThresholdDays: 14,
};

describe("validateUrl (client SSRF pre-check)", () => {
  it("accepts absolute http(s) URLs", () => {
    expect(validateUrl("https://example.com/health")).toBeNull();
    expect(validateUrl("http://example.com")).toBeNull();
  });

  it("rejects empty, relative and non-http schemes", () => {
    expect(validateUrl("")).toMatch(/required/i);
    expect(validateUrl("not a url")).toMatch(/valid absolute URL/i);
    expect(validateUrl("ftp://example.com")).toMatch(/http\(s\)/i);
  });

  it("blocks loopback, private hosts and cloud metadata", () => {
    expect(validateUrl("http://localhost:3000")).toMatch(/not allowed/i);
    expect(validateUrl("http://127.0.0.1")).toMatch(/private or reserved/i);
    expect(validateUrl("http://10.0.0.5")).toMatch(/private or reserved/i);
    expect(validateUrl("http://192.168.1.1")).toMatch(/private or reserved/i);
    expect(validateUrl("http://172.16.0.1")).toMatch(/private or reserved/i);
    expect(validateUrl("http://169.254.169.254")).toMatch(/private or reserved/i);
    expect(validateUrl("http://metadata.google.internal")).toMatch(/not allowed/i);
  });

  it("enforces the 2048-character cap", () => {
    expect(validateUrl(`https://example.com/${"a".repeat(2100)}`)).toMatch(/2048/);
  });
});

describe("validateWebhookUrl", () => {
  it("requires https", () => {
    expect(validateWebhookUrl("https://discord.com/api/webhooks/123")).toBeNull();
    expect(validateWebhookUrl("http://discord.com/api/webhooks/123")).toMatch(/https/i);
    expect(validateWebhookUrl("")).toMatch(/required/i);
  });
});

describe("validateMonitorForm", () => {
  it("passes a fully-valid form", () => {
    expect(validateMonitorForm(validMonitor)).toEqual({});
  });

  it("flags every out-of-range numeric field", () => {
    const errors = validateMonitorForm({
      ...validMonitor,
      name: "  ",
      targetUrl: "ftp://nope",
      expectedStatusCode: 700,
      intervalSeconds: 42,
      timeoutMs: 500,
      latencyThresholdMs: "0",
      failureThreshold: 0,
      recoveryThreshold: 11,
      sslExpiryThresholdDays: 0,
    });
    expect(Object.keys(errors).sort()).toEqual(
      [
        "expectedStatusCode",
        "failureThreshold",
        "intervalSeconds",
        "latencyThresholdMs",
        "name",
        "recoveryThreshold",
        "sslExpiryThresholdDays",
        "targetUrl",
        "timeoutMs",
      ].sort(),
    );
  });

  it("allows an empty optional latency threshold", () => {
    expect(validateMonitorForm({ ...validMonitor, latencyThresholdMs: "" })).toEqual({});
  });

  it("skips the SSL day check when TLS monitoring is disabled", () => {
    expect(
      validateMonitorForm({ ...validMonitor, sslMonitoringEnabled: false, sslExpiryThresholdDays: 0 }),
    ).toEqual({});
  });
});

describe("validateAuthForm", () => {
  it("requires an email and password on login", () => {
    const errors = validateAuthForm({ mode: "login", name: "", email: "bad", password: "" });
    expect(errors.email).toMatch(/valid email/i);
    expect(errors.password).toMatch(/required/i);
    expect(errors.name).toBeUndefined();
  });

  it("requires a name and an 8+ char password on register", () => {
    const errors = validateAuthForm({ mode: "register", name: "", email: "a@b.co", password: "short" });
    expect(errors.name).toMatch(/required/i);
    expect(errors.password).toMatch(/8 characters/i);
  });

  it("accepts a valid registration", () => {
    expect(
      validateAuthForm({ mode: "register", name: "Ada", email: "ada@example.com", password: "hunter2!" }),
    ).toEqual({});
  });
});

describe("validateChannelForm", () => {
  it("validates email recipients", () => {
    expect(validateChannelForm({ type: "email", label: "On-call", to: "alerts@example.com", webhookUrl: "" })).toEqual({});
    expect(
      validateChannelForm({ type: "email", label: "", to: "nope", webhookUrl: "" }),
    ).toMatchObject({ label: expect.any(String), to: expect.any(String) });
  });

  it("requires an https webhook for discord/slack", () => {
    expect(
      validateChannelForm({ type: "discord", label: "Alerts", to: "", webhookUrl: "http://x.test" }),
    ).toMatchObject({ webhookUrl: expect.stringMatching(/https/i) });
    expect(
      validateChannelForm({ type: "slack", label: "Alerts", to: "", webhookUrl: "https://hooks.slack.com/x" }),
    ).toEqual({});
  });
});

describe("validateMaintenanceForm", () => {
  it("requires end after start", () => {
    const errors = validateMaintenanceForm({ start: "2026-12-29T14:00", end: "2026-12-29T13:00", description: "" });
    expect(errors.end).toMatch(/after the start/i);
  });

  it("rejects missing times and over-long descriptions", () => {
    const errors = validateMaintenanceForm({ start: "", end: "", description: "x".repeat(201) });
    expect(errors.start).toBeDefined();
    expect(errors.end).toBeDefined();
    expect(errors.description).toMatch(/200/);
  });

  it("accepts a valid window", () => {
    expect(
      validateMaintenanceForm({ start: "2026-12-29T14:00", end: "2026-12-29T16:00", description: "Migration" }),
    ).toEqual({});
  });
});
