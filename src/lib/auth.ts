import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, type Database } from "@/db";
import * as schema from "@/db/schema";

const DEV_SECRET = "relay-local-development-secret-do-not-use-in-production";

function getAuthSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (secret) return secret;

  if (process.env.NODE_ENV !== "production") {
    return DEV_SECRET;
  }

  throw new Error("BETTER_AUTH_SECRET must be set in production.");
}

function getBaseUrl(): string {
  const explicit = process.env.BETTER_AUTH_URL?.trim();
  if (explicit) return explicit;

  // On Vercel, derive the current deployment URL so production and preview
  // deployments both work before a custom domain is configured.
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return /^https?:\/\//.test(vercelUrl) ? vercelUrl : `https://${vercelUrl}`;
  }

  return "http://localhost:3000";
}

/**
 * Better Auth options, separated from the Next.js plugin so the same config
 * can be instantiated against an in-memory test database.
 *
 * Rate limiting uses Better Auth's built-in rules and database storage:
 * - default: 100 requests / 10s per IP
 * - special: 3 requests / 10s per IP for /sign-in, /sign-up,
 *   /change-password, and /change-email
 * Storage is Postgres (`rate_limit` table) so limits hold across serverless
 * instances instead of living in per-instance memory.
 */
export function buildAuthOptions(db: Database = getDb()) {
  // The E2E suite performs several auth calls per run from one IP; the
  // production default (3 auth attempts per 10s) would make it flaky.
  // RELAY_E2E is only set by playwright.config.ts, never in deployments.
  const isE2E = process.env.RELAY_E2E === "1";

  return {
    appName: "Relay",
    baseURL: getBaseUrl(),
    secret: getAuthSecret(),
    database: drizzleAdapter(db, {
      provider: "pg" as const,
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        rateLimit: schema.rateLimit,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 72,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: isE2E
      ? { enabled: false }
      : {
          enabled: process.env.NODE_ENV === "production",
          storage: "database" as const,
        },
  };
}

function createAuth() {
  return betterAuth({
    ...buildAuthOptions(),
    // nextCookies must be the last plugin so auth cookies are written through
    // Next.js' cookie store in server actions and route handlers.
    plugins: [nextCookies()],
  });
}

type RelayAuth = ReturnType<typeof createAuth>;

type AuthGlobals = typeof globalThis & {
  __relayAuth?: RelayAuth;
};

const authGlobals = globalThis as AuthGlobals;

export function getAuth(): RelayAuth {
  if (!authGlobals.__relayAuth) {
    authGlobals.__relayAuth = createAuth();
  }
  return authGlobals.__relayAuth;
}
