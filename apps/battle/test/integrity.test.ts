import { describe, expect, it } from "vitest";
import { MAX_VOTES_PER_HOUR, MIN_SECONDS_AFTER_RESPONSE, checkVote, turnsIn } from "../src/services/integrity.js";

const session = { userId: "u1", status: "active", aTurns: 1, bTurns: 1 };
const now = new Date("2026-01-01T00:00:10Z");
const longAgo = new Date("2026-01-01T00:00:00Z");

describe("vote integrity", () => {
  it("accepts a vote after both sides answered", () => {
    expect(checkVote({ session, userId: "u1", votesLastHour: 0, lastResponseAt: longAgo, now })).toBeNull();
  });

  it("rejects unknown battles", () => {
    expect(checkVote({ session: undefined, userId: "u1", votesLastHour: 0, lastResponseAt: null })).toBe("not_found");
  });

  it("rejects votes on someone else's battle", () => {
    expect(checkVote({ session, userId: "u2", votesLastHour: 0, lastResponseAt: longAgo, now })).toBe("not_owner");
  });

  it("allows only one vote per battle", () => {
    expect(checkVote({ session: { ...session, status: "completed" }, userId: "u1", votesLastHour: 0, lastResponseAt: longAgo, now })).toBe("already_voted");
  });

  it("enforces the minimum turn count on both sides", () => {
    for (const turns of [{ aTurns: 0, bTurns: 0 }, { aTurns: 1, bTurns: 0 }, { aTurns: 0, bTurns: 3 }]) {
      expect(checkVote({ session: { ...session, ...turns }, userId: "u1", votesLastHour: 0, lastResponseAt: longAgo, now })).toBe("too_few_turns");
    }
  });

  it("rate limits votes per user per hour", () => {
    expect(checkVote({ session, userId: "u1", votesLastHour: MAX_VOTES_PER_HOUR - 1, lastResponseAt: longAgo, now })).toBeNull();
    expect(checkVote({ session, userId: "u1", votesLastHour: MAX_VOTES_PER_HOUR, lastResponseAt: longAgo, now })).toBe("rate_limited");
  });

  it("rejects votes cast before the response could be read", () => {
    const justNow = new Date(now.getTime() - (MIN_SECONDS_AFTER_RESPONSE * 1000 - 1));
    expect(checkVote({ session, userId: "u1", votesLastHour: 0, lastResponseAt: justNow, now })).toBe("too_fast");
  });

  it("counts one turn per user message", () => {
    expect(turnsIn([{ role: "system" }, { role: "user" }, { role: "assistant" }, { role: "user" }])).toBe(2);
  });
});
