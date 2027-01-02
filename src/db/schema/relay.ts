import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const memberRoleEnum = pgEnum("member_role", ["owner", "member"]);

export const handoffStatusEnum = pgEnum("handoff_status", [
  "active",
  "completed",
]);

export const handoffItemStatusEnum = pgEnum("handoff_item_status", [
  "open",
  "acknowledged",
  "resolved",
  "carried_forward",
]);

export const itemPriorityEnum = pgEnum("item_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "item.acknowledged",
  "item.resolved",
  "item.reopened",
  "item.carried",
]);

/**
 * A team or location. Everything in Relay is scoped to exactly one workspace.
 */
export const workspace = pgTable("workspace", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdById: text("created_by_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const membership = pgTable(
  "membership",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").default("member").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("membership_workspace_user_unique").on(
      table.workspaceId,
      table.userId,
    ),
    index("membership_user_id_idx").on(table.userId),
  ],
);

/**
 * A single-use invite link. Only the SHA-256 hash of the raw token is stored,
 * so the shareable URL can only be shown once, at creation time.
 *
 * `email` is optional: Relay has no email delivery yet, so invites are
 * copy-paste links and are not tied to an address.
 */
export const invitation = pgTable(
  "invitation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    email: text("email"),
    role: memberRoleEnum("role").default("member").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    invitedById: text("invited_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedById: text("accepted_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("invitation_workspace_id_idx").on(table.workspaceId),
    index("invitation_email_idx").on(table.email),
  ],
);

/**
 * A shift handoff. At most one active handoff may exist per workspace,
 * enforced by a partial unique index.
 */
export const handoff = pgTable(
  "handoff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    shiftLabel: text("shift_label").notNull(),
    summary: text("summary"),
    status: handoffStatusEnum("status").default("active").notNull(),
    createdById: text("created_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    completedById: text("completed_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("handoff_workspace_sequence_unique").on(
      table.workspaceId,
      table.sequence,
    ),
    uniqueIndex("handoff_one_active_per_workspace")
      .on(table.workspaceId)
      .where(sql`${table.status} = 'active'`),
    index("handoff_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);

/**
 * One open item inside a handoff.
 *
 * Lifecycle:
 *   open -> acknowledged -> resolved
 *   open | acknowledged -> carried_forward (when a newer handoff supersedes it)
 *   resolved -> open (reopen)
 */
export const handoffItem = pgTable(
  "handoff_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    handoffId: uuid("handoff_id")
      .notNull()
      .references(() => handoff.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    details: text("details"),
    priority: itemPriorityEnum("priority").default("medium").notNull(),
    status: handoffItemStatusEnum("status").default("open").notNull(),
    ownerId: text("owner_id").references(() => user.id, {
      onDelete: "set null",
    }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    carriedFromItemId: uuid("carried_from_item_id").references(
      (): AnyPgColumn => handoffItem.id,
      { onDelete: "set null" },
    ),
    createdById: text("created_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    acknowledgedById: text("acknowledged_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    resolvedById: text("resolved_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("handoff_item_handoff_id_idx").on(table.handoffId),
    index("handoff_item_workspace_status_idx").on(
      table.workspaceId,
      table.status,
    ),
    // A source item can be carried forward at most once. Multiple NULLs are
    // allowed by Postgres, so non-carried items are unaffected.
    uniqueIndex("handoff_item_carried_from_unique").on(
      table.carriedFromItemId,
    ),
  ],
);

/**
 * Append-only activity trail. No update or delete paths are exposed in the app.
 */
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    handoffId: uuid("handoff_id").references(() => handoff.id, {
      onDelete: "set null",
    }),
    itemId: uuid("item_id").references(() => handoffItem.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("activity_log_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);

/**
 * Fixed-window counters for app-level actions that Better Auth's built-in
 * auth limiter does not cover (for example invite acceptance). Kept separate
 * from Better Auth's `rate_limit` table because its cleanup prunes rows on a
 * much shorter window.
 */
export const actionRateLimit = pgTable("action_rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * In-app notification for one recipient. Written in the same transaction as the
 * item action that triggered it; never for a user acting on their own item.
 * Rows are scoped to a workspace and marked read via `read_at`.
 */
export const notification = pgTable(
  "notification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** Recipient. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    type: notificationTypeEnum("type").notNull(),
    handoffId: uuid("handoff_id").references(() => handoff.id, {
      onDelete: "cascade",
    }),
    itemId: uuid("item_id").references(() => handoffItem.id, {
      onDelete: "cascade",
    }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("notification_user_read_created_idx").on(
      table.userId,
      table.readAt,
      table.createdAt,
    ),
  ],
);
