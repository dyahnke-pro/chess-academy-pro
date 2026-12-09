// tiedDefender — THE WEAKNESS'S WORTH IS THE DEFENDERS IT TIES DOWN (teaching
// census: "even if it holds, its defenders can't leave"). Was MISSING as a
// computed fact — only prose in boardConcepts/moveInsight.
//
// A defender is TIED when the point it guards holds with it and falls without
// it: with the defender on the board the student cannot win the target, with
// that defender lifted off the student can (the legal SEE, both times). The
// event is the student's move that CREATED the tie — new pressure, said once.
//
// DUAL-USE: Learn says what the student's pressure just bought; a review can
// name the moment a tied defender walked away (the target then fell).
// Exact proof: the counts, read off the board.
// PURE: chess.js + the legal SEE.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import type { Proof } from './proof';
import { MATERIAL_VALUE } from './pieceValues';
import { PIECE_NAMES } from '../types/tacticTypes';

interface TiedDefender {
  defender: { square: Square; piece: PieceSymbol };
  target: { square: Square; piece: PieceSymbol };
  attackers: number;
  defenders: number;
}

const NAME = PIECE_NAMES as Readonly<Record<PieceSymbol, string>>;
const VAL = MATERIAL_VALUE as Readonly<Record<PieceSymbol, number>>;
const TIMES = ['no times', 'once', 'twice', 'three times', 'four times'];

function lifted(fen: string, sq: Square): string | null {
  try { const c = new Chess(fen); c.remove(sq); return c.fen(); } catch { return null; }
}

/** Every tie the student holds on `fen` (any side to move). */
export function findTiedDefenders(fen: string, student: Color): TiedDefender[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const them: Color = student === 'w' ? 'b' : 'w';
  const out: TiedDefender[] = [];
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.color !== them || cell.type === 'k') continue;
    const attackers = c.attackers(cell.square, student);
    if (attackers.length === 0) continue;
    if (legalSeeGainFor(fen, cell.square, student) > 0) continue;   // already loose — not a tie, a hanging piece
    const guards = c.attackers(cell.square, them);
    for (const g of guards) {
      const gp = c.get(g);
      if (!gp || gp.type === 'k') continue;
      const without = lifted(fen, g);
      if (!without) continue;
      if (legalSeeGainFor(without, cell.square, student) > 0) {
        out.push({ defender: { square: g, piece: gp.type }, target: { square: cell.square, piece: cell.type }, attackers: attackers.length, defenders: guards.length });
      }
    }
  }
  return out.sort((a, b) => VAL[b.defender.piece] - VAL[a.defender.piece] || VAL[b.target.piece] - VAL[a.target.piece]);
}

/** The tie the student's move just CREATED (absent before it), or null. */
export function newTiedDefender(fenBefore: string, fenAfter: string, student: Color): TiedDefender | null {
  const before = new Set(findTiedDefenders(fenBefore, student).map((t) => `${t.defender.square}>${t.target.square}`));
  return findTiedDefenders(fenAfter, student).find((t) => !before.has(`${t.defender.square}>${t.target.square}`)) ?? null;
}

export function tiedDefenderProof(t: TiedDefender): Proof {
  return {
    kind: 'count', exact: true,
    short: `you hit it ${TIMES[t.attackers] ?? `${t.attackers} times`} and it is guarded ${TIMES[t.defenders] ?? `${t.defenders} times`}`,
    full: `you hit the ${NAME[t.target.piece]} on ${t.target.square} ${TIMES[t.attackers] ?? `${t.attackers} times`} and it is guarded ${TIMES[t.defenders] ?? `${t.defenders} times`} — the ${NAME[t.defender.piece]} is the guard that holds it`,
    squares: [t.defender.square, t.target.square],
  };
}

export function tiedDefenderLine(t: TiedDefender): string {
  const f = tiedDefenderProof(t).full;
  return `Their ${NAME[t.defender.piece]} on ${t.defender.square} is tied down now: ${f}. That is what pressure buys — a piece that cannot leave.`;
}

/** THE GUARD A LOADED LINE TIES (games 11–15, 1AMY #176: "if the rook ever
 *  leaves, a7 falls"). A unit nothing attacks yet, with exactly ONE guard (a
 *  piece, not the king), on the line of an enemy slider whose only blocker is
 *  that slider's own pawn, and the pawn can step off the line (a legal push
 *  or capture that leaves it). The guard is tied before the attack lands:
 *  once the pawn moves, the slider hits the unit. Both seats; `holder` is the
 *  side whose slider waits. */
export interface LoadedGuard {
  holder: Color;
  target: { square: Square; piece: PieceSymbol };
  guard: { square: Square; piece: PieceSymbol };
  slider: { square: Square; piece: PieceSymbol };
  /** The holder's own pawn in the way. */
  blocker: Square;
}

const DIRS: Readonly<Record<'b' | 'r' | 'q', ReadonlyArray<readonly [number, number]>>> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};
const FILES = 'abcdefgh';

export function loadedLoneGuards(fen: string, holder: Color): LoadedGuard[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const them: Color = holder === 'w' ? 'b' : 'w';
  const out: LoadedGuard[] = [];
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.color !== holder || (cell.type !== 'b' && cell.type !== 'r' && cell.type !== 'q')) continue;
    for (const [df, dr] of DIRS[cell.type]) {
      let f = FILES.indexOf(cell.square[0]) + df; let r = Number(cell.square[1]) + dr;
      let blocker: Square | null = null;
      while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
        const sq = `${FILES[f]}${r}` as Square;
        const p = c.get(sq);
        if (p) {
          if (!blocker) {
            if (p.color !== holder || p.type !== 'p') break;
            blocker = sq;
          } else {
            if (p.color === them && p.type !== 'k' && VAL[p.type] <= VAL[cell.type]) {
              const guards = c.attackers(sq, them);
              const attackers = c.attackers(sq, holder);
              const g = guards.length === 1 ? c.get(guards[0]) : null;
              // The pawn can leave the line: a legal move of it (as if to move)
              // to a square off the slider's line.
              const asIf = new Chess(fen.replace(/ [wb] /, ` ${holder} `).replace(/ [a-h][36] /, ' - '));
              const onLine = (s: string): boolean => {
                const sf = FILES.indexOf(s[0]) - FILES.indexOf(cell.square[0]); const sr = Number(s[1]) - Number(cell.square[1]);
                return (df === 0 ? sf === 0 && Math.sign(sr) === dr : dr === 0 ? sr === 0 && Math.sign(sf) === df : sf * dr === sr * df && Math.sign(sf) === df);
              };
              const leaves = asIf.moves({ verbose: true, square: blocker }).some((m) => !onLine(m.to));
              if (attackers.length === 0 && g && g.type !== 'k' && g.type !== 'p' && leaves) {
                out.push({ holder, target: { square: sq, piece: p.type }, guard: { square: guards[0], piece: g.type }, slider: { square: cell.square, piece: cell.type }, blocker });
              }
            }
            break;
          }
        }
        f += df; r += dr;
      }
    }
  }
  return out;
}
