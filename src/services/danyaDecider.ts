// THE LEARNED DECIDER (David 2026-12-17: "build the structure so we can start
// training it on what little we do have so we can get proof of concept").
//
// One score per fact: how likely this fact is one of the ideas he teaches on
// this board. The weights are FITTED offline (`scripts/danya-train/train.py`)
// on his tagged ideas placed on real boards, and written to
// `src/data/danya-decider-weights.json` — numbers per feature name, never a
// word of his (gate: danyaDecider.test.ts). At runtime the score is a pure
// function of the fact and its board: same input, same output.
//
// THE FEATURES MIRROR THE TRAINER ONE FOR ONE. A feature added here and not
// there (or the reverse) is silently zero on one side; the parity test holds
// the two to the same numbers on recorded rows.
import weightsJson from '../data/danya-decider-weights.json';
import { stakeValue } from './factStakes';
import { isProof } from './proof';
import type { ThoughtFact } from './thoughtComposer';

export interface DeciderWeights {
  version: string;
  bias: number;
  w: Record<string, number>;
}
export const DECIDER_WEIGHTS: DeciderWeights = weightsJson as DeciderWeights;

/** What the decider knows of the board a fact is said on. */
export interface DeciderBoard {
  /** The move just played, in UCI. */
  played: string;
  /** Its ply in the game (1 = White's first move). */
  ply: number;
  /** The student made it. */
  own: boolean;
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** The move a fact is about, from its first claim that names one, and that
 *  claim's family. */
export function factMove(f: Pick<ThoughtFact, 'claims'>): { move: string | null; family: string } {
  for (const c of f.claims) {
    const p = c.split(':');
    if (p.length > 1 && UCI.test(p[1])) return { move: p[1], family: p[0] };
  }
  return { move: null, family: f.claims.length ? f.claims[0].split(':')[0] : 'none' };
}

export const phaseOfPly = (ply: number): 'open' | 'mid' | 'end' => (ply <= 24 ? 'open' : ply <= 60 ? 'mid' : 'end');

/** What the decider reads of a fact — the trainer's dump row has exactly these fields. */
export interface FactView {
  source: string;
  computer: string;
  idea: string;
  step: string;
  claims: readonly string[];
  weight: number;
  /** `stakeValue(stakes) ?? 0`. */
  sv: number;
  /** 'exact' | 'engine' | the named reason it has no proof. */
  proof: string;
  restates: boolean;
}

export function factView(f: ThoughtFact): FactView {
  return {
    source: f.source, computer: f.computer, idea: f.idea, step: f.step, claims: f.claims, weight: f.weight,
    sv: stakeValue(f.stakes) ?? 0,
    proof: isProof(f.proof) ? (f.proof.exact ? 'exact' : 'engine') : String(f.proof.none),
    restates: f.restates === true,
  };
}

/** The features of one fact; `rank` is its place by stakes among the board's facts (0 = highest). */
export function deciderFeatures(f: FactView, board: DeciderBoard, rank: number): Record<string, number> {
  const { move, family } = factMove(f);
  const role = !move ? 'none' : move === board.played ? 'played' : 'other';
  const ph = phaseOfPly(board.ply);
  return {
    [`src=${f.source}`]: 1,
    [`comp=${f.computer}`]: 1,
    [`idea=${f.idea}`]: 1,
    [`step=${f.step}`]: 1,
    [`pre=${family}`]: 1,
    [`role=${role}`]: 1,
    [`ph=${ph}`]: 1,
    [`own=${board.own ? 'True' : 'False'}`]: 1,
    [`proof=${f.proof}`]: 1,
    w: f.weight / 100,
    sv: Math.min(f.sv, 3000) / 3000,
    rank: Math.min(rank, 20) / 20,
    restates: f.restates ? 1 : 0,
    [`role*idea=${role}/${f.idea}`]: 1,
    [`ph*idea=${ph}/${f.idea}`]: 1,
  };
}

/** The probability-scale score (logistic) of every fact on a board, in the facts' order. */
export function deciderScores(facts: readonly FactView[], board: DeciderBoard, weights: DeciderWeights = DECIDER_WEIGHTS): number[] {
  const order = facts.map((f, i) => ({ i, sv: f.sv })).sort((a, b) => b.sv - a.sv || a.i - b.i);
  const rankOf = new Map(order.map((o, r) => [o.i, r]));
  return facts.map((f, i) => {
    let z = weights.bias;
    for (const [k, v] of Object.entries(deciderFeatures(f, board, rankOf.get(i) ?? 0))) z += (weights.w[k] ?? 0) * v;
    return 1 / (1 + Math.exp(-z));
  });
}
