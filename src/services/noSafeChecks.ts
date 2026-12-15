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
