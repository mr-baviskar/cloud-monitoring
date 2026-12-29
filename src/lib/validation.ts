/**
 * Client-side form validation.
 *
 * Pure and dependency-free so it can run in the browser (the server re-validates
 * every request authoritatively in `@/server/validation`). The rules here mirror
 * the server's Zod constraints and the SSRF guard's static checks so users get
 * instant, per-field feedback without a round-trip.
 */

/** Check intervals supported by the scheduler (seconds). */
export const INTERVAL_VALUES = [30, 60, 300, 600, 1800, 3600] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "metadata.aws.internal",
]);
const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

/** True for a syntactically valid email address. */
export function isEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p) || Number(p) > 255)) return false;
  const [a, b] = parts.map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isPrivateIpv6(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "::1" ||
    h === "::" ||
    h.startsWith("fc") ||
    h.startsWith("fd") ||
    h.startsWith("fe80") ||
    h.startsWith("::ffff:127.") ||
    h.startsWith("::ffff:10.") ||
    h.startsWith("::ffff:192.168.")
  );
}

/**
 * Validate a monitor target URL against the same static rules as the server's
 * SSRF guard (scheme, blocked hostnames, literal private addresses). DNS is
 * never resolved here — that is enforced at probe time.
 */
export function validateUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "A target URL is required";
  if (trimmed.length > 2048) return "URL must be 2048 characters or fewer";

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return "Enter a valid absolute URL (https://…)";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only http(s) URLs can be monitored";
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return "Target URL has no host";
  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return "Target host is not allowed";
  }
  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return "Target resolves to a private or reserved address";
  }
  return null;
}

/** Validate an https-only webhook URL (Discord/Slack). */
export function validateWebhookUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "A webhook URL is required";
  if (trimmed.length > 2048) return "URL must be 2048 characters or fewer";
  if (!/^https:\/\//i.test(trimmed)) return "Webhook URL must use https";
  try {
    new URL(trimmed);
  } catch {
    return "Enter a valid URL";
  }
  return null;
}

function intInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

export interface MonitorFormInput {
  name: string;
  targetUrl: string;
  expectedStatusCode: number;
  intervalSeconds: number;
  timeoutMs: number;
  /** Raw text from the optional latency-threshold field ("" when empty). */
  latencyThresholdMs: string;
  failureThreshold: number;
  recoveryThreshold: number;
  sslMonitoringEnabled: boolean;
  sslExpiryThresholdDays: number;
}

/** Per-field errors for the monitor create/edit form. Empty when valid. */
export function validateMonitorForm(input: MonitorFormInput): Partial<Record<keyof MonitorFormInput, string>> {
  const errors: Partial<Record<keyof MonitorFormInput, string>> = {};

  if (!input.name.trim()) errors.name = "Name is required";
  else if (input.name.trim().length > 120) errors.name = "Name must be 120 characters or fewer";

  const urlError = validateUrl(input.targetUrl);
  if (urlError) errors.targetUrl = urlError;

  if (!intInRange(input.expectedStatusCode, 100, 599)) {
    errors.expectedStatusCode = "Status must be between 100 and 599";
  }
  if (!(INTERVAL_VALUES as readonly number[]).includes(input.intervalSeconds)) {
    errors.intervalSeconds = "Choose a supported interval";
  }
  if (!intInRange(input.timeoutMs, 1000, 60_000)) {
    errors.timeoutMs = "Timeout must be between 1000 and 60000 ms";
  }
  if (input.latencyThresholdMs.trim() !== "") {
    const parsed = Number(input.latencyThresholdMs);
    if (!intInRange(parsed, 1, 120_000)) {
      errors.latencyThresholdMs = "Must be between 1 and 120000 ms";
    }
  }
  if (!intInRange(input.failureThreshold, 1, 10)) {
    errors.failureThreshold = "Must be between 1 and 10";
  }
  if (!intInRange(input.recoveryThreshold, 1, 10)) {
    errors.recoveryThreshold = "Must be between 1 and 10";
  }
  if (input.sslMonitoringEnabled && !intInRange(input.sslExpiryThresholdDays, 1, 365)) {
    errors.sslExpiryThresholdDays = "Must be between 1 and 365 days";
  }
  return errors;
}

export interface AuthFormInput {
  mode: "login" | "register";
  name: string;
  email: string;
  password: string;
}

/** Per-field errors for the login/register form. Empty when valid. */
export function validateAuthForm(input: AuthFormInput): { name?: string; email?: string; password?: string } {
  const errors: { name?: string; email?: string; password?: string } = {};

  if (input.mode === "register") {
    if (!input.name.trim()) errors.name = "Name is required";
    else if (input.name.trim().length > 120) errors.name = "Name must be 120 characters or fewer";
  }

  if (!input.email.trim()) errors.email = "Email is required";
  else if (!isEmail(input.email)) errors.email = "Enter a valid email address";

  if (!input.password) errors.password = "Password is required";
  else if (input.mode === "register" && input.password.length < 8) {
    errors.password = "Password must be at least 8 characters";
  } else if (input.password.length > 200) {
    errors.password = "Password must be 200 characters or fewer";
  }

  return errors;
}

export interface ChannelFormInput {
  type: "email" | "discord" | "slack";
  label: string;
  /** Recipient email (email channels). */
  to: string;
  /** Webhook URL (discord/slack channels). */
  webhookUrl: string;
}

/** Per-field errors for the notification-channel form. Empty when valid. */
export function validateChannelForm(
  input: ChannelFormInput,
): { label?: string; to?: string; webhookUrl?: string } {
  const errors: { label?: string; to?: string; webhookUrl?: string } = {};

  if (!input.label.trim()) errors.label = "Label is required";
  else if (input.label.trim().length > 80) errors.label = "Label must be 80 characters or fewer";

  if (input.type === "email") {
    if (!input.to.trim()) errors.to = "Recipient is required";
    else if (!isEmail(input.to)) errors.to = "Enter a valid recipient email";
  } else {
    const webhookError = validateWebhookUrl(input.webhookUrl);
    if (webhookError) errors.webhookUrl = webhookError;
  }

  return errors;
}

export interface MaintenanceFormInput {
  /** Raw `datetime-local` value, e.g. "2026-12-29T14:00". */
  start: string;
  end: string;
  description: string;
}

/** Per-field errors for the maintenance-window form. Empty when valid. */
export function validateMaintenanceForm(
  input: MaintenanceFormInput,
): { start?: string; end?: string; description?: string } {
  const errors: { start?: string; end?: string; description?: string } = {};

  if (!input.start) errors.start = "A start time is required";
  if (!input.end) errors.end = "An end time is required";

  if (input.start && input.end) {
    const start = new Date(input.start);
    const end = new Date(input.end);
    if (Number.isNaN(start.getTime())) errors.start = "Enter a valid date and time";
    else if (Number.isNaN(end.getTime())) errors.end = "Enter a valid date and time";
    else if (end <= start) errors.end = "End time must be after the start time";
  }

  if (input.description.trim().length > 200) {
    errors.description = "Description must be 200 characters or fewer";
  }

  return errors;
}
