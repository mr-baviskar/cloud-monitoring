/**
 * Apply Drizzle SQL migrations to the database at DATABASE_URL.
 *
 *   npm run db:migrate
 *
 * Safe to run repeatedly — Drizzle tracks applied migrations in
 * `drizzle.__drizzle_migrations`.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Print a safe (no-secret) summary of the parsed connection URL. */
function reportTarget(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid URL. The usual cause is an unencoded special " +
        "character in the password — percent-encode it (?=%3F, *=%2A, @=%40, :=%3A, /=%2F).",
    );
  }
  const host = parsed.hostname || "(empty)";
  console.log(
    `[migrate] target host=${host} port=${parsed.port || "5432"} ` +
      `user=${parsed.username || "(empty)"} db=${parsed.pathname.replace(/^\//, "") || "(default)"}`,
  );
}

/** Unwrap Drizzle/`postgres` wrapper errors to surface the real cause + code. */
function rootCause(error: unknown): { message: string; code?: string } {
  let current: unknown = error;
  for (let i = 0; i < 5 && current; i += 1) {
    const next = (current as { cause?: unknown }).cause;
    if (!next) break;
    current = next;
  }
  const err = current as { message?: string; code?: string };
  return { message: err?.message ?? String(current), code: err?.code };
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required to run migrations (see .env.example).");
  }
  reportTarget(url);
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => undefined });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });

    console.log("[migrate] migrations applied successfully");
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error) => {
  const { message, code } = rootCause(error);
   
  console.error(`[migrate] failed: ${message}${code ? ` (code: ${code})` : ""}`);
  process.exit(1);
});
