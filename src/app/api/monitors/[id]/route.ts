import { and, desc, eq } from "drizzle-orm";

import { jsonOk, parseBody, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { incidents, monitors } from "@/server/db/schema";
import { getMonitorSummary, listMonitorViews } from "@/server/monitors";
import { monitorUpdateSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** A single monitor with summary statistics and recent incidents. */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  const monitor = await requireOwnedMonitor(db, user.id, id);

  const [views, summary, recentIncidents] = await Promise.all([
    listMonitorViews(db, user.id),
    getMonitorSummary(db, monitor.id),
    db
      .select()
      .from(incidents)
      .where(eq(incidents.monitorId, monitor.id))
      .orderBy(desc(incidents.startedAt))
      .limit(20),
  ]);

  return jsonOk({
    monitor: views.find((m) => m.id === monitor.id) ?? null,
    summary,
    incidents: recentIncidents,
  });
});

/** Update a monitor's configuration. */
export const PATCH = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);

  const input = await parseBody(request, monitorUpdateSchema);
  if (Object.keys(input).length === 0) {
    return jsonOk({ monitor: (await listMonitorViews(db, user.id)).find((m) => m.id === id) });
  }

  await db
    .update(monitors)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.targetUrl !== undefined ? { targetUrl: input.targetUrl } : {}),
      ...(input.method !== undefined ? { method: input.method } : {}),
      ...(input.expectedStatusCode !== undefined ? { expectedStatusCode: input.expectedStatusCode } : {}),
      ...(input.intervalSeconds !== undefined ? { intervalSeconds: input.intervalSeconds } : {}),
      ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
      ...(input.latencyThresholdMs !== undefined ? { latencyThresholdMs: input.latencyThresholdMs } : {}),
      ...(input.failureThreshold !== undefined ? { failureThreshold: input.failureThreshold } : {}),
      ...(input.recoveryThreshold !== undefined ? { recoveryThreshold: input.recoveryThreshold } : {}),
      ...(input.sslMonitoringEnabled !== undefined ? { sslMonitoringEnabled: input.sslMonitoringEnabled } : {}),
      ...(input.sslExpiryThresholdDays !== undefined
        ? { sslExpiryThresholdDays: input.sslExpiryThresholdDays }
        : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(monitors.id, id), eq(monitors.userId, user.id)));

  const view = (await listMonitorViews(db, user.id)).find((m) => m.id === id);
  return jsonOk({ monitor: view });
});

/** Delete a monitor and (by cascade) its checks, incidents and alerts. */
export const DELETE = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);
  await db.delete(monitors).where(and(eq(monitors.id, id), eq(monitors.userId, user.id)));
  return jsonOk({ deleted: id });
});
