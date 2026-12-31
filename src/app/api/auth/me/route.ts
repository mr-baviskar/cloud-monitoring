import { jsonOk, route } from "@/server/api";
import { getCurrentUser } from "@/server/auth/session";
import { getDb, isDbConfigured } from "@/server/db/client";
import { hasSessionSecret } from "@/server/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Current session user (or null). Never exposes password hashes. */
export const GET = route(async (request: Request) => {
  if (!isDbConfigured() || !hasSessionSecret()) {
    return jsonOk({ user: null, authConfigured: false });
  }
  const user = await getCurrentUser(getDb(), request);
  return jsonOk({
    user: user ? { id: user.id, email: user.email, name: user.name } : null,
    authConfigured: true,
  });
});
