import { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { PROMPT_CATEGORIES, type ModelFamily, type ModelStatsResponse } from "@parallax/shared";
import { db } from "../db/index.js";
import { eloHistory, models } from "../db/schema.js";
import { asyncHandler, sendError } from "../http.js";
import { getLeaderboard, refreshLeaderboard } from "../services/leaderboard.js";

export const statsRouter = Router();

/** GET /v1/stats/:modelId, where modelId is the catalog id (it contains a slash) or the numeric id. */
statsRouter.get(/^\/v1\/stats\/(.+)$/, asyncHandler(async (req, res) => {
  const key = decodeURIComponent((req.params as Record<string, string>)[0]);
  const [model] = await db
    .select()
    .from(models)
    .where(/^\d+$/.test(key) ? eq(models.id, Number(key)) : eq(models.name, key))
    .limit(1);
  if (!model) return sendError(res, 404, `No model '${key}'.`);

  if (!getLeaderboard(null, "all")) await refreshLeaderboard();
  const overall = getLeaderboard(null, "all")?.entries.find((e) => e.modelId === model.id);
  const decided = overall ? overall.wins + overall.losses : 0;

  const byCategory = PROMPT_CATEGORIES.map(({ id }) => {
    const e = getLeaderboard(id, "all")?.entries.find((x) => x.modelId === model.id);
    const d = e ? e.wins + e.losses : 0;
    return { category: id, eloScore: e?.eloScore ?? 1000, voteCount: e?.voteCount ?? 0, winRate: d ? e!.wins / d : null };
  });

  const history = await db
    .select({ recordedAt: eloHistory.recordedAt, eloScore: eloHistory.eloScore })
    .from(eloHistory)
    .where(eq(eloHistory.modelId, model.id))
    .orderBy(asc(eloHistory.recordedAt))
    .limit(500);

  const body: ModelStatsResponse = {
    model: { id: model.id, name: model.name, version: model.version, family: model.family as ModelFamily },
    eloScore: overall?.eloScore ?? 1000,
    rank: overall?.rank ?? null,
    voteCount: overall?.voteCount ?? 0,
    confidenceInterval: overall?.confidenceInterval ?? 0,
    winRate: decided ? overall!.wins / decided : null,
    byCategory,
    history: history.map((h) => ({ recordedAt: (h.recordedAt ?? new Date()).toISOString(), eloScore: Math.round(h.eloScore) })),
  };
  res.json(body);
}));
