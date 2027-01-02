import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { rateLimit } from "@/db/schema";
import { buildAuthOptions } from "./auth";

const BASE_URL = "http://localhost:3000";

function createTestAuth(db: Database) {
  return betterAuth({
    ...buildAuthOptions(db),
    baseURL: BASE_URL,
    rateLimit: { enabled: true, storage: "database" },
  });
}

let client: PGlite;
let db: Database;
let auth: ReturnType<typeof createTestAuth>;

beforeAll(async () => {
  client = new PGlite("memory://");
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  db = pgliteDb as unknown as Database;

  auth = createTestAuth(db);
});

afterAll(async () => {
  await client.close();
});

function signUpRequest(email: string, ip: string) {
  return new Request(`${BASE_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: BASE_URL,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({
      name: "Rate Limit Test",
      email,
      password: "relay1234",
    }),
  });
}

describe("Better Auth rate limiting with database storage", () => {
  it("applies the built-in 3-per-10s limit to sign-up per client IP", async () => {
    const ip = "203.0.113.50";

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const response = await auth.handler(
        signUpRequest(`limit.${attempt}@example.com`, ip),
      );
      expect(response.status).toBe(200);
    }

    const blocked = await auth.handler(
      signUpRequest("limit.4@example.com", ip),
    );
    expect(blocked.status).toBe(429);
    const body = (await blocked.json()) as { message?: string };
    expect(body.message).toMatch(/too many requests/i);
    expect(blocked.headers.get("x-retry-after")).toBeTruthy();

    // The blocked attempt did not create a user.
    const users = await db.query.user.findMany();
    expect(users.map((row) => row.email)).not.toContain("limit.4@example.com");

    // Counters live in Postgres so every serverless instance shares them.
    // Better Auth keys buckets as `<ip>|<path>`; the base path is stripped.
    const rows = await db
      .select()
      .from(rateLimit)
      .where(eq(rateLimit.key, `${ip}|/sign-up/email`));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(3);
    expect(rows[0]?.lastRequest).toBeGreaterThan(0);
  });

  it("tracks separate buckets for different client IPs", async () => {
    const response = await auth.handler(
      signUpRequest("other-ip@example.com", "203.0.113.51"),
    );
    expect(response.status).toBe(200);

    const rows = await db
      .select()
      .from(rateLimit)
      .where(eq(rateLimit.key, "203.0.113.51|/sign-up/email"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(1);
  });
});
