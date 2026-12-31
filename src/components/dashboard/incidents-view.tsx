"use client";

import { CheckCircle2, Clock, RefreshCw, Siren, Wrench } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/segmented";
import { api, ApiError, type IncidentRow } from "@/lib/api";
import { formatDateTime, formatDurationMs } from "@/lib/utils";
import { useApiData } from "@/hooks/useApiData";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
] as const;

export function IncidentsView() {
  const [filter, setFilter] = useState<string>("all");
  const query = filter === "all" ? "" : `?status=${filter}`;
  const incidents = useApiData(
    () => api.get<{ incidents: IncidentRow[] }>(`/api/incidents${query}`),
    [filter],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const reload = useCallback(() => void incidents.reload(), [incidents]);

  useEffect(() => {
    const id = setInterval(reload, 30_000);
    return () => clearInterval(id);
  }, [reload]);

  async function run(id: string, action: "acknowledge" | "resolve") {
    setActionError(null);
    setBusy(`${id}:${action}`);
    try {
      await api.patch(`/api/incidents/${id}`, { action });
      await incidents.reload();
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const list = incidents.data?.incidents ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Incidents</h1>
          <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">
            real lifecycle · opened after consecutive failures
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            aria-label="Incident filter"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({ value: f.value, label: f.label }))}
          />
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={reload}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {actionError ? <ErrorState message={actionError} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
          {list.length > 0 ? (
            <span className="font-mono text-[0.68rem] text-muted-foreground">{list.length} shown</span>
          ) : null}
        </CardHeader>
        <CardBody className="p-0">
          {incidents.error ? (
            <div className="p-4">
              <ErrorState message={incidents.error} onRetry={reload} />
            </div>
          ) : incidents.loading && !incidents.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<Siren className="size-6" />}
                title={filter === "open" ? "No open incidents" : "No incidents recorded"}
                description="Incidents are opened by the monitoring worker from real consecutive failures. Nothing is generated for display."
              />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {list.map((incident) => {
                const open = incident.resolvedAt === null;
                return (
                  <li
                    key={incident.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={open ? "danger" : "success"}>{incident.status}</Badge>
                        <Link
                          href={`/dashboard/monitors/${incident.monitorId}`}
                          className="truncate text-sm font-medium text-foreground hover:text-primary"
                        >
                          {incident.monitorName}
                        </Link>
                        {incident.duringMaintenance ? (
                          <Badge tone="warning" className="gap-1">
                            <Wrench className="size-2.5" /> maintenance
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{incident.cause}</p>
                      <p className="mt-1 font-mono text-[0.66rem] text-muted-foreground">
                        {incident.monitorUrl ? `${incident.monitorUrl} · ` : ""}
                        started {formatDateTime(new Date(incident.startedAt).getTime())}
                        {incident.resolvedAt
                          ? ` · resolved ${formatDateTime(new Date(incident.resolvedAt).getTime())}`
                          : ""}
                        {incident.durationSeconds !== null
                          ? ` · ${formatDurationMs(incident.durationSeconds * 1000)}`
                          : ""}
                      </p>
                    </div>

                    {open ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          variant="subtle"
                          size="sm"
                          className="gap-1.5"
                          disabled={busy !== null}
                          onClick={() => run(incident.id, "acknowledge")}
                        >
                          <Clock className="size-3.5" />
                          Acknowledge
                        </Button>
                        <Button
                          variant="subtle"
                          size="sm"
                          className="gap-1.5"
                          disabled={busy !== null}
                          onClick={() => run(incident.id, "resolve")}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Resolve
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
