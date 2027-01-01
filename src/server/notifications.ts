import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { handoff, handoffItem, notification, user } from "@/db/schema";

export type NotificationType = (typeof notification.$inferSelect)["type"];
export type NotificationRecord = typeof notification.$inferSelect;

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type CreateNotificationInput = {
  workspaceId: string;
  /** Recipient. */
  userId: string;
  actorId: string | null;
  type: NotificationType;
  handoffId: string | null;
  itemId: string | null;
};

/**
 * Insert a notification inside the caller's transaction. Acting on your own
 * item never notifies you, so the self-check lives here as the single
 * invariant every caller gets for free.
 */
export async function createNotification(
  tx: Transaction,
  input: CreateNotificationInput,
): Promise<boolean> {
  if (input.actorId && input.actorId === input.userId) {
    return false;
  }

  await tx.insert(notification).values({
    workspaceId: input.workspaceId,
    userId: input.userId,
    actorId: input.actorId,
    type: input.type,
    handoffId: input.handoffId,
    itemId: input.itemId,
  });

  return true;
}

/**
 * Follow the carry-forward chain back to the item's original author. A carried
 * copy records the handoff creator as `createdById`, so notifications use this
 * walk to keep crediting the person who first wrote the item.
 */
export async function resolveOriginalItemAuthorId(
  tx: Transaction,
  workspaceId: string,
  item: { createdById: string; carriedFromItemId: string | null },
): Promise<string> {
  let authorId = item.createdById;
  let parentId = item.carriedFromItemId;
  let depth = 0;

  while (parentId && depth < 64) {
    const [parent] = await tx
      .select({
        createdById: handoffItem.createdById,
        carriedFromItemId: handoffItem.carriedFromItemId,
      })
      .from(handoffItem)
      .where(
        and(
          eq(handoffItem.id, parentId),
          eq(handoffItem.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!parent) break;

    authorId = parent.createdById;
    parentId = parent.carriedFromItemId;
    depth += 1;
  }

  return authorId;
}

export type NotificationListItem = {
  id: string;
  type: NotificationType;
  readAt: Date | null;
  createdAt: Date;
  actorName: string | null;
  itemTitle: string | null;
  handoffId: string | null;
  handoffSequence: number | null;
  handoffTitle: string | null;
};

export const NOTIFICATION_PAGE_SIZE = 50;
export const NOTIFICATION_MAX_PAGE_SIZE = 100;

function normalizeLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return NOTIFICATION_PAGE_SIZE;
  }
  return Math.min(
    NOTIFICATION_MAX_PAGE_SIZE,
    Math.max(1, Math.floor(value)),
  );
}

/**
 * A user's notifications in one workspace, newest first. Joins are scoped to
 * the same workspace so a stale cross-tenant reference can never leak titles.
 */
export async function listNotifications(
  userId: string,
  workspaceId: string,
  options: { limit?: number } = {},
  db: Database = getDb(),
): Promise<NotificationListItem[]> {
  return db
    .select({
      id: notification.id,
      type: notification.type,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      actorName: user.name,
      itemTitle: handoffItem.title,
      handoffId: notification.handoffId,
      handoffSequence: handoff.sequence,
      handoffTitle: handoff.shiftLabel,
    })
    .from(notification)
    .leftJoin(user, eq(notification.actorId, user.id))
    .leftJoin(
      handoffItem,
      and(
        eq(notification.itemId, handoffItem.id),
        eq(handoffItem.workspaceId, workspaceId),
      ),
    )
    .leftJoin(
      handoff,
      and(
        eq(notification.handoffId, handoff.id),
        eq(handoff.workspaceId, workspaceId),
      ),
    )
    .where(
      and(
        eq(notification.userId, userId),
        eq(notification.workspaceId, workspaceId),
      ),
    )
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(normalizeLimit(options.limit));
}

/** Unread notifications for one user in one workspace. */
export async function getUnreadNotificationCount(
  userId: string,
  workspaceId: string,
  db: Database = getDb(),
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(notification)
    .where(
      and(
        eq(notification.userId, userId),
        eq(notification.workspaceId, workspaceId),
        isNull(notification.readAt),
      ),
    );

  return Number(row?.value ?? 0);
}

/**
 * Mark every unread notification for this user in this workspace as read.
 * Returns how many rows changed. Never touches other users or other
 * workspaces, even if ids are guessed.
 */
export async function markAllNotificationsRead(
  userId: string,
  workspaceId: string,
  db: Database = getDb(),
): Promise<number> {
  const updated = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notification.userId, userId),
        eq(notification.workspaceId, workspaceId),
        isNull(notification.readAt),
      ),
    )
    .returning({ id: notification.id });

  return updated.length;
}
