import { randomUUID } from "node:crypto";
import { Router } from "express";
import { eq } from "drizzle-orm";
import type { ApiTier, AuthResponse, AuthUser } from "@parallax/shared";
import { hashPassword, signSession, verifyPassword } from "@parallax/shared/server";
import { db } from "../db/index.js";
import { users, type User } from "../db/schema.js";
import { asyncHandler, sendError } from "../http.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimit } from "../middleware/rateLimit.js";

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function issue(user: AuthUser): AuthResponse {
  const token = signSession({ sub: user.id, email: user.email, name: user.displayName, guest: user.isGuest, tier: user.tier });
  return { token, user };
}

const toAuthUser = (u: User): AuthUser => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  isGuest: false,
  tier: u.tier as ApiTier,
});

authRouter.post("/v1/auth/signup", authRateLimit, asyncHandler(async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const displayName = String(req.body?.displayName ?? "").trim() || email.split("@")[0];
  if (!EMAIL_RE.test(email)) return sendError(res, 400, "Enter a valid email address.");
  if (password.length < 8) return sendError(res, 400, "Password must be at least 8 characters.");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return sendError(res, 409, "An account with this email already exists.", "email_taken");
  const [user] = await db
    .insert(users)
    .values({ id: `usr_${randomUUID()}`, email, passwordHash: await hashPassword(password), displayName: displayName.slice(0, 80) })
    .returning();
  res.status(201).json(issue(toAuthUser(user)));
}));

authRouter.post("/v1/auth/login", authRateLimit, asyncHandler(async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  // Same message either way: do not reveal which emails have accounts.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return sendError(res, 401, "Incorrect email or password.", "invalid_credentials");
  }
  res.json(issue(toAuthUser(user)));
}));

/** Guests can chat and vote without an account; they get a stable id for the life of the token. */
authRouter.post("/v1/auth/guest", authRateLimit, (_req, res) => {
  const id = `guest_${randomUUID()}`;
  res.json(issue({ id, email: null, displayName: "Guest", isGuest: true, tier: "free" }));
});

authRouter.get("/v1/auth/me", requireAuth, (req, res) => {
  const a = req.auth;
  if (a?.kind !== "session") return sendError(res, 400, "This endpoint needs a session token, not an API key.");
  const user: AuthUser = { id: a.userId, email: a.email, displayName: a.name, isGuest: a.guest, tier: a.tier };
  res.json({ user });
});
