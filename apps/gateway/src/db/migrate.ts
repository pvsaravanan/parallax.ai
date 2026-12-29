import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

async function run() {
  try {
    await migrate(db, {
      // apps/gateway/drizzle (drizzle.config.ts "out")
      migrationsFolder: path.join(__dirname, "../../drizzle"),
      // Both services share one database, so each keeps its own migration journal.
      migrationsTable: "__drizzle_migrations_gateway",
    });
    console.log("Gateway migrations applied");
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();
