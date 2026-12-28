import { jsonOk, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { resolveDns } from "@/server/http/dns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Resolve a monitor's hostname and return its public records, lookup time and
 * any real DNS error. Private/internal addresses are never returned.
 */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  const monitor = await requireOwnedMonitor(db, user.id, id);

  let hostname = "";
  try {
    hostname = new URL(monitor.targetUrl).hostname;
  } catch {
    return jsonOk({ dns: { ok: false, addresses: [], lookupMs: null, error: "Invalid URL" } });
  }
  const dns = await resolveDns(hostname);
  return jsonOk({ hostname, dns });
});
