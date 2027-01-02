import { createHash } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { inArray, or } from "drizzle-orm";
import type { Database } from "@/db";
import {
  account,
  activityLog,
  handoff,
  handoffItem,
  invitation,
  membership,
  notification,
  user,
  workspace,
} from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";

/**
 * Deterministic demo workspace used by `npm run db:seed:demo` and tests.
 *
 * Every id, email, title, and timestamp offset is fixed. Timestamps are
 * anchored to a single `now` value so the activity feed always reads as a
 * recent shift, while repeated runs against the same anchor produce the same
 * rows. The seed first removes any previous copy of this demo workspace and
 * its two demo users, so it is safe to run repeatedly.
 */

export const DEMO_WORKSPACE = {
  id: "d0000000-0000-4000-8000-000000000001",
  name: "Bluebird Cafe — Downtown",
  slug: "bluebird-cafe-downtown",
} as const;

export const DEMO_PASSWORD = "relay-demo-2026";

export const DEMO_ACCOUNTS = [
  {
    id: "demo-user-maya",
    name: "Maya Chen",
    email: "maya@bluebird.demo",
    role: "owner" as const,
  },
  {
    id: "demo-user-sam",
    name: "Sam Rivera",
    email: "sam@bluebird.demo",
    role: "member" as const,
  },
] as const;

const MAYA = DEMO_ACCOUNTS[0];
const SAM = DEMO_ACCOUNTS[1];

const HANDOFF_1_ID = "d0000000-0000-4000-8000-000000000101";
const HANDOFF_2_ID = "d0000000-0000-4000-8000-000000000102";

const ITEM_FRIDGE_1 = "d0000000-0000-4000-8000-000000000201";
const ITEM_PASTRY_1 = "d0000000-0000-4000-8000-000000000202";
const ITEM_BLENDER_1 = "d0000000-0000-4000-8000-000000000203";
const ITEM_PASTRY_2 = "d0000000-0000-4000-8000-000000000204";
const ITEM_BLENDER_2 = "d0000000-0000-4000-8000-000000000205";
const ITEM_TILL_2 = "d0000000-0000-4000-8000-000000000206";

const INVITE_ID = "d0000000-0000-4000-8000-000000000301";
const MEMBERSHIP_MAYA_ID = "d0000000-0000-4000-8000-000000000401";
const MEMBERSHIP_SAM_ID = "d0000000-0000-4000-8000-000000000402";

export type DemoSeedSummary = {
  workspace: { id: string; name: string; slug: string };
  accounts: { name: string; email: string; role: "owner" | "member" }[];
  password: string;
  handoffs: { sequence: number; title: string; status: "active" | "completed" }[];
  counts: {
    members: number;
    handoffs: number;
    items: number;
    activity: number;
    notifications: number;
  };
};

/**
 * The CLI refuses to touch a configured `DATABASE_URL` unless the caller opts
 * in explicitly. Kept as a pure function so the rule is unit-tested without
 * spawning a process or connecting to a database.
 */
export function assertDemoSeedAllowed(
  env: Record<string, string | undefined>,
): void {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (databaseUrl && env.ALLOW_SEED !== "1") {
    throw new Error(
      "Refusing to seed: DATABASE_URL is set. This command is for a local " +
        "PGlite database by default. Re-run with ALLOW_SEED=1 if you really " +
        "want to reset the demo workspace in that remote database.",
    );
  }
}

function minutesBefore(now: Date, minutes: number, offsetSeconds = 0): Date {
  return new Date(now.getTime() - minutes * 60_000 + offsetSeconds * 1000);
}

function activityId(index: number): string {
  return `d0000000-0000-4000-8000-${String(500 + index).padStart(12, "0")}`;
}

function notificationId(index: number): string {
  return `d0000000-0000-4000-8000-${String(600 + index).padStart(12, "0")}`;
}

/**
 * Seed (or reset) the demo workspace. Returns a summary for the CLI output.
 */
export async function seedDemo(
  db: Database,
  options: { now?: Date } = {},
): Promise<DemoSeedSummary> {
  const now = options.now ?? new Date();
  const t = (minutes: number, seconds = 0) => minutesBefore(now, minutes, seconds);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const demoEmails = DEMO_ACCOUNTS.map((demo) => demo.email);
  const demoUserIds = DEMO_ACCOUNTS.map((demo) => demo.id);

  // Remove any previous copy of the demo (and a slug squatter) first. Deleting
  // the workspace cascades memberships, invitations, handoffs, items,
  // activity, and notifications; deleting the users cascades credentials and
  // sessions.
  const staleWorkspaces = await db
    .select({ id: workspace.id })
    .from(workspace)
    .where(
      inArray(workspace.slug, [
        DEMO_WORKSPACE.slug,
        "bluebird-cafe-downtown",
      ]),
    );
  const staleWorkspaceIds = staleWorkspaces.map((row) => row.id);
  if (!staleWorkspaceIds.includes(DEMO_WORKSPACE.id)) {
    staleWorkspaceIds.push(DEMO_WORKSPACE.id);
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(workspace)
      .where(inArray(workspace.id, staleWorkspaceIds));
    await tx
      .delete(user)
      .where(
        or(
          inArray(user.id, [...demoUserIds]),
          inArray(user.email, [...demoEmails]),
        ),
      );

    const users = DEMO_ACCOUNTS.map((demo, index) => ({
      id: demo.id,
      name: demo.name,
      email: demo.email,
      emailVerified: true,
      createdAt: t(601, index),
      updatedAt: t(601, index),
    }));

    await tx.insert(user).values(users);
    await tx.insert(account).values(
      DEMO_ACCOUNTS.map((demo) => ({
        id: `demo-account-${demo.id}`,
        accountId: demo.id,
        providerId: "credential",
        userId: demo.id,
        password: passwordHash,
        createdAt: t(601),
        updatedAt: t(601),
      })),
    );

    await tx.insert(workspace).values({
      id: DEMO_WORKSPACE.id,
      name: DEMO_WORKSPACE.name,
      slug: DEMO_WORKSPACE.slug,
      createdById: MAYA.id,
      createdAt: t(600),
      updatedAt: t(600),
    });

    await tx.insert(membership).values([
      {
        id: MEMBERSHIP_MAYA_ID,
        workspaceId: DEMO_WORKSPACE.id,
        userId: MAYA.id,
        role: "owner",
        createdAt: t(600),
      },
      {
        id: MEMBERSHIP_SAM_ID,
        workspaceId: DEMO_WORKSPACE.id,
        userId: SAM.id,
        role: "member",
        createdAt: t(580),
      },
    ]);

    await tx.insert(invitation).values({
      id: INVITE_ID,
      workspaceId: DEMO_WORKSPACE.id,
      email: null,
      role: "member",
      tokenHash: createHash("sha256")
        .update("relay-demo-accepted-invite")
        .digest("hex"),
      invitedById: MAYA.id,
      expiresAt: t(590 - 7 * 24 * 60),
      acceptedAt: t(580),
      acceptedById: SAM.id,
      createdAt: t(590),
    });

    // --- Handoff #1: Evening → Morning (completed) -------------------------
    const handoff1Created = t(570);
    const handoff2Created = t(540);

    await tx.insert(handoff).values({
      id: HANDOFF_1_ID,
      workspaceId: DEMO_WORKSPACE.id,
      sequence: 1,
      shiftLabel: "Evening → Morning",
      summary: "Three open items for the morning shift.",
      status: "completed",
      createdById: MAYA.id,
      completedById: MAYA.id,
      completedAt: handoff2Created,
      createdAt: handoff1Created,
      updatedAt: handoff2Created,
    });

    await tx.insert(handoffItem).values([
      {
        id: ITEM_FRIDGE_1,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_1_ID,
        title: "Fridge reading 9°C",
        details: "Check again before close and note the temperature.",
        priority: "high",
        status: "resolved",
        ownerId: MAYA.id,
        dueAt: t(480),
        createdById: MAYA.id,
        acknowledgedById: null,
        acknowledgedAt: null,
        resolvedById: SAM.id,
        resolvedAt: t(550),
        createdAt: handoff1Created,
        updatedAt: t(550),
      },
      {
        id: ITEM_PASTRY_1,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_1_ID,
        title: "Pastry delivery short two trays",
        details:
          "Two trays short on the evening delivery. Confirm the morning order before the bakery cutoff.",
        priority: "medium",
        status: "carried_forward",
        ownerId: SAM.id,
        dueAt: null,
        createdById: MAYA.id,
        acknowledgedById: SAM.id,
        acknowledgedAt: t(555),
        resolvedById: null,
        resolvedAt: null,
        createdAt: handoff1Created,
        updatedAt: handoff2Created,
      },
      {
        id: ITEM_BLENDER_1,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_1_ID,
        title: "Blender blade cracked",
        details:
          "Do not use the left blender until the blade is replaced. Replacement ordered.",
        priority: "low",
        status: "carried_forward",
        ownerId: MAYA.id,
        dueAt: null,
        createdById: MAYA.id,
        acknowledgedById: null,
        acknowledgedAt: null,
        resolvedById: null,
        resolvedAt: null,
        createdAt: handoff1Created,
        updatedAt: handoff2Created,
      },
    ]);

    // --- Handoff #2: Morning → Evening (active) ----------------------------
    await tx.insert(handoff).values({
      id: HANDOFF_2_ID,
      workspaceId: DEMO_WORKSPACE.id,
      sequence: 2,
      shiftLabel: "Morning → Evening",
      summary: "Two carry-forwards plus the morning check.",
      status: "active",
      createdById: MAYA.id,
      completedById: null,
      completedAt: null,
      createdAt: handoff2Created,
      updatedAt: t(85),
    });

    await tx.insert(handoffItem).values([
      {
        id: ITEM_PASTRY_2,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_2_ID,
        title: "Pastry delivery short two trays",
        details:
          "Two trays short on the evening delivery. Confirm the morning order before the bakery cutoff.",
        priority: "medium",
        status: "acknowledged",
        ownerId: SAM.id,
        dueAt: null,
        carriedFromItemId: ITEM_PASTRY_1,
        createdById: MAYA.id,
        acknowledgedById: SAM.id,
        acknowledgedAt: t(115),
        resolvedById: null,
        resolvedAt: null,
        createdAt: t(540, 1),
        updatedAt: t(115),
      },
      {
        id: ITEM_BLENDER_2,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_2_ID,
        title: "Blender blade cracked",
        details:
          "Do not use the left blender until the blade is replaced. Replacement ordered.",
        priority: "low",
        status: "open",
        ownerId: MAYA.id,
        dueAt: null,
        carriedFromItemId: ITEM_BLENDER_1,
        createdById: MAYA.id,
        acknowledgedById: null,
        acknowledgedAt: null,
        resolvedById: null,
        resolvedAt: null,
        createdAt: t(540, 2),
        updatedAt: handoff2Created,
      },
      {
        id: ITEM_TILL_2,
        workspaceId: DEMO_WORKSPACE.id,
        handoffId: HANDOFF_2_ID,
        title: "Morning till counted and dropped",
        details: "Count matched the closing float; deposit bag sealed and logged.",
        priority: "medium",
        status: "resolved",
        ownerId: SAM.id,
        dueAt: null,
        createdById: SAM.id,
        acknowledgedById: null,
        acknowledgedAt: null,
        resolvedById: SAM.id,
        resolvedAt: t(85),
        createdAt: t(90),
        updatedAt: t(85),
      },
    ]);

    // --- Activity history (oldest → newest, strictly ordered) --------------
    const activityRows: (typeof activityLog.$inferInsert)[] = [
      {
        id: activityId(1),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: null,
        itemId: null,
        action: ACTIVITY_ACTIONS.workspaceCreated,
        metadata: { workspaceName: DEMO_WORKSPACE.name },
        createdAt: t(600),
      },
      {
        id: activityId(2),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: null,
        itemId: null,
        action: ACTIVITY_ACTIONS.memberInvited,
        metadata: { invitationId: INVITE_ID, role: "member" },
        createdAt: t(590),
      },
      {
        id: activityId(3),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: null,
        itemId: null,
        action: ACTIVITY_ACTIONS.memberJoined,
        metadata: { invitationId: INVITE_ID, role: "member" },
        createdAt: t(580),
      },
      {
        id: activityId(4),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: HANDOFF_1_ID,
        itemId: null,
        action: ACTIVITY_ACTIONS.handoffCreated,
        metadata: {
          sequence: 1,
          title: "Evening → Morning",
          itemCount: 3,
          carriedItemCount: 0,
          supersededHandoffId: null,
        },
        createdAt: handoff1Created,
      },
      {
        id: activityId(5),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: HANDOFF_1_ID,
        itemId: ITEM_PASTRY_1,
        action: ACTIVITY_ACTIONS.itemAcknowledged,
        metadata: {
          title: "Pastry delivery short two trays",
          handoffId: HANDOFF_1_ID,
          handoffSequence: 1,
          previousStatus: "open",
        },
        createdAt: t(555),
      },
      {
        id: activityId(6),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: HANDOFF_1_ID,
        itemId: ITEM_FRIDGE_1,
        action: ACTIVITY_ACTIONS.itemResolved,
        metadata: {
          title: "Fridge reading 9°C",
          handoffId: HANDOFF_1_ID,
          handoffSequence: 1,
          previousStatus: "open",
        },
        createdAt: t(550),
      },
      {
        id: activityId(7),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_PASTRY_2,
        action: ACTIVITY_ACTIONS.itemCarriedForward,
        metadata: {
          fromHandoffId: HANDOFF_1_ID,
          fromItemId: ITEM_PASTRY_1,
          toHandoffId: HANDOFF_2_ID,
          toItemId: ITEM_PASTRY_2,
          title: "Pastry delivery short two trays",
        },
        createdAt: t(540, 1),
      },
      {
        id: activityId(8),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_BLENDER_2,
        action: ACTIVITY_ACTIONS.itemCarriedForward,
        metadata: {
          fromHandoffId: HANDOFF_1_ID,
          fromItemId: ITEM_BLENDER_1,
          toHandoffId: HANDOFF_2_ID,
          toItemId: ITEM_BLENDER_2,
          title: "Blender blade cracked",
        },
        createdAt: t(540, 2),
      },
      {
        id: activityId(9),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: HANDOFF_1_ID,
        itemId: null,
        action: ACTIVITY_ACTIONS.handoffCompleted,
        metadata: {
          supersededByHandoffId: HANDOFF_2_ID,
          carriedItemCount: 2,
        },
        createdAt: t(540, 3),
      },
      {
        id: activityId(10),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: MAYA.id,
        handoffId: HANDOFF_2_ID,
        itemId: null,
        action: ACTIVITY_ACTIONS.handoffCreated,
        metadata: {
          sequence: 2,
          title: "Morning → Evening",
          itemCount: 0,
          carriedItemCount: 2,
          supersededHandoffId: HANDOFF_1_ID,
        },
        createdAt: t(540, 4),
      },
      {
        id: activityId(11),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_PASTRY_2,
        action: ACTIVITY_ACTIONS.itemAcknowledged,
        metadata: {
          title: "Pastry delivery short two trays",
          handoffId: HANDOFF_2_ID,
          handoffSequence: 2,
          previousStatus: "open",
        },
        createdAt: t(115),
      },
      {
        id: activityId(12),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_TILL_2,
        action: ACTIVITY_ACTIONS.itemCreated,
        metadata: {
          title: "Morning till counted and dropped",
          handoffId: HANDOFF_2_ID,
          handoffSequence: 2,
          priority: "medium",
        },
        createdAt: t(90),
      },
      {
        id: activityId(13),
        workspaceId: DEMO_WORKSPACE.id,
        actorId: SAM.id,
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_TILL_2,
        action: ACTIVITY_ACTIONS.itemResolved,
        metadata: {
          title: "Morning till counted and dropped",
          handoffId: HANDOFF_2_ID,
          handoffSequence: 2,
          previousStatus: "open",
        },
        createdAt: t(85),
      },
    ];

    await tx.insert(activityLog).values(activityRows);

    // --- Unread notifications for Maya (the original item author) ----------
    await tx.insert(notification).values([
      {
        id: notificationId(1),
        workspaceId: DEMO_WORKSPACE.id,
        userId: MAYA.id,
        actorId: SAM.id,
        type: "item.acknowledged",
        handoffId: HANDOFF_1_ID,
        itemId: ITEM_PASTRY_1,
        readAt: null,
        createdAt: t(555),
      },
      {
        id: notificationId(2),
        workspaceId: DEMO_WORKSPACE.id,
        userId: MAYA.id,
        actorId: SAM.id,
        type: "item.resolved",
        handoffId: HANDOFF_1_ID,
        itemId: ITEM_FRIDGE_1,
        readAt: null,
        createdAt: t(550),
      },
      {
        id: notificationId(3),
        workspaceId: DEMO_WORKSPACE.id,
        userId: MAYA.id,
        actorId: SAM.id,
        type: "item.acknowledged",
        handoffId: HANDOFF_2_ID,
        itemId: ITEM_PASTRY_2,
        readAt: null,
        createdAt: t(115),
      },
    ]);
  });

  return {
    workspace: { ...DEMO_WORKSPACE },
    accounts: DEMO_ACCOUNTS.map(({ name, email, role }) => ({
      name,
      email,
      role,
    })),
    password: DEMO_PASSWORD,
    handoffs: [
      { sequence: 1, title: "Evening → Morning", status: "completed" },
      { sequence: 2, title: "Morning → Evening", status: "active" },
    ],
    counts: {
      members: DEMO_ACCOUNTS.length,
      handoffs: 2,
      items: 6,
      activity: 13,
      notifications: 3,
    },
  };
}
