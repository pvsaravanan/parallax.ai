import { describe, expect, it } from "vitest";
import { computeRatings, expectedScore, type VoteRecord } from "../src/services/elo.js";

const repeat = (n: number, v: VoteRecord) => Array.from({ length: n }, () => v);

describe("Bradley–Terry ELO", () => {
  it("rates every model 1000 with no votes", () => {
    const r = computeRatings([1, 2, 3], []);
    for (const id of [1, 2, 3]) expect(r.get(id)!.elo).toBeCloseTo(1000, 6);
  });

  it("ranks the model that wins more higher", () => {
    const votes = [...repeat(30, { modelAId: 1, modelBId: 2, winner: "A" }), ...repeat(10, { modelAId: 1, modelBId: 2, winner: "B" })];
    const r = computeRatings([1, 2], votes);
    expect(r.get(1)!.elo).toBeGreaterThan(r.get(2)!.elo);
    // 3:1 odds is ~191 Elo points; the prior shrinks it a little.
    const gap = r.get(1)!.elo - r.get(2)!.elo;
    expect(gap).toBeGreaterThan(150);
    expect(gap).toBeLessThan(191);
  });

  it("does not depend on vote order", () => {
    const votes: VoteRecord[] = [
      ...repeat(5, { modelAId: 1, modelBId: 2, winner: "A" }),
      ...repeat(3, { modelAId: 2, modelBId: 3, winner: "A" }),
      ...repeat(4, { modelAId: 3, modelBId: 1, winner: "TIE" }),
    ];
    const a = computeRatings([1, 2, 3], votes);
    const b = computeRatings([1, 2, 3], [...votes].reverse());
    for (const id of [1, 2, 3]) expect(a.get(id)!.elo).toBeCloseTo(b.get(id)!.elo, 6);
  });

  it("is symmetric in sides: B winning as B equals A winning as A", () => {
    const a = computeRatings([1, 2], repeat(10, { modelAId: 1, modelBId: 2, winner: "A" }));
    const b = computeRatings([1, 2], repeat(10, { modelAId: 2, modelBId: 1, winner: "B" }));
    expect(a.get(1)!.elo).toBeCloseTo(b.get(1)!.elo, 6);
  });

  it("treats ties and both-bad as draws", () => {
    const r = computeRatings([1, 2], [...repeat(5, { modelAId: 1, modelBId: 2, winner: "TIE" }), ...repeat(5, { modelAId: 1, modelBId: 2, winner: "BOTH_BAD" })]);
    expect(r.get(1)!.elo).toBeCloseTo(r.get(2)!.elo, 6);
    expect(r.get(1)!.ties).toBe(10);
  });

  it("keeps undefeated models finite", () => {
    const r = computeRatings([1, 2], repeat(50, { modelAId: 1, modelBId: 2, winner: "A" }));
    expect(Number.isFinite(r.get(1)!.elo)).toBe(true);
  });

  it("narrows the confidence interval as votes accumulate", () => {
    const few = computeRatings([1, 2], repeat(4, { modelAId: 1, modelBId: 2, winner: "TIE" }));
    const many = computeRatings([1, 2], repeat(400, { modelAId: 1, modelBId: 2, winner: "TIE" }));
    expect(many.get(1)!.ci95).toBeLessThan(few.get(1)!.ci95 / 3);
  });

  it("ignores votes for unknown models and self-matches", () => {
    const r = computeRatings([1, 2], [{ modelAId: 1, modelBId: 9, winner: "A" }, { modelAId: 1, modelBId: 1, winner: "A" }]);
    expect(r.get(1)!.votes).toBe(0);
  });

  it("expected score is 0.5 for equal ratings and ~0.76 at +200", () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5);
    expect(expectedScore(1200, 1000)).toBeCloseTo(0.76, 2);
  });
});
