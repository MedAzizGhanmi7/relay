import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { handoffItem, membership, notification, user } from "@/db/schema";
import { createHandoff } from "./handoffs";
import {
  acknowledgeItem,
  reopenItem,
  resolveItem,
} from "./handoff-items";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
} from "./notifications";
import { createWorkspaceForUser } from "./workspaces";

let client: PGlite;
let db: Database;

const OWNER_ID = "user-owner";
const MEMBER_ID = "user-member";
const OTHER_ID = "user-other";

beforeAll(async () => {
  client = new PGlite("memory://");
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  db = pgliteDb as unknown as Database;

  await db.insert(user).values([
    { id: OWNER_ID, name: "Alex Morgan", email: "alex@example.com" },
    { id: MEMBER_ID, name: "Jordan Lee", email: "jordan@example.com" },
    { id: OTHER_ID, name: "Riley Chen", email: "riley@example.com" },
  ]);
});

afterAll(async () => {
  await client.close();
});

async function setupWorkspace(
  name: string,
  members: { userId: string; role: "owner" | "member" }[] = [
    { userId: MEMBER_ID, role: "member" },
  ],
) {
  const created = await createWorkspaceForUser(OWNER_ID, name, db);
  if (members.length > 0) {
    await db.insert(membership).values(
      members.map((member) => ({
        workspaceId: created.id,
        userId: member.userId,
        role: member.role,
      })),
    );
  }
  return created;
}

async function itemsFor(handoffId: string) {
  return db
    .select()
    .from(handoffItem)
    .where(eq(handoffItem.handoffId, handoffId))
    .orderBy(asc(handoffItem.createdAt), asc(handoffItem.id));
}

async function notificationsFor(workspaceId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.workspaceId, workspaceId));
}

async function notificationsForHandoff(handoffId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.handoffId, handoffId));
}

describe("item action notifications", () => {
  it("notifies the item author when someone else acknowledges, resolves, or reopens, and never self-notifies", async () => {
    const ws = await setupWorkspace("Lifecycle Notifications Lab");
    const created = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Evening → Morning",
        items: [{ title: "Fridge reading 9°C", priority: "urgent" }],
      },
      db,
    );
    const [item] = await itemsFor(created.id);

    await resolveItem(MEMBER_ID, item!.id, db);
    await reopenItem(MEMBER_ID, item!.id, db);
    await acknowledgeItem(MEMBER_ID, item!.id, db);

    // The author acting on their own item writes no notifications.
    await resolveItem(OWNER_ID, item!.id, db);
    await reopenItem(OWNER_ID, item!.id, db);
    await acknowledgeItem(OWNER_ID, item!.id, db);

    const rows = await notificationsFor(ws.id);
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.userId === OWNER_ID)).toBe(true);
    expect(rows.every((row) => row.actorId === MEMBER_ID)).toBe(true);
    expect(rows.every((row) => row.workspaceId === ws.id)).toBe(true);
    expect(rows.every((row) => row.handoffId === created.id)).toBe(true);
    expect(rows.every((row) => row.itemId === item!.id)).toBe(true);
    expect(rows.every((row) => row.readAt === null)).toBe(true);
    expect(rows.map((row) => row.type).sort()).toEqual([
      "item.acknowledged",
      "item.reopened",
      "item.resolved",
    ]);

    expect(await getUnreadNotificationCount(OWNER_ID, ws.id, db)).toBe(3);
    expect(await getUnreadNotificationCount(MEMBER_ID, ws.id, db)).toBe(0);
  });
});

describe("carry-forward notifications", () => {
  it("notifies the original author once per carried item per new handoff, walking the origin chain and skipping self-carry", async () => {
    const ws = await setupWorkspace("Carry Notifications Lab", [
      { userId: MEMBER_ID, role: "member" },
      { userId: OTHER_ID, role: "member" },
    ]);

    const first = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Evening → Morning",
        items: [{ title: "Fridge reading 9°C" }, { title: "Pastry case low" }],
      },
      db,
    );

    // Member carries both owner-authored items into a new handoff.
    const second = await createHandoff(
      MEMBER_ID,
      ws.id,
      {
        title: "Morning → Evening",
        items: [{ title: "Fresh batch prep" }],
      },
      db,
    );
    const secondItems = await itemsFor(second.id);
    const secondCarried = secondItems.filter((item) => item.carriedFromItemId);
    expect(secondCarried).toHaveLength(2);

    const secondNotifications = await notificationsForHandoff(second.id);
    expect(secondNotifications).toHaveLength(2);
    expect(secondNotifications.every((row) => row.userId === OWNER_ID)).toBe(
      true,
    );
    expect(secondNotifications.every((row) => row.actorId === MEMBER_ID)).toBe(
      true,
    );
    expect(secondNotifications.every((row) => row.type === "item.carried")).toBe(
      true,
    );
    expect(new Set(secondNotifications.map((row) => row.itemId))).toEqual(
      new Set(secondCarried.map((item) => item.id)),
    );

    // Another teammate carries the copies forward: the origin walk still
    // credits the original authors, not the previous copier.
    const third = await createHandoff(
      OTHER_ID,
      ws.id,
      {
        title: "Evening → Close",
        items: [{ title: "Closing checklist" }],
      },
      db,
    );
    const thirdItems = await itemsFor(third.id);
    const thirdCarried = thirdItems.filter((item) => item.carriedFromItemId);
    expect(thirdCarried).toHaveLength(3);

    const thirdNotifications = await notificationsForHandoff(third.id);
    expect(thirdNotifications).toHaveLength(3);
    const thirdForOwner = thirdNotifications.filter(
      (row) => row.userId === OWNER_ID,
    );
    const thirdForMember = thirdNotifications.filter(
      (row) => row.userId === MEMBER_ID,
    );
    expect(thirdForOwner).toHaveLength(2);
    expect(thirdForMember).toHaveLength(1);
    expect(thirdNotifications.every((row) => row.actorId === OTHER_ID)).toBe(
      true,
    );
    expect(thirdNotifications.every((row) => row.type === "item.carried")).toBe(
      true,
    );
    expect(new Set(thirdForOwner.map((row) => row.itemId))).toEqual(
      new Set(
        thirdCarried
          .filter((item) => ["Fridge reading 9°C", "Pastry case low"].includes(item.title))
          .map((item) => item.id),
      ),
    );
    expect(new Set(thirdForMember.map((row) => row.itemId))).toEqual(
      new Set(
        thirdCarried
          .filter((item) => item.title === "Fresh batch prep")
          .map((item) => item.id),
      ),
    );

    // The owner carries forward their own and the member's original work:
    // self-carry for their own items is silent, but the member is still
    // notified about their original item.
    const fourth = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Close → Open",
        items: [{ title: "Opening checklist" }],
      },
      db,
    );
    const fourthNotifications = await notificationsForHandoff(fourth.id);
    expect(fourthNotifications).toHaveLength(2);
    expect(fourthNotifications.map((row) => row.userId).sort()).toEqual(
      [MEMBER_ID, OTHER_ID].sort(),
    );
    expect(fourthNotifications.every((row) => row.actorId === OWNER_ID)).toBe(
      true,
    );
    expect(fourthNotifications.every((row) => row.type === "item.carried")).toBe(
      true,
    );

    // Totals: owner 2 (second) + 2 (third) = 4; member 1 (third) + 1 (fourth);
    // other 1 (their own "Closing checklist" carried by the owner).
    expect(await getUnreadNotificationCount(OWNER_ID, ws.id, db)).toBe(4);
    expect(await getUnreadNotificationCount(MEMBER_ID, ws.id, db)).toBe(2);
    expect(await getUnreadNotificationCount(OTHER_ID, ws.id, db)).toBe(1);
    expect(await notificationsFor(first.id)).toHaveLength(0);
  });
});

describe("listing and marking notifications read", () => {
  it("lists joined details, marks only the caller's workspace rows read, and isolates users and workspaces", async () => {
    const ws1 = await setupWorkspace("Inbox One Lab");
    const ws2 = await setupWorkspace("Inbox Two Lab");

    // Workspace 1: owner's item is acknowledged by the member.
    const first = await createHandoff(
      OWNER_ID,
      ws1.id,
      {
        title: "Evening → Morning",
        items: [{ title: "Fridge temp" }],
      },
      db,
    );
    const [fridge] = await itemsFor(first.id);
    await acknowledgeItem(MEMBER_ID, fridge!.id, db);

    // Member writes the next handoff; the acknowledged fridge item carries
    // forward (a second owner notification), and the owner acknowledges the
    // member's new item.
    const second = await createHandoff(
      MEMBER_ID,
      ws1.id,
      {
        title: "Morning → Evening",
        items: [{ title: "Pastry low" }],
      },
      db,
    );
    const pastry = (await itemsFor(second.id)).find(
      (item) => item.title === "Pastry low",
    );
    await acknowledgeItem(OWNER_ID, pastry!.id, db);

    // Workspace 2: another owner-authored item acknowledged by the member.
    const otherWorkspaceHandoff = await createHandoff(
      OWNER_ID,
      ws2.id,
      {
        title: "Late shift",
        items: [{ title: "Freezer temp" }],
      },
      db,
    );
    const [freezer] = await itemsFor(otherWorkspaceHandoff.id);
    await acknowledgeItem(MEMBER_ID, freezer!.id, db);

    const ownerInbox = await listNotifications(OWNER_ID, ws1.id, {}, db);
    expect(ownerInbox).toHaveLength(2);
    expect(ownerInbox.every((row) => row.actorName === "Jordan Lee")).toBe(true);
    expect(ownerInbox.every((row) => row.itemTitle === "Fridge temp")).toBe(true);
    expect(ownerInbox.map((row) => row.type).sort()).toEqual([
      "item.acknowledged",
      "item.carried",
    ]);
    expect(ownerInbox.every((row) => row.readAt === null)).toBe(true);
    expect(
      ownerInbox.find((row) => row.type === "item.acknowledged"),
    ).toMatchObject({
      handoffSequence: 1,
      handoffTitle: "Evening → Morning",
      handoffId: first.id,
    });
    expect(ownerInbox.find((row) => row.type === "item.carried")).toMatchObject({
      handoffSequence: 2,
      handoffTitle: "Morning → Evening",
      handoffId: second.id,
    });

    const ownerOtherInbox = await listNotifications(OWNER_ID, ws2.id, {}, db);
    expect(ownerOtherInbox).toHaveLength(1);
    expect(ownerOtherInbox[0]).toMatchObject({
      type: "item.acknowledged",
      actorName: "Jordan Lee",
      itemTitle: "Freezer temp",
      handoffTitle: "Late shift",
      readAt: null,
    });

    // Reading workspace 1 clears only the owner's rows in workspace 1.
    expect(
      await markAllNotificationsRead(OWNER_ID, ws1.id, db),
    ).toBe(2);
    expect(await getUnreadNotificationCount(OWNER_ID, ws1.id, db)).toBe(0);
    expect(await getUnreadNotificationCount(OWNER_ID, ws2.id, db)).toBe(1);
    expect(await getUnreadNotificationCount(MEMBER_ID, ws1.id, db)).toBe(1);

    const readOwnerInbox = await listNotifications(OWNER_ID, ws1.id, {}, db);
    expect(readOwnerInbox.every((row) => row.readAt instanceof Date)).toBe(true);
    expect(
      (await listNotifications(OWNER_ID, ws2.id, {}, db))[0]?.readAt,
    ).toBeNull();
    expect(
      (await listNotifications(MEMBER_ID, ws1.id, {}, db))[0]?.readAt,
    ).toBeNull();

    // The member marking their own inbox read never touches the owner's ws2 row.
    expect(
      await markAllNotificationsRead(MEMBER_ID, ws1.id, db),
    ).toBe(1);
    expect(await getUnreadNotificationCount(MEMBER_ID, ws1.id, db)).toBe(0);
    expect(await getUnreadNotificationCount(OWNER_ID, ws2.id, db)).toBe(1);

    // Marking again is a no-op; the remaining workspace clears independently.
    expect(
      await markAllNotificationsRead(OWNER_ID, ws1.id, db),
    ).toBe(0);
    expect(
      await markAllNotificationsRead(OWNER_ID, ws2.id, db),
    ).toBe(1);
    expect(await getUnreadNotificationCount(OWNER_ID, ws2.id, db)).toBe(0);
  });
});
