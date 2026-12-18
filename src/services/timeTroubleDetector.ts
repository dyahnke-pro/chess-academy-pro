// Time-trouble detector (David 2026-05-27).
//
// The Play-with-Coach clock now persists `clockRemainingMs` — the remaining
// time (ms) for the side that moved, per ply — on clocked games. This crosses
// that against the player's blunders (`mistakePuzzles`): a mistake made at or
// under LOW_TIME_MS is a time-trouble hit. Pure post-process, no schema change.
// Feeds the unified weakness profile so "you crumble on the clock" drives the
// plan and routes to timed practice.
//
// Coach-game clocks are opt-in, so the signal is sparse until the student
// plays timed games. Imported-game `[%clk]` extraction is a follow-up source.

import type { GameRecord, MistakePuzzle } from '../types';

/** At/under this much time on the clock, a blunder counts as time-trouble. */
export const LOW_TIME_MS = 30_000;

export interface TimeTroubleHit {
  gameId: string;
  moveNumber: number;
  playerColor: 'white' | 'black';
  cpLoss: number;
  remainingMs: number;
  fen: string;
}

/** Half-move (ply) index for a full-move number + side. White's move 1 is
 *  ply 0, Black's move 1 is ply 1, White's move 2 is ply 2, etc. */
function plyIndex(moveNumber: number, color: 'white' | 'black'): number {
  return (moveNumber - 1) * 2 + (color === 'white' ? 0 : 1);
}

/**
 * Flag the player's blunders that were made in time trouble. A game qualifies
 * only if it carries per-ply clock data (`clockRemainingMs`); each of its
 * mistakes is mapped to its ply and kept when the clock was at/under the bar.
 */
export function detectTimeTrouble(games: ReadonlyArray<Pick<GameRecord, 'id' | 'clockRemainingMs'>>, mistakes: MistakePuzzle[]): TimeTroubleHit[] {
  const clockByGame = new Map<string, number[]>();
  for (const g of games) {
    if (g.clockRemainingMs && g.clockRemainingMs.length > 0) clockByGame.set(g.id, g.clockRemainingMs);
  }
  if (clockByGame.size === 0) return [];

  const hits: TimeTroubleHit[] = [];
  for (const m of mistakes) {
    const clock = clockByGame.get(m.sourceGameId);
    if (!clock) continue;
    const ply = plyIndex(m.moveNumber, m.playerColor);
    if (ply < 0 || ply >= clock.length) continue;
    const remainingMs = clock[ply];
    if (typeof remainingMs !== 'number' || remainingMs > LOW_TIME_MS) continue;
    hits.push({
      gameId: m.sourceGameId,
      moveNumber: m.moveNumber,
      playerColor: m.playerColor,
      cpLoss: m.cpLoss,
      remainingMs,
      fen: m.fen,
    });
  }
  hits.sort((a, b) => a.remainingMs - b.remainingMs);
  return hits;
}

// ───────────── the clock and the opponent, read for the coach ─────────────
// (Danya gold row 15: "low on the clock: simplify and play fast", "the
// opponent is a fast player, don't fall behind", "both players are spending
// lots of time", "making the opponent burn clock is good", "an instant reply
// means preparation", "against a much stronger opponent, play your main
// repertoire"). The same record fields the detector above reads
// (`clockRemainingMs`), plus the PGN TimeControl and the two ratings. Data
// only; `teachingSentence.renderClockRead` words it.

/** The game fields a clock read needs, as the app stores them. */
export interface GameClock {
  /** Per ply, the mover's remaining time after the move (ms). */
  clockRemainingMs: readonly number[];
  /** PGN TimeControl, "base+increment" in seconds ("900+10"), or null. */
  timeControl: string | null;
  whiteElo: number | null;
  blackElo: number | null;
  /** Plies played on the board the move is read from (the move read is ply
   *  index `ply`, its clock at `clockRemainingMs[ply]` when recorded). */
  ply: number;
}

export type ClockRead =
  | { kind: 'clock-low'; mine: boolean; leftSec: number; otherSec: number }
  | { kind: 'clock-they-fast'; theirAvgSec: number; yourAvgSec: number; yourLeftSec: number; theirLeftSec: number }
  | { kind: 'clock-both-burning'; whiteSec: number; blackSec: number; move: number; baseSec: number }
  | { kind: 'clock-they-burned'; spentSec: number; theirLeftSec: number; yourLeftSec: number; move: number; over: 1 | 2 }
  | { kind: 'clock-long-game'; baseSec: number; yourLeftSec: number }
  | { kind: 'clock-instant'; spentSec: number; move: number; behindSec: number }
  | { kind: 'clock-fast-short'; theirLeftSec: number; theirAvgSec: number }
  | { kind: 'rating-gap'; theirs: number; yours: number }
  // ── games 21–25 (gaps-r5-lessons) ──
  /** The student's clock is under half the opponent's and under a quarter of the base (INCk #142/#152–#154). */
  | { kind: 'clock-behind'; yourLeftSec: number; theirLeftSec: number }
  /** The opponent has under 30% of the base and at most 80% of the student's time (HvrX #140). */
  | { kind: 'clock-they-short'; theirLeftSec: number; yourLeftSec: number; baseSec: number }
  /** The game's first move: the time control and the opponent's rating (Dj #1). */
  | { kind: 'game-frame'; baseSec: number; incSec: number; theirs: number | null; yours: number | null };

/** Low: under an eighth of the base time, and never more than two minutes.
 *  Measured on his games' clocks: his first "entering time pressure" remark
 *  came at 67s of a 600s game (11%); a tenth (60s) missed it. */
const LOW_SHARE = 0.125;
const LOW_CAP_SEC = 120;
/** "Both burning": each side has used this share of the base by this move. */
const BURN_SHARE = 0.45;
const BURN_BY_MOVE = 25;
/** A burned move: this share of what they had, and at least a minute. */
const BURN_MOVE_SHARE = 0.1;
const BURN_MOVE_MIN_SEC = 60;
/** Short of time for the fast-while-short read: under this share of the base. */
const SHORT_SHARE = 0.3;
/** A quick move, for the fast-while-short read. */
const FAST_MOVE_SEC = 10;
/** A fast mover: a move on average at most this share of the other side's
 *  (over the last five moves each, or over the whole game). */
const FAST_RATIO = 0.6;
/** ...and the student this share of the base behind on the clock. Measured:
 *  in a 300s game he warned at 59s behind (a 60s floor missed it). */
const FAST_BEHIND_BASE_SHARE = 0.1;
/** A long game: from this base, past this move, with this share of the base
 *  left, there is time to think a sharp move through. */
const LONG_BASE_SEC = 900;
const LONG_FROM_MOVE = 8;
const LONG_LEFT_SHARE = 0.5;
/** An instant reply, from this move on (book moves before it are fast anyway). */
const INSTANT_SEC = 2;
const INSTANT_FROM_MOVE = 6;
/** A stronger opponent: this many rating points above the student. */
const RATING_GAP = 150;
/** Behind on the clock: under this share of the opponent's time, and of the base. */
const BEHIND_OF_THEIRS = 0.5;
const BEHIND_BASE_SHARE = 0.25;
/** They may run short: under this share of the base, and at most this share of the student's time. */
const THEY_SHORT_BASE_SHARE = 0.3;
const THEY_SHORT_OF_YOURS = 0.8;

function parseTc(tc: string | null): { base: number; inc: number } | null {
  if (!tc) return null;
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc.trim());
  return m ? { base: Number(m[1]), inc: Number(m[2] ?? 0) } : null;
}

/** Seconds a ply took, from the record: the mover's clock before it (its
 *  previous ply two back, or the base) minus after it, plus the increment. */
function spentAt(ms: readonly number[], i: number, base: number, inc: number): number | null {
  const after = ms[i];
  if (after == null) return null;
  const before = i >= 2 ? ms[i - 2] : base * 1000;
  if (before == null) return null;
  return Math.max(0, (before - after) / 1000 + inc);
}

/**
 * Every clock and rating read for the move at ply `g.ply`, from the student's
 * seat. The mover of ply i is White when i is even.
 */
export function clockReads(g: GameClock, student: 'w' | 'b'): ClockRead[] {
  const out: ClockRead[] = [];
  const tc = parseTc(g.timeControl);
  const ms = g.clockRemainingMs;
  const yours = student === 'w' ? g.whiteElo : g.blackElo;
  const theirs = student === 'w' ? g.blackElo : g.whiteElo;
  if (yours != null && theirs != null && theirs - yours >= RATING_GAP) out.push({ kind: 'rating-gap', theirs, yours });
  if (!tc || ms.length === 0) return out;
  // the game's first move: the frame it is played in (time control, the opponent's rating)
  if (g.ply === 0) out.push({ kind: 'game-frame', baseSec: tc.base, incSec: tc.inc, theirs, yours });
  const last = Math.min(g.ply, ms.length - 1);
  const sideOf = (i: number): 'w' | 'b' => (i % 2 === 0 ? 'w' : 'b');
  const leftOf = (side: 'w' | 'b'): number | null => {
    for (let i = last; i >= 0; i -= 1) if (sideOf(i) === side) return ms[i] / 1000;
    return null;
  };
  const yourLeft = leftOf(student);
  const theirLeft = leftOf(student === 'w' ? 'b' : 'w');
  if (yourLeft == null || theirLeft == null) return out;
  const low = Math.min(tc.base * LOW_SHARE, LOW_CAP_SEC);
  const moveNo = Math.floor(last / 2) + 1;
  // the student is low (whoever moved: his remarks about his own clock come
  // on the opponent's moves too); the opponent when they moved and are low
  const mover = sideOf(last);
  if (yourLeft < low) out.push({ kind: 'clock-low', mine: true, leftSec: Math.round(yourLeft), otherSec: Math.round(theirLeft) });
  if (mover !== student && theirLeft < low) out.push({ kind: 'clock-low', mine: false, leftSec: Math.round(theirLeft), otherSec: Math.round(yourLeft) });
  // behind on the clock (not yet low): play fast, keep it simple
  if (yourLeft >= low && yourLeft < theirLeft * BEHIND_OF_THEIRS && yourLeft < tc.base * BEHIND_BASE_SHARE) {
    out.push({ kind: 'clock-behind', yourLeftSec: Math.round(yourLeft), theirLeftSec: Math.round(theirLeft) });
  }
  // the opponent may run short (not yet low)
  if (theirLeft >= low && theirLeft < tc.base * THEY_SHORT_BASE_SHARE && theirLeft <= yourLeft * THEY_SHORT_OF_YOURS) {
    out.push({ kind: 'clock-they-short', theirLeftSec: Math.round(theirLeft), yourLeftSec: Math.round(yourLeft), baseSec: tc.base });
  }
  // average time a move over each side's last five moves
  const avg = (side: 'w' | 'b'): number | null => {
    const xs: number[] = [];
    for (let i = last; i >= 0 && xs.length < 5; i -= 1) if (sideOf(i) === side) { const s = spentAt(ms, i, tc.base, tc.inc); if (s != null) xs.push(s); }
    return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const them: 'w' | 'b' = student === 'w' ? 'b' : 'w';
  const ta = avg(them); const ya = avg(student);
  // the whole game so far: time used over moves played, each side
  const movesOf = (side: 'w' | 'b'): number => { let n = 0; for (let i = last; i >= 0; i -= 1) if (sideOf(i) === side) n += 1; return n; };
  const gameAvg = (side: 'w' | 'b', left: number): number | null => { const n = movesOf(side); return n >= 3 ? (tc.base + tc.inc * n - left) / n : null; };
  const tg = gameAvg(them, theirLeft); const yg = gameAvg(student, yourLeft);
  const behind = theirLeft - yourLeft >= tc.base * FAST_BEHIND_BASE_SHARE;
  const recentFast = ta != null && ya != null && ta <= ya * FAST_RATIO;
  // the whole game counts once the student is under half the base (in a
  // 300s game he says it at 121s, his last five moves no slower than theirs)
  const gameFast = yourLeft < tc.base * 0.5 && tg != null && yg != null && yg > 0 && tg <= yg * FAST_RATIO;
  const pair: [number, number] | null = recentFast && ta != null && ya != null ? [ta, ya] : gameFast && tg != null && yg != null ? [tg, yg] : null;
  if (behind && pair) {
    const [t, y] = pair;
    out.push({ kind: 'clock-they-fast', theirAvgSec: Math.round(t), yourAvgSec: Math.round(y), yourLeftSec: Math.round(yourLeft), theirLeftSec: Math.round(theirLeft) });
  }
  // short of time and moving fast: their last two moves quick, under a third of the base left
  const recent: number[] = [];
  for (let i = last; i >= 0 && recent.length < 2; i -= 1) if (sideOf(i) === them) { const x = spentAt(ms, i, tc.base, tc.inc); if (x != null) recent.push(x); }
  if (recent.length === 2 && theirLeft < tc.base * SHORT_SHARE && Math.max(...recent) <= FAST_MOVE_SEC) out.push({ kind: 'clock-fast-short', theirLeftSec: Math.round(theirLeft), theirAvgSec: Math.round((recent[0] + recent[1]) / 2) });
  // both burning
  const used = (left: number): number => tc.base + tc.inc * moveNo - left;
  if (moveNo <= BURN_BY_MOVE && used(yourLeft) >= tc.base * BURN_SHARE && used(theirLeft) >= tc.base * BURN_SHARE) {
    out.push({ kind: 'clock-both-burning', whiteSec: Math.round(student === 'w' ? yourLeft : theirLeft), blackSec: Math.round(student === 'w' ? theirLeft : yourLeft), move: moveNo, baseSec: tc.base });
  }
  // a long game, time to think — never beside a hurry (speed up, a time scramble, a low clock)
  if (tc.base >= LONG_BASE_SEC && moveNo >= LONG_FROM_MOVE && yourLeft >= tc.base * LONG_LEFT_SHARE && !out.some((r) => r.kind === 'clock-they-fast' || r.kind === 'clock-both-burning' || r.kind === 'clock-low' || r.kind === 'clock-fast-short')) out.push({ kind: 'clock-long-game', baseSec: tc.base, yourLeftSec: Math.round(yourLeft) });
  // the opponent's last move: burned, or instant; else their last two moves
  // together burned (measured: he calls a 116s think then a 12s move
  // "burning clock", and a 119s then 50s pair a sign they are struggling)
  const theirPlies: number[] = [];
  for (let i = last; i >= 0 && theirPlies.length < 2; i -= 1) if (sideOf(i) === them) theirPlies.push(i);
  const had = (i: number): number => (i >= 2 ? ms[i - 2] / 1000 : tc.base) + tc.inc;
  const s1 = theirPlies.length ? spentAt(ms, theirPlies[0], tc.base, tc.inc) : null;
  if (s1 != null) {
    const i = theirPlies[0];
    const s2 = theirPlies.length > 1 ? spentAt(ms, theirPlies[1], tc.base, tc.inc) : null;
    if (s1 >= Math.max(BURN_MOVE_MIN_SEC, had(i) * BURN_MOVE_SHARE)) out.push({ kind: 'clock-they-burned', spentSec: Math.round(s1), theirLeftSec: Math.round(theirLeft), yourLeftSec: Math.round(yourLeft), move: Math.floor(i / 2) + 1, over: 1 });
    else if (s1 <= INSTANT_SEC && Math.floor(i / 2) + 1 >= INSTANT_FROM_MOVE) out.push({ kind: 'clock-instant', spentSec: Math.round(s1), move: Math.floor(i / 2) + 1, behindSec: Math.max(0, Math.round(theirLeft - yourLeft)) });
    else if (s2 != null && s1 + s2 >= Math.max(BURN_MOVE_MIN_SEC, had(theirPlies[1]) * BURN_MOVE_SHARE)) out.push({ kind: 'clock-they-burned', spentSec: Math.round(s1 + s2), theirLeftSec: Math.round(theirLeft), yourLeftSec: Math.round(yourLeft), move: Math.floor(i / 2) + 1, over: 2 });
  }
  return out;
}
