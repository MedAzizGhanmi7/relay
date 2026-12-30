import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

async function migrateLocal() {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("../src/db/schema");

  const dataDir =
    process.env.PGLITE_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".data", "relay");
  fs.mkdirSync(path.dirname(path.resolve(dataDir)), { recursive: true });

  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  await client.close();
  console.log(`Migrations applied to local PGlite at ${dataDir}`);
}

async function migrateRemote() {
  const { Pool } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
  const schema = await import("../src/db/schema");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("Migrations applied to Postgres (DATABASE_URL)");
  } finally {
    await pool.end();
  }
}

async function main() {
  if (process.env.DATABASE_URL?.trim()) {
    await migrateRemote();
  } else {
    await migrateLocal();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});
