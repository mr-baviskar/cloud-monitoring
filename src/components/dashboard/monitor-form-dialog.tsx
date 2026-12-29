"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FormMessage, Input, Select } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, type MonitorView } from "@/lib/api";
import { validateMonitorForm } from "@/lib/validation";

const INTERVAL_OPTIONS = [
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 300, label: "5 minutes" },
  { value: 600, label: "10 minutes" },
  { value: 1800, label: "30 minutes" },
  { value: 3600, label: "60 minutes" },
];

interface FormState {
  name: string;
  targetUrl: string;
  method: "GET" | "HEAD";
  expectedStatusCode: number;
  intervalSeconds: number;
  timeoutMs: number;
  latencyThresholdMs: string;
  failureThreshold: number;
  recoveryThreshold: number;
  sslMonitoringEnabled: boolean;
  sslExpiryThresholdDays: number;
  enabled: boolean;
}

const EMPTY: FormState = {
  name: "",
  targetUrl: "",
  method: "GET",
  expectedStatusCode: 200,
  intervalSeconds: 300,
  timeoutMs: 10000,
  latencyThresholdMs: "",
  failureThreshold: 3,
  recoveryThreshold: 2,
  sslMonitoringEnabled: true,
  sslExpiryThresholdDays: 14,
  enabled: true,
};

function fromMonitor(monitor: MonitorView): FormState {
  return {
    name: monitor.name,
    targetUrl: monitor.targetUrl,
    method: monitor.method,
    expectedStatusCode: monitor.expectedStatusCode,
    intervalSeconds: monitor.intervalSeconds,
    timeoutMs: monitor.timeoutMs,
    latencyThresholdMs: monitor.latencyThresholdMs === null ? "" : String(monitor.latencyThresholdMs),
    failureThreshold: monitor.failureThreshold,
    recoveryThreshold: monitor.recoveryThreshold,
    sslMonitoringEnabled: monitor.sslMonitoringEnabled,
    sslExpiryThresholdDays: monitor.sslExpiryThresholdDays,
    enabled: monitor.enabled,
  };
}

export function MonitorFormDialog({
  mode,
  monitor,
  trigger,
  onSaved,
}: {
  mode: "create" | "edit";
  monitor?: MonitorView;
  trigger: ReactNode;
  onSaved: (monitor: MonitorView) => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(() => (monitor ? fromMonitor(monitor) : EMPTY));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isCreate = mode === "create";

  function reset() {
    setForm(monitor ? fromMonitor(monitor) : EMPTY);
    setFieldErrors({});
    setError(null);
  }

  /** Patch one field and clear its inline validation error. */
  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const errors = validateMonitorForm({
      name: form.name,
      targetUrl: form.targetUrl,
      expectedStatusCode: Number(form.expectedStatusCode),
      intervalSeconds: Number(form.intervalSeconds),
      timeoutMs: Number(form.timeoutMs),
      latencyThresholdMs: form.latencyThresholdMs,
      failureThreshold: Number(form.failureThreshold),
      recoveryThreshold: Number(form.recoveryThreshold),
      sslMonitoringEnabled: form.sslMonitoringEnabled,
      sslExpiryThresholdDays: Number(form.sslExpiryThresholdDays),
    });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        targetUrl: form.targetUrl.trim(),
        method: form.method,
        expectedStatusCode: Number(form.expectedStatusCode),
        intervalSeconds: Number(form.intervalSeconds),
        timeoutMs: Number(form.timeoutMs),
        latencyThresholdMs: form.latencyThresholdMs === "" ? null : Number(form.latencyThresholdMs),
        failureThreshold: Number(form.failureThreshold),
        recoveryThreshold: Number(form.recoveryThreshold),
        sslMonitoringEnabled: form.sslMonitoringEnabled,
        sslExpiryThresholdDays: Number(form.sslExpiryThresholdDays),
        enabled: form.enabled,
      };
      const result = isCreate
        ? await api.post<{ monitor: MonitorView }>("/api/monitors", payload)
        : await api.patch<{ monitor: MonitorView }>(`/api/monitors/${monitor!.id}`, payload);
      onSaved(result.monitor);
      setOpen(false);
      reset();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not save the monitor.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && monitor) setForm(fromMonitor(monitor));
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit}>
          <div className="border-b border-border px-5 py-4">
            <DialogTitle className="text-base font-semibold text-foreground">
              {isCreate ? "New monitor" : `Edit ${monitor?.name ?? "monitor"}`}
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              {isCreate
                ? "The worker begins checking this URL on its next cycle — server-side, even when your browser is closed."
                : "Changes apply to future checks. Existing check history is preserved."}
            </DialogDescription>
          </div>

          <div className="max-h-[62vh] space-y-4 overflow-y-auto px-5 py-4">
            <Field label="Name" htmlFor="m-name" error={fieldErrors.name}>
              <Input
                id="m-name"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                placeholder="Production API"
              />
            </Field>

            <Field label="Target URL" htmlFor="m-url" hint="http:// or https:// only" error={fieldErrors.targetUrl}>
              <Input
                id="m-url"
                required
                inputMode="url"
                value={form.targetUrl}
                onChange={(e) => update("targetUrl", e.target.value)}
                aria-invalid={Boolean(fieldErrors.targetUrl) || undefined}
                placeholder="https://api.example.com/health"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Method" htmlFor="m-method">
                <Select
                  id="m-method"
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value as "GET" | "HEAD" })}
                >
                  <option value="GET">GET</option>
                  <option value="HEAD">HEAD</option>
                </Select>
              </Field>
              <Field label="Expected status" htmlFor="m-status" error={fieldErrors.expectedStatusCode}>
                <Input
                  id="m-status"
                  type="number"
                  min={100}
                  max={599}
                  value={form.expectedStatusCode}
                  onChange={(e) => update("expectedStatusCode", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.expectedStatusCode) || undefined}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Interval" htmlFor="m-interval" error={fieldErrors.intervalSeconds}>
                <Select
                  id="m-interval"
                  value={form.intervalSeconds}
                  onChange={(e) => update("intervalSeconds", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.intervalSeconds) || undefined}
                >
                  {INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Timeout (ms)" htmlFor="m-timeout" error={fieldErrors.timeoutMs}>
                <Input
                  id="m-timeout"
                  type="number"
                  min={1000}
                  max={60000}
                  step={500}
                  value={form.timeoutMs}
                  onChange={(e) => update("timeoutMs", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.timeoutMs) || undefined}
                />
              </Field>
            </div>

            <Field
              label="Latency threshold (ms)"
              htmlFor="m-latency"
              hint="optional → marks slow responses degraded"
              error={fieldErrors.latencyThresholdMs}
            >
              <Input
                id="m-latency"
                type="number"
                min={1}
                max={120000}
                value={form.latencyThresholdMs}
                onChange={(e) => update("latencyThresholdMs", e.target.value)}
                aria-invalid={Boolean(fieldErrors.latencyThresholdMs) || undefined}
                placeholder="e.g. 1500"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Failures to open incident" htmlFor="m-fail" error={fieldErrors.failureThreshold}>
                <Input
                  id="m-fail"
                  type="number"
                  min={1}
                  max={10}
                  value={form.failureThreshold}
                  onChange={(e) => update("failureThreshold", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.failureThreshold) || undefined}
                />
              </Field>
              <Field label="Successes to resolve" htmlFor="m-recover" error={fieldErrors.recoveryThreshold}>
                <Input
                  id="m-recover"
                  type="number"
                  min={1}
                  max={10}
                  value={form.recoveryThreshold}
                  onChange={(e) => update("recoveryThreshold", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.recoveryThreshold) || undefined}
                />
              </Field>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2.5">
              <div>
                <p className="text-sm text-foreground">TLS certificate monitoring</p>
                <p className="text-xs text-muted-foreground">Inspect the certificate on https targets</p>
              </div>
              <Switch
                checked={form.sslMonitoringEnabled}
                onCheckedChange={(v) => setForm({ ...form, sslMonitoringEnabled: v })}
                label={<span className="sr-only">TLS certificate monitoring</span>}
              />
            </div>

            {form.sslMonitoringEnabled ? (
              <Field label="Certificate expiry alert (days)" htmlFor="m-ssl" error={fieldErrors.sslExpiryThresholdDays}>
                <Input
                  id="m-ssl"
                  type="number"
                  min={1}
                  max={365}
                  value={form.sslExpiryThresholdDays}
                  onChange={(e) => update("sslExpiryThresholdDays", Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.sslExpiryThresholdDays) || undefined}
                />
              </Field>
            ) : null}

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2.5">
              <div>
                <p className="text-sm text-foreground">Enabled</p>
                <p className="text-xs text-muted-foreground">Run scheduled checks</p>
              </div>
              <Switch
                checked={form.enabled}
                onCheckedChange={(v) => setForm({ ...form, enabled: v })}
                label={<span className="sr-only">Enabled</span>}
              />
            </div>

            {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="sm">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? "Saving…" : isCreate ? "Create monitor" : "Save changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
