import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { betterAuth } from "better-auth";
import { verifyPassword } from "better-auth/crypto";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import {
  account,
  activityLog,
  handoff,
  handoffItem,
  membership,
  notification,
  user,
  workspace,
} from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import { buildAuthOptions } from "@/lib/auth";
import {
  assertDemoSeedAllowed,
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  DEMO_WORKSPACE,
  seedDemo,
} from "./demo-seed";

const NOW = new Date("2026-03-10T12:00:00.000Z");

let client: PGlite;
let db: Database;

beforeAll(async () => {
  client = new PGlite("memory://");
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  db = pgliteDb as unknown as Database;
});

afterAll(async () => {
  await client.close();
});

describe("assertDemoSeedAllowed", () => {
  it("allows local PGlite when DATABASE_URL is unset or empty", () => {
    expect(() => assertDemoSeedAllowed({})).not.toThrow();
    expect(() => assertDemoSeedAllowed({ DATABASE_URL: "" })).not.toThrow();
    expect(() => assertDemoSeedAllowed({ DATABASE_URL: "   " })).not.toThrow();
  });

  it("refuses a configured DATABASE_URL unless ALLOW_SEED=1", () => {
    expect(() =>
      assertDemoSeedAllowed({ DATABASE_URL: "postgres://example/db" }),
    ).toThrow(/Refusing to seed/);
    expect(() =>
      assertDemoSeedAllowed({
        DATABASE_URL: "postgres://example/db",
        ALLOW_SEED: "0",
      }),
    ).toThrow(/Refusing to seed/);
    expect(() =>
      assertDemoSeedAllowed({
        DATABASE_URL: "postgres://example/db",
        ALLOW_SEED: "1",
      }),
    ).not.toThrow();
  });
});

describe("seedDemo", () => {
  it("creates the documented demo workspace, accounts, handoffs, and history", async () => {
    const summary = await seedDemo(db, { now: NOW });

    expect(summary.workspace).toEqual(DEMO_WORKSPACE);
    expect(summary.password).toBe(DEMO_PASSWORD);
    expect(summary.accounts).toEqual([
      { name: "Maya Chen", email: "maya@bluebird.demo", role: "owner" },
      { name: "Sam Rivera", email: "sam@bluebird.demo", role: "member" },
    ]);
    expect(summary.counts).toEqual({
      members: 2,
      handoffs: 2,
      items: 6,
      activity: 13,
      notifications: 3,
    });

    // Users + credential rows that Better Auth can verify.
    const users = await db.select().from(user).orderBy(asc(user.email));
    expect(users.map((row) => row.email)).toEqual([
      "maya@bluebird.demo",
      "sam@bluebird.demo",
    ]);
    const credentials = await db
      .select()
      .from(account)
      .where(eq(account.providerId, "credential"));
    expect(credentials).toHaveLength(2);
    for (const credential of credentials) {
      const matches = await verifyPassword({
        hash: credential.password ?? "",
        password: DEMO_PASSWORD,
      });
      expect(matches).toBe(true);
    }

    // Workspace + memberships.
    const [seededWorkspace] = await db
      .select()
      .from(workspace)
      .where(eq(workspace.id, DEMO_WORKSPACE.id));
    expect(seededWorkspace).toMatchObject({
      name: "Bluebird Cafe — Downtown",
      slug: "bluebird-cafe-downtown",
      createdById: "demo-user-maya",
    });
    const members = await db
      .select()
      .from(membership)
      .where(eq(membership.workspaceId, DEMO_WORKSPACE.id));
    expect(members).toHaveLength(2);
    expect(
      Object.fromEntries(members.map((row) => [row.userId, row.role])),
    ).toEqual({ "demo-user-maya": "owner", "demo-user-sam": "member" });

    // Two handoffs: #1 completed, #2 active.
    const handoffs = await db
      .select()
      .from(handoff)
      .orderBy(asc(handoff.sequence));
    expect(handoffs).toHaveLength(2);
    expect(handoffs[0]).toMatchObject({
      sequence: 1,
      shiftLabel: "Evening → Morning",
      status: "completed",
      createdById: "demo-user-maya",
      completedById: "demo-user-maya",
    });
    expect(handoffs[1]).toMatchObject({
      sequence: 2,
      shiftLabel: "Morning → Evening",
      status: "active",
      createdById: "demo-user-maya",
    });

    const firstItems = await db
      .select()
      .from(handoffItem)
      .where(eq(handoffItem.handoffId, handoffs[0]!.id))
      .orderBy(asc(handoffItem.createdAt));
    expect(firstItems.map((item) => [item.title, item.status])).toEqual([
      ["Fridge reading 9°C", "resolved"],
      ["Pastry delivery short two trays", "carried_forward"],
      ["Blender blade cracked", "carried_forward"],
    ]);
    const [fridge, pastry, blender] = firstItems as [
      (typeof firstItems)[number],
      (typeof firstItems)[number],
      (typeof firstItems)[number],
    ];
    expect(fridge.resolvedById).toBe("demo-user-sam");
    expect(fridge.resolvedAt).toBeInstanceOf(Date);
    expect(pastry.acknowledgedById).toBe("demo-user-sam");
    expect(blender.acknowledgedById).toBeNull();

    const secondItems = await db
      .select()
      .from(handoffItem)
      .where(eq(handoffItem.handoffId, handoffs[1]!.id))
      .orderBy(asc(handoffItem.createdAt));
    expect(secondItems.map((item) => [item.title, item.status])).toEqual([
      ["Pastry delivery short two trays", "acknowledged"],
      ["Blender blade cracked", "open"],
      ["Morning till counted and dropped", "resolved"],
    ]);
    const [pastryCopy, blenderCopy, till] = secondItems as [
      (typeof secondItems)[number],
      (typeof secondItems)[number],
      (typeof secondItems)[number],
    ];
    expect(pastryCopy.carriedFromItemId).toBe(pastry.id);
    expect(blenderCopy.carriedFromItemId).toBe(blender.id);
    expect(till.resolvedById).toBe("demo-user-sam");
    expect(pastryCopy.acknowledgedById).toBe("demo-user-sam");

    // Activity feed is strictly ordered and covers the whole story.
    const activity = await db
      .select()
      .from(activityLog)
      .orderBy(asc(activityLog.createdAt));
    expect(activity).toHaveLength(13);
    expect(activity.map((entry) => entry.action)).toEqual([
      ACTIVITY_ACTIONS.workspaceCreated,
      ACTIVITY_ACTIONS.memberInvited,
      ACTIVITY_ACTIONS.memberJoined,
      ACTIVITY_ACTIONS.handoffCreated,
      ACTIVITY_ACTIONS.itemAcknowledged,
      ACTIVITY_ACTIONS.itemResolved,
      ACTIVITY_ACTIONS.itemCarriedForward,
      ACTIVITY_ACTIONS.itemCarriedForward,
      ACTIVITY_ACTIONS.handoffCompleted,
      ACTIVITY_ACTIONS.handoffCreated,
      ACTIVITY_ACTIONS.itemAcknowledged,
      ACTIVITY_ACTIONS.itemCreated,
      ACTIVITY_ACTIONS.itemResolved,
    ]);
    for (let index = 1; index < activity.length; index += 1) {
      expect(activity[index]!.createdAt.getTime()).toBeGreaterThan(
        activity[index - 1]!.createdAt.getTime(),
      );
    }
    // All timestamps are anchored in the past relative to the supplied now.
    expect(activity[0]!.createdAt.getTime()).toBeLessThan(NOW.getTime());
    expect(activity.at(-1)!.createdAt.getTime()).toBeLessThan(NOW.getTime());

    // Unread notifications for Maya, all triggered by Sam.
    const notifications = await db
      .select()
      .from(notification)
      .orderBy(asc(notification.createdAt));
    expect(notifications).toHaveLength(3);
    expect(
      notifications.map((row) => [row.userId, row.actorId, row.type, row.readAt]),
    ).toEqual([
      ["demo-user-maya", "demo-user-sam", "item.acknowledged", null],
      ["demo-user-maya", "demo-user-sam", "item.resolved", null],
      ["demo-user-maya", "demo-user-sam", "item.acknowledged", null],
    ]);
  });

  it("lets Better Auth sign in with the documented demo credentials", async () => {
    const baseURL = "http://localhost:3000";
    const auth = betterAuth({
      ...buildAuthOptions(db),
      baseURL,
      rateLimit: { enabled: false },
    });

    for (const demo of DEMO_ACCOUNTS) {
      const response = await auth.handler(
        new Request(`${baseURL}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: baseURL,
          },
          body: JSON.stringify({
            email: demo.email,
            password: DEMO_PASSWORD,
          }),
        }),
      );
      expect(response.status, demo.email).toBe(200);
      const body = (await response.json()) as {
        user?: { email?: string; name?: string };
      };
      expect(body.user).toMatchObject({ email: demo.email, name: demo.name });
      expect(response.headers.get("set-cookie")).toContain(
        "better-auth.session_token",
      );
    }
  });

  it("is idempotent: re-running resets the same demo without duplicates", async () => {
    await seedDemo(db, { now: NOW });

    const userRows = await db.select().from(user);
    expect(userRows).toHaveLength(DEMO_ACCOUNTS.length);
    expect(await db.select().from(workspace)).toHaveLength(1);
    expect(await db.select().from(handoff)).toHaveLength(2);
    expect(await db.select().from(handoffItem)).toHaveLength(6);
    expect(await db.select().from(activityLog)).toHaveLength(13);
    expect(await db.select().from(notification)).toHaveLength(3);
  });
});
