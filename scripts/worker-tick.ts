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

/**
 * Emit a GitHub Actions workflow command so the value surfaces as an
 * annotation on the check run (readable via the API without log access).
 * No-op outside CI. Special characters are escaped per GitHub's rules.
 */
function annotate(level: "error" | "notice", message: string): void {
  if (process.env.GITHUB_ACTIONS !== "true") return;
  const escaped = message.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  console.log(`::${level}::${escaped}`);
}

/** Print a safe (no-secret) summary of the parsed connection URL. */
function reportTarget(url: string): string {
  try {
    const parsed = new URL(url);
    const summary =
      `target host=${parsed.hostname || "(empty)"} port=${parsed.port || "5432"} ` +
      `user=${parsed.username || "(empty)"} db=${parsed.pathname.replace(/^\//, "") || "(default)"}`;
    console.log(`[worker:tick] ${summary}`);
    return summary;
  } catch {
    const message =
      "DATABASE_URL is not a valid URL — the usual cause is an unencoded special character " +
      "in the password (?=%3F, *=%2A, @=%40, :=%3A, /=%2F).";
    console.error(`[worker:tick] ${message}`);
    return message;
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
  annotate("notice", `worker:tick ${reportTarget(databaseUrl)}`);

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
  const line = `worker:tick fatal: ${message}${code ? ` (code: ${code})` : ""}`;
   
  console.error(`[${line}]`);
  annotate("error", line);
  process.exit(1);
});
