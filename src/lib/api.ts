/**
 * Typed browser client for the Sentinel API.
 *
 * Every call targets a real route handler; nothing here fabricates data. Errors
 * carry the server's status and message so the UI can render honest failure and
 * "not configured" states.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
    credentials: "same-origin",
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: unknown }).error)
        : `Request failed (${response.status})`;
    const details =
      payload && typeof payload === "object" && "details" in payload
        ? (payload as { details: unknown }).details
        : undefined;
    throw new ApiError(response.status, message, details);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// ---- Response shapes (mirror the server route handlers) --------------------

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export type CheckStatus = "up" | "degraded" | "down";
export type MonitorStatus = CheckStatus | "pending" | "paused";

export interface MonitorLastCheck {
  status: CheckStatus;
  statusCode: number | null;
  latencyMs: number | null;
  responseSize: number | null;
  checkedAt: string;
  errorMessage: string | null;
  region: string | null;
  resolvedIps: string[] | null;
  sslDaysRemaining: number | null;
  sslIssuer: string | null;
  finalUrl: string | null;
}

export interface MonitorView {
  id: string;
  name: string;
  targetUrl: string;
  method: "GET" | "HEAD";
  expectedStatusCode: number;
  intervalSeconds: number;
  timeoutMs: number;
  latencyThresholdMs: number | null;
  failureThreshold: number;
  recoveryThreshold: number;
  sslMonitoringEnabled: boolean;
  sslExpiryThresholdDays: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  status: MonitorStatus;
  lastCheck: MonitorLastCheck | null;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  openIncident: { id: string; startedAt: string; cause: string; status: string } | null;
  uptime24h: number | null;
}

export interface CheckRow {
  id: string;
  monitorId: string;
  status: CheckStatus;
  statusCode: number | null;
  latencyMs: number | null;
  responseSize: number | null;
  checkedAt: string;
  errorMessage: string | null;
  region: string | null;
  resolvedIps: string[] | null;
  dnsLookupMs: number | null;
  sslExpiresAt: string | null;
  sslDaysRemaining: number | null;
  sslIssuer: string | null;
  finalUrl: string | null;
  redirectCount: number | null;
}

export interface IncidentRow {
  id: string;
  monitorId: string;
  monitorName: string;
  monitorUrl?: string;
  startedAt: string;
  resolvedAt: string | null;
  durationSeconds: number | null;
  cause: string;
  status: string;
  acknowledgedAt?: string | null;
  duringMaintenance?: boolean;
}

export interface MonitorSummary {
  total: number;
  up: number;
  degraded: number;
  down: number;
  uptimeRatio: number | null;
  avgLatency: number | null;
  minLatency: number | null;
  maxLatency: number | null;
  p50: number | null;
  p95: number | null;
  p99: number | null;
}

export interface AnalyticsSeriesPoint {
  t: number;
  avgLatencyMs: number | null;
  checks: number;
  uptimeRatio: number;
}

export interface AnalyticsResult {
  range: string;
  rangeSeconds: number;
  bucketSeconds: number;
  from: string;
  overview: {
    total: number;
    operational: number;
    down: number;
    paused: number;
    pending: number;
    activeIncidents: number;
    resolvedIncidents: number;
    avgResponseMs: number | null;
    uptimeRatio: number | null;
  };
  distribution: { up: number; degraded: number; down: number };
  latency: {
    avg: number | null;
    min: number | null;
    max: number | null;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    samples: number;
  };
  series: AnalyticsSeriesPoint[];
  incidentTimeline: {
    id: string;
    monitorId: string;
    monitorName: string;
    startedAt: string;
    resolvedAt: string | null;
    durationSeconds: number | null;
    cause: string;
    status: string;
  }[];
  monitors: MonitorView[];
}

export interface TransportStatus {
  email: { configured: boolean; provider: string | null };
  discord: { configured: boolean };
  slack: { configured: boolean };
}

export interface ChannelView {
  id: string;
  type: "email" | "discord" | "slack";
  label: string;
  enabled: boolean;
  createdAt: string;
  destination: string;
}

export interface DeliveryRow {
  id: string;
  channelId: string;
  monitorId: string | null;
  incidentId: string | null;
  eventType: string;
  deliveryStatus: "pending" | "delivered" | "failed";
  attemptedAt: string;
  errorMessage: string | null;
}

export interface ConfigStatus {
  database: { configured: boolean };
  auth: { configured: boolean };
  encryption: { configured: boolean };
  notifications: {
    email: { configured: boolean; provider: string | null; requirement: string };
    discord: { configured: boolean; requirement: string };
    slack: { configured: boolean; requirement: string };
  };
  worker: { region: string | null; pollIntervalMs: number; concurrency: number };
  metrics: { protected: boolean };
}

export interface CertificateInfo {
  ok: boolean;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  error: string | null;
}

export interface DnsInfo {
  ok: boolean;
  addresses: string[];
  lookupMs: number | null;
  error: string | null;
}
