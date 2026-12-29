"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings as SettingsIcon,
  Slack,
  Trash2,
  XCircle,
} from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, FormMessage, Input, Select } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  api,
  ApiError,
  type ChannelView,
  type ConfigStatus,
  type DeliveryRow,
  type TransportStatus,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { validateChannelForm } from "@/lib/validation";
import { useApiData } from "@/hooks/useApiData";

type ChannelType = "email" | "discord" | "slack";

interface NotificationsResponse {
  channels: ChannelView[];
  transports: TransportStatus;
  encryption: { configured: boolean };
  deliveries: DeliveryRow[];
}

const TYPE_META: Record<ChannelType, { label: string; icon: typeof Mail }> = {
  email: { label: "Email", icon: Mail },
  discord: { label: "Discord", icon: MessageSquare },
  slack: { label: "Slack", icon: Slack },
};

export function SettingsView() {
  const notifications = useApiData(
    () => api.get<NotificationsResponse>("/api/notifications"),
    [],
  );
  const status = useApiData(() => api.get<ConfigStatus>("/api/config/status"), []);

  const reload = useCallback(() => {
    void notifications.reload();
    void status.reload();
  }, [notifications, status]);

  const channels = notifications.data?.channels ?? [];
  const deliveries = notifications.data?.deliveries ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
          <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">
            integrations &amp; delivery
          </p>
        </div>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      <SystemStatus status={status.data} loading={status.loading} error={status.error} onRetry={() => void status.reload()} />

      <Transports transports={notifications.data?.transports} encryption={notifications.data?.encryption} />

      <ChannelForm
        encryptionConfigured={notifications.data?.encryption.configured ?? false}
        onCreated={() => void notifications.reload()}
      />

      <Card>
        <CardHeader>
          <CardTitle>Notification channels</CardTitle>
          {channels.length > 0 ? (
            <span className="font-mono text-[0.68rem] text-muted-foreground">{channels.length}</span>
          ) : null}
        </CardHeader>
        <CardBody className="p-0">
          {notifications.loading && !notifications.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 2 }).map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : channels.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<Send className="size-6" />}
                title="No channels configured"
                description="Add an email, Discord or Slack destination to receive real alerts when a monitor goes down, recovers, or a certificate is expiring."
              />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {channels.map((channel) => (
                <ChannelRow key={channel.id} channel={channel} onChanged={() => void notifications.reload()} />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delivery history</CardTitle>
          {deliveries.length > 0 ? (
            <span className="font-mono text-[0.68rem] text-muted-foreground">
              {deliveries.length} recent
            </span>
          ) : null}
        </CardHeader>
        <CardBody className="p-0">
          {deliveries.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              No delivery attempts recorded yet.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border sm:hidden">
                {deliveries.map((delivery) => (
                  <li key={delivery.id} className="space-y-1.5 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[0.68rem] text-foreground">{delivery.eventType}</span>
                      <DeliveryBadge status={delivery.deliveryStatus} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.66rem] text-muted-foreground">
                      <span>{formatDateTime(new Date(delivery.attemptedAt).getTime())}</span>
                      <span>{channels.find((c) => c.id === delivery.channelId)?.label ?? "deleted channel"}</span>
                    </div>
                    {delivery.errorMessage ? (
                      <p className="truncate text-[0.66rem] text-muted-foreground">{delivery.errorMessage}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Time</th>
                      <th className="px-4 py-2 font-medium">Event</th>
                      <th className="px-4 py-2 font-medium">Channel</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {deliveries.map((delivery) => (
                      <tr key={delivery.id}>
                        <td className="whitespace-nowrap px-4 py-2 font-mono text-muted-foreground">
                          {formatDateTime(new Date(delivery.attemptedAt).getTime())}
                        </td>
                        <td className="px-4 py-2 font-mono">{delivery.eventType}</td>
                        <td className="px-4 py-2 font-mono text-muted-foreground">
                          {channels.find((c) => c.id === delivery.channelId)?.label ?? "deleted channel"}
                        </td>
                        <td className="px-4 py-2">
                          <DeliveryBadge status={delivery.deliveryStatus} />
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {delivery.errorMessage ?? "—"}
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
    </div>
  );
}

function SystemStatus({
  status,
  loading,
  error,
  onRetry,
}: {
  status: ConfigStatus | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading && !status) return <Skeleton className="h-24" />;
  if (!status) return null;

  const rows = [
    { label: "Database", ok: status.database.configured, detail: status.database.configured ? "connected" : "set DATABASE_URL" },
    { label: "Auth", ok: status.auth.configured, detail: status.auth.configured ? "sessions enabled" : "set SESSION_SECRET" },
    { label: "Encryption", ok: status.encryption.configured, detail: status.encryption.configured ? "channel configs encrypted" : "set ENCRYPTION_KEY or SESSION_SECRET" },
    { label: "Metrics", ok: status.metrics.protected, detail: status.metrics.protected ? "token protected" : "set PROMETHEUS_METRICS_TOKEN" },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>System status</CardTitle>
        <span className="font-mono text-[0.68rem] text-muted-foreground">
          worker region {status.worker.region ?? "unset"} · poll {status.worker.pollIntervalMs}ms · concurrency {status.worker.concurrency}
        </span>
      </CardHeader>
      <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {rows.map((row) => (
          <div key={row.label} className="rounded-lg border border-border bg-surface-2 px-3 py-2">
            <div className="flex items-center gap-1.5">
              {row.ok ? (
                <CheckCircle2 className="size-3.5 text-success" />
              ) : (
                <AlertTriangle className="size-3.5 text-warning" />
              )}
              <span className="text-xs font-medium text-foreground">{row.label}</span>
            </div>
            <p className="mt-1 font-mono text-[0.62rem] text-muted-foreground">{row.detail}</p>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

function Transports({
  transports,
  encryption,
}: {
  transports: TransportStatus | undefined;
  encryption: { configured: boolean } | undefined;
}) {
  if (!transports) return <Skeleton className="h-20" />;
  const items = [
    { key: "email", label: "Email provider", ok: transports.email.configured, note: transports.email.provider ?? "set RESEND_API_KEY or SMTP_HOST" },
    { key: "discord", label: "Discord", ok: transports.discord.configured, note: transports.discord.configured ? "webhook available" : "driver ready" },
    { key: "slack", label: "Slack", ok: transports.slack.configured, note: transports.slack.configured ? "webhook available" : "driver ready" },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Transports</CardTitle>
        {encryption && !encryption.configured ? (
          <Badge tone="warning">encryption not configured</Badge>
        ) : null}
      </CardHeader>
      <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.key} className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2">
            {item.ok ? (
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" />
            ) : (
              <XCircle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground">{item.label}</p>
              <p className="mt-0.5 font-mono text-[0.62rem] text-muted-foreground">{item.note}</p>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

function ChannelForm({
  encryptionConfigured,
  onCreated,
}: {
  encryptionConfigured: boolean;
  onCreated: () => void;
}) {
  const [type, setType] = useState<ChannelType>("email");
  const [label, setLabel] = useState("");
  const [to, setTo] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ label?: string; to?: string; webhookUrl?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const errors = validateChannelForm({ type, label, to, webhookUrl });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      const config = type === "email" ? { to: to.trim() } : { webhookUrl: webhookUrl.trim() };
      await api.post("/api/notifications", { type, label: label.trim(), enabled, config });
      setSuccess("Channel added.");
      setLabel("");
      setTo("");
      setWebhookUrl("");
      onCreated();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not add the channel.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <SettingsIcon className="size-3.5" /> Add a channel
        </CardTitle>
      </CardHeader>
      <CardBody>
        {!encryptionConfigured ? (
          <FormMessage tone="info">
            Set <code className="font-mono">ENCRYPTION_KEY</code> or{" "}
            <code className="font-mono">SESSION_SECRET</code> to store channel credentials encrypted at
            rest. Until then, channels cannot be saved.
          </FormMessage>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
            <Field label="Type" htmlFor="ch-type">
              <Select
                id="ch-type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as ChannelType);
                  setFieldErrors({});
                }}
              >
                <option value="email">Email</option>
                <option value="discord">Discord webhook</option>
                <option value="slack">Slack webhook</option>
              </Select>
            </Field>
            <Field label="Label" htmlFor="ch-label" error={fieldErrors.label}>
              <Input
                id="ch-label"
                required
                maxLength={80}
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, label: undefined }));
                }}
                aria-invalid={Boolean(fieldErrors.label) || undefined}
                placeholder="On-call email"
              />
            </Field>
            {type === "email" ? (
              <Field label="Recipient" htmlFor="ch-to" className="sm:col-span-2" error={fieldErrors.to}>
                <Input
                  id="ch-to"
                  type="email"
                  required
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, to: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.to) || undefined}
                  placeholder="alerts@example.com"
                />
              </Field>
            ) : (
              <Field label="Webhook URL (https)" htmlFor="ch-url" className="sm:col-span-2" error={fieldErrors.webhookUrl}>
                <Input
                  id="ch-url"
                  type="url"
                  required
                  value={webhookUrl}
                  onChange={(e) => {
                    setWebhookUrl(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, webhookUrl: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.webhookUrl) || undefined}
                  placeholder="https://discord.com/api/webhooks/…"
                />
              </Field>
            )}
            <div className="sm:col-span-2">
              <Switch checked={enabled} onCheckedChange={setEnabled} id="ch-enabled" label="Enabled" />
            </div>
            {error ? (
              <div className="sm:col-span-2">
                <FormMessage tone="error">{error}</FormMessage>
              </div>
            ) : null}
            {success ? (
              <div className="sm:col-span-2">
                <FormMessage tone="success">{success}</FormMessage>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" size="sm" className="gap-1.5" disabled={saving}>
                <Plus className="size-3.5" />
                {saving ? "Saving…" : "Add channel"}
              </Button>
            </div>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

function ChannelRow({ channel, onChanged }: { channel: ChannelView; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const Icon = TYPE_META[channel.type].icon;

  async function toggle(enabled: boolean) {
    setBusy("toggle");
    try {
      await api.patch(`/api/notifications/${channel.id}`, { enabled });
      onChanged();
    } catch (cause) {
      setTestResult({ ok: false, message: cause instanceof ApiError ? cause.message : "Failed" });
    } finally {
      setBusy(null);
    }
  }

  async function test() {
    setBusy("test");
    setTestResult(null);
    try {
      const result = await api.post<{ ok: boolean; message: string }>("/api/notifications/test", {
        channelId: channel.id,
      });
      setTestResult({ ok: result.ok, message: result.message });
    } catch (cause) {
      setTestResult({ ok: false, message: cause instanceof ApiError ? cause.message : "Failed" });
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("delete");
    try {
      await api.del(`/api/notifications/${channel.id}`);
      onChanged();
    } catch (cause) {
      setTestResult({ ok: false, message: cause instanceof ApiError ? cause.message : "Failed" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="flex flex-col gap-2 px-4 py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2">
            <Icon className="size-4 text-muted-foreground" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate text-sm font-medium text-foreground">
              {channel.label}
              <Badge tone={channel.enabled ? "success" : "neutral"}>
                {channel.enabled ? "enabled" : "disabled"}
              </Badge>
            </p>
            <p className="truncate font-mono text-[0.66rem] text-muted-foreground">
              {channel.type} · {channel.destination}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Switch
            checked={channel.enabled}
            onCheckedChange={toggle}
            label={busy === "toggle" ? "…" : "Enabled"}
          />
          <Button variant="subtle" size="sm" className="gap-1.5" disabled={busy !== null} onClick={test}>
            <Send className="size-3.5" />
            {busy === "test" ? "Sending…" : "Test"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-danger hover:text-danger"
            disabled={busy !== null}
            onClick={remove}
            aria-label="Delete channel"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {testResult ? (
        <FormMessage tone={testResult.ok ? "success" : "error"}>{testResult.message}</FormMessage>
      ) : null}
    </li>
  );
}

function DeliveryBadge({ status }: { status: DeliveryRow["deliveryStatus"] }) {
  const tone = status === "delivered" ? "success" : status === "failed" ? "danger" : "neutral";
  return <Badge tone={tone}>{status}</Badge>;
}
