import { and, eq } from "drizzle-orm";

import { ApiError } from "@/server/api";
import { getCurrentUser } from "@/server/auth/session";
import type { Db } from "@/server/db/client";
import { monitors, type Monitor, type User } from "@/server/db/schema";
import { hasSessionSecret } from "@/server/env";

/** Require an authenticated user, throwing 401 otherwise. */
export async function requireUser(db: Db, request: Request): Promise<User> {
  if (!hasSessionSecret()) {
    throw new ApiError(
      503,
      "Authentication is not configured. Set SESSION_SECRET in the server environment.",
    );
  }
  const user = await getCurrentUser(db, request);
  if (!user) throw new ApiError(401, "Authentication required");
  return user;
}

/**
 * Load a monitor and assert it belongs to the user. Returns 404 (not 403) for
 * someone else's monitor so existence is not leaked.
 */
export async function requireOwnedMonitor(
  db: Db,
  userId: string,
  monitorId: string,
): Promise<Monitor> {
  const rows = await db
    .select()
    .from(monitors)
    .where(and(eq(monitors.id, monitorId), eq(monitors.userId, userId)))
    .limit(1);
  if (!rows[0]) throw new ApiError(404, "Monitor not found");
  return rows[0];
}

/** Validate that a path parameter looks like a UUID. */
export function assertUuid(value: string, label = "id"): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return value;
}
