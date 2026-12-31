import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, jsonError, jsonOk, parseBody, route } from "@/server/api";
import { hashPassword, validatePassword } from "@/server/auth/password";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { registerSchema } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  const limit = rateLimit(clientKey(request, "register"), 10, 60 * 60_000);
  if (!limit.ok) {
    return jsonError(429, "Too many sign-up attempts. Please try again later.");
  }

  const db = getDb();
  const input = await parseBody(request, registerSchema);

  const passwordError = validatePassword(input.password);
  if (passwordError) throw new ApiError(400, passwordError);

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${input.email}`)
    .limit(1);
  if (existing.length > 0) throw new ApiError(409, "An account with that email already exists");

  const passwordHash = await hashPassword(input.password);
  const inserted = await db
    .insert(users)
    .values({ email: input.email, name: input.name, passwordHash })
    .returning({ id: users.id, email: users.email, name: users.name });

  const user = inserted[0];
  const token = await createSessionToken({ id: user.id, email: user.email });
  const response = jsonOk({ user }, { status: 201 }) as NextResponse;
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
});
