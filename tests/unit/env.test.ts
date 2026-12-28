import { afterEach, describe, expect, it } from "vitest";

import { assertWorkerEnv } from "@/server/env";

const envKeys = ["DATABASE_URL", "SESSION_SECRET", "ENCRYPTION_KEY"] as const;
const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]]),
) as Record<(typeof envKeys)[number], string | undefined>;

afterEach(() => {
  for (const key of envKeys) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("assertWorkerEnv", () => {
  it("allows worker startup without notification encryption keys", () => {
    process.env.DATABASE_URL = "postgres://localhost/sentinel";
    delete process.env.SESSION_SECRET;
    delete process.env.ENCRYPTION_KEY;

    expect(assertWorkerEnv()).toEqual({
      databaseUrl: "postgres://localhost/sentinel",
    });
  });

  it("still requires a database URL", () => {
    delete process.env.DATABASE_URL;
    delete process.env.SESSION_SECRET;
    delete process.env.ENCRYPTION_KEY;

    expect(() => assertWorkerEnv()).toThrow("DATABASE_URL");
  });
});
