"use client";

import { Activity, BarChart3, Clock, Gauge, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { StatusPill } from "@/components/status/status-pill";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { InteractiveChart } from "@/components/ui/chart";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/segmented";
import { Stat } from "@/components/ui/stat";
import { api, type AnalyticsResult } from "@/lib/api";
import { cn, formatDurationMs, formatMs, formatPercent } from "@/lib/utils";
import { useApiData } from "@/hooks/useApiData";

const RANGES = [
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
] as const;

const RANGE_LABEL: Record<string, string> = {
  "1h": "last hour",
  "24h": "last 24 hours",
  "7d": "last 7 days",
  "30d": "last 30 days",
};

export function AnalyticsView() {
  const [range, setRange] = useState<string>("24h");
  const analytics = useApiData(
    () => api.get<AnalyticsResult>(`/api/analytics?range=${range}`),
    [range],
  );
  const [now, setNow] = useState(() => Date.now());

  const reload = useCallback(() => {
    setNow(Date.now());
    void analytics.reload();
  }, [analytics]);

  useEffect(() => {
    const id = setInterval(reload, 30_000);
    return () => clearInterval(id);
  }, [reload]);

  const data = analytics.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
          <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">
            {RANGE_LABEL[range] ?? range} · {data ? `${data.bucketSeconds}s buckets` : "loading"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            aria-label="Time range"
            value={range}
            onChange={setRange}
            options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
          />
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={reload}>
            <RefreshCw className={cn("size-3.5", analytics.loading && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {analytics.error ? (
        <ErrorState message={analytics.error} onRetry={() => void analytics.reload()} />
      ) : analytics.loading && !data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[112px]" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              label="Avg response"
              value={
                data.latency.avg === null ? (
                  "—"
                ) : (
                  <AnimatedNumber value={data.latency.avg} format={(n) => formatMs(n)} />
                )
              }
              icon={<Clock className="size-3.5" />}
              hint={`${data.latency.samples} samples`}
            />
            <Stat
              label="Uptime"
              value={
                data.overview.uptimeRatio === null ? (
                  "—"
                ) : (
                  <AnimatedNumber value={data.overview.uptimeRatio} format={(n) => formatPercent(n)} />
                )
              }
              icon={<Activity className="size-3.5" />}
              tone={
                data.overview.uptimeRatio === null
                  ? "neutral"
                  : data.overview.uptimeRatio >= 0.999
                    ? "success"
                    : data.overview.uptimeRatio >= 0.99
                      ? "warning"
                      : "danger"
              }
            />
            <Stat
              label="Checks"
              value={
                <AnimatedNumber
                  value={data.distribution.up + data.distribution.degraded + data.distribution.down}
                  format={(n) => String(Math.round(n))}
                />
              }
              icon={<Gauge className="size-3.5" />}
              hint={`${data.distribution.down} failed`}
              tone={data.distribution.down > 0 ? "warning" : "neutral"}
            />
            <Stat
              label="Incidents"
              value={
                <AnimatedNumber
                  value={data.overview.activeIncidents + data.overview.resolvedIncidents}
                  format={(n) => String(Math.round(n))}
                />
              }
              icon={<BarChart3 className="size-3.5" />}
              hint={`${data.overview.activeIncidents} active`}
              tone={data.overview.activeIncidents > 0 ? "danger" : "neutral"}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Response time</CardTitle>
              <span className="font-mono text-[0.68rem] text-muted-foreground">
                avg per {data.bucketSeconds}s bucket
              </span>
            </CardHeader>
            <CardBody>
              <BucketChart
                series={data.series.map((p) => ({ t: p.t, v: p.avgLatencyMs }))}
                renderValue={(v) => formatMs(v)}
                emptyLabel="No monitoring data available yet."
                color="var(--accent)"
                label="Average response time over the selected range"
              />
            </CardBody>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Uptime history</CardTitle>
                <span className="font-mono text-[0.68rem] text-muted-foreground">per bucket</span>
              </CardHeader>
              <CardBody>
                <BucketChart
                  series={data.series.map((p) => ({ t: p.t, v: p.checks > 0 ? p.uptimeRatio : null }))}
                  renderValue={(v) => formatPercent(v)}
                  emptyLabel="No monitoring data available yet."
                  color="var(--success)"
                  max={1}
                  label="Uptime ratio per bucket over the selected range"
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Success / failure distribution</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                {data.distribution.up + data.distribution.degraded + data.distribution.down === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No checks recorded in this window.
                  </p>
                ) : (
                  <Distribution distribution={data.distribution} />
                )}
              </CardBody>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Latency percentiles</CardTitle>
              </CardHeader>
              <CardBody className="grid grid-cols-3 gap-3 font-mono text-sm">
                <PercentileTile label="P50" value={data.latency.p50} />
                <PercentileTile label="P95" value={data.latency.p95} />
                <PercentileTile label="P99" value={data.latency.p99} />
                <PercentileTile label="Min" value={data.latency.min} />
                <PercentileTile label="Avg" value={data.latency.avg} />
                <PercentileTile label="Max" value={data.latency.max} />
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Incident timeline</CardTitle>
                <span className="font-mono text-[0.68rem] text-muted-foreground">
                  {data.incidentTimeline.length} in range
                </span>
              </CardHeader>
              <CardBody className="p-0">
                {data.incidentTimeline.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No incidents in this window.
                  </p>
                ) : (
                  <ul className="max-h-72 divide-y divide-border overflow-y-auto">
                    {data.incidentTimeline.map((incident) => (
                      <li key={incident.id} className="px-4 py-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              incident.resolvedAt ? "bg-success" : "bg-danger",
                            )}
                          />
                          <span className="truncate font-medium text-foreground">
                            {incident.monitorName}
                          </span>
                          {incident.durationSeconds !== null ? (
                            <span className="ml-auto shrink-0 font-mono text-[0.62rem] text-muted-foreground">
                              {formatDurationMs(incident.durationSeconds * 1000)}
                            </span>
                          ) : (
                            <span className="ml-auto shrink-0 font-mono text-[0.62rem] text-danger">
                              ongoing
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate pl-3.5 text-muted-foreground">{incident.cause}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Monitors</CardTitle>
              <span className="font-mono text-[0.68rem] text-muted-foreground">
                {data.monitors.length} total
              </span>
            </CardHeader>
            <CardBody className="p-0">
              {data.monitors.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<Activity className="size-6" />}
                    title="No monitors yet"
                    description="Analytics are computed from real checks. Add a monitor to begin collecting data."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {data.monitors.map((monitor) => (
                    <li
                      key={monitor.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <StatusPill status={monitor.status} compact />
                        <span className="truncate text-foreground">{monitor.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 font-mono text-muted-foreground">
                        <span>{monitor.lastCheck?.latencyMs != null ? formatMs(monitor.lastCheck.latencyMs) : "—"}</span>
                        <span>{monitor.uptime24h === null ? "no data" : `${formatPercent(monitor.uptime24h)} 24h`}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      ) : null}

      <p className="text-center font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
        computed from stored checks · refreshed {new Date(now).toLocaleTimeString()}
      </p>
    </div>
  );
}

function BucketChart({
  series,
  renderValue,
  emptyLabel,
  color,
  max,
  label,
}: {
  series: { t: number; v: number | null }[];
  renderValue: (value: number) => string;
  emptyLabel: string;
  color: string;
  max?: number;
  label?: string;
}) {
  const points = series.filter((p) => p.v !== null) as { t: number; v: number }[];
  if (series.length === 0 || points.length === 0) {
    return <p className="py-8 text-center text-xs text-muted-foreground">{emptyLabel}</p>;
  }

  const peak = points.reduce((best, p) => (p.v > best.v ? p : best), points[0]);

  return (
    <div className="space-y-2">
      <InteractiveChart
        series={series}
        renderValue={renderValue}
        color={color}
        max={max}
        min={max === 1 ? 0 : undefined}
        height={128}
        emptyLabel={emptyLabel}
        aria-label={label}
      />
      <div className="flex items-center justify-between font-mono text-[0.62rem] text-muted-foreground">
        <span>{fmtAxis(points[0].t)}</span>
        <span>peak {renderValue(peak.v)}</span>
        <span>{fmtAxis(points[points.length - 1].t)}</span>
      </div>
    </div>
  );
}

function Distribution({ distribution }: { distribution: { up: number; degraded: number; down: number } }) {
  const total = distribution.up + distribution.degraded + distribution.down;
  const rows = [
    { label: "Up", value: distribution.up, color: "bg-success" },
    { label: "Degraded", value: distribution.degraded, color: "bg-warning" },
    { label: "Down", value: distribution.down, color: "bg-danger" },
  ];
  return (
    <div className="space-y-2.5">
      {rows.map((row) => {
        const pct = total > 0 ? row.value / total : 0;
        return (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{row.label}</span>
              <span className="font-mono text-foreground">
                {row.value} · {formatPercent(pct, 1)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className={cn("h-full rounded-full", row.color)} style={{ width: `${pct * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PercentileTile({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2">
      <p className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-foreground tabular-nums">{value === null ? "—" : formatMs(value)}</p>
    </div>
  );
}

function fmtAxis(t: number): string {
  return new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
