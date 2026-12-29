export interface PairCandidate {
  id: number;
  voteCount: number;
}

/**
 * Picks two distinct models at random, favoring models with fewer votes
 * (weight 1/sqrt(votes + 1)) so new versions collect enough battles to rank.
 */
export function pickPair<T extends PairCandidate>(candidates: T[], random: () => number = Math.random): [T, T] {
  if (candidates.length < 2) throw new Error("At least two models are needed for a battle");
  const weight = (c: T) => 1 / Math.sqrt(Math.max(0, c.voteCount) + 1);
  const draw = (pool: T[]): T => {
    const total = pool.reduce((s, c) => s + weight(c), 0);
    let r = random() * total;
    for (const c of pool) {
      r -= weight(c);
      if (r <= 0) return c;
    }
    return pool[pool.length - 1];
  };
  const first = draw(candidates);
  const second = draw(candidates.filter((c) => c.id !== first.id));
  // Randomize sides so position carries no information.
  return random() < 0.5 ? [first, second] : [second, first];
}
