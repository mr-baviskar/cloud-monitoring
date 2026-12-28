import { ApiError, jsonError, jsonOk, parseBody, route } from "@/server/api";
import { requireUser } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { env } from "@/server/env";
import { transportStatus } from "@/server/notifications/providers";
import {
  createChannel,
  listChannels,
  recentDeliveries,
} from "@/server/notifications/service";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { channelCreateSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** True when channel configuration can be encrypted at rest. */
function encryptionConfigured(): boolean {
  return Boolean(env.encryptionKey || env.sessionSecret);
}

/**
 * List the user's notification channels (masked), the configured status of each
 * transport, and recent delivery attempts.
 */
export const GET = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);

  const [channels, deliveries] = await Promise.all([
    listChannels(db, user.id),
    recentDeliveries(db, user.id, 50),
  ]);

  return jsonOk({
    channels,
    transports: transportStatus(),
    encryption: { configured: encryptionConfigured() },
    deliveries: deliveries.map((d) => ({ ...d, attemptedAt: d.attemptedAt.toISOString() })),
  });
});

/** Create a notification channel with an encrypted configuration. */
export const POST = route(async (request: Request) => {
  const db = getDb();
  const user = await requireUser(db, request);

  const limit = rateLimit(clientKey(request, "channel-create", user.id), 30, 60 * 60_000);
  if (!limit.ok) return jsonError(429, "Too many channels created in the last hour.");

  if (!encryptionConfigured()) {
    throw new ApiError(
      503,
      "Cannot store notification channels: set ENCRYPTION_KEY or SESSION_SECRET to encrypt configurations.",
    );
  }

  const input = await parseBody(request, channelCreateSchema);
  const channel = await createChannel(db, user.id, input);
  return jsonOk({ channel }, { status: 201 });
});
