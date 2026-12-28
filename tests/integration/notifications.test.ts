import type { AddressInfo } from "node:net";
import http from "node:http";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { notificationEvents } from "../../src/server/db/schema";
import {
  createChannel,
  dispatchNotification,
  listChannels,
  recentDeliveries,
} from "../../src/server/notifications/service";
import { transportStatus } from "../../src/server/notifications/providers";
import { createTestDatabase, seedMonitor, seedUser, type TestDatabase } from "../helpers/db";

let ctx: TestDatabase;
let server: http.Server;
let port: number;
let received = 0;
let responseStatus = 200;
let responseBody = "ok";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    received += 1;
    // Drain the body so the socket closes cleanly.
    req.resume();
    req.on("end", () => {
      res.writeHead(responseStatus, { "Content-Type": "application/json" });
      res.end(responseBody);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(async () => {
  ctx = await createTestDatabase();
  received = 0;
  responseStatus = 200;
  responseBody = "ok";
});

afterEach(async () => {
  await ctx.close();
});

function webhookUrl() {
  return `http://127.0.0.1:${port}/webhook`;
}

describe("notification delivery (real HTTP to a controlled webhook)", () => {
  it("records a 'delivered' event only when the provider returns success", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Ops",
      enabled: true,
      config: { webhookUrl: webhookUrl() },
    });

    const results = await dispatchNotification(ctx.db, {
      userId: user.id,
      monitor,
      context: { eventType: "monitor_down", status: "Down", statusCode: 500, cause: "HTTP 500" },
      dedupeWindowHours: 1,
    });

    expect(results).toHaveLength(1);
    expect(results[0].ok).toBe(true);
    expect(received).toBe(1);

    const events = await ctx.db.select().from(notificationEvents);
    expect(events).toHaveLength(1);
    expect(events[0].deliveryStatus).toBe("delivered");
    expect(events[0].errorMessage).toBeNull();
  });

  it("suppresses a duplicate alert within the dedupe window", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await createChannel(ctx.db, user.id, {
      type: "slack",
      label: "Slack",
      enabled: true,
      config: { webhookUrl: webhookUrl() },
    });

    const params = {
      userId: user.id,
      monitor,
      context: { eventType: "monitor_down" as const, status: "Down" },
      dedupeWindowHours: 1,
    };
    await dispatchNotification(ctx.db, params);
    const second = await dispatchNotification(ctx.db, params);

    expect(second[0].skipped).toBe(true);
    expect(received).toBe(1); // only the first alert hit the webhook
    expect(await ctx.db.select().from(notificationEvents)).toHaveLength(1);
  });

  it("records a 'failed' event when the provider errors", async () => {
    responseStatus = 500;
    responseBody = JSON.stringify({ error: "boom" });
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Ops",
      enabled: true,
      config: { webhookUrl: webhookUrl() },
    });

    const results = await dispatchNotification(ctx.db, {
      userId: user.id,
      monitor,
      context: { eventType: "monitor_recovered", status: "Operational" },
      dedupeWindowHours: 1,
    });

    expect(results[0].ok).toBe(false);
    const events = await ctx.db.select().from(notificationEvents);
    expect(events).toHaveLength(1);
    expect(events[0].deliveryStatus).toBe("failed");
    expect(events[0].errorMessage).toContain("500");
  });

  it("reports email as unconfigured (never a false 'delivered')", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await createChannel(ctx.db, user.id, {
      type: "email",
      label: "Email alerts",
      enabled: true,
      config: { to: "ops@example.com" },
    });

    const results = await dispatchNotification(ctx.db, {
      userId: user.id,
      monitor,
      context: { eventType: "ssl_expiring", status: "Certificate expiring", daysRemaining: 5 },
      dedupeWindowHours: 0,
    });

    expect(results[0].ok).toBe(false);
    expect(results[0].message).toMatch(/not configured/i);
    const [event] = await ctx.db.select().from(notificationEvents);
    expect(event.deliveryStatus).toBe("failed");
  });

  it("skips disabled channels", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Off",
      enabled: false,
      config: { webhookUrl: webhookUrl() },
    });
    const results = await dispatchNotification(ctx.db, {
      userId: user.id,
      monitor,
      context: { eventType: "monitor_down" },
    });
    expect(results).toEqual([]);
    expect(received).toBe(0);
  });
});

describe("channel views and delivery history", () => {
  it("lists channels with a masked destination and no encrypted config", async () => {
    const user = await seedUser(ctx.db);
    await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Ops",
      enabled: true,
      config: { webhookUrl: webhookUrl() },
    });
    const [channel] = await listChannels(ctx.db, user.id);
    expect(channel.label).toBe("Ops");
    expect(channel.destination).toBe(`127.0.0.1:${port}`);
    expect(JSON.stringify(channel)).not.toContain("v1:");
  });

  it("returns recent deliveries for the user's channels", async () => {
    const user = await seedUser(ctx.db);
    const monitor = await seedMonitor(ctx.db, user.id);
    const channel = await createChannel(ctx.db, user.id, {
      type: "discord",
      label: "Ops",
      enabled: true,
      config: { webhookUrl: webhookUrl() },
    });
    await dispatchNotification(ctx.db, {
      userId: user.id,
      monitor,
      context: { eventType: "monitor_down" },
      dedupeWindowHours: 0,
    });
    const deliveries = await recentDeliveries(ctx.db, user.id);
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].channelId).toBe(channel.id);
    expect(deliveries[0].deliveryStatus).toBe("delivered");
  });
});

describe("transport status reflects environment configuration honestly", () => {
  it("reports every transport as unconfigured when no env is set", () => {
    const status = transportStatus();
    expect(status.email.configured).toBe(false);
    expect(status.discord.configured).toBe(false);
    expect(status.slack.configured).toBe(false);
  });
});
