import { and, count, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { activityLog, handoff, user } from "@/db/schema";

export const ACTIVITY_PAGE_SIZE = 20;
export const ACTIVITY_MAX_PAGE_SIZE = 50;

export type ActivityEntry = {
  id: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  actorName: string | null;
  handoffId: string | null;
  itemId: string | null;
};

export type ActivityHandoffSummary = {
  id: string;
  sequence: number;
  title: string;
  status: "active" | "completed";
};

export type ActivityPageData = {
  items: ActivityEntry[];
  /** Handoffs referenced by this page's rows, scoped to the workspace. */
  handoffs: Record<string, ActivityHandoffSummary>;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizePage(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function normalizePageSize(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return ACTIVITY_PAGE_SIZE;
  return Math.min(ACTIVITY_MAX_PAGE_SIZE, Math.max(1, Math.floor(value)));
}

function collectHandoffIds(
  rows: { handoffId: string | null; metadata: Record<string, unknown> }[],
): string[] {
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string" && UUID_PATTERN.test(value)) ids.add(value);
  };

  for (const row of rows) {
    add(row.handoffId);
    add(row.metadata.handoffId);
    add(row.metadata.fromHandoffId);
    add(row.metadata.toHandoffId);
    add(row.metadata.supersededByHandoffId);
    add(row.metadata.supersededHandoffId);
  }

  return [...ids];
}

/**
 * Workspace-scoped activity feed, newest first. Every row is filtered by
 * workspace_id, and referenced handoffs are only resolved inside that same
 * workspace, so ids in metadata can never leak another tenant's data.
 */
export async function listActivity(
  workspaceId: string,
  options: { page?: number; pageSize?: number } = {},
  db: Database = getDb(),
): Promise<ActivityPageData> {
  const pageSize = normalizePageSize(options.pageSize);
  const requestedPage = normalizePage(options.page);

  const [totalRow] = await db
    .select({ value: count() })
    .from(activityLog)
    .where(eq(activityLog.workspaceId, workspaceId));
  const total = Number(totalRow?.value ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);

  const rows = await db
    .select({
      id: activityLog.id,
      action: activityLog.action,
      metadata: activityLog.metadata,
      createdAt: activityLog.createdAt,
      actorName: user.name,
      handoffId: activityLog.handoffId,
      itemId: activityLog.itemId,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorId, user.id))
    .where(eq(activityLog.workspaceId, workspaceId))
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const handoffIds = collectHandoffIds(rows);
  const handoffs: Record<string, ActivityHandoffSummary> = {};

  if (handoffIds.length > 0) {
    const handoffRows = await db
      .select({
        id: handoff.id,
        sequence: handoff.sequence,
        title: handoff.shiftLabel,
        status: handoff.status,
      })
      .from(handoff)
      .where(
        and(
          eq(handoff.workspaceId, workspaceId),
          inArray(handoff.id, handoffIds),
        ),
      );

    for (const row of handoffRows) {
      handoffs[row.id] = row;
    }
  }

  return {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      metadata: row.metadata ?? {},
      createdAt: row.createdAt,
      actorName: row.actorName ?? null,
      handoffId: row.handoffId,
      itemId: row.itemId,
    })),
    handoffs,
    page,
    pageSize,
    total,
    totalPages,
  };
}
