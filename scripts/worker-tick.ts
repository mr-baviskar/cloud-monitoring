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

async function main(): Promise<void> {
  const { databaseUrl } = assertWorkerEnv();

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
   
  console.error("[worker:tick] fatal:", error instanceof Error ? error.message : error);
  process.exit(1);
});
