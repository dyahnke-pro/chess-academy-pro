/**
 * reviewSacrifice — the deterministic COMPENSATION PROFILE for a sound sacrifice.
 *
 * David 2026-07-20 (the narrating-vs-teaching insight): the coach used to ASSERT
 * "the attack is worth far more than the material" on a sacrifice. That's a claim,
 * not teaching. Teaching WHY the piece is worth giving means naming the concrete,
 * board-true compensation — and every reason here is computed (G0), never invented:
 *
 *   1. King stuck in the centre — the defender's king is still central, past the
 *      opening, with an open central file bearing on it (chess.js + open-file scan).
 *   2. Development lead — the attacker has more pieces in play than the defender
 *      (minor pieces off the back rank + castled), counted straight off the board.
 *   3. The verdict — the position after the sacrifice already favours the attacker
 *      (the engine eval, which encodes the future; we NEVER say "engine").
 *
 * A clause is emitted ONLY when it is true; an untrue reason is omitted. These are
 * exactly the "measure the compensation" facts the sacrifice needs to be TAUGHT,
 * not asserted — and king-in-centre + development-lead are reusable keystones.
 */
import { Chess } from 'chess.js';
import { describeStructure } from './boardStructure';
import { developmentScore } from './development';

/** The mover's-perspective clauses explaining what the sacrifice BUYS. Ordered
 *  most-telling first; empty when no board-true compensation can be named. */
/**
 * A SACRIFICE THAT LOSES IS A BLUNDER, AND A BLUNDER HAS NO COMPENSATION TO
 * NAME (WO-STANDARD-01 D-4, prod tape 2026-09-22). The Vienna sample review
 * spoke "It was a sacrifice — compensation: the position holds up completely"
 * on Nxe4??, a 4.7-point blunder. Two things let it through: the review caller
 * handed this function the STUDENT's eval where it expects the MOVER's (so the
 * opponent's losing sac read as +4.7), and nothing here asked whether the
 * material given was ever coming back. Now: when the mover's eval after the
 * sac is worse than two pawns down, there is no compensation — the verdict
 * facet already says what it cost, and this returns nothing rather than a
 * board-true clause ("you're ahead in development") dressed up as a reason.
 */
const NO_COMPENSATION_BELOW_CP = -150;

/** The cost, in the mover's centipawns, above which a sacrifice has not paid
 *  for itself — the review's inaccuracy bar. */
export const SAC_COST_BAR_CP = 50;

export function sacrificeCompensation(
  fenAfter: string,
  moverColorWB: 'w' | 'b',
  moverPovEvalCp: number | null,
  // WHO SACRIFICED, from the student's chair. Required, so no caller inherits
  // a default seat: every clause below names the mover, and the mover is
  // "you" only when it is the student (walk 5, R13: the opponent's Rxf6 was
  // voiced "compensation: you were already on top here").
  moverIsStudent: boolean,
  // The mover's eval BEFORE the sacrifice. REQUIRED (walk 6, R11/R14): the
  // same review said "inaccuracy, costing 0.6" and "compensation: the position
  // holds up completely" on one ply, and "compensation: they were already on
  // top here" for a side that was on top BEFORE it gave anything. Compensation
  // is what the material BUYS, so it is measured against where the mover stood.
  moverPovBeforeCp: number | null,
): string[] {
  const clauses: string[] = [];
  const they = moverIsStudent ? "you're" : "they're";
  if (moverPovEvalCp !== null && moverPovEvalCp < NO_COMPENSATION_BELOW_CP) return clauses;
  // A sac that COST (by the grading's own inaccuracy bar) has not been paid
  // back; the verdict facet names what it cost, and there is nothing to add.
  if (moverPovEvalCp !== null && moverPovBeforeCp !== null
    && moverPovEvalCp < moverPovBeforeCp - SAC_COST_BAR_CP) return clauses;
  let board: Chess;
  try { board = new Chess(fenAfter); } catch { return clauses; }
  const enemy: 'w' | 'b' = moverColorWB === 'w' ? 'b' : 'w';

  // 0. THE SAC THAT CASHES OUT (review walk 2065, 2026-09-26: Rxc7+ gave the
  //    exchange to reach a won pawn ending, and the review could only say "the
  //    position holds up completely"). When the sacrificing piece is the
  //    mover's last and the enemy has none, the recapture leaves kings and
  //    pawns — that ending IS what the material bought.
  const heavy = (c: 'w' | 'b'): number => board.board().flat()
    .filter((x) => !!x && x.color === c && x.type !== 'k' && x.type !== 'p').length;
  if (heavy(moverColorWB) <= 1 && heavy(enemy) === 0) {
    const won = moverPovEvalCp !== null && moverPovEvalCp >= 200;
    clauses.push(won ? 'it forces a king-and-pawn ending, and that ending is won' : 'it forces a king-and-pawn ending');
    return clauses;
  }

  // 1. Enemy king stuck in the CENTRE — the keystone concept (extracted as a
  //    reusable predicate so a standalone beat can teach it too).
  if (enemyKingStuckInCenter(fenAfter, moverColorWB)) {
    clauses.push(`${moverIsStudent ? 'their' : 'your'} king is stuck in the centre with the files opening around it`);
  }

  // 2. Development lead — more pieces in play than the defender.
  const lead = developedCount(board, moverColorWB) - developedCount(board, enemy);
  if (lead >= 2) {
    clauses.push(`${they} ${lead === 2 ? 'two pieces' : `${lead} pieces`} ahead in development`);
  }

  // 3. The verdict — the sac PUT the attacker on top. Never say "engine".
  //    "The position holds up completely" is DELETED (lead 2026-10-20, the
  //    Najdorf Zagreb review): an eval that merely held names nothing the
  //    material bought, so a sac with no computed gain says nothing.
  if (moverPovEvalCp !== null && moverPovEvalCp >= 100 && (moverPovBeforeCp === null || moverPovBeforeCp < 100)) {
    clauses.push(`${they} already on top here`);
  }
  return clauses;
}

/**
 * The keystone concept of attacking chess: is the DEFENDER's king stuck in the
 * centre? True when — past the opening (fullmove ≥ 8) — the enemy king still sits
 * on a central file on its own half AND a central file (d/e) is OPEN, so it's
 * genuinely EXPOSED rather than merely un-castled. Pure board-truth (chess.js +
 * open-file scan), reusable by the sacrifice compensation and a standalone beat.
 */
export function enemyKingStuckInCenter(fen: string, moverColorWB: 'w' | 'b'): boolean {
  return enemyKingCentreRead(fen, moverColorWB) !== null;
}

/** WHAT THE KING IN THE CENTRE IS WORTH SAYING (2026-12-04): the same read,
 *  with the three things the sentence needs to carry its own point — the
 *  king's square, WHICH central file is open, whether that file is the king's
 *  own, and whether their castling rights are gone for good (so there is no
 *  shelter left to run to). The bare conclusion was 16 of the 16 facts this
 *  computer produced over the masterclass lines and the largest block of
 *  genuinely whyless teaching in the pool: "Their king is stuck in the centre
 *  with a central file open on it" named no file, no square and no
 *  consequence — and claimed the file was ON the king when the king can sit on
 *  c1 with the e-file open. Every field is read off the board. */
export interface KingCentreRead {
  kingSquare: string;
  /** The open central files (d/e), in order. */
  files: string[];
  /** True when one of them is the king's OWN file. */
  onKingFile: boolean;
  /** True when the FEN grants them no castling rights at all. */
  castlingGone: boolean;
}

export function enemyKingCentreRead(fen: string, moverColorWB: 'w' | 'b'): KingCentreRead | null {
  const enemy: 'w' | 'b' = moverColorWB === 'w' ? 'b' : 'w';
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const fullmove = Number(fen.split(' ')[5] ?? '0');
  const kingSq = findKing(board, enemy);
  // A king CASTLED LONG sits on c1/c8 with its rook beside it on d1/d8 — it
  // has reached safety (review walk 2026-10-01, ply 26: "attack their king
  // stuck on c1 before it ever reaches safety" about a castled king).
  const backRank = enemy === 'w' ? '1' : '8';
  const castledLong = kingSq !== null && kingSq === `c${backRank}`
    && board.get(`d${backRank}` as Parameters<typeof board.get>[0])?.type === 'r'
    && board.get(`d${backRank}` as Parameters<typeof board.get>[0])?.color === enemy;
  // A KING ON THE f-FILE is in the centre only while its own rook still sits
  // in the h-corner — it walked there instead of castling (Danya S-ZY 26…Kf8:
  // "their king is still in the centre" of a king that had castled, behind
  // f7, g7 and h7, with no rooks left).
  const hRook = board.get(`h${backRank}` as Parameters<typeof board.get>[0]);
  const fFileOut = kingSq !== null && kingSq[0] === 'f' && !(hRook?.type === 'r' && hRook.color === enemy);
  const central = kingSq !== null && !castledLong && !fFileOut
    && ['c', 'd', 'e', 'f'].includes(kingSq[0])
    && (enemy === 'w' ? ['1', '2'].includes(kingSq[1]) : ['7', '8'].includes(kingSq[1]));
  // A king whose side is ON MOVE and can castle right now is one move from
  // safety, before the student moves at all (review of chesscom-1040709576,
  // 2026-10-13: "attack their king stuck on e1" was said at 13…Qxd4 and died
  // at 14.O-O — the plan was announced to a king that castled next).
  if (board.turn() === enemy && board.moves().some((m) => m.startsWith('O-O'))) return null;
  let files: string[] = [];
  try {
    const s = describeStructure(fen);
    files = s ? ['d', 'e'].filter((f) => s.pawns.openFiles.includes(f)) : [];
  } catch { files = []; }
  if (!(fullmove >= 8 && central && files.length > 0) || kingSq === null) return null;
  const rights = fen.split(' ')[2] ?? '-';
  const theirs = enemy === 'w' ? /[KQ]/ : /[kq]/;
  return { kingSquare: kingSq, files, onKingFile: files.includes(kingSq[0]), castlingGone: !theirs.test(rights) };
}

const PIECE_NOUN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/**
 * WHY a positional / exchange sacrifice works when it isn't a direct mating sac
 * (David 2026-07-20 — Rxd7 in the Opera "still sounds generic; where's the why?"):
 * the sac RIPS A DEFENDER off the enemy king. True when the captured piece sat
 * ADJACENT to the enemy king (a piece shielding it). Pure board-truth: replay the
 * move, read the captured square + the enemy king square (chess.js). Returns a
 * why-clause, or null when the sac isn't a king-shield removal. Phrased to avoid
 * the "<piece> on <square>" pattern so it never trips narrationBoardAccurate on a
 * square the capture just vacated.
 */
export function describeSacBreaksKingShield(fenBefore: string, san: string): string | null {
  let board: Chess;
  let mv: ReturnType<Chess['move']> | null;
  // Guard the SAN apply too — chess.js throws on an illegal move (e.g. `O-O`
  // replayed onto a desynced / odds-game position). Defense-in-depth: the caller
  // pre-validates today, but a bare throw here bubbles to the review error
  // boundary (the prod `Invalid move: O-O` class).
  try {
    board = new Chess(fenBefore);
    mv = board.move(san);
  } catch {
    return null;
  }
  if (!mv || !mv.captured) return null;
  const enemy: 'w' | 'b' = mv.color === 'w' ? 'b' : 'w';
  // AFTER the move — the king hasn't moved on a capture.
  if (!besideKing(board, mv.to, enemy)) return null; // must be adjacent to the king
  // AN ATTACK NEEDS ATTACKERS (review walk 2065, 2026-09-26: Rxc7+ with the
  // rook as White's last piece — after Kxc7 it was a pawn ending, and the coach
  // said "the attack rolls straight on"). The sac rips the shield only if some
  // piece other than the one given up is still there to use the hole.
  const attackersLeft = board.board().flat().some((c) =>
    !!c && c.color === mv.color && c.type !== 'k' && c.type !== 'p' && c.square !== mv.to);
  if (!attackersLeft) return null;
  const capName = PIECE_NOUN[mv.captured] ?? 'piece';
  const isExchange = mv.piece === 'r' && (mv.captured === 'n' || mv.captured === 'b');
  const give = isExchange
    ? 'You give up the exchange — a rook for a minor piece'
    : `You give up the ${PIECE_NOUN[mv.piece] ?? 'piece'}`;
  return `${give}, but you tear the ${capName} away from beside their king and the attack rolls straight on`;
}

/** Does `square` stand beside `color`'s king — one of the eight squares
 *  around it? The one test of "the piece beside their king" for the
 *  sacrifice reads (the shield a sac rips, and the exchange sacrifice's
 *  `exchangeSacrifice`). */
export function besideKing(board: Chess, square: string, color: 'w' | 'b'): boolean {
  const kingSq = findKing(board, color);
  if (!kingSq) return false;
  const df = Math.abs(square.charCodeAt(0) - kingSq.charCodeAt(0));
  const dr = Math.abs(Number(square[1]) - Number(kingSq[1]));
  return df <= 1 && dr <= 1 && !(df === 0 && dr === 0);
}

/** Squares of the king of `color`, or null. */
function findKing(board: Chess, color: 'w' | 'b'): string | null {
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) return cell.square;
    }
  }
  return null;
}

/** How many pieces `color` has "in play": minors off their starting squares
 *  (the one reading, `development.ts`), plus one for a king that has left e1/e8. */
function developedCount(board: Chess, color: 'w' | 'b'): number {
  return developmentScore(board.board().flat().filter((c): c is NonNullable<typeof c> => !!c), color);
}
