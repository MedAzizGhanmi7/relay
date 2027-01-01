import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { activityLog, handoff, handoffItem, membership } from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import {
  handoffItemInputSchema,
  type HandoffItemPayload,
} from "@/lib/validation";
import {
  createNotification,
  resolveOriginalItemAuthorId,
  type NotificationType,
} from "@/server/notifications";

export type HandoffItemRecord = typeof handoffItem.$inferSelect;
export type HandoffItemStatus = HandoffItemRecord["status"];
export type HandoffItemAction = "acknowledge" | "resolve" | "reopen";

export type HandoffItemErrorCode =
  | "not_member"
  | "not_found"
  | "handoff_not_active"
  | "invalid_transition"
  | "invalid_owner";

export class HandoffItemError extends Error {
  readonly code: HandoffItemErrorCode;
  readonly currentStatus?: HandoffItemStatus;

  constructor(
    code: HandoffItemErrorCode,
    message: string,
    currentStatus?: HandoffItemStatus,
  ) {
    super(message);
    this.name = "HandoffItemError";
    this.code = code;
    this.currentStatus = currentStatus;
  }
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

type TransitionConfig = {
  allowedFrom: readonly HandoffItemStatus[];
  target: "open" | "acknowledged" | "resolved";
  activity: (typeof ACTIVITY_ACTIONS)[keyof typeof ACTIVITY_ACTIONS];
  invalidMessage: (status: HandoffItemStatus) => string;
};

const NOTIFICATION_TYPES: Record<HandoffItemAction, NotificationType> = {
  acknowledge: "item.acknowledged",
  resolve: "item.resolved",
  reopen: "item.reopened",
};

const TRANSITIONS: Record<HandoffItemAction, TransitionConfig> = {
  acknowledge: {
    allowedFrom: ["open"],
    target: "acknowledged",
    activity: ACTIVITY_ACTIONS.itemAcknowledged,
    invalidMessage: (status) => {
      if (status === "acknowledged") {
        return "This item is already acknowledged.";
      }
      if (status === "resolved") {
        return "This item is resolved. Reopen it before acknowledging it again.";
      }
      return "This action is not valid for the item's current status.";
    },
  },
  resolve: {
    allowedFrom: ["open", "acknowledged"],
    target: "resolved",
    activity: ACTIVITY_ACTIONS.itemResolved,
    invalidMessage: (status) =>
      status === "resolved"
        ? "This item is already resolved."
        : "This action is not valid for the item's current status.",
  },
  reopen: {
    allowedFrom: ["resolved"],
    target: "open",
    activity: ACTIVITY_ACTIONS.itemReopened,
    invalidMessage: () => "Only resolved items can be reopened.",
  },
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOT_FOUND_MESSAGE = "This item no longer exists.";
const NOT_MEMBER_MESSAGE =
  "You must be a member of this workspace to update items.";

async function isWorkspaceMember(
  tx: Transaction,
  workspaceId: string,
  userId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: membership.id })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        eq(membership.userId, userId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Apply one item state transition in a single transaction.
 *
 * Lock order is always handoff → item (createHandoff and addItem follow the
 * same order), so a transition can never race a supersession into a half-carried
 * item: either it commits first and supersession sees the new status, or
 * supersession completes the handoff first and the transition is rejected.
 */
async function transitionItem(
  userId: string,
  itemId: string,
  action: HandoffItemAction,
  db: Database,
): Promise<HandoffItemRecord> {
  if (!UUID_PATTERN.test(itemId)) {
    throw new HandoffItemError("not_found", NOT_FOUND_MESSAGE);
  }

  const config = TRANSITIONS[action];

  return db.transaction(async (tx) => {
    const [located] = await tx
      .select({
        id: handoffItem.id,
        workspaceId: handoffItem.workspaceId,
        handoffId: handoffItem.handoffId,
      })
      .from(handoffItem)
      .where(eq(handoffItem.id, itemId))
      .limit(1);

    if (!located) {
      throw new HandoffItemError("not_found", NOT_FOUND_MESSAGE);
    }

    if (!(await isWorkspaceMember(tx, located.workspaceId, userId))) {
      throw new HandoffItemError("not_member", NOT_MEMBER_MESSAGE);
    }

    const [parent] = await tx
      .select({
        id: handoff.id,
        sequence: handoff.sequence,
        status: handoff.status,
      })
      .from(handoff)
      .where(eq(handoff.id, located.handoffId))
      .limit(1)
      .for("update");

    if (!parent) {
      throw new HandoffItemError("not_found", NOT_FOUND_MESSAGE);
    }

    const [item] = await tx
      .select()
      .from(handoffItem)
      .where(eq(handoffItem.id, itemId))
      .limit(1)
      .for("update");

    if (!item) {
      throw new HandoffItemError("not_found", NOT_FOUND_MESSAGE);
    }

    // Completed handoffs are read-only history, including their resolved items.
    if (parent.status !== "active") {
      throw new HandoffItemError(
        "handoff_not_active",
        "This handoff is completed and read-only. Its items can no longer be changed.",
        item.status,
      );
    }

    if (!config.allowedFrom.includes(item.status)) {
      throw new HandoffItemError(
        "invalid_transition",
        config.invalidMessage(item.status),
        item.status,
      );
    }

    const now = new Date();
    const patch =
      action === "acknowledge"
        ? {
            status: "acknowledged" as const,
            acknowledgedById: userId,
            acknowledgedAt: now,
          }
        : action === "resolve"
          ? {
              status: "resolved" as const,
              resolvedById: userId,
              resolvedAt: now,
            }
          : {
              // Reopen returns a clean open item; receipts remain in the
              // append-only activity log.
              status: "open" as const,
              acknowledgedById: null,
              acknowledgedAt: null,
              resolvedById: null,
              resolvedAt: null,
            };

    const [updated] = await tx
      .update(handoffItem)
      .set({ ...patch, updatedAt: now })
      .where(
        and(
          eq(handoffItem.id, item.id),
          // Second line of defence: Postgres re-checks this predicate after
          // waiting on a lock.
          inArray(handoffItem.status, [...config.allowedFrom]),
        ),
      )
      .returning();

    if (!updated) {
      throw new Error(`Item ${item.id} changed state during ${action}.`);
    }

    await tx.insert(activityLog).values({
      workspaceId: item.workspaceId,
      actorId: userId,
      handoffId: item.handoffId,
      itemId: item.id,
      action: config.activity,
      metadata: {
        title: item.title,
        handoffId: item.handoffId,
        handoffSequence: parent.sequence,
        previousStatus: item.status,
      },
    });

    // Notify the original author in the same transaction as the transition.
    // Self-actions are filtered out inside createNotification.
    const authorId = await resolveOriginalItemAuthorId(tx, item.workspaceId, item);
    await createNotification(tx, {
      workspaceId: item.workspaceId,
      userId: authorId,
      actorId: userId,
      type: NOTIFICATION_TYPES[action],
      handoffId: item.handoffId,
      itemId: item.id,
    });

    return updated;
  });
}

/** open → acknowledged. Only valid for an open item in an active handoff. */
export async function acknowledgeItem(
  userId: string,
  itemId: string,
  db: Database = getDb(),
): Promise<HandoffItemRecord> {
  return transitionItem(userId, itemId, "acknowledge", db);
}

/** open | acknowledged → resolved. Only valid in an active handoff. */
export async function resolveItem(
  userId: string,
  itemId: string,
  db: Database = getDb(),
): Promise<HandoffItemRecord> {
  return transitionItem(userId, itemId, "resolve", db);
}

/** resolved → open. Only valid in an active handoff; clears receipt fields. */
export async function reopenItem(
  userId: string,
  itemId: string,
  db: Database = getDb(),
): Promise<HandoffItemRecord> {
  return transitionItem(userId, itemId, "reopen", db);
}

/**
 * Add an item to the workspace's active handoff mid-shift. Completed handoffs
 * are read-only. The new item is always `open`, owned by a workspace member (or
 * unassigned), and ordered after existing items.
 */
export async function addItem(
  userId: string,
  handoffId: string,
  input: HandoffItemPayload,
  db: Database = getDb(),
): Promise<HandoffItemRecord> {
  const parsed = handoffItemInputSchema.parse(input);

  if (!UUID_PATTERN.test(handoffId)) {
    throw new HandoffItemError("not_found", "This handoff no longer exists.");
  }

  return db.transaction(async (tx) => {
    const [parent] = await tx
      .select({
        id: handoff.id,
        workspaceId: handoff.workspaceId,
        sequence: handoff.sequence,
        status: handoff.status,
      })
      .from(handoff)
      .where(eq(handoff.id, handoffId))
      .limit(1)
      .for("update");

    if (!parent) {
      throw new HandoffItemError("not_found", "This handoff no longer exists.");
    }

    if (!(await isWorkspaceMember(tx, parent.workspaceId, userId))) {
      throw new HandoffItemError("not_member", NOT_MEMBER_MESSAGE);
    }

    if (parent.status !== "active") {
      throw new HandoffItemError(
        "handoff_not_active",
        "Only the active handoff can receive new items.",
      );
    }

    if (parsed.ownerId) {
      if (!(await isWorkspaceMember(tx, parent.workspaceId, parsed.ownerId))) {
        throw new HandoffItemError(
          "invalid_owner",
          "Item owners must be members of this workspace.",
        );
      }
    }

    const [latest] = await tx
      .select({
        lastCreatedAt: sql<Date | string | null>`max(${handoffItem.createdAt})`,
      })
      .from(handoffItem)
      .where(
        and(
          eq(handoffItem.workspaceId, parent.workspaceId),
          eq(handoffItem.handoffId, parent.id),
        ),
      );

    const now = Date.now();
    const lastMs = latest?.lastCreatedAt
      ? new Date(latest.lastCreatedAt).getTime()
      : Number.NaN;
    // New items go after everything already in the handoff, even when they are
    // added in the same millisecond the handoff was created.
    const createdAt = new Date(
      Number.isFinite(lastMs) ? Math.max(now, lastMs + 1) : now,
    );

    const [created] = await tx
      .insert(handoffItem)
      .values({
        workspaceId: parent.workspaceId,
        handoffId: parent.id,
        title: parsed.title,
        details: parsed.details ?? null,
        priority: parsed.priority,
        status: "open",
        ownerId: parsed.ownerId ?? null,
        dueAt: parsed.dueAt ?? null,
        createdById: userId,
        createdAt,
        updatedAt: createdAt,
      })
      .returning();

    if (!created) {
      throw new Error("Item insert returned no row.");
    }

    await tx.insert(activityLog).values({
      workspaceId: parent.workspaceId,
      actorId: userId,
      handoffId: parent.id,
      itemId: created.id,
      action: ACTIVITY_ACTIONS.itemCreated,
      metadata: {
        title: created.title,
        handoffId: parent.id,
        handoffSequence: parent.sequence,
        priority: created.priority,
      },
    });

    return created;
  });
}
