import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * Both drivers share the Postgres query builder API. The HKT is widened so
 * application code can stay driver-agnostic (PGlite locally, Neon in prod).
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

type RelayGlobals = typeof globalThis & {
  __relayDb?: Database;
  __relayPglite?: PGlite;
  __relayPool?: Pool;
};

const relayGlobals = globalThis as RelayGlobals;

export function getDatabaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : undefined;
}

export function isUsingLocalDatabase(): boolean {
  return !getDatabaseUrl();
}

function createDatabase(): Database {
  const databaseUrl = getDatabaseUrl();

  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 5,
    });
    relayGlobals.__relayPool = pool;
    return drizzleNeon(pool, { schema }) as unknown as Database;
  }

  const dataDir =
    process.env.PGLITE_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".data", "relay");

  if (!dataDir.startsWith("memory://")) {
    // Local-only path; production uses DATABASE_URL. The ignore comment keeps
    // Turbopack from tracing the whole project as server output.
    fs.mkdirSync(
      path.dirname(path.resolve(/*turbopackIgnore: true*/ dataDir)),
      { recursive: true },
    );
  }

  const client = new PGlite(dataDir);
  relayGlobals.__relayPglite = client;

  return drizzlePglite(client, { schema }) as unknown as Database;
}

/**
 * Lazy singleton so importing this module never connects to a database during
 * builds or static rendering.
 */
export function getDb(): Database {
  if (!relayGlobals.__relayDb) {
    relayGlobals.__relayDb = createDatabase();
  }
  return relayGlobals.__relayDb;
}

/** Test helper: point the app at a pre-built database instance. */
export function setDbForTests(db: Database | undefined): void {
  relayGlobals.__relayDb = db;
}
