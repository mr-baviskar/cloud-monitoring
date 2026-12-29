"use client";

import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";

import { MonitorFormDialog } from "@/components/dashboard/monitor-form-dialog";
import { StatusPill } from "@/components/status/status-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, FormMessage, Input, Textarea } from "@/components/ui/field";
import { InteractiveChart } from "@/components/ui/chart";
import {
  api,
  ApiError,
  type CertificateInfo,
  type CheckRow,
  type DnsInfo,
  type IncidentRow,
  type MonitorSummary,
  type MonitorView,
} from "@/lib/api";
import {
  cn,
  formatBytes,
  formatDateTime,
  formatDurationMs,
  formatMs,
  formatPercent,
  formatRelative,
} from "@/lib/utils";
import { validateMaintenanceForm } from "@/lib/validation";
import { useApiData } from "@/hooks/useApiData";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const REFRESH_MS = 15_000;

interface MaintenanceWindow {
  id: string;
  startTime: string;
  endTime: string;
  description: string | null;
}

function num(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return formatMs(value);
}

export function MonitorDetail({ monitorId }: { monitorId: string }) {
  const router = useRouter();
  const detail = useApiData(
    () =>
      api.get<{ monitor: MonitorView | null; summary: MonitorSummary; incidents: IncidentRow[] }>(
        `/api/monitors/${monitorId}`,
      ),
    [monitorId],
  );
  const checks = useApiData(
    () =>
      api.get<{ checks: CheckRow[] }>(`/api/monitors/${monitorId}/checks?limit=100`),
    [monitorId],
  );
  const maintenance = useApiData(
    () => api.get<{ windows: MaintenanceWindow[] }>(`/api/monitors/${monitorId}/maintenance`),
    [monitorId],
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const reloadAll = useCallback(() => {
    void detail.reload();
    void checks.reload();
    void maintenance.reload();
  }, [detail, checks, maintenance]);

  /** Refresh data and the relative-time clock together. */
  const refresh = useCallback(() => {
    setNow(Date.now());
    reloadAll();
  }, [reloadAll]);

  // Keep the live monitor view current without a page reload.
  useAutoRefresh(refresh, REFRESH_MS);

  async function action(key: string, fn: () => Promise<unknown>, after?: () => void) {
    setActionError(null);
    setBusy(key);
    try {
      await fn();
      after?.();
      refresh();
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  if (detail.loading && !detail.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (detail.error) {
    return (
      <div className="space-y-4">
        <Link href="/dashboard" className="link inline-flex items-center gap-1 text-xs">
          <ArrowLeft className="size-3.5" /> Back to overview
        </Link>
        <ErrorState message={detail.error} onRetry={() => void detail.reload()} />
      </div>
    );
  }

  const monitor = detail.data?.monitor ?? null;
  const summary = detail.data?.summary ?? null;
  const incidents = detail.data?.incidents ?? [];

  if (!monitor) {
    return (
      <div className="space-y-4">
        <Link href="/dashboard" className="link inline-flex items-center gap-1 text-xs">
          <ArrowLeft className="size-3.5" /> Back to overview
        </Link>
        <EmptyState title="Monitor not found" description="It may have been deleted." />
      </div>
    );
  }

  const checkList = checks.data?.checks ?? [];
  const series = [...checkList]
    .reverse()
    .filter((c) => c.latencyMs !== null)
    .map((c) => ({ t: new Date(c.checkedAt).getTime(), v: c.latencyMs as number }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/dashboard" className="link inline-flex items-center gap-1 text-xs">
          <ArrowLeft className="size-3.5" /> Back to overview
        </Link>
        <span className="inline-flex items-center gap-1.5 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted-foreground">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex size-full rounded-full bg-success/70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-1.5 rounded-full bg-success" />
          </span>
          live · updated {formatRelative(now, Date.now())}
        </span>
      </div>

      {actionError ? <ErrorState message={actionError} /> : null}

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <StatusPill status={monitor.status} />
                <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                  {monitor.name}
                </h1>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <Globe className="size-3.5" />
                <a href={monitor.targetUrl} target="_blank" rel="noreferrer" className="hover:text-foreground">
                  {monitor.targetUrl}
                </a>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5"
                disabled={busy !== null}
                onClick={refresh}
              >
                <RefreshCw className={cn("size-3.5", detail.loading && "animate-spin")} />
                Refresh
              </Button>
              <Button
                variant="subtle"
                size="sm"
                className="gap-1.5"
                disabled={busy !== null}
                onClick={() =>
                  action("check", () => api.post(`/api/monitors/${monitor.id}/check`))
                }
              >
                <RefreshCw className={`size-3.5 ${busy === "check" ? "animate-spin" : ""}`} />
                {busy === "check" ? "Checking…" : "Check now"}
              </Button>
              <MonitorFormDialog
                mode="edit"
                monitor={monitor}
                trigger={
                  <Button variant="subtle" size="sm">
                    Edit
                  </Button>
                }
                onSaved={() => void detail.reload()}
              />
              <Button
                variant="subtle"
                size="sm"
                className="gap-1.5"
                disabled={busy !== null}
                onClick={() =>
                  action("toggle", () =>
                    api.patch(`/api/monitors/${monitor.id}`, { enabled: !monitor.enabled }),
                  )
                }
              >
                {monitor.enabled ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                {monitor.enabled ? "Pause" : "Resume"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-danger hover:text-danger"
                disabled={busy !== null}
                onClick={() =>
                  action(
                    "delete",
                    () => api.del(`/api/monitors/${monitor.id}`),
                    () => router.push("/dashboard"),
                  )
                }
              >
                <Trash2 className="size-3.5" />
                Delete
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 font-mono text-[0.7rem] sm:grid-cols-3 lg:grid-cols-6">
            <ConfigItem label="Method" value={monitor.method} />
            <ConfigItem label="Expected" value={`HTTP ${monitor.expectedStatusCode}`} />
            <ConfigItem label="Interval" value={intervalLabel(monitor.intervalSeconds)} />
            <ConfigItem label="Timeout" value={`${monitor.timeoutMs} ms`} />
            <ConfigItem label="Fail → open" value={String(monitor.failureThreshold)} />
            <ConfigItem label="Recover" value={String(monitor.recoveryThreshold)} />
            <ConfigItem
              label="Last check"
              value={monitor.lastCheckedAt ? formatRelative(new Date(monitor.lastCheckedAt).getTime(), now) : "never"}
            />
            <ConfigItem
              label="Next check"
              value={
                monitor.nextCheckAt
                  ? new Date(monitor.nextCheckAt).getTime() <= now
                    ? "due now"
                    : formatRelative(now, new Date(monitor.nextCheckAt).getTime())
                  : "paused"
              }
            />
            <ConfigItem
              label="Latency threshold"
              value={monitor.latencyThresholdMs === null ? "—" : `${monitor.latencyThresholdMs} ms`}
            />
            <ConfigItem label="Region" value={monitor.lastCheck?.region ?? "—"} />
            <ConfigItem
              label="SSL monitoring"
              value={monitor.sslMonitoringEnabled ? `on · ${monitor.sslExpiryThresholdDays}d` : "off"}
            />
            <ConfigItem
              label="Uptime 24h"
              value={monitor.uptime24h === null ? "no data" : formatPercent(monitor.uptime24h)}
            />
          </div>
        </CardBody>
      </Card>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Response time</CardTitle>
            <span className="font-mono text-[0.68rem] text-muted-foreground">
              last {series.length} checks
            </span>
          </CardHeader>
          <CardBody>
            {series.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No monitoring data available yet.
              </p>
            ) : (
              <InteractiveChart
                series={series}
                renderValue={(v) => formatMs(v)}
                color="var(--accent)"
                height={140}
                aria-label="Response time trend"
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Latency percentiles</CardTitle>
          </CardHeader>
          <CardBody className="grid grid-cols-2 gap-3 font-mono text-sm">
            <Metric label="Avg" value={num(summary?.avgLatency)} />
            <Metric label="P50" value={num(summary?.p50)} />
            <Metric label="P95" value={num(summary?.p95)} />
            <Metric label="P99" value={num(summary?.p99)} />
            <Metric label="Min" value={num(summary?.minLatency)} />
            <Metric label="Max" value={num(summary?.maxLatency)} />
            <Metric
              label="Samples"
              value={summary ? String(summary.total) : "0"}
            />
            <Metric
              label="Uptime"
              value={summary && summary.uptimeRatio !== null ? formatPercent(summary.uptimeRatio) : "—"}
            />
          </CardBody>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SslPanel monitorId={monitor.id} />
        <DnsPanel monitorId={monitor.id} />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Check history</CardTitle>
          <span className="font-mono text-[0.68rem] text-muted-foreground">
            {checkList.length} recent
          </span>
        </CardHeader>
        <CardBody className="p-0">
          {checks.loading && !checks.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : checkList.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              No checks recorded yet. The worker will record the first real result on its next cycle,
              or press “Check now”.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border sm:hidden">
                {checkList.map((check) => (
                  <li key={check.id} className="space-y-1.5 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <StatusPill status={check.status} compact />
                      <span className="font-mono text-[0.68rem] text-muted-foreground">
                        {formatDateTime(new Date(check.checkedAt).getTime())}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[0.68rem] text-muted-foreground">
                      <span>code {check.statusCode ?? "—"}</span>
                      <span>{check.latencyMs === null ? "—" : formatMs(check.latencyMs)}</span>
                      <span>{formatBytes(check.responseSize)}</span>
                    </div>
                    <p className="truncate text-[0.68rem] text-muted-foreground">
                      {check.errorMessage ??
                        (check.finalUrl && check.finalUrl !== monitor.targetUrl
                          ? `→ ${check.finalUrl}`
                          : "OK")}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Time</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Code</th>
                      <th className="px-4 py-2 font-medium">Latency</th>
                      <th className="px-4 py-2 font-medium">Size</th>
                      <th className="px-4 py-2 font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {checkList.map((check) => (
                      <tr key={check.id}>
                        <td className="whitespace-nowrap px-4 py-2 font-mono text-muted-foreground">
                          {formatDateTime(new Date(check.checkedAt).getTime())}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill status={check.status} compact />
                        </td>
                        <td className="px-4 py-2 font-mono">{check.statusCode ?? "—"}</td>
                        <td className="px-4 py-2 font-mono">
                          {check.latencyMs === null ? "—" : formatMs(check.latencyMs)}
                        </td>
                        <td className="px-4 py-2 font-mono">{formatBytes(check.responseSize)}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {check.errorMessage ?? (check.finalUrl && check.finalUrl !== monitor.targetUrl
                            ? `→ ${check.finalUrl}`
                            : "OK")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Incidents</CardTitle>
          <span className="font-mono text-[0.68rem] text-muted-foreground">
            {incidents.length} total
          </span>
        </CardHeader>
        <CardBody className="p-0">
          {incidents.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              No incidents recorded for this monitor.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {incidents.map((incident) => (
                <IncidentRowItem
                  key={incident.id}
                  incident={incident}
                  busy={busy}
                  onAction={(key, fn) => action(key, fn)}
                />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <MaintenanceSection
        monitorId={monitor.id}
        windows={maintenance.data?.windows ?? []}
        loading={maintenance.loading}
        onChanged={() => void maintenance.reload()}
      />
    </div>
  );
}

function ConfigItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-foreground">{value}</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2">
      <p className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-foreground tabular-nums">{value}</p>
    </div>
  );
}

function intervalLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = seconds / 60;
  return `${minutes}m`;
}

function SslPanel({ monitorId }: { monitorId: string }) {
  const [state, setState] = useState<{ loading: boolean; data: CertificateInfo | null; error: string | null }>({
    loading: false,
    data: null,
    error: null,
  });

  async function load() {
    setState({ loading: true, data: null, error: null });
    try {
      const result = await api.get<{ certificate: CertificateInfo }>(`/api/monitors/${monitorId}/ssl`);
      setState({ loading: false, data: result.certificate, error: null });
    } catch (cause) {
      setState({ loading: false, data: null, error: cause instanceof ApiError ? cause.message : "Failed" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Lock className="size-3.5" /> TLS certificate
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={load} disabled={state.loading}>
          {state.loading ? "Inspecting…" : "Inspect live"}
        </Button>
      </CardHeader>
      <CardBody className="space-y-2 text-xs">
        {state.error ? (
          <p className="text-danger">{state.error}</p>
        ) : state.data ? (
          state.data.ok ? (
            <dl className="space-y-1.5 font-mono">
              <Row label="Issuer" value={state.data.issuer ?? "—"} />
              <Row label="Subject" value={state.data.subject ?? "—"} />
              <Row label="Valid from" value={fmtDate(state.data.validFrom)} />
              <Row label="Expires" value={fmtDate(state.data.validTo)} />
              <Row
                label="Days remaining"
                value={state.data.daysRemaining === null ? "—" : String(state.data.daysRemaining)}
                danger={state.data.daysRemaining !== null && state.data.daysRemaining < 14}
              />
            </dl>
          ) : (
            <p className="text-muted-foreground">{state.data.error ?? "No certificate available."}</p>
          )
        ) : (
          <p className="text-muted-foreground">
            Run a live TLS handshake to read the certificate. Nothing is fetched until you ask.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function DnsPanel({ monitorId }: { monitorId: string }) {
  const [state, setState] = useState<{
    loading: boolean;
    hostname: string | null;
    data: DnsInfo | null;
    error: string | null;
  }>({ loading: false, hostname: null, data: null, error: null });

  async function load() {
    setState({ loading: true, hostname: null, data: null, error: null });
    try {
      const result = await api.get<{ hostname: string; dns: DnsInfo }>(`/api/monitors/${monitorId}/dns`);
      setState({ loading: false, hostname: result.hostname, data: result.dns, error: null });
    } catch (cause) {
      setState({ loading: false, hostname: null, data: null, error: cause instanceof ApiError ? cause.message : "Failed" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Globe className="size-3.5" /> DNS resolution
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={load} disabled={state.loading}>
          {state.loading ? "Resolving…" : "Resolve live"}
        </Button>
      </CardHeader>
      <CardBody className="space-y-2 text-xs">
        {state.error ? (
          <p className="text-danger">{state.error}</p>
        ) : state.data ? (
          <div className="space-y-1.5 font-mono">
            <Row label="Hostname" value={state.hostname ?? "—"} />
            <Row label="Lookup" value={state.data.lookupMs === null ? "—" : `${state.data.lookupMs} ms`} />
            {state.data.ok ? (
              <div>
                <p className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">
                  Public addresses
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {state.data.addresses.map((addr) => (
                    <Badge key={addr} tone="info">
                      {addr}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">{state.data.error ?? "No public DNS records found."}</p>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">
            Resolve the hostname to its public A/AAAA records. Private and internal addresses are never
            shown.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function Row({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className={`truncate text-right ${danger ? "text-danger" : "text-foreground"}`}>{value}</dd>
    </div>
  );
}

function fmtDate(value: string | null): string {
  if (!value) return "—";
  return formatDateTime(new Date(value).getTime());
}

function IncidentRowItem({
  incident,
  busy,
  onAction,
}: {
  incident: IncidentRow;
  busy: string | null;
  onAction: (key: string, fn: () => Promise<unknown>) => void;
}) {
  const open = incident.resolvedAt === null;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Badge tone={open ? "danger" : "success"}>
            {incident.status}
          </Badge>
          <span className="truncate text-sm text-foreground">{incident.cause}</span>
          {incident.duringMaintenance ? (
            <Badge tone="warning" className="gap-1">
              <Wrench className="size-2.5" /> maintenance
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 font-mono text-[0.68rem] text-muted-foreground">
          started {formatDateTime(new Date(incident.startedAt).getTime())}
          {incident.resolvedAt
            ? ` · resolved ${formatDateTime(new Date(incident.resolvedAt).getTime())}`
            : ""}
          {incident.durationSeconds !== null ? ` · ${formatDurationMs(incident.durationSeconds * 1000)}` : ""}
        </p>
      </div>
      {open ? (
        <div className="flex shrink-0 items-center gap-2">
          {!incident.acknowledgedAt ? (
            <Button
              variant="subtle"
              size="sm"
              className="gap-1.5"
              disabled={busy !== null}
              onClick={() =>
                onAction("ack", () =>
                  api.patch(`/api/incidents/${incident.id}`, { action: "acknowledge" }),
                )
              }
            >
              <Clock className="size-3.5" /> Acknowledge
            </Button>
          ) : (
            <Badge tone="info">acknowledged</Badge>
          )}
          <Button
            variant="subtle"
            size="sm"
            className="gap-1.5"
            disabled={busy !== null}
            onClick={() =>
              onAction("resolve", () => api.patch(`/api/incidents/${incident.id}`, { action: "resolve" }))
            }
          >
            <CheckCircle2 className="size-3.5" /> Resolve
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function MaintenanceSection({
  monitorId,
  windows,
  loading,
  onChanged,
}: {
  monitorId: string;
  windows: MaintenanceWindow[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ start?: string; end?: string; description?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const errors = validateMaintenanceForm({ start, end, description });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      await api.post(`/api/monitors/${monitorId}/maintenance`, {
        monitorId,
        startTime: new Date(start).toISOString(),
        endTime: new Date(end).toISOString(),
        description: description.trim() || undefined,
      });
      setStart("");
      setEnd("");
      setDescription("");
      onChanged();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not save the window.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Wrench className="size-3.5" /> Maintenance windows
        </CardTitle>
        <span className="font-mono text-[0.68rem] text-muted-foreground">
          alerts suppressed inside a window
        </span>
      </CardHeader>
      <CardBody className="space-y-4">
        {loading ? (
          <Skeleton className="h-10" />
        ) : windows.length === 0 ? (
          <p className="text-xs text-muted-foreground">No maintenance windows declared.</p>
        ) : (
          <ul className="space-y-2">
            {windows.map((w) => (
              <li
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs"
              >
                <span className="font-mono text-muted-foreground">
                  {formatDateTime(new Date(w.startTime).getTime())} → {formatDateTime(new Date(w.endTime).getTime())}
                </span>
                {w.description ? <span className="text-foreground">{w.description}</span> : null}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={onSubmit} className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Field label="Start" htmlFor="mw-start" error={fieldErrors.start}>
            <Input
              id="mw-start"
              type="datetime-local"
              required
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setFieldErrors((prev) => ({ ...prev, start: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.start) || undefined}
            />
          </Field>
          <Field label="End" htmlFor="mw-end" error={fieldErrors.end}>
            <Input
              id="mw-end"
              type="datetime-local"
              required
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setFieldErrors((prev) => ({ ...prev, end: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.end) || undefined}
            />
          </Field>
          <Field label="Description" htmlFor="mw-desc" className="sm:col-span-2" error={fieldErrors.description}>
            <Textarea
              id="mw-desc"
              maxLength={200}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setFieldErrors((prev) => ({ ...prev, description: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              placeholder="Planned database migration"
            />
          </Field>
          {error ? (
            <div className="sm:col-span-2">
              <FormMessage tone="error">{error}</FormMessage>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <Button type="submit" variant="subtle" size="sm" disabled={saving} className="gap-1.5">
              <ShieldCheck className="size-3.5" />
              {saving ? "Saving…" : "Declare window"}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
