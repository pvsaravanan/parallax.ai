import { Router } from "express";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { API_TIER_LIMITS, type UsageSummary } from "@parallax/shared";
import { db } from "../db/index.js";
import { apiKeys, usageLogs } from "../db/schema.js";
import { asyncHandler } from "../http.js";
import { requireUser } from "../middleware/auth.js";
import { monthStart } from "../middleware/rateLimit.js";

export const usageRouter = Router();

/** Usage across all of the signed-in user's API keys for the current calendar month (UTC). */
usageRouter.get("/v1/usage", requireUser, asyncHandler(async (req, res) => {
  const tier = req.auth!.tier;
  const periodStart = monthStart();
  const keys = await db.select({ id: apiKeys.id }).from(apiKeys).where(eq(apiKeys.userId, req.auth!.userId));
  const ids = keys.map((k) => k.id);
  const limit = API_TIER_LIMITS[tier].tokensPerMonth;
  const empty: UsageSummary = {
    tier,
    periodStart: periodStart.toISOString(),
    tokensUsed: 0,
    tokenLimit: Number.isFinite(limit) ? limit : null,
    requests: 0,
    daily: [],
    byModel: [],
  };
  if (ids.length === 0) return res.json(empty);

  const where = and(inArray(usageLogs.apiKeyId, ids), gte(usageLogs.createdAt, periodStart));
  const day = sql<string>`to_char(date_trunc('day', ${usageLogs.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const daily = await db
    .select({
      date: day,
      promptTokens: sql<number>`sum(${usageLogs.promptTokens})::int`,
      completionTokens: sql<number>`sum(${usageLogs.completionTokens})::int`,
      requests: sql<number>`count(*)::int`,
    })
    .from(usageLogs)
    .where(where)
    .groupBy(day)
    .orderBy(day);
  const byModel = await db
    .select({
      modelId: usageLogs.modelId,
      promptTokens: sql<number>`sum(${usageLogs.promptTokens})::int`,
      completionTokens: sql<number>`sum(${usageLogs.completionTokens})::int`,
      requests: sql<number>`count(*)::int`,
      avgLatencyMs: sql<number>`round(avg(${usageLogs.latencyMs}))::int`,
    })
    .from(usageLogs)
    .where(where)
    .groupBy(usageLogs.modelId)
    .orderBy(sql`count(*) desc`);

  res.json({
    ...empty,
    tokensUsed: daily.reduce((s, d) => s + d.promptTokens + d.completionTokens, 0),
    requests: daily.reduce((s, d) => s + d.requests, 0),
    daily,
    byModel,
  } satisfies UsageSummary);
}));
