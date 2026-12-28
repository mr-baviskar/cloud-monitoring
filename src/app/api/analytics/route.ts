import { jsonOk, route } from "@/server/api";
import { requireUser } from "@/server/auth/guard";
import { computeAnalytics } from "@/server/analytics";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Real analytics for the authenticated user, computed entirely from stored
 * checks and incidents. Supports `?range=1h|24h|7d|30d` and an optional
 * `?monitorId=<uuid>` to scope a single monitor.
 */
export const GET = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const url = new URL(request.url);

  const result = await computeAnalytics(db, user.id, {
    range: url.searchParams.get("range"),
    monitorId: url.searchParams.get("monitorId"),
  });

  return jsonOk(result);
});
