// THE MISTAKE LADDER (docs/danya-build/MISTAKE-LADDER.md, COACH-PERSONA.md §4,
// David 2026-12-17: "build it").
//
// A mistake is a teaching moment, not a verdict. The coach climbs only as far
// as the student needs:
//   0. their move first — what the opponent's last move did, and why;
//   1. what your move allowed — the consequence, with the line on the board;
//   2. what the better move would do — its job and its why, never its name;
//   3. where to look — ONE board fact that points at the answer without naming
//      the move or the square it lands on;
//   4. try again (the page's take-back: a different move on a looked-back board);
//   5. the answer and its line — only on Show me, or a second miss;
//   6. the habit — fixed words, chosen by the KIND of mistake.
//
// Every rung is a computed fact with its board (G0): rungs 0–3 and 6 are about
// the board the mistake was played from or the line after it; nothing here is
// written by a model. PURE: no Dexie, no engine — the page hands the reads it
// already has (the same ones `learnMistakeTurn` reads).
import { Chess, type Color, type Square, type PieceSymbol } from 'chess.js';
import { BLUNDER_CP, INACCURACY_CP } from './engineConstants';
import { errorWhy, errorWhySentence, type ErrorWhy, type PriorMove, type SecondReads } from './inaccuracyCall';
import { NEW_GAME_MEMORY, composeMistakeLesson } from './mistakeLesson';
import { correctionHabit, type HabitNeed } from './methodBeat';
import { theirMoveChanged } from './moveInsight';
import type { MistakeLesson } from './mistakeLesson';
import { threatsFor, threatsOn, } from './processPraise';
import { legalSeeGain } from './positionReadingService';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import type { BoardRead } from './whyCauses';
import { betterJobOfCause, correctionWhy, kingCauseOf, lineOutcome, type WhyResult, type WhyStanding } from './whyUnit';
import { CAUSE_CONCEPT, POSITIONAL_TAG_CONCEPT, conceptOfTactic } from './conceptNames';
import type { HeatState } from './holdRate';
import { classifyMisconceptionNow } from './misconceptionClassifier';
import type { MisconceptionTagId } from '../data/misconceptionTags';
import { bareDestination, emptySlot, filled, spokenText, type CorrectionSlots, type SlotEmpty, type SlotFill } from './turnSlots';

/** The four kinds of mistake (COACH-PERSONA §4), each fixed differently. */
export type MistakeKind = 'didnt-check' | 'didnt-know' | 'miscalculated' | 'wrong-order';

/** One short fixed line per kind (never rotated: the same kind is named the
 *  same way every time, so the student learns to tell them apart). About the
 *  move and the process, never the person. */
export const MISTAKE_KIND_LINE: Readonly<Record<MistakeKind, string>> = {
  'didnt-check': 'That was hope chess: the move went in without checking their reply.',
  'didnt-know': 'This one is a pattern to know, not a slip of attention.',
  miscalculated: 'The idea was there; the line breaks further down.',
  'wrong-order': 'Right idea, wrong order or wrong square.',
};

/** The habit per kind, where the kind's own fix is not one `correctionHabit`
 *  already words (didn't check → the blunder check / their threat first;
 *  didn't know → the forcing scan or the candidates). Fixed words. */
export const KIND_HABIT: Readonly<Partial<Record<MistakeKind, string>>> = {
  miscalculated: 'The habit that catches this: play the line out to its quiet end, against their best reply, not their natural one, before you commit.',
  'wrong-order': 'The habit that catches this: once you have the idea, ask which move has to come first and which square does the job best.',
};

export type LadderRungId = 0 | 1 | 2 | 3 | 5 | 6;
export interface LadderRung {
  rung: LadderRungId;
  text: string;
  /** The board the words are about and how: the board before the mistake
   *  (`now` on a looked-back board / `past`), or the line after it. */
  board: { fen: string; relation: 'now' | 'past' | 'line' | 'try' };
  squares: string[];
  /** A line to draw (rung 1: what the move allowed; rung 5: the answer). */
  line?: { fen: string; uci: string[] };
}

export interface MistakeLadder {
  kind: MistakeKind;
  kindLine: string;
  /** Which way the miss points: a threat of theirs played past, or a chance
   *  of the student's own walked past. The seat flips the words. */
  direction: 'their-threat' | 'own-chance';
  fenBefore: string;
  playedSan: string;
  bestSan: string | null;
  /** The lesson's repair (what to do now that it has happened), said with
   *  rung 1 — a fact about the game from here, not a rung. */
  repair: string | null;
  rungs: LadderRung[];
  /** The correction's slots (fix A): what is said with the move, and why each
   *  empty slot is empty. */
  slots: CorrectionSlots;
  /** THE WHY UNIT (fix C): the move played against the better one — cause,
   *  contrast, proof, concept — or the named reason there is none. When it
   *  holds, it IS rung 1 (the allowed slot), its line the line drawn. */
  why: WhyResult;
  /** Rung 1's contrast said the better move's job, so rung 2 was skipped. */
  betterJobSaid: boolean;
  /** THE CONCEPT ON THE RECORD (COACH-PERSONA §6b): the tag the board files
   *  the move under (`mistakeCause.tag`) — what the ladder's outcome is written
   *  to and whose hold rate the ladder reads. Null: the move files under none. */
  tag: MisconceptionTagId | null;
}

export type ErrorArgs = Omit<Parameters<typeof errorWhy>[0], 'namesBetterMove'>;

export interface LadderInput {
  errorArgs: ErrorArgs;
  /** errorWhy as the surface already read it (namesBetterMove false). */
  ew: ErrorWhy;
  /** The composed lesson (`composeMistakeLesson`): rungs 1 and 2 are its slots. */
  lesson: MistakeLesson;
  priorMove: PriorMove;
  /** The engine's lines on the board before the move (first moves, UCI). */
  candidateUci: readonly string[];
  habitNeed: HabitNeed;
  /** REQUIRED (null = unknown): where the game stands before the move — in a
   *  decided game the why says no positional cause (`standingDecided`). */
  standing: WhyStanding | null;
  /** REQUIRED (null = none): the read's lines on the board before the move,
   *  best first (White's view) — the board causes that need them read them. */
  reads: readonly BoardRead[] | null;
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function uciOf(m: { from: string; to: string; promotion?: string }): string { return `${m.from}${m.to}${m.promotion ?? ''}`; }
function playUci(c: Chess, u: string): ReturnType<Chess['move']> | null {
  try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
}
function cap(s: string): string { return s && !/^[a-h][1-8x]/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
/** Learn names the student's move "your move", never "it" at a sentence start. */
function yourMove(s: string): string { return s.replace(/^It\b/, 'Your move'); }

/** Causes about the king: a flight square may be the better move's job. */
const KING_CAUSES = new Set(['allowed-mate', 'missed-mate', 'king-hunt', 'answered-by-check']);
const OWN_CHANCE = new Set(['missed-win', 'missed-mate', 'compensation-lost', 'technique-broken', 'passer-handed', 'stalemate']);
const ALLOWED = new Set(['allowed-mate', 'allowed-tactic', 'allowed-capture', 'allowed-threat', 'left-hanging', 'abandoned-defender',
  'abandoned-fork-square', 'walks-into-fork', 'answered-by-check', 'ignored-threat', 'king-hunt', 'took-guarded', 'eyed-guarded']);

/** THE KIND OF MISTAKE, read off the board and the lines — never the person.
 *  Order (comb 12, hand-walk 2026-12-17: a knight dropped en prise was "the
 *  right idea, wrong square" because the same knight had a better square):
 *  a move whose reply line takes material AT ONCE and for good (the settled
 *  count, `whyUnit.lineOutcome`) or whose cause is an allowed one is a check
 *  skipped — first; a sacrifice whose refutation lands only after their first
 *  reply stays a miscalculation. Then the right idea in the wrong order or on
 *  the wrong square, then a real candidate the engine weighed whose own cost
 *  is small (never a hung piece), else didn't know. */
export function mistakeKind(i: {
  fenBefore: string; playedSan: string; bestSan: string | null; bestLineUci: readonly string[];
  replyLineUci: readonly string[]; candidateUci: readonly string[]; causeKind: string;
  /** REQUIRED: what the played move cost (centipawns), or null when unpriced. */
  costCp: number | null;
}): MistakeKind {
  let played: ReturnType<Chess['move']> | null = null;
  let best: ReturnType<Chess['move']> | null = null;
  let mover: Color = 'w';
  let afterFen: string | null = null;
  try {
    const c = new Chess(i.fenBefore); mover = c.turn();
    played = c.move(i.playedSan);
    afterFen = c.fen();
    if (i.bestSan) best = new Chess(i.fenBefore).move(i.bestSan);
  } catch { /* unreadable board */ }
  const forcing = !!played && (!!played.captured || /[+#]/.test(played.san));
  const lossPly = played ? firstStudentLossPly(i.fenBefore, i.playedSan, i.replyLineUci, mover) : Infinity;
  const refutedLate = forcing && Number.isFinite(lossPly) && lossPly >= 2;
  // THE COUNT INCLUDES THE MOVE ITSELF: a capture's own gain is part of the
  // trade (Bxf6 …Bxf6 is a bishop for a knight, not a bishop lost).
  const withMove = played && afterFen ? [uciOf(played), ...i.replyLineUci] : null;
  // PUNISHED AT ONCE: their first reply takes, and the settled count says the
  // material stays lost (a recaptured trade is not a loss).
  const settled = withMove && lossPly === 0 ? lineOutcome(i.fenBefore, withMove, mover) : null;
  const lostAtOnce = !!settled && settled.legal && settled.settled && settled.net <= -1;
  // AN ALLOWED CAUSE IS A CHECK SKIPPED only when what it allowed costs: the
  // move and the reply line, read to the settled board (or to the end of the
  // line the surface has), lose material or are mated. A positional slip (a
  // guard given up, ~70cp, nothing lost) is not hope chess — it falls through
  // to the kinds below.
  const reply = withMove ? lineOutcome(i.fenBefore, withMove, mover) : null;
  const replyCosts = !!reply && reply.legal && (reply.net <= -1 || reply.events.some((e) => e.kind === 'mate' && e.color !== mover));
  if (lostAtOnce || (ALLOWED.has(i.causeKind) && replyCosts && !refutedLate)) return 'didnt-check';
  if (played && best) {
    // WRONG SQUARE: the same piece, the same job's road, a different landing.
    if (played.from === best.from && played.to !== best.to && played.piece !== 'p' && !played.captured && !best.captured) return 'wrong-order';
    // WRONG ORDER: the move the student played is the student's own move later
    // in the best line — the right move, one step too early.
    const pu = uciOf(played);
    for (let k = 2; k < i.bestLineUci.length; k += 2) if (i.bestLineUci[k] === pu) return 'wrong-order';
  }
  if (played) {
    // MISCALCULATED: a move the engine itself weighed whose own cost is small
    // (a hung piece is never a candidate the student calculated), or a forcing
    // move whose refutation lands only after their first reply.
    const candidate = i.candidateUci.slice(1).includes(uciOf(played)) && (i.costCp === null || i.costCp < BLUNDER_CP);
    if (candidate || refutedLate) return 'miscalculated';
  }
  // A FREE PIECE WALKED PAST is a skipped scan (their move left it loose — the
  // forcing scan finds it), not a pattern not known.
  if (best && best.captured && legalSeeGain(i.fenBefore, best.to) > 0) return 'didnt-check';
  return 'didnt-know';
}

/** The ply (0 = their first reply) on which the reply line first takes a
 *  piece of the mover's for good, or Infinity. */
function firstStudentLossPly(fenBefore: string, playedSan: string, reply: readonly string[], mover: Color): number {
  try {
    const c = new Chess(fenBefore);
    if (!c.move(playedSan)) return Infinity;
    for (let k = 0; k < reply.length; k += 1) {
      const m = playUci(c, reply[k]);
      if (!m) return Infinity;
      if (m.captured && m.color !== mover && VALUE[m.captured] >= 1) return k;
    }
  } catch { /* fall through */ }
  return Infinity;
}

/** RUNG 1 FOR A CHANCE WALKED PAST, when the error computer has no words for
 *  it: what the best line would have won, by the piece, never its square.
 *  Read on the line's SETTLED count (`whyUnit.lineOutcome`, the one settled
 *  reading): a trade (Bxf6 gxf6) wins nothing, and a piece is named only when
 *  the line nets it (comb 13). */
export function chanceSlipped(fenBefore: string, bestLineUci: readonly string[]): string | null {
  try {
    const c = new Chess(fenBefore); const me = c.turn();
    for (const u of bestLineUci) {
      const m = playUci(c, u);
      if (!m) return null;
      if (m.color === me && c.isCheckmate()) return 'Your move let a chance slip: there was a mate on the board.';
    }
    const o = lineOutcome(fenBefore, bestLineUci, me);
    if (!o.legal || !o.settled || o.net < 1) return null;
    const won = o.events
      .filter((e) => e.kind === 'material' && e.color === me && e.piece !== null && VALUE[e.piece] >= 3 && VALUE[e.piece] <= o.net)
      .sort((a, b) => VALUE[b.piece as PieceSymbol] - VALUE[a.piece as PieceSymbol])[0];
    if (won?.piece) return `Your move let a chance slip: there was ${won.piece === 'q' ? 'their queen' : `a ${NAME[won.piece]}`} to win.`;
    return `Your move let a chance slip: there was ${o.net === 1 ? 'a pawn' : 'material'} to win.`;
  } catch { /* unreadable */ }
  return null;
}

/** RUNG 0's THREAT: the threat their last move made that was not on the
 *  board before it — a mate in one, or a capture that wins material — said
 *  from the piece that makes it. */
export function newThreatWords(prior: { fenBefore: string; san: string }, fenBefore: string): { text: string; squares: string[] } | null {
  try {
    const had = new Set(threatsFor(prior.fenBefore).map((t) => t.to));
    const fresh = threatsOn(fenBefore).filter((t) => !had.has(t.to));
    if (fresh.length === 0) return null;
    const t = fresh.find((x) => x.mate) ?? fresh[0];
    const c = new Chess(fenBefore);
    const p = c.get(t.from as Square); const v = c.get(t.to as Square);
    if (!p) return null;
    const m = new Chess(prior.fenBefore).move(prior.san);
    const opener = m && m.to === t.from ? `Their ${NAME[p.type]} move` : `Their last move`;
    const text = t.mate
      ? `${opener} set up a mate: their ${NAME[p.type]} on ${t.from} can mate on ${t.to}.`
      : `${opener} made a threat: their ${NAME[p.type]} on ${t.from} now hits your ${v ? NAME[v.type] : 'piece'} on ${t.to}.`;
    return { text, squares: [t.from, t.to] };
  } catch { return null; }
}

/** A rung's words never hand over the answer: not its SAN, not the square it
 *  lands on, not the move written plain ("g7-g6"). */
export function namesAnswer(text: string, bestSan: string | null, fenBefore: string): boolean {
  if (!bestSan) return false;
  const bare = bestSan.replace(/[+#!?]/g, '');
  if (new RegExp(`(?:^|[^A-Za-z0-9])…?${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`).test(text)) return true;
  try {
    const m = new Chess(fenBefore).move(bestSan);
    if (m && new RegExp(`\\b${m.to}\\b`).test(text)) return true;
  } catch { /* no move */ }
  return false;
}

/** RUNG 3 — WHERE TO LOOK: a question that names a KIND of move or the one
 *  board fact that points at the answer (COACH-VOICE.md: "What about a
 *  check?", "Look for a capture", "Which of their pieces is loose?"), picked
 *  by the board. It names neither the move nor its square, and it is said
 *  about the board BEFORE the student's move (the live board may have moved
 *  on). Two or three wordings each, rotated by the board. `notAbout`: piece
 *  names the better-move rung already said — the cue adds, never repeats. */
export const CUE_WORDS = {
  capture: ['Look for a capture.', 'Is there a capture that wins something?', 'Which of their pieces is loose?'],
  check: ['What about a check?', 'Start with the checks.', 'Is there a check?'],
  mate: ['Their king is short of squares. What about a check?', 'Count their king\'s squares, then look at the checks.'],
  attacked: ['Look back at the board before your move: which of your pieces was under attack?', 'Before your move, which of your pieces needed a safe square?'],
} as const;
export function whereToLook(fenBefore: string, bestSan: string | null, bestLineUci: readonly string[], notAbout: readonly string[] = []): { text: string; squares: string[] } | null {
  if (!bestSan) return null;
  let start: Chess; let bm: ReturnType<Chess['move']>; let me: Color; let them: Color;
  try {
    start = new Chess(fenBefore); me = start.turn(); them = me === 'w' ? 'b' : 'w';
    bm = new Chess(fenBefore).move(bestSan);
  } catch { return null; }
  if (!bm) return null;
  const key = stemKeyOf(fenBefore);
  const files = 'abcdefgh';
  const at = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : `${files[f]}${r}` as Square);
  const fx = (sq: string): number => files.indexOf(sq[0]);
  const rx = (sq: string): number => Number(sq[1]);
  const cands: Array<{ text: string; squares: string[]; piece: string | null }> = [];
  const mates = (() => { const c = new Chess(fenBefore); for (const u of bestLineUci) { if (!playUci(c, u)) return false; } return c.isCheckmate(); })();
  // (a) A MATE: their king's squares, then the checks.
  if (mates) cands.push({ text: rotateStem(CUE_WORDS.mate, key), squares: [], piece: null });
  // (b) A CHECK that is the answer.
  if (/[+#]/.test(bm.san)) cands.push({ text: rotateStem(CUE_WORDS.check, key), squares: [], piece: null });
  // (c) A CAPTURE that wins material at once.
  if (bm.captured && legalSeeGain(fenBefore, bm.to) > 0) cands.push({ text: rotateStem(CUE_WORDS.capture, key), squares: [], piece: null });
  // (d) THE LINE TO BLOCK: the answer lands between one of their sliders and a
  // piece of yours it bears on (the worked example: their queen b1 → h7, …g6).
  for (const row of start.board()) for (const p of row) {
    if (!p || p.color !== them || !['b', 'r', 'q'].includes(p.type)) continue;
    const df = Math.sign(fx(bm.to) - fx(p.square)); const dr = Math.sign(rx(bm.to) - rx(p.square));
    const straight = df === 0 || dr === 0; const diag = Math.abs(fx(bm.to) - fx(p.square)) === Math.abs(rx(bm.to) - rx(p.square));
    if (!(straight || diag) || (df === 0 && dr === 0)) continue;
    if (straight && p.type === 'b') continue;
    if (diag && !straight && p.type === 'r') continue;
    let f = fx(p.square) + df; let r = rx(p.square) + dr; let clear = true; let passed = false; let target: Square | null = null;
    for (let sq = at(f, r); sq; f += df, r += dr, sq = at(f, r)) {
      if (sq === bm.to) { passed = true; continue; }
      const q = start.get(sq);
      if (!passed) { if (q) { clear = false; break; } continue; }
      if (q) { if (q.color === me) target = sq; break; }
    }
    if (clear && passed && target && bm.piece !== 'k' && !bm.captured) {
      cands.push({ text: `Look back at the board before your move: trace the line from their ${NAME[p.type]} on ${p.square} to ${target}. One of your ${NAME[bm.piece]}s could step onto it.`, squares: [p.square, target], piece: NAME[bm.piece] });
    }
  }
  // (e) YOUR PIECE UNDER FIRE: the answer moves a piece of yours that was attacked.
  if (start.attackers(bm.from, them).length > 0 && bm.piece !== 'p' && !bm.captured) {
    cands.push({ text: rotateStem(CUE_WORDS.attacked, key), squares: [], piece: NAME[bm.piece] });
  }
  return cands.find((x) => !namesAnswer(x.text, bestSan, fenBefore) && !(x.piece && notAbout.includes(x.piece))) ?? null;
}

/** RUNG 2 WHEN NOTHING NAMES THE BETTER MOVE'S JOB: what kind of move it
 *  was, never its name. "Calm" only for a quiet move — a capture or a check
 *  is not calm (comb 14). */
export function betterMoveFallback(direction: MistakeLadder['direction'], fenBefore: string, bestSan: string): string {
  if (direction === 'own-chance') return 'There was a move that cashed in on what they left.';
  let forcing = false;
  try { const m = new Chess(fenBefore).move(bestSan); forcing = !!m && (!!m.captured || /[+#]/.test(m.san)); } catch { /* quiet by default */ }
  // "Met" only when there was a threat to meet (the board's own threat against
  // the mover, `threatsOn`), and never an orphan "it". Its piece is not named:
  // rung 3's cue may be about a piece of that name (it adds, never repeats).
  const t = threatsOn(fenBefore)[0];
  const met = t ? (t.mate ? ' that met their mate threat' : ' that met their threat') : '';
  return `There was a ${forcing ? '' : 'calm '}move${met} and kept everything you had.`;
}

/** A JOB THE BOARD DOES NOT SHOW is not said: a flight square ("luft") is the
 *  better move's job only when the cause is about the king (`kingCauseOf`, the
 *  rule the why unit's contrast follows). */
const FLIGHT_CLAIM = /\bluft\b|flight square/i;

/** THE LADDER, all its rungs, for the student's mistake. Null when the lesson
 *  said nothing (no cause, below the floor) — there is nothing to climb. */
/** THE CAUSE ANOTHER COMPUTER PROVED for a correction, as the why unit takes
 *  it: the error computer's sentence (or the chance slipped), else the lesson's
 *  recipe; priced at the move's cost, named by CAUSE_CONCEPT. ONE builder, so
 *  Learn's ladder and Review's correction carry the same cause (one unit, one
 *  cause on every surface). Null when no computer proved one. */
export function correctionComputedCause(ew: ErrorWhy, a: Pick<ErrorArgs, 'fenBefore' | 'bestLineUci' | 'costCp'>, lessonText: string | null): Parameters<typeof correctionWhy>[0]['computedCause'] {
  const fallback1 = errorWhySentence(ew, 'past') ?? chanceSlipped(a.fenBefore, a.bestLineUci ?? []);
  const text = fallback1 ? yourMove(fallback1) : lessonText;
  if (!text) return null;
  return { text, stakesCp: a.costCp ?? 0, concept: CAUSE_CONCEPT[ew.cause.kind] ?? conceptOfTactic(ew.cause.motif) ?? (ew.cause.kind === 'positional' && ew.cause.tag ? POSITIONAL_TAG_CONCEPT[ew.cause.tag] ?? null : null), line: ew.allowedReasonLine ?? ew.missedReasonLine ?? ew.line ?? null };
}

/** THE ONE CAUSE, READ OFF THE BOARD, for a surface that holds no error read
 *  of its own (the chat slip reveal, a puzzle's wrong try): the error computer
 *  and the lesson's recipe exactly as Review's correction reads them, handed
 *  to `correctionComputedCause`. Without it those surfaces passed null and the
 *  why unit fell back on the line's softer difference, so a positional slip
 *  got a different cause there than in Learn and Review (voice check 5). */
export function correctionCauseFromBoard(a: {
  secondReads: SecondReads; fenBefore: string; playedSan: string; moverColor: 'white' | 'black';
  bestSan: string; bestLineUci: readonly string[]; replyLineUci: readonly string[]; costCp: number | null;
  quality: 'inaccuracy' | 'mistake' | 'blunder';
  /** The surface the lesson is read for (its log row). */
  surface: string;
}): Parameters<typeof correctionWhy>[0]['computedCause'] {
  try {
    const ew = errorWhy({ secondReads: a.secondReads, costCp: a.costCp, fenBefore: a.fenBefore, playedSan: a.playedSan, moverColor: a.moverColor, bestSan: a.bestSan, bestLineUci: [...a.bestLineUci], replyLineUci: [...a.replyLineUci], missedMate: null, allowedMate: null, bestMate: null, quality: a.quality, priorMove: null, namesBetterMove: false });
    const lesson = composeMistakeLesson({ ew, fenBefore: a.fenBefore, playedSan: a.playedSan, replyLineUci: a.replyLineUci, bestSan: a.bestSan, bestLineUci: a.bestLineUci, seat: 'you', costCp: a.costCp, surface: a.surface, holdOf: () => undefined, log: false, memory: NEW_GAME_MEMORY });
    return correctionComputedCause(ew, { fenBefore: a.fenBefore, bestLineUci: [...a.bestLineUci], costCp: a.costCp }, lesson.slots.lesson ?? null);
  } catch { return null; }
}

export function mistakeLadder(i: LadderInput): MistakeLadder | null {
  const a = i.errorArgs;
  const fallback1 = errorWhySentence(i.ew, 'past') ?? chanceSlipped(a.fenBefore, a.bestLineUci ?? []);
  if ((!i.lesson.slots.lesson && !fallback1) || !a.bestSan) return null;
  // NO LADDER FOR A MOVE THAT IS NOT A MISTAKE (found by fix C's decision
  // boards: Nxg5, the best move at cost 0, was "corrected" with "your move let
  // a chance slip", read off the best line itself). Below the inaccuracy floor
  // or the better move itself, there is nothing to climb.
  if (a.costCp === null || a.costCp < INACCURACY_CP) return null;
  try { const p = new Chess(a.fenBefore).move(a.playedSan); const b = new Chess(a.fenBefore).move(a.bestSan); if (p && b && p.from === b.from && p.to === b.to) return null; } catch { return null; }
  const causeKind = i.ew.cause.kind;
  const direction: MistakeLadder['direction'] = OWN_CHANCE.has(causeKind) ? 'own-chance' : 'their-threat';
  let mover: Color = 'w';
  try { mover = new Chess(a.fenBefore).turn(); } catch { return null; }
  const kind = mistakeKind({
    fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, bestLineUci: a.bestLineUci ?? [],
    replyLineUci: a.replyLineUci ?? [], candidateUci: i.candidateUci, causeKind, costCp: a.costCp,
  });
  const rungs: LadderRung[] = [];
  const pastBoard = { fen: a.fenBefore, relation: 'past' as const };

  // 0 — THEIR MOVE FIRST.
  if (i.priorMove) {
    // What their move threatens leads (it must be answered); else what it changed.
    const threat = newThreatWords(i.priorMove, a.fenBefore);
    const ch = threat ?? theirMoveChanged(i.priorMove.fenBefore, i.priorMove.san, mover);
    if (ch && !namesAnswer(ch.text, a.bestSan, a.fenBefore)) {
      rungs.push({ rung: 0, text: ch.text, board: { fen: i.priorMove.fenBefore, relation: 'past' }, squares: ch.squares });
    }
  }
  // 1 — WHAT YOUR MOVE ALLOWED (or let slip): ONE cause and its line (the
  // slot, fix A) — the error computer's own sentence first; the lesson's
  // recipe (its first sentence) only where the error computer has no words.
  const why = correctionWhy({ fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, replyLineUci: a.replyLineUci ?? [], bestLineUci: a.bestLineUci ?? [], namedSquares: rungs.find((r) => r.rung === 0)?.squares ?? [], costCp: a.costCp, standing: i.standing, context: { reads: i.reads, prior: i.priorMove },
    // The cause the positional reader or the error computer proved, priced at
    // the move's cost (CAUSE_CONCEPT names it, or the line's own difference).
    computedCause: correctionComputedCause(i.ew, a, i.lesson.slots.lesson ?? null) });
  const whyOk = why.unit && !namesAnswer(why.text, a.bestSan, a.fenBefore) ? why : null;
  if (whyOk && whyOk.unit) {
    const u = whyOk.unit;
    rungs.push({ rung: 1, text: whyOk.text, board: pastBoard, squares: u.cause.square ? [u.cause.square] : [], line: { fen: u.proof.fen, uci: [...u.proof.uci] } });
  } else {
    const s = i.lesson.slots;
    const text = fallback1 ? yourMove(fallback1) : (s.lesson ?? '');
    const line = i.ew.allowedReasonLine ?? i.ew.missedReasonLine ?? null;
    if (text && !namesAnswer(text, a.bestSan, a.fenBefore)) {
      rungs.push({ rung: 1, text, board: pastBoard, squares: i.ew.failedSquares, ...(line ? { line: { fen: line.fen, uci: [...line.uci] } } : {}) });
    }
  }
  // 2 — WHAT THE BETTER MOVE WOULD DO, never its name. A RUNG ADDS OR IS
  // SKIPPED (the rule rung 3 follows): when rung 1's contrast already said the
  // better move's job (a flight square, taking the attacker), the Hint has
  // nothing new to add here and goes on to where to look.
  const jobSaid = !!(whyOk?.contrast?.betterJob && rungs.some((r) => r.rung === 1 && r.text === whyOk.text));
  // The jobs the board can stand behind: a flight square only when the cause
  // is about the king; the line's own difference turned into the better move's
  // job ("it would keep both your bishops") where it is a job, not the loss
  // turned round.
  const worseLine = (() => { try { const m = new Chess(a.fenBefore).move(a.playedSan); return m ? [`${m.from}${m.to}${m.promotion ?? ''}`, ...(a.replyLineUci ?? [])] : []; } catch { return []; } })();
  const boardWhy = correctionWhy({ fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, replyLineUci: a.replyLineUci ?? [], bestLineUci: a.bestLineUci ?? [], namedSquares: [], costCp: a.costCp, standing: i.standing, context: { reads: i.reads, prior: i.priorMove }, computedCause: null });
  const kingCause = KING_CAUSES.has(causeKind) || (!!boardWhy.unit && kingCauseOf(a.fenBefore, worseLine, boardWhy.unit.cause));
  const jobOk = (x: string): boolean => !namesAnswer(x, a.bestSan, a.fenBefore) && !bareDestination(x) && (kingCause || !FLIGHT_CLAIM.test(x));
  const boardJob = boardWhy.unit ? betterJobOfCause(boardWhy.unit.cause) : null;
  if (!jobSaid) {
    const job = i.lesson.slots.better;
    const named = errorWhy({ ...a, namesBetterMove: true });
    const reason = named.reason ? `There was a better move here: ${named.reason.replace(/^it\b/, 'it').replace(/\.?$/, '.')}` : null;
    // A JOB WITH ITS WHY ("it would head on to b2" is a destination, not a why).
    const pick = [job, reason, i.ew.positional, boardJob ? `There was a better move here: it would ${boardJob}.` : null].find((x): x is string => !!x && jobOk(x));
    // Never a number as the reason (COACH-VOICE.md, the why).
    // Rung 1's contrast says what the better move does only where the board
    // shows a mechanism (`whyUnit.contrastMechanism`); rung 2 is its job from
    // the lesson or the error computer, held for the Hint.
    const text = pick ?? betterMoveFallback(direction, a.fenBefore, a.bestSan);
    rungs.push({ rung: 2, text, board: pastBoard, squares: [] });
  }
  // 3 — WHERE TO LOOK.
  {
    const r2 = rungs.find((r) => r.rung === 2)?.text ?? '';
    const said2 = Object.values(NAME).filter((n) => new RegExp(`\\b${n}\\b`).test(r2));
    const cue = whereToLook(a.fenBefore, a.bestSan, a.bestLineUci ?? [], said2);
    if (cue) rungs.push({ rung: 3, text: cue.text, board: { fen: a.fenBefore, relation: 'now' }, squares: cue.squares });
  }
  // 5 — THE ANSWER AND ITS LINE (only on Show me, or a second miss).
  {
    const named = errorWhy({ ...a, namesBetterMove: true });
    // The answer with its job — never a bare destination ("it would head on
    // to b2") nor a job the board does not show; else the board's own job.
    const [head, ...tail] = (named.better ?? '').split(' — ');
    const why = tail.join(' — ').replace(/\.$/, '');
    const said = why && jobOk(why) ? why : boardJob ? `it would ${boardJob}` : null;
    const text = named.better ? (said ? `${head.replace(/\.$/, '')} — ${said}.` : `${head.replace(/\.$/, '')}.`) : `${a.bestSan} was the move${said ? ` — ${said}` : ''}.`;
    const line = a.bestLineUci && a.bestLineUci.length > 0 ? { fen: a.fenBefore, uci: [...a.bestLineUci] } : undefined;
    rungs.push({ rung: 5, text: cap(text), board: { fen: a.fenBefore, relation: 'line' }, squares: [], ...(line ? { line } : {}) });
  }
  // 6 — THE HABIT, by the kind.
  {
    const own = KIND_HABIT[kind];
    const h = own ? { text: own } : correctionHabit({
      bestSan: a.bestSan, cpLossCp: a.costCp ?? 0, ignoredThreat: causeKind === 'ignored-threat',
      slip: null, allowed: kind === 'didnt-check' && direction === 'their-threat', habitNeed: i.habitNeed,
    });
    if (h) rungs.push({ rung: 6, text: h.text, board: pastBoard, squares: [] });
  }
  const out: MistakeLadder = { kind, kindLine: MISTAKE_KIND_LINE[kind], direction, fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, repair: i.lesson.slots.repair ?? null, rungs, slots: null as unknown as CorrectionSlots, why, betterJobSaid: jobSaid, tag: recordTag(a.fenBefore, a.playedSan, a.bestSan, a.bestLineUci ?? [], i.ew.cause.tag) };
  out.slots = correctionSlots(out);
  return out;
}

/** THE TAG THE RECORD FILES THIS MISS UNDER: the record's own classifier
 *  (`classifyMisconceptionNow`, the one the slip capture and the hold rate
 *  use), so the ladder writes to and reads the same row; the cause's own tag
 *  where the classifier files none. */
function recordTag(fen: string, playedSan: string, bestSan: string, bestLineUci: readonly string[], causeTag: MisconceptionTagId | null): MisconceptionTagId | null {
  try {
    const after = lineSans(fen, bestLineUci).slice(1);
    const t = classifyMisconceptionNow({ fen, playedSan, bestSan, ...(after.length ? { pvAfterBest: after } : {}) })?.tag;
    if (t && t !== 'other') return t as MisconceptionTagId;
  } catch { /* the cause's tag */ }
  return causeTag;
}

export function rungOf(l: MistakeLadder, id: LadderRungId): LadderRung | null {
  return l.rungs.find((r) => r.rung === id) ?? null;
}

/** THE CORRECTION TURN'S SLOTS (fix A): their move, what your move allowed
 *  (one cause and its line), the habit — the better move's job held for the
 *  Hint. Nothing outside a slot is said: the kind of mistake chooses the habit
 *  and is recorded, the lesson's repair advice is not a slot. */
export function correctionSlots(l: MistakeLadder): CorrectionSlots {
  const slot = (id: LadderRungId, computer: string, none: SlotEmpty): SlotFill => {
    const r = rungOf(l, id);
    return r ? filled(r.text, computer) : emptySlot(none);
  };
  const better = rungOf(l, 2);
  return {
    theirMove: slot(0, 'theirMoveRead', 'no-candidate'),
    allowed: slot(1, l.why.unit && rungOf(l, 1)?.text === (l.why as { text: string }).text ? 'whyUnit' : 'errorWhy', 'no-candidate'),
    betterJob: better ? { text: null, empty: 'held-for-hint', computer: 'betterJob' } : emptySlot(l.betterJobSaid ? 'said-with-cause' : 'no-why'),
    habit: slot(6, 'correctionHabit', 'faded'),
  };
}
export function correctionTurnText(l: MistakeLadder): string {
  return spokenText({ kind: 'correction', slots: l.slots });
}

/** THE NEXT RUNG A TAP CLIMBS TO: 2, then 3, then the answer (Show me). */
export function nextRung(l: MistakeLadder, climbed: number): LadderRung | null {
  for (const id of [2, 3, 5] as const) if (id > climbed) { const r = rungOf(l, id); if (r) return r; }
  return null;
}

/** A rung's line as SAN, for the board's line walker. */
export function lineSans(fen: string, uci: readonly string[]): string[] {
  const out: string[] = [];
  try { const c = new Chess(fen); for (const u of uci) { const m = playUci(c, u); if (!m) break; out.push(m.san); } } catch { /* partial */ }
  return out;
}

/** HELP AFTER REPEATED MISSES (COACH-PERSONA §4; Razzaq & Heffernan 2010 —
 *  proactive help after repeated errors helps the students who would not
 *  ask): after two corrections in a row of the same kind this game, the next
 *  one of that kind says the where-to-look cue with the move, before any tap. */
/** AND THE RECORD DECIDES TOO (COACH-PERSONA §6b): a concept whose hold rate is
 *  RED across games gets the cue unasked on its first miss of a game — the
 *  record steers, it is never read back. REQUIRED, so no caller forgets it. */
export function cueUnasked(previousKinds: readonly MistakeKind[], kind: MistakeKind, record: {
  /** The ladder's concept's heat state (`holdState` of its hold record). */
  tagState: HeatState;
  /** This game already had a miss of the same concept. */
  tagSeenThisGame: boolean;
}): boolean {
  if (record.tagState === 'red' && !record.tagSeenThisGame) return true;
  const n = previousKinds.length;
  return n >= 2 && previousKinds[n - 1] === kind && previousKinds[n - 2] === kind;
}

/** HOW A CLIMB ENDED, as the record weighs it (COACH-PERSONA §6b, the existing
 *  symmetric rule). A ladder exists only after a correction, and being told the
 *  move was wrong is itself help: ANY find on it is prompted (counts neither
 *  way), whether or not a Hint, the cue or Try again came too. Only an unaided
 *  find with no correction is held — the per-move scoring already credits a
 *  first move that was right. The answer shown (Show me) or a second miss at the
 *  same decision = a miss. */
export type LadderEnd = 'found' | 'shown' | 'second-miss';
export interface LadderOutcome { outcome: 'held' | 'broken'; prompted: boolean }
export function ladderOutcome(end: LadderEnd): LadderOutcome {
  if (end !== 'found') return { outcome: 'broken', prompted: false };
  return { outcome: 'held', prompted: true };
}
