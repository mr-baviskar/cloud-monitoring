import { and, desc, eq, isNull } from "drizzle-orm";

import { jsonOk, pagination, route } from "@/server/api";
import { requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { incidents, monitors } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** List incidents across all of the user's monitors. */
export const GET = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);

  const url = new URL(request.url);
  const { limit, offset } = pagination(url, { limit: 50, maxLimit: 200 });
  const status = url.searchParams.get("status");
  const monitorId = url.searchParams.get("monitorId");

  const conditions = [eq(monitors.userId, user.id)];
  if (monitorId) conditions.push(eq(incidents.monitorId, monitorId));
  if (status === "open") conditions.push(isNull(incidents.resolvedAt));
  if (status === "resolved") conditions.push(eq(incidents.status, "resolved"));

  const rows = await db
    .select({
      id: incidents.id,
      monitorId: incidents.monitorId,
      monitorName: monitors.name,
      monitorUrl: monitors.targetUrl,
      startedAt: incidents.startedAt,
      resolvedAt: incidents.resolvedAt,
      durationSeconds: incidents.durationSeconds,
      cause: incidents.cause,
      status: incidents.status,
      duringMaintenance: incidents.duringMaintenance,
    })
    .from(incidents)
    .innerJoin(monitors, eq(incidents.monitorId, monitors.id))
    .where(and(...conditions))
    .orderBy(desc(incidents.startedAt))
    .limit(limit)
    .offset(offset);

  return jsonOk({ incidents: rows, pagination: { limit, offset } });
});
