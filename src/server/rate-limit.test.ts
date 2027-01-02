import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { actionRateLimit } from "@/db/schema";
import {
  buildRateLimitKey,
  consumeRateLimit,
  INVITE_ACCEPT_RATE_LIMIT,
  type RateLimitRule,
} from "./rate-limit";

let client: PGlite;
let db: Database;

const RULE: RateLimitRule = { windowSeconds: 60, max: 3 };
const T0 = new Date("2026-01-01T12:00:00.000Z");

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

beforeEach(async () => {
  await db.delete(actionRateLimit);
});

describe("consumeRateLimit", () => {
  it("allows requests up to the limit and blocks the next one with a retry delay", async () => {
    const first = await consumeRateLimit("scope:one", RULE, db, T0);
    expect(first).toMatchObject({
      allowed: true,
      count: 1,
      limit: 3,
      retryAfterSeconds: 0,
    });

    const second = await consumeRateLimit(
      "scope:one",
      RULE,
      db,
      new Date(T0.getTime() + 1000),
    );
    const third = await consumeRateLimit(
      "scope:one",
      RULE,
      db,
      new Date(T0.getTime() + 2000),
    );
    expect(second.allowed).toBe(true);
    expect(second.count).toBe(2);
    expect(third.allowed).toBe(true);
    expect(third.count).toBe(3);

    const blocked = await consumeRateLimit(
      "scope:one",
      RULE,
      db,
      new Date(T0.getTime() + 3000),
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.count).toBe(4);
    expect(blocked.retryAfterSeconds).toBe(57);
  });

  it("keeps separate counters per key", async () => {
    await consumeRateLimit("scope:a", RULE, db, T0);
    await consumeRateLimit("scope:a", RULE, db, T0);
    await consumeRateLimit("scope:a", RULE, db, T0);

    const blockedA = await consumeRateLimit("scope:a", RULE, db, T0);
    expect(blockedA.allowed).toBe(false);

    const firstB = await consumeRateLimit("scope:b", RULE, db, T0);
    expect(firstB.allowed).toBe(true);
    expect(firstB.count).toBe(1);
  });

  it("starts a fresh window once the previous one has elapsed", async () => {
    for (let i = 0; i < 3; i += 1) {
      await consumeRateLimit("scope:window", RULE, db, T0);
    }
    const blocked = await consumeRateLimit("scope:window", RULE, db, T0);
    expect(blocked.allowed).toBe(false);

    // Exactly at the window boundary the bucket resets to 1.
    const afterWindow = await consumeRateLimit(
      "scope:window",
      RULE,
      db,
      new Date(T0.getTime() + RULE.windowSeconds * 1000),
    );
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.count).toBe(1);
    expect(afterWindow.retryAfterSeconds).toBe(0);

    const rows = await db
      .select()
      .from(actionRateLimit)
      .where(eq(actionRateLimit.key, "scope:window"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(1);
    expect(rows[0]?.windowStart.getTime()).toBe(
      T0.getTime() + RULE.windowSeconds * 1000,
    );
  });

  it("never lets concurrent requests exceed the limit", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 20 }, () =>
        consumeRateLimit("scope:race", RULE, db, T0),
      ),
    );

    const allowed = attempts.filter((attempt) => attempt.allowed);
    expect(allowed).toHaveLength(RULE.max);

    const counts = attempts.map((attempt) => attempt.count).sort((a, b) => a - b);
    expect(counts).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
  });

  it("uses the invite acceptance rule of 10 attempts per 10 minutes", () => {
    expect(INVITE_ACCEPT_RATE_LIMIT).toEqual({ windowSeconds: 600, max: 10 });
  });
});

describe("buildRateLimitKey", () => {
  it("hashes identifiers so raw client addresses are not stored", () => {
    const key = buildRateLimitKey("invite-accept", "203.0.113.9");
    expect(key).toMatch(/^invite-accept:[0-9a-f]{40}$/);
    expect(key).not.toContain("203.0.113.9");
    expect(key).toBe(buildRateLimitKey("invite-accept", "203.0.113.9"));
    expect(key).not.toBe(buildRateLimitKey("invite-accept", "203.0.113.10"));
    expect(key).not.toBe(buildRateLimitKey("other-scope", "203.0.113.9"));
  });
});
