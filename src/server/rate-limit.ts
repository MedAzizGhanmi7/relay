import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { actionRateLimit } from "@/db/schema";

export type RateLimitRule = {
  /** Length of the fixed window in seconds. */
  windowSeconds: number;
  /** Maximum requests allowed inside one window. */
  max: number;
};

export type RateLimitDecision = {
  allowed: boolean;
  /** Requests counted in the current window, including this one. */
  count: number;
  limit: number;
  /** Seconds until a fresh window starts (0 when allowed). */
  retryAfterSeconds: number;
};

/**
 * Invite acceptance: 10 attempts per 10 minutes per client. Generous enough
 * for a confused invitee retrying a bad link, tight enough to stop scripted
 * abuse of the endpoint.
 */
export const INVITE_ACCEPT_RATE_LIMIT: RateLimitRule = {
  windowSeconds: 10 * 60,
  max: 10,
};

/** Hash a client identifier so raw IP addresses are never stored. */
export function buildRateLimitKey(scope: string, identifier: string): string {
  const digest = createHash("sha256")
    .update(`${scope}:${identifier}`)
    .digest("hex")
    .slice(0, 40);
  return `${scope}:${digest}`;
}

/**
 * Count one request against a fixed-window bucket.
 *
 * A single Postgres `INSERT ... ON CONFLICT DO UPDATE` both resets the window
 * when it has elapsed and increments the counter otherwise, so concurrent
 * serverless invocations cannot race past the limit. The row is returned in
 * the same statement, giving an atomic check-and-increment.
 */
export async function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<RateLimitDecision> {
  const cutoff = new Date(now.getTime() - rule.windowSeconds * 1000);

  const [row] = await db
    .insert(actionRateLimit)
    .values({
      key,
      count: 1,
      windowStart: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: actionRateLimit.key,
      set: {
        count: sql`case when ${actionRateLimit.windowStart} <= ${cutoff} then 1 else ${actionRateLimit.count} + 1 end`,
        windowStart: sql`case when ${actionRateLimit.windowStart} <= ${cutoff} then ${now} else ${actionRateLimit.windowStart} end`,
        updatedAt: now,
      },
    })
    .returning({
      count: actionRateLimit.count,
      windowStart: actionRateLimit.windowStart,
    });

  if (!row) {
    throw new Error("Rate limit counter upsert returned no row.");
  }

  const allowed = row.count <= rule.max;
  const windowEnd = row.windowStart.getTime() + rule.windowSeconds * 1000;
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((windowEnd - now.getTime()) / 1000));

  return {
    allowed,
    count: row.count,
    limit: rule.max,
    retryAfterSeconds,
  };
}
