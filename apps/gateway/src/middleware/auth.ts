import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { eq, and } from "drizzle-orm";
import type { ApiTier } from "@parallax/shared";
import { bearerToken, verifySession } from "@parallax/shared/server";
import { db } from "../db/index.js";
import { apiKeys } from "../db/schema.js";
import { sendError } from "../http.js";

export type AuthContext =
  | { kind: "key"; apiKeyId: number; userId: string; tier: ApiTier }
  | { kind: "session"; userId: string; tier: ApiTier; guest: boolean; email: string | null; name: string }
  | { kind: "internal"; userId: string; tier: ApiTier };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      // Set by the chat route, read by the metering middleware.
      apiKeyId?: number;
      modelId?: string;
      promptTokens?: number;
      completionTokens?: number;
    }
  }
}

export const API_KEY_PREFIX = "prlx_";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function isInternal(req: Request): boolean {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  const given = req.header("x-internal-token");
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function resolve(req: Request): Promise<AuthContext | null> {
  if (isInternal(req)) {
    return { kind: "internal", userId: req.header("x-on-behalf-of") ?? "internal", tier: "enterprise" };
  }
  const token = bearerToken(req.header("authorization"));
  if (!token) return null;

  if (token.startsWith(API_KEY_PREFIX)) {
    const [key] = await db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, hashApiKey(token)), eq(apiKeys.isActive, true)))
      .limit(1);
    if (!key) return null;
    // Fire-and-forget: last-used is informational.
    db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id)).catch(() => {});
    return { kind: "key", apiKeyId: key.id, userId: key.userId, tier: key.tier as ApiTier };
  }

  const claims = verifySession(token);
  if (!claims) return null;
  return {
    kind: "session",
    userId: claims.sub,
    tier: claims.tier,
    guest: claims.guest,
    email: claims.email,
    name: claims.name,
  };
}

/** Accepts an API key, a session token (signed-in or guest) or the internal service token. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = await resolve(req);
    if (!auth) {
      return sendError(res, 401, "Invalid or missing credentials. Pass `Authorization: Bearer prlx_...`.", "invalid_api_key");
    }
    req.auth = auth;
    if (auth.kind === "key") req.apiKeyId = auth.apiKeyId;
    next();
  } catch (err) {
    next(err);
  }
}

/** Console routes: a signed-in (non-guest) user session only. */
export async function requireUser(req: Request, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    if (req.auth?.kind !== "session" || req.auth.guest) {
      return sendError(res, 401, "Sign in to manage API keys and usage.", "login_required");
    }
    next();
  });
}
