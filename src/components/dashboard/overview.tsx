"use client";

import {
  Activity,
  AlertTriangle,
  Clock,
  ExternalLink,
  Gauge,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { MonitorFormDialog } from "@/components/dashboard/monitor-form-dialog";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { StatusPill } from "@/components/status/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Stat } from "@/components/ui/stat";
import { api, ApiError, type AnalyticsResult, type MonitorView } from "@/lib/api";
import { formatMs, formatPercent, formatRelative, hostOf, pathOf } from "@/lib/utils";
import { useApiData } from "@/hooks/useApiData";

const REFRESH_MS = 15_000;

export function Overview() {
  const monitors = useApiData(() => api.get<{ monitors: MonitorView[] }>("/api/monitors"), []);
  const analytics = useApiData(() => api.get<AnalyticsResult>("/api/analytics?range=24h"), []);
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const reloadAll = useCallback(() => {
    void monitors.reload();
    void analytics.reload();
  }, [monitors, analytics]);

  // Refresh on an interval and whenever the tab regains focus.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      reloadAll();
    }, REFRESH_MS);
    const onFocus = () => reloadAll();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [reloadAll]);

  const monitorList = monitors.data?.monitors ?? [];

  function setBusyFor(id: string, action: string | null) {
    setBusy((prev) => {
      const next = { ...prev };
      if (action) next[id] = action;
      else delete next[id];
      return next;
    });
  }

  async function runAction(id: string, action: string, fn: () => Promise<unknown>) {
    setActionError(null);
    setBusyFor(id, action);
    try {
      await fn();
      await monitors.reload();
      await analytics.reload();
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "Action failed");
    } finally {
      setBusyFor(id, null);
    }
  }

  const overview = analytics.data?.overview;

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Overview</h1>
            <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">
              last 24 hours · refreshed {formatRelative(now, Date.now())}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={reloadAll}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <MonitorFormDialog
              mode="create"
              trigger={
                <Button variant="primary" size="sm" className="gap-1.5">
                  <Plus className="size-3.5" />
                  Add monitor
                </Button>
              }
              onSaved={() => void monitors.reload()}
            />
          </div>
        </div>

        {actionError ? <ErrorState className="mt-4" message={actionError} /> : null}

        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {analytics.loading && !overview ? (
            Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[112px]" />)
          ) : overview ? (
            <>
              <Stat
                label="Monitors"
                value={<AnimatedNumber value={overview.total} format={(n) => String(Math.round(n))} />}
                icon={<Activity className="size-3.5" />}
                hint={`${overview.operational} operational`}
                tone="success"
              />
              <Stat
                label="Down"
                value={<AnimatedNumber value={overview.down} format={(n) => String(Math.round(n))} />}
                icon={<AlertTriangle className="size-3.5" />}
                tone={overview.down > 0 ? "danger" : "neutral"}
                hint={overview.down > 0 ? "attention" : "all clear"}
              />
              <Stat
                label="Active incidents"
                value={
                  <AnimatedNumber value={overview.activeIncidents} format={(n) => String(Math.round(n))} />
                }
                icon={<Gauge className="size-3.5" />}
                tone={overview.activeIncidents > 0 ? "danger" : "neutral"}
              />
              <Stat
                label="Avg response"
                value={
                  overview.avgResponseMs === null ? (
                    "—"
                  ) : (
                    <AnimatedNumber value={overview.avgResponseMs} format={(n) => formatMs(n)} />
                  )
                }
                icon={<Clock className="size-3.5" />}
              />
              <Stat
                label="Uptime 24h"
                value={
                  overview.uptimeRatio === null ? (
                    "—"
                  ) : (
                    <AnimatedNumber value={overview.uptimeRatio} format={(n) => formatPercent(n)} />
                  )
                }
                icon={<Activity className="size-3.5" />}
                hint={overview.uptimeRatio === null ? "no data" : undefined}
                tone={
                  overview.uptimeRatio === null
                    ? "neutral"
                    : overview.uptimeRatio >= 0.999
                      ? "success"
                      : overview.uptimeRatio >= 0.99
                        ? "warning"
                        : "danger"
                }
              />
            </>
          ) : null}
        </div>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle>Monitors</CardTitle>
            {monitorList.length > 0 ? (
              <span className="font-mono text-[0.68rem] text-muted-foreground">
                {monitorList.length} total
              </span>
            ) : null}
          </CardHeader>

          <CardBody className="p-0">
            {monitors.error ? (
              <div className="p-4">
                <ErrorState message={monitors.error} onRetry={() => void monitors.reload()} />
              </div>
            ) : monitors.loading && !monitors.data ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : monitorList.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Activity className="size-6" />}
                  title="No monitors yet"
                  description="Add your first URL to start recording real checks. Nothing is shown until a real request is made."
                  action={
                    <MonitorFormDialog
                      mode="create"
                      trigger={
                        <Button variant="primary" size="sm" className="gap-1.5">
                          <Plus className="size-3.5" />
                          Add monitor
                        </Button>
                      }
                      onSaved={() => void monitors.reload()}
                    />
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {monitorList.map((monitor) => (
                  <MonitorRow
                    key={monitor.id}
                    monitor={monitor}
                    now={now}
                    busy={busy[monitor.id] ?? null}
                    onCheck={() =>
                      runAction(monitor.id, "check", () =>
                        api.post(`/api/monitors/${monitor.id}/check`),
                      )
                    }
                    onToggle={() =>
                      runAction(monitor.id, "toggle", () =>
                        api.patch(`/api/monitors/${monitor.id}`, { enabled: !monitor.enabled }),
                      )
                    }
                    onDelete={() =>
                      runAction(monitor.id, "delete", () =>
                        api.del(`/api/monitors/${monitor.id}`),
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

function MonitorRow({
  monitor,
  now,
  busy,
  onCheck,
  onToggle,
  onDelete,
}: {
  monitor: MonitorView;
  now: number;
  busy: string | null;
  onCheck: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const last = monitor.lastCheck;
  const nextCheck = monitor.nextCheckAt ? new Date(monitor.nextCheckAt).getTime() : null;

  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <StatusPill status={monitor.status} compact />
          <Link
            href={`/dashboard/monitors/${monitor.id}`}
            className="truncate text-sm font-medium text-foreground hover:text-primary"
          >
            {monitor.name}
          </Link>
          {monitor.openIncident ? (
            <span className="font-mono text-[0.62rem] uppercase tracking-wider text-danger">
              incident open
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.68rem] text-muted-foreground">
          <a
            href={monitor.targetUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 hover:text-foreground"
          >
            {hostOf(monitor.targetUrl)}
            {pathOf(monitor.targetUrl)}
            <ExternalLink className="size-2.5" />
          </a>
          <span>{monitor.method}</span>
          {last ? (
            <span>
              {last.statusCode ?? "ERR"}
              {last.latencyMs !== null ? ` · ${formatMs(last.latencyMs)}` : ""}
            </span>
          ) : (
            <span>no checks yet</span>
          )}
          {monitor.uptime24h !== null ? (
            <span>{formatPercent(monitor.uptime24h)} 24h</span>
          ) : null}
          <span>
            {monitor.lastCheckedAt ? `checked ${formatRelative(new Date(monitor.lastCheckedAt).getTime(), now)}` : "never checked"}
          </span>
          {monitor.enabled && nextCheck ? (
            <span>
              {nextCheck <= now ? "due now" : `next ${formatRelative(now, nextCheck)}`}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5"
          onClick={onCheck}
          disabled={busy !== null}
        >
          <RefreshCw className={`size-3.5 ${busy === "check" ? "animate-spin" : ""}`} />
          {busy === "check" ? "Checking…" : "Check now"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5"
          onClick={onToggle}
          disabled={busy !== null}
          aria-label={monitor.enabled ? "Pause monitor" : "Resume monitor"}
        >
          {monitor.enabled ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {busy === "toggle" ? "…" : monitor.enabled ? "Pause" : "Resume"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-danger hover:text-danger"
          onClick={onDelete}
          disabled={busy !== null}
          aria-label="Delete monitor"
        >
          <Trash2 className="size-3.5" />
          {busy === "delete" ? "…" : ""}
        </Button>
      </div>
    </li>
  );
}
