/**
 * One-shot worker tick — performs a single scheduling pass and exits.
 *
 *   npm run worker:tick
 *
 * Intended for cron-style hosts where no long-running process is available
 * (for example a GitHub Actions scheduled workflow). It reuses the exact same
 * logic as the continuous worker: every *due* monitor is derived from the
 * database (so nothing is missed or double-run across ticks) and checks are
 * bounded by the shared concurrency semaphore.
 */
import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "@/server/db/schema";
import { assertWorkerEnv, env } from "@/server/env";
import { MonitorWorker } from "../worker/scheduler";

/** Print a safe (no-secret) summary of the parsed connection URL. */
function reportTarget(url: string): void {
  try {
    const parsed = new URL(url);
    console.log(
      `[worker:tick] target host=${parsed.hostname || "(empty)"} port=${parsed.port || "5432"} ` +
        `user=${parsed.username || "(empty)"} db=${parsed.pathname.replace(/^\//, "") || "(default)"}`,
    );
  } catch {
    console.error(
      "[worker:tick] DATABASE_URL is not a valid URL — the usual cause is an unencoded " +
        "special character in the password (?=%3F, *=%2A, @=%40, :=%3A, /=%2F).",
    );
  }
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
  const { databaseUrl } = assertWorkerEnv();
  reportTarget(databaseUrl);

  const client = postgres(databaseUrl, {
    max: Math.max(4, env.workerConcurrency + 2),
    idle_timeout: 30,
    connect_timeout: 15,
    prepare: false,
    onnotice: () => undefined,
  });
  const db = drizzle(client, { schema });

  try {
    const worker = new MonitorWorker(db);
    const ran = await worker.runOnce();
     
    console.log(`[worker:tick] completed ${ran} due check(s) (region=${env.workerRegion})`);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error) => {
  const { message, code } = rootCause(error);
   
  console.error(`[worker:tick] fatal: ${message}${code ? ` (code: ${code})` : ""}`);
  process.exit(1);
});
