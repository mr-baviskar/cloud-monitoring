import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { ApiError, jsonOk, parseBody, route } from "@/server/api";
import { assertUuid, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { incidents, monitors } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  action: z.enum(["acknowledge", "resolve"]),
});

/** Acknowledge or manually resolve an incident owned by the user. */
export const PATCH = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "incident id");
  const input = await parseBody(request, patchSchema);

  // Ensure the incident belongs to a monitor owned by this user.
  const rows = await db
    .select({ incident: incidents })
    .from(incidents)
    .innerJoin(monitors, eq(incidents.monitorId, monitors.id))
    .where(and(eq(incidents.id, id), eq(monitors.userId, user.id)))
    .limit(1);
  const incident = rows[0]?.incident;
  if (!incident) throw new ApiError(404, "Incident not found");

  if (input.action === "acknowledge") {
    const updated = await db
      .update(incidents)
      .set({
        acknowledgedAt: incident.acknowledgedAt ?? new Date(),
        status: incident.resolvedAt ? "resolved" : "acknowledged",
      })
      .where(eq(incidents.id, id))
      .returning();
    return jsonOk({ incident: updated[0] });
  }

  if (incident.resolvedAt) {
    return jsonOk({ incident });
  }
  const resolvedAt = new Date();
  const durationSeconds = Math.max(0, Math.round((resolvedAt.getTime() - incident.startedAt.getTime()) / 1000));
  const updated = await db
    .update(incidents)
    .set({ resolvedAt, durationSeconds, status: "resolved" })
    .where(and(eq(incidents.id, id), isNull(incidents.resolvedAt)))
    .returning();
  return jsonOk({ incident: updated[0] ?? incident });
});
