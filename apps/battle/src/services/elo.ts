/**
 * ELO ratings from the vote log, fitted as a Bradley–Terry model (as public LLM arenas do),
 * instead of sequential online Elo updates: the result is independent of vote order and
 * comes with a standard error per model.
 *
 * - "A" / "B" is a win for that side; "TIE" and "BOTH_BAD" count as a draw (half a win each).
 * - Each model also plays one virtual draw against a fixed 1000-rated anchor. This prior keeps
 *   ratings finite for models that have only won or only lost, and pulls models with few votes
 *   toward 1000.
 * - Ratings are on the Elo scale (400 points = 10x odds), shifted so the mean is 1000.
 */

export type Outcome = "A" | "B" | "TIE" | "BOTH_BAD";

export interface VoteRecord {
  modelAId: number;
  modelBId: number;
  winner: Outcome;
}

export interface Rating {
  modelId: number;
  elo: number;
  /** Half-width of the ~95% confidence interval, in Elo points. */
  ci95: number;
  votes: number;
  wins: number;
  losses: number;
  ties: number;
}

const SCALE = 400 / Math.LN10; // natural-log strength -> Elo points
const PRIOR_GAMES = 1;

export function computeRatings(modelIds: number[], votes: VoteRecord[], opts: { iterations?: number } = {}): Map<number, Rating> {
  const ids = [...new Set(modelIds)];
  const index = new Map(ids.map((id, i) => [id, i]));
  const n = ids.length;
  const games = Array.from({ length: n }, () => new Float64Array(n));
  const score = new Float64Array(n); // wins + 0.5 * draws
  const wins = new Int32Array(n);
  const losses = new Int32Array(n);
  const ties = new Int32Array(n);

  for (const v of votes) {
    const a = index.get(v.modelAId);
    const b = index.get(v.modelBId);
    if (a === undefined || b === undefined || a === b) continue;
    games[a][b]++;
    games[b][a]++;
    if (v.winner === "A") {
      score[a] += 1;
      wins[a]++;
      losses[b]++;
    } else if (v.winner === "B") {
      score[b] += 1;
      wins[b]++;
      losses[a]++;
    } else {
      score[a] += 0.5;
      score[b] += 0.5;
      ties[a]++;
      ties[b]++;
    }
  }

  // Minorization–maximization (Hunter, 2004). Strengths p_i > 0; the anchor has strength 1.
  let p = new Float64Array(n).fill(1);
  const iterations = opts.iterations ?? 500;
  for (let it = 0; it < iterations; it++) {
    const next = new Float64Array(n);
    let maxChange = 0;
    for (let i = 0; i < n; i++) {
      let denom = PRIOR_GAMES / (p[i] + 1);
      for (let j = 0; j < n; j++) if (games[i][j]) denom += games[i][j] / (p[i] + p[j]);
      next[i] = (score[i] + PRIOR_GAMES * 0.5) / denom;
      maxChange = Math.max(maxChange, Math.abs(Math.log(next[i] / p[i])));
    }
    p = next;
    if (maxChange < 1e-9) break;
  }

  const logP = Array.from(p, (x) => Math.log(x));
  const meanLog = n ? logP.reduce((s, x) => s + x, 0) / n : 0;

  const out = new Map<number, Rating>();
  for (let i = 0; i < n; i++) {
    // Fisher information for log-strength i, holding the others fixed.
    let info = (PRIOR_GAMES * p[i]) / (p[i] + 1) ** 2;
    for (let j = 0; j < n; j++) if (games[i][j]) info += (games[i][j] * p[i] * p[j]) / (p[i] + p[j]) ** 2;
    out.set(ids[i], {
      modelId: ids[i],
      elo: 1000 + SCALE * (logP[i] - meanLog),
      ci95: 1.96 * SCALE / Math.sqrt(info),
      votes: wins[i] + losses[i] + ties[i],
      wins: wins[i],
      losses: losses[i],
      ties: ties[i],
    });
  }
  return out;
}

/** Probability that A beats B under the fitted model. */
export function expectedScore(eloA: number, eloB: number): number {
  return 1 / (1 + 10 ** ((eloB - eloA) / 400));
}
