import { and, desc, eq } from "drizzle-orm";

import { jsonOk, pagination, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { incidents } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Paginated incident history for a monitor (newest first). */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);

  const url = new URL(request.url);
  const { limit, offset } = pagination(url, { limit: 50, maxLimit: 200 });
  const status = url.searchParams.get("status");

  const base = eq(incidents.monitorId, id);
  const where =
    status === "open"
      ? and(base, eq(incidents.status, "open"))
      : status === "resolved"
        ? and(base, eq(incidents.status, "resolved"))
        : base;

  const rows = await db
    .select()
    .from(incidents)
    .where(where)
    .orderBy(desc(incidents.startedAt))
    .limit(limit)
    .offset(offset);

  return jsonOk({ incidents: rows, pagination: { limit, offset } });
});
