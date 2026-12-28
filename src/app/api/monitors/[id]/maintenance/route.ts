import { asc, eq } from "drizzle-orm";

import { jsonOk, parseBody, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { maintenanceWindows } from "@/server/db/schema";
import { maintenanceSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** List declared maintenance windows for a monitor. */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);
  const rows = await db
    .select()
    .from(maintenanceWindows)
    .where(eq(maintenanceWindows.monitorId, id))
    .orderBy(asc(maintenanceWindows.startTime));
  return jsonOk({ windows: rows });
});

/** Declare a maintenance window; alerts for failures inside it are suppressed. */
export const POST = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);

  const input = await parseBody(request, maintenanceSchema);
  const inserted = await db
    .insert(maintenanceWindows)
    .values({
      monitorId: id,
      startTime: new Date(input.startTime),
      endTime: new Date(input.endTime),
      description: input.description ?? null,
    })
    .returning();
  return jsonOk({ window: inserted[0] }, { status: 201 });
});
