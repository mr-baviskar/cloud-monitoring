import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, jsonError, jsonOk, parseBody, route } from "@/server/api";
import { verifyPassword } from "@/server/auth/password";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { loginSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A throwaway bcrypt hash used to keep response timing similar for unknown
 * emails (mitigates user-enumeration timing attacks). Generated once, lazily.
 */
let dummyHash: string | null = null;
async function getDummyHash(): Promise<string> {
  if (!dummyHash) {
    const bcrypt = await import("bcryptjs");
    dummyHash = bcrypt.hashSync("sentinel-timing-guard", 10);
  }
  return dummyHash;
}

export const POST = route(async (request: Request) => {
  // Tighter limit than registration to slow credential stuffing.
  const limit = rateLimit(clientKey(request, "login"), 20, 15 * 60_000);
  if (!limit.ok) {
    return jsonError(429, "Too many sign-in attempts. Please wait and try again.");
  }

  const db = getDb();
  const input = await parseBody(request, loginSchema);

  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${input.email}`)
    .limit(1);

  const user = rows[0];
  const passwordOk = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !passwordOk) {
    throw new ApiError(401, "Invalid email or password");
  }

  const token = await createSessionToken({ id: user.id, email: user.email });
  const response = jsonOk({
    user: { id: user.id, email: user.email, name: user.name },
  }) as NextResponse;
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
});
