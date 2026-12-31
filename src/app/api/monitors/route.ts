import { eq, sql } from "drizzle-orm";

import { ApiError, jsonError, jsonOk, parseBody, route } from "@/server/api";
import { requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { monitors } from "@/server/db/schema";
import { listMonitorViews } from "@/server/monitors";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { monitorCreateSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MONITORS_PER_USER = 50;

/** List the authenticated user's monitors with live status. */
export const GET = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const views = await listMonitorViews(db, user.id);
  return jsonOk({ monitors: views });
});

/** Create a monitor. The worker will begin checking it on its next tick. */
export const POST = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);

  const limit = rateLimit(clientKey(request, "monitor-create", user.id), 60, 60 * 60_000);
  if (!limit.ok) return jsonError(429, "Too many monitors created in the last hour.");

  const input = await parseBody(request, monitorCreateSchema);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(monitors)
    .where(eq(monitors.userId, user.id));
  if (count >= MAX_MONITORS_PER_USER) {
    throw new ApiError(422, `Monitor limit reached (${MAX_MONITORS_PER_USER}). Delete one to add another.`);
  }

  const inserted = await db
    .insert(monitors)
    .values({
      userId: user.id,
      name: input.name,
      targetUrl: input.targetUrl,
      method: input.method,
      expectedStatusCode: input.expectedStatusCode,
      intervalSeconds: input.intervalSeconds,
      timeoutMs: input.timeoutMs,
      latencyThresholdMs: input.latencyThresholdMs ?? null,
      failureThreshold: input.failureThreshold,
      recoveryThreshold: input.recoveryThreshold,
      sslMonitoringEnabled: input.sslMonitoringEnabled,
      sslExpiryThresholdDays: input.sslExpiryThresholdDays,
      enabled: input.enabled,
    })
    .returning();

  const views = await listMonitorViews(db, user.id);
  const view = views.find((m) => m.id === inserted[0].id);
  return jsonOk({ monitor: view }, { status: 201 });
});
