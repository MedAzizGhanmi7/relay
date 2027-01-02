import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import type { DemoSeedSummary } from "../src/server/demo-seed";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

/**
 * Seed the deterministic demo workspace (`npm run db:seed:demo`).
 *
 * Local PGlite is the default. If DATABASE_URL is set (for example by
 * `.env.local` or a shell), the command refuses unless ALLOW_SEED=1 is passed
 * explicitly, so nobody resets a remote database by accident.
 */
async function main() {
  const { assertDemoSeedAllowed, DEMO_WORKSPACE, seedDemo } = await import(
    "../src/server/demo-seed"
  );

  assertDemoSeedAllowed(process.env);

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const schema = await import("../src/db/schema");

  if (databaseUrl) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");

    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    try {
      const db = drizzle(pool, { schema });
      const summary = await seedDemo(db);
      printSummary(summary, "remote Postgres (DATABASE_URL)");
    } finally {
      await pool.end();
    }
    return;
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");

  const dataDir =
    process.env.PGLITE_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".data", "relay");
  if (!dataDir.startsWith("memory://")) {
    fs.mkdirSync(path.dirname(path.resolve(dataDir)), { recursive: true });
  }

  const client = new PGlite(dataDir);
  try {
    const db = drizzle(client, { schema });
    const summary = await seedDemo(db);
    printSummary(summary, `local PGlite at ${dataDir}`);
  } finally {
    await client.close();
  }

  console.log(`\nWorkspace URL path: /app/${DEMO_WORKSPACE.slug}`);
}

function printSummary(summary: DemoSeedSummary, target: string) {
  console.log(`Seeded demo workspace into ${target}.`);
  console.log(`\nWorkspace: ${summary.workspace.name} (/app/${summary.workspace.slug})`);
  console.log("Demo accounts (password is the same for both):");
  for (const entry of summary.accounts) {
    console.log(`  ${entry.role.padEnd(6)} ${entry.email}  (${entry.name})`);
  }
  console.log(`  password: ${summary.password}`);
  console.log(
    `\nData: ${summary.counts.members} members, ${summary.counts.handoffs} handoffs, ` +
      `${summary.counts.items} items, ${summary.counts.activity} activity entries, ` +
      `${summary.counts.notifications} unread notifications.`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
