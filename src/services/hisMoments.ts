/**
 * HIS MOMENTS — on each move, the one or two things Naroditsky would talk
 * about, or nothing (David 2026-12-05: "Get my app sounding like him!").
 *
 * Measured against his speedrun transcripts (19 games, the words cut per move
 * from the video bank's timestamps): he lets routine moves pass, and when he
 * speaks it is because something happened — a slip, a tactic, the material
 * changing, a real choice, a new structure, the opening named, a plan, the
 * verdict moving, a weak square. Review handed every computed fact to the
 * voice, so his one idea was buried under board descriptions ("Their resource
 * is the knight: from f6 it hits your pawn on e4" on 2…c5).
 *
 * Each review facet belongs to one moment. A move speaks its highest-ranked
 * moments, one fact each, at most MAX_MOMENTS; a move with no moment says
 * nothing. The facts are computed elsewhere — this only decides which speak.
 */
import type { FacetTag } from './reviewFacetRank';

/** The moments he speaks for, in the order he gives them weight. */
export type HisMoment =
  | 'slip' | 'tactic' | 'material' | 'purpose' | 'choice' | 'structure' | 'opening' | 'plan' | 'verdict' | 'squares';

/** Lower comes first. */
export const MOMENT_RANK: Record<HisMoment, number> = {
  slip: 0, tactic: 1, material: 2, purpose: 2.5, choice: 3, structure: 4, opening: 5, plan: 6, verdict: 7, squares: 8,
};

/** 🔓 ALWAYS SPEAK (David 2026-12-05: "There should be an always speak option
 *  for you so it's not silent on green moves"): on, a move with none of his
 *  moments still says its door's first fact, so a test walk shows what the
 *  coach would have said on every quiet move. The moments still decide the
 *  ORDER and the cap; only the silence is lifted. Flip with `setAlwaysSpeak`. */
let alwaysSpeak = true;
export function setAlwaysSpeak(on: boolean): void { alwaysSpeak = on; }
export function alwaysSpeaks(): boolean { return alwaysSpeak; }

/** At most this many moments a move: his turns carry one idea, sometimes two. */
export const MAX_MOMENTS = 2;

/** Every facet's moment, or null for a description he leaves out. A Record
 *  over the union, so a new facet must answer before it compiles. */
export const FACET_MOMENT: Record<FacetTag, HisMoment | null> = {
  // The slip and why: the cost, the fundamental crossed, the tempting move refuted.
  quality: 'slip', principle: 'slip', refuted: 'slip', 'common-wrong': 'slip', 'capture-choice': 'slip',
  bluff: 'slip', 'false-alarm': 'slip', 'their-cost': 'slip', 'opening-cost': 'slip',
  // Forcing play, calculated.
  forced: 'tactic', tactic: 'tactic', trapped: 'tactic', sac: 'tactic', 'sac-why': 'tactic',
  'trap-ahead': 'tactic', 'trap-set': 'tactic', threat: 'tactic',
  'king-read': 'tactic',
  // What the move is FOR, when it is for something: the move's job, already
  // silent on a routine move (`routineMove` marks the stock phrases restated).
  'move-job': 'purpose',
  // The material count and the trades.
  count: 'material', trade: 'material', 'trade-idea': 'material', 'defence-idea': 'material',
  // A real choice.
  contrast: 'choice', 'push-or-hold': 'choice', 'plan-race': 'choice', 'rule-exception': 'choice',
  // A structure named, judged, with its plan.
  structure: 'structure', judgement: 'structure', passer: 'structure', minority: 'structure', 'opposite-bishops': 'structure', 'pawn-break': 'structure', compensation: 'material', 'their-trigger': 'tactic', 'plan-steps': 'plan',
  badbishop: 'structure', complex: 'structure', rook7: 'structure',
  // The opening: its name, its road, the move order.
  opening: 'opening', 'opening-story': 'opening', 'opening-fork': 'opening', 'opening-theirs': 'opening',
  equivalence: 'opening', 'move-order': 'opening', timing: 'opening',
  // The plan from here, in order.
  'plan-now': 'plan', 'plan-line': 'plan', 'plan-arc': 'plan', 'plan-middlegame': 'plan', 'plan-worst-piece': 'plan',
  // The verdict when it moves, the endgame's technique.
  status: 'verdict', 'game-end': 'verdict', endgame: 'verdict', technique: 'verdict',
  // Weak squares and targets.
  'opp-target': 'squares', worst: 'squares',
  // Descriptions he leaves out: what the move does on the board, the eval
  // swing in numbers, stock principles, habits recited, the reply tree.
  move: null, praise: null, eval: null, delta: null, does: null, loose: null, royal: null, king: null,
  note: null, verdict: null, rule: null, nugget: null, point: null, stopped: null,
  'their-habit': null, 'your-habit': null, held: null, 'last-here': null, 'opp-dev': null, 'their-read': null,
  'prevent-test': null, murky: null, 'attack-pattern': null, stock: null, kick: null, castling: null,
  consequence: null, method: null, priority: null, how: null, 'reply-tree': null,
};

/** Which of a move's facts speak: the highest-ranked moments, one fact each
 *  (the first the door ordered), at most MAX_MOMENTS. A fact with no facet
 *  (a line the door added itself) keeps its place only beside a moment. */
export function pickMoments(parts: ReadonlyArray<{ k: number; tag: FacetTag | null }>, inOpening = false): Set<number> {
  const best = new Map<HisMoment, number>();
  for (const p of parts) {
    const m = p.tag ? FACET_MOMENT[p.tag] : null;
    if (m && !best.has(m)) best.set(m, p.k);
  }
  // In the opening the opening itself is what he talks about, after a slip
  // or a tactic: its name, its road, the move order.
  const rank = (m: HisMoment): number => (inOpening && m === 'opening' ? 1.5 : MOMENT_RANK[m]);
  const chosen = [...best.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).slice(0, MAX_MOMENTS);
  if (chosen.length === 0 && alwaysSpeak && parts.length > 0) return new Set([parts[0].k]);
  return new Set(chosen.map(([, k]) => k));
}
