// TRADE JUDGEMENT — Learn's door onto THE trade computer (one-coach P2,
// duplicate census group 7, 2026-10-07). There used to be two judges of one
// trade: this file's own rules (bad bishop by centre pawns, a piece within two
// squares of the king, ahead/behind) and `tradeQuality.readTrade` (Review and
// the live read: piece quality, king guards counted only under fire, the
// bishop pair, recapture damage, the settled count, the engine's cost). The
// same trade could be praised on one surface and faulted on the other.
//
// Now there is one judge. This keeps the ONE read readTrade does not have —
// the engine's per-piece table ("their busiest piece", "your best piece") —
// and hands every other verdict to `readTrade`. A TRADE here is board-true:
// the student captured a non-pawn piece and the reply took back on the SAME
// square, like for like.
import { Chess } from 'chess.js';
import { seatCp } from './winChance';
import type { EvalLine } from './evalWords';
import type { LastMove } from './material';
import { readTrade } from './tradeQuality';
import { MATERIAL_VALUE } from './pieceValues';
import { PIECE_NAMES } from '../types/tacticTypes';
import { strongestByDelta, weakestByDelta, type PieceValue } from './pieceValueRead';
type TradeReason = 'their-best' | 'gave-best' | 'good' | 'bad' | 'ahead' | 'behind' | 'mixed';

interface TradeJudgement {
  reason: TradeReason;
  text: string;
  squares: string[];
}

const NAME: Readonly<Record<string, string>> = PIECE_NAMES;

/** `values` = the engine's per-piece table (`evalBoard`) for `fenBefore`, when
 *  the caller has it — the good-piece / bad-piece read (David 2026-09-30). */
export function tradeJudgement(
  fenBefore: string, san: string, reply: string | null, student: 'w' | 'b', cpLoss: number,
  values: readonly PieceValue[] | undefined, prior: LastMove | null,
  /** REQUIRED — may the student's move just played be named (`readTrade`)? */
  namesPlayedMove: boolean,
): TradeJudgement | null {
  if (!reply) return null;
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  if (c.turn() !== student) return null;
  let mine; let theirs;
  try { mine = c.move(san); theirs = c.move(reply.replace(/^…/, '')); } catch { return null; }
  if (!mine.captured || mine.piece === 'p' || mine.piece === 'k') return null;
  if (!theirs.captured || theirs.to !== mine.to) return null;
  if (MATERIAL_VALUE[mine.captured] !== MATERIAL_VALUE[mine.piece]) return null;
  const gave = NAME[mine.piece] ?? 'piece';
  const got = NAME[mine.captured] ?? 'piece';
  // GOOD PIECE, BAD PIECE — read off the engine's table of THIS board, on the
  // same scale-free delta the "trade off their best piece" line uses. Needs
  // pieces of the traded kind on both sides to compare, so both reads must
  // name the traded squares exactly.
  if (values && values.length > 0) {
    const them: 'w' | 'b' = student === 'w' ? 'b' : 'w';
    const theirBest = strongestByDelta(values, them);
    const myWorst = weakestByDelta(values, student);
    const myBest = strongestByDelta(values, student);
    const theirWorst = weakestByDelta(values, them);
    if (theirBest?.square === mine.to && theirBest.delta > 0) {
      return { reason: 'their-best', squares: [mine.to], text: `A good trade — their ${got} on ${mine.to} was the piece doing the most work for them${myWorst?.square === mine.from ? `, and it cost you your least useful piece` : ''}.` };
    }
    if (myBest?.square === mine.from && myBest.delta > 0 && theirWorst?.square === mine.to) {
      return { reason: 'gave-best', squares: [mine.from, mine.to], text: `That trade gave up your best piece, the ${gave} on ${mine.from}, for their least useful one — keep the pieces that are working and trade the ones that are not.` };
    }
  }
  // EVERY OTHER VERDICT IS THE ONE TRADE COMPUTER'S.
  const r = readTrade(fenBefore, san, student, cpLoss, prior, namesPlayedMove);
  if (!r || !r.moverIsStudent) return null;
  return { reason: r.call, text: r.text, squares: r.squares };
}

const uciOf = (m: { from: string; to: string; promotion?: string }): string => `${m.from}${m.to}${m.promotion ?? ''}`;

export interface RecaptureChoice {
  square: string;
  mover: 'w' | 'b';
  pawnSan: string;
  pieceSan: string;
  /** The file the pawn leaves with no pawn of the mover's on it. */
  opensFile: string | null;
  /** The file where the pawn recapture leaves two pawns of the mover's. */
  doubledFile: string | null;
  /** The opened file runs past the mover's own king (its file or the next). */
  nearKing: boolean;
}

/** Two recaptures within this much of each other are a choice, not a mistake. */
const RECAPTURE_CHOICE_CP = 50;

/**
 * THE RECAPTURE IS A REAL DECISION (his "the recapture is a real decision, not
 * automatic", 475 …Bxf3: Rxf3 or gxf3): the move played takes back on a square
 * where the engine rates another recapture on the same square about as good,
 * one with a pawn and one with a piece, and the pawn one changes the
 * structure — it doubles the mover's pawns or leaves a file with no pawn of
 * theirs. Data: which recapture does what.
 */
export function recaptureChoice(fenBefore: string, san: string, before: readonly EvalLine[]): RecaptureChoice | null {
  let c: Chess; let move;
  try { c = new Chess(fenBefore); move = c.move(san); } catch { return null; }
  if (!move.captured) return null;
  const mover = move.color as 'w' | 'b';
  const uci = uciOf(move);
  const own = before.find((l) => l.moves[0] === uci);
  if (!own) return null;
  const legal = new Chess(fenBefore).moves({ verbose: true });
  const other = before.map((l) => ({ l, m: legal.find((x) => uciOf(x) === l.moves[0]) }))
    .find(({ l, m }) => m && m.to === move.to && m.captured && uciOf(m) !== uci && (m.piece === 'p') !== (move.piece === 'p') && Math.abs(seatCp(l, mover) - seatCp(own, mover)) <= RECAPTURE_CHOICE_CP);
  if (!other || !other.m) return null;
  const pawnMove = move.piece === 'p' ? move : other.m;
  const pieceMove = move.piece === 'p' ? other.m : move;
  const b = new Chess(fenBefore); b.move(pawnMove.san);
  const pawnsOn = (f: string): number => b.board().flat().filter((x) => x && x.type === 'p' && x.color === mover && x.square[0] === f).length;
  const opensFile = pawnsOn(pawnMove.from[0]) === 0 ? pawnMove.from[0] : null;
  const doubledFile = pawnsOn(pawnMove.to[0]) >= 2 ? pawnMove.to[0] : null;
  if (!opensFile && !doubledFile) return null;
  const king = b.board().flat().find((x) => x && x.type === 'k' && x.color === mover);
  const nearKing = !!opensFile && !!king && Math.abs(king.square.charCodeAt(0) - opensFile.charCodeAt(0)) <= 1;
  return { square: move.to, mover, pawnSan: pawnMove.san, pieceSan: pieceMove.san, opensFile, doubledFile, nearKing };
}

