import type { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { and, eq, gte, sql } from "drizzle-orm";
import { API_TIER_LIMITS } from "@parallax/shared";
import { db } from "../db/index.js";
import { usageLogs } from "../db/schema.js";
import { sendError } from "../http.js";

/** Requests per minute, per API key or per user, by tier. Internal service calls are exempt. */
export const tierRateLimit = rateLimit({
  windowMs: 60_000,
  limit: (req: Request) => API_TIER_LIMITS[req.auth?.tier ?? "free"].rateLimit,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => req.auth?.kind === "internal",
  keyGenerator: (req) =>
    req.auth?.kind === "key" ? `key:${req.auth.apiKeyId}` : `user:${req.auth?.userId ?? req.ip}`,
  handler: (req, res) =>
    sendError(res, 429, `Rate limit exceeded for the ${req.auth?.tier ?? "free"} tier. Try again shortly.`, "rate_limit_exceeded"),
});

/** Auth endpoints: slow down credential stuffing. */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => sendError(res, 429, "Too many attempts. Try again later.", "rate_limit_exceeded"),
});

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Monthly token quota for API keys (the console's tiers). */
export async function enforceTokenQuota(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.auth?.kind !== "key") return next();
    const limit = API_TIER_LIMITS[req.auth.tier].tokensPerMonth;
    if (!Number.isFinite(limit)) return next();
    const [row] = await db
      .select({ used: sql<number>`coalesce(sum(${usageLogs.promptTokens} + ${usageLogs.completionTokens}), 0)::int` })
      .from(usageLogs)
      .where(and(eq(usageLogs.apiKeyId, req.auth.apiKeyId), gte(usageLogs.createdAt, monthStart())));
    if ((row?.used ?? 0) >= limit) {
      return sendError(res, 429, `Monthly token quota of ${limit.toLocaleString()} reached for the ${req.auth.tier} tier.`, "insufficient_quota");
    }
    next();
  } catch (err) {
    next(err);
  }
}
