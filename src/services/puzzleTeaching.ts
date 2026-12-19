/**
 * puzzleTeaching — what the coach says when a puzzle move is WRONG.
 *
 * David 2026-10-01: "Wire all of the computers in to tactics" → wrong try:
 * "Refute it, keep the answer." Every Tactics board used to answer a wrong try
 * with a canned nudge ("look at what your knight can do"). The board already
 * knows better: the engine's reply to THAT move, played out by the same line
 * computers Learn and Review use (`mateLine`, `lineWins`), else the geometry
 * `whyItFailed` reads with no engine at all.
 *
 * Two rules, both enforced here so no surface can break them:
 *  1. The refutation names THEIR moves only. The line starts with the
 *     opponent's reply to the wrong move, so the right answer is never said.
 *  2. Silence over a guess. No mate, no material, no geometry → null, and the
 *     surface keeps its own nudge.
 *
 * The engine is injected (`analyse`) so the computer is testable and every
 * surface can pass its own engine handle. A LEAF beside lineCalc: no Dexie,
 * no voice.
 */
import { lineShape } from '../utils/andList';
import { Chess } from 'chess.js';
import { lineWins, mateLine, lineArrows } from './lineCalc';
import { boardAnswerUci, errorWhyFor } from './inaccuracyCall';
import { correctionWhy } from './whyUnit';
import { NO_BOARD_CONTEXT } from './whyCauses';
import { loadContestedBar } from './studentRecord';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { db } from '../db/schema';
import { correctionCauseFromBoard } from './mistakeLadder';
import { admitArrows, type ArrowClaim } from './arrowDoor';
import { explainDrillConcept, type PuzzleConceptExplanation } from './puzzleConceptExplanation';
import type { BoardArrow } from '../types';

/** The best line from a position, in UCI, side to move first — and, when the
 *  engine gave one, its score in centipawns from WHITE's side (mate = ±big). */
export type PuzzleLineRead = readonly string[] | {
  moves: readonly string[]; cpWhite: number | null;
  /** The same search two depths shallower — the line's free second read
   *  (`lineTrust`), or null. */
  earlier?: readonly string[] | null;
};
export type PuzzleLineAnalyser = (fen: string) => Promise<PuzzleLineRead | null>;

/** Below this (solver's view, after the wrong move) the win is gone. */
const CHANCE_GONE_CP = 150;

export interface WrongTryRefutation {
  /** mate / material / geometry: what their reply wins. chance-gone: the
   *  move loses nothing but lets the win slip (their reply shown). not-best:
   *  it keeps an edge, and something stronger is there (no line — that would
   *  point at the answer). */
  kind: 'mate' | 'material' | 'geometry' | 'chance-gone' | 'not-best';
  /** One or two sentences, from the solver's seat. */
  text: string;
  /** The board after the wrong move — where the line is played from. */
  fenAfter: string;
  /** Their punishing line from `fenAfter` (a geometry read shows the reply
   *  its words name, when it has one). */
  uci: string[];
  /** One arrow per ply of the line, each on its own board (arrow door). */
  arrows: ArrowClaim[];
}

const bare = (s: string): string => s.replace(/[+#?!]+$/, '');

/**
 * Why `wrongSan`, played from `fenBefore` by the side to move, fails. The line
 * comes from `analyse(fenAfter)` — their best play against it.
 */
export async function refuteWrongTry(args: {
  fenBefore: string;
  wrongSan: string;
  analyse: PuzzleLineAnalyser;
}): Promise<WrongTryRefutation | null> {
  let fenAfter: string;
  let solver: 'w' | 'b';
  let san: string;
  try {
    const c = new Chess(args.fenBefore);
    solver = c.turn();
    const m = c.move(args.wrongSan);
    if (!m) return null;
    san = bare(m.san);
    fenAfter = c.fen();
    if (c.isCheckmate()) return null; // a mate is never a wrong try
  } catch {
    return null;
  }
  const them: 'w' | 'b' = solver === 'w' ? 'b' : 'w';

  let line: readonly string[] | null = null;
  let cpWhite: number | null = null;
  let earlier: readonly string[] | null = null;
  try {
    const read = await args.analyse(fenAfter);
    if (read && 'moves' in read) { line = read.moves; cpWhite = read.cpWhite; earlier = read.earlier ?? null; } else line = read;
  } catch { line = null; }
  // NO ENGINE LINE (the engine down, a drill try the judge could not read):
  // the board's own answer — a mate in one first — so the try is still
  // refuted by a move, never by a guess (wire-19: Learn's drill had its own
  // one-ply reader for this, `drillReasons.wrongMoveReason`, now this one).
  if (!line || line.length === 0) line = boardAnswerUci(args.fenBefore, args.wrongSan, solver === 'w' ? 'white' : 'black');

  // THE WHY UNIT LEADS (PLAN-WHY-DECIDER.md fix P, one coach): the same unit
  // Learn and Review open a correction with — what the try allowed, against
  // the engine's best move from the same board, proved on the line. Worded as
  // Learn words it, so the better move is never named (finding it is the
  // puzzle). No unit → the reads below, as before.
  if (line && line.length) {
    let best: PuzzleLineRead | null = null;
    try { best = await args.analyse(args.fenBefore); } catch { best = null; }
    const bestMoves = best ? ('moves' in best ? best.moves : best) : [];
    const bestSan = ((): string | null => { const u = bestMoves[0]; if (!u) return null; try { return new Chess(args.fenBefore).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return null; } })();
    // THE ONE CAUSE Learn and Review give this move (`correctionCauseFromBoard`).
    // The try's cost, from the two reads' own scores when the engine gave them
    // (the solver's view): the cause is priced as Review prices it.
    const bestCpWhite = best && 'moves' in best ? best.cpWhite : null;
    const costCp = bestCpWhite !== null && cpWhite !== null ? Math.max(0, (solver === 'w' ? 1 : -1) * (bestCpWhite - cpWhite)) : null;
    const computedCause = bestSan ? correctionCauseFromBoard({ secondReads: { reply: [earlier], best: [] }, fenBefore: args.fenBefore, playedSan: args.wrongSan, moverColor: solver === 'w' ? 'white' : 'black', bestSan, bestLineUci: bestMoves, replyLineUci: line, costCp, quality: 'mistake', surface: 'puzzle' }) : null;
    // The read's lines the puzzle has (its best line and the try's, both
    // scored): the readers that need them are not blind. A puzzle has no
    // last move of theirs on record.
    const wrongUci = ((): string | null => { try { const m = new Chess(args.fenBefore).move(args.wrongSan); return `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; } })();
    const readsContext = bestCpWhite !== null && cpWhite !== null && wrongUci && bestMoves.length
      ? { reads: [{ evaluation: bestCpWhite, mate: null, moves: [...bestMoves] }, { evaluation: cpWhite, mate: null, moves: [wrongUci, ...line] }], prior: null }
      : NO_BOARD_CONTEXT;
    const w = bestSan ? correctionWhy({ fenBefore: args.fenBefore, playedSan: args.wrongSan, bestSan, replyLineUci: line, bestLineUci: bestMoves, namedSquares: [], costCp, standing: bestCpWhite !== null ? { evalCpWhitePov: bestCpWhite, wdl: null, bar: await loadContestedBar((await db.profiles.get('main').catch(() => undefined))?.currentRating ?? DEFAULT_STUDENT_RATING) } : null, context: readsContext, computedCause }) : null;
    if (w?.unit) {
      const played = w.unit.proof.uci[0];
      // The line from the board after the try (their moves only); a gain the
      // try let slip is proved on the better line, which is never drawn.
      const uci = w.unit.proof.fen === args.fenBefore && played && bestMoves[0] !== played && w.unit.cause.direction === 'loss' ? w.unit.proof.uci.slice(1) : [];
      return {
        kind: w.unit.cause.kind === 'mate' ? 'mate' : w.unit.cause.kind === 'material' ? 'material' : 'geometry',
        text: `${san}? ${w.text}`, fenAfter, uci: [...uci], arrows: lineArrows(fenAfter, uci, 'puzzleTeaching.refute'),
      };
    }
  }

  if (line && line.length) {
    const ml = mateLine(fenAfter, line, them, undefined, { minPlies: 1 });
    if (ml) {
      const uci = line.slice(0, ml.plies.length);
      return {
        kind: 'mate',
        text: `${san}? Then ${lineShape(ml.sans, 'they', fenAfter, 'first')} — they mate you.`,
        fenAfter, uci: [...uci], arrows: lineArrows(fenAfter, uci, 'puzzleTeaching.refute'),
      };
    }
  }

  // WHY THE TRY FAILS, from the one error computer (2026-10-10) — never the
  // answer (finding it is the puzzle).
  // The mechanism leads; a reply that only takes the chance away is said as
  // that, and only then what their reply does.
  const geo = errorWhyFor({ secondReads: { reply: [earlier], best: [] }, costCp: null, fenBefore: args.fenBefore, playedSan: args.wrongSan, moverColor: solver === 'w' ? 'white' : 'black', replyLineUci: line ?? null, quality: 'mistake', tense: 'present' });
  // The words name their reply — the board shows it (David 2026-10-11:
  // "arrows and highlights … when narrating moves and important squares").
  // When the win slipped too, the sentence says both: what their reply does,
  // and that the chance is gone. A mechanism (a piece left hanging) is the
  // whole story on its own.
  const chanceGone = cpWhite !== null && (solver === 'w' ? cpWhite : -cpWhite) < CHANCE_GONE_CP;
  const geometry = (g: NonNullable<typeof geo>): WrongTryRefutation => {
    const proof = g.proofLine && g.proofLine.fen === fenAfter ? g.proofLine.uci : [];
    const text = chanceGone && !g.mechanism ? g.line.replace(/\.$/, ' — and the chance is gone.') : g.line;
    return { kind: chanceGone && !g.mechanism ? 'chance-gone' : 'geometry', text: `${san}? ${text}`, fenAfter, uci: [...proof], arrows: lineArrows(fenAfter, proof, 'puzzleTeaching.refute') };
  };
  if (geo?.mechanism) return geometry(geo);
  // ONE COACH (David 2026-11-18: "Unify the other coach surfaces as well"):
  // what their reply wins is the one error computer's to say, in the words
  // Learn and Review use; the private material template below is only the
  // fallback for a line that computer could not word.
  if (geo && line && line.length) return geometry(geo);
  if (line && line.length) {
    // Their line answers the student's move: a take-back on its square is a trade.
    const w = lineWins(fenAfter, line, them, undefined, { fenBefore: args.fenBefore, san: args.wrongSan }, [earlier], { minPlies: 1 });
    if (w) {
      const uci = line.slice(0, w.plies.length);
      return {
        kind: 'material',
        text: `${san}? Then ${lineShape(w.sans, 'they', fenAfter, 'first')}${w.afterLine ? ` — they win ${w.afterLine}` : ''}.`,
        fenAfter, uci: [...uci], arrows: lineArrows(fenAfter, uci, 'puzzleTeaching.refute'),
      };
    }
  }

  // NOTHING LOST — BUT THE WIN SLIPPED (hand walk 2026-10-01: "…a6" in a fork
  // puzzle drew only the old nudge). In a puzzle a slow move fails because it
  // gives them a move: show the reply that takes the chance away. Still their
  // move only — the answer is never named. A concrete reason leads it: what
  // their reply takes or hits is the why (one teacher, 2026-10-11).
  if (geo) return geometry(geo);
  if (line && line.length && cpWhite !== null) {
    const solverCp = solver === 'w' ? cpWhite : -cpWhite;
    if (solverCp < CHANCE_GONE_CP) {
      let reply = '';
      try { const c = new Chess(fenAfter); const m = c.move({ from: line[0].slice(0, 2), to: line[0].slice(2, 4), promotion: line[0][4] }); reply = `${them === 'b' ? '…' : ''}${m.san}`; } catch { reply = ''; }
      if (reply) {
        return {
          kind: 'chance-gone',
          text: `${san}? Then ${reply} — and the chance is gone.`,
          fenAfter, uci: [line[0]], arrows: lineArrows(fenAfter, [line[0]], 'puzzleTeaching.refute'),
        };
      }
    }
    return { kind: 'not-best', text: `${san} keeps an edge, but there is something stronger here.`, fenAfter, uci: [], arrows: [] };
  }
  return null;
}

/** The refutation's arrows, admitted through the arrow door on the board after
 *  the wrong move (each line ply carries its own board). */
export function refutationArrows(r: WrongTryRefutation): BoardArrow[] {
  const solver = r.fenAfter.split(' ')[1] === 'w' ? 'black' : 'white';
  return admitArrows(r.arrows, { fen: r.fenAfter, studentColor: solver }).arrows;
}

/** The concept behind a SOLVED student-to-move drill (Calculation, Opening
 *  Traps) — the same computed explanation the puzzle board gives. Here so a
 *  surface reaches it through the puzzle-teaching door, not a third import. */
export function solvedDrillConcept(setupFen: string, solutionSan: readonly string[], themes: string[] = []): PuzzleConceptExplanation | null {
  return explainDrillConcept({ setupFen, solutionSan: [...solutionSan], themes });
}
