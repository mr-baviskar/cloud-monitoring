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

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required to run migrations (see .env.example).");
  }
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => undefined });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
     
    console.log("[migrate] migrations applied successfully");
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error) => {
   
  console.error("[migrate] failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
