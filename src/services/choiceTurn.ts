// THE CHOICE TURN (David 2026-12-04, the one-game prototype): Danya's unit is
// a choice between two or three moves, and a fact is said only when it is the
// DIFFERENCE between them ("Bd3 is weaker than Bc4 because it doesn't hit the
// knight on d5"). The board computers already say what each move does; this
// reads them for each candidate on the same board and keeps what one move does
// that the other does not. Nothing here computes chess of its own: the
// candidates and their lines are the engine's, the facts are the computers'.
import { Chess } from 'chess.js';
import type { AnalysisLine } from '../types';
import type { ThoughtFact } from './thoughtComposer';

/** One move weighed: its SAN, its score in the mover's view, its line. */
export interface Candidate {
  san: string;
  /** Centipawns in the MOVER's view. */
  cp: number;
  /** The engine line from this move on, in SAN (the move first). */
  line: string[];
}

/** The facts a computer said about one candidate, keyed by what they claim. */
export type FactsFor = (c: Candidate) => ThoughtFact[];

/** What a fact claims, without the moving piece's own squares: two moves that
 *  both "develop" or both "fight for d5" make the same claim. */
function claimOf(f: ThoughtFact, own: ReadonlySet<string>): string {
  const sq = [...new Set(f.squares)].filter((s) => !own.has(s)).sort().join(',');
  return `${f.idea}|${sq}`;
}

function moveSquares(fen: string, san: string): Set<string> {
  try { const m = new Chess(fen).move(san); return new Set([m.from, m.to]); } catch { return new Set(); }
}

/** THE DIFFERENCE: the facts of `a` no fact of `b` makes, and the reverse.
 *  Only the move's own steps and the tactics — the standing reads of the board
 *  are true after either move and are never the difference. */
export function differingFacts(fen: string, a: Candidate, b: Candidate, factsFor: FactsFor): { a: ThoughtFact[]; b: ThoughtFact[] } {
  const STEPS = new Set(['yours', 'theirs', 'choices', 'notYet', 'line', 'danger']);
  const keep = (f: ThoughtFact): boolean => STEPS.has(f.step) && f.text.trim().length > 0 && f.restates !== true;
  const fa = factsFor(a).filter(keep);
  const fb = factsFor(b).filter(keep);
  const ka = new Set(fa.map((f) => claimOf(f, moveSquares(fen, a.san))));
  const kb = new Set(fb.map((f) => claimOf(f, moveSquares(fen, b.san))));
  return {
    a: fa.filter((f) => !kb.has(claimOf(f, moveSquares(fen, a.san)))),
    b: fb.filter((f) => !ka.has(claimOf(f, moveSquares(fen, b.san)))),
  };
}

/** Is this a moment with a real choice? The best move beats the next by a
 *  margin a player at the rating would feel, or the move played cost that. */
export function isChoice(cands: readonly Candidate[], playedCost: number | null, rating: number): boolean {
  const bar = rating < 1400 ? 70 : rating < 2000 ? 50 : 35;
  if (playedCost !== null && playedCost >= bar) return true;
  return cands.length >= 2 && cands[0].cp - cands[1].cp >= bar;
}

/** The candidates from the engine's fan before the move: the best two, and the
 *  move played when it is neither. Mover's view. */
export function candidatesOf(fen: string, fan: readonly AnalysisLine[], playedSan: string): Candidate[] {
  const mover = new Chess(fen).turn();
  const sign = mover === 'w' ? 1 : -1;
  const toSan = (uciLine: readonly string[]): string[] => {
    const c = new Chess(fen); const out: string[] = [];
    for (const u of uciLine) {
      try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: (u[4] as 'q' | undefined) }); out.push(m.san); } catch { break; }
    }
    return out;
  };
  const all = fan.map((l) => ({ san: toSan(l.moves)[0], cp: sign * l.evaluation, line: toSan(l.moves) })).filter((c) => !!c.san);
  const strip = (s: string): string => s.replace(/[+#!?]/g, '');
  const top = all.slice(0, 2);
  const played = all.find((c) => strip(c.san) === strip(playedSan));
  if (played && !top.some((c) => c.san === played.san)) top.push(played);
  return top;
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** WHAT A LINE DOES TO THE MATERIAL: played from `fen` until the captures stop
 *  (at least `horizon` plies, then on while a capture is still answered). The
 *  pieces each side took, the net for the side that moves first, and the moves
 *  up to the last capture that counted. Pure chess.js. */
export interface LineMaterial {
  /** Pawns, in the first mover's view. */
  net: number;
  /** What the first mover took, and what it lost. */
  took: string[];
  lost: string[];
  /** The line said, to the last capture that settled it. */
  moves: string[];
}

export function lineMaterial(fen: string, line: readonly string[], horizon = 6): LineMaterial {
  const c = new Chess(fen);
  const took: string[] = []; const lost: string[] = [];
  let net = 0; let last = -1;
  for (let i = 0; i < line.length; i++) {
    if (i >= horizon && !(i > 0 && last === i - 1)) break;
    let m;
    try { m = c.move(line[i]); } catch { break; }
    const mine = i % 2 === 0;
    let gain = 0;
    if (m.captured) { gain += VALUE[m.captured]; (mine ? took : lost).push(m.captured); }
    if (m.promotion) gain += VALUE[m.promotion] - 1;
    if (gain) { net += mine ? gain : -gain; last = i; }
  }
  return { net, took, lost, moves: line.slice(0, last + 1) };
}

/** "the queen for a knight", "a pawn", from the pieces lost and taken back. */
export function tradeWords(lost: readonly string[], took: readonly string[]): string {
  const list = (ps: readonly string[]): string => {
    const sorted = [...ps].sort((a, b) => VALUE[b] - VALUE[a]);
    const counts = new Map<string, number>();
    for (const p of sorted) counts.set(p, (counts.get(p) ?? 0) + 1);
    const NUM = ['', 'a', 'two', 'three', 'four'];
    const w = [...counts].map(([p, n]) => n === 1 ? `${'aeiou'.includes(NAME[p][0]) ? 'an' : 'a'} ${NAME[p]}` : `${NUM[n] ?? n} ${NAME[p]}s`);
    return w.length <= 1 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
  };
  // Pieces that cancel (a pawn each way) are not said.
  const l = [...lost]; const t = [...took];
  for (let i = l.length - 1; i >= 0; i--) { const j = t.indexOf(l[i]); if (j >= 0) { t.splice(j, 1); l.splice(i, 1); } }
  if (l.length === 0) return '';
  const big = l.some((p) => p === 'q') ? list(l).replace(/^a queen/, 'your queen') : list(l);
  return t.length ? `${big} for ${list(t)}` : big;
}
