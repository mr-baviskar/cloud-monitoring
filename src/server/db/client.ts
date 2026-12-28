import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/server/env";
import * as schema from "@/server/db/schema";

/**
 * A single, process-wide Drizzle database handle.
 *
 * The production driver is `postgres` (postgres.js) against PostgreSQL or
 * Supabase. Tests inject an in-process PGlite database via {@link setDb}, which
 * speaks the same PostgreSQL dialect, so queries are exercised for real.
 */
export type Db = PostgresJsDatabase<typeof schema>;

/** Thrown when a database-backed route is hit without a configured database. */
export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Database is not configured. Set DATABASE_URL (see .env.example) to enable persistent monitoring.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

let instance: Db | null = null;

export function getDb(): Db {
  if (instance) return instance;
  const url = env.databaseUrl;
  if (!url) throw new DatabaseNotConfiguredError();
  const client = postgres(url, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    // Required for connection poolers (Supabase/pgBouncer) in transaction mode.
    prepare: false,
    onnotice: () => undefined,
  });
  instance = drizzlePg(client, { schema });
  return instance;
}

/** True when a database is available (real env or a test-injected instance). */
export function isDbConfigured(): boolean {
  return instance !== null || Boolean(env.databaseUrl);
}

/** Inject a database handle — used by the integration tests (PGlite). */
export function setDb(db: Db | null): void {
  instance = db;
}

export { schema };
export * from "@/server/db/schema";
