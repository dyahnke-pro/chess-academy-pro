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
// e-file) while their king still stands on the e-file. PROVEN: the capture is within a
// pawn of the engine's best and keeps the same standing (the margin rule). The facts lead to the
// capture; the capture itself is never named.
//
// PURE: chess.js and the one development count.
import { Chess, type Color } from 'chess.js';
import { developmentScore } from './development';
import { squaresProof, type Proof } from './proof';
import { renderOpenCentre } from './teachingSentence';
import { statusBand } from './statusBand';

export interface OpenCentre {
  key: string;
  text: string;
  /** Their pawn that came, the student's pawn in contact with it. */
  squares: string[];
  /** The engine's best line, SAN from `fen`, when the capture is not its first
   *  choice — walked on the student's ask, never drawn unasked. */
  bestLine: string[] | null;
  proof: Proof | null;
}

const CENTRE_FILES = new Set(['c', 'd', 'e', 'f']);

/** A move the engine read on this board, scored from the STUDENT's seat (cp). */
export interface ScoredFirst { uci: string; studentCp: number; /** The engine's line from `fen`, UCI, when known. */ line?: readonly string[] }

/** THE MARGIN (David 2026-12-06: "agreed. do it"): the capture is taught when it
 *  stays within a pawn of the engine's best and keeps the student in the same
 *  standing — +4.0 against +3.1 is still winning, and the idea lasts. The
 *  castling watch's own margin. */
export const OPEN_CENTRE_MARGIN_CP = 100;

/** The capture that opens the centre, when the board's facts call for it —
 *  their central pawn in contact, the student better developed, their king
 *  still on the e-file. UCI, or null. Pure: the caller scores it. */
export function openCentreCapture(fen: string, student: Color, theirMove: { from: string; to: string; piece: string } | null): string | null {
  if (!theirMove || theirMove.piece !== 'p' || !CENTRE_FILES.has(theirMove.to[0])) return null;
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.turn() !== student) return null;
  const them: Color = student === 'w' ? 'b' : 'w';
  const capture = c.moves({ verbose: true }).find((m) => m.piece === 'p' && m.to === theirMove.to);
  if (!capture) return null;
  const pieces = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x);
  const theirKing = pieces.find((p) => p.type === 'k' && p.color === them)?.square ?? '';
  if (developmentScore(pieces, student) <= developmentScore(pieces, them) || theirKing[0] !== 'e') return null;
  return `${capture.from}${capture.to}${capture.promotion ?? ''}`;
}

/** `fen`: the student to move; `theirMove`: their last move. `best`: the
 *  engine's best on this board; `capture`: the capture's own score (from the
 *  engine's lines or one restricted search). PROVEN by the margin rule. */
export function openCentre(fen: string, student: Color, theirMove: { from: string; to: string; piece: string } | null, best: ScoredFirst | null, capture: ScoredFirst | null): OpenCentre | null {
  const uci = openCentreCapture(fen, student, theirMove);
  if (!uci || !theirMove || !best || !capture || capture.uci !== uci) return null;
  if (best.studentCp - capture.studentCp > OPEN_CENTRE_MARGIN_CP) return null;
  if (statusBand(best.studentCp) !== statusBand(capture.studentCp)) return null;
  const c = new Chess(fen);
  const them: Color = student === 'w' ? 'b' : 'w';
  const pieces = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x);
  const mine = developmentScore(pieces, student);
  const theirs = developmentScore(pieces, them);
  const theirKing = pieces.find((p) => p.type === 'k' && p.color === them)?.square ?? '';
  const myKing = pieces.find((p) => p.type === 'k' && p.color === student)?.square ?? '';
  const notTop = best.uci !== uci ? statusBand(capture.studentCp) : null;
  const text = renderOpenCentre({ pawn: theirMove.to, mine, theirs, castled: myKing[0] !== 'e', notTop: notTop === 'winning' || notTop === 'better' || notTop === 'level' ? notTop : null });
  const squares = [theirMove.to, uci.slice(0, 2), theirKing];
  return { key: `open-centre:${theirMove.to}`, text, squares, proof: squaresProof(text, squares), bestLine: notTop ? sanLine(fen, best.line ?? [best.uci]) : null };
}

/** A UCI line as SAN from `fen`, stopping at the first move that does not play. */
function sanLine(fen: string, uci: readonly string[]): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci) {
    try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined }); if (!m) break; out.push(m.san); } catch { break; }
  }
  return out;
}
