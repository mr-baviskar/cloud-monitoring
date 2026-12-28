import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client";

/**
 * Prometheus metrics registry. Every metric here is incremented by real code
 * paths (the monitoring worker and notification delivery) — never synthesised.
 */
export const registry = new Registry();
registry.setDefaultLabels({ service: "sentinel" });

const globalForMetrics = globalThis as unknown as { __sentinelMetricsInit?: boolean };
if (!globalForMetrics.__sentinelMetricsInit) {
  collectDefaultMetrics({ register: registry, prefix: "sentinel_node_" });
  globalForMetrics.__sentinelMetricsInit = true;
}

export const checksTotal = new Counter({
  name: "sentinel_checks_total",
  help: "Total monitoring checks executed, by resulting status.",
  labelNames: ["status"] as const,
  registers: [registry],
});

export const checkDuration = new Histogram({
  name: "sentinel_check_duration_seconds",
  help: "Duration of monitoring checks in seconds.",
  labelNames: ["status"] as const,
  // 50ms → 30s
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
  registers: [registry],
});

export const monitorsTotal = new Gauge({
  name: "sentinel_monitors_total",
  help: "Number of configured monitors by state.",
  labelNames: ["state"] as const, // enabled | disabled
  registers: [registry],
});

export const activeIncidents = new Gauge({
  name: "sentinel_active_incidents",
  help: "Number of currently unresolved incidents.",
  registers: [registry],
});

export const incidentsTotal = new Counter({
  name: "sentinel_incidents_total",
  help: "Total incidents by lifecycle action.",
  labelNames: ["action"] as const, // opened | resolved
  registers: [registry],
});

export const notificationDeliveryTotal = new Counter({
  name: "sentinel_notification_delivery_total",
  help: "Notification delivery attempts by channel type and outcome.",
  labelNames: ["channel", "status"] as const, // status: delivered | failed | skipped
  registers: [registry],
});

export const workerErrorsTotal = new Counter({
  name: "sentinel_worker_errors_total",
  help: "Worker-level errors by kind.",
  labelNames: ["kind"] as const,
  registers: [registry],
});
