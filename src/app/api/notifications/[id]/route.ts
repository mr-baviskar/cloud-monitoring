import { z } from "zod";

import { jsonError, jsonOk, parseBody, route } from "@/server/api";
import { assertUuid, requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import {
  deleteChannel,
  setChannelEnabled,
} from "@/server/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({ enabled: z.boolean() });

/** Enable or disable one of the user's notification channels. */
export const PATCH = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "channel id");

  const input = await parseBody(request, patchSchema);
  const ok = await setChannelEnabled(db, user.id, id, input.enabled);
  if (!ok) return jsonError(404, "Notification channel not found");
  return jsonOk({ id, enabled: input.enabled });
});

/** Delete one of the user's notification channels. */
export const DELETE = route(async (request: Request, { params }: Params) => {
  const db = getDb();
  const user = await requireUser(db, request);
  const { id } = await params;
  assertUuid(id, "channel id");

  const ok = await deleteChannel(db, user.id, id);
  if (!ok) return jsonError(404, "Notification channel not found");
  return jsonOk({ id, deleted: true });
});
