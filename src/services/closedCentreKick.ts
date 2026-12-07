// closedCentreKick — THEIR PAWN KICKS YOUR PIECE, BUT WITH THE CENTRE LOCKED A
// LOST MOVE COSTS LITTLE (David 2026-12-06, WO-DANYA-SHAPE's first game,
// 6si_sctYAS0 5…c4: "because the centre is relatively closed we can afford in
// such positions to make more than one move with the same piece").
//
// Read on the board the student moves on: their last move was a pawn move
// that now attacks a knight, bishop, rook or queen of the student's; the centre
// is locked (a pawn pair head to head on the c- to f-files, and no open d- or
// e-file). PROVEN: one of the engine's own top moves moves that piece — so
// "moving it again is fine" is the engine's verdict, not a slogan. The move is
// never named.
//
// PURE: chess.js and the one locked-pawn reader.
import { Chess, type Color, type Square } from 'chess.js';
import { lockedPawnPairs } from './boardStructure';
import { squaresProof, type Proof } from './proof';
import { renderClosedCentreKick } from './teachingSentence';
import { PIECE_NAMES } from '../types/tacticTypes';

export interface ClosedCentreKick {
  key: string;
  text: string;
  squares: string[];
  proof: Proof | null;
}

const CENTRE = new Set(['c', 'd', 'e', 'f']);

function fileHasPawn(c: Chess, file: string): boolean {
  for (let r = 1; r <= 8; r++) if (c.get(`${file}${r}` as Square)?.type === 'p') return true;
  return false;
}

/** `fen`: the student to move; `theirMove`: their last move. */
export function closedCentreKick(fen: string, student: Color, theirMove: { from: string; to: string; piece: string } | null, engineFirstMoves: readonly string[]): ClosedCentreKick | null {
  if (!theirMove || theirMove.piece !== 'p') return null;
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.turn() !== student) return null;
  const locked = lockedPawnPairs(c).filter((p) => CENTRE.has(p.white[0]));
  if (locked.length === 0 || !fileHasPawn(c, 'd') || !fileHasPawn(c, 'e')) return null;
  // The pawn that came attacks a piece of the student's (diagonally ahead of it).
  const to = theirMove.to;
  const dir = student === 'w' ? -1 : 1; // their pawn attacks toward the student
  const rank = Number(to[1]) + dir;
  const hits: Array<{ sq: string; type: string }> = [];
  for (const df of [-1, 1]) {
    const f = String.fromCharCode(to.charCodeAt(0) + df);
    if (f < 'a' || f > 'h' || rank < 1 || rank > 8) continue;
    const sq = `${f}${rank}`;
    const p = c.get(sq as Square);
    if (p && p.color === student && p.type !== 'p' && p.type !== 'k') hits.push({ sq, type: p.type });
  }
  if (hits.length !== 1) return null;
  const hit = hits[0];
  if (!engineFirstMoves.some((u) => u.slice(0, 2) === hit.sq)) return null;
  const piece = PIECE_NAMES[hit.type as keyof typeof PIECE_NAMES] ?? 'piece';
  const text = renderClosedCentreKick({ pawn: to, piece, square: hit.sq });
  const squares = [to, hit.sq, locked[0].white, locked[0].black];
  return { key: `closed-centre-kick:${to}`, text, squares, proof: squaresProof(text, squares) };
}
