import { jsonError, jsonOk, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { runMonitorCheck } from "@/server/monitor-engine";
import { clientKey, rateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Run an immediate, real check for a monitor and persist the result. This
 * always performs a live HTTP request — it never returns a cached status.
 */
export const POST = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  const monitor = await requireOwnedMonitor(db, user.id, id);

  const limit = rateLimit(clientKey(request, "manual-check", user.id), 60, 5 * 60_000);
  if (!limit.ok) {
    return jsonError(429, "Manual checks are limited to 60 per 5 minutes.");
  }

  const result = await runMonitorCheck(db, monitor);
  return jsonOk({
    check: {
      ...result.check,
      checkedAt: result.check.checkedAt.toISOString(),
      sslExpiresAt: result.check.sslExpiresAt ? result.check.sslExpiresAt.toISOString() : null,
    },
    status: result.status,
    incidentOpened: result.incidentOpened,
    incidentResolved: result.incidentResolved,
    notifications: result.notifications,
    nextCheckAt: new Date(
      Date.now() + monitor.intervalSeconds * 1000,
    ).toISOString(),
  });
});
