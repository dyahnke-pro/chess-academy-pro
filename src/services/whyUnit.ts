// THE WHY UNIT (fix C, docs/danya-build/PLAN-WHY-DECIDER.md "THE WHY — WE DO
// NOT MESS IT UP"). The why is a TYPE, not a sentence: the move, ONE cause,
// ONE contrast, the proving line and the concept's fixed name — every field
// required. A turn that cannot fill one records a NAMED reason instead.
//
// How it is determined (research-checked 2026-12-17):
//   1. CONTRAST FIRST — the move the student had in mind: on a correction the
//      move they played against the better one; on a decision the move a
//      player at their rating most likely weighs (`humanMove`), when it is not
//      theirs.
//   2. CAUSE = THE DIFFERENCE between the two lines: what becomes true after
//      one and not the other (a mate, a piece lost or won, the king losing
//      castling, the bishop pair). Of the differences, the ONE with the biggest
//      stakes whose moment is inside the line's trust (`lineTrust`). A number
//      is never the cause.
//   3. PROOF = that line, up to the moment it proves; the voice says only its
//      point, the board draws the line.
//   4. CONCEPT = the difference's name in the ONE table (`conceptNames`).
// Each part is checked by the board: the contrast is a legal move, the cause is
// replayed on its own line, the proof is legal to its claim. A part that fails
// is dropped — the unit is then missing, never reworded. PURE: chess.js only.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { lineTrust, type LineTrustWhy } from './lineTrust';
import { humanMoveProbabilities } from './humanMove';
import { conceptAddsName, conceptPhrase, isMaterialMark, type ConceptId, type MaterialMark, type MaterialPiece } from './conceptNames';
import type { WhyMissingReason, WhyUnitState } from './coachDecisionEvents';
import { bookMoveWhy } from './bookMoveWhy';
import { boardCauses, NO_BOARD_CONTEXT, type BoardContext, pastOf, BOARD_CAUSE_COST_CAP, COST_EXEMPT_READERS, MATERIAL_STORY_READERS, READER_KIND, type WhyCauseReader } from './whyCauses';
import { isContested } from './engineConstants';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import type { HeatState } from './holdRate';
import type { WdlRead } from '../types';
import type { OpeningBook } from './openingSlip';

/** `computed`: a cause another computer proved on the board (the positional
 *  reader, the error computer), carried in its own words. */
export type WhyCauseKind = 'mate' | 'material' | 'promotion' | 'king' | 'bishop-pair' | 'computed';
export interface WhyCause {
  kind: WhyCauseKind;
  /** Which way the difference points: the worse line loses something
   *  (`loss`), or the better line wins something the other misses (`gain`). */
  direction: 'loss' | 'gain';
  /** The piece the difference is about (lost or won), when there is one. A
   *  `promotion`: the piece it becomes, or `p` for the pawn's run to the
   *  seventh (the near half of a promotion the line shows further on). */
  piece: PieceSymbol | null;
  /** The moving piece that does it, and the square, on the line. */
  by: PieceSymbol | null;
  square: string | null;
  /** What the difference is worth, centipawns (ranking inside the unit only). */
  stakesCp: number;
  /** A bishop-pair difference: the student's own pair given up, or theirs handed over. */
  pair: 'yours' | 'theirs' | null;
  /** The move that does it was a capture (the king's check: "takes on f7 with check"). */
  capture: boolean;
  /** A material loss whose piece is traded off on the better line too: the
   *  better move keeps the count level, not the piece. */
  tradedOnBetter: boolean;
  /** A `computed` cause: the proving computer's own sentence (past tense,
   *  "Your move …" or a fact about the board), so every surface says the SAME
   *  cause. Null for a cause the line shows (it is worded from its fields). */
  words: string | null;
  /** A cause a board reader proved (`whyCauses`): what the good move does and
   *  what the other move does instead, in its own words. Null otherwise. */
  board: { reader: WhyCauseReader; job: string; failsPast: string; failsWould: string; mechanism: boolean } | null;
}
export interface WhyContrast { san: string; role: 'better' | 'played' | 'human' }
export interface WhyProof { fen: string; uci: string[]; sans: string[]; trust: LineTrustWhy }
export interface WhyUnit {
  /** The move the why is about (the student's move). */
  move: string;
  cause: WhyCause;
  contrast: WhyContrast;
  proof: WhyProof;
  concept: ConceptId;
}
/** Why a unit could not be built — the one list lives with the turn row
 *  (`coachDecisionEvents.WhyMissingReason`) so the row records it unrenamed. */
export type WhyMissing = WhyMissingReason;
/** The contrast said with the cause, and whether it is the better move's JOB
 *  (what it does: a flight square, taking the attacker) — then the Hint's
 *  better-move rung has nothing left to add — or what the played move did wrong. */
export interface ContrastSaid {
  text: string; betterJob: boolean;
  /** What the mechanism is, so another surface can word it in its own tense
   *  and name the better move (Review): a flight square, the attacker taken,
   *  the played piece the only guard. */
  kind: 'flight' | 'takes-attacker' | 'only-guard' | 'job';
  /** The piece the mechanism is about (the attacker taken, the guard). */
  piece: PieceSymbol | null;
}
export type WhyResult =
  | { unit: WhyUnit; text: string; contrast: ContrastSaid | null }
  | { unit: null; missing: WhyMissing };

const MATERIAL_NAME_OF: Record<PieceSymbol, MaterialPiece | null> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: null };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
/** How far into a line the difference is read (plies). Trust decides what of
 *  it may be claimed; this only bounds the replay. */
const WINDOW = 8;

function play(c: Chess, u: string): ReturnType<Chess['move']> | null {
  try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
}
function uciOfSan(fen: string, san: string): string | null {
  try { const m = new Chess(fen).move(san); return m ? `${m.from}${m.to}${m.promotion ?? ''}` : null; } catch { return null; }
}

interface Event { ply: number; kind: WhyCauseKind; color: Color; piece: PieceSymbol | null; by: PieceSymbol | null; square: string | null; capture: boolean }
/** What the event's piece is worth; an event with no piece is worth nothing. */
const worthOf = (e: Event): number => (e.piece ? VALUE[e.piece] : 0);
interface Outcome {
  events: Event[]; net: number; plies: number; legal: boolean; bishops: Record<Color, number>;
  /** The line was read to a settled point (`settledAt`): its material and
   *  bishop count may be used as a cause. False when the line ends mid-exchange. */
  settled: boolean;
}

/** IS THE BOARD QUIET after `n` plies of the line? Not in check, the next move
 *  in the line is not a capture, and — at the line's end, where there is no
 *  next move — the last capture cannot be taken back on its square. */
function quietAt(c: Chess, line: readonly string[], n: number, last: ReturnType<Chess['move']> | null): boolean {
  if (c.isCheckmate()) return true;
  if (c.inCheck()) return false;
  const next = line[n];
  if (next) {
    const piece = c.get(next.slice(2, 4) as Square);
    const ep = c.get(next.slice(0, 2) as Square)?.type === 'p' && next[0] !== next[2];
    return !piece && !ep;
  }
  if (last?.captured) return c.attackers(last.to, c.turn()).length === 0;
  return true;
}

/** THE SETTLED POINT of a line: the first quiet board at or past the window
 *  (a recapture at ply 9 still counts). Null when the line ends before the
 *  board settles. A mate settles the line where it lands. */
function settledAt(fen: string, line: readonly string[]): number | null {
  const c = new Chess(fen);
  const floor = Math.min(WINDOW, line.length);
  if (floor === 0) return quietAt(c, line, 0, null) ? 0 : null;
  for (let n = 1; n <= line.length; n += 1) {
    const m = play(c, line[n - 1]);
    if (!m) return null;
    if (c.isCheckmate()) return n;
    if (n >= floor && quietAt(c, line, n, m)) return n;
  }
  return null;
}

/** THE HORIZON two lines are compared to: the shorter of the two settled
 *  lengths. A cause whose move is past it is not proven (a 1-ply fallback line
 *  proves nothing past its first move). Each line's material is then read at
 *  its own first quiet board at or past the horizon (an exchange begun inside
 *  it is read to its end); `end` is null when that line never settles. */
function horizon(fen: string, a: readonly string[], b: readonly string[]): { plies: number; endA: number | null; endB: number | null } {
  const sa = settledAt(fen, a);
  const sb = settledAt(fen, b);
  const h = Math.min(sa ?? a.length, sb ?? b.length);
  const endFrom = (line: readonly string[], settled: number | null): number | null => {
    if (settled === null) return null;
    const c = new Chess(fen);
    let last: ReturnType<Chess['move']> | null = null;
    for (let n = 1; n <= line.length; n += 1) {
      last = play(c, line[n - 1]);
      if (!last) return null;
      if (n >= h && (c.isCheckmate() || quietAt(c, line, n, last))) return n;
    }
    return h === 0 && quietAt(c, line, 0, null) ? 0 : null;
  };
  return { plies: h, endA: endFrom(a, sa), endB: endFrom(b, sb) };
}

/** Replay a line from `fen` and read what happens on it, for `student`, to
 *  its settled point (or `limit` plies, when two lines are compared). */
export function lineOutcome(fen: string, uci: readonly string[], student: Color, limit?: number): Outcome {
  const c = new Chess(fen);
  const events: Event[] = [];
  const stop = limit ?? settledAt(fen, uci) ?? uci.length;
  const settled = limit !== undefined || settledAt(fen, uci) !== null;
  let net = 0;
  let k = 0;
  for (; k < Math.min(uci.length, stop); k += 1) {
    const m = play(c, uci[k]);
    if (!m) return { events, net, plies: k, legal: false, bishops: bishopsOf(c), settled: false };
    if (m.captured) {
      const v = VALUE[m.captured];
      net += m.color === student ? v : -v;
      events.push({ ply: k, kind: 'material', color: m.color, piece: m.captured, by: m.piece, square: m.to, capture: true });
    }
    // A promotion is material too: the pawn becomes the piece (real games:
    // …cxd1=N counted as a pawn taking a queen and nothing more).
    if (m.promotion) {
      net += (m.color === student ? 1 : -1) * (VALUE[m.promotion] - VALUE.p);
      // The promotion is the story only where the new piece stays: a pawn that
      // takes a piece as it promotes is the capture's story (real games: f4,
      // …cxd1=N taking the queen), and a piece taken straight back is no
      // promotion (…Rxg8, hxg8=Q, Kxg8).
      const next = uci[k + 1];
      if (!m.captured && !(next && next.slice(2, 4) === m.to)) events.push({ ply: k, kind: 'promotion', color: m.color, piece: m.promotion, by: 'p', square: m.to, capture: false });
    }
    if (c.isCheckmate()) { events.push({ ply: k, kind: 'mate', color: m.color, piece: null, by: m.piece, square: m.to, capture: !!m.captured }); k += 1; break; }
    // THE KING LOSES CASTLING TO A CHECK: a check the king must answer by
    // moving while it still had a castling right (the answer inside the read).
    if (c.inCheck()) {
      const defender = c.turn();
      const rights = c.getCastlingRights(defender);
      const reply = uci[k + 1];
      if ((rights.k || rights.q) && reply && k + 1 < stop && c.get(reply.slice(0, 2) as Square)?.type === 'k') {
        events.push({ ply: k + 1, kind: 'king', color: m.color, piece: 'k', by: m.piece, square: m.to, capture: !!m.captured });
      }
    }
  }
  return { events, net, plies: k, legal: true, bishops: bishopsOf(c), settled };
}
/** The material a whole line ends with, for `student` (captures and
 *  promotions), read to its last move. */
function fullNet(fen: string, line: readonly string[], student: Color): number {
  const c = new Chess(fen);
  let net = 0;
  for (const u of line) {
    const m = play(c, u);
    if (!m) break;
    if (m.captured) net += (m.color === student ? 1 : -1) * VALUE[m.captured];
    if (m.promotion) net += (m.color === student ? 1 : -1) * (VALUE[m.promotion] - VALUE.p);
  }
  return net;
}
function bishopsOf(c: Chess): Record<Color, number> {
  const out: Record<Color, number> = { w: 0, b: 0 };
  for (const row of c.board()) for (const p of row) if (p?.type === 'b') out[p.color] += 1;
  return out;
}

/** WHAT WAS LOST OR MISSED, by its piece: one fixed name per concept and piece
 *  (`conceptNames`) — never "a free piece" for a queen. Unguarded on the line
 *  the piece is taken on. */
function pieceConcept(fen: string, line: readonly string[], e: Event, direction: 'loss' | 'gain'): ConceptId {
  const pn = e.piece ? MATERIAL_NAME_OF[e.piece] : null;
  const unguarded = !!e.square && unguardedAt(fen, line)(e.square);
  if (!pn) return 'board:their-threat';
  if (direction === 'loss') return unguarded ? `board:hanging-${pn}` : 'board:their-threat';
  return unguarded ? `board:free-${pn}` : `board:winning-${pn}`;
}
/** A MATERIAL CAUSE ANOTHER COMPUTER PROVED, named by the piece its own line
 *  shows: the biggest piece of the student's taken on the worse line (a loss),
 *  or of theirs taken on the better line (a gain). Null when the line shows no
 *  such capture — `no-concept`, never a guessed piece. */
export function materialConceptOn(fen: string, line: readonly string[], mark: MaterialMark, student: Color): ConceptId | null {
  const them: Color = student === 'w' ? 'b' : 'w';
  const direction = mark === 'material:loss' ? 'loss' as const : 'gain' as const;
  const o = lineOutcome(fen, line, student);
  const es = o.events.filter((e) => e.kind === 'material' && e.color === (direction === 'loss' ? them : student) && e.piece);
  const e = es.reduce<Event | null>((x, y) => (!x || worthOf(y) > worthOf(x) ? y : x), null);
  return e ? pieceConcept(fen, line, e, direction) : null;
}

/** THE CONTESTED BAR FOR BOARD CAUSES (David 2026-12-18: "both" — the
 *  rating and the student's record). From how far ahead (in pawns, the
 *  board's own score) a positional cause stops being worth saying:
 *  - the RATING sets the base, higher for a weaker player, who is still
 *    learning what to do with a won position (under 1200: four pawns;
 *    1200–1800: three; 1800–2200: two; above: one and a half);
 *  - the RECORD can only RAISE it (absent ≠ silent): a student whose own
 *    record shows rushed wins (`botched-conversion`, the one hold rate) keeps
 *    hearing positional teaching further into a won game — red two pawns
 *    more, amber one. A fresh record (grey) is the rating alone.
 *  Only the why unit's board causes read it; the importance computer's
 *  `isContested` is unchanged. */
export interface ContestedBar {
  /** The student's rating (the one adaptive estimate). */
  rating: number;
  /** The student's conversion record: `holdState` of `botched-conversion`. */
  conversion: HeatState;
}
const CONVERSION_RAISE_CP: Readonly<Record<HeatState, number>> = { red: 200, short: 100, green: 0, grey: 0 };
/** The bar, centipawns. */
export function contestedBarCp(b: ContestedBar): number {
  const r = Number.isFinite(b.rating) ? b.rating : DEFAULT_STUDENT_RATING;
  const base = r < 1200 ? 400 : r < 1800 ? 300 : r < 2200 ? 200 : 150;
  return base + CONVERSION_RAISE_CP[b.conversion];
}

/** WHERE THE GAME STANDS before the move: the engine's read of the board
 *  (White's view), its win/draw/loss when it was read, and the student's bar. */
export interface WhyStanding { evalCpWhitePov: number | null; wdl: WdlRead | null;
  /** REQUIRED: the student's contested bar (`contestedBarCp`). */
  bar: ContestedBar }
/** The game is DECIDED for this student: the board's score is past their bar
 *  (a mate is always past it). Unknown standing is contested: never silence
 *  on missing data. With no score, the one WDL read decides. */
export function standingDecided(s: WhyStanding | null): boolean {
  if (!s) return false;
  if (s.evalCpWhitePov != null) return Math.abs(s.evalCpWhitePov) >= contestedBarCp(s.bar);
  return !isContested(null, s.wdl ? [s.wdl.win, s.wdl.draw, s.wdl.loss] : null);
}

interface Candidate { cause: WhyCause; line: readonly string[]; lineFen: string; ply: number; concept: ConceptId }

/** THE DIFFERENCES between a worse line and a better one, from the student's
 *  seat, each with its stakes and the line that proves it. */
function differences(fen: string, worse: readonly string[], better: readonly string[], student: Color, costCp: number | null,
  /** The game is already decided (`isContested` false): no positional cause. */
  decided: boolean,
  /** The read's other lines and their last move, for the board causes. */
  context: BoardContext): Candidate[] {
  const them: Color = student === 'w' ? 'b' : 'w';
  // Both lines are read to the same settled horizon (fixes 2 and 3).
  const h = horizon(fen, worse, better);
  const settled = h.endA !== null && h.endB !== null;
  const a = lineOutcome(fen, worse, student, h.endA ?? h.plies);
  const b = lineOutcome(fen, better, student, h.endB ?? h.plies);
  if (!a.legal || !b.legal) return [];
  const out: Candidate[] = [];
  /** An event is proven only when the move that makes it is inside the horizon
   *  (a king's loss of castling: the check before its answer). */
  const inside = (e: Event): boolean => (e.kind === 'king' ? e.ply - 1 : e.ply) < h.plies;
  const has = (o: Outcome, kind: WhyCauseKind, color: Color): Event | undefined => o.events.find((e) => e.kind === kind && e.color === color && inside(e));
  // Mate against the student on the worse line, not the better.
  const mA = has(a, 'mate', them);
  if (mA && !has(b, 'mate', them)) out.push({ cause: { kind: 'mate', direction: 'loss', piece: null, by: mA.by, square: mA.square, stakesCp: 100_000, pair: null, capture: mA.capture, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: mA.ply, concept: 'motif:mate' });
  // Mate for the student on the better line, not the worse.
  const mB = has(b, 'mate', student);
  if (mB && !has(a, 'mate', student)) out.push({ cause: { kind: 'mate', direction: 'gain', piece: null, by: mB.by, square: mB.square, stakesCp: 100_000, pair: null, capture: mB.capture, tradedOnBetter: false, words: null, board: null }, line: better, lineFen: fen, ply: mB.ply, concept: 'motif:mate' });
  // Material: what the settled count says (a pawn is enough — the most common
  // reason a coach gives). Only when both lines were read to a settled board.
  const diff = b.net - a.net;
  if (settled && diff >= 1) {
    // The worse line leaves the student behind: its biggest loss the better
    // line does not also suffer is the cause (a rook for a minor there is
    // losing the exchange). Otherwise the better line wins something the
    // worse one does not: its biggest such gain.
    const mat = (o: Outcome, color: Color): Event[] => o.events.filter((e) => e.kind === 'material' && e.color === color);
    const lostA = mat(a, them).filter(inside);
    const lostB = mat(b, them);
    const wonA = mat(a, student);
    const wonB = mat(b, student).filter(inside);
    const big = (es: Event[]): Event | null => es.reduce<Event | null>((x, e) => (!x || worthOf(e) > worthOf(x) ? e : x), null);
    /** `xs` less one match per piece type in `ys` (a multiset difference). */
    const minus = (xs: Event[], ys: Event[]): Event[] => { const left = ys.map((y) => y.piece); return xs.filter((x) => { const i = left.indexOf(x.piece); if (i < 0) return true; left.splice(i, 1); return false; }); };
    const direction = a.net < 0 && lostA.length > 0 ? 'loss' as const : 'gain' as const;
    const onlyA = minus(lostA, lostB);
    const e = direction === 'loss' ? big(onlyA) ?? big(lostA) : big(minus(wonB, wonA)) ?? big(wonB);
    if (e && e.piece) {
      const exchange = direction === 'loss' && e.piece === 'r' && wonA.some((w) => w.piece === 'n' || w.piece === 'b');
      const concept: ConceptId = exchange ? 'board:losing-exchange' : pieceConcept(fen, direction === 'loss' ? worse : better, e, direction);
      out.push({ cause: { kind: 'material', direction, piece: e.piece, by: e.by, square: e.square, stakesCp: diff * 100, pair: null, capture: true, tradedOnBetter: direction === 'loss' && !onlyA.includes(e), words: null, board: null }, line: direction === 'loss' ? worse : better, lineFen: fen, ply: settleFrom(fen, direction === 'loss' ? worse : better, e.ply, (direction === 'loss' ? h.endA : h.endB) ?? h.plies), concept });
    }
  }
  // A PAWN PROMOTES on one line and not the other, inside the horizon, and the
  // settled count goes the same way: the promotion IS the material the line
  // shows (real games: …Rb8 against …hxg6, gxh7 and h8 — "wins a pawn" said
  // the pawn and missed the queen). It outranks the material cause it
  // explains; a promotion traded straight back (the count level) is no cause.
  if (settled) {
    const pA = has(a, 'promotion', them);
    const pB = has(b, 'promotion', student);
    if (pA && !has(b, 'promotion', them) && diff >= 1) {
      out.push({ cause: { kind: 'promotion', direction: 'loss', piece: pA.piece, by: 'p', square: pA.square, stakesCp: diff * 100 + 2, pair: null, capture: pA.capture, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: pA.ply, concept: 'motif:promotion' });
      // Its near half: the pawn's arrival on the seventh, a board fact the
      // line's first moves prove when the promotion itself is too far to name.
      const run = runToSeventh(fen, worse, pA.ply);
      if (run) out.push({ cause: { kind: 'promotion', direction: 'loss', piece: 'p', by: 'p', square: run.square, stakesCp: diff * 100 + 1, pair: null, capture: run.capture, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: run.ply, concept: 'motif:promotion' });
    } else if (pB && !has(a, 'promotion', student) && diff >= 1) {
      out.push({ cause: { kind: 'promotion', direction: 'gain', piece: pB.piece, by: 'p', square: pB.square, stakesCp: diff * 100 + 1, pair: null, capture: pB.capture, tradedOnBetter: false, words: null, board: null }, line: better, lineFen: fen, ply: pB.ply, concept: 'motif:promotion' });
    }
  }
  // The king loses castling to a check on the worse line only.
  const kA = has(a, 'king', them);
  if (kA && !has(b, 'king', them)) out.push({ cause: { kind: 'king', direction: 'loss', piece: 'k', by: kA.by, square: kA.square, stakesCp: 150, pair: null, capture: kA.capture, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: kA.ply, concept: 'board:king-safety' });
  // The bishop pair, read on the settled boards. Its proof runs to the ply
  // where the student's bishop leaves the board (fix 5).
  if (settled && !decided) {
    const bishopTaken = a.events.filter((e) => e.kind === 'material' && e.color === them && e.piece === 'b' && inside(e)).at(-1);
    const pairPly = bishopTaken ? settleFrom(fen, worse, bishopTaken.ply, h.endA ?? h.plies) : null;
    if (pairPly !== null && a.bishops[them] >= 2 && a.bishops[student] < 2 && !(b.bishops[them] >= 2 && b.bishops[student] < 2)) {
      out.push({ cause: { kind: 'bishop-pair', direction: 'loss', piece: 'b', by: null, square: null, stakesCp: 50, pair: 'theirs', capture: false, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: pairPly, concept: 'board:bishop-pair' });
    } else if (pairPly !== null && b.bishops[student] >= 2 && a.bishops[student] < 2) {
      out.push({ cause: { kind: 'bishop-pair', direction: 'loss', piece: 'b', by: null, square: null, stakesCp: 50, pair: 'yours', capture: false, tradedOnBetter: false, words: null, board: null }, line: worse, lineFen: fen, ply: pairPly, concept: 'board:bishop-pair' });
    }
  }
  // THE BOARD CAUSES (`whyCauses`): what the better move does on its own
  // board that the worse one does not — the positional computers, each read
  // contrastively. Proven by the better move itself.
  // Only where both lines were read to a settled board: a line that ends
  // mid-exchange may hide the material that is the real reason (real games,
  // step 1: "f4 left your king less sheltered" on a line that promotes).
  // And never where the lines show material the cause does not explain: the
  // settled count is ahead on the better line with no proven capture behind
  // it (the line too short to show it), or the whole better line ends two
  // pawns or more up (the payoff past the horizon). Under a cost of two pawns
  // or more the line does not show, only a reader whose fact is the tactic
  // itself speaks (David 2026-12-18: f4 against Nf4).
  // (Where the line itself proves a mate or material, the board causes go in
  // below it: they never lead, and the contrast may still read them.)
  const lineExplains = out.some((x) => x.cause.kind === 'material' || x.cause.kind === 'mate' || x.cause.kind === 'promotion');
  const materialUnexplained = !lineExplains && (diff >= 1 || fullNet(fen, better, student) - fullNet(fen, worse, student) >= 2);
  const costly = !lineExplains && costCp !== null && costCp >= BOARD_CAUSE_COST_CAP;
  if (settled) for (const bc of boardCauses(fen, better, worse, costCp, context)) {
    if (materialUnexplained && !MATERIAL_STORY_READERS.has(bc.reader)) continue;
    if (costly && !COST_EXEMPT_READERS.has(bc.reader)) continue;
    // THE CONTESTED GATE: inside a decided game only a tactic speaks.
    if (decided && READER_KIND[bc.reader] !== 'tactical') continue;
    out.push({ cause: { kind: 'computed', direction: 'gain', piece: null, by: null, square: bc.square, stakesCp: bc.stakesCp, pair: null, capture: false, tradedOnBetter: false, words: null, board: { reader: bc.reader, job: bc.job, failsPast: bc.failsPast, failsWould: bc.failsWould, mechanism: bc.mechanism } }, line: better, lineFen: fen, ply: 0, concept: bc.concept });
  }
  return out.sort((x, y) => y.cause.stakesCp - x.cause.stakesCp);
}

/** THE PAWN'S RUN: the ply where the pawn that promotes at `ply` reached the
 *  seventh rank (its last arrival there). Null when it stood there already. */
function runToSeventh(fen: string, line: readonly string[], ply: number): { ply: number; square: string; capture: boolean } | null {
  const c = new Chess(fen);
  const ms: Array<NonNullable<ReturnType<Chess['move']>>> = [];
  for (let k = 0; k <= ply; k += 1) { const m = play(c, line[k]); if (!m) return null; ms.push(m); }
  const from = ms[ply].from;
  for (let k = ply - 1; k >= 0; k -= 1) if (ms[k].piece === 'p' && ms[k].to === from) return { ply: k, square: from, capture: !!ms[k].captured };
  return null;
}

/** The ply (0-based, last move of the proof) where a capture at `ply` has
 *  settled: the line run on while its next move is a capture or a check
 *  answer, never past the compared horizon. */
function settleFrom(fen: string, line: readonly string[], ply: number, horizonPlies: number): number {
  const c = new Chess(fen);
  let last: ReturnType<Chess['move']> | null = null;
  for (let k = 0; k <= ply; k += 1) { last = play(c, line[k]); if (!last) return ply; }
  let n = ply + 1;
  while (n < horizonPlies && !quietAt(c, line, n, last)) { last = play(c, line[n]); if (!last) break; n += 1; }
  return n - 1;
}

/** The first difference with a proof inside the line's trust. */
/** The causes the LINE itself shows (a mate, material, a pawn that queens):
 *  never displaced by a softer difference. */
const lineShows = (k: WhyCauseKind): boolean => k === 'mate' || k === 'material' || k === 'promotion';

function provenCause(cands: Candidate[], student: Color): { cand: Candidate; proof: WhyProof } | 'no-cause' | 'no-proof' {
  if (cands.length === 0) return 'no-cause';
  // A mate or material the line shows but cannot prove is still the reason:
  // a board cause below it is its side effect, never said in its place (real
  // games: …Ndxc2 losing a knight, "let them play Ne4").
  let lineUnproven = false;
  for (const cand of cands) {
    if (lineUnproven && cand.cause.board) continue;
    const plies = cand.ply + 1;
    const uci = cand.line.slice(0, plies);
    const winner: Color = cand.cause.direction === 'gain' ? student : (student === 'w' ? 'b' : 'w');
    const t = lineTrust({ fen: cand.lineFen, uci, plies, winner, seconds: [] });
    if (!t.name) { if (lineShows(cand.cause.kind)) lineUnproven = true; continue; }
    const sans: string[] = [];
    const c = new Chess(cand.lineFen);
    for (const u of uci) { const m = play(c, u); if (!m) break; sans.push(m.san); }
    if (sans.length !== uci.length) continue;
    return { cand, proof: { fen: cand.lineFen, uci: [...uci], sans, trust: t.why } };
  }
  return 'no-proof';
}

const article = (p: PieceSymbol): string => (p === 'q' ? 'the queen' : `a ${NAME[p]}`);
function causeWords(c: WhyCause, voice: 'past' | 'would', named: readonly string[] = []): string {
  const did = voice === 'past';
  // The full name once (the voice rule): a square the turn already named is not said again.
  const on = c.square && !named.includes(c.square) ? ` on ${c.square}` : '';
  if (c.kind === 'mate') return c.direction === 'loss' ? (did ? 'let them mate' : 'lets them mate') : (did ? 'let a mate slip' : 'lets a mate slip');
  if (c.kind === 'king') return `${did ? 'let' : 'lets'} their ${NAME[c.by ?? 'p']} ${c.capture ? 'take on' : 'come to'} ${c.square} with check, and your king loses castling`;
  if (c.kind === 'computed') return c.board ? (did ? c.board.failsPast : c.board.failsWould.replace(/^(\w+)/, (w) => THIRD[w] ?? `${w}s`)) : (did ? 'cost something' : 'costs something');
  if (c.kind === 'bishop-pair') return c.pair === 'yours' ? `${did ? 'gave' : 'gives'} up your bishop pair` : `${did ? 'handed' : 'hands'} them the bishop pair`;
  if (c.kind === 'promotion' && c.piece === 'p') return `${did ? 'let' : 'lets'} their pawn ${c.capture ? 'take on' : 'through to'} ${c.square}, a step from promoting`;
  if (c.kind === 'promotion') return c.direction === 'loss' ? `${did ? 'let' : 'lets'} their pawn promote on ${c.square}` : `${did ? 'let' : 'lets'} your pawn's promotion on ${c.square} slip`;
  if (c.direction === 'loss') return `${did ? 'let' : 'lets'} their ${NAME[c.by ?? 'p']} take your ${NAME[c.piece ?? 'p']}${on}`;
  return `${did ? 'let' : 'lets'} their ${NAME[c.piece ?? 'p']} get away`;
}
/** The better move's job — the cause turned round, no name, no square of its own. */
function keptWords(c: WhyCause): string {
  if (c.kind === 'mate') return c.direction === 'loss' ? 'kept your king out of the mate' : 'mated';
  if (c.kind === 'king') return 'kept your king able to castle';
  if (c.kind === 'computed') return c.board ? pastOf(c.board.job) : 'avoided it';
  if (c.kind === 'bishop-pair') return c.pair === 'yours' ? 'kept both your bishops' : 'kept their bishop pair broken';
  if (c.kind === 'promotion') return c.direction === 'loss' ? 'kept their pawn from promoting' : `promoted your pawn on ${c.square}`;
  if (c.direction === 'loss' && c.tradedOnBetter) return 'kept the material level';
  if (c.direction === 'gain' && c.piece === 'p') return 'won a pawn';
  return c.direction === 'loss' ? `kept your ${NAME[c.piece ?? 'p']} safe` : `won ${c.piece === 'q' ? 'their queen' : article(c.piece ?? 'p').replace(/^a /, 'their ')}`;
}
/** The third person of a board cause's verb, for the 'would' form turned present. */
const THIRD: Record<string, string> = { leave: 'leaves', let: 'lets', give: 'gives', keep: 'keeps', free: 'frees', answer: 'answers' };
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** The concept is said after the cause only when it adds a name (`conceptAddsName`). */
const withConcept = (cause: string, concept: ConceptId): string =>
  conceptAddsName(concept, cause) ? `${cause}: ${conceptPhrase(concept)}.` : `${cause}.`;

/** THE CORRECTION'S WHY: the move they played against the better one. Never
 *  names the better move or its landing square (the ladder's rule). */
export function correctionWhy(i: {
  fenBefore: string; playedSan: string; bestSan: string | null;
  replyLineUci: readonly string[]; bestLineUci: readonly string[];
  /** REQUIRED: squares the turn has already named (its their-move line) —
   *  the cause does not name them a second time. */
  namedSquares: readonly string[];
  /** REQUIRED (null = unknown): what the played move costs against the
   *  better one, centipawns, the student's view. From two pawns a board cause
   *  speaks only when its fact is the tactic itself (`COST_EXEMPT_READERS`). */
  costCp: number | null;
  /** REQUIRED (null = unknown, read as contested): where the game stands
   *  before the move. In a decided game no positional cause is said. */
  standing: WhyStanding | null;
  /** REQUIRED: the read's lines on the board before the move and their last
   *  move (`NO_BOARD_CONTEXT` where the surface has neither) — the board
   *  causes that need them read them. */
  context: BoardContext;
  /** REQUIRED (null = none): a cause another computer proved, in its words,
   *  priced at the move's cost. It outranks the line's softer differences (the
   *  king, the bishop pair) — never a mate or material the line shows. */
  computedCause: {
    text: string; stakesCp: number; concept: ConceptId | MaterialMark | null;
    /** REQUIRED (null = none): the line the computer's own words name (its
     *  proof) — where a material cause's piece is read first. */
    line: { fen: string; uci: readonly string[] } | null;
  } | null;
}): WhyResult {
  let student: Color;
  try { student = new Chess(i.fenBefore).turn(); } catch { return { unit: null, missing: 'contrast-illegal' }; }
  if (!i.bestSan) return { unit: null, missing: 'no-contrast' };
  const playedUci = uciOfSan(i.fenBefore, i.playedSan);
  const bestUci = uciOfSan(i.fenBefore, i.bestSan);
  if (!playedUci || !bestUci) return { unit: null, missing: 'contrast-illegal' };
  if (playedUci === bestUci) return { unit: null, missing: 'no-contrast' };
  const bestLine = i.bestLineUci[0] === bestUci ? i.bestLineUci : [bestUci];
  const diffs = differences(i.fenBefore, [playedUci, ...i.replyLineUci], bestLine, student, i.costCp, standingDecided(i.standing), i.context);
  const p = provenCause(diffs, student);
  const hard = typeof p !== 'string' && lineShows(p.cand.cause.kind);
  const cc = i.computedCause;
  // A computed cause that names no concept gives way to a board cause the two
  // lines prove (`whyCauses`): it carries its concept and its contrast.
  const boardProven = typeof p !== 'string' && !!p.cand.cause.board;
  if (cc && !hard && !(cc.concept === null && boardProven) && (typeof p === 'string' || cc.stakesCp > p.cand.cause.stakesCp)) {
    // A material cause is named by the piece its line shows (the worse line
    // for a loss, the better line for a gain) — CAUSE_CONCEPT does not know it.
    const worseLine = [playedUci, ...i.replyLineUci];
    const mark = cc.concept;
    const named = isMaterialMark(mark)
      ? (cc.line ? materialConceptOn(cc.line.fen, cc.line.uci, mark, student) : null)
        ?? materialConceptOn(i.fenBefore, mark === 'material:loss' ? worseLine : bestLine, mark, student)
      : mark;
    const concept = named ?? (typeof p !== 'string' ? p.cand.concept : null);
    if (!concept) return { unit: null, missing: 'no-concept' };
    // Its proof is the board after the move and their answer.
    const uci = [playedUci, ...i.replyLineUci.slice(0, 1)];
    const sans: string[] = [];
    const c = new Chess(i.fenBefore);
    for (const u of uci) { const m = play(c, u); if (!m) break; sans.push(m.san); }
    if (sans.length !== uci.length) return { unit: null, missing: 'no-proof' };
    const cause: WhyCause = { kind: 'computed', direction: 'loss', piece: null, by: null, square: null, stakesCp: cc.stakesCp, pair: null, capture: false, tradedOnBetter: false, words: cc.text.trim().replace(/\.$/, ''), board: null };
    const unit: WhyUnit = { move: i.playedSan, cause, contrast: { san: i.bestSan, role: 'better' }, proof: { fen: i.fenBefore, uci, sans, trust: 'board-proven' }, concept };
    // No mechanism of its own: the board cause of the SAME concept, where the
    // lines prove one, says what the better move does instead.
    const sameBoard = diffs.find((d) => d.cause.board && d.concept === concept && d.cause.board.mechanism)?.cause.board ?? null;
    const contrast = contrastMechanism(i.fenBefore, playedUci, bestUci, cause, worseLine)
      ?? (sameBoard ? { text: `The better move ${sameBoard.job}.`, betterJob: true, kind: 'job' as const, piece: null } : null);
    const text = contrast ? `${cc.text.trim().replace(/\.$/, '')}. ${contrast.text}` : `${cc.text.trim().replace(/\.$/, '')}.`;
    return { unit, text, contrast };
  }
  if (typeof p === 'string') return { unit: null, missing: p };
  const { cand, proof } = p;
  const unit: WhyUnit = { move: i.playedSan, cause: cand.cause, contrast: { san: i.bestSan, role: 'better' }, proof, concept: cand.concept };
  // THE CONTRAST ADDS NEW INFORMATION (COACH-VOICE §9): the better move's own
  // mechanism, or what the played move did wrong that the better one avoids —
  // never the cause turned round ("the better move kept your queen safe").
  // When only the inverse is there, the contrast is not said.
  const contrast = contrastMechanism(i.fenBefore, playedUci, bestUci, cand.cause, [playedUci, ...i.replyLineUci]);
  const text = `${withConcept(`Your move ${causeWords(cand.cause, 'past', i.namedSquares)}`, cand.concept)}${contrast ? ` ${contrast.text}` : ''}`;
  return { unit, text, contrast };
}

/** THE CONTRAST'S MECHANISM, read off the board (chess.js only): what the
 *  better move DOES that the played one does not, or what the played move did
 *  wrong that the better one avoids — each a different fact from the cause.
 *  Never names the better move or its square (Learn's rule). Null when the
 *  only difference is the cause turned round (the better move keeps the
 *  piece, guards it, moves it, takes the piece the cause says slipped). */
export function contrastMechanism(fen: string, playedUci: string, bestUci: string, cause: WhyCause, worse: readonly string[]): ContrastSaid | null {
  let student: Color;
  try { student = new Chess(fen).turn(); } catch { return null; }
  const before = new Chess(fen);
  const best = new Chess(fen); const bm = play(best, bestUci);
  const played = new Chess(fen); const pm = play(played, playedUci);
  if (!bm || !pm) return null;
  // A BOARD CAUSE (`whyCauses`) says HOW the better move does its job — said
  // only when it adds a piece, square or file, never the failure turned round.
  if (cause.board) return cause.board.mechanism ? { text: `The better move ${cause.board.job}.`, betterJob: true, kind: 'job', piece: null } : null;
  const kingSq = (c: Chess): Square | null => { for (const row of c.board()) for (const p of row) if (p?.type === 'k' && p.color === student) return p.square; return null; };
  const k = kingSq(before);
  // 1. A FLIGHT SQUARE: the better move is a pawn move from beside the king,
  //    and it gives the king a square to step to that it did not have — said
  //    only when the cause is about the king: a mate on the worse line, or a
  //    back-rank check there (fix 1: never beside an unrelated loss).
  const kingCause = kingCauseOf(fen, worse, cause);
  if (kingCause && bm.piece === 'p' && k && adjacent(bm.from, k) && flights(best, student) > flights(before, student)) return { text: 'A pawn move would give your king a flight square.', betterJob: true, kind: 'flight', piece: 'p' };
  // 2. IT TAKES THE ATTACKER: the better move captures the piece that does the
  //    damage on the worse line — the same piece, which made no move before it
  //    captured (fix 7), not the piece the cause says slipped.
  if (cause.direction === 'loss' && bm.captured) {
    const ev = lineCapturer(fen, worse, cause, student);
    if (ev && ev.origin === bm.to) return { text: `The better move takes the ${NAME[ev.piece]} that does it.`, betterJob: true, kind: 'takes-attacker', piece: ev.piece };
  }
  // 3. THE GUARD IT LEFT: the played piece was the lost piece's ONLY guard
  //    before it moved (fix 8), and nothing guards it now.
  if (cause.direction === 'loss' && cause.square && pm.from !== cause.square) {
    const sq = cause.square as Square;
    const guards = before.attackers(sq, student);
    const onlyGuard = guards.length === 1 && guards[0] === pm.from && before.get(sq)?.color === student;
    if (onlyGuard && played.get(sq)?.color === student && played.attackers(sq, student).length === 0) return { text: `Your ${NAME[pm.piece]} was its only guard.`, betterJob: false, kind: 'only-guard', piece: pm.piece };
  }
  // (No "you put your piece on a square their piece hits": the cause already
  // names the piece taken, by what, and where — said again it adds nothing.)
  return null;
}
/** IS THE CAUSE ABOUT THE KING? A mate against the student on the worse
 *  line, the king losing castling, or a back-rank check there — the one test
 *  for saying a flight square is the better move's job (fix 1). */
export function kingCauseOf(fen: string, worse: readonly string[], cause: WhyCause): boolean {
  let student: Color;
  try { student = new Chess(fen).turn(); } catch { return false; }
  return (cause.kind === 'mate' && cause.direction === 'loss') || cause.kind === 'king' || backRankCheck(fen, worse, student);
}

/** THE BETTER MOVE'S JOB from a cause the line shows, where it is a job and
 *  not the loss turned round ("keep both your bishops", "keep your king able
 *  to castle"). Null for material and computed causes (their inverse — "keep
 *  your rook safe" — adds nothing to the cause). Present tense, no subject. */
export function betterJobOfCause(c: WhyCause): string | null {
  if (c.kind === 'bishop-pair' || c.kind === 'king' || (c.kind === 'mate' && c.direction === 'loss')) return keptWords(c).replace(/^kept/, 'keep');
  return null;
}

/** A check by them along the student's back rank, on the worse line, while
 *  the student's king stands on it. */
function backRankCheck(fen: string, worse: readonly string[], student: Color): boolean {
  const back = student === 'w' ? '1' : '8';
  const c = new Chess(fen);
  for (const u of worse.slice(0, WINDOW)) {
    const m = play(c, u);
    if (!m) return false;
    if (m.color === student || !c.inCheck()) continue;
    for (const row of c.board()) for (const p of row) {
      if (p?.type !== 'k' || p.color !== student || p.square[1] !== back) continue;
      if (c.attackers(p.square, m.color).some((s) => s[1] === back && /[rq]/.test(c.get(s)?.type ?? ''))) return true;
    }
  }
  return false;
}
function adjacent(a: string, b: string): boolean {
  return a !== b && Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) <= 1 && Math.abs(Number(a[1]) - Number(b[1])) <= 1;
}
/** How many squares the student's king could step to, with the student to move. */
function flights(c: Chess, student: Color): number {
  const parts = c.fen().split(' ');
  parts[1] = student; parts[3] = '-';
  try { return new Chess(parts.join(' ')).moves({ verbose: true }).filter((m) => m.piece === 'k' && !m.isKingsideCastle() && !m.isQueensideCastle()).length; } catch { return 0; }
}
/** The move on the worse line that does the cause's damage: the piece that
 *  makes it, and the square it stood on when the line began (its origin). */
function lineCapturer(fen: string, worse: readonly string[], cause: WhyCause, student: Color): { from: string; origin: string; piece: PieceSymbol } | null {
  const c = new Chess(fen);
  const origin = new Map<string, string>();
  for (const row of c.board()) for (const p of row) if (p) origin.set(p.square, p.square);
  for (const u of worse.slice(0, WINDOW)) {
    const m = play(c, u);
    if (!m) return null;
    const o = origin.get(m.from) ?? m.from;
    if (m.captured && m.to === cause.square && m.color !== student && m.captured === cause.piece) return { from: m.from, origin: o, piece: m.piece };
    origin.delete(m.from); origin.set(m.to, o);
    if (m.isKingsideCastle() || m.isQueensideCastle()) {
      const r = m.color === 'w' ? '1' : '8';
      const [rf, rt] = m.isKingsideCastle() ? [`h${r}`, `f${r}`] : [`a${r}`, `d${r}`];
      origin.set(rt, origin.get(rf) ?? rf); origin.delete(rf);
    }
  }
  return null;
}

/** THE DECISION'S WHY: the student's good move against the move a player at
 *  their rating most likely weighs here (`humanMove` over the read's lines). */
export function decisionWhy(i: {
  fenBefore: string; playedSan: string;
  /** The read's lines, White's view (cp), each from the board before the move. */
  lines: ReadonlyArray<{ evaluation: number; mate?: number | null; wdl?: WdlRead | null; moves: readonly string[] }>;
  /** REQUIRED: the student's rating and conversion record — the rating weighs
   *  the moves a player like them considers, the bar decides a decided game. */
  bar: ContestedBar;
  /** REQUIRED (null = unknown): their last move, the one that made this
   *  board — the board causes that need it read it. */
  prior: { fenBefore: string; san: string } | null;
}): WhyResult {
  let student: Color;
  try { student = new Chess(i.fenBefore).turn(); } catch { return { unit: null, missing: 'contrast-illegal' }; }
  const playedUci = uciOfSan(i.fenBefore, i.playedSan);
  if (!playedUci) return { unit: null, missing: 'contrast-illegal' };
  const sign = student === 'w' ? 1 : -1;
  const asCp = (l: { evaluation: number; mate?: number | null }): number => (l.mate ? Math.sign(l.mate) * 2000 : l.evaluation) * sign;
  const scored = i.lines.filter((l) => l.moves.length > 0).map((l) => ({ uci: l.moves[0], cp: asCp(l) }));
  const probs = humanMoveProbabilities(i.fenBefore, scored, i.bar.rating).filter((q) => q.uci !== playedUci).sort((a, b) => b.p - a.p);
  const own = i.lines.find((l) => l.moves[0] === playedUci);
  const ownLine = own?.moves ?? [playedUci];
  // Where the game stands: the read's best line (the board's own score).
  const top = i.lines[0];
  const decided = standingDecided(top ? { evalCpWhitePov: top.mate ? Math.sign(top.mate) * 2000 : top.evaluation, wdl: top.wdl ?? null, bar: i.bar } : null);
  // The most likely other move whose line differs from the student's by a
  // proven cause: the one they would weigh, and why it falls short.
  let missing: WhyMissing = probs.length === 0 ? 'no-contrast' : 'no-cause';
  // A cause the LINES prove (a mate, material, the king, the bishop pair) is
  // looked for over every likely move first; a board cause (`whyCauses`) only
  // where no line proves one — it fills the gap, it never displaces a cause
  // the line shows against a less likely move.
  const passes = probs.map((q) => ({ q, board: false })).concat(probs.map((q) => ({ q, board: true })));
  for (const { q, board } of passes) {
    const their = i.lines.find((l) => l.moves[0] === q.uci);
    const theirLine = their?.moves ?? [];
    // What the other move costs against the student's, from the read's own
    // scores: the bar a board cause is held to (`BOARD_CAUSE_COST_CAP`).
    const gap = own && their ? asCp(own) - asCp(their) : null;
    const all = differences(i.fenBefore, theirLine, ownLine, student, gap, decided, { reads: i.lines, prior: i.prior });
    // A line cause here was looked for in the first pass and not proven: a
    // board cause beside it is its side effect.
    if (board && all.some((d) => lineShows(d.cause.kind))) continue;
    const diffs = all.filter((d) => !!d.cause.board === board);
    const p = provenCause(diffs, student);
    if (typeof p === 'string') { if (p === 'no-proof') missing = 'no-proof'; continue; }
    let san: string | null = null;
    try { san = new Chess(i.fenBefore).move({ from: q.uci.slice(0, 2), to: q.uci.slice(2, 4), promotion: q.uci[4] })?.san ?? null; } catch { san = null; }
    if (!san) { missing = 'contrast-illegal'; continue; }
    const { cand, proof } = p;
    const unit: WhyUnit = { move: i.playedSan, cause: cand.cause, contrast: { san, role: 'human' }, proof, concept: cand.concept };
    const b = cand.cause.board;
    if (b) return { unit, text: cap(`${withConcept(`Your move ${b.job}`, cand.concept)} ${san} would ${b.failsWould}.`), contrast: null };
    const job = keptWords(cand.cause).replace(/^kept/, 'keeps').replace(/^won/, 'wins').replace(/^promoted/, 'promotes');
    const text = `${withConcept(`Your move ${job}`, cand.concept)} ${san} ${causeWords(cand.cause, 'would').replace(/^lets/, 'would let').replace(/^hands/, 'would hand').replace(/^gives/, 'would give')}.`;
    return { unit, text: cap(text), contrast: null };
  }
  return { unit: null, missing };
}

// ── REVIEW'S WORDING OF THE SAME UNIT (PLAN-WHY-DECIDER.md fix A, the Review
// line): every covered move opens with the unit Learn builds — the move, one
// cause, one contrast, its proof — in the PAST tense, and NAMING the better
// move (Review names moves; the game is over). Only the wording differs; the
// unit is the same object, built by the same computer.

export type ReviewGrade = 'inaccuracy' | 'mistake' | 'blunder' | 'miss';
const GRADE_WORDS: Record<ReviewGrade, string> = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', blunder: 'a blunder', miss: 'a miss' };

/** The contrast in Review: the better move named, with its mechanism when the
 *  board shows one; never the cause turned round. */
function reviewContrast(best: string, c: ContrastSaid | null): string {
  if (!c) return `${best} was the better move.`;
  if (c.kind === 'flight') return `${best} would have given your king a flight square.`;
  if (c.kind === 'takes-attacker') return `${best} would have taken the ${NAME[c.piece ?? 'p']} that does it.`;
  if (c.kind === 'job') return `${best} was the better move: it ${c.text.replace(/^The better move /, '')}`;
  return `${c.text} ${best} was the better move.`;
}

/** THE CORRECTION'S WHY, AS REVIEW SAYS IT: "Your Bg4 was a blunder. It let
 *  their knight take your queen on d5. Qa5 was the better move." */
export function reviewCorrectionText(r: { unit: WhyUnit; contrast: ContrastSaid | null }, grade: ReviewGrade): string {
  const u = r.unit;
  // A cause another computer proved is said in its own words — the same
  // cause Learn says (one unit, one cause on every surface); a cause the line
  // shows is worded from its fields.
  const cause = u.cause.kind === 'computed' && u.cause.words
    ? `${u.cause.words.replace(/^Your move\b/, 'It')}.`
    : withConcept(`It ${causeWords(u.cause, 'past')}`, u.concept);
  return `Your ${u.move} was ${GRADE_WORDS[grade]}. ${cause} ${reviewContrast(u.contrast.san, r.contrast)}`;
}

/** THE DECISION'S WHY, AS REVIEW SAYS IT: "Your Nxg5 won their queen. Nc3
 *  would have let their queen get away." */
export function reviewDecisionText(u: WhyUnit): string {
  const b = u.cause.board;
  if (b) return `${withConcept(`Your ${u.move} ${pastOf(b.job)}`, u.concept)} ${u.contrast.san} would have ${b.failsPast.replace(/^gave /, 'given ')}.`;
  const job = keptWords(u.cause);
  const would = causeWords(u.cause, 'past').replace(/^gave /, 'given ');
  return `${withConcept(`Your ${u.move} ${job}`, u.concept)} ${u.contrast.san} would have ${would}.`;
}

/** A board read: the engine's best line from a board, and its score (White's view). */
export type WhyLineAnalyser = (fen: string) => Promise<{ moves: readonly string[]; cpWhite: number | null } | null>;

/** A MOVE OFF A TAUGHT LINE (the Openings tab's Learn and Practice): engine-bad
 *  or only not the lesson's move? The engine prices the played move against the
 *  lesson's on their own boards; past `floorCp` it is a correction (the why
 *  unit, against the lesson's move), under it the move is playable and said so
 *  — never called a mistake. The lesson's move is never named here (it is
 *  what the student is finding). Null when the engine gave nothing. */
export async function offLineWhy(i: { fenBefore: string; playedSan: string; lineSan: string; analyse: WhyLineAnalyser; floorCp: number }): Promise<BookWhy | null> {
  let student: Color; let afterPlayed: string; let afterLine: string;
  try {
    const c = new Chess(i.fenBefore); student = c.turn();
    const p = new Chess(i.fenBefore); p.move(i.playedSan); afterPlayed = p.fen();
    const l = new Chess(i.fenBefore); l.move(i.lineSan); afterLine = l.fen();
  } catch { return null; }
  const [rp, rl] = await Promise.all([i.analyse(afterPlayed).catch(() => null), i.analyse(afterLine).catch(() => null)]);
  if (!rp || !rl || rp.cpWhite === null || rl.cpWhite === null) return null;
  const sign = student === 'w' ? 1 : -1;
  const cost = (rl.cpWhite - rp.cpWhite) * sign;
  const lineUci = uciOfSan(i.fenBefore, i.lineSan);
  return bookDepartureWhy({ fenBefore: i.fenBefore, playedSan: i.playedSan, book: { source: 'course', moves: [i.lineSan], lines: [[i.lineSan]] }, worse: cost >= i.floorCp, replyLineUci: rp.moves, bookLineUci: lineUci ? [lineUci, ...rl.moves] : [], namesMoves: false, lesson: false, costCp: cost });
}

/** THE DECISION'S WHY, AS CHAT SAYS IT (the student asked about the move, so
 *  both moves are named, present tense): "Nxg5 wins their queen. Nc3 would
 *  let their queen get away." */
export function askedDecisionText(u: WhyUnit): string {
  const b = u.cause.board;
  if (b) return `${withConcept(`${u.move} ${b.job}`, u.concept)} ${u.contrast.san} would ${b.failsWould}.`;
  const job = keptWords(u.cause).replace(/^kept/, 'keeps').replace(/^won/, 'wins').replace(/^mated/, 'mates');
  const would = causeWords(u.cause, 'would').replace(/^lets/, 'let').replace(/^hands/, 'hand').replace(/^gives/, 'give').replace(/^costs/, 'cost');
  return `${withConcept(`${u.move} ${job}`, u.concept)} ${u.contrast.san} would ${would}.`;
}

/** THE UNIT'S CLAIMS, in the walk's claim vocabulary — the error computer's
 *  `better-move:`, `lineCompare`'s `line-compare:` / `allows:`, the try
 *  reader's `try:<move>:wins|leaves-taken|lets-escape:<square>` (and its
 *  square-only form): a fact of the same move whose own claims are all among
 *  these says the unit again, and steps aside (one producer per claim). */
export function whyUnitClaims(u: WhyUnit, fenBefore: string): string[] {
  const out = [`line-compare:${u.move}:${u.contrast.san}`];
  if (u.contrast.role === 'better') out.push(`better-move:${u.contrast.san}`);
  const sq = u.cause.square;
  if (u.cause.kind !== 'material' || !sq) return out;
  const played = uciOfSan(fenBefore, u.move);
  const other = uciOfSan(fenBefore, u.contrast.san);
  // Which line shows the difference: a loss on the student's own line (a
  // correction), or a gain the other line lets slip (a decision's contrast,
  // the correction's missed win).
  const worse = u.contrast.role === 'better' ? played : other;
  const better = u.contrast.role === 'better' ? other : played;
  if (u.cause.direction === 'loss') {
    if (worse) out.push(`try:${worse}:leaves-taken:${sq}`, `try:${worse}:wins:${sq}`);
    out.push(`try:leaves-taken:${sq}`, `try:wins:${sq}`);
    const capture = u.proof.uci.at(-1);
    if (capture && u.proof.uci.length > 1) out.push(`allows:${capture}`);
  } else {
    if (worse) out.push(`try:${worse}:lets-escape:${sq}`);
    if (better) out.push(`try:${better}:wins:${sq}`);
    out.push(`try:lets-escape:${sq}`, `try:wins:${sq}`);
  }
  return out;
}

// ── THE BOOK IN THE WHY (David 2026-12-17: "this left the book early, and it's
// not as good because…"). Once, here, so every surface says it the same way.
//   · the move left the book and the engine says it is worse (the surface's
//     correction floor): the unit's contrast is the BOOK move, its cause the
//     difference between the two lines;
//   · the move left the book and is playable: no correction — one line that it
//     leaves the book, with the book move's idea as a fact;
//   · the student has a lesson for this opening: the contrast adds "the line
//     from your lesson" — a cue to their own studied line, never their record.
// The book move is NAMED only where the surface names moves (`namesMoves`:
// Review, chat, the Openings tab); Learn says its job.

export interface BookWhy {
  kind: 'worse' | 'playable';
  text: string;
  bookSan: string;
  /** The unit, when the departure is worse and the board proves why. */
  unit: WhyUnit | null;
}

export function bookDepartureWhy(i: {
  fenBefore: string; playedSan: string;
  /** The book at this board (`openingSlip.theoryBookAt`); null past the book. */
  book: OpeningBook | null;
  /** REQUIRED: the move is past the surface's correction floor (engine-worse). */
  worse: boolean;
  /** The engine's line after the played move (their reply first), and its line
   *  from the board before, starting with the book move when it read it. */
  replyLineUci: readonly string[]; bookLineUci: readonly string[];
  /** REQUIRED: the surface may name the book move. */
  namesMoves: boolean;
  /** REQUIRED: the student has a lesson for this opening. */
  lesson: boolean;
  /** REQUIRED (null = unknown): the departure's cost against the book move. */
  costCp: number | null;
}): BookWhy | null {
  const b = i.book;
  if (!b || b.moves.length === 0) return null;
  const clean = (x: string): string => x.replace(/[+#!?]/g, '');
  if (b.moves.some((m) => clean(m) === clean(i.playedSan))) return null;
  let student: Color;
  try { student = new Chess(i.fenBefore).turn(); } catch { return null; }
  // The book move the engine prefers when it read one; else the most played.
  const engineBook = i.bookLineUci[0] ? b.moves.find((m) => uciOfSan(i.fenBefore, m) === i.bookLineUci[0]) : undefined;
  const bookSan = engineBook ?? b.moves[0];
  const bookUci = uciOfSan(i.fenBefore, bookSan);
  if (!bookUci || !uciOfSan(i.fenBefore, i.playedSan)) return null;
  const job = bookMoveWhy(i.fenBefore, bookSan, i.playedSan, student)?.job?.replace(/^it /, '').replace(/\.$/, '') ?? null;
  // A course's own line (the Openings tab's lesson) is "this lesson's line",
  // never "the book" (`openingSlip.BookSource`).
  const course = b.source === 'course';
  const ofLesson = i.lesson && !course ? (i.namesMoves ? ', the line from your lesson' : ' from your lesson') : '';
  const theBook = course
    ? (i.namesMoves ? `${bookSan} is this lesson's move` : "This lesson's move")
    : i.namesMoves ? `${bookSan} was the book move${ofLesson}` : `The book move${ofLesson}`;
  if (!i.worse) {
    const lead = course
      ? `${i.namesMoves ? i.playedSan : 'Your move'} is playable, but it leaves this lesson's line.`
      : `${i.namesMoves ? i.playedSan : 'Your move'} leaves the book, and it is playable.`;
    return { kind: 'playable', bookSan, unit: null, text: `${lead} ${job ? bookJob(theBook, job, i.namesMoves) : `${theBook}.`}` };
  }
  const r = correctionWhy({ fenBefore: i.fenBefore, playedSan: i.playedSan, bestSan: bookSan, replyLineUci: i.replyLineUci, bestLineUci: i.bookLineUci[0] === bookUci ? i.bookLineUci : [bookUci], namedSquares: [], costCp: i.costCp, standing: null, context: NO_BOARD_CONTEXT, computedCause: null });
  if (!r.unit) return null;
  const cause = withConcept(`${i.namesMoves ? `Your ${i.playedSan}` : 'Your move'} ${causeWords(r.unit.cause, 'past')}`, r.unit.concept);
  // Where the surface names the move, "Qa5 was the book move: it takes …";
  // where it does not, the book move is the subject ("The book move from your
  // lesson takes …") — never a fragment.
  const contrast = job ? bookJob(theBook, job, i.namesMoves) : r.contrast ? (i.namesMoves ? reviewContrast(bookSan, r.contrast) : r.contrast.text) : `${theBook}.`;
  return { kind: 'worse', bookSan, unit: { ...r.unit, contrast: { san: bookSan, role: 'better' } }, text: `${course ? "You left this lesson's line here, and it costs you." : 'You left the book here, and it costs you.'} ${cause} ${contrast}` };
}

/** The book move's job as a sentence: named ("Qa5 was the book move: it
 *  takes …"), or as its subject ("The book move takes …"). */
function bookJob(theBook: string, job: string, namesMoves: boolean): string {
  return namesMoves ? `${theBook}: it ${job}.` : `${theBook} ${job}.`;
}

/** A square whose piece, taken on the line, stood with no guard on the board
 *  where it was taken (a free piece, not a trade). */
function unguardedAt(fen: string, line: readonly string[]): (sq: string) => boolean {
  const before: Array<{ board: Chess; to: string }> = [];
  const c = new Chess(fen);
  for (const u of line.slice(0, WINDOW)) { before.push({ board: new Chess(c.fen()), to: u.slice(2, 4) }); if (!play(c, u)) break; }
  return (sq: string) => {
    const at = before.find((b) => b.to === sq && b.board.get(sq as Square));
    if (!at) return false;
    const p = at.board.get(sq as Square);
    if (!p) return false;
    return at.board.attackers(sq as Square, p.color).length === 0;
  };
}

/** A LESSON BOOK MOVE ON THE WHY UNIT (fix P, the lessons): where the
 *  refuted alternative already holds the popular other move and its punishing
 *  line (`refutedAlternative`), the unit is built from those two lines — the
 *  taught move, and the alternative followed by its refutation — by the same
 *  `decisionWhy` every surface uses. No new engine read: the costs are the
 *  alternative's own (`costCp`, the mover's view). A missing reason is
 *  returned as the unit's own (`no-cause`, …), and the caller keeps its old
 *  wording. */
export function lessonBookWhy(i: { fenBefore: string; taughtSan: string; altSan: string; altLineUci: readonly string[]; costCp: number; rating: number }): WhyResult {
  let mover: Color;
  try { mover = new Chess(i.fenBefore).turn(); } catch { return { unit: null, missing: 'contrast-illegal' }; }
  const taught = uciOfSan(i.fenBefore, i.taughtSan);
  const alt = uciOfSan(i.fenBefore, i.altSan);
  if (!taught || !alt) return { unit: null, missing: 'contrast-illegal' };
  const sign = mover === 'w' ? 1 : -1;
  // The taught line is scored level (0): no bar can call it decided, so the
  // conversion record has nothing to raise.
  return decisionWhy({ fenBefore: i.fenBefore, playedSan: i.taughtSan, bar: { rating: i.rating, conversion: 'grey' }, prior: null, lines: [
    { evaluation: 0, moves: [taught] },
    { evaluation: -i.costCp * sign, moves: [alt, ...i.altLineUci] },
  ] });
}

/** The unit's state for the turn row: built, or its named reason. */
export function whyUnitState(r: WhyResult | null): WhyUnitState | null {
  return r === null ? null : r.unit ? 'built' : r.missing;
}

/** Words in a why: the brief cap (2 sentences, 30 words) holds by construction. */
export function whyWords(text: string): number { return text.split(/\s+/).filter(Boolean).length; }
