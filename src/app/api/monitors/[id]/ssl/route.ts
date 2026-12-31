import { jsonOk, route } from "@/server/api";
import { assertUuid, requireOwnedMonitor, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { inspectCertificate } from "@/server/http/ssl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Perform a live TLS handshake and return the certificate's real details. */
export const GET = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "monitor id");
  const monitor = await requireOwnedMonitor(db, user.id, id);

  const certificate = await inspectCertificate(monitor.targetUrl, monitor.timeoutMs);
  return jsonOk({ certificate });
});
