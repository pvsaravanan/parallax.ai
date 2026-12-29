import { pgTable, serial, text, integer, bigint, timestamp, boolean, index } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  tier: text("tier").notNull().default("free"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const apiKeys = pgTable(
  "api_keys",
  {
    id: serial("id").primaryKey(),
    keyHash: text("key_hash").notNull().unique(),
    /** First characters of the key, safe to show in the console. */
    prefix: text("prefix").notNull().default(""),
    name: text("name").notNull(),
    userId: text("user_id").notNull(),
    tier: text("tier").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    isActive: boolean("is_active").default(true),
  },
  (t) => [index("api_keys_user_idx").on(t.userId)],
);

export const usageLogs = pgTable(
  "usage_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    apiKeyId: integer("api_key_id").notNull(),
    modelId: text("model_id").notNull(),
    promptTokens: integer("prompt_tokens").notNull(),
    completionTokens: integer("completion_tokens").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("usage_logs_key_time_idx").on(t.apiKeyId, t.createdAt)],
);

/** One row per completed inference from any client (API, web chat, battle): powers live latency stats. */
export const inferenceMetrics = pgTable(
  "inference_metrics",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    modelId: text("model_id").notNull(),
    provider: text("provider").notNull(),
    source: text("source").notNull(), // 'api' | 'web' | 'battle'
    ttftMs: integer("ttft_ms"),
    latencyMs: integer("latency_ms").notNull(),
    completionTokens: integer("completion_tokens").notNull(),
    ok: boolean("ok").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("inference_metrics_model_time_idx").on(t.modelId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;
export type UsageLog = typeof usageLogs.$inferSelect;
export type NewUsageLog = typeof usageLogs.$inferInsert;
