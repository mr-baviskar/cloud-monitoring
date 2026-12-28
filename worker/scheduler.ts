import { eq, isNull, sql } from "drizzle-orm";
import http from "node:http";

import type { Db } from "@/server/db/client";
import { incidents, monitoringChecks, monitors, type Monitor } from "@/server/db/schema";
import { env } from "@/server/env";
import { activeIncidents, monitorsTotal, registry, workerErrorsTotal } from "@/server/metrics";
import { runMonitorCheck } from "@/server/monitor-engine";

/** A minimal counting semaphore to bound outbound check concurrency. */
class Semaphore {
  private active = 0;
  private queue: (() => void)[] = [];

  constructor(private readonly size: number) {}

  async acquire(): Promise<() => void> {
    if (this.active >= this.size) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    return () => {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    };
  }
}

interface DueMonitor {
  monitor: Monitor;
  lastCheckedAt: Date | null;
}

/** Select enabled monitors together with their most recent check time. */
async function loadEnabledMonitors(db: Db): Promise<DueMonitor[]> {
  const rows = await db
    .select({
      monitor: monitors,
      lastCheckedAt: sql<Date | string | null>`(
        select max(${monitoringChecks.checkedAt})
        from ${monitoringChecks}
        where ${monitoringChecks.monitorId} = ${monitors.id}
      )`.as("last_checked_at"),
    })
    .from(monitors)
    .where(eq(monitors.enabled, true));

  return rows.map((row) => ({
    monitor: row.monitor,
    lastCheckedAt: row.lastCheckedAt ? new Date(row.lastCheckedAt) : null,
  }));
}

async function refreshGauges(db: Db): Promise<void> {
  const [enabled] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(monitors)
    .where(eq(monitors.enabled, true));
  const [disabled] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(monitors)
    .where(eq(monitors.enabled, false));
  const [active] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(incidents)
    .where(isNull(incidents.resolvedAt));

  monitorsTotal.set({ state: "enabled" }, enabled?.count ?? 0);
  monitorsTotal.set({ state: "disabled" }, disabled?.count ?? 0);
  activeIncidents.set(active?.count ?? 0);
}

/**
 * The monitoring worker: an independent, long-running process that performs
 * real HTTP checks on a schedule. It keeps running when no browser is open and
 * survives restarts by deriving "due" work from the database on every tick.
 */
export class MonitorWorker {
  private readonly semaphore: Semaphore;
  private readonly inFlight = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopping = false;
  private metricsServer: http.Server | null = null;

  constructor(
    private readonly db: Db,
    private readonly options = {
      concurrency: env.workerConcurrency,
      pollIntervalMs: env.workerPollIntervalMs,
      metricsPort: Number.parseInt(process.env.WORKER_METRICS_PORT ?? "9464", 10),
    },
  ) {
    this.semaphore = new Semaphore(options.concurrency);
  }

  async start(): Promise<void> {
    this.running = true;
    this.startMetricsServer();
     
    console.log(
      `[worker] started (concurrency=${this.options.concurrency}, poll=${this.options.pollIntervalMs}ms, region=${env.workerRegion})`,
    );
    await this.tick();
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      void this.tick().finally(() => this.scheduleNext());
    }, this.options.pollIntervalMs);
    if (typeof this.timer.unref === "function") this.timer.unref();
  }

  /** One scheduling pass: find due monitors and dispatch bounded checks. */
  async tick(): Promise<void> {
    if (this.stopping) return;
    try {
      await refreshGauges(this.db);
      const candidates = await loadEnabledMonitors(this.db);
      const now = Date.now();
      for (const { monitor, lastCheckedAt } of candidates) {
        if (this.stopping) break;
        if (this.inFlight.has(monitor.id)) continue; // never overlap a monitor's own checks
        const dueAt = lastCheckedAt ? lastCheckedAt.getTime() + monitor.intervalSeconds * 1000 : 0;
        if (now < dueAt) continue;
        void this.runCheck(monitor);
      }
    } catch (error) {
      workerErrorsTotal.inc({ kind: "scheduler" });
       
      console.error(`[worker] scheduling error: ${(error as Error).message}`);
    }
  }

  /**
   * Run a single scheduling pass to completion: dispatch every due check and
   * wait for all of them to finish, then return how many were dispatched.
   *
   * This is the one-shot mode used by hosts without a long-running process
   * (e.g. a cron-driven `worker:tick`). Because "due" work is derived from the
   * database on every pass, running this repeatedly is equivalent to the
   * continuous loop — each pass only checks what is actually due.
   */
  async runOnce(): Promise<number> {
    await refreshGauges(this.db);
    const candidates = await loadEnabledMonitors(this.db);
    const now = Date.now();
    const dispatched: Promise<void>[] = [];
    for (const { monitor, lastCheckedAt } of candidates) {
      const dueAt = lastCheckedAt ? lastCheckedAt.getTime() + monitor.intervalSeconds * 1000 : 0;
      if (now < dueAt) continue;
      dispatched.push(this.runCheck(monitor));
    }
    await Promise.all(dispatched);
    return dispatched.length;
  }

  private async runCheck(monitor: Monitor): Promise<void> {
    this.inFlight.add(monitor.id);
    const release = await this.semaphore.acquire();
    try {
      const result = await runMonitorCheck(this.db, monitor);
       
      console.log(
        `[worker] ${monitor.name} → ${result.status} (${result.check.statusCode ?? "-"}, ${
          result.check.latencyMs ?? "-"
        }ms)`,
      );
    } catch (error) {
      workerErrorsTotal.inc({ kind: "check" });
       
      console.error(`[worker] check failed for ${monitor.name}: ${(error as Error).message}`);
    } finally {
      release();
      this.inFlight.delete(monitor.id);
    }
  }

  /** Run a single monitor's check immediately (used by the manual-check API). */
  async checkNow(monitor: Monitor) {
    return runMonitorCheck(this.db, monitor);
  }

  private startMetricsServer(): void {
    const port = this.options.metricsPort;
    if (!Number.isFinite(port) || port <= 0) return;
    this.metricsServer = http.createServer(async (req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", metrics: "available" }));
        return;
      }
      if (req.url === "/metrics") {
        try {
          await refreshGauges(this.db);
          const body = await registry.metrics();
          res.writeHead(200, { "Content-Type": registry.contentType });
          res.end(body);
        } catch (error) {
          res.writeHead(500);
          res.end(`# metrics error: ${(error as Error).message}`);
        }
        return;
      }
      res.writeHead(404);
      res.end();
    });
    this.metricsServer.listen(port, () => {
       
      console.log(`[worker] metrics exposed on :${port}/metrics`);
    });
    this.metricsServer.on("error", (error) => {
       
      console.error(`[worker] metrics server error: ${error.message}`);
    });
  }

  /** Graceful shutdown: stop scheduling, drain in-flight checks, close servers. */
  async stop(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    const deadline = Date.now() + 15_000;
    while (this.inFlight.size > 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
    }
    await new Promise<void>((resolve) => {
      if (!this.metricsServer) return resolve();
      this.metricsServer.close(() => resolve());
    });
    this.running = false;
  }

  get isRunning(): boolean {
    return this.running;
  }
}

export { loadEnabledMonitors, refreshGauges };
