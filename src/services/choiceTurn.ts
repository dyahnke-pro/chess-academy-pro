// THE CHOICE TURN (David 2026-12-04, the one-game prototype): Danya's unit is
// a choice between two or three moves, and a fact is said only when it is the
// DIFFERENCE between them ("Bd3 is weaker than Bc4 because it doesn't hit the
// knight on d5"). The board computers already say what each move does; this
// reads them for each candidate on the same board and keeps what one move does
// that the other does not. Nothing here computes chess of its own: the
// candidates and their lines are the engine's, the facts are the computers'.
import { Chess, type Move } from 'chess.js';
import type { AnalysisLine } from '../types';
import { proofCut } from './exchangeLedger';

/** WHAT A LINE DOES TO THE MATERIAL, read by the one material computer
 *  (`exchangeLedger.proofCut`): the shortest prefix of the line that settles
 *  its final result, from the first mover's seat (at most `horizon` plies
 *  read). A line that settles nothing, or ends in mate, is no count (net 0). */
interface LineMaterial {
  /** Pawns, in the first mover's view. */
  net: number;
  /** What the first mover took, and what it lost. */
  took: string[];
  lost: string[];
  /** The line said, to the capture that settled it. */
  moves: string[];
}

function lineMaterial(fen: string, line: readonly string[], horizon = 12): LineMaterial {
  const mover = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const cut = line.slice(0, horizon);
  const proof = cut.length ? proofCut(fen, cut, mover, null, line.slice(horizon)) : null;
  if (!proof || proof.mate || !proof.ledger) return { net: 0, took: [], lost: [], moves: [] };
  return { net: proof.ledger.netPawns, took: [...proof.ledger.studentWon], lost: [...proof.ledger.opponentWon], moves: proof.sans.slice(0, proof.plies) };
}

/** THE LINES COMPARED (his "after Bc5, Nd4 hits the queen, and you give it
 *  up for a knight"): the move played against the engine's best, each line
 *  played until the captures stop. A difference of a pawn or more, against the
 *  move played, is the reason. `playedLine` (UCI, the move first) is the
 *  engine's line for the move played — from the fan when it is there, else
 *  the read after it. Mover's view throughout. */
export interface LineCompare {
  played: string;
  best: string;
  /** The played line in SAN, to the capture that settled it. */
  moves: string[];
  /** What the mover lost and took along it. */
  lost: string[];
  took: string[];
  /** Pawns the played line loses against the best line. */
  gap: number;
  /** WHY THE BETTER KING MOVE KEEPS IT: the king move played stands on the
   *  square one of the mover's own pieces steps to, in the engine's best line,
   *  to block a check (his "a square must be left open for that piece"). */
  block?: { square: string; piece: string; check: string; by: string };
}

/** The cost a move must carry before its line is compared (centipawns). */
const LINE_COMPARE_MIN_CP = 100;

const uciLineToSan = (fen: string, uci: readonly string[]): string[] => {
  const c = new Chess(fen); const out: string[] = [];
  for (const u of uci) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as 'q' | undefined }).san); } catch { break; } }
  return out;
};

export function lineCompare(fenBefore: string, playedSan: string, fan: readonly AnalysisLine[], playedLine: readonly string[] | null, costCp: number | null): LineCompare | null {
  // A material swing deep in a line the engine calls about even is not the
  // reason: the move must cost a real point (the 1000–2000 error bar).
  if (costCp === null || costCp < LINE_COMPARE_MIN_CP) return null;
  if (!fan.length || !fan[0].moves.length) return null;
  const bestLine = uciLineToSan(fenBefore, fan[0].moves);
  if (!bestLine.length || bestLine[0].replace(/[+#]/g, '') === playedSan.replace(/[+#]/g, '')) return null;
  const fromFan = fan.find((l) => { const s = uciLineToSan(fenBefore, l.moves.slice(0, 1))[0]; return s && s.replace(/[+#]/g, '') === playedSan.replace(/[+#]/g, ''); });
  const played = fromFan ? uciLineToSan(fenBefore, fromFan.moves) : playedLine ? uciLineToSan(fenBefore, playedLine) : [];
  if (played.length < 2) return null;
  const mp = lineMaterial(fenBefore, played);
  const mb = lineMaterial(fenBefore, bestLine);
  const gap = mb.net - mp.net;
  if (gap < 1 || mp.net >= 0 || !mp.lost.length) return null;
  // A line said out loud is a few moves, never a score sheet.
  if (mp.moves.length > 9) return null;
  // A mate in the line is the mate's to say, not a count of material.
  if (mp.moves.some((s) => s.endsWith('#'))) return null;
  // Like for like cancels: "a knight for a knight" is no part of the reason.
  const lost = [...mp.lost]; const took = [...mp.took];
  for (let k = lost.length - 1; k >= 0; k--) { const j = took.indexOf(lost[k]); if (j >= 0) { took.splice(j, 1); lost.splice(k, 1); } }
  if (!lost.length) return null;
  return { played: played[0], best: bestLine[0], moves: mp.moves, lost, took, gap, ...blockTaken(fenBefore, playedSan, fan[0].moves) };
}

/** THE TRADE THE BETTER MOVE AVOIDS (mirror -FRuDd_oXz4 #279, his "the same
 *  plan, but without trading the bishops"): the move played costs a real point,
 *  the engine's line after it swaps a pair of like pieces within a few moves,
 *  the best line keeps that piece, and the mover is the attacker (its queen
 *  stands within two squares of the other king before and after the swap) —
 *  trades help the defender. A BOARD FACT about the two engine lines: which
 *  pieces come off. No claim about material (`lineCompare` owns that). */
export interface TradeCompare { played: string; best: string; mover: 'w' | 'b'; /** The played line in SAN, to the capture that completes the swap. */ moves: string[]; piece: 'n' | 'b' | 'r'; king: string }
const TRADE_WITHIN_PLIES = 7;
export function tradeCompare(fenBefore: string, playedSan: string, fan: readonly AnalysisLine[], playedLine: readonly string[] | null, costCp: number | null): TradeCompare | null {
  if (costCp === null || costCp < LINE_COMPARE_MIN_CP) return null;
  if (!fan.length || !fan[0].moves.length || !playedLine || playedLine.length < 3) return null;
  const strip = (x: string): string => x.replace(/[+#]/g, '');
  const bestLine = uciLineToSan(fenBefore, fan[0].moves);
  if (!bestLine.length || strip(bestLine[0]) === strip(playedSan)) return null;
  const start = new Chess(fenBefore);
  const mover = start.turn();
  const them = mover === 'w' ? 'b' : 'w';
  const near = (board: Chess): string | null => {
    let q: string | null = null; let k: string | null = null;
    for (const row of board.board()) for (const c of row) { if (!c) continue; if (c.type === 'q' && c.color === mover) q = c.square; if (c.type === 'k' && c.color === them) k = c.square; }
    if (!q || !k) return null;
    return Math.max(Math.abs(q.charCodeAt(0) - k.charCodeAt(0)), Math.abs(Number(q[1]) - Number(k[1]))) <= 2 ? k : null;
  };
  if (!near(start)) return null;
  // Walk the played line: the mover's piece taken, and the same kind taken back.
  const c = new Chess(fenBefore);
  const sans: string[] = [];
  const lostAt: Partial<Record<string, number>> = {}; const tookAt: Partial<Record<string, number>> = {};
  let found: { piece: 'n' | 'b' | 'r'; at: number } | null = null;
  for (let i = 0; i < playedLine.length && i < TRADE_WITHIN_PLIES; i += 1) {
    const u = playedLine[i];
    let m: Move;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as 'q' | undefined }); } catch { return null; }
    sans.push(m.san);
    if (i === 0 && strip(m.san) !== strip(playedSan)) return null;
    if (!m.captured || m.captured === 'p' || m.captured === 'q') continue;
    if (m.color === mover) tookAt[m.captured] = i; else lostAt[m.captured] = i;
    if (lostAt[m.captured] !== undefined && tookAt[m.captured] !== undefined) { found = { piece: m.captured as 'n' | 'b' | 'r', at: i }; break; }
  }
  if (!found) return null;
  const king = near(c);
  if (!king) return null;
  // Nothing else may have changed hands on the way: a swap and pawns only.
  const others = [...Object.keys(lostAt), ...Object.keys(tookAt)].filter((k) => k !== found.piece);
  if (others.length) return null;
  // The best line keeps the piece: the mover loses none of that kind along it.
  const b = new Chess(fenBefore);
  for (const u of fan[0].moves) {
    let m: Move;
    try { m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as 'q' | undefined }); } catch { break; }
    if (m.color !== mover && m.captured === found.piece) return null;
  }
  return { played: sans[0], best: bestLine[0], mover, moves: sans.slice(0, found.at + 1), piece: found.piece, king };
}

/** The square the king move played stands on, when the engine's best line has
 *  a piece of the mover's block a check there; `{}` otherwise. Read off the
 *  engine's line, each move legal on its own board. */
function blockTaken(fenBefore: string, playedSan: string, bestUci: readonly string[]): { block?: NonNullable<LineCompare['block']> } {
  let to: string;
  try { const m = new Chess(fenBefore).move(playedSan); if (m.piece !== 'k') return {}; to = m.to; } catch { return {}; }
  const c = new Chess(fenBefore);
  const mover = c.turn();
  let check: string | null = null;
  for (const u of bestUci) {
    let m: Move;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as 'q' | undefined }); } catch { break; }
    if (m.color !== mover) { check = m.san.includes('+') ? m.san : null; continue; }
    if (check && m.piece !== 'k' && !m.captured && m.to === to) return { block: { square: to, piece: m.piece, check, by: m.san } };
    check = null;
  }
  return {};
}

/** NOT YET, FIRST THIS (his "take on c3 first — c4 right away drops the pawn
 *  on b4"): the move played is the best line's own next move for the mover,
 *  and playing it now costs `costCp` or more. */
export function playedEarly(fenBefore: string, playedSan: string, fan: readonly AnalysisLine[], costCp: number | null): { first: string; then: string } | null {
  if (!fan.length || costCp === null || costCp < 70) return null;
  const best = uciLineToSan(fenBefore, fan[0].moves.slice(0, 3));
  if (best.length < 3) return null;
  const strip = (s: string): string => s.replace(/[+#]/g, '');
  if (strip(best[2]) !== strip(playedSan) || strip(best[0]) === strip(playedSan)) return null;
  return { first: best[0], then: best[2] };
}
