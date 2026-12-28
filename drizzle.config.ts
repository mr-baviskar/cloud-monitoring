import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit configuration.
 *
 *   npm run db:generate   # create SQL migrations from src/server/db/schema.ts
 *   npm run db:migrate    # apply migrations to DATABASE_URL
 *   npm run db:push       # push schema directly (development only)
 */
export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  strict: true,
  verbose: true,
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgres://postgres:postgres@localhost:5432/sentinel",
  },
});
