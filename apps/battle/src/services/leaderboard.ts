import { eq } from "drizzle-orm";
import { PROMPT_CATEGORIES, type LeaderboardResponse, type ModelFamily, type PromptCategory, type TimeWindow } from "@parallax/shared";
import { db } from "../db/index.js";
import { eloHistory, models, votes } from "../db/schema.js";
import { computeRatings, type Outcome } from "./elo.js";

const WINDOWS: TimeWindow[] = ["all", "30d", "7d"];
const WINDOW_DAYS: Record<TimeWindow, number | null> = { all: null, "30d": 30, "7d": 7 };
const DAY = 86_400_000;

type Key = `${PromptCategory | "all"}:${TimeWindow}`;

/** In-memory snapshot rebuilt by the batch job: the leaderboard's materialized view. */
let snapshot = new Map<Key, LeaderboardResponse>();
let lastRunAt: Date | null = null;
let running: Promise<void> | null = null;

export function getLeaderboard(category: PromptCategory | null, window: TimeWindow): LeaderboardResponse | undefined {
  return snapshot.get(`${category ?? "all"}:${window}`);
}

export function lastRefresh(): Date | null {
  return lastRunAt;
}

/** Replays the vote log and rebuilds every category × window board. Concurrent calls share one run. */
export function refreshLeaderboard(): Promise<void> {
  running ??= rebuild().finally(() => {
    running = null;
  });
  return running;
}

async function rebuild() {
  const started = Date.now();
  const allModels = await db.select().from(models);
  const allVotes = await db
    .select({ modelAId: votes.modelAId, modelBId: votes.modelBId, winner: votes.winner, category: votes.category, createdAt: votes.createdAt })
    .from(votes);
  const ids = allModels.map((m) => m.id);
  const now = Date.now();
  const updatedAt = new Date().toISOString();
  const next = new Map<Key, LeaderboardResponse>();

  for (const category of [null, ...PROMPT_CATEGORIES.map((c) => c.id)] as (PromptCategory | null)[]) {
    const inCategory = category ? allVotes.filter((v) => v.category === category) : allVotes;
    for (const window of WINDOWS) {
      const days = WINDOW_DAYS[window];
      const since = days ? now - days * DAY : -Infinity;
      const inWindow = inCategory.filter((v) => (v.createdAt?.getTime() ?? 0) >= since);
      const records = inWindow.map((v) => ({ ...v, winner: v.winner as Outcome }));
      const ratings = computeRatings(ids, records);
      // Rating as it stood 7 days ago (same filters), for the trend column.
      const before = computeRatings(ids, records.filter((v) => (v.createdAt?.getTime() ?? 0) < now - 7 * DAY));

      const entries = allModels
        .map((m) => {
          const r = ratings.get(m.id)!;
          const prev = before.get(m.id)!;
          return {
            modelId: m.id,
            modelName: m.name,
            version: m.version,
            family: m.family as ModelFamily,
            eloScore: Math.round(r.elo),
            voteCount: r.votes,
            confidenceInterval: Math.round(r.ci95),
            eloDelta7d: prev.votes > 0 ? Math.round(r.elo - prev.elo) : 0,
            wins: r.wins,
            losses: r.losses,
            ties: r.ties,
          };
        })
        .filter((e) => e.voteCount > 0)
        .sort((a, b) => b.eloScore - a.eloScore || b.voteCount - a.voteCount)
        .map((e, i) => ({ ...e, rank: i + 1 }));

      next.set(`${category ?? "all"}:${window}`, { category, window, totalVotes: inWindow.length, updatedAt, entries });
    }
  }

  // Persist the headline (all categories, all time) ratings and a history point per model.
  const headline = next.get("all:all")!;
  const byId = new Map(headline.entries.map((e) => [e.modelId, e]));
  await db.transaction(async (tx) => {
    for (const m of allModels) {
      const e = byId.get(m.id);
      const elo = e?.eloScore ?? 1000;
      const count = e?.voteCount ?? 0;
      if (m.eloScore !== elo || m.voteCount !== count) {
        await tx.update(models).set({ eloScore: elo, voteCount: count }).where(eq(models.id, m.id));
        await tx.insert(eloHistory).values({ modelId: m.id, eloScore: elo });
      }
    }
  });

  snapshot = next;
  lastRunAt = new Date();
  console.log(`[elo] rebuilt ${next.size} boards from ${allVotes.length} votes in ${Date.now() - started}ms`);
}

export function startEloJob(intervalMs: number) {
  const run = () => refreshLeaderboard().catch((err) => console.error("[elo] batch job failed:", err));
  run();
  return setInterval(run, intervalMs);
}
