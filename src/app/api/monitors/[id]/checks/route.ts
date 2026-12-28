import { and, desc, eq, gte } from "drizzle-orm";

import { jsonOk, pagination, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { monitoringChecks } from "@/server/db/schema";
import { RANGE_SECONDS, resolveRange } from "@/server/analytics-range";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Paginated check history for a monitor (newest first). */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  await requireOwnedMonitor(db, user.id, id);

  const url = new URL(request.url);
  const { limit, offset } = pagination(url, { limit: 100, maxLimit: 500 });
  const range = url.searchParams.get("range");
  const since = range ? new Date(Date.now() - resolveRange(range) * 1000) : null;

  const where = since
    ? and(eq(monitoringChecks.monitorId, id), gte(monitoringChecks.checkedAt, since))
    : eq(monitoringChecks.monitorId, id);

  const rows = await db
    .select()
    .from(monitoringChecks)
    .where(where)
    .orderBy(desc(monitoringChecks.checkedAt))
    .limit(limit)
    .offset(offset);

  return jsonOk({
    checks: rows.map((row) => ({
      ...row,
      checkedAt: row.checkedAt.toISOString(),
      sslExpiresAt: row.sslExpiresAt ? row.sslExpiresAt.toISOString() : null,
    })),
    pagination: { limit, offset, range: range ?? null, supportedRanges: Object.keys(RANGE_SECONDS) },
  });
});
