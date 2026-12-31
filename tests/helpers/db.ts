import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import { setDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";

export interface TestDatabase {
  client: PGlite;
  db: Db;
  close: () => Promise<void>;
}

/**
 * Spin up an in-process PostgreSQL (PGlite) instance, apply the real Drizzle
 * migrations, and register it as the app's database. This exercises the genuine
 * PostgreSQL dialect — window functions, `percentile_cont`, partial unique
 * indexes and all — without a network database.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const raw = drizzle(client, { schema });
  await migrate(raw, { migrationsFolder: "drizzle" });
  const db = raw as unknown as Db;
  setDb(db);
  return {
    client,
    db,
    close: async () => {
      setDb(null);
      await client.close();
    },
  };
}

/** Seed a user directly (bypassing the API) for tests that need one quickly. */
export async function seedUser(
  db: Db,
  overrides: Partial<typeof schema.users.$inferInsert> = {},
) {
  const inserted = await db
    .insert(schema.users)
    .values({
      email: overrides.email ?? `user-${Math.random().toString(36).slice(2)}@example.com`,
      name: overrides.name ?? "Test User",
      passwordHash: overrides.passwordHash ?? "$2b$10$abcdefghijklmnopqrstuv",
    })
    .returning();
  return inserted[0];
}

/** Seed a monitor for a user. */
export async function seedMonitor(
  db: Db,
  userId: string,
  overrides: Partial<typeof schema.monitors.$inferInsert> = {},
) {
  const inserted = await db
    .insert(schema.monitors)
    .values({
      userId,
      name: overrides.name ?? "Example",
      targetUrl: overrides.targetUrl ?? "https://example.com/",
      ...overrides,
    })
    .returning();
  return inserted[0];
}
