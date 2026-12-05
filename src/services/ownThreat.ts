// YOUR OWN THREAT (Coach Build Board, "computers just built", rebuilt
// 2026-11-27): what a move NOW threatens, with the move that carries it out —
// "Your knight on f5 now threatens Nxd6, winning the pawn on d6." Hand the
// move back to its mover after it is played: what they would win at once
// (`immediateWin` — a mate, a promotion, the best capture to the end of its
// trades) that the board before the move did not already give them.
//
// Said only of a FORCING threat (a mate, or material won), the renderer's
// rule for "threatens". A move that gives check is its own narration.
//
// DUAL-USE: the same read files the follow-through (`standingThreat`): a
// threat of yours still on the board, the move that carries it out to play —
// held when it is played, missed when a costly move leaves it (`moveInsight`).
//
// PURE: chess.js, the legal exchange count and the one immediate-win read.
import { Chess, type Color } from 'chess.js';
import { sideToMoveAs } from './threatOut';
import { immediateWin, type ImmediateWin } from './immediateWin';
import { trappedOnBoard } from './reviewTeachingPoints';

export interface OwnThreat {
  /** The move just played, SAN, and its side. */
  san: string;
  side: Color;
  /** The move that carries the threat out, SAN, and its squares. */
  carry: { san: string; from: string; to: string };
  /** What it wins (null for a mate). */
  won: { square: string; piece: string } | null;
  gain: number;
  mate: boolean;
  /** The carrying move is quiet and TRAPS the piece (his "Rd1 — a4 next and
   *  the rook on b5 has nowhere to go"): it wins next move, not this one. */
  trap: boolean;
}

const TRAP_VALUE: Record<string, number> = { r: 5, q: 9 };

/** A QUIET move for the side to move on `fen` that leaves a rook or queen of
 *  theirs trapped (`trappedOnBoard`: attacked, every square loses it), the
 *  moving piece safe where it lands. Null when none. */
export function trapMoveOn(fen: string): { san: string; from: string; to: string; square: string; piece: string; gain: number } | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me = c.turn();
  const them: Color = me === 'w' ? 'b' : 'w';
  // A piece of theirs already trapped is the standing threat's, not a new trap.
  if (trappedOnBoard(fen, them)) return null;
  for (const m of c.moves({ verbose: true })) {
    if (m.captured || m.san.includes('+')) continue;
    c.move(m.san);
    const lands = c.attackers(m.to, them).length === 0 || c.attackers(m.to, me).length > 0;
    const t = lands ? trappedOnBoard(c.fen(), them) : null;
    c.undo();
    if (!t) continue;
    const type = t.piece === 'queen' ? 'q' : 'r';
    return { san: m.san, from: m.from, to: m.to, square: t.square, piece: type, gain: TRAP_VALUE[type] ?? 5 };
  }
  return null;
}

/** A threat worth naming wins at least this much (pawns: more than a pawn —
 *  a pawn attacked is on almost every move), or mates. */
export const OWN_THREAT_MIN = 2;

/** What the side to move on `fen` can win at once — the threat standing for
 *  them on the board (a mate, a promotion, a capture that wins). */
export function standingThreat(fen: string): ImmediateWin | null {
  const w = immediateWin(fen);
  return w.san && (w.mate || w.gain >= OWN_THREAT_MIN) ? w : null;
}

/** WHAT `san`, PLAYED ON `fenBefore`, NOW THREATENS, or null. */
export function ownThreat(fenBefore: string, san: string): OwnThreat | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  const me = c.turn();
  let played;
  try { played = c.move(san); } catch { return null; }
  if (!played || c.inCheck() || c.isGameOver()) return null;
  // A capture they take back is the exchange going on, not a threat: what the
  // piece would hit next is answered by the recapture (10.Nxd5 "threatening"
  // the queen on e7 while …exd5 is there).
  if (played.captured && c.attackers(played.to, c.turn()).length > 0) return null;
  const again = sideToMoveAs(c.fen(), me);
  if (!again) return null;
  const now = standingThreat(again);
  if (!now || !now.san || !now.from || !now.to) {
    // NO CAPTURE YET, BUT A TRAP (WO-WHY-01, his Alapin 23.Rd1: "a4 next and
    // the rook on b5 is trapped"): a quiet move that cages a rook or queen,
    // new with this move.
    const trap = trapMoveOn(again);
    if (!trap) return null;
    const before = sideToMoveAs(fenBefore, me);
    if (before && trapMoveOn(before)) return null;
    if (immediateWin(c.fen()).gain >= trap.gain) return null;
    return { san: played.san, side: me, carry: { san: trap.san, from: trap.from, to: trap.to }, won: { square: trap.square, piece: trap.piece }, gain: trap.gain, mate: false, trap: true };
  }
  // NEW: the board before the move did not already give this much.
  const was = immediateWin(fenBefore);
  if (!now.mate && now.gain <= was.gain) return null;
  if (now.mate && was.mate) return null;
  // Theirs to take first: a threat they win back more than at once is no threat
  // of yours, it is a piece left loose (the error computer's).
  const theirs = immediateWin(c.fen());
  if (!now.mate && theirs.gain >= now.gain) return null;
  return { san: played.san, side: me, carry: { san: now.san, from: now.from, to: now.to }, won: now.won, gain: now.gain, mate: now.mate, trap: false };
}
