import { Router } from "express";
import { PROMPT_CATEGORIES, type PromptCategory, type TimeWindow } from "@parallax/shared";
import { asyncHandler, sendError } from "../http.js";
import { getLeaderboard, refreshLeaderboard } from "../services/leaderboard.js";

export const leaderboardRouter = Router();

const CATEGORY_IDS = new Set<string>(PROMPT_CATEGORIES.map((c) => c.id));
const WINDOWS = new Set<string>(["all", "30d", "7d"]);

/** GET /v1/leaderboard?category=coding&window=30d — served from the batch job's snapshot. */
leaderboardRouter.get("/v1/leaderboard", asyncHandler(async (req, res) => {
  const category = typeof req.query.category === "string" && req.query.category !== "all" ? req.query.category : null;
  const window = typeof req.query.window === "string" ? req.query.window : "all";
  if (category && !CATEGORY_IDS.has(category)) return sendError(res, 400, `Unknown category '${category}'.`);
  if (!WINDOWS.has(window)) return sendError(res, 400, "`window` must be all, 30d or 7d.");
  let board = getLeaderboard(category as PromptCategory | null, window as TimeWindow);
  if (!board) {
    await refreshLeaderboard();
    board = getLeaderboard(category as PromptCategory | null, window as TimeWindow);
  }
  res.setHeader("Cache-Control", "public, max-age=30");
  res.json(board);
}));
