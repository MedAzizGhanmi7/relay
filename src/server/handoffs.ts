import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type Database } from "@/db";
import { activityLog, handoff, handoffItem, membership, user } from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import {
  createHandoffSchema,
  type CreateHandoffPayload,
} from "@/lib/validation";
import {
  createNotification,
  resolveOriginalItemAuthorId,
} from "@/server/notifications";

export type HandoffErrorCode = "not_member" | "invalid_owner" | "conflict";

export class HandoffError extends Error {
  readonly code: HandoffErrorCode;

  constructor(code: HandoffErrorCode, message: string) {
    super(message);
    this.name = "HandoffError";
    this.code = code;
  }
}

export type HandoffCounts = {
  open: number;
  acknowledged: number;
  resolved: number;
  carriedForward: number;
  total: number;
};

export type HandoffSummary = {
  id: string;
  sequence: number;
  title: string;
  summary: string | null;
  status: "active" | "completed";
  createdAt: Date;
  completedAt: Date | null;
  createdByName: string;
  counts: HandoffCounts;
};

export type HandoffDetailItem = {
  id: string;
  title: string;
  details: string | null;
  priority: "low" | "medium" | "high" | "urgent";
  status: "open" | "acknowledged" | "resolved" | "carried_forward";
  ownerId: string | null;
  ownerName: string | null;
  dueAt: Date | null;
  carriedFromItemId: string | null;
  /** Where a carried copy came from, for the origin link. */
  carriedFrom: {
    handoffId: string;
    sequence: number;
    title: string;
  } | null;
  /** Where a carried-forward source item went, for the forward link. */
  carriedTo: {
    handoffId: string;
    sequence: number;
    title: string;
  } | null;
  createdAt: Date;
  acknowledgedAt: Date | null;
  acknowledgedByName: string | null;
  resolvedAt: Date | null;
  resolvedByName: string | null;
};

export type HandoffDetail = HandoffSummary & {
  items: HandoffDetailItem[];
};

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function emptyCounts(): HandoffCounts {
  return { open: 0, acknowledged: 0, resolved: 0, carriedForward: 0, total: 0 };
}

function addToCounts(
  counts: HandoffCounts,
  status: HandoffDetailItem["status"],
  amount = 1,
): void {
  counts.total += amount;
  if (status === "open") counts.open += amount;
  else if (status === "acknowledged") counts.acknowledged += amount;
  else if (status === "resolved") counts.resolved += amount;
  else counts.carriedForward += amount;
}

/**
 * Postgres unique violations (SQLSTATE 23505) can arrive wrapped by Drizzle,
 * with the real database error on `cause`. Walk the chain so the concurrency
 * backstop is translated into a friendly retry error.
 */
function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (typeof current !== "object") break;
    const record = current as {
      code?: unknown;
      cause?: unknown;
      message?: unknown;
    };

    if (record.code === "23505") return true;
    if (
      typeof record.message === "string" &&
      /duplicate key value|unique constraint/i.test(record.message)
    ) {
      return true;
    }

    current = record.cause;
  }

  return false;
}

async function assertMember(
  tx: Transaction,
  workspaceId: string,
  userId: string,
): Promise<void> {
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

  if (!row) {
    throw new HandoffError(
      "not_member",
      "You must be a member of this workspace to create a handoff.",
    );
  }
}

async function assertOwnersAreMembers(
  tx: Transaction,
  workspaceId: string,
  ownerIds: string[],
): Promise<void> {
  if (ownerIds.length === 0) return;

  const rows = await tx
    .select({ userId: membership.userId })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        inArray(membership.userId, ownerIds),
      ),
    );

  if (rows.length !== ownerIds.length) {
    throw new HandoffError(
      "invalid_owner",
      "Item owners must be members of this workspace.",
    );
  }
}

/**
 * Create a handoff. Runs in one transaction:
 *
 * 1. Verify the caller is a member and any owners are members.
 * 2. Lock (or detect) the active handoff and allocate the next sequence.
 * 3. Insert the new handoff as `active`; supersede the old one if present.
 * 4. Carry forward every `open` or `acknowledged` item as a fresh `open` copy
 *    linked via `carried_from_item_id`; resolved items stay untouched.
 * 5. Write `handoff.created`, `handoff.completed`, and `item.carried_forward`
 *    activity records in the same transaction.
 *
 * The partial unique index `handoff_one_active_per_workspace` is the backstop
 * for concurrent creates; its violation is surfaced as `HandoffError("conflict")`.
 */
export async function createHandoff(
  userId: string,
  workspaceId: string,
  input: CreateHandoffPayload,
  db: Database = getDb(),
): Promise<HandoffSummary> {
  const parsed = createHandoffSchema.parse(input);
  const ownerIds = [
    ...new Set(
      parsed.items
        .map((item) => item.ownerId)
        .filter((ownerId): ownerId is string => Boolean(ownerId)),
    ),
  ];

  try {
    return await db.transaction(async (tx) => {
      await assertMember(tx, workspaceId, userId);
      await assertOwnersAreMembers(tx, workspaceId, ownerIds);

      const [actor] = await tx
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);

      const [outgoing] = await tx
        .select({ id: handoff.id, sequence: handoff.sequence })
        .from(handoff)
        .where(
          and(
            eq(handoff.workspaceId, workspaceId),
            eq(handoff.status, "active"),
          ),
        )
        .limit(1)
        .for("update");

      const outgoingItems = outgoing
        ? await tx
            .select({
              id: handoffItem.id,
              title: handoffItem.title,
              details: handoffItem.details,
              priority: handoffItem.priority,
              ownerId: handoffItem.ownerId,
              dueAt: handoffItem.dueAt,
              createdById: handoffItem.createdById,
              carriedFromItemId: handoffItem.carriedFromItemId,
            })
            .from(handoffItem)
            .where(
              and(
                eq(handoffItem.workspaceId, workspaceId),
                eq(handoffItem.handoffId, outgoing.id),
                inArray(handoffItem.status, ["open", "acknowledged"]),
              ),
            )
            .orderBy(asc(handoffItem.createdAt), asc(handoffItem.id))
        : [];

      const [sequenceRow] = await tx
        .select({
          next: sql<number>`coalesce(max(${handoff.sequence}), 0) + 1`,
        })
        .from(handoff)
        .where(eq(handoff.workspaceId, workspaceId));
      const sequence = Number(sequenceRow?.next ?? 1);

      const baseTime = Date.now();
      const now = new Date(baseTime);

      // Complete the outgoing handoff before inserting the next active one: the
      // partial unique index permits only one active row per workspace at any
      // instant, even inside a single transaction.
      if (outgoing) {
        const completed = await tx
          .update(handoff)
          .set({
            status: "completed",
            completedById: userId,
            completedAt: now,
            updatedAt: now,
          })
          .where(
            and(eq(handoff.id, outgoing.id), eq(handoff.status, "active")),
          )
          .returning({ id: handoff.id });

        if (completed.length === 0) {
          throw new Error(
            `Active handoff ${outgoing.id} changed state during supersession.`,
          );
        }
      }

      const [created] = await tx
        .insert(handoff)
        .values({
          workspaceId,
          sequence,
          shiftLabel: parsed.title,
          summary: parsed.summary ?? null,
          status: "active",
          createdById: userId,
        })
        .returning({
          id: handoff.id,
          sequence: handoff.sequence,
          shiftLabel: handoff.shiftLabel,
          summary: handoff.summary,
          status: handoff.status,
          createdAt: handoff.createdAt,
        });

      if (!created) {
        throw new Error("Handoff insert returned no row.");
      }

      let carriedItemCount = 0;

      if (outgoing) {
        for (const [index, item] of outgoingItems.entries()) {
          const marked = await tx
            .update(handoffItem)
            .set({ status: "carried_forward", updatedAt: now })
            .where(
              and(
                eq(handoffItem.id, item.id),
                eq(handoffItem.workspaceId, workspaceId),
                inArray(handoffItem.status, ["open", "acknowledged"]),
              ),
            )
            .returning({ id: handoffItem.id });

          if (marked.length === 0) {
            throw new Error(
              `Item ${item.id} changed state while the handoff was being created.`,
            );
          }

          const [copy] = await tx
            .insert(handoffItem)
            .values({
              workspaceId,
              handoffId: created.id,
              title: item.title,
              details: item.details,
              priority: item.priority,
              status: "open",
              ownerId: item.ownerId,
              dueAt: item.dueAt,
              carriedFromItemId: item.id,
              createdById: userId,
              // Preserve the outgoing order and keep carried items ahead of
              // the items authored in the new handoff.
              createdAt: new Date(baseTime - 1000 + index),
              updatedAt: now,
            })
            .returning({ id: handoffItem.id });

          if (!copy) {
            throw new Error("Carried item insert returned no row.");
          }

          await tx.insert(activityLog).values({
            workspaceId,
            actorId: userId,
            handoffId: created.id,
            itemId: copy.id,
            action: ACTIVITY_ACTIONS.itemCarriedForward,
            metadata: {
              fromHandoffId: outgoing.id,
              fromItemId: item.id,
              toHandoffId: created.id,
              toItemId: copy.id,
              title: item.title,
            },
          });

          // One receipt per carried item per new handoff, credited to the
          // original author. Self-carrying stays silent.
          const originalAuthorId = await resolveOriginalItemAuthorId(
            tx,
            workspaceId,
            item,
          );
          await createNotification(tx, {
            workspaceId,
            userId: originalAuthorId,
            actorId: userId,
            type: "item.carried",
            handoffId: created.id,
            itemId: copy.id,
          });

          carriedItemCount += 1;
        }

        await tx.insert(activityLog).values({
          workspaceId,
          actorId: userId,
          handoffId: outgoing.id,
          action: ACTIVITY_ACTIONS.handoffCompleted,
          metadata: {
            supersededByHandoffId: created.id,
            carriedItemCount,
          },
        });
      }

      if (parsed.items.length > 0) {
        await tx.insert(handoffItem).values(
          parsed.items.map((item, index) => ({
            workspaceId,
            handoffId: created.id,
            title: item.title,
            details: item.details ?? null,
            priority: item.priority,
            status: "open" as const,
            ownerId: item.ownerId ?? null,
            dueAt: item.dueAt ?? null,
            createdById: userId,
            // Preserve the order the items were entered in the form.
            createdAt: new Date(baseTime + index),
            updatedAt: now,
          })),
        );
      }

      await tx.insert(activityLog).values({
        workspaceId,
        actorId: userId,
        handoffId: created.id,
        action: ACTIVITY_ACTIONS.handoffCreated,
        metadata: {
          sequence: created.sequence,
          title: created.shiftLabel,
          itemCount: parsed.items.length,
          carriedItemCount,
          supersededHandoffId: outgoing?.id ?? null,
        },
      });

      return {
        id: created.id,
        sequence: created.sequence,
        title: created.shiftLabel,
        summary: created.summary,
        status: created.status,
        createdAt: created.createdAt,
        completedAt: null,
        createdByName: actor?.name ?? "",
        counts: {
          open: carriedItemCount + parsed.items.length,
          acknowledged: 0,
          resolved: 0,
          carriedForward: 0,
          total: carriedItemCount + parsed.items.length,
        },
      } satisfies HandoffSummary;
    });
  } catch (error) {
    if (error instanceof HandoffError) throw error;

    if (isUniqueViolation(error)) {
      throw new HandoffError(
        "conflict",
        "Another handoff was just created for this workspace. Refresh the page and try again.",
      );
    }

    throw error;
  }
}

async function getCountsByHandoff(
  workspaceId: string,
  handoffIds: string[],
  db: Database,
): Promise<Map<string, HandoffCounts>> {
  const counts = new Map<string, HandoffCounts>();
  for (const id of handoffIds) counts.set(id, emptyCounts());
  if (handoffIds.length === 0) return counts;

  const rows = await db
    .select({
      handoffId: handoffItem.handoffId,
      status: handoffItem.status,
      value: count(),
    })
    .from(handoffItem)
    .where(
      and(
        eq(handoffItem.workspaceId, workspaceId),
        inArray(handoffItem.handoffId, handoffIds),
      ),
    )
    .groupBy(handoffItem.handoffId, handoffItem.status);

  for (const row of rows) {
    const target = counts.get(row.handoffId);
    if (target) addToCounts(target, row.status, Number(row.value));
  }

  return counts;
}

/**
 * All handoffs for a workspace: active first, then completed newest first.
 */
export async function listHandoffs(
  workspaceId: string,
  db: Database = getDb(),
): Promise<HandoffSummary[]> {
  const rows = await db
    .select({
      id: handoff.id,
      sequence: handoff.sequence,
      shiftLabel: handoff.shiftLabel,
      summary: handoff.summary,
      status: handoff.status,
      createdAt: handoff.createdAt,
      completedAt: handoff.completedAt,
      createdByName: user.name,
    })
    .from(handoff)
    .innerJoin(user, eq(handoff.createdById, user.id))
    .where(eq(handoff.workspaceId, workspaceId))
    .orderBy(
      desc(sql`case when ${handoff.status} = 'active' then 1 else 0 end`),
      desc(handoff.sequence),
    );

  const counts = await getCountsByHandoff(
    workspaceId,
    rows.map((row) => row.id),
    db,
  );

  return rows.map((row) => ({
    id: row.id,
    sequence: row.sequence,
    title: row.shiftLabel,
    summary: row.summary,
    status: row.status,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    createdByName: row.createdByName,
    counts: counts.get(row.id) ?? emptyCounts(),
  }));
}

/**
 * The workspace's single active handoff with item counts, or null.
 */
export async function getActiveHandoff(
  workspaceId: string,
  db: Database = getDb(),
): Promise<HandoffSummary | null> {
  const [row] = await db
    .select({
      id: handoff.id,
      sequence: handoff.sequence,
      shiftLabel: handoff.shiftLabel,
      summary: handoff.summary,
      status: handoff.status,
      createdAt: handoff.createdAt,
      completedAt: handoff.completedAt,
      createdByName: user.name,
    })
    .from(handoff)
    .innerJoin(user, eq(handoff.createdById, user.id))
    .where(
      and(eq(handoff.workspaceId, workspaceId), eq(handoff.status, "active")),
    )
    .limit(1);

  if (!row) return null;

  const counts = await getCountsByHandoff(workspaceId, [row.id], db);

  return {
    id: row.id,
    sequence: row.sequence,
    title: row.shiftLabel,
    summary: row.summary,
    status: row.status,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    createdByName: row.createdByName,
    counts: counts.get(row.id) ?? emptyCounts(),
  };
}

/**
 * A handoff and its items, scoped to the workspace so an id from another
 * tenant cannot be read. Returns null for malformed ids as well as misses.
 */
export async function getHandoffDetail(
  workspaceId: string,
  handoffId: string,
  db: Database = getDb(),
): Promise<HandoffDetail | null> {
  if (!UUID_PATTERN.test(handoffId)) return null;

  const [row] = await db
    .select({
      id: handoff.id,
      sequence: handoff.sequence,
      shiftLabel: handoff.shiftLabel,
      summary: handoff.summary,
      status: handoff.status,
      createdAt: handoff.createdAt,
      completedAt: handoff.completedAt,
      createdByName: user.name,
    })
    .from(handoff)
    .innerJoin(user, eq(handoff.createdById, user.id))
    .where(
      and(eq(handoff.workspaceId, workspaceId), eq(handoff.id, handoffId)),
    )
    .limit(1);

  if (!row) return null;

  const acknowledger = alias(user, "item_acknowledger");
  const resolver = alias(user, "item_resolver");
  const sourceItem = alias(handoffItem, "source_item");
  const sourceHandoff = alias(handoff, "source_handoff");
  const targetItem = alias(handoffItem, "target_item");
  const targetHandoff = alias(handoff, "target_handoff");

  const itemRows = await db
    .select({
      id: handoffItem.id,
      title: handoffItem.title,
      details: handoffItem.details,
      priority: handoffItem.priority,
      status: handoffItem.status,
      ownerId: handoffItem.ownerId,
      ownerName: user.name,
      dueAt: handoffItem.dueAt,
      carriedFromItemId: handoffItem.carriedFromItemId,
      createdAt: handoffItem.createdAt,
      acknowledgedAt: handoffItem.acknowledgedAt,
      acknowledgedByName: acknowledger.name,
      resolvedAt: handoffItem.resolvedAt,
      resolvedByName: resolver.name,
      sourceHandoffId: sourceHandoff.id,
      sourceHandoffSequence: sourceHandoff.sequence,
      sourceHandoffTitle: sourceHandoff.shiftLabel,
      targetHandoffId: targetHandoff.id,
      targetHandoffSequence: targetHandoff.sequence,
      targetHandoffTitle: targetHandoff.shiftLabel,
    })
    .from(handoffItem)
    .leftJoin(user, eq(handoffItem.ownerId, user.id))
    .leftJoin(acknowledger, eq(handoffItem.acknowledgedById, acknowledger.id))
    .leftJoin(resolver, eq(handoffItem.resolvedById, resolver.id))
    .leftJoin(sourceItem, eq(handoffItem.carriedFromItemId, sourceItem.id))
    .leftJoin(sourceHandoff, eq(sourceItem.handoffId, sourceHandoff.id))
    .leftJoin(targetItem, eq(targetItem.carriedFromItemId, handoffItem.id))
    .leftJoin(targetHandoff, eq(targetItem.handoffId, targetHandoff.id))
    .where(
      and(
        eq(handoffItem.workspaceId, workspaceId),
        eq(handoffItem.handoffId, handoffId),
      ),
    )
    .orderBy(asc(handoffItem.createdAt), asc(handoffItem.id));

  const counts = emptyCounts();
  for (const item of itemRows) addToCounts(counts, item.status);

  const items: HandoffDetailItem[] = itemRows.map(
    ({
      sourceHandoffId,
      sourceHandoffSequence,
      sourceHandoffTitle,
      targetHandoffId,
      targetHandoffSequence,
      targetHandoffTitle,
      ...item
    }) => ({
      ...item,
      carriedFrom:
        sourceHandoffId && sourceHandoffSequence !== null && sourceHandoffTitle
          ? {
              handoffId: sourceHandoffId,
              sequence: sourceHandoffSequence,
              title: sourceHandoffTitle,
            }
          : null,
      carriedTo:
        targetHandoffId &&
        targetHandoffSequence !== null &&
        targetHandoffTitle
          ? {
              handoffId: targetHandoffId,
              sequence: targetHandoffSequence,
              title: targetHandoffTitle,
            }
          : null,
    }),
  );

  return {
    id: row.id,
    sequence: row.sequence,
    title: row.shiftLabel,
    summary: row.summary,
    status: row.status,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    createdByName: row.createdByName,
    counts,
    items,
  };
}
