import { sql } from "drizzle-orm";
import { pgTable, serial, text, integer, bigint, timestamp, uuid, real, boolean, index, check } from "drizzle-orm/pg-core";

/** One row per model version: ELO is never aggregated across versions. */
export const models = pgTable("models", {
  id: serial("id").primaryKey(),
  /** The catalog id, e.g. `meta/llama-3.3-70b-instruct`. */
  name: text("name").notNull().unique(),
  version: text("version").notNull(),
  family: text("family").notNull(),
  /** Battle pairing skips inactive models; their history stays on the leaderboard. */
  isActive: boolean("is_active").notNull().default(true),
  // Denormalized from the latest ELO batch run, for quick reads.
  eloScore: real("elo_score").default(1000),
  voteCount: integer("vote_count").default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const battleSessions = pgTable(
  "battle_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    modelAId: integer("model_a_id").notNull(),
    modelBId: integer("model_b_id").notNull(),
    userId: text("user_id").notNull(),
    category: text("category"),
    status: text("status").default("active"),
    /** Completed turns: the lower of the two sides' counts. */
    turnCount: integer("turn_count").default(0),
    aTurns: integer("a_turns").notNull().default(0),
    bTurns: integer("b_turns").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow(),
    /** When a side last finished streaming: votes right after it are rejected as unread. */
    lastResponseAt: timestamp("last_response_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("battle_sessions_user_time_idx").on(t.userId, t.startedAt)],
);

/** Append-only vote event log: the ELO batch job replays it. */
export const votes = pgTable(
  "votes",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    sessionId: uuid("session_id").notNull().unique(),
    modelAId: integer("model_a_id").notNull(),
    modelBId: integer("model_b_id").notNull(),
    winner: text("winner").notNull(),
    category: text("category"),
    /** User id for vote rate limiting. Never exported: the public dataset uses a pseudonym. */
    userId: text("user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    check("votes_winner_check", sql`${t.winner} IN ('A', 'B', 'TIE', 'BOTH_BAD')`),
    index("votes_created_idx").on(t.createdAt),
    index("votes_user_time_idx").on(t.userId, t.createdAt),
  ],
);

export const eloHistory = pgTable(
  "elo_history",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    modelId: integer("model_id").notNull(),
    eloScore: real("elo_score").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("elo_history_model_time_idx").on(t.modelId, t.recordedAt)],
);

export type Model = typeof models.$inferSelect;
export type NewModel = typeof models.$inferInsert;
export type BattleSession = typeof battleSessions.$inferSelect;
export type Vote = typeof votes.$inferSelect;
export type EloHistory = typeof eloHistory.$inferSelect;
