// openCentre — THEIR PAWN MOVE OFFERS TO OPEN THE CENTRE, AND YOU ARE THE ONE
// BETTER DEVELOPED (David 2026-12-06, WO-DANYA-SHAPE's first game,
// 6si_sctYAS0 9:18: after …f6 "who benefits in the event that the centre opens
// up? the side that's better developed … so we should welcome the opening of
// the centre", and exf6 opens the e-file onto e6).
//
// Read on the board the student moves on: their last move was a pawn move that
// put a pawn of theirs and a pawn of the student's in contact in the centre
// (c- to f-file, either can take the other); the student is ahead in
// development (`development.developmentScore`: minors out, a king off the
// e-file) while their king still stands on the e-file. PROVEN: the engine's own
// top moves include the student's capture of that pawn. The facts lead to the
// capture; the capture itself is never named.
//
// PURE: chess.js and the one development count.
import { Chess, type Color } from 'chess.js';
import { developmentScore } from './development';
import { squaresProof, type Proof } from './proof';
import { renderOpenCentre } from './teachingSentence';

export interface OpenCentre {
  key: string;
  text: string;
  /** Their pawn that came, the student's pawn in contact with it. */
  squares: string[];
  proof: Proof | null;
}

const CENTRE_FILES = new Set(['c', 'd', 'e', 'f']);

/** `fen`: the student to move; `theirMove`: their last move (from, to, piece). */
export function openCentre(fen: string, student: Color, theirMove: { from: string; to: string; piece: string } | null, engineFirstMoves: readonly string[]): OpenCentre | null {
  if (!theirMove || theirMove.piece !== 'p' || !CENTRE_FILES.has(theirMove.to[0])) return null;
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.turn() !== student) return null;
  const them: Color = student === 'w' ? 'b' : 'w';
  // The student's capture of the pawn that came, among the engine's own top moves.
  const capture = c.moves({ verbose: true }).find((m) => m.piece === 'p' && m.to === theirMove.to && engineFirstMoves.includes(`${m.from}${m.to}${m.promotion ?? ''}`));
  if (!capture) return null;
  const pieces = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x);
  const mine = developmentScore(pieces, student);
  const theirs = developmentScore(pieces, them);
  const theirKing = pieces.find((p) => p.type === 'k' && p.color === them)?.square ?? '';
  const myKing = pieces.find((p) => p.type === 'k' && p.color === student)?.square ?? '';
  if (mine <= theirs || theirKing[0] !== 'e') return null;
  const text = renderOpenCentre({ pawn: theirMove.to, mine, theirs, castled: myKing[0] !== 'e' });
  const squares = [theirMove.to, capture.from, theirKing];
  return { key: `open-centre:${theirMove.to}`, text, squares, proof: squaresProof(text, squares) };
}

