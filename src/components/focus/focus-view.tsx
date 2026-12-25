"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { CheckLog } from "@/components/focus/check-log";
import { IncidentTimeline } from "@/components/focus/incident-timeline";
import { LatencyChart } from "@/components/focus/latency-chart";
import { ResponseDetails } from "@/components/focus/response-details";
import { StatTiles } from "@/components/focus/stat-tiles";
import { StatusOrb } from "@/components/focus/status-orb";
import { TargetToolbar } from "@/components/focus/target-toolbar";
import { StatusPill } from "@/components/status/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { useNow } from "@/hooks/useNow";
import { resolveStatus } from "@/lib/status";
import { deriveIncidents, summarize } from "@/lib/stats";
import { formatDurationMs, formatRelative, hostOf, pathOf } from "@/lib/utils";
import { useMonitor } from "@/providers/monitor-provider";

export function FocusView({ id }: { id: string }) {
  const { targets, checks, hydrated } = useMonitor();
  const now = useNow(1000);

  const target = targets.find((entry) => entry.id === id);
  const list = useMemo(
    () => (target ? checks[target.id] ?? [] : []),
    [target, checks],
  );
  const summary = useMemo(() => summarize(list), [list]);
  const incidents = useMemo(
    () => (target ? deriveIncidents(target.id, list) : []),
    [target, list],
  );

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <div className="h-72 animate-shimmer rounded-2xl border border-border bg-surface-2/40" />
      </div>
    );
  }

  if (!target) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 pt-24 text-center">
        <p className="font-mono text-sm text-muted-foreground">target not found</p>
        <h1 className="mt-2 text-xl font-semibold text-foreground">
          This URL isn&rsquo;t being monitored
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been removed, or the link belongs to a different browser.
        </p>
        <Link href="/" className="mt-6">
          <Button variant="primary" size="md" className="gap-2">
            <ArrowLeft className="size-4" />
            Back to the command center
          </Button>
        </Link>
      </div>
    );
  }

  const status = resolveStatus(target, list);
  const last = summary.lastCheck;
  const nextIn =
    target.enabled && last ? Math.max(0, last.t + target.intervalMs - now) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        All URLs
      </Link>

      <Card className="animate-rise mt-4 overflow-hidden">
        <div className="relative bg-grid">
          <div className="pointer-events-none absolute inset-0 bg-aurora opacity-70" />
          <div className="relative flex flex-col items-center gap-7 p-6 sm:flex-row sm:gap-9 sm:p-9">
            <StatusOrb status={status} latencyMs={last?.latencyMs ?? null} />

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center gap-3 sm:justify-start">
                <StatusPill status={status} />
                <span className="font-mono text-[0.68rem] text-muted-foreground">
                  {last ? `checked ${formatRelative(last.t, now)}` : "awaiting first check"}
                  {nextIn !== null ? ` · next in ${formatDurationMs(nextIn)}` : ""}
                </span>
              </div>

              <h1 className="mt-3 truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {target.name}
              </h1>

              <a
                href={target.url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <span className="truncate">
                  <span className="text-foreground/80">{hostOf(target.url)}</span>
                  {pathOf(target.url)}
                </span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-border p-5 sm:p-6">
          <TargetToolbar target={target} />
        </div>
      </Card>

      <div className="mt-6">
        <StatTiles summary={summary} outages={incidents.length} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Response time</CardTitle>
          <span className="flex items-center gap-3 font-mono text-[0.62rem] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-px w-4 bg-accent" /> latency
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-px w-4 border-t border-dashed border-warning" /> budget
            </span>
          </span>
        </CardHeader>
        <CardBody>
          <LatencyChart checks={list} budgetMs={target.latencyBudgetMs} />
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Incidents</CardTitle>
            <span className="font-mono text-[0.62rem] text-muted-foreground">
              {incidents.length === 0 ? "all clear" : `${incidents.length} recorded`}
            </span>
          </CardHeader>
          <CardBody>
            <IncidentTimeline incidents={incidents} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Last response</CardTitle>
          </CardHeader>
          <CardBody>
            <ResponseDetails target={target} check={last} />
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent checks</CardTitle>
          <span className="font-mono text-[0.62rem] text-muted-foreground">
            latest {Math.min(40, list.length)}
          </span>
        </CardHeader>
        <CardBody className="p-3 sm:p-4">
          <CheckLog checks={list} />
        </CardBody>
      </Card>
    </div>
  );
}
