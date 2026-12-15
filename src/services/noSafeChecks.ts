// noSafeChecks — "I AM ALL OUT OF MEANINGFUL CHECKS" (Danya have-check, 2026-11-19).
//
// Danya, Wallach–Naroditsky: "White is threatening Ng6, and I am all out of
// meaningful checks." When the opponent threatens something and every check you
// have just hands over the checking piece, checks cannot be the answer: the
// position asks for a quiet defence or a deeper idea. No computer counted the
// checks a side has and whether any of them is safe.
//
// The read, chess.js only:
//   - a SAFE check lands on a square where the opponent cannot win the checking
//     piece (`legalSeeGain` ≤ 0 for them), or mates;
//   - it fires when the side to move has checks but none of them is safe, and
//     the opponent — given the move — has at least one safe check of their own.
// The text names their safe checks and how many checks you have.
import { Chess, type Color, type Move } from 'chess.js';
import { legalSeeGain } from './positionReadingService';
import { computeMustDefend, flipSideToMove } from './threatOut';
import { andList, countWord } from '../utils/andList';
import { materialBalance } from './pieceValues';

export interface NoSafeChecks { side: Color; yourChecks: string[]; theirSafeChecks: string[]; text: string; squares: string[] }

function checks(fen: string): { safe: Move[]; all: Move[] } {
  const c = new Chess(fen);
  const all = c.moves({ verbose: true }).filter((m) => m.san.includes('+') || m.san.includes('#'));
  const safe = all.filter((m) => {
    if (m.san.includes('#')) return true;
    const after = new Chess(fen);
    after.move(m.san);
    return legalSeeGain(after.fen(), m.to) <= 0;
  });
  return { safe, all };
}

/** The side to move has only checks that give the piece away while the other side has safe ones, or null. */
export function noSafeChecks(fen: string, student: Color): NoSafeChecks | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck()) return null;
  const mine = checks(fen);
  if (!mine.all.length || mine.safe.length) return null;
  // Only when checks would be the tempting way out (his "White is threatening
  // Ng6, and I am all out of meaningful checks"): the side to move faces a
  // threat — a piece it must defend, or a mate in one against it. A board with
  // nothing threatened asks no question of the checks (decision baseline
  // 2026-11-19: "they are out of useful checks … while you have Qd4+" on a
  // quiet board).
  const side0 = c.turn();
  const flippedProbe = flipSideToMove(fen);
  const mateThreat = !!flippedProbe && new Chess(flippedProbe).moves().some((m) => m.endsWith('#'));
  if (computeMustDefend(fen, side0).pieces.length === 0 && !mateThreat) return null;
  const flipped = flipSideToMove(fen);
  if (!flipped) return null;
  const theirs = checks(flipped);
  if (!theirs.safe.length) return null;
  const side = c.turn();
  const you = side === student;
  const theirSans = theirs.safe.map((m) => m.san);
  const n = mine.all.length;
  // A MATE IS NOT A "SAFE CHECK" (learn-mistakes-only bug 10: "while you
  // still have Qxg7#" listed a mate in one among checks): said as the mate.
  const mates = theirs.safe.filter((m) => m.san.includes('#')).map((m) => m.san);
  const quiet = theirs.safe.filter((m) => !m.san.includes('#')).map((m) => m.san);
  const mateWords = mates.length ? `mate in one with ${mates.length === 1 ? mates[0] : andList(mates)}` : '';
  const theirParts = [quiet.length ? `${quiet.length === 1 ? 'a safe check' : 'safe checks'} in ${andList(quiet)}` : '', mateWords].filter(Boolean).join(' and ');
  const yourParts = [quiet.length ? andList(quiet) : '', mateWords].filter(Boolean).join(' and ');
  const text = you
    ? `They have ${theirParts}, and you are out of useful checks: your ${n === 1 ? 'only check gives' : `${countWord(n)} checks all give`} the checking piece away. Checks will not save you here — look for a quiet move or a deeper idea.`
    : `${n === 1 ? 'Their only check gives' : n === 2 ? 'Both of their checks give' : `All ${countWord(n)} of their checks give`} the checking piece away, while you still have ${yourParts}.`;
  return { side, yourChecks: mine.all.map((m) => m.san), theirSafeChecks: theirSans, text, squares: theirs.safe.map((m) => m.to) };
}

export interface ChecksRunOut { side: Color; line: string[]; block: { san: string; piece: string; square: string }; guard: { piece: string; square: string }; text: string; squares: string[] }

const PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/**
 * THE CHECKS RUN OUT. The side to move is behind and has a safe check, the start of a possible
 * perpetual. But against every safe check the defender has an answer after which, at the latest
 * one check later, a piece steps in between with another piece guarding it and no safe check is
 * left. The read is chess.js only: two checks deep, every safe check of the checker answered.
 * Names one such line, the blocking piece and the piece that guards it.
 */
export function checksRunOut(fen: string, student: Color): ChecksRunOut | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const defender: Color = side === 'w' ? 'b' : 'w';
  // Only for a side that needs the checks: at least two points behind.
  const bal = materialBalance(fen);
  if ((side === 'w' ? bal : -bal) > -2) return null;
  const first = checks(fen).safe;
  if (!first.length || first.some((m) => m.san.includes('#'))) return null;
  type End = { line: string[]; block: Move };
  /** The defender, in check at `at`, has an answer that ends the safe checks with a guarded block; `deeper` allows one more check. */
  const ends = (at: string, deeper: boolean): End | null => {
    const d = new Chess(at);
    let viaKing: End | null = null;
    for (const r of d.moves({ verbose: true })) {
      const e = new Chess(at); e.move(r.san);
      const next = checks(e.fen()).safe;
      if (next.some((m) => m.san.includes('#'))) continue;
      if (!next.length) {
        // a block: a piece (not the king) lands without capturing, and another piece of its side guards it
        const guards = e.attackers(r.to, defender).filter((sq) => e.get(sq)?.type !== 'k');
        if (r.piece !== 'k' && !r.captured && guards.length && legalSeeGain(e.fen(), r.to) <= 0) return { line: [r.san], block: r };
        continue;
      }
      if (!deeper || viaKing) continue;
      let all: End | null = null;
      for (const n of next) {
        const f = new Chess(e.fen()); f.move(n.san);
        const tail = ends(f.fen(), false);
        if (!tail) { all = null; break; }
        if (!all) all = { line: [r.san, n.san, ...tail.line], block: tail.block };
      }
      if (all) viaKing = all;
    }
    return viaKing;
  };
  let shown: End | null = null;
  for (const m of first) {
    const a = new Chess(fen); a.move(m.san);
    const end = ends(a.fen(), true);
    if (!end) return null;
    if (!shown || end.line.length > shown.line.length) shown = { line: [m.san, ...end.line], block: end.block };
  }
  if (!shown) return null;
  const board = new Chess(fen);
  for (const s of shown.line) board.move(s);
  const guardSq = board.attackers(shown.block.to, defender).find((sq) => board.get(sq)?.type !== 'k');
  const guardAt = guardSq ? board.get(guardSq) : null;
  if (!guardSq || !guardAt) return null;
  const you = defender === student;
  const dot = (san: string, mover: Color): string => (mover === student ? san : `…${san}`);
  const before = shown.line.slice(0, -1).map((s, i) => dot(s, i % 2 === 0 ? side : defender)).join(' ');
  const blockSan = dot(shown.block.san, defender);
  const blocker = PIECE_NAME[shown.block.piece];
  const text = `${you ? 'Their' : 'Your'} checks run out: after ${before}, ${blockSan} steps in between, and ${you ? 'your' : 'their'} ${PIECE_NAME[guardAt.type]} on ${guardSq} guards the ${blocker}, so no safe check is left and the checking stops there.`;
  return { side, line: shown.line, block: { san: shown.block.san, piece: blocker, square: shown.block.to }, guard: { piece: PIECE_NAME[guardAt.type], square: guardSq }, text, squares: [shown.block.to, guardSq] };
}

export interface NoWayIn { attacker: Color; covered: Array<{ guard: { piece: string; square: string }; squares: string[] }>; text: string; squares: string[] }

const GUARD_ORDER: Record<string, number> = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

/**
 * NO WAY IN. One side's queen and at least one more piece can check a king that has at most one
 * pawn of its own beside it, yet every one of those checks loses the checking piece: each square
 * they could check from is covered. Names who covers which square. chess.js only; read for the
 * side that is not to move first (given the move), then for the side to move.
 */
export function noWayIn(fen: string, student: Color,
  /** REQUIRED: the engine's score of this board, White's seat (null = no read). "No way in" is a claim
   *  that an attack FAILS, and checks alone cannot prove it: an attack also gets in by a quiet move or a
   *  mate threat (the locked video, 31.Rg6+ onward: "Your attack has no way in" one move before your
   *  forced mate). So it is said only where the engine has the attacker no better than level, and never
   *  with no read. */
  best: { cp: number | null; mate: number | null } | null): NoWayIn | null {
  if (!best) return null;
  const attackerAhead = (attacker: Color): boolean => {
    if (best.mate !== null) return (best.mate > 0) === (attacker === 'w');
    return best.cp === null ? true : (attacker === 'w' ? best.cp : -best.cp) > 30;
  };
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const tryFor = (attackFen: string): NoWayIn | null => {
    const a = new Chess(attackFen);
    const attacker = a.turn();
    const defender: Color = attacker === 'w' ? 'b' : 'w';
    if (attackerAhead(attacker)) return null;
    const mine = checks(attackFen);
    if (mine.all.length < 2 || mine.safe.length) return null;
    const froms = new Set(mine.all.map((m) => m.from));
    if (froms.size < 2 || !mine.all.some((m) => m.piece === 'q')) return null;
    // the king they are after: at most one pawn of its own on the squares next to it
    const board = a.board().flat();
    const king = board.find((p) => p && p.type === 'k' && p.color === defender);
    if (!king) return null;
    const kf = king.square.charCodeAt(0), kr = Number(king.square[1]);
    const ringPawns = board.filter((p) => p && p.type === 'p' && p.color === defender && Math.abs(p.square.charCodeAt(0) - kf) <= 1 && Math.abs(Number(p.square[1]) - kr) <= 1).length;
    if (ringPawns > 1) return null;
    const by = new Map<string, { guard: { piece: string; square: string }; squares: string[] }>();
    const holds = new Map<string, string>();
    for (const m of mine.all) {
      const after = new Chess(attackFen); after.move(m.san);
      const takers = after.moves({ verbose: true }).filter((t) => t.to === m.to && t.captured).sort((x, y) => GUARD_ORDER[x.piece] - GUARD_ORDER[y.piece]);
      if (!takers.length) return null;
      const g = takers[0];
      const row = by.get(g.from) ?? { guard: { piece: PIECE_NAME[g.piece], square: g.from }, squares: [] };
      if (!row.squares.includes(m.to)) row.squares.push(m.to);
      if (m.captured) holds.set(m.to, PIECE_NAME[m.captured]);
      by.set(g.from, row);
    }
    const covered = [...by.values()];
    const you = defender === student;
    const own = you ? 'your' : 'their';
    const parts = covered.map((r) => {
      const empty = r.squares.filter((sq) => !holds.has(sq));
      const held = r.squares.filter((sq) => holds.has(sq)).map((sq) => `${own} ${holds.get(sq)} on ${sq}`);
      const does = [empty.length ? `covers ${andList(empty)}` : '', held.length ? `guards ${andList(held)}` : ''].filter(Boolean).join(' and ');
      return `${own} ${r.guard.piece} on ${r.guard.square} ${does}`;
    });
    const text = `${you ? 'Their' : 'Your'} attack has no way in: every square ${you ? 'they' : 'you'} could check from is covered. ${parts.map((x) => `${x.replace(/^./, (ch) => ch.toUpperCase())}.`).join(' ')} So each check just loses the checking piece.`;
    return { attacker, covered, text, squares: covered.flatMap((r) => [r.guard.square, ...r.squares]) };
  };
  const flipped = flipSideToMove(fen);
  return (flipped ? tryFor(flipped) : null) ?? tryFor(fen);
}
