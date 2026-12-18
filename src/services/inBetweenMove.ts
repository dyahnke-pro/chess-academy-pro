// inBetweenMove — THE ZWISCHENZUG, ONE COMPUTER, BOTH DIRECTIONS (A-plan P7,
// 2026-10-16). His "I didn't take on h4 right away; Be5 first, hitting the
// rook, and only then did I take": a capture is on the board, the best move is
// a different, FORCING move, and the capture is still there later in its
// line. The teaching line (`thinkAloud.notYet`) says it; the tactic record
// (`detectTacticType`) files a missed one as 'zwischenzug' — one detector, so
// the coach that teaches the in-between move is the coach that catches you
// walking past it.
// Leaf: chess.js, the piece values and the one material read (`captureNet`).
import { Chess } from 'chess.js';
import { CAPTURE_VALUE } from './pieceValues';
import { captureNet } from './material';
import { seatCp, expectedScore } from './winChance';
import type { AnalysisLine } from '../types';
import type { PieceSymbol, Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { withArticle } from '../utils/andList';


interface InBetween {
  /** The capture that waits, as SAN on the board it is played from now. */
  capture: string;
  /** The square it captures on. */
  captureSquare: string;
  /** The forcing move played first. */
  first: string;
  /** The first move gives check. */
  check: boolean;
  /** The line as SAN from the board it starts on, through the capture — the
   *  proof that the capture is still there after the forcing move. */
  line: string[];
}

function sansOf(fen: string, uci: readonly string[], max: number): string[] {
  const out: string[] = [];
  let c: Chess;
  try { c = new Chess(fen); } catch { return out; }
  for (const u of uci.slice(0, max)) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!m) break;
      out.push(m.san);
    } catch { break; }
  }
  return out;
}

/** A read of the board `fen` (White's view, the shape `AnalysisLine` has). */
interface FanRead { evaluation: number; mate?: number | null; moves: readonly string[] }

/** "Taking can wait" is a claim that the capture NOW is no better than the
 *  forcing move first — an engine claim, so the surface answers it. */
export type FirstIsBest =
  /** `pv` is the engine's own best line: its first move is the best move. */
  | 'best'
  /** `pv` starts with a move the engine was not asked about (the move played
   *  in a lesson or a game): the fan of reads of `fen` decides — the forcing
   *  move must be in it, and the capture now may not beat it there. */
  | { reads: readonly FanRead[] };

/** The capture now may beat the forcing move by less than this (cp, the
 *  mover's view) and still "wait" — the naming bar (`settleReads.NAME_CP`). */
const WAIT_CP = 30;

// A read's value from the mover's seat: the one win-chance leaf's fold.
const moverCp = (r: FanRead, mover: 'w' | 'b'): number => seatCp(r, mover);

/** The in-between move at `fen` along the line `pv` (UCI), or null.
 *  `firstIsBest` is REQUIRED: whether `pv` is the engine's best line, or the
 *  reads that say whether its first move beats taking now (KG main Nc3:
 *  "Taking on f4 can wait" when Bxf4 at once was 0.5 better in two reads). */
export function inBetweenMove(fen: string, pv: readonly string[], firstIsBest: FirstIsBest): InBetween | null {
  if (pv.length === 0) return null;
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  let first;
  try { first = new Chess(fen).move({ from: pv[0].slice(0, 2), to: pv[0].slice(2, 4), promotion: pv[0][4] }); } catch { return null; }
  if (!first || first.captured) return null;
  // FORCING: a check, or a NEW hit that is a threat — on a piece worth more
  // than the mover, or one nothing guards. A piece that already hit its target
  // from where it stood makes no new threat by stepping back along the line
  // (task 172: Bh4 after …h6 was "the threat comes first"), and a guarded
  // piece of the same worth is not threatened (…Bb7 "hitting" a knight on f3
  // that two pieces guard).
  const after = new Chess(fen); after.move(first.san);
  const forcing = first.san.includes('+') || after.board().flat().some((x) => {
    if (!x || x.color === first.color || x.type === 'p' || x.type === 'k') return false;
    try {
      if (!after.attackers(x.square, first.color).includes(first.to)) return false;
      if (board.attackers(x.square, first.color).includes(first.from)) return false;
      return (CAPTURE_VALUE[x.type] ?? 0) > (CAPTURE_VALUE[first.piece] ?? 0) || after.attackers(x.square, x.color).length === 0;
    } catch { return false; }
  });
  if (!forcing) return null;
  // THE CAPTURE THAT WAITS IS ONE WORTH MAKING: a capture that loses material
  // where it stands was never on ("Taking on d5 can wait" in the Benko, where
  // …Nxd5 at that moment loses the knight to Qxd5; 3.Bb5 "they don't take on
  // e5 yet", where Nxe5 loses a knight for a pawn).
  const caps = board.moves({ verbose: true }).filter((m) => m.captured && (captureNet(fen, m.san) ?? -1) >= 0);
  const sans = sansOf(fen, pv, 8);
  for (let i = 2; i < sans.length; i += 2) {
    const later = caps.find((m) => sans[i]?.replace(/[+#]/g, '').endsWith(m.to) && sans[i].includes('x'));
    if (!later) continue;
    if (firstIsBest !== 'best') {
      // THE CAPTURE COULD NOT HAVE COME FIRST, BY THE READS: the forcing move
      // is read, and taking on that square now is not ahead of it.
      const mover = board.turn();
      const firstRead = firstIsBest.reads.find((r) => r.moves[0] === pv[0]);
      if (!firstRead) return null;
      const takeNow = firstIsBest.reads.filter((r) => { const u = r.moves[0]; return !!u && u.slice(2, 4) === later.to && caps.some((m) => `${m.from}${m.to}` === u.slice(0, 4)); });
      if (takeNow.some((r) => moverCp(r, mover) - moverCp(firstRead, mover) >= WAIT_CP)) return null;
    }
    return { capture: later.san, captureSquare: later.to, first: first.san, check: first.san.includes('+'), line: sans.slice(0, i + 1) };
  }
  return null;
}

// ── TAKES OR CHECKS FIRST (split out of desperadoAt, 2026-12-09: work-b29,
// QVw8 #154, OMpu #137): the attacked piece is NOT lost — it has a retreat —
// but the engine's best is its capture or check, ahead of its best retreat
// (cp, the mover's seat; a lower bound when no retreat is among the lines).
// An in-between move: the forcing move before the retreat that waits.

const FIRST_NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export interface TakesFirst {
  san: string; from: Square; to: Square; piece: PieceSymbol; captured: PieceSymbol;
  /** The move played was it. */
  found: boolean;
  gapCp: number; check: boolean; doubled: string | null;
  then?: { san: string; hits: readonly string[] } | null;
}

const lineCp = (l: { evaluation: number; mate?: number | null }, me: 'w' | 'b'): number => {
  const v = l.mate !== null && l.mate !== undefined ? (l.mate > 0 ? 100_000 : -100_000) : l.evaluation;
  return me === 'w' ? v : -v;
};

/** The attacked piece takes or checks first instead of retreating. */
export function takesFirst(fenBefore: string, san: string, bestUci: string | null, lines: ReadonlyArray<{ evaluation: number; mate?: number | null; moves: readonly string[] }>): TakesFirst | null {
  if (!bestUci) return null;
  if (lines.length < 2) return null;
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  const me = c.turn(); const them = me === 'w' ? 'b' : 'w';
  let best;
  try { best = new Chess(fenBefore).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }); } catch { return null; }
  if (best.piece === 'p' || best.piece === 'k') return null;
  // the piece stands attacked and would be lost staying put
  if (legalSeeGainFor(fenBefore.replace(/ [wb] /, ` ${them} `).replace(/ [a-h][36] /, ' - '), best.from, them) <= 0) return null;
  const check = /[+#]$/.test(best.san);
  if (!best.captured && !check) return null;
  // TAKING THE ATTACKER IS A TRADE, never an in-between move (real games:
  // …Qxe6 against the queen hitting it, …Nxc3 against the knight hitting it).
  if (best.captured && !check && c.attackers(best.from, them).includes(best.to)) return null;
  // its best retreat (a quiet move of the same piece) in the lines, or none
  const retreats = lines.slice(1).filter((l) => { const u = l.moves[0]; if (!u || u.slice(0, 2) !== best.from) return false; try { const m = new Chess(fenBefore).move({ from: u.slice(0, 2), to: u.slice(2, 4) }); return !m.captured && !/[+#]$/.test(m.san); } catch { return false; } });
  const top = lineCp(lines[0], me);
  const floor = retreats.length ? lineCp(retreats[0], me) : lineCp(lines[lines.length - 1], me);
  const gapCp = top - floor;
  if (gapCp < 30) return null;
  // the reply in the best line doubles their pawns (gxf3)
  let doubled: string | null = null;
  try {
    const d = new Chess(fenBefore); d.move(best);
    const ru = lines[0].moves[1];
    if (ru) { const r = d.move({ from: ru.slice(0, 2), to: ru.slice(2, 4), promotion: ru[4] }); if (r && r.piece === 'p' && r.captured && r.to === best.to) { const file = r.to[0]; const n = d.board().flat().filter((u) => u && u.type === 'p' && u.color === them && u.square[0] === file).length; if (n >= 2) doubled = r.san; } }
  } catch { doubled = null; }
  // what the spent piece's move prepares: the mover's next move in the best
  // line, when it checks or captures, and what it then hits (QVw8 #154:
  // …Qxb3 first, then …Nc3+ hits the king and the queen).
  let then: { san: string; hits: string[] } | null = null;
  try {
    const d = new Chess(fenBefore); d.move(best);
    const [ru, mu] = [lines[0].moves[1], lines[0].moves[2]];
    if (ru && mu) {
      d.move({ from: ru.slice(0, 2), to: ru.slice(2, 4), promotion: ru[4] });
      const m = d.move({ from: mu.slice(0, 2), to: mu.slice(2, 4), promotion: mu[4] });
      if (m && (m.captured || /[+#]$/.test(m.san))) {
        const hits: string[] = [];
        for (const sq of d.board().flat()) {
          if (!sq || sq.color !== them || !['k', 'q', 'r'].includes(sq.type)) continue;
          if (d.attackers(sq.square, me).includes(m.to)) hits.push(FIRST_NAME[sq.type]);
        }
        hits.sort((a, b) => ['king', 'queen', 'rook'].indexOf(a) - ['king', 'queen', 'rook'].indexOf(b));
        then = { san: m.san, hits };
      }
    }
  } catch { then = null; }
  let played;
  try { played = new Chess(fenBefore).move(san); } catch { return null; }
  return { san: best.san, from: best.from, to: best.to, piece: best.piece, captured: (best.captured ?? 'p'),
    found: played.from === best.from && played.to === best.to, gapCp, check, doubled, then };
}


/** Said from the mover's seat (`own`: your / their). */
export function takesFirstLine(d: TakesFirst, own: 'your' | 'their'): string {
  const p = FIRST_NAME[d.piece];
  const Own = own === 'your' ? 'Your' : 'Their';
  const pawns = d.gapCp >= 150 ? `about ${Math.round(d.gapCp / 100)} pawns` : d.gapCp >= 80 ? 'about a pawn' : 'a little';
  const how = d.check ? 'gives check first' : `takes ${withArticle(FIRST_NAME[d.captured])} first`;
  const dbl = d.doubled ? ` Taking it back with ${d.doubled} doubles ${own === 'your' ? 'their' : 'your'} pawns.` : '';
  const t = d.then;
  const thenS = t ? ` Then ${t.san}${t.hits.length >= 2 ? ` hits the ${t.hits.join(' and the ')}` : t.hits.length === 1 ? ` hits the ${t.hits[0]}` : ''}.` : '';
  return `${Own} ${p} on ${d.from} is attacked, but instead of simply retreating it ${how}: ${d.san}.${thenS} A piece that has to go spends itself on the way, and the engine rates that ${pawns} above any retreat.${dbl}`;
}

// ── THE CHECK THROWN IN FIRST (folded in from checkFirst.ts, 2026-12-09;
// danya b3r6, Lkxw7bVvnHs#163: "a check can be thrown in here"): on the board
// after the move, the side to move has a best move that is no check, and
// another top line of the engine opens with a quiet check (no capture) that
// leaves only one or two answers and then plays that same best move — as
// good, within a few points of expected score. An in-between move: the
// forcing move first, the move that waits still comes.
export interface CheckFirst { actor: 'w' | 'b'; checkSan: string; answers: string[]; nextSan: string }

export function checkFirst(fenBefore: string, san: string, after: readonly AnalysisLine[]): CheckFirst | null {
  let c: Chess;
  try { c = new Chess(fenBefore); c.move(san); } catch { return null; }
  const fenAfter = c.fen();
  const actor = c.turn();
  const cpOf = (l: AnalysisLine): number => (l.mate != null ? (l.mate > 0 ? 100_000 : -100_000) : l.evaluation ?? 0);
  const best = after[0];
  if (!best?.moves?.[0]) return null;
  const bestUci = best.moves[0];
  const play = (uci: string, b: Chess) => b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  let bestSan: string;
  try { const b = new Chess(fenAfter); bestSan = play(bestUci, b).san; } catch { return null; }
  if (/[+#]/.test(bestSan)) return null;
  for (const l of after.slice(1)) {
    if ((l.moves?.length ?? 0) < 3 || l.moves[2] !== bestUci) continue;
    if (Math.abs(expectedScore(cpOf(l)) - expectedScore(cpOf(best))) > 0.03) continue;
    try {
      const b = new Chess(fenAfter);
      const chk = play(l.moves[0], b);
      if (!/\+$/.test(chk.san) || chk.captured) continue;
      const answers = b.moves();
      if (answers.length === 0 || answers.length > 2) continue;
      play(l.moves[1], b);
      const next = play(l.moves[2], b);
      return { actor, checkSan: chk.san, answers, nextSan: next.san };
    } catch { continue; }
  }
  return null;
}
