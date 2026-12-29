import { describe, expect, it } from "vitest";
import { pickPair } from "../src/services/pairing.js";

function seeded(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

describe("pairing", () => {
  it("always returns two distinct models", () => {
    const rand = seeded(1);
    const pool = [1, 2, 3, 4].map((id) => ({ id, voteCount: 0 }));
    for (let i = 0; i < 500; i++) {
      const [a, b] = pickPair(pool, rand);
      expect(a.id).not.toBe(b.id);
    }
  });

  it("favors models with fewer votes", () => {
    const rand = seeded(7);
    const pool = [{ id: 1, voteCount: 0 }, { id: 2, voteCount: 10_000 }, { id: 3, voteCount: 10_000 }];
    let withNew = 0;
    for (let i = 0; i < 1000; i++) if (pickPair(pool, rand).some((m) => m.id === 1)) withNew++;
    expect(withNew).toBeGreaterThan(900);
  });

  it("needs at least two models", () => {
    expect(() => pickPair([{ id: 1, voteCount: 0 }])).toThrow();
  });
});
