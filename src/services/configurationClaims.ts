// configurationClaims — does a note's STRUCTURAL claim hold on this board?
//
// The geometry guard removed squares from floating notes, and that was
// necessary and nowhere near sufficient. Caught on prod, move 4 of a live game
// (David 2026-08-08):
//
//   board: rnbqkb1r/pp1ppppp/5n2/8/3QP3/8/PPP2PPP/RNB1KBNR w KQkq - 1 4
//   spoke: "Doubled rooks on the open file x-ray the opposing rook behind a
//           knight, pinning that knight to the back rank."
//
// Every rook is on its starting square. There are no doubled rooks, no open
// file, no rook behind a knight. The note names no SQUARE, so the guard passed
// it, and `gradeNarrationText` keeps it too — that grader validates
// square-anchored claims, and this sentence has none. It is the same lie the
// position-selection rule exists to prevent, wearing different clothes: fluent,
// internally consistent, and true of somebody else's board.
//
// A note reached by PATTERN may teach the pattern. It may not assert a
// configuration. So: every structural feature the prose NAMES must be provable
// on the live position, or the note is not spoken here.
//
// Deliberately narrow. Each claim below is one a chess.js read can settle
// outright; anything not listed is not checked, because a guard that guesses is
// worse than one that admits its scope.
import { Chess } from 'chess.js';

type Color = 'w' | 'b';

const FILES = 'abcdefgh'.split('');

interface Board {
  chess: Chess;
  pieces: Array<{ type: string; color: Color; square: string }>;
}

const read = (fen: string): Board | null => {
  try {
    const chess = new Chess(fen);
    const pieces: Board['pieces'] = [];
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq) pieces.push({ type: sq.type, color: sq.color, square: sq.square });
      }
    }
    return { chess, pieces };
  } catch {
    return null;
  }
};

/** Two rooks of the SAME colour sharing a file. */
const hasDoubledRooks = (b: Board): boolean => {
  for (const color of ['w', 'b'] as Color[]) {
    const files = b.pieces.filter((p) => p.type === 'r' && p.color === color).map((p) => p.square[0]);
    if (new Set(files).size < files.length) return true;
  }
  return false;
};

/** A file with no pawns of either colour on it. */
const hasOpenFile = (b: Board): boolean =>
  FILES.some((f) => !b.pieces.some((p) => p.type === 'p' && p.square[0] === f));

/** A file with pawns of one colour only — the half-open file. */
const hasHalfOpenFile = (b: Board): boolean =>
  FILES.some((f) => {
    const pawns = b.pieces.filter((p) => p.type === 'p' && p.square[0] === f);
    return pawns.length > 0 && new Set(pawns.map((p) => p.color)).size === 1;
  });

/** A pawn with no enemy pawn ahead of it on its file or either neighbour. */
const hasPassedPawn = (b: Board): boolean =>
  b.pieces.some((p) => {
    if (p.type !== 'p') return false;
    const file = FILES.indexOf(p.square[0]);
    const rank = Number(p.square[1]);
    const forward = p.color === 'w' ? 1 : -1;
    return !b.pieces.some((q) => {
      if (q.type !== 'p' || q.color === p.color) return false;
      const qf = FILES.indexOf(q.square[0]);
      const qr = Number(q.square[1]);
      return Math.abs(qf - file) <= 1 && (qr - rank) * forward > 0;
    });
  });

/** Two pawns of one colour on the same file. */
const hasDoubledPawns = (b: Board): boolean => {
  for (const color of ['w', 'b'] as Color[]) {
    const files = b.pieces.filter((p) => p.type === 'p' && p.color === color).map((p) => p.square[0]);
    if (new Set(files).size < files.length) return true;
  }
  return false;
};

/** A pawn with no friendly pawn on either neighbouring file. */
const hasIsolatedPawn = (b: Board): boolean =>
  b.pieces.some((p) => {
    if (p.type !== 'p') return false;
    const file = FILES.indexOf(p.square[0]);
    return !b.pieces.some((q) =>
      q.type === 'p' && q.color === p.color && q.square !== p.square &&
      Math.abs(FILES.indexOf(q.square[0]) - file) === 1);
  });

const hasBishopPair = (b: Board): boolean =>
  (['w', 'b'] as Color[]).some((c) => b.pieces.filter((p) => p.type === 'b' && p.color === c).length >= 2);

const hasQueensOff = (b: Board): boolean => !b.pieces.some((p) => p.type === 'q');

/** Phrase → the check that settles it. Order matters only for readability. */
const CLAIMS: Array<{ re: RegExp; holds: (b: Board) => boolean; label: string }> = [
  { re: /\bdoubled rooks?\b|\brooks? (?:are )?doubled\b/i, holds: hasDoubledRooks, label: 'doubled rooks' },
  { re: /\bopen file\b/i, holds: hasOpenFile, label: 'open file' },
  { re: /\bhalf-?open file\b/i, holds: hasHalfOpenFile, label: 'half-open file' },
  { re: /\bpassed pawns?\b/i, holds: hasPassedPawn, label: 'passed pawn' },
  { re: /\bdoubled pawns?\b/i, holds: hasDoubledPawns, label: 'doubled pawns' },
  { re: /\bisolated pawn\b|\bisolani\b/i, holds: hasIsolatedPawn, label: 'isolated pawn' },
  { re: /\bbishop pair\b|\btwo bishops\b/i, holds: hasBishopPair, label: 'bishop pair' },
  // PLURAL only: "the queens are off" claims the trade; "step your queen off
  // the d-file" is an instruction about ONE queen and claims nothing (1380
  // re-walk, 11.Qe1 — the singular match refused a true principle line).
  { re: /\bqueens (?:are )?(?:off|traded|exchanged)\b/i, holds: hasQueensOff, label: 'queens off' },
];

/** The first structural claim the text makes that is FALSE here, or null when
 *  every claim it makes holds (including when it makes none). */
export function falseConfigurationClaim(text: string, fen: string): string | null {
  const b = read(fen);
  if (!b) return null;               // unreadable board judges nothing
  for (const c of CLAIMS) {
    if (!c.re.test(text) || c.holds(b)) continue;
    if (claimsThePresent(text, c.re)) return c.label;
  }
  return null;
}

/** A structure named as a GOAL or a PRINCIPLE is not a claim about this board:
 *  "here is what to build toward: a passed pawn on the c-file", "a rook needs
 *  an open file". The review door refused both (measurement 2026-09-30), and
 *  the Learn plan line shares the checker. A match counts only when no
 *  aspiration word comes before it in its own sentence. */
// …and a push FOR a structure is a push toward it ("…c5 and then …d4 push for a passed pawn" over a
// majority with no passer yet — 1671V8LrEwk#51 was refused, "board lacks passed pawn").
const ASPIRATION = /\b(?:toward|towards|build|builds|create|creates|make|makes|needs?|wants?|aims?|plan|taking shape|to get|would|could|if|will|once|push(?:es)? for|play(?:s)? for|go(?:es)? for)\b/i;
const FUTURE_AFTER = /^\s*(?:will|would|could|is to come|is still to come|comes? from|to come)\b/i;
function claimsThePresent(text: string, re: RegExp): boolean {
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of text.matchAll(global)) {
    const start = m.index ?? 0;
    const sentenceStart = text.lastIndexOf('. ', start) + 1;
    // …or a future after it in the same clause ("the passed pawn WILL COME
    // from your queenside majority", danya b3: AtNlFBWBWPw#267 was refused,
    // "board lacks passed pawn", over a pawn that is still to be made).
    const after = text.slice(start + m[0].length).split(/[.,;:]/)[0];
    if (FUTURE_AFTER.test(after)) continue;
    if (!ASPIRATION.test(text.slice(sentenceStart, start))) return true;
  }
  return false;
}

/** Convenience: is this text safe to speak over this board? */
export const configurationClaimsHold = (text: string, fen: string): boolean =>
  falseConfigurationClaim(text, fen) === null;
