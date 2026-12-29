import { randomBytes } from "node:crypto";
import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import type { ApiKeyInfo, ApiTier, CreatedApiKey } from "@parallax/shared";
import { db } from "../db/index.js";
import { apiKeys, type ApiKey } from "../db/schema.js";
import { asyncHandler, sendError } from "../http.js";
import { API_KEY_PREFIX, hashApiKey, requireUser } from "../middleware/auth.js";

export const keysRouter = Router();

const MAX_ACTIVE_KEYS = 10;

const toInfo = (k: ApiKey): ApiKeyInfo => ({
  id: k.id,
  name: k.name,
  prefix: k.prefix,
  tier: k.tier as ApiTier,
  createdAt: k.createdAt?.toISOString() ?? new Date().toISOString(),
  lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
  isActive: k.isActive ?? true,
});

keysRouter.get("/v1/keys", requireUser, asyncHandler(async (req, res) => {
  const rows = await db.select().from(apiKeys).where(eq(apiKeys.userId, req.auth!.userId)).orderBy(desc(apiKeys.createdAt));
  res.json({ data: rows.map(toInfo) });
}));

keysRouter.post("/v1/keys", requireUser, asyncHandler(async (req, res) => {
  const userId = req.auth!.userId;
  const name = String(req.body?.name ?? "").trim().slice(0, 60) || "Untitled key";
  const active = await db.select({ id: apiKeys.id }).from(apiKeys).where(and(eq(apiKeys.userId, userId), eq(apiKeys.isActive, true)));
  if (active.length >= MAX_ACTIVE_KEYS) return sendError(res, 400, `You can have at most ${MAX_ACTIVE_KEYS} active keys. Revoke one first.`);
  const key = `${API_KEY_PREFIX}${randomBytes(24).toString("base64url")}`;
  const [row] = await db
    .insert(apiKeys)
    .values({ keyHash: hashApiKey(key), prefix: key.slice(0, 12), name, userId, tier: req.auth!.tier })
    .returning();
  const body: CreatedApiKey = { ...toInfo(row), key };
  res.status(201).json(body);
}));

keysRouter.delete("/v1/keys/:id", requireUser, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return sendError(res, 400, "Invalid key id.");
  const [row] = await db
    .update(apiKeys)
    .set({ isActive: false })
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, req.auth!.userId)))
    .returning();
  if (!row) return sendError(res, 404, "Key not found.");
  res.json(toInfo(row));
}));
