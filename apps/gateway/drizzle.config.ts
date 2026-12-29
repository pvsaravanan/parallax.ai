import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/parallax",
  },
  migrations: {
    table: "__drizzle_migrations_gateway",
  },
  // The database is shared with the other service: only manage this service's tables.
  tablesFilter: ["users", "api_keys", "usage_logs", "inference_metrics"],
});
