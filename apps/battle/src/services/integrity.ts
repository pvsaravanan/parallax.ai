import type { BattleSession } from "../db/schema.js";

export const MIN_TURNS_TO_VOTE = 1;
export const MAX_TURNS = 10;
export const MAX_VOTES_PER_HOUR = 30;
export const MAX_BATTLES_PER_HOUR = 60;
/** Votes cast faster than this after the last response are treated as not having read it. */
export const MIN_SECONDS_AFTER_RESPONSE = 2;

export type VoteRejection =
  | "not_found"
  | "not_owner"
  | "already_voted"
  | "too_few_turns"
  | "too_fast"
  | "rate_limited";

export interface VoteContext {
  session: Pick<BattleSession, "userId" | "status" | "aTurns" | "bTurns"> | undefined;
  userId: string;
  votesLastHour: number;
  /** When the last streamed response finished, if known. */
  lastResponseAt: Date | null;
  now?: Date;
}

/** Anti-manipulation checks at the vote ingestion boundary. Pure, so the invariants are testable. */
export function checkVote(ctx: VoteContext): VoteRejection | null {
  const { session } = ctx;
  if (!session) return "not_found";
  if (session.userId !== ctx.userId) return "not_owner";
  if (session.status !== "active") return "already_voted";
  if (Math.min(session.aTurns, session.bTurns) < MIN_TURNS_TO_VOTE) return "too_few_turns";
  if (ctx.votesLastHour >= MAX_VOTES_PER_HOUR) return "rate_limited";
  if (ctx.lastResponseAt) {
    const elapsed = ((ctx.now ?? new Date()).getTime() - ctx.lastResponseAt.getTime()) / 1000;
    if (elapsed < MIN_SECONDS_AFTER_RESPONSE) return "too_fast";
  }
  return null;
}

export const REJECTION_MESSAGES: Record<VoteRejection, { status: number; message: string }> = {
  not_found: { status: 404, message: "Battle not found." },
  not_owner: { status: 403, message: "This battle belongs to another user." },
  already_voted: { status: 409, message: "This battle already has a vote." },
  too_few_turns: { status: 400, message: `Get a response from both models before voting.` },
  too_fast: { status: 429, message: "Take a moment to read both responses before voting." },
  rate_limited: { status: 429, message: `Vote limit reached (${MAX_VOTES_PER_HOUR} per hour). Try again later.` },
};

/** Count of user messages: one turn per user message in the conversation sent to a side. */
export function turnsIn(messages: { role: string }[]): number {
  return messages.filter((m) => m.role === "user").length;
}
