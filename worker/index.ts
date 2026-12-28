/**
 * Sentinel monitoring worker — an independent, long-running Node process.
 *
 * It is intentionally decoupled from the Next.js frontend (which may be
 * deployed to Vercel as ephemeral serverless functions). Run it on any
 * always-on host: Docker, a VM, Fly.io, Render, AWS ECS/EC2.
 *
 *   npm run worker        # tsx worker/index.ts (development)
 *   node dist/worker/index.js  (production, after `npm run build:worker`)
 */
import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "@/server/db/schema";
import { assertWorkerEnv, env } from "@/server/env";
import { MonitorWorker } from "./scheduler";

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

  const worker = new MonitorWorker(db);

  const shutdown = async (signal: string) => {
     
    console.log(`[worker] received ${signal}, shutting down gracefully…`);
    await worker.stop();
    await client.end({ timeout: 5 });
     
    console.log("[worker] stopped");
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
     
    console.error("[worker] unhandled rejection:", reason);
  });

  await worker.start();
}

main().catch((error) => {
   
  console.error("[worker] fatal:", error instanceof Error ? error.message : error);
  process.exit(1);
});
