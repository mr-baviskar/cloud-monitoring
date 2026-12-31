import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";

import type { Db } from "@/server/db/client";
import { users, type User } from "@/server/db/schema";
import { env, hasSessionSecret } from "@/server/env";

export const SESSION_COOKIE = "sentinel_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function secretKey(): Uint8Array {
  if (!hasSessionSecret()) {
    throw new Error(
      "Authentication is not configured: set SESSION_SECRET (min 16 chars) in your environment.",
    );
  }
  return new TextEncoder().encode(env.sessionSecret);
}

export interface SessionPayload {
  userId: string;
  email: string;
}

/** Sign a short-lived session JWT for a user. */
export async function createSessionToken(user: Pick<User, "id" | "email">): Promise<string> {
  return new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Verify a session JWT, returning the payload or null when invalid/expired. */
export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || typeof payload.email !== "string") return null;
    return { userId: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.isProduction,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

/** Read and verify the session cookie from a request, returning the payload. */
export async function getSessionFromRequest(request: Request): Promise<SessionPayload | null> {
  if (!hasSessionSecret()) return null;
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const match = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(SESSION_COOKIE.length + 1));
  return verifySessionToken(token);
}

/** Resolve the authenticated user for a request, or null. */
export async function getCurrentUser(db: Db, request: Request): Promise<User | null> {
  const session = await getSessionFromRequest(request);
  if (!session) return null;
  const rows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  return rows[0] ?? null;
}

export { SESSION_TTL_SECONDS };
