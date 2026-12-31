import { eq } from "drizzle-orm";
import { cookies } from "next/headers";

import { SESSION_COOKIE, verifySessionToken } from "@/server/auth/session";
import { getDb, isDbConfigured } from "@/server/db/client";
import { users, type User } from "@/server/db/schema";
import { hasSessionSecret } from "@/server/env";

/**
 * Resolve the signed-in user for a server component. Returns null when auth or
 * the database is not configured, so the caller can render an honest setup
 * message instead of pretending the user is authenticated.
 */
export async function getServerUser(): Promise<User | null> {
  if (!isDbConfigured() || !hasSessionSecret()) return null;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;
  const rows = await getDb().select().from(users).where(eq(users.id, session.userId)).limit(1);
  return rows[0] ?? null;
}
