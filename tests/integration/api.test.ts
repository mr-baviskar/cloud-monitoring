import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { GET as analyticsGet } from "@/app/api/analytics/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as incidentsGet } from "@/app/api/incidents/route";
import { POST as monitorCheckPost } from "@/app/api/monitors/[id]/check/route";
import { GET as monitorChecksGet } from "@/app/api/monitors/[id]/checks/route";
import { POST as maintenancePost } from "@/app/api/monitors/[id]/maintenance/route";
import {
  DELETE as monitorDelete,
  GET as monitorGet,
  PATCH as monitorPatch,
} from "@/app/api/monitors/[id]/route";
import { GET as monitorsGet, POST as monitorsPost } from "@/app/api/monitors/route";
import { monitors } from "@/server/db/schema";
import { resetRateLimits } from "@/server/rate-limit";
import { createTestDatabase, type TestDatabase } from "../helpers/db";

const BASE = "http://localhost:3000";
let ctx: TestDatabase;

beforeEach(async () => {
  resetRateLimits();
  ctx = await createTestDatabase();
});

afterEach(async () => {
  await ctx.close();
});

interface ReqInit {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
}

function req(path: string, init: ReqInit = {}): Request {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  return new Request(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

async function register(email: string, password = "supersecret1"): Promise<string> {
  const res = await registerPost(
    req("/api/auth/register", { method: "POST", body: { email, name: "Tester", password } }),
  );
  expect(res.status).toBe(201);
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  return setCookie!.split(";")[0];
}

async function createMonitor(
  cookie: string,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; name: string; status: string }> {
  const res = await monitorsPost(
    req("/api/monitors", {
      method: "POST",
      cookie,
      body: { name: "Example", targetUrl: "https://example.com/", ...overrides },
    }),
  );
  expect(res.status).toBe(201);
  const { monitor } = (await res.json()) as {
    monitor: { id: string; name: string; status: string };
  };
  return monitor;
}

describe("authentication API", () => {
  it("rejects unauthenticated access to monitors", async () => {
    const res = await monitorsGet(req("/api/monitors"));
    expect(res.status).toBe(401);
  });

  it("registers a user, sets a session cookie and returns them from /me", async () => {
    const cookie = await register("user@example.com");
    const res = await meGet(req("/api/auth/me", { cookie }));
    const body = (await res.json()) as { user: { email: string } | null; authConfigured: boolean };
    expect(body.authConfigured).toBe(true);
    expect(body.user?.email).toBe("user@example.com");
  });

  it("blocks duplicate registration and wrong passwords", async () => {
    await register("dupe@example.com");
    const dupe = await registerPost(
      req("/api/auth/register", {
        method: "POST",
        body: { email: "dupe@example.com", name: "x", password: "supersecret1" },
      }),
    );
    expect(dupe.status).toBe(409);

    const badLogin = await loginPost(
      req("/api/auth/login", {
        method: "POST",
        body: { email: "dupe@example.com", password: "wrong-password" },
      }),
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await loginPost(
      req("/api/auth/login", {
        method: "POST",
        body: { email: "dupe@example.com", password: "supersecret1" },
      }),
    );
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.headers.get("set-cookie")).toContain("sentinel_session");
  });

  it("rejects an invalid registration body with 400", async () => {
    const res = await registerPost(
      req("/api/auth/register", { method: "POST", body: { email: "nope", name: "", password: "short" } }),
    );
    expect(res.status).toBe(400);
  });
});

describe("monitors API", () => {
  it("creates a monitor that starts in a pending state", async () => {
    const cookie = await register("owner@example.com");
    const monitor = await createMonitor(cookie, { name: "My site" });
    expect(monitor.name).toBe("My site");
    expect(monitor.status).toBe("pending");

    const listRes = await monitorsGet(req("/api/monitors", { cookie }));
    const list = (await listRes.json()) as { monitors: unknown[] };
    expect(list.monitors).toHaveLength(1);
  });

  it("rejects SSRF-unsafe and invalid target URLs at creation time", async () => {
    const cookie = await register("ssrf@example.com");
    for (const targetUrl of [
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1/",
      "ftp://example.com/",
      "not-a-url",
    ]) {
      const res = await monitorsPost(
        req("/api/monitors", { method: "POST", cookie, body: { name: "x", targetUrl } }),
      );
      expect(res.status, targetUrl).toBe(400);
    }
  });

  it("loads a monitor with summary and incidents", async () => {
    const cookie = await register("detail@example.com");
    const monitor = await createMonitor(cookie);
    const res = await monitorGet(req(`/api/monitors/${monitor.id}`, { cookie }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      monitor: { id: string };
      summary: { total: number };
      incidents: unknown[];
    };
    expect(body.monitor.id).toBe(monitor.id);
    expect(body.summary.total).toBe(0);
    expect(body.incidents).toEqual([]);
  });

  it("updates and then deletes a monitor", async () => {
    const cookie = await register("edit@example.com");
    const monitor = await createMonitor(cookie);

    const patchRes = await monitorPatch(
      req(`/api/monitors/${monitor.id}`, {
        method: "PATCH",
        cookie,
        body: { name: "Renamed", enabled: false },
      }),
      { params: Promise.resolve({ id: monitor.id }) },
    );
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { monitor: { name: string; status: string } };
    expect(patched.monitor.name).toBe("Renamed");
    expect(patched.monitor.status).toBe("paused");

    const delRes = await monitorDelete(req(`/api/monitors/${monitor.id}`, { method: "DELETE", cookie }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(delRes.status).toBe(200);

    const gone = await monitorGet(req(`/api/monitors/${monitor.id}`, { cookie }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(gone.status).toBe(404);
  });

  it("never exposes another user's monitor (404, not 403)", async () => {
    const alice = await register("alice@example.com");
    const bob = await register("bob@example.com");
    const monitor = await createMonitor(alice);
    const res = await monitorGet(req(`/api/monitors/${monitor.id}`, { cookie: bob }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(res.status).toBe(404);
  });

  it("validates the monitor id path parameter", async () => {
    const cookie = await register("uuid@example.com");
    const res = await monitorGet(req("/api/monitors/not-a-uuid", { cookie }), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("checks, incidents, maintenance and analytics", () => {
  it("returns paginated (empty) check history and known ranges", async () => {
    const cookie = await register("checks@example.com");
    const monitor = await createMonitor(cookie);
    const res = await monitorChecksGet(req(`/api/monitors/${monitor.id}/checks`, { cookie }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      checks: unknown[];
      pagination: { supportedRanges: string[] };
    };
    expect(body.checks).toEqual([]);
    expect(body.pagination.supportedRanges).toContain("24h");
  });

  it("declares a maintenance window", async () => {
    const cookie = await register("maint@example.com");
    const monitor = await createMonitor(cookie);
    const res = await maintenancePost(
      req(`/api/monitors/${monitor.id}/maintenance`, {
        method: "POST",
        cookie,
        body: {
          monitorId: monitor.id,
          startTime: new Date(Date.now() + 3_600_000).toISOString(),
          endTime: new Date(Date.now() + 7_200_000).toISOString(),
          description: "planned deploy",
        },
      }),
      { params: Promise.resolve({ id: monitor.id }) },
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { window: { description: string } };
    expect(body.window.description).toBe("planned deploy");
  });

  it("lists incidents (empty) for a new user", async () => {
    const cookie = await register("inc@example.com");
    const res = await incidentsGet(req("/api/incidents", { cookie }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { incidents: unknown[] };
    expect(body.incidents).toEqual([]);
  });

  it("returns honest empty analytics for a user with no data", async () => {
    const cookie = await register("analytics@example.com");
    await createMonitor(cookie);
    const res = await analyticsGet(req("/api/analytics?range=24h", { cookie }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      overview: { total: number; pending: number; avgResponseMs: number | null };
      latency: { samples: number };
      series: unknown[];
      distribution: { up: number };
    };
    expect(body.overview.total).toBe(1);
    expect(body.overview.pending).toBe(1);
    expect(body.overview.avgResponseMs).toBeNull();
    expect(body.latency.samples).toBe(0);
    expect(body.series).toEqual([]);
    expect(body.distribution.up).toBe(0);
  });

  it("runs a real manual check that records a genuine failure for a blocked target", async () => {
    const cookie = await register("manual@example.com");
    // Create a monitor pointed at a loopback address directly in the DB
    // (creation via the API would reject it — that is the SSRF guard working).
    const monitor = await createMonitor(cookie);
    await ctx.db
      .update(monitors)
      .set({ targetUrl: "http://127.0.0.1:9/" })
      .where(eq(monitors.id, monitor.id));

    const res = await monitorCheckPost(req(`/api/monitors/${monitor.id}/check`, { method: "POST", cookie }), {
      params: Promise.resolve({ id: monitor.id }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; check: { statusCode: number | null } };
    expect(body.status).toBe("down");
    expect(body.check.statusCode).toBeNull();
  });
});
