import { Router } from "express";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { PROMPT_CATEGORIES, type BattleReveal, type BattleStartResponse, type ChatMessage, type ModelFamily, type PromptCategory, type VoteOption } from "@parallax/shared";
import { db } from "../db/index.js";
import { battleSessions, models, votes } from "../db/schema.js";
import { asyncHandler, requireSession, sendError } from "../http.js";
import { fetchCatalog, streamFromGateway } from "../services/gatewayClient.js";
import { MAX_BATTLES_PER_HOUR, MAX_TURNS, REJECTION_MESSAGES, checkVote, turnsIn } from "../services/integrity.js";
import { pickPair } from "../services/pairing.js";

export const battleRouter = Router();

const CATEGORY_IDS = new Set<string>(PROMPT_CATEGORIES.map((c) => c.id));
const VOTE_OPTIONS = new Set<VoteOption>(["A", "B", "TIE", "BOTH_BAD"]);
const HOUR = 3_600_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

battleRouter.post("/v1/battle/start", requireSession, asyncHandler(async (req, res) => {
  const userId = req.session!.sub;
  const rawCategory = req.body?.category;
  const category = typeof rawCategory === "string" && CATEGORY_IDS.has(rawCategory) ? (rawCategory as PromptCategory) : null;

  const [{ recent }] = await db
    .select({ recent: count() })
    .from(battleSessions)
    .where(and(eq(battleSessions.userId, userId), gte(battleSessions.startedAt, new Date(Date.now() - HOUR))));
  if (recent >= MAX_BATTLES_PER_HOUR) return sendError(res, 429, "Too many battles this hour. Try again later.", "rate_limited");

  let candidates = await db.select().from(models).where(eq(models.isActive, true));
  // Prefer models the gateway can really serve; fall back to all (mock output) in development.
  const catalog = await fetchCatalog();
  if (catalog) {
    const inCatalog = new Set(catalog.map((m) => m.id));
    const available = new Set(catalog.filter((m) => m.available).map((m) => m.id));
    candidates = candidates.filter((m) => inCatalog.has(m.name));
    const live = candidates.filter((m) => available.has(m.name));
    if (live.length >= 2) candidates = live;
  }
  if (candidates.length < 2) return sendError(res, 503, "Not enough models are available for a battle right now.");

  const [a, b] = pickPair(candidates.map((m) => ({ ...m, voteCount: m.voteCount ?? 0 })));
  const [session] = await db.insert(battleSessions).values({ modelAId: a.id, modelBId: b.id, userId, category }).returning();
  const body: BattleStartResponse = { sessionId: session.id, category };
  res.status(201).json(body);
}));

/** Streams one side's reply as SSE of `{ content }` deltas only, so nothing identifies the model. */
battleRouter.post("/v1/battle/:id/turn", requireSession, asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!UUID_RE.test(id)) return sendError(res, 404, "Battle not found.");
  const side = req.body?.side;
  if (side !== "A" && side !== "B") return sendError(res, 400, "`side` must be 'A' or 'B'.");
  const raw = req.body?.messages;
  if (!Array.isArray(raw) || raw.length === 0) return sendError(res, 400, "`messages` must be a non-empty array.");
  const messages: ChatMessage[] = [];
  for (const m of raw) {
    if (!m || !["user", "assistant", "system"].includes(m.role) || typeof m.content !== "string") {
      return sendError(res, 400, "Each message needs a `role` and string `content`.");
    }
    messages.push({ role: m.role, content: m.content });
  }
  if (messages[messages.length - 1].role !== "user") return sendError(res, 400, "The last message must be from the user.");
  const turns = turnsIn(messages);
  if (turns > MAX_TURNS) return sendError(res, 400, `Battles are limited to ${MAX_TURNS} turns. Vote to see the models.`);

  const [session] = await db.select().from(battleSessions).where(eq(battleSessions.id, id)).limit(1);
  if (!session || session.userId !== req.session!.sub) return sendError(res, 404, "Battle not found.");
  if (session.status !== "active") return sendError(res, 409, "This battle is over. Start a new one.");
  const [model] = await db.select().from(models).where(eq(models.id, side === "A" ? session.modelAId : session.modelBId)).limit(1);
  if (!model) return sendError(res, 500, "Battle model missing.");

  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let produced = false;
  try {
    for await (const content of streamFromGateway(model.name, messages, req.session!.sub, controller.signal)) {
      produced = true;
      res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }
  } catch (err) {
    if (controller.signal.aborted) return;
    console.error(`[battle] ${id} side ${side} failed:`, (err as Error).message);
    res.write(`data: ${JSON.stringify({ error: "This model failed to respond. Try again or start a new battle." })}\n\n`);
    return res.end();
  }

  if (produced) {
    // SET expressions all see the old row, so compute both new counts explicitly.
    const newA = side === "A" ? sql`greatest(${battleSessions.aTurns}, ${turns})` : sql`${battleSessions.aTurns}`;
    const newB = side === "B" ? sql`greatest(${battleSessions.bTurns}, ${turns})` : sql`${battleSessions.bTurns}`;
    await db
      .update(battleSessions)
      .set({ aTurns: newA, bTurns: newB, turnCount: sql`least(${newA}, ${newB})`, lastResponseAt: new Date() })
      .where(eq(battleSessions.id, id));
  }
  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
}));

battleRouter.post("/v1/battle/:id/vote", requireSession, asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!UUID_RE.test(id)) return sendError(res, 404, "Battle not found.");
  const winner = req.body?.winner as VoteOption;
  if (!VOTE_OPTIONS.has(winner)) return sendError(res, 400, "`winner` must be one of A, B, TIE, BOTH_BAD.");
  const userId = req.session!.sub;

  const result = await db.transaction(async (tx) => {
    // Lock the session so two concurrent votes cannot both pass the checks.
    const [session] = await tx.select().from(battleSessions).where(eq(battleSessions.id, id)).for("update").limit(1);
    const [{ recent }] = await tx
      .select({ recent: count() })
      .from(votes)
      .where(and(eq(votes.userId, userId), gte(votes.createdAt, new Date(Date.now() - HOUR))));
    const rejection = checkVote({ session, userId, votesLastHour: recent, lastResponseAt: session?.lastResponseAt ?? null });
    if (rejection) return { rejection } as const;
    await tx.insert(votes).values({ sessionId: id, modelAId: session!.modelAId, modelBId: session!.modelBId, winner, category: session!.category, userId });
    await tx.update(battleSessions).set({ status: "completed", endedAt: new Date() }).where(eq(battleSessions.id, id));
    return { session: session! } as const;
  });

  if ("rejection" in result) {
    const r = REJECTION_MESSAGES[result.rejection!];
    // Do not reveal that a battle exists for someone else.
    return sendError(res, result.rejection === "not_owner" ? 404 : r.status, result.rejection === "not_owner" ? "Battle not found." : r.message, result.rejection);
  }
  res.json(await reveal(result.session.id, result.session.modelAId, result.session.modelBId, winner));
}));

/** Session status. Model identities appear only once the battle has a vote. */
battleRouter.get("/v1/battle/:id", requireSession, asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!UUID_RE.test(id)) return sendError(res, 404, "Battle not found.");
  const [session] = await db.select().from(battleSessions).where(eq(battleSessions.id, id)).limit(1);
  if (!session || session.userId !== req.session!.sub) return sendError(res, 404, "Battle not found.");
  const base = { sessionId: session.id, status: session.status, category: session.category, turnCount: session.turnCount };
  if (session.status !== "completed") return res.json(base);
  const [vote] = await db.select().from(votes).where(eq(votes.sessionId, id)).limit(1);
  res.json({ ...base, reveal: await reveal(session.id, session.modelAId, session.modelBId, vote.winner as VoteOption) });
}));

async function reveal(sessionId: string, aId: number, bId: number, winner: VoteOption): Promise<BattleReveal> {
  const rows = await db.select().from(models).where(sql`${models.id} in (${aId}, ${bId})`);
  const pick = (mid: number) => {
    const m = rows.find((r) => r.id === mid)!;
    return { id: m.id, name: m.name, family: m.family as ModelFamily };
  };
  return { sessionId, winner, modelA: pick(aId), modelB: pick(bId) };
}
