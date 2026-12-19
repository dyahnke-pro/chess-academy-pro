/**
 * EVERY FACT KNOWS ITS BOARD, AND ONE RENDERER WRITES THE TEACHING SENTENCE
 * (CLAUDE.md, David 2026-11-20).
 *
 * A computer returns DATA: who (the piece or move the fact is about), does
 * (the mechanism), so what (the consequence for the side), the proof (short
 * line + full line), an optional pattern, the BOARD it was computed on and the
 * student's seat. This module writes the sentence, so the voice rules live in
 * one place:
 *   - the anchor: a fact whose board is not the one on screen and has no path
 *     from it cannot be rendered (`anchorSentenceFact` returns null — the
 *     branded `AnchoredFact` is the only thing the renderer takes);
 *   - the owner ("your" / "their") is read from the piece's colour on the
 *     fact's OWN board against the seat — never written by a computer;
 *   - the tense comes from one table, relation × surface (`TENSE`);
 *   - the why before the material: the mechanism is said, the material is its
 *     consequence;
 *   - "threatens" only for a forcing follow-up (`isForcingThreat`);
 *   - no orphan lead ("It …", "after this").
 * Pure: chess.js only.
 */
import { landingWords } from './moveStops';
import { DEFENDER_RULE_TECHNIQUE, type DefenderRuleId } from './endgameDefenderRules';
import { CAPTURE_VALUE, MATERIAL_VALUE } from './pieceValues';
import { PIECE_NAMES } from '../types/tacticTypes';
import { Chess, type Square } from 'chess.js';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import type { WhyNotReason } from './whyNotMove';
import type { PinnedCapture } from './pinnedCaptures';
import { andList, orList, countWord, lineShape, withArticle, type LineSeat } from '../utils/andList';
import { boardEdgeWords } from '../utils/countWords';
import { dotted, unmarked } from '../utils/sanMark';
import { openSentence, continueSentence } from '../utils/openSentence';
import { closeSentence } from '../utils/thinkPause';
import { evalBand, evalBandWords, nearBestWords, tryStandingOf, type EvalBand, type TryStanding } from './evalBand';
import type { HabitMoment, HabitJob, OpeningClass, StudyTheme, Unit } from './habitMoments';
import type { ClockRead } from './timeTroubleDetector';
import { openingInWords } from './openingAnnouncement';
import type { MistakeCauseKind } from './mistakeCause';
import type { MisconceptionTagId } from '../data/misconceptionTags';
import type { MistakeKind } from './mistakeLadder';
import type { ContrastSaid, ReviewGrade, WhyCause } from './whyUnit';
import type { PlanIdea, StepDoes } from './planIdeas';
import type { LineTactic, Strike, StrikeUnit, HitPin, DropRead, XrayRead, GuardedCaptureRead, DropShift, ForkAnswered, ShotStopped } from './lineTactics';
import type { PurposeIdea } from './purposeIdeas';
import type { TryClaim, TryLine, TryUnit } from './tryLines';

/** The board a fact is about, relative to the board on screen. */
export type FactRelation = 'now' | 'past' | 'line' | 'try';

export interface FactBoard {
  /** The position key (pieces, side, castling, en passant) of the board the
   *  fact was computed on. */
  key: string;
  /** For `line` / `try`: the moves (uci) from the board on screen to the
   *  fact's board. For `past`: the moves from the fact's board to the screen. */
  path: readonly string[];
  relation: FactRelation;
}

export type Surface = 'learn' | 'review' | 'read' | 'chat';

/** The position key of a FEN: its first four fields. */
export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/** The FEN after `path` (uci) from `fen`; null when a move is illegal. */
export function fenAfter(fen: string, path: readonly string[]): string | null {
  try {
    const b = new Chess(fen);
    for (const u of path) b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    return b.fen();
  } catch { return null; }
}

/** The stamp of a fact computed on the screen's own board. */
export function nowBoard(fen: string): FactBoard {
  return { key: positionKey(fen), path: [], relation: 'now' };
}

/** The stamp of a fact computed after `path` (uci) from the screen. Null
 *  when the path is not legal there. */
export function boardAfter(fen: string, path: readonly string[], relation: 'line' | 'try'): FactBoard | null {
  const after = fenAfter(fen, path);
  return after ? { key: positionKey(after), path: [...path], relation } : null;
}

const VALUE: Readonly<Record<string, number>> = CAPTURE_VALUE;

/** SAN of `uci` on `fen`, with "…" before a Black move. */
export function sanWords(fen: string, uci: string): string | null {
  try {
    const b = new Chess(fen);
    const black = b.turn() === 'b';
    return `${black ? '…' : ''}${b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san}`;
  } catch { return null; }
}

/** "THREATENS" ONLY FOR A FORCING FOLLOW-UP (CLAUDE.md rule 2): a check, a
 *  mate, a promotion, a capture, or an attack it makes on a piece worth more
 *  than the mover or unguarded. `fen` is the board the follow-up is played on
 *  (the side to move there may be the other side: the follow-up is then read
 *  as if they passed). */
export function isForcingThreat(fen: string, follow: string): boolean {
  try {
    let b = new Chess(fen);
    const p0 = b.get(follow.slice(0, 2) as Square);
    if (!p0) return false;
    if (p0.color !== b.turn()) {
      const parts = fen.split(' '); parts[1] = p0.color; parts[3] = '-';
      b = new Chess(parts.join(' '));
    }
    const m = b.move({ from: follow.slice(0, 2), to: follow.slice(2, 4), promotion: follow[4] });
    if (/[+#]/.test(m.san) || m.captured || m.promotion) return true;
    for (const row of b.board()) for (const p of row) {
      if (!p || p.color === m.color) continue;
      if (!b.attackers(p.square, m.color).includes(m.to)) continue;
      if (VALUE[p.type] > VALUE[m.piece] || b.attackers(p.square, p.color).length === 0) return true;
    }
    return false;
  } catch { return false; }
}

/** THE SAFE-PIECE RULE: a piece is safe when no cheaper piece attacks it and,
 *  attacked at all, it is guarded. Praise of a piece (best placed, active, an
 *  outpost) needs it. */
export function pieceIsSafe(fen: string, square: string): boolean {
  try {
    const b = new Chess(fen);
    const p = b.get(square as Square);
    if (!p) return false;
    const att = b.attackers(square as Square, p.color === 'w' ? 'b' : 'w');
    if (att.length === 0) return true;
    if (Math.min(...att.map((s) => VALUE[b.get(s)?.type ?? 'q'])) < VALUE[p.type]) return false;
    return b.attackers(square as Square, p.color).length > 0;
  } catch { return false; }
}

/** The path from the screen, said as its moves ("Rh1 …Qxh6"); null when
 *  empty or illegal. */
export function pathWords(fen: string, path: readonly string[]): string | null {
  if (path.length === 0) return null;
  const out: string[] = [];
  let at = fen;
  for (const u of path) {
    const w = sanWords(at, u);
    const next = fenAfter(at, [u]);
    if (!w || !next) return null;
    out.push(w); at = next;
  }
  return out.join(' ');
}

export interface Rendered { spoken: string; shown: string; marks: { squares: string[]; arrows: Array<[string, string]> } }

const cap = openSentence;

// ── THE TRIES FAMILY (step 2a) ─────────────────────────────────────────────
// A tempting move refuted, returned as data by its computers
// (`standingRefutations`, the grouped "all fail the same way"), written here.

/** A try as data: the move, the reply that meets it, the reply's job, the
 *  reason (and the path to the board it is true on, when that is the board
 *  after the line), the material the line wins, and the result's shift. */
export interface TryData {
  san: string;
  /** The try as it is said: its SAN, with "…" when Black plays it — the
   *  mover read off the board, so a Black try never reads as White's. */
  name: string;
  /** The reply, with "…" on a Black move. */
  reply: string;
  /** The try is the side to move's (the student's seat) — else theirs. */
  mine: boolean;
  /** The rotation key (`stemKeyOf(fen|result|uci)`). */
  stem: number;
  /** The plan's direct try: its aim in words, a pawn storm. */
  plan: { aim: string; storm: boolean } | null;
  /** What the reply does, said right after the lead. */
  replyFollow: string | null;
  /** The computed reason (a computer's words until its family returns data). */
  why: string | null;
  /** The moves to the board the reason is true on ("Rh1 …Qxh6"), said before
   *  it; null when the reason is about the try itself. */
  whyPath: string | null;
  /** The material the line wins, in pieces ("a knight for a pawn"). */
  material: string | null;
  /** "They" / "You": who wins it. */
  materialWho: string;
  /** The line mates. */
  mates: boolean;
  /** The result's shift ("It throws the win"), written with the subject
   *  "It" — the renderer names the try once, in the lead. */
  shift: string | null;
  /** `result`: the band changes (a win thrown, the edge gone); `smaller`: the
   *  band holds and part of the edge is given back. A try says ONE cost: the
   *  result change, else the material, else the smaller shift. */
  shiftKind: 'result' | 'smaller' | null;
}

function tryLead(t: TryData): string {
  const { name: san, reply, mine, plan, stem } = t;
  if (plan) {
    if (plan.storm) {
      return mine
        ? rotateStem([`${san} storms their king, but ${reply} meets it.`, `${san}, throwing a pawn at their king, runs into ${reply}.`], stem)
        : rotateStem([`${san} stormed your king for them, but ${reply} meets it.`, `${san}, throwing a pawn at your king, ran into ${reply} for them.`], stem);
    }
    return mine
      ? rotateStem([`${san} goes straight at ${plan.aim}, but ${reply} meets it.`, `${san} to hit ${plan.aim} directly runs into ${reply}.`], stem)
      : rotateStem([`${san} went straight at ${plan.aim} for them, but ${reply} meets it.`, `${san} to hit ${plan.aim} directly ran into ${reply} for them.`], stem);
  }
  return mine
    ? rotateStem([`${san} looks natural, but ${reply} meets it.`, `${san} is the obvious try, but ${reply} is the answer.`, `${san} is tempting, but after ${reply} the idea goes flat.`], stem)
    : rotateStem([`${san} looked natural for them, but ${reply} meets it.`, `${san} was the obvious try for them, but ${reply} is the answer.`, `${san} was tempting for them, but after ${reply} the idea went flat.`], stem);
}

/** The reason, anchored on its own board: "After Rh1 …Qxh6, their queen on
 *  h6 attacks your rook on h1." — never said as if about the board on screen. */
export function renderTryReason(t: TryData): string | null {
  if (!t.why) return null;
  const why = t.why.trim();
  if (!t.whyPath) return why;
  // The reason's first word joins the clause; a move (SAN) keeps its case.
  const joined = /^(?:[KQRBN][a-h1-8x]|O-O)/.test(why) ? why : why.replace(/^[A-Z](?=[a-z'’])/, (w) => w.toLowerCase());
  // The path IS the reply the lead just named ("…f6 meets it. After …f6,
  // their pawn on f6 is aimed at …" said the move and its square three
  // times): no second anchor, and the piece the reply moved is "that pawn".
  if (t.whyPath.trim() === t.reply.trim()) {
    const to = /([a-h][1-8])(?:=[QRBN])?$/.exec(t.reply.replace(/[+#!?]+$/, ''))?.[1];
    const own = to ? new RegExp(`^(?:Their|Your) (\\w+) on ${to}\\b`).exec(why) : null;
    if (own) return `That ${own[1]}${why.slice(own[0].length)}`;
    return `Then ${joined}`;
  }
  return `After ${t.whyPath}, ${joined}`;
}

/** ONE COST: the line's mate, the material it hands over, or the result's
 *  shift — never two (a try that "hands them a pawn" and "gives back part of
 *  your edge" said one cost twice). The material is the concrete one, so it
 *  speaks before the band. Subject "It". */
function tryCost(t: TryData): string | null {
  if (t.mates) return t.mine ? 'It loses the game.' : 'It loses them the game.';
  // The material, unless the reason already says what the line wins.
  if (t.material && !(t.why && /\bwin/.test(t.why))) return `It hands ${t.mine ? 'them' : 'you'} ${t.material} in the line.`;
  return t.shift;
}

/** "It gives back part of your edge." → "it gives back part of your edge". */
const asClause = (sentence: string): string => sentence.trim().replace(/[.\s]+$/, '').replace(/^(It|After)\b/, (w) => w.toLowerCase());

/** One try, refuted: the lead names it ONCE, and after it the try is "it".
 *  Its why, then its ONE cost, said as the second half of the sentence before
 *  it — after the lead ("…Rf7 looks natural, but Nxb8 meets it: they win a
 *  rook for two pawns in the line"), after a why about the try ("It wins
 *  nothing: the trades leave the material level, and it gives back part of
 *  your edge"), or after a sentence about the reply, naming the try there
 *  ("…, and …Kh4 hands them a pawn in the line") — never a bare "It hands
 *  them a pawn", the same sentence on every try. */
export function renderTry(t: TryData): string {
  const lead = tryLead(t);
  const reason = renderTryReason(t);
  const name = (x: string): string => x.replace(/^It\b/, t.name).replace(/^After it\b/, `After ${t.name}`);
  const why = reason && t.replyFollow ? name(reason) : reason;
  const cost = tryCost(t);
  const sentences = [lead, t.replyFollow, why].filter((x): x is string => !!x);
  if (!cost) return sentences.join(' ');
  const last = sentences[sentences.length - 1];
  const strip = (x: string): string => x.trim().replace(/[.\s]+$/, '');
  let tail: string;
  if (last === lead) {
    tail = `${strip(lead)}: ${t.material && !t.mates && cost.startsWith('It hands') ? `${t.mine ? 'they' : 'you'} win ${t.material} in the line` : asClause(cost)}.`;
  } else {
    // "it" only where the sentence before is about the try itself.
    const onTry = last === why && !!reason && /^It\b/.test(reason) && !t.replyFollow;
    tail = `${strip(last)}, and ${onTry ? asClause(cost) : strip(name(cost)).replace(/^After\b/, 'after')}.`;
    // One "and" a sentence: a why that already runs on with one, or a long
    // one, keeps the cost its own sentence.
    // …and a cost that already has its own "and" ("achieves nothing, and
    // gives back …"), or a sentence that is another idea ("But your …Bxe4
    // stops it"), keeps the cost its own sentence.
    const lastSentence = last.split(/(?<=[.!?])\s+/).pop() ?? last;
    // A sentence about another piece or board ("After …f6, their f6 is aimed
    // at …") is another idea: the try's cost is its own sentence there.
    if (!onTry || lastSentence.split(/\s+/).length > 30 || /, and |— and /.test(lastSentence) || /, and /.test(cost) || /^But\b/.test(lastSentence)) tail = `${last} ${name(cost)}`;
  }
  return [...sentences.slice(0, -1), tail].join(' ');
}

/** Tries refuted for one reason (the decider grouped them): one sentence for
 *  the group, then the shared reason on its own board. */
export function renderTryGroup(sans: readonly string[], replies: readonly string[], shared: TryData): string {
  const two = sans.length === 2;
  // The shared reason is about every try in the group: where it names the
  // first try, it names "each" of them.
  const each = two ? 'either' : 'each';
  const why = shared.why ? shared.why.split(`…${shared.san}`).join(each).split(shared.san).join(each).replace(/^(either|each)\b/, (w) => cap(w)).replace(/^It\b/, cap(each)) : null;
  // No computed reason: the group says what the line costs, as one try does
  // ("they win a pawn in the line") — the grouping key holds it shared.
  const cost = !why && shared.material && !shared.mates ? ` ${cap(shared.mine ? 'they' : 'you')} win ${shared.material} in the line.` : '';
  return [`${andList([...sans])} ${two ? 'both' : 'all'} fail the same way: ${orList([...replies])} meets ${each}.${cost}`, renderTryReason({ ...shared, why })].filter(Boolean).join(' ');
}

// ── THE MOVE'S JOBS (board read: every job speaks) ──────────────────────────
// The decider groups the jobs of ONE move (one idea once, by claim); the
// renderer says the move once and its jobs after it: "You go Rg1+, which gives
// check. It also takes the open g-file, and it pins …". Never a repeated
// "You go Rg1+, which …" per job.

const JOB_LEAD = /^(?:You|They) (?:go|play) \S+?(?:, which | — it | — | ?: it |: )/;

/** The job's clause with its "You go X, which" lead taken off; null when the
 *  job is not said in that shape (it is then said on its own). */
export function jobClause(text: string): string | null {
  const m = JOB_LEAD.exec(text);
  return m ? text.slice(m[0].length).trim().replace(/[.\s]+$/, '') : null;
}

/** One move's jobs, decided and ordered by the decider: the first in full,
 *  the rest as "It also …". */
export function renderMoveJobs(texts: readonly string[]): string {
  const [first, ...rest] = texts;
  const clauses = rest.map(jobClause).filter((c): c is string => !!c);
  if (clauses.length === 0) return first;
  // One idea a sentence: each further job its own short sentence, never an
  // "and … and …" chain.
  return [first.trim().replace(/[.\s]*$/, '.'), ...clauses.map((c, k) => `${k === 0 ? 'It also' : 'And it'} ${c}.`)].join(' ');
}

/** A candidate weighed and set aside, ASKED as a question ("Qf5? Then …"):
 *  the line the reply opens, then what it shows (`deliberation`). */
export interface AskedTry {
  san: string;
  /** The line from the reply on, in words; null when there is none. */
  line: string | null;
  /** What the line shows; joined by a dash, or ", and" for a piece lost. */
  shows: string | null;
  join: 'dash' | 'and';
  /** No line and no loss: the move holds, only less precisely. */
  playable?: boolean;
}

export function renderAskedTry(t: AskedTry): string {
  if (t.playable) return `${t.san} is playable, but not as precise.`;
  const tail = t.shows ? t.shows.trim().replace(/[.\s]+$/, '') : null;
  if (!t.line) return `${t.san}? ${tail ? cap(tail) : ''}.`;
  return `${t.san}? Then ${t.line}${tail ? (t.join === 'and' ? `, and ${tail}` : ` — ${tail}`) : ''}.`;
}

/** A try that goes nowhere: the reply sends the piece straight back. */
export function renderReturnTry(name: string, reply: string, piece: string, from: string, stem: number): string {
  return rotateStem([
    `${name} is met by ${reply}, and the ${piece} goes back to ${from}.`,
    `${name} runs into ${reply}, and the ${piece} heads straight back to ${from}.`,
  ], stem);
}

/**
 * The verdict's "but": the tries it names, each WITH the why that rules it out.
 *
 * 🔒 A TRY IS NEVER NAMED WITHOUT ITS WHY (review walk of his own speedrun
 * game, 2026-12-02). This used to take names alone and promised in a comment
 * that each try's own line was "said right after" — a convention, and the walk
 * found it broken three times: "…Nxe3 fails.", "…Qa5+ fails.", with no line
 * following, because the tries' own facts are separate and the decider is free
 * to drop them. A move named and then dismissed teaches nothing; the whole
 * point of his shape is the choice AND why it falls short.
 *
 * So the why rides with the name here, and ONE try speaks its own refuting
 * sentence instead of its name alone.
 *
 * A GROUP KEEPS ITS SUMMARY AND NOTHING MORE. "c4, Qc5, Qe5 and Qb4 all fail"
 * is one idea; stringing all four refutations behind it ran to 150 words in a
 * single breath on a real board — the "calling out the pins and the batteries
 * was a bit much" failure (G4.5.1). Their whys are their own facts, ranked and
 * ordered by the decider, which is where a choice between four of them
 * belongs. `saidWhy` says which tries this sentence spoke the why of, so the
 * caller can keep the rest speaking.
 */
export function renderButLine(tries: ReadonlyArray<{ name: string; why: string | null }>, oneTarget: string | null, stem: number): { text: string; saidWhy: boolean } {
  if (tries.length === 1) {
    if (tries[0].why) return { text: closeSentence(tries[0].why), saidWhy: true };
    return { text: oneTarget ? `${tries[0].name}, going after ${oneTarget}, fails.` : `${tries[0].name} fails.`, saidWhy: false };
  }
  const names = tries.map((t) => t.name);
  const two = names.length === 2;
  return {
    text: oneTarget
      ? rotateStem([`Every direct try on ${oneTarget} fails: ${andList([...names])}.`, `${andList([...names])} ${two ? 'both go' : 'all go'} after ${oneTarget}, and ${two ? 'both' : 'all'} fail.`], stem)
      : `${andList([...names])} ${two ? 'both' : 'all'} fail.`,
    saidWhy: false,
  };
}

/** A sacrifice the student asked about (chat), judged on the best defence:
 *  the try's verdict with its why — what is given and what comes back. */
export interface SacrificeVerdict {
  cand: string;
  give: string;
  mateIn: number | null;
  /** The engine's judgement after the best defence. */
  judged: 'mates' | 'sound' | 'speculative' | 'unsound';
  /** The eval said in words, when there is one. */
  after: string | null;
  bestSan: string | null;
}

export function renderSacrificeVerdict(v: SacrificeVerdict): string {
  if (v.judged === 'mates') return `${v.cand} is a sound sacrifice — it forces mate in ${v.mateIn ?? ''}.`;
  if (v.judged === 'sound') return `${v.cand} is sound — you give up ${v.give}, but the compensation is real${v.after ? `: after the best defence ${v.after}` : ''}.`;
  if (v.judged === 'speculative') return `${v.cand} is speculative — after the best defence the attack doesn't quite cover ${v.give}${v.bestSan ? `. ${openSentence(v.bestSan)} keeps it simpler` : ''}.`;
  return `${v.cand} is unsound — the attack doesn't work: after the best defence you're just down ${v.give}${v.after ? ` (${v.after})` : ''}${v.bestSan ? `. Play ${v.bestSan} instead` : ''}.`;
}

/** The tempting move, affirmed then refuted with its one reason
 *  (`tacticalRead`): "You'd love to grab it with …, but it fails: …". */
export function renderTemptingTurn(move: string, appeal: string | null, because: string): string {
  const lead = appeal === null ? `You’d love to play ${move}` : `You’d love to ${appeal} with ${move}`;
  return `${lead}, but it fails: ${because}.`;
}

// ── WHAT A COSTLY MOVE ALLOWS (`costReason`) ───────────────────────────────

/** The allowed line as data: who it lets in, the line (SAN, "…" on a Black
 *  move), what it wins, whether it mates, whether the reads vouch for it. */
export interface AllowedData {
  whom: 'them' | 'you';
  sans: readonly string[];
  /** The line said in full (a mate line is short and is the proof). */
  lineWords: string;
  won: string | null;
  mate: boolean;
  /** The line ends in a mark that already says mate ("#"). */
  saysMate: boolean;
  trusted: boolean;
  /** REQUIRED: the method of a mating line its moves show (`mateMethod`), or
   *  null — the queen and rook taking turns to check, the ladder. */
  method: 'ladder' | null;
}

/** The move's predicate: ONE sentence with the move as its subject — the
 *  why (the blow) before the material, the line's KEY move said and the full
 *  line left to the board: "lets them play Bxd8, winning a queen for a
 *  bishop". A mate is said with its line. */
export function renderAllowedClause(a: AllowedData): string | null {
  if (a.sans.length === 0) return null;
  if (!a.trusted) return /x|\+|#/.test(a.sans[0]) ? `lets ${a.whom} play ${a.sans[0]}` : null;
  if (a.mate) {
    const mine = a.whom === 'you' ? 'your' : 'their';
    const how = a.method === 'ladder' ? `, with ${mine} queen and rook taking turns to check: the ladder mate, each check taking another line from the king` : '';
    return `walks into mate: ${a.lineWords}${a.saysMate ? '' : ", and it's mate"}${how}`;
  }
  return a.won ? `lets ${a.whom} play ${a.sans[0]}, winning ${a.won}` : null;
}

// ── THREATS AND "PREPARES" (family A1) ─────────────────────────────────────
// The threat computers (`moveThreat`, `latentDanger`, `computeMustDefend`,
// `detectNewThreat`, `describeThreatPrevention`) return what the threat is;
// the sentence is written here. "Threatens" is only ever said of a forcing
// follow-up: a mate, a material win, or a move `isForcingThreat` passes.

/** What a move threatens, read by `moveThreat`. */
export type MoveThreatData =
  | { kind: 'mate'; n: 2 | 3; lineWords: string }
  | { kind: 'win'; won: string; lineWords: string };

/** The move's predicate: "threatens mate in two: …" / "threatens to win the
 *  pawn on d5: …" — a mate or a material win is forcing by its own count. */
export function renderMoveThreat(t: MoveThreatData): string {
  return t.kind === 'mate'
    ? `threatens mate in ${t.n === 2 ? 'two' : 'three'}: ${t.lineWords}`
    : `threatens to win ${t.won}: ${t.lineWords}`;
}

/** A new one-move threat (`detectNewThreat`), from the student's seat. The
 *  threat move is forcing by `isForcingThreat` on its own board, else it is
 *  said as what the move prepares. */
export interface NewThreatData {
  mine: boolean;
  san: string;
  /** What the threat move does ("forks your king and rook"). */
  detail: string;
  /** How the student's answer meets it (their threat only). */
  answer: string | null;
  /** The board the threat move is played on, and the move (uci). */
  fen: string;
  uci: string;
  mate: boolean;
}

export function renderNewThreat(t: NewThreatData): string {
  const forcing = t.mate || isForcingThreat(t.fen, t.uci);
  if (t.mine) return forcing ? `You're now threatening ${t.san} — it ${t.detail}.` : `Your move prepares ${t.san} — it ${t.detail}.`;
  const lead = forcing ? `Careful — their move threatens ${t.san}: it ${t.detail}.` : `Their move prepares ${t.san}: it ${t.detail}.`;
  return t.answer ? `${lead} The answer: ${t.answer}.` : lead;
}

/** A piece the opponent attacks with more than it is guarded
 *  (`computeMustDefend`): the piece leads, the attacker after it. */
export interface MustDefendData {
  /** "their knight" (with its square when it can be taken: "their knight on
   *  f5"), or null when no single attacker is named. */
  attacker: string | null;
  /** "your rook on e1". */
  piece: string;
  undefended: boolean;
  /** The attacker can be taken without losing material. */
  takeable: boolean;
  /** Said already this game: "Still — …". */
  still: boolean;
  /** The student is clearly winning (the prophylaxis framing). */
  winning: boolean;
}

/** The hit alone — what a line's reason says (never the screen's standing). */
export function renderMustDefendHit(d: MustDefendData): string {
  const hit = `${d.attacker ?? 'they'} ${d.attacker ? 'attacks' : 'attack'} ${d.piece}${d.undefended ? ', and nothing defends it' : ''}${d.takeable ? ' — and you can take the attacker without losing material' : ''}`;
  return `${cap(hit)}.`;
}

export function renderMustDefend(d: MustDefendData): string {
  const hit = renderMustDefendHit(d);
  const low = continueSentence(hit);
  if (d.still) return `Still — ${low}`;
  return d.winning ? `You're on top, but watch the counterpunch: ${low}` : hit;
}

/** HOW A DEFENCE MEETS A THREAT (`describeThreatPrevention`), as data. */
export type ThreatAnswerData =
  | { how: 'escape'; defense: string; piece: string; capture: string | null }
  | { how: 'hit-guard'; defense: string; piece: string; square: string; sole: boolean }
  | { how: 'add-defender'; defense: string; square: string }
  | { how: 'step-off'; defense: string; piece: string }
  | { how: 'rules-out'; defense: string; threat: string };

export function renderThreatAnswer(a: ThreatAnswerData): string {
  switch (a.how) {
    case 'escape': return `${a.defense} gets the ${a.piece} out of the fire${a.capture ? `, ${a.capture} on the way` : ''}`;
    case 'hit-guard': return a.sole
      ? `${a.defense} meets it by hitting the ${a.piece} on ${a.square} — the piece holding the whole thing together`
      : `${a.defense} meets it by hitting the ${a.piece} on ${a.square}, one of the pieces backing it up`;
    case 'add-defender': return `${a.defense} meets it by adding a defender to ${a.square}, the square the threat needed`;
    case 'step-off': return `${a.defense} meets it by stepping the ${a.piece} off the forking alignment`;
    case 'rules-out': return `${a.defense} rules out ${a.threat} entirely`;
  }
}

/** A pin waiting on a line (`latentDanger`): the pieces named on the board
 *  it was read on, from the viewer's seat. */
export interface LatentPinData {
  /** The viewer owns the front piece: a danger ("heads up"), else a chance. */
  mine: boolean;
  front: string;
  frontName: string;
  back: string;
  enemy: string;
  line: string;
  /** The piece between, when the pin needs it to move first. */
  shield: { words: string; name: string } | null;
}

export function renderLatentPin(d: LatentPinData): string {
  if (d.shield) {
    return d.mine
      ? `heads up: ${d.enemy} looks through ${d.shield.words} at ${d.front} and your ${d.back} behind it — move the ${d.shield.name} and the ${d.frontName} is pinned.`
      : `${d.enemy} looks through ${d.shield.words} at ${d.front} and their ${d.back} behind it — once their ${d.shield.name} moves, the ${d.frontName} is pinned.`;
  }
  return d.mine
    ? `heads up: ${d.front} and your ${d.back} share that ${d.line} with ${d.enemy} — that ${d.line} is a pin.`
    : `${d.front} and their ${d.back} share that ${d.line} with ${d.enemy} — that ${d.line} is a pin to aim at.`;
}

/** A trade that would walk into a pin (`latentDanger`). */
export function renderTradePin(d: { tradeTo: string; front: string; enemy: string; back: string; line: string }): string {
  return `before you take on ${d.tradeTo}, look past the trade: ${d.front} would stand between ${d.enemy} and ${d.back}, all on one ${d.line} — a pin.`;
}

/** A quiet move with a follow-up (`quietThreat`, the board read): "threatens"
 *  only when the follow-up is forcing on the board it is played on. */
export function renderQuietThreat(q: { san: string; follow: string; mates: boolean; forcing: boolean;
  /** REQUIRED — the side that plays the quiet move: a Black move carries its
   *  "…" ("…Rab8 is quiet", Danya board read 2026-11-21 said "Rab8"). */
  mover: 'w' | 'b' }): string {
  const san = q.mover === 'b' && !q.san.startsWith('…') ? `…${q.san}` : q.san;
  return q.forcing
    ? `${san} is quiet, but it threatens ${q.follow}${q.mates ? ', with mate to follow' : ''} — they must answer that first.`
    : `${san} is quiet: it prepares ${q.follow}.`;
}

/** THE "WATCH FOR" LINE (Read this position): their likeliest reply to the
 *  best move, and the answer that refutes it — a try, so it is said as an
 *  "if": "After c7, watch for …Rd4: you play c8=Q — …". `because` is the
 *  refutation alone (`TemptingRefuted.because`). Rotated on the board. */
export function renderWatchFor(w: { best: string; reply: string; because: string;
  /** REQUIRED — the side that plays the best move: the reply is the other side's. */
  mover: 'w' | 'b'; key: number }): string {
  const best = w.mover === 'b' && !w.best.startsWith('…') ? `…${w.best}` : w.best;
  const reply = w.mover === 'w' && !w.reply.startsWith('…') ? `…${w.reply}` : w.reply;
  const because = w.because.replace(/\.$/, '');
  return rotateStem([
    `After ${best}, watch for ${reply}: ${because}.`,
    `Watch for ${reply} after ${best}: ${because}.`,
  ], w.key);
}

/** A move's one-move threat (`detectNewThreat` on the briefing): the
 *  participle and the predicate forms. */
export function renderAspectThreat(san: string, detail: string): { text: string; verb: string } {
  return { text: `threatening ${san} — ${detail}`, verb: `threatens ${san} — ${detail}` };
}

/** A mate threat used as a lever to win material (`mateThreatLever`). */
export function renderMateLever(t: { you: boolean; first: boolean; move: string; mate: string; won: string; stem: number }): string {
  const lead = t.first ? t.move : `In the best line, ${t.move}`;
  return t.you
    ? rotateStem([
      `${lead} threatens ${t.mate} mate. The mate is the lever, not the goal: while they stop it, you pick up material, and the line wins you ${t.won}.`,
      `Use the mate threat to win something: ${t.first ? t.move : `the line's ${t.move}`} threatens ${t.mate} mate, and stopping it costs them ${t.won}.`,
    ], t.stem)
    : rotateStem([
      `Their ${t.move} would threaten ${t.mate} mate. They don't need to mate you: stopping it costs you ${t.won} in the best line.`,
      `Watch for ${t.move}: it threatens ${t.mate} mate, and the price of stopping it is ${t.won}. A mate threat is how they turn pressure into material.`,
    ], t.stem);
}

/** A mate threat whose every defence costs something else (`practicalReads`). */
export function renderMateThreatTwoJobs(t: { mine: boolean; san: string; mateSq: string; trap: boolean }): string {
  if (t.mine) {
    const tail = t.trap ? 'whatever stops it leaves their queen with nowhere to go' : 'whatever stops it leaves a piece of theirs loose';
    return `${t.san} threatens mate on ${t.mateSq} — and ${tail}. One threat doing two jobs: don't hunt only the mate or only the material, line them up.`;
  }
  const tail = t.trap ? 'every defence leaves your queen short of squares' : 'every defence leaves a piece of yours loose';
  return `${t.san} threatens mate on ${t.mateSq}, and ${tail} — stop the mate first, then pick the defence that gives up the least.`;
}

// ── THE ATTACK QUESTIONS (`attackReads`) ────────────────────────────────────

/** The mating-square census: every check leaves the king one square. */
export function renderCheckCensus(t: { mine: boolean; king: string; flight: string; checks: number; stem: number }): string {
  const all = t.checks === 2 ? 'Both' : `All ${countWord(t.checks)}`;
  if (t.mine) {
    return rotateStem([
      `${all} of your checks leave their king on ${t.king} one square: ${t.flight}. That square is all that stands between your checks and mate.`,
      `Every check you have lets their king out the same way, to ${t.flight}. Take ${t.flight} away, and a check mates.`,
      `Count their king's squares: after any of your checks it has only ${t.flight}. That one square is the whole defence.`,
    ], t.stem);
  }
  return rotateStem([
    `${all} of their checks leave your king on ${t.king} one square: ${t.flight}. Keep ${t.flight} open, or a check mates.`,
    `Every check they have lets your king out the same way, to ${t.flight}. If ${t.flight} goes, a check is mate.`,
    `Your king's only answer to any of their checks is ${t.flight}. Guard that square before it is taken away.`,
  ], t.stem);
}

/** Which piece leads the attack, the follower, and the board's why. */
export function renderAttackLeader(t: {
  mine: boolean; names: boolean; leader: string; leaderSan: string; follower: string; followerSan: string;
  followerSquare: string; check: boolean; covers: boolean; clears: boolean; stem: number;
}): string {
  const L = PIECE_WORD[t.leader]; const F = PIECE_WORD[t.follower];
  const own = t.mine ? 'Your' : 'Their';
  const why = t.check ? `It comes with check, so there is no time to stop the ${F}.`
    : t.covers ? `It covers ${t.followerSquare}, the square the ${F} needs.`
      : `It clears the way for the ${F}.`;
  if (t.names) {
    return rotateStem([
      `${own} ${L} leads the attack: ${t.leaderSan} first, then the ${F} follows with ${t.followerSan}. ${why}`,
      `The ${L} goes in first with ${t.leaderSan}, and the ${F} joins with ${t.followerSan}. ${why}`,
    ], t.stem);
  }
  return rotateStem([
    `${own} ${L} should lead this attack, with the ${F} behind it. ${why}`,
    `The ${L} goes in first and the ${F} follows. ${why}`,
  ], t.stem);
}

/** A deflection (`deflection.ts`): the forcing move, the guard it pulls off
 *  its square, and what lands there. `now`: the side has the move on the
 *  board on screen (every answer loses); otherwise it is the side's threat
 *  (read handed the move), said as "would" — the other side moves first. */
export function renderDeflection(t: {
  mine: boolean; names: boolean; now: boolean; move: string; defender: string; from: string; target: string; square: string; follow: string; stem: number;
}): string {
  // The board fact, never the outcome word (the ledger's): the recapture
  // leaves the target without its guard, and the capture there comes next —
  // its SAN said once, with nothing after it that says the capture again.
  const D = PIECE_WORD[t.defender]; const T = PIECE_WORD[t.target];
  if (!t.now) {
    if (t.mine && !t.names) {
      return `Their ${D} on ${t.from} now has a second job: it guards the ${T} on ${t.square}. A forcing move of yours could pull it away.`;
    }
    if (t.mine) {
      return rotateStem([
        `Your move threatens ${t.move}: if their ${D} takes back, the ${T} on ${t.square} loses its guard, and ${t.follow} comes next.`,
        `Next you threaten ${t.move}, pulling their ${D} on ${t.from} away from guarding ${t.square}. That leaves the ${T} there for ${t.follow}.`,
      ], t.stem);
    }
    return rotateStem([
      `Watch their ${t.move}: if your ${D} takes back, your ${T} on ${t.square} loses its guard, and ${t.follow} comes next.`,
      `Your ${D} on ${t.from} is guarding the ${T} on ${t.square}. Their ${t.move} would pull it away, and ${t.follow} would follow.`,
    ], t.stem);
  }
  if (t.mine) {
    if (!t.names) {
      return rotateStem([
        `Their ${D} on ${t.from} is guarding the ${T} on ${t.square}. Give it something to take, and the ${T} loses its guard.`,
        `One job holds their ${T} on ${t.square}: the ${D} on ${t.from} guards it. Pull that ${D} away with a forcing move.`,
      ], t.stem);
    }
    return rotateStem([
      `${t.move} pulls their ${D} on ${t.from} away from guarding ${t.square}: once it takes back, the ${T} there has lost its guard, and ${t.follow} follows. Every answer loses material.`,
      `Their ${D} on ${t.from} guards the ${T} on ${t.square}. ${t.move} drags it away, and ${t.follow} follows. Every answer loses material.`,
    ], t.stem);
  }
  return rotateStem([
    `Their ${t.move} pulls your ${D} on ${t.from} away from guarding ${t.square}: if it takes back, your ${T} there loses its guard, and ${t.follow} follows. Every answer loses material.`,
    `Your ${D} on ${t.from} is guarding the ${T} on ${t.square}. Their ${t.move} pulls it away, and ${t.follow} follows. Every answer loses material.`,
  ], t.stem);
}

/** The defender's nearest piece is too far to arrive before the mate. */
export function renderDefenderArrival(t: { mine: boolean; king: string; piece: string; square: string; moves: number | null; mateIn: number; stem: number }): string {
  const P = PIECE_WORD[t.piece];
  const far = t.moves === null ? 'more than three moves' : `${countWord(t.moves)} moves`;
  const mate = `${countWord(t.mateIn)} moves`;
  if (t.mine) {
    return rotateStem([
      `Their ${P} on ${t.square} needs ${far} to help their king. Your mate takes ${mate}. It arrives too late.`,
      `Help for their king is too far away: the ${P} on ${t.square} needs ${far}, and the mate comes in ${mate}.`,
    ], t.stem);
  }
  return rotateStem([
    `Your ${P} on ${t.square} needs ${far} to reach your king. Their mate takes ${mate}. It cannot arrive in time.`,
    `Your king's help is too far away: the ${P} on ${t.square} needs ${far}, and their mate comes in ${mate}.`,
  ], t.stem);
}

// ── THE STANDING AND THE VERDICT (family A2) ───────────────────────────────

/** The band word for a step of the one ladder (`evalBand`), from the mover. */
export const STEP_WORD: Readonly<Record<number, string>> = { [-3]: 'losing', [-2]: 'clearly worse', [-1]: 'slightly worse', 0: 'level', 1: 'slightly better', 2: 'clearly better', 3: 'winning' };

export type PictureVerdictKind = 'works-now' | 'hard-to-finish' | 'no-direct-way' | 'tries-worsen' | 'plain';

/** The picture's verdict (`pictureVerdict` decides which), worded: the full
 *  line with its standing, the line for after the standing was said (never an
 *  orphan "And …"), and the verdict word. */
export function renderPictureVerdict(v: {
  kind: PictureVerdictKind; step: number; mine: boolean; works: string | null;
  butTries: ReadonlyArray<{ name: string; why: string | null }>; oneTarget: string | null; noCounterplay: boolean; stem: number;
}): { text: string; afterStanding: string; joined: string; word: string; saidTryWhy: boolean } {
  const lead = v.step === 0 ? "It's level" : `${v.mine ? "You're" : "They're"} ${STEP_WORD[v.step]}`;
  const them = v.mine ? 'them' : 'you';
  const but = renderButLine(v.butTries, v.oneTarget, v.stem);
  const butLine = but.text;
  const noCp = v.noCounterplay ? ` ${v.mine ? 'They have' : 'You have'} no counterplay, so there is time.` : '';
  const w = STEP_WORD[v.step];
  switch (v.kind) {
    case 'works-now': return {
      text: rotateStem([`${lead}, and the direct way works now: ${v.works}.`, `${lead}, and ${v.works} goes straight for it.`], v.stem),
      // Said without the standing, "goes straight for it" has no "it".
      afterStanding: `The direct way works now: ${v.works}.`,
      joined: `The direct way works now: ${v.works}.`,
      // IT SAYS NO TRY'S WHY: every form above is the lead alone — the tries
      // are not in it (they are their own ranked facts). Reporting `but`'s
      // answer here claimed `tempting:<uci>` for a sentence this fact never
      // speaks, so whenever a try's own fact ranked first the WHOLE verdict
      // was held `already-said` and its lead went with it — 3 of 4 lost
      // "the direct way works now" lines on the decision baseline's Colle.
      word: `${w}, and it works now`, saidTryWhy: false,
    };
    case 'hard-to-finish': {
      const first = rotateStem([`${lead}, but it is hard to finish ${them} off.`, `${lead}, but breaking through is another matter.`], v.stem);
      const after = rotateStem([`It is hard to finish ${them} off.`, 'Breaking through is another matter.'], v.stem);
      // Right after the standing it is the standing's "but" (the contrast is
      // the point: better, but hard to finish); said later, on its own.
      const joined = rotateStem([`But it is hard to finish ${them} off.`, 'But breaking through is another matter.'], v.stem);
      return { text: `${first} ${butLine}${noCp}`, afterStanding: `${after} ${butLine}${noCp}`, joined: `${joined} ${butLine}${noCp}`, word: `${w}, but hard to finish`, saidTryWhy: but.saidWhy };
    }
    case 'no-direct-way': {
      const first = rotateStem([`${lead}, and there is no direct way in.`, `${lead}, and the direct tries get nowhere.`], v.stem);
      const after = rotateStem(['There is no direct way in.', 'The direct tries get nowhere.'], v.stem);
      return { text: `${first} ${butLine}`, afterStanding: `${after} ${butLine}`, joined: `${after} ${butLine}`, word: 'level, with no direct way in', saidTryWhy: but.saidWhy };
    }
    case 'tries-worsen': return { text: `${lead}, and the active tries only make it worse. ${butLine}`, afterStanding: `The active tries only make it worse. ${butLine}`, joined: `The active tries only make it worse. ${butLine}`, word: `${w}, and the active tries make it worse`, saidTryWhy: but.saidWhy };
    case 'plain': return { text: `${lead}.`, afterStanding: '', joined: '', word: w, saidTryWhy: false };
  }
}

/** THE STANDING, with the board's reasons (`verdictWithReasons` computes them;
 *  `evalBand` the band): "You're slightly better — your pieces are …". A
 *  person names a square or two in a sentence: a second reason that would
 *  take it past two squares is its own sentence. A level board's two reasons
 *  pull opposite ways, weighed with "but". */
export function renderStanding(v: { band: string; side: 'better' | 'worse'; reasons: readonly string[]; level: boolean }): string {
  const verdict = v.band === 'level' ? 'roughly balanced' : `you're ${evalBandWords(v.band as EvalBand, v.side)}`;
  const V = openSentence(verdict);
  const why = v.reasons;
  if (why.length === 0) return `${V}.`;
  const squaresIn = (t: string): number => new Set(t.match(/\b[a-h][1-8]\b/g) ?? []).size;
  if (why.length > 1 && squaresIn(why.join(' ')) > 2) return `${V} — ${why[0]}. ${why.slice(1).map((w) => `${openSentence(w)}.`).join(' ')}`;
  return `${V} — ${why.join(v.level && why.length === 2 ? ', but ' : ', ')}.`;
}

/** THE STANDING'S EVIDENCE REASONS (2026-11-26) — the data each computer
 *  hands over, worded here once. Seat words come in already chosen: `own` is
 *  the side the reason favours ("your" / "their"), `foe` the other. */
export type StandingReasonData =
  | { kind: 'trapped'; foe: 'your' | 'their'; piece: string; square: string }
  | { kind: 'mating-net'; own: 'your' | 'their'; foe: 'your' | 'their'; king: string; attackers: number }
  | { kind: 'unstoppable-square'; own: 'your' | 'their'; foe: 'your' | 'their'; pawn: string; king: string }
  | { kind: 'unstoppable-line'; own: 'your' | 'their'; pawn: string; queens: boolean }
  | { kind: 'tempo'; foe: 'your' | 'their'; queen: string }
  | { kind: 'clamp'; own: 'your' | 'their'; foe: 'your' | 'their'; pawns: readonly string[]; wing: 'kingside' | 'queenside'; squares: number }
  | { kind: 'line-wins'; who: 'you' | 'they'; points: number }
  | { kind: 'even'; pawns: number; middlegame: boolean };

/** A standing reason as a clause after the verdict and as its own sentence. */
export function renderStandingReason(d: StandingReasonData): { clause: string; sentence: string } {
  const both = (clause: string, tail = ''): { clause: string; sentence: string } => ({ clause, sentence: `${openSentence(clause)}${tail}.` });
  switch (d.kind) {
    case 'trapped': return both(`${d.foe} ${d.piece} on ${d.square} is trapped: every square it has loses it`);
    case 'mating-net': return both(`${d.foe} king on ${d.king} has no square to step to, and ${countWord(d.attackers)} of ${d.own} pieces bear on it`);
    case 'unstoppable-square': return both(`${d.own} pawn on ${d.pawn} cannot be caught: ${d.foe} king on ${d.king} is outside its square`);
    case 'unstoppable-line': return both(`${d.own} passed pawn on ${d.pawn} goes through: the best line ${d.queens ? 'queens' : 'promotes'} it`);
    case 'tempo': return both(`${d.foe} queen on ${d.queen} can be hit with tempo`, ': it has to move again');
    case 'clamp': return both(`${d.own} pawns on ${andList([...d.pawns])} clamp ${d.foe} ${d.wing}, taking ${countWord(d.squares)} squares in front of ${d.foe} king`);
    case 'line-wins': {
      const g = d.points;
      const words = g === 1 ? 'a pawn' : g === 2 ? 'two pawns' : g <= 4 ? 'a piece' : g <= 7 ? "a rook's worth" : "a queen's worth";
      return both(`${d.who} win ${words} in the best line`);
    }
    case 'even': {
      const pawnWords = d.pawns === 0 ? 'no pawns left' : `${countWord(d.pawns)} pawn${d.pawns === 1 ? '' : 's'} each`;
      return both(d.middlegame ? `material is level, ${pawnWords}, and both kings keep their pawn cover` : `material is level, with ${pawnWords} and the same pieces`);
    }
  }
}

/** How a move moved the standing (student seat, cp swing); null when it
 *  barely moved. */
export function renderSwing(swing: number): string | null {
  if (Math.abs(swing) < 40) return null;
  return swing >= 150 ? 'It swung the game your way.'
    : swing >= 40 ? 'It nudged the balance your way.'
      : swing > -150 ? 'It gave a little ground.'
        : 'It let a real edge slip.';
}

// ── PIECES (family A3) ─────────────────────────────────────────────────────
// Praise of a piece is said only when the piece is SAFE on the board it is
// read on (`pieceIsSafe`) — the renderer checks it, so no computer can praise
// a hanging piece; a piece said with its work, never bare.

export type PieceReadData =
  | { kind: 'good'; fen: string; own: boolean; piece: string; square: string; work: string }
  | { kind: 'stranded'; own: boolean; piece: string; square: string; covered: readonly string[] }
  | { kind: 'bad'; own: boolean; piece: string; square: string; why: string };

export function renderPieceRead(d: PieceReadData): string | null {
  if (d.kind === 'good') {
    if (!pieceIsSafe(d.fen, d.square)) return null;
    return d.own ? `Your ${d.piece} on ${d.square} is your best-placed piece — ${d.work}.` : `Their ${d.piece} on ${d.square} is well placed — ${d.work}.`;
  }
  if (d.kind === 'stranded') {
    const where = d.covered.length > 2 ? 'every square it can go to is covered'
      : d.covered.length === 2 ? `${andList([...d.covered])} are both covered` : `${d.covered[0]} is covered`;
    return d.own
      ? `Your ${d.piece} on ${d.square} is stranded: ${where}, so it has no safe square — if it is attacked it has nowhere to go.`
      : `Their ${d.piece} on ${d.square} is stranded: ${where}, so it has no safe square — attack it and it has nowhere to go.`;
  }
  return d.own
    ? `Your ${d.piece} on ${d.square} is your problem piece, ${d.why}, so improving it is a plan in itself.`
    : `Their ${d.piece} on ${d.square} is their problem piece, ${d.why}, and keeping it bad is worth as much as winning a pawn.`;
}

// ── PLANS AND TARGETS (family A4: the picture's ledger, target, counterplay) ─

/** A ledger entry as words need it: the piece (null for a hole), its square,
 *  its traits, and the guards it is tied to. */
export interface LedgerEntryWords {
  piece: string | null;
  square: string;
  traits: readonly string[];
  tiedTo: ReadonlyArray<{ piece: string; square: string }> | null;
  /** The other side's pieces (not pawns) already hitting this weak unit (work-b29, OMpu #64). */
  hitBy?: ReadonlyArray<{ piece: string; square: string }>;
  /** A wing pawn whose loss leaves the other side two or more pawns up on that wing (v6b #101: b6 falls and White
   *  has three queenside pawns against one): the wing and the two counts after it falls. */
  fallsTo?: { wing: 'queenside' | 'kingside'; theirs: number; ours: number };
}

function assetWords(e: LedgerEntryWords): string {
  const name = `the ${e.piece ?? 'piece'} on ${e.square}`;
  if (e.traits.includes('passed')) return `the passed pawn on ${e.square}`;
  if (e.traits.includes('outpost')) return `${name}, on an outpost no pawn can kick`;
  if (e.traits.includes('open-file')) return `${name}, on a file free of its own pawns`;
  return name;
}

function weakWords(e: LedgerEntryWords): string {
  if (e.piece === null) return `the hole on ${e.square}`;
  const name = `the ${e.piece} on ${e.square}`;
  if (e.piece === 'king') return e.traits.includes('king-centre') ? 'the king, still in the centre' : 'the king, with an open file beside it';
  if (e.traits.includes('no-safe-square')) return `${name}, which has no safe square`;
  if (e.traits.includes('isolated')) return `the isolated pawn on ${e.square}`;
  if (e.traits.includes('backward')) return `the backward pawn on ${e.square}`;
  if (e.traits.includes('doubled')) return `the doubled pawn on ${e.square}`;
  // One guard is named with its square; more are named by piece (a sentence
  // names two squares at most — the voice rule; the board lights them).
  if (e.tiedTo) return `${name}, held only by ${e.tiedTo.length === 1 ? `the ${e.tiedTo[0].piece} on ${e.tiedTo[0].square}` : andList(e.tiedTo.map((x) => `the ${x.piece}`))}`;
  return name;
}

const countOf = countWord;

/** The ledger: each side's working pluses (a piece praised only when safe on
 *  the board), then the weak spot the other side can reach. One idea a
 *  sentence; the student's side first. */
export function renderLedger(l: { fen: string; key: number; sides: ReadonlyArray<{ mine: boolean; working: readonly LedgerEntryWords[]; weak: { count: number; worst: LedgerEntryWords } | null }> }): string | null {
  const out: string[] = [];
  for (const sd of l.sides) {
    // THE SAFE-PIECE RULE: a pawn or piece praised as working must be safe.
    const working = sd.working.filter((e) => e.piece === null || pieceIsSafe(l.fen, e.square));
    if (working.length > 0) {
      const list = andList(working.map(assetWords));
      out.push(sd.mine
        ? rotateStem([`On your side of the ledger: ${list}.`, `What is working for you: ${list}.`], l.key)
        : rotateStem([`On their side: ${list}.`, `What is working for them: ${list}.`], l.key));
    }
    if (sd.weak) {
      // work-b29 (OMpu #64): the piece already bothering the worst weak spot is named with it.
      const by = sd.weak.worst.hitBy ?? [];
      const hit = by.length && sd.weak.worst.piece !== 'king' && sd.weak.worst.piece !== null
        ? `, already hit by ${sd.mine ? 'their' : 'your'} ${andList(by.map((x) => `${x.piece} on ${x.square}`))}`
        : '';
      const worst = `${weakWords(sd.weak.worst)}${hit}`;
      const fl = sd.weak.worst.fallsTo;
      const falls = fl ? ` If that pawn is lost, ${sd.mine ? 'they have' : 'you have'} ${countOf(fl.theirs)} ${fl.wing} pawns against ${countOf(fl.ours) === 'zero' ? 'none' : countOf(fl.ours)}.` : '';
      if (sd.weak.count === 1) {
        out.push(sd.mine
          ? rotateStem([`They can get at your weak spot: ${worst}.`, `Your weak spot they can reach is ${worst}.`], l.key)
          : rotateStem([`You can get at their weak spot: ${worst}.`, `Their weak spot you can reach is ${worst}.`], l.key));
      } else {
        const n = countOf(sd.weak.count);
        out.push(sd.mine
          ? rotateStem([`They can get at ${n} of your weak spots. The worst is ${worst}.`, `${n} of your weak spots are in their reach. The worst is ${worst}.`], l.key)
          : rotateStem([`You can get at ${n} of their weak spots. The worst is ${worst}.`, `${n} of their weak spots are in your reach. The worst is ${worst}.`], l.key));
      }
      if (falls) out[out.length - 1] += falls;
    }
  }
  return out.length === 0 ? null : out.map(openSentence).join(' ');
}

/** The target, with the count that chose it. */
export function renderTarget(t: { mine: boolean; now: boolean; thing: string; shield: { king: string } | null; attackers: number; defenders: number; levers: boolean; stem: number }): string {
  const units = t.levers ? 'pieces and pawns' : 'pieces';
  const why = `${countOf(t.attackers)} ${t.mine ? `of your ${units}` : `of their ${units}`} can get at it, and ${t.defenders === 0 ? `nothing ${t.mine ? 'of theirs' : 'of yours'} can guard it` : `only ${countOf(t.defenders)} ${t.mine ? 'of theirs' : 'of yours'} can guard it`}`;
  const lead = t.now ? (t.mine ? 'The target is now' : 'Their target is now')
    : t.mine ? rotateStem(['The target is', 'Aim at'], t.stem) : rotateStem(['Their target is', 'They will aim at'], t.stem);
  // The pawn that is the last cover in front of a king: why it is the target.
  const shield = t.shield
    ? ` It is the only pawn in front of ${t.mine ? 'their' : 'your'} king on ${t.shield.king}, so it stands between ${t.mine ? 'your' : 'their'} pieces and the king.`
    : '';
  return `${lead} ${t.thing}: ${why}.${shield}`;
}

/** The plan's target: the piece that wins the race and its way there, then
 *  the count. */
export function renderPlanTarget(p: { mine: boolean; piece: string; thing: string; route: readonly string[]; at: string; horizon: number; attackers: number; pawnsToo: boolean; defenders: number; stem: number }): string {
  // The route is drawn on the board; the sentence names where it ends and
  // how far (a list of squares read aloud is a score sheet, the voice rule).
  // (How far is the count sentence's job: "In four moves …".)
  const owner = p.mine ? 'Your' : 'Their';
  const head = rotateStem([`${owner} ${p.piece} can get to ${p.at} and hit ${p.thing}.`, `${owner} ${p.piece} has a way to ${p.thing}: from ${p.at}.`], p.stem);
  const atk = `${countOf(p.attackers)} of ${p.mine ? 'your' : 'their'} ${p.pawnsToo ? 'pieces and pawns' : 'pieces'} ${p.attackers === 1 ? 'reaches' : 'reach'} it`;
  const guard = p.defenders === 0
    ? `${p.mine ? 'they have' : 'you have'} nothing that can guard it in time`
    : `${p.mine ? 'they' : 'you'} can only bring ${countOf(p.defenders)} to guard it`;
  return `${head} In ${countOf(p.horizon)} moves ${atk}, and ${guard}.`;
}

/** Several targets named by piece, their squares lit on the board — but
 *  when two would read the same ("your pawn and your pawn", 475Q 11.Bg5 …Qb6
 *  against d4 and b2), one owner and kind is said once with every square:
 *  "your pawns on d4 and b2". A name that is unique keeps its square off. */
function hitList(hits: readonly string[]): string {
  if (hits.length < 2) return andList([...hits]);
  const bare = hits.map((h) => h.replace(/ on [a-h][1-8]$/, ''));
  if (new Set(bare).size === bare.length) return andList(bare);
  const same = bare.every((b) => b === bare[0]);
  const sqOf = (h: string): string => (h.match(/ on ([a-h][1-8])$/) ?? ['', ''])[1];
  if (same && hits.every((h) => sqOf(h))) {
    const [owner, ...kind] = bare[0].split(' ');
    const plural = kind.join(' ').replace(/^(.*?)$/, (k) => (/s$/.test(k) ? k : `${k}s`));
    return `${owner} ${plural} on ${andList(hits.map(sqOf))}`;
  }
  // Mixed: a name said twice keeps its square, a unique one drops it.
  return andList(hits.map((h, k) => (bare.filter((b) => b === bare[k]).length > 1 ? h : bare[k])));
}

/** The counterplay — said alive or dead, its stopper named as its side's move. */
export function renderCounterplay(c: {
  mine: boolean; alive: boolean; piece: string; from: string; to: string; hits: readonly string[];
  brk: { named: string; takes: boolean } | null; whose: string;
  stopper: { who: 'your' | 'their'; named: string } | null; stem: number;
}): string {
  const owner = c.mine ? 'Your' : 'Their';
  // Two targets or more are named by piece: "from d8 it hits your queen on c8
  // and your rook on h1" read three squares in one sentence (humanSquares
  // gate, 2026-11-21). The board lights each target's square.
  const hit = hitList(c.hits);
  let head: string;
  if (c.brk && !c.brk.takes) head = rotateStem([`${owner} one resource is the pawn break ${c.brk.named}, hitting ${hit}.`, `${owner} counterplay is the push ${c.brk.named}, against ${hit}.`], c.stem);
  else if (c.brk) {
    const then = c.hits.length > 1 ? ` Then it hits ${andList(c.hits.slice(1))}.` : '';
    head = rotateStem([`${owner} one resource is the pawn break ${c.brk.named}, taking ${c.whose} pawn on ${c.to}.`, `${owner} counterplay is ${c.brk.named}: the pawn takes ${c.whose} pawn on ${c.to}.`], c.stem) + then;
  } else head = rotateStem([`${owner} ${c.piece} can come to ${c.to} and hit ${hit}.`, `${owner} resource is the ${c.piece}: from ${c.to} it hits ${hit}.`], c.stem);
  if (c.alive) return `${head} ${rotateStem(['It is coming: the best line plays it.', 'Nothing stops it in the best line.'], c.stem)}`;
  // A stopper that mates ends the game before the resource can count.
  return `${head} ${c.stopper ? (/#$/.test(c.stopper.named) ? `But ${c.stopper.who} ${c.stopper.named} mates first.` : `But ${c.stopper.who} ${c.stopper.named} stops it.`) : 'But the best line stops it.'}`;
}

// ── THE REPLY'S JOB (family A1: `replyJob` returns the job as data) ──────────

export type ReplyJobKind = 'recaptures' | 'steps-away' | 'guards' | 'blocks' | 'traps' | 'kicks' | 'contests' | 'counter' | 'heads-for';

/** What the reply does against a try, as data (`replyJob` reads it). */
export type ReplyJobData =
  | { kind: 'recaptures' } | { kind: 'steps-away' }
  | { kind: 'guards'; what: string; king: boolean }
  | { kind: 'blocks'; own: 'your' | 'their'; piece: string; what: string }
  | { kind: 'traps'; piece: string } | { kind: 'kicks'; piece: string }
  | { kind: 'contests'; line: string }
  | { kind: 'counter'; hit: string | null; mate: boolean; inReturn: boolean }
  | { kind: 'heads-for'; to: string; hit: string };

function replyJobClauses(j: ReplyJobData): string[] {
  switch (j.kind) {
    case 'recaptures': return ['simply takes back.', 'just recaptures.'];
    case 'steps-away': return ['steps out of the attack.', 'simply gets out of the way.'];
    case 'guards': return j.king ? [`holds ${j.what}.`, `defends ${j.what}.`] : [`guards ${j.what}.`, `covers ${j.what}.`];
    case 'blocks': return [`blocks ${j.own} ${j.piece}'s line to ${j.what}.`, `cuts ${j.own} ${j.piece} off from ${j.what}.`];
    case 'traps': return [`traps ${j.piece}: it has no safe square.`, `leaves ${j.piece} with nowhere to go.`];
    case 'kicks': return [`kicks ${j.piece} away.`, `hits ${j.piece} and sends it packing.`];
    case 'contests': return [`covers the ${j.line}.`, `contests the ${j.line}.`];
    case 'counter':
      if (j.mate) return j.inReturn ? ['threatens mate in return.', 'hits back with a mate threat.'] : ['threatens mate.', 'sets up a mate threat.'];
      return j.inReturn ? [`hits ${j.hit} in return.`, `counters by attacking ${j.hit}.`] : [`attacks ${j.hit}.`, `goes after ${j.hit}.`];
    case 'heads-for': return [`heads for ${j.to}, where it hits ${j.hit}.`, `is on its way to ${j.to}, to hit ${j.hit} from there.`];
  }
}

/** The reply's job: named by its move ("…Qd7 guards your pawn on b5."), and
 *  for a sentence that follows one naming the reply, by its piece ("The
 *  queen guards …"). */
export function renderReplyJob(j: ReplyJobData, reply: string, piece: string, stem: number): { text: string; follow: string } {
  const clause = rotateStem(replyJobClauses(j), stem);
  return { text: `${reply} ${clause}`, follow: `The ${piece} ${clause}` };
}

// ── THE ALARM, THE URGENCY AND THE CHECKS (family A1/A5) ────────────────────

/** Their threat that does not have to be met yet (`falseAlarm`): the
 *  question first, then the board's answer. */
export function renderFalseAlarm(a: { threat: string; detail: string; first: string; answer: { san: string; after: boolean } | null }): string {
  const tail = a.answer ? (a.answer.after ? `, and after ${a.threat}, ${a.answer.san} answers it` : `, and if they go ahead with ${a.threat}, ${a.answer.san} answers it`) : '';
  return `Their move threatens ${a.threat} — it ${a.detail}. Do you have to react? No — ${a.first} comes first${tail}.`;
}

/** What comes before any plan (`boardUrgency`), one part a sentence. */
export type UrgencyPart =
  | { kind: 'mate'; mates: readonly string[] }
  | { kind: 'win'; piece: string; square: string }
  | { kind: 'take-attacker'; piece: string; square: string; hits: string }
  | { kind: 'save'; named: string }
  | { kind: 'promotion'; from: string; to: string };

export function renderUrgency(u: UrgencyPart): string {
  switch (u.kind) {
    case 'mate': return `They threaten mate: ${orList([...u.mates])} ${u.mates.length === 1 ? 'is' : 'would be'} mate if you let it — stop that first.`;
    case 'win': return `First, you can take their ${u.piece} on ${u.square} — that comes before anything else.`;
    case 'take-attacker': return `First, take their ${u.piece} on ${u.square} — it attacks your ${u.hits}.`;
    case 'save': return `First, your ${u.named} can be taken — that comes before any plan.`;
    case 'promotion': return `Their pawn on ${u.from} is one step from promoting on ${u.to}.`;
  }
}

/** The defender's checks, run out (`checkRun`): the first check and how the
 *  run ends — the king walks out, or a piece blocks — never a score sheet. */
export function renderCheckRun(c: {
  piece: string; first: string; kingReply: string | null; checks: number; lastSq: string; answer: string;
  ends: 'king-walks' | 'takes' | 'blocks'; kingWalks: boolean; then: string | null; promo: string | null;
}): string {
  const ends = c.ends === 'king-walks' ? `your king walks out to ${c.lastSq}` : c.ends === 'takes' ? `you take with ${c.answer}` : `you block with ${c.answer}`;
  const run = c.checks <= 1
    ? `Their ${c.piece} checks with ${c.first}, and ${ends}.`
    : c.kingWalks
      ? `Their ${c.piece} starts checking with ${c.first}. Your king answers with ${c.kingReply ?? ''} and keeps walking — after ${c.checks} checks it is out on ${c.lastSq}.`
      : `Their ${c.piece} starts checking with ${c.first}. After ${c.checks} checks, ${ends} and the checks run out.`;
  return `${run}${c.then ? ` Then they play ${c.then}.` : ''}${c.promo ? ` ${c.promo}` : ''}`;
}

/** Checks that only repeat the position (`endgameVerdict`). */
export function renderChecksRepeat(seq: string, mine: boolean): string {
  return mine
    ? `Checking gets you nowhere here: ${seq} is the same position again. You need a new idea, not another check.`
    : `Their checks go round in circles: ${seq} is the same position again. They need a new idea to make progress.`;
}

// ── HOW A TRY LOSES MATERIAL (`tryLossMechanism`: whyItFailed's kinds) ──────

export type TryLoss =
  | { kind: 'lands-en-prise'; piece: string; taker: string }
  | { kind: 'guard-left'; piece: string; taker: string; lastGuard: boolean }
  | { kind: 'held'; square: string; taker: string }
  | { kind: 'left-hanging'; piece: string; taker: string };

/** The why of a try's material loss, the try as "It": what it puts where, or
 *  what it leaves. */
export function renderTryLoss(d: TryLoss): string {
  switch (d.kind) {
    case 'lands-en-prise': return `It puts ${d.piece} where ${d.taker} takes it.`;
    case 'guard-left': return d.lastGuard ? `It takes the last guard off ${d.piece}, and ${d.taker} takes it.` : `It loosens the guard on ${d.piece}, and ${d.taker} wins it.`;
    case 'held': return `It takes on ${d.square}, but ${d.taker} takes back.`;
    case 'left-hanging': return `It does nothing for ${d.piece}, which ${d.taker} still takes.`;
  }
}

/** WHAT THE TEMPTING MOVE IS COUNTING ON, as the lead of its refutation
 *  (`temptingHope.countingOn`): "Bxd1 is counting on Kxd1, but it fails". */
export function renderCountingOnLead(trySan: string, hoped: string, mine: boolean, stem: number): string {
  return mine
    ? rotateStem([`${trySan} is counting on ${hoped}, but it fails`, `${trySan} hopes for ${hoped}, but it doesn't work`], stem)
    : rotateStem([`${trySan} was counting on ${hoped} for them, but it fails`, `With ${trySan} they hoped for ${hoped}, but it doesn't work`], stem);
}

/** WHY THE REFUTATION IS EASY TO MISS (`temptingHope.easyToMiss`), the
 *  refuting move named. */
export function renderEasyToMiss(shape: 'quiet' | 'retreat', refutation: string, stem: number): string {
  return shape === 'quiet'
    ? rotateStem([`${refutation} is easy to miss: it's a quiet move, not a capture or a check.`, `${refutation} is the move that's easy to overlook, because it takes nothing and gives no check.`], stem)
    : rotateStem([`${refutation} is easy to miss, because it's a move backward.`, `${refutation} is easy to overlook: the piece steps back instead of forward.`], stem);
}

/** WHY THE PLAN'S AIM IS A TARGET (David 2026-11-19: "why does it want to be
 *  on that line?"), from the planner's seat: the pawn's weakness, then the
 *  count — said only when more pieces hit it than guard it AND the exchange
 *  there wins it (three rooks against a knight a pawn guards win nothing).
 *  Leading space included; empty when there is nothing to say. */
export function renderAimWhy(w: { weak: 'isolated' | 'backward' | 'doubled' | 'no-pawn-guard' | null; hits: number; guards: number; wins: boolean } | null, whose: 'your' | 'their'): string {
  if (!w) return '';
  const weak = w.weak === 'isolated' ? ' It is isolated, so no pawn can ever guard it.'
    : w.weak === 'backward' ? ' It is backward: the pawns beside it have moved on and can no longer guard it.'
      : w.weak === 'doubled' ? ' It is a doubled pawn, and the pawn in front of it cannot guard it.'
        : w.weak === 'no-pawn-guard' ? ' No pawn guards it, so only pieces can.' : '';
  const theirs = whose === 'your' ? 'theirs' : 'yours';
  const count = w.hits > w.guards && w.wins
    ? ` ${openSentence(countOf(w.hits))} of ${whose} pieces hit it, and only ${countOf(w.guards)} of ${theirs} guard${w.guards === 1 ? 's' : ''} it.`
    : '';
  return `${weak}${count}`;
}

/** THE PLAN WITHOUT ITS MOVES — Learn's held form (LEARN NAMES NO MOVE
 *  UNASKED, carve-out 4): the piece and what it aims at, never the road, so
 *  the student still finds the moves. Null with nothing to point at. */
export function renderPlanHeld(h: { piece: string | null; from: string | null; aim: string | null; aimPiece: string | null; why: string }): string | null {
  const target = h.aim ? (h.aimPiece ? `their ${h.aimPiece} on ${h.aim}` : `${h.aim}, next to their king`) : null;
  if (h.piece && h.from) return `Your ${h.piece} on ${h.from} has a better square${target ? `, one aimed at ${target}` : ''}.${h.why}`;
  if (!target) return null;
  return `Your pieces have a target: ${target}.${h.why}`;
}

/** ONE MOVE HEAD A TURN (prod Review 2026-11-21: "fxe5 is a pawn break … You
 *  played fxe5 — it stops …Bb4", "You played Qe2+ — it stops …c5 … Your Qe2+
 *  takes the open e-file"): the move is named once a turn; a later sentence
 *  that leads with it again says "it". Only a sentence HEAD — a move named
 *  inside a sentence ("Bxb7+ was stronger than …") keeps its name. */
export function oneMoveHead(text: string, san: string | undefined): string {
  if (!san) return text;
  const bare = san.replace(/^…/, '').replace(/[+#!?]+$/, '');
  if (bare.length < 2) return text;
  const esc = bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const move = `…?${esc}[+#]?`;
  const heads: Array<[RegExp, string]> = [
    [new RegExp(`^(?:You|They) (?:played|play|went for|go) ${move}(?: — it |, which | — |: it )`), 'It also '],
    [new RegExp(`^(?:Your|Their) ${move} `), 'It '],
    [new RegExp(`^${move}(?=:? )(?::)? `), 'It '],
    // "You play axb5: once they take back…" after axb5 was named: the head
    // goes, the rest stands ("Once they take back…").
    [new RegExp(`^(?:You|They) (?:played|play|went for|go) ${move}: `), ''],
    // "exd5, not Qxd5, which would…" after exd5 was named: "Not Qxd5, …".
    [new RegExp(`^${move}, not `), 'Not '],
  ];
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z…a-h])/);
  let named = false;
  return sentences.map((s) => {
    const headed = heads.find(([re]) => re.test(s));
    if (!headed) {
      if (new RegExp(`(?:^|[\\s(])${move}(?=[\\s,.:;—)]|$)`).test(s)) named = true;
      return s;
    }
    if (!named) { named = true; return s; }
    const [re, it] = headed;
    const out = s.replace(re, it);
    return it === '' ? openSentence(out) : out;
  }).join(' ');
}

/** THE GAME LEFT THE ASKED LINE, AND IT HURT (`openingDetectionService.
 *  askedLineLeft`): said once, with what the line's move does that the
 *  student's does not. The student's own move is never named ("your move");
 *  `job` is the book move's job ("it keeps their knight off b5"), `left` what
 *  the student's move left undone. Rotated on the departure ply. */
export function renderAskedLineLeft(d: { name: string; book: string; job: string; left: string | null; moveNumber: number; ply: number }): string {
  const job = d.job.replace(/ — /g, ': ').replace(/^it /, '');
  const left = d.left ? ` Your move ${d.left}.` : '';
  return rotateStem([
    `Your move leaves the ${d.name} on move ${d.moveNumber}, and it costs you. The line plays ${d.book} there: it ${job}.${left}`,
    `Leaving the ${d.name} on move ${d.moveNumber} costs you here. Its move was ${d.book}, which ${job}.${left}`,
  ], d.ply);
}

/** What a plan's break is for: the pawn it hits ("The break goes at your
 *  pawn on c4."). `owner` is the side the break hits, from the student's seat. */
export function renderBreakHits(owner: 'your' | 'their', square: string): string {
  return `The break goes at ${owner} pawn on ${square}.`;
}

/** A count said in words, only where the attackers outnumber the guards
 *  ("two attack it and only one guards it"). */
export function renderTally(atk: number, def: number): string {
  const a = `${countWord(atk)} ${atk === 1 ? 'attacks' : 'attack'} it`;
  return def === 0 ? `${a} and nothing guards it` : `${a} and only ${countWord(def)} ${def === 1 ? 'guards' : 'guard'} it`;
}

/** WHAT A LINE ENDS IN — the net round a king, or the siege the line produces
 *  (`lineEnds`). Anchored with "After that line": the claim is about a board
 *  the student is not looking at, so the sentence says so before it says
 *  anything else (the board-stamp rule's `line` relation → "after …").
 *
 *  The MATE is a THREAT, not a move on offer: `matingNet` reads it through
 *  `mateThreatsAgainst` (the mate the attacker has if handed the move), and at
 *  the net's board it is usually the DEFENDER's turn — a first wording said
 *  "and Qb2 mates" on a board where Qb2 was not black's to play, and the
 *  measure's own board check caught it. The student's own mate is never named
 *  (theirs to find, the withholding rule). */
export function renderLineEnd(r: {
  kind: 'net' | 'siege';
  mine: boolean;
  king: string;
  net?: { by: readonly string[]; pieces: number; flights: number; mate: string };
  said?: string;
}): string | null {
  if (r.kind === 'siege') {
    return r.said ? `After that line, ${continueSentence(r.said)}` : null;
  }
  const n = r.net;
  if (!n) return null;
  const king = `${r.mine ? 'their' : 'your'} king on ${r.king}`;
  const owner = r.mine ? 'your' : 'their';
  // "the two knights make a mating net" is his own wording for one kind doing
  // it; several kinds are listed.
  const kinds = [...new Set(n.by)].map((k) => PIECE_NAMES[k] ?? 'piece');
  const by = kinds.length === 1
    ? (n.by.length > 1 ? `${owner} ${countWord(n.by.length)} ${kinds[0]}s` : `${owner} ${kinds[0]}`)
    : andList(kinds.map((k) => `${owner} ${k}`));
  const boxed = n.flights === 0
    ? 'its own pieces box it in'
    : `${by} ${n.pieces === 1 ? 'covers' : 'cover'} every square it could run to`;
  const close = r.mine ? 'mate is one move away' : `they threaten ${n.mate}, checkmate`;
  return `After that line ${king} is in a mating net — ${boxed}, and ${close}.`;
}

/** THE HABIT FOR A WON GAME (`methodBeat` rule 1c) — the one habit earned by
 *  the POSITION rather than by an error: with a piece or more in hand and a
 *  flashy try on the board, the routine is the simple material-winning move.
 *  Worded here because one renderer writes every teaching sentence; the beat
 *  chooses WHEN it is said, this chooses the words. `stem` rotates them. */
export function renderConvertHabit(stem: number): string {
  return rotateStem([
    'The habit for a won game: simplest wins. Take the material, bring every piece in, and let the flashy line go.',
    'With this much in hand, do not hunt for the brilliancy. Look for the material-winning move first — mate comes on its own once everything is in.',
    'Routine for positions like this: pick the move that wins something and keeps it simple.',
  ], stem);
}

/** THE SAME READ AS ONE CLAUSE — a try's "why" (`weighedMoves`'s mechanism
 *  chain, where a line that loses nothing material had no mechanism at all and
 *  the try was dropped as `no-reason`). The full form is three sentences; a why
 *  is one clause, so the siege is worded from its counts rather than from the
 *  measured reader's own prose. Reads as "…Bxb4, but it ends with …". */
export function renderLineEndClause(r: {
  kind: 'net' | 'siege';
  mine: boolean;
  king: string;
  siege?: { attackers: number; coming: number; defenders: number };
}): string | null {
  // The subject is "It" and the clause is a sentence — the try renderer's own
  // convention (`renderTry` strips the period and joins, and names the try by
  // replacing a leading "It"). A first version returned a bare lowercase
  // clause and the result ran straight into it: "…defending it Nxe4 throws
  // the win." And the OWNERS are said: "three pieces on your king" never says
  // whose three, which is the ambiguity the we/our ban exists to stop.
  const kingOwn = r.mine ? 'their' : 'your';
  const atkOwn = r.mine ? 'your' : 'their';
  const defOwn = r.mine ? 'theirs' : 'yours';
  if (r.kind === 'net') return `It ends with ${kingOwn} king on ${r.king} in a mating net.`;
  const s = r.siege;
  if (!s) return null;
  const force = s.attackers + s.coming;
  const atk = `${countWord(force)} of ${atkOwn} pieces`;
  const guard = s.defenders === 0
    ? `nothing of ${defOwn} defending it`
    : `only ${countWord(s.defenders)} of ${defOwn} defending it`;
  return `It ends with ${atk} aimed at ${kingOwn} king on ${r.king}, and ${guard}.`;
}

/** ONE MOVE ANSWERS A THREAT THE OTHER IGNORES — the fifth thing that can
 *  separate two moves of the same worth (`moveDifference`). His own shape, and
 *  his own words for it: "…Nb6 instead does two jobs: guards b7 and steps the
 *  knight to safety." Measured on his game: four of the five notes where he
 *  teaches an alternative said nothing, and this is the board fact behind the
 *  commonest of them — the four dimensions that existed (a piece kept guarded,
 *  a rook's file opened, pawns kept whole, a piece with more squares) cannot
 *  see it, and the guarded one excludes it by design, since it skips the square
 *  a move comes FROM and stepping the attacked piece off is the answer. */
export function renderAnswersThreats(a: {
  /** The move that answers, as it is said ("…Nb6"). */
  favours: string;
  /** The move that does not. */
  other: string;
  /** What it answers: the piece, its square, and whether the move moved it. */
  answered: ReadonlyArray<{ piece: string; square: string; moved: boolean }>;
  /** 🔴 THE MOVE GIVES CHECK, so nothing else of theirs has the time — and
   *  that is NOT a guard. Measured on his board 24: "…Bxd2+ guards your knight
   *  on c6" was false, the knight is simply not takeable while they are
   *  answering a check. The must-defend read gives the opponent the move, so a
   *  check empties it wholesale; the mechanism has to say so. */
  check: boolean;
  own: 'your' | 'their';
}): { text: string; held: string; heardOther: string } | null {
  if (a.answered.length === 0) return null;
  if (a.check) {
    const one = a.answered.length === 1;
    const what = one ? `${a.own} ${a.answered[0].piece} on ${a.answered[0].square}` : andList(a.answered.map((x) => `${a.own} ${x.piece} on ${x.square}`));
    return {
      text: `${a.favours} comes with check, so they have no time for ${what}, and ${a.other} leaves ${one ? 'it' : 'them'} hanging.`,
      held: `one of them comes with check, so there is no time for ${what}.`,
      heardOther: `the other comes with check, so there is no time for ${what}.`,
    };
  }
  const said = a.answered.map((x) => (x.moved
    ? `steps ${a.own} ${x.piece} off ${x.square}`
    : `guards ${a.own} ${x.piece} on ${x.square}`));
  // "does two jobs" is his wording, and it is only true of two.
  const jobs = said.length > 1 ? `does ${countWord(said.length)} jobs: it ${andList(said)}` : said[0];
  const them = a.answered.length === 1 ? 'it' : 'them';
  return {
    text: `${a.favours} ${jobs}, and ${a.other} leaves ${them} hanging.`,
    held: `one of them ${jobs}, and the other leaves ${them} hanging.`,
    heardOther: `the other ${jobs}, and yours leaves ${them} hanging.`,
  };
}

/** THE FORK A MOVE WALKED INTO (`whyItFailed` walks-into-fork): their piece
 *  lands on `square` and hits every target at once. */
export function renderWalkedIntoFork(f: { forker: string; square: string; targets: readonly string[] }): string {
  const list = f.targets.length > 1 ? `${f.targets.slice(0, -1).join(', ')} and ${f.targets[f.targets.length - 1]}` : f.targets[0];
  return `That let their ${f.forker} in on ${f.square}, where it hits ${list} at once.`;
}

// ══ THE MISTAKE LESSON (WO-LEARN-MISTAKES-ONLY) ═══════════════════════════
// The phrasing tables and the slot renderer for `mistakeLesson` (selection,
// record gate, silent_why and the audit row live there). Every stem: 5
// phrasings, ≤14 words, no move, rotated on the board (mistakeLesson.test).
// Written in the MOVER's voice; `seatWords` turns it for the other seat.

export type LessonSlot = 'lesson' | 'consequence' | 'better' | 'repair' | 'habit';
export const LESSON_SLOTS: readonly LessonSlot[] = ['lesson', 'consequence', 'better', 'repair', 'habit'];

/** The fields a stem may name — each read from a computed value (`fillsFor`). */
export type FillKey =
  | 'piece' | 'sq'           // the piece the move moved, where it stands now
  | 'tPiece' | 'target'      // the piece the mechanism is about (failedSquares[0] / lostSquare)
  | 'opPiece' | 'opSq'       // the piece that refutes it (failedSquares[1]: guard, taker, attacker)
  | 'king'                   // the mover's king
  | 'checkPiece' | 'checkSq' // their first check in the reply line (mover's seat only)
  | 'what'                   // the material the line wins, in words
  | 'motif'                  // the tactic, with its article ("a fork")
  | 'colour' | 'pawn' | 'n' | 'file'
  | 'down'                   // a deficit in pawns, in words (compensation)
  | 'cap'                    // the piece the better move takes
  | 'a' | 'b'                // a fork's two targets
  | 'theirMove'              // their reply once played, in words
  | 'gives' | 'victim'       // the good decision's fields
  | 'answer'                 // how an empty check was met
  | 'trapped';               // the better move traps their queen (a flag)

export interface SlotRecipe {
  /** Every field the stems name; one missing → the slot is silent. */
  needs: readonly FillKey[];
  stems: readonly string[];
}

export interface LessonRecipe {
  lesson: SlotRecipe | null;
  consequence: SlotRecipe | null;
  habit: SlotRecipe | null;
  /** The habit family the AMBER clause comes from. */
  family: HabitFamily;
  /** The repair states this cause leaves, tried before the ledger's own. */
  repairs: readonly RepairState[];
}

export const S = (needs: readonly FillKey[], stems: readonly string[]): SlotRecipe => ({ needs, stems });

// ── the habit families (AMBER: one short clause) ───────────────────────────
/** The slot fields a mistake stem may name (filled by `mistakeLesson.fillsFor`). */
export type Fills = Partial<Record<FillKey, string>>;

export type HabitFamily = 'checks' | 'captures' | 'loose' | 'tactics' | 'threats' | 'structure' | 'endgame' | 'tempo' | 'plan';
export const HABIT_SHORT: Record<HabitFamily, readonly string[]> = {
  checks: ['Checks first.', 'Look at their checks.', 'Count the checks first.', 'Their checks, every move.', 'First, every check they have.'],
  captures: ['Count who takes back.', 'Recaptures first.', 'Count the recapture.', 'Who takes back?', 'Count the trade first.'],
  loose: ['Check for loose pieces.', 'Anything loose?', 'Guard where it lands.', 'Look for loose pieces.', 'Is it guarded there?'],
  tactics: ['Look for their tactic.', 'Watch for the trick.', 'What can they hit at once?', 'Check two-piece hits.', 'Scan for their shot.'],
  threats: ['What does their move threaten?', 'Read their last move.', 'Threats first.', 'Ask what they attack.', 'Answer their threat first.'],
  structure: ['Mind the pawns left behind.', 'Look at the pawns after.', 'Pawns decide the long game.', 'Check what the trade leaves.', 'Watch the structure.'],
  endgame: ['Rule first, then moves.', 'Play the ending by its rule.', 'Method before calculation.', 'Know the ending\'s rule.', 'Endings: method first.'],
  tempo: ['Make every move count.', 'Does it force anything?', 'No moves they can ignore.', 'Every move needs a job.', 'Ask what it makes them do.'],
  plan: ['Ask what the position wants.', 'Improve your worst piece.', 'Find the plan first.', 'What does each piece need?', 'Look for the plan.'],
};

// ── the repair states (the plan to live with what the mistake left) ────────
export type RepairState =
  | 'colour-conceded' | 'colour-won'
  | 'weak-pawn' | 'weak-pawn-theirs'
  | 'passer-against' | 'passer-mine'
  | 'down-queen' | 'down-piece-middlegame' | 'down-piece-endgame' | 'down-exchange' | 'down-pawn-middlegame' | 'down-pawn-endgame'
  | 'up-material'
  | 'king-exposed'
  | 'initiative-lost' | 'initiative-won'
  | 'technique-key-square' | 'technique-opposition' | 'technique-rook'
  | 'leave-a-square'
  | 'attack-their-king'
  | 'down-material-queens-off'
  // THE BOARD STATES (2026-11-26, the recovery checks round): what to do
  // after a mistake when the board — not the material — is the problem.
  | 'king-in-centre' | 'behind-in-development' | 'piece-trapped' | 'pinned-piece' | 'pawn-lever' | 'loose-pieces'
  // The file the mistake opened (round 2): a rook belongs there.
  | 'file-opened'
  // The plan computer's plan, when no state above applies (`planRepair`).
  | 'plan';

export interface RepairRecipe {
  needs: readonly FillKey[];
  stems: readonly string[];
  /** Sources the principle rests on (recovery/<state>.md). */
  sources: readonly string[];
}

/** Every repair, worded to the STUDENT (never swapped). The check that it
 *  applies on this board is `repairApplies`. */
export const REPAIRS: Record<RepairState, RepairRecipe> = {
  // Worded by the plan computer (`structurePlanWords`); never rendered from here.
  plan: { needs: [], stems: [], sources: ['concept:pos-activity', 'https://en.wikipedia.org/wiki/Chess_strategy'] },
  'king-in-centre': {
    needs: ['target'],
    stems: [
      'Your king on {target} is still in the middle: tuck it away first.',
      'Get your king off {target} and castled before the lines open.',
      'The king on {target} is your first worry: castle it to safety.',
      'With your king still on {target}, safety comes first: castle soon.',
      'Bring the king on {target} to safety before you go after anything.',
    ],
    sources: ['Library: Capablanca cf-31', 'concept:pos-king-safety', 'https://www.chess.com/article/view/king-safety'],
  },
  'behind-in-development': {
    needs: ['tPiece', 'target'],
    stems: [
      'You are behind in development: bring out the {tPiece} on {target} first.',
      'Develop before you attack: your {tPiece} on {target} is still at home.',
      'Get the {tPiece} on {target} into play. They have more pieces out.',
      'First catch up: the {tPiece} on {target} has not moved yet.',
      'Your {tPiece} on {target} is still asleep: develop it before anything else.',
    ],
    sources: ['Library: Capablanca cf-6', 'concept:pos-development', 'https://www.chess.com/article/view/chess-opening-principles'],
  },
  'piece-trapped': {
    needs: ['tPiece', 'target'],
    stems: [
      'Your {tPiece} on {target} is trapped: get the most you can for it.',
      'The {tPiece} on {target} has no safe square. Make them pay for it.',
      'Your {tPiece} on {target} cannot escape: take something with it if you can.',
      'Before the trapped {tPiece} on {target} falls, sell it for the most material.',
      'No square saves the {tPiece} on {target}: cash it in now.',
    ],
    sources: ['concept:tac-trap', 'https://www.chess.com/terms/trapped-piece-chess'],
  },
  'pinned-piece': {
    needs: ['tPiece', 'target', 'opPiece', 'opSq'],
    stems: [
      'Break the pin: their {opPiece} on {opSq} pins your {tPiece} on {target}.',
      'The {opPiece} on {opSq} pins your {tPiece} on {target}: add a guard.',
      'Unpin first: the {opPiece} on {opSq} holds your {tPiece} on {target}.',
      'The {tPiece} on {target} cannot move freely while the {opPiece} on {opSq} pins it.',
      'Guard the pinned {tPiece} on {target}, then break the line from {opSq}.',
    ],
    sources: ['concept:tac-pin', 'https://www.chess.com/terms/pin-chess'],
  },
  'pawn-lever': {
    needs: ['pawn'],
    stems: [
      'Their pawn on {pawn} cramps you: strike at it with a pawn.',
      'Hit back at the pawn on {pawn} with one of your pawns.',
      'The pawn on {pawn} takes your space; challenge it with a pawn break.',
      'Undermine the pawn on {pawn}: a pawn of yours can attack it.',
      'Answer the pawn on {pawn} with a pawn break before it cramps you more.',
    ],
    sources: ['Library: Nimzowitsch ms-70', 'https://www.chess.com/article/view/pawn-breaks'],
  },
  'loose-pieces': {
    needs: ['a', 'b'],
    stems: [
      'Your {a} and {b} have no guard: give each a defender.',
      'Two loose pieces, the {a} and the {b}: tie them together.',
      'Nothing guards your {a} or your {b}. Fix that before it costs you.',
      'Guard the {a} and the {b}: loose pieces drop off.',
      'Your {a} and {b} stand unprotected: cover them first.',
    ],
    sources: ['https://www.chess.com/article/view/loose-pieces-drop-off'],
  },
  'colour-conceded': {
    needs: ['colour'],
    stems: [
      'Put your pawns on {colour} squares to help regain control of the {colour} squares.',
      'Your pawns must guard the {colour} squares now that the bishop is gone.',
      'Let your pawns do the bishop\'s work: set them on {colour} squares.',
      'Pawns on {colour} squares can cover what the missing bishop used to.',
      'Fill the gap with pawns: stand them on the {colour} squares.',
    ],
    sources: ['Library: Capablanca cf-12', 'Library: Nimzowitsch ms-70', 'https://www.chess.com/article/view/the-weak-dark-square-complex'],
  },
  'colour-won': {
    needs: ['colour'],
    stems: [
      'Their {colour} squares are weak now: aim your pieces at them.',
      'Nothing of theirs guards the {colour} squares any more. Move in there.',
      'Plant a piece on a {colour} square. They can never chase it.',
      'Use the {colour} squares they gave up: put your pieces there.',
      'With that bishop gone, the {colour} squares are yours to take.',
    ],
    sources: ['Library: Nimzowitsch ms-70', 'https://www.chessprogramming.org/Color_Weakness'],
  },
  'weak-pawn': {
    needs: ['pawn'],
    stems: [
      'Keep a piece close to the pawn on {pawn} so it holds.',
      'Guard the pawn on {pawn} with pieces, and trade off what attacks it.',
      'Look after the pawn on {pawn}: one defender for every attacker.',
      'Make the pawn on {pawn} hard to win: defend it and keep pieces active.',
      'Defend {pawn} with pieces, then push it to trade it off.',
    ],
    sources: ['Library: Nimzowitsch ms-12', 'concept:pos-weak-pawns', 'https://www.chess.com/article/view/weak-pawns'],
  },
  'weak-pawn-theirs': {
    needs: [],
    stems: [
      'Pile up on their weak pawn: attack it more than it\'s defended.',
      'Their weak pawn is the target now. Aim your pieces at it.',
      'Fix the weak pawn in place first, then win it.',
      'Put a piece in front of the weak pawn and bring more attackers.',
      'Keep your pieces on the weak pawn. It can\'t move out of the way.',
    ],
    sources: ['Library: Nimzowitsch ms-12', 'concept:pos-weak-pawns'],
  },
  'passer-against': {
    needs: ['pawn'],
    stems: [
      'Put a piece in front of the pawn on {pawn}. A knight blocks best.',
      'Blockade the passed pawn on {pawn} before it runs.',
      'Stop {pawn} first: a piece on the square in front of it.',
      'A passed pawn must be held: get a piece in front of {pawn}.',
      'Bring your king or a knight in front of the pawn on {pawn}.',
    ],
    sources: ['Library: Nimzowitsch ms-21 (blockade)', 'concept:end-passed-pawn', 'https://www.chess.com/terms/passed-pawn-chess'],
  },
  'passer-mine': {
    needs: [],
    stems: [
      'Push your passed pawn while its road is safe.',
      'Your passed pawn is free now: support it forward.',
      'Get a rook behind the passed pawn and walk it up.',
      'Your free pawn has a clear road. Use it.',
      'Back the passed pawn with pieces and push it.',
    ],
    sources: ['Library: Nimzowitsch ms-21', 'concept:end-passed-pawn'],
  },
  'down-queen': {
    needs: [],
    stems: [
      'Without the queen, keep every piece guarded and look for checks.',
      'A queen down, hunt for perpetual check and leave nothing loose.',
      'Down the queen, keep your pieces together and look for checks.',
      'Lost the queen? Guard everything, and keep checking their king.',
      'With the queen gone, make a wall: pieces guarded, pawns linked.',
    ],
    sources: ['https://en.wikipedia.org/wiki/Fortress_(chess)', 'concept:end-perpetual-check'],
  },
  'down-piece-middlegame': {
    needs: [],
    stems: [
      'Down material, keep the queens on and make it messy.',
      'Behind in material, avoid trades and go after their king.',
      'Material down, every trade helps them, so keep pieces on.',
      'Behind on material, play for an attack, not for trades.',
      'Short of material, keep it complicated and keep pieces on.',
    ],
    sources: ['Library: Capablanca cf-31', 'https://www.chess.com/article/view/how-to-play-when-you-are-down-material'],
  },
  'down-piece-endgame': {
    needs: [],
    stems: [
      'Down material in the ending, trade their pawns and keep yours.',
      'Behind in the ending, every pawn traded brings the draw closer.',
      'Material down late on, trade pawns: no pawns, no win.',
      'In a lost-looking ending, swap off their pawns one by one.',
      'Behind in material, make their last pawns disappear.',
    ],
    sources: ['Library: Capablanca cf-14', 'https://www.chess.com/article/view/drawing-techniques'],
  },
  'down-exchange': {
    needs: [],
    stems: [
      'Down the exchange, make your minor piece stronger than their rook.',
      'A rook for a minor piece: keep files closed and the minor busy.',
      'Behind the exchange, keep lines shut so their rook has nowhere to go.',
      'Give your minor piece a strong square and keep the files closed.',
      'Down the exchange, a pawn more and a great minor can hold.',
    ],
    sources: ['Library: Nimzowitsch ms-40', 'https://www.chess.com/article/view/the-exchange-sacrifice'],
  },
  'down-pawn-middlegame': {
    needs: [],
    stems: [
      'A pawn down, stay active: every piece should have a job.',
      'Behind by a pawn, play for activity and keep the pressure on.',
      'A pawn short, make your pieces count more than theirs.',
      'Down a pawn, keep pieces busy and look for counterplay.',
      'One pawn behind, active pieces make up for it.',
    ],
    sources: ['Library: Capablanca cf-31', 'concept:pos-activity'],
  },
  'down-pawn-endgame': {
    needs: [],
    stems: [
      'A pawn down in the ending, trade pawns, not pieces.',
      'Behind by a pawn late on, swap pawns off and keep your rook active.',
      'In the ending a pawn down, fewer pawns means more drawing chances.',
      'A pawn short in the endgame, trade pawns and activate your king.',
      'Down a pawn in the ending, aim for a rook ending and trade pawns.',
    ],
    sources: ['Library: Capablanca cf-14', 'https://www.chess.com/article/view/rook-endgames'],
  },
  'up-material': {
    needs: [],
    stems: [
      'You\'re ahead now: trade pieces, not pawns.',
      'Ahead in material, simplify: every trade brings the win closer.',
      'With more material, swap pieces and keep your pawns.',
      'You have the extra material: trade down and keep it simple.',
      'Ahead, offer trades of pieces and stop their counterplay first.',
    ],
    sources: ['Library: Capablanca cf-14', 'https://www.chess.com/article/view/how-to-convert-a-winning-position'],
  },
  'king-exposed': {
    needs: [],
    stems: [
      'With your king open, trade queens and keep defenders close.',
      'An open king wants the queens off and pieces nearby.',
      'Keep defenders near your king and offer the queen trade.',
      'Your king is bare: bring pieces back and don\'t push more pawns there.',
      'Guard the open king first: defenders home, queens off if you can.',
    ],
    sources: ['Library: Capablanca cf-31', 'concept:pos-king-safety', 'https://www.chess.com/article/view/king-safety'],
  },
  'initiative-lost': {
    needs: [],
    stems: [
      'Answer their threats first, then bring your pieces back into play.',
      'Meet the threat, then improve a piece before you strike back.',
      'They have the initiative: defend calmly, then hit back when it ends.',
      'Stop their threat first, then make your own.',
      'Defend with moves that also improve a piece.',
    ],
    sources: ['concept:pos-tempo', 'https://www.chess.com/article/view/the-initiative-in-chess'],
  },
  'initiative-won': {
    needs: [],
    stems: [
      'A free move is best spent on a threat.',
      'You have the time now. Bring a piece into the attack.',
      'Use the tempo they handed you to improve your worst piece.',
      'A free move is a gift: make it count with a threat.',
      'Take the initiative they gave away: keep asking questions.',
    ],
    sources: ['concept:pos-tempo', 'https://www.chess.com/article/view/the-initiative-in-chess'],
  },
  'technique-key-square': {
    needs: ['pawn'],
    stems: [
      'Get your king onto a key square in front of the pawn on {pawn}.',
      'In king and pawn endings, the king leads: in front of {pawn}.',
      'Your king belongs ahead of the pawn on {pawn}, not behind it.',
      'March the king up in front of {pawn}. The pawn follows.',
      'The king on a key square wins it: aim it in front of {pawn}.',
    ],
    sources: ['Library: Capablanca cf-3', 'https://en.wikipedia.org/wiki/King_and_pawn_versus_king_endgame'],
  },
  'technique-opposition': {
    needs: [],
    stems: [
      'Face their king with one square between, and make them give way.',
      'Take the opposition: kings facing, one square apart, them to move.',
      'Stand opposite their king so it must step aside.',
      'Kings face to face with one square between: the other must yield.',
      'Win the opposition back and their king has to retreat.',
    ],
    sources: ['Library: Capablanca cf-3', 'https://en.wikipedia.org/wiki/Opposition_(chess)'],
  },
  'technique-rook': {
    needs: ['pawn'],
    stems: [
      'Get your rook back behind the passed pawn on {pawn}.',
      'Rooks belong behind passed pawns: put yours behind {pawn}.',
      'From behind {pawn} the rook pushes it. In front it only blocks.',
      'Bring the rook behind the pawn on {pawn} and keep it active.',
      'Rook behind the passer on {pawn}: that is where it works.',
    ],
    sources: ['Library: Capablanca cf-14 (Tarrasch rule)', 'https://www.chess.com/article/view/rook-endgames'],
  },
  'down-material-queens-off': {
    needs: [],
    stems: [
      'Queens are off and you\'re down material: keep the other pieces on.',
      'Behind with the queens gone, don\'t trade: every swap helps them.',
      'Down material without queens, keep the position tense and pieces on.',
      'With queens traded and material down, go after their pawns, not trades.',
      'Short of material with no queens, make it messy and keep pieces.',
    ],
    sources: ['https://www.chess.com/blog/attilaturzo/6-strategies-to-save-bad-positions', 'https://www.dummies.com/article/home-auto-hobbies/games/board-games/chess/examining-the-material-element-in-chess-200397/'],
  },
  'attack-their-king': {
    needs: [],
    stems: [
      'Their king is open now: start with every check you have.',
      'Go after the bare king: checks first, then bring more pieces.',
      'Their king has no cover. Look at each check before anything else.',
      'An open king is the target: bring pieces and check.',
      'Their shield is gone, so attack the king with everything.',
    ],
    sources: ['concept:pos-king-safety', 'Library: Capablanca cf-31'],
  },
  'file-opened': {
    needs: ['file'],
    stems: [
      'The {file}-file is open now. Put a rook on it first.',
      'An open {file}-file: the first rook there owns it.',
      'Take the open {file}-file with a rook before they do.',
      'Get a rook to the {file}-file. Open files belong to rooks.',
      'The {file}-file just opened. Your rook belongs there.',
    ],
    sources: ['Library: Nimzowitsch ms-3 (open files)', 'https://www.chess.com/terms/open-file-chess'],
  },
  'leave-a-square': {
    needs: [],
    stems: [
      'You\'re winning: leave their king a square on every move.',
      'Ahead, always give their king somewhere to go.',
      'Keep their king a legal move until you can mate it.',
      'Before each move, make sure their king can still step.',
      'Win it with mate, not by leaving their king no moves.',
    ],
    sources: ['concept:end-stalemate', 'https://en.wikipedia.org/wiki/Stalemate'],
  },
};

// ── the recipes ────────────────────────────────────────────────────────────
export const HABIT = {
  checks: S([], ['Every move, look at every check they could give.', 'Before you let go, count their checks.', 'Their checks first, every single move.', 'Look for their checks before you look for your plan.', 'Ask each move: what checks do they have?']),
  myChecks: S([], ['Checks first, every move.', 'Every time, look at your checks before anything else.', 'Start with checks, then captures, then threats.', 'Look at every check you have before a quiet move.', 'Before a quiet move, try every check in your head.']),
  recapture: S([], ['Before every capture, ask what takes back.', 'Count the recaptures before you take.', 'Every capture: who takes back, and what\'s left?', 'Before you take, count attackers and defenders.', 'Take only after you have counted the trade.']),
  guards: S([], ['Count attackers and defenders before you attack.', 'Before you aim at a piece, count its guards.', 'Attackers against defenders, every time.', 'Count the guards before you call it a threat.', 'Ask what defends it before you go after it.']),
  checkGrab: S([], ['Before a grab, look at their checks.', 'Check their checks before you take anything.', 'Before you capture, ask whether they have a check that hits back.', 'Look for a check that wins the piece back.', 'A grab waits until their checks are counted.']),
  landing: S([], ['Before you let go, ask whether the piece is guarded where it lands.', 'Every move, check the landing square: who covers it?', 'Look where the piece is going, and who guards it there.', 'Is the new square guarded? Ask before you move.', 'Count the guards on the square you move to.']),
  job: S([], ['Before a piece moves, ask what it is guarding.', 'What does this piece protect? Ask before it leaves.', 'Check a piece\'s job before you move it.', 'Every piece guards something: know what before it moves.', 'Ask what falls if this piece walks away.']),
  forkSquares: S([], ['Look at the squares your pieces guard, not just the pieces.', 'Before you move, check which squares go unguarded.', 'Watch the squares as well as the pieces.', 'Ask which squares this move stops guarding.', 'Guard the squares their knight wants.']),
  knight: S([], ['After your move, check every square their knight can reach.', 'Where can their knight jump next? Look before you let go.', 'Count the knight\'s squares before you put two pieces near it.', 'Check if one jump hits two of your pieces.', 'Before you move, trace their knight\'s next jumps.']),
  captures: S([], ['Before you let go, scan their captures.', 'Every move, ask what they can take.', 'Look at their captures first.', 'List everything they could take after your move.', 'Ask what of yours is loose after this move.']),
  threats: S([], ['Before you move, ask which of your pieces their reply would attack.', 'Before you let go, list the pieces of yours they could hit next.', 'Every move, ask: what can they attack after this?', 'Ask which piece of yours their best reply goes after.', 'Picture their strongest reply and the piece it hits.']),
  readTheirs: S([], ['After every move of theirs, ask what it attacks.', 'Their move first: what does it threaten?', 'Before your plan, read their last move.', 'Read the threat in their move before your own idea.', 'Ask what their last move wants.']),
  shield: S([], ['Count their checks before you open your king.', 'Before you move a pawn near your king, count their checks.', 'Every pawn move near your king, ask who gets in.', 'Keep the king\'s pawns until you know it is safe.', 'Ask who comes in before you open your king.']),
  forcing: S([], ['Every move, look at checks, captures and threats first.', 'Checks, captures, threats: every time.', 'Before a quiet move, look for the forcing ones.', 'Look for a forcing move before you settle for a quiet one.', 'First ask what you can force.']),
  trade: S([], ['Before you trade, look at the pawns that are left.', 'What does the trade do to your pawns? Ask first.', 'Count the weak pawns after the trade, not just the material.', 'Picture the pawns after the trade before you make it.', 'A trade leaves a structure: check it first.']),
  bishop: S([], ['Before you trade a bishop, ask which colour you\'re giving away.', 'Which squares does this bishop hold? Ask before you trade it.', 'Trade a bishop only when you know whose squares those become.', 'Count the pawns on its colour before you trade a bishop.', 'Ask who rules that colour once the bishop is gone.']),
  passer: S([], ['Before you trade pawns, ask whether one of theirs comes out free.', 'Watch for a pawn of theirs with an open road.', 'Every pawn trade, check what it leaves free.', 'Ask if your move frees one of their pawns.', 'Look for their pawn that nothing can stop.']),
  sac: S([], ['After a sacrifice, ask every move whether this keeps them busy.', 'Down material, every move must threaten something.', 'After a sacrifice, never give them a quiet move.', 'A sacrifice pays only while you keep forcing.', 'Keep the pressure on until the material comes back.']),
  stalemate: S([], ['When they have only the king, check its moves before every move.', 'Every move against a bare king, count its squares.', 'Before you move, make sure their king can still move.', 'Count their king\'s legal moves before each of yours.', 'In a won ending, ask: can their king still move?']),
  method: S([], ['In the ending, play the rule before you calculate.', 'Know the rule of the ending first.', 'Endings: method first, then moves.', 'Ask which rule this ending follows before you move.', 'Find the ending\'s rule, then the move that keeps it.']),
  tempo: S([], ['Before you move, ask what it makes them do.', 'If they can ignore it, don\'t play it.', 'Every move, ask: does this force anything?', 'Before a check, ask what it wins.', 'Ask what your move asks of them.']),
  plan: S([], ['Ask what the position wants before you move.', 'Find your worst piece and improve it.', 'Every move, ask which piece is doing least.', 'Look for the plan before the move.', 'Ask where each piece belongs.']),
} as const;


export const RECIPES: Record<MistakeCauseKind, LessonRecipe> = {
  'allowed-mate': {
    lesson: S(['king'], [
      'A boxed king dies to checks it can\'t block: your king on {king}.',
      'Mate comes before material, and your king on {king} had too few squares.',
      'Your king on {king} had no escape and no way to block.',
      'Once your king on {king} is boxed in, every check is deadly.',
      'Material means nothing once your king on {king} can be mated.',
    ]),
    consequence: S(['checkPiece', 'checkSq'], [
      'Their {checkPiece} starts the checks from {checkSq}, and they don\'t stop.',
      'It starts with their {checkPiece} checking on {checkSq}, and ends in mate.',
      'Their {checkPiece} checks on {checkSq} first, and there\'s no way out.',
      'The checks begin with their {checkPiece} on {checkSq}, then mate.',
      'One check from their {checkPiece} on {checkSq}, and the mate follows.',
    ]),
    habit: HABIT.checks, family: 'checks', repairs: ['king-exposed'],
  },
  'missed-mate': {
    lesson: S(['king'], [
      'A forced mate beats any material, and their king on {king} was trapped.',
      'Their king on {king} was short of squares: checks came first.',
      'Mate was there against the king on {king}, worth more than every piece.',
      'With their king on {king} boxed in, the checks win the game.',
      'Their king on {king} had nowhere to go, so look at checks first.',
    ]),
    consequence: null,
    habit: HABIT.myChecks, family: 'checks', repairs: [],
  },
  'took-guarded': {
    lesson: S(['tPiece', 'target', 'opPiece'], [
      'The {tPiece} on {target} had the {opPiece} behind it, so it wasn\'t free.',
      'Before you capture, count who takes back: the {opPiece} guards {target}.',
      'A piece is only free if nothing takes back. The {opPiece} guards {target}.',
      'Taking on {target} with something worth more loses, because the {opPiece} recaptures.',
      'The {opPiece} was guarding {target}, so the capture costs more than it wins.',
    ]),
    consequence: S(['what'], ['You lose {what}.', 'The trade gives away {what}.', 'When it settles, you\'ve lost {what}.', 'Count it out: that is {what}.', 'The capture ends up costing {what}.']),
    habit: HABIT.recapture, family: 'captures', repairs: [],
  },
  'eyed-guarded': {
    lesson: S(['tPiece', 'target', 'opPiece'], [
      'A threat on a piece that\'s guarded enough wins nothing: the {opPiece} holds {target}.',
      'The {tPiece} on {target} was guarded by the {opPiece}, so the aim was empty.',
      'Count the guards before you aim: the {opPiece} covers the {tPiece} on {target}.',
      'Aiming at the {tPiece} on {target} gets nothing while the {opPiece} guards it.',
      'With the {opPiece} behind it, the {tPiece} on {target} was never in danger.',
    ]),
    consequence: null,
    habit: HABIT.guards, family: 'captures', repairs: [],
  },
  'answered-by-check': {
    lesson: S(['tPiece', 'target'], [
      'Your {tPiece} on {target} is open to a check that also hits it.',
      'A check that also hits your {tPiece} on {target} wins the time back.',
      'Before you go after anything, look for their checks: your {tPiece} on {target}.',
      'Your {tPiece} on {target} was loose to a check with a second threat.',
      'One check of theirs can attack your king and the {tPiece} on {target}.',
    ]),
    consequence: S(['what'], ['The check wins back {what}.', 'The check costs {what}.', 'After the check, you\'ve lost {what}.', 'You end up losing {what}.', 'The in-between check nets them {what}.']),
    habit: HABIT.checkGrab, family: 'checks', repairs: [],
  },
  'left-hanging': {
    lesson: S(['tPiece', 'target'], [
      'A piece nothing guards can just be taken: your {tPiece} on {target}.',
      'Your {tPiece} on {target} stands where nothing defends it.',
      'Where your piece lands, something has to cover it, and {target} had nothing.',
      'An unguarded piece is a target: the {tPiece} on {target}.',
      'Nothing of yours covers {target}, so the {tPiece} there is loose.',
    ]),
    consequence: S(['opPiece', 'tPiece', 'target'], [
      'Their {opPiece} takes the {tPiece} on {target}.',
      'The {tPiece} on {target} falls to their {opPiece}.',
      'Their {opPiece} just picks off the {tPiece} on {target}.',
      'Their {opPiece} captures the {tPiece} on {target}, and nothing takes back.',
      'The {tPiece} on {target} is lost to their {opPiece}.',
    ]),
    habit: HABIT.landing, family: 'loose', repairs: [],
  },
  'abandoned-defender': {
    lesson: S(['tPiece', 'target'], [
      'A defender has a job, and the {tPiece} on {target} needed it.',
      'Move a defender and what it guarded falls: the {tPiece} on {target}.',
      'Your {tPiece} on {target} lost its only guard.',
      'Every piece guards something, and this one held the {tPiece} on {target}.',
      'The moved piece was holding the {tPiece} on {target}. Now nothing does.',
    ]),
    consequence: S(['opPiece', 'tPiece', 'target'], [
      'Their {opPiece} can take the {tPiece} on {target} once the guard has gone.',
      'With the guard gone, the {tPiece} on {target} drops to their {opPiece}.',
      'Nothing holds the {tPiece} on {target} any more, and the {opPiece} takes it.',
      'Their {opPiece} wins the {tPiece} on {target}.',
      'The {tPiece} on {target} falls to their {opPiece}.',
    ]),
    habit: HABIT.job, family: 'loose', repairs: [],
  },
  'abandoned-fork-square': {
    lesson: S(['target'], [
      'A square can need a guard too: from {target} a knight hits two pieces.',
      'A knight that lands on {target} forks two of your pieces.',
      'Some squares are dangerous by themselves, and {target} is one.',
      'The move stopped guarding {target}, the square their knight forks from.',
      'Your pieces sit a knight\'s jump from {target}, and nothing covers it now.',
    ]),
    consequence: S(['target'], ['Their knight reaches {target} and hits two pieces.', 'Once their knight lands on {target}, two pieces are attacked.', 'From {target}, their knight forks, and one piece goes.', 'Their knight jumps to {target}, and you can save only one.', 'The fork on {target} wins material.']),
    habit: HABIT.forkSquares, family: 'tactics', repairs: [],
  },
  'walks-into-fork': {
    lesson: S(['target'], [
      'Two pieces a jump from one square invite a fork: that square is {target}.',
      'Your pieces both sit a jump from {target}, and their knight can land there.',
      'When one square hits two of your pieces, a fork is waiting: {target}.',
      'From {target}, one piece of theirs attacks two of yours.',
      'The move left two pieces that {target} attacks at once.',
    ]),
    consequence: S(['target'], ['A piece of theirs lands on {target} and hits two, so one goes.', 'From {target} the fork hits two pieces, and you save one.', 'The fork from {target} wins material.', 'Two pieces are attacked from {target}. One is lost.', 'They fork from {target} and come out ahead.']),
    habit: HABIT.knight, family: 'tactics', repairs: [],
  },
  'allowed-tactic': {
    lesson: S(['motif', 'tPiece', 'target'], [
      'Your move lets them play {motif} that wins your {tPiece} on {target}.',
      'After your move, {motif} wins your {tPiece} on {target}.',
      'Your {tPiece} on {target} falls to {motif} after this move.',
      'The pieces now stand for {motif} against your {tPiece} on {target}.',
      'One move gave them {motif}, and your {tPiece} on {target} is the prize.',
    ]),
    consequence: S(['what'], ['They win {what}.', 'That costs {what}.', 'You lose {what}.', 'It ends with {what} gone.', 'The tactic nets them {what}.']),
    habit: HABIT.threats, family: 'tactics', repairs: [],
  },
  'allowed-capture': {
    lesson: S(['tPiece', 'target'], [
      'Something was left loose, and the {tPiece} on {target} gets taken.',
      'A loose piece doesn\'t last: the {tPiece} on {target}.',
      'Leave something unguarded and it goes: the {tPiece} on {target}.',
      'The {tPiece} on {target} had too few defenders after your move.',
      'Your {tPiece} on {target} could be won after the move.',
    ]),
    consequence: S(['what'], ['They win {what}.', 'That loses {what}.', 'They pick up {what}.', 'It costs {what}.', 'You give up {what}.']),
    habit: HABIT.captures, family: 'loose', repairs: [],
  },
  'allowed-threat': {
    lesson: S(['tPiece', 'target'], [
      'Your {tPiece} on {target} can now be hit with tempo.',
      'Your move left the {tPiece} on {target} open to an attack with tempo.',
      'The {tPiece} on {target} is now easy for them to attack.',
      'Your {tPiece} on {target} stands where an attack on it gains them time.',
      'A piece they can hit with tempo hands them time: your {tPiece} on {target}.',
    ]),
    consequence: null,
    habit: HABIT.threats, family: 'threats', repairs: ['initiative-lost'],
  },
  'king-hunt': {
    lesson: S(['king'], [
      'A king without pawn cover can be chased, and yours on {king} is open.',
      'Open up the king on {king} and the checks keep coming.',
      'The pawns in front of your king on {king} were its shield.',
      'Your king on {king} has lost its cover.',
      'With its shield gone, your king on {king} is a target.',
    ]),
    consequence: S(['checkPiece', 'checkSq'], ['Their {checkPiece} starts checking on {checkSq}, and more follow.', 'The king gets chased, starting with their {checkPiece} on {checkSq}.', 'Check after check, beginning with their {checkPiece} on {checkSq}.', 'Their {checkPiece} on {checkSq} opens a hunt for your king.', 'The hunt begins with their {checkPiece} on {checkSq}.']),
    habit: HABIT.shield, family: 'checks', repairs: ['king-exposed'],
  },
  'ignored-threat': {
    lesson: S(['tPiece', 'target'], [
      'A threat doesn\'t go away by itself: the {tPiece} on {target} was attacked.',
      'Read what their move attacks: the {tPiece} on {target}.',
      'When they attack something, it comes before your plan: the {tPiece} on {target}.',
      'The {tPiece} on {target} was hit, and the move left it there.',
      'An attack on the {tPiece} on {target} needed an answer first.',
    ]),
    consequence: S(['tPiece', 'target'], ['The {tPiece} on {target} falls to the attack you left.', 'The attack lands, and the {tPiece} on {target} goes.', 'They carry out the threat and take the {tPiece} on {target}.', 'The {tPiece} on {target} is lost.', 'They win the {tPiece} on {target}.']),
    habit: HABIT.readTheirs, family: 'threats', repairs: ['initiative-lost'],
  },
  'missed-win': {
    lesson: S(['tPiece', 'target'], [
      'When their piece is loose, look for the capture first: the {tPiece} on {target}.',
      'A loose piece of theirs is a chance: the {tPiece} on {target}.',
      'They left the {tPiece} on {target} hanging, so take it.',
      'The {tPiece} on {target} could be won by force.',
      'Their {tPiece} on {target} was there for the taking.',
    ]),
    consequence: S(['what'], ['It was there to win {what}.', 'That was {what} for the taking.', 'You could have won {what}.', 'The chance to win {what} is gone.', 'It would have netted {what}.']),
    habit: HABIT.forcing, family: 'tactics', repairs: [],
  },
  stalemate: {
    lesson: S(['king'], [
      'A king with no move and no check is stalemate: their king on {king}.',
      'Their king on {king} has no legal move, so a win becomes a draw.',
      'Leave the king on {king} no squares without check and it\'s drawn.',
      'Stalemate turns a win into a draw: the king on {king} needs a move.',
      'The king on {king} is boxed in but not in check: stalemate.',
    ]),
    consequence: S([], ['The game is drawn.', 'It\'s a draw on the spot.', 'That\'s half a point thrown away.', 'The win becomes a draw.', 'A won game ends level.']),
    habit: HABIT.stalemate, family: 'endgame', repairs: ['leave-a-square'],
  },
  'technique-broken': {
    lesson: S(['n'], [
      'Endings have rules that win by themselves: {n}.',
      'In this ending the rule is {n}, and it does the work.',
      'Some endings are won by method, not calculation: {n}.',
      'The ending\'s rule, {n}, was broken here.',
      'This ending is held or won by one rule: {n}.',
    ]),
    consequence: null,
    habit: HABIT.method, family: 'endgame', repairs: [],
  },
  'passer-handed': {
    lesson: S(['pawn'], [
      'A passed pawn must be blockaded, and the one on {pawn} runs free.',
      'Give them a passed pawn and you spend pieces stopping it: {pawn}.',
      'A pawn with nothing in front of it runs, and {pawn} just got loose.',
      'Their pawn on {pawn} has a clear road now.',
      'Nothing of yours can stop the pawn on {pawn} by itself.',
    ]),
    consequence: S(['n'], ['It is {n} squares from queening.', 'It has {n} squares to go.', 'A queen is {n} steps away.', 'It needs {n} moves to queen.', '{n} squares stand between it and a queen.']),
    habit: HABIT.passer, family: 'structure', repairs: [],
  },
  'compensation-lost': {
    lesson: S(['down'], [
      'Down {down} for an attack, every move must keep the pressure.',
      'A sacrifice pays only while they\'re busy, and you\'re {down} down.',
      'Down {down}, you have to keep asking questions.',
      'You gave {down} for activity, so a quiet move lets them breathe.',
      'With {down} invested, the attack can\'t pause.',
    ]),
    consequence: S(['down'], ['They have time to regroup, and you\'re just {down} down.', 'The attack fades, and you\'re left {down} down.', 'They consolidate, and the {down} doesn\'t come back.', 'Now it\'s simply {down} less.', 'The pressure is gone, and so is the {down}.']),
    habit: HABIT.sac, family: 'tempo', repairs: [],
  },
  'traded-into-target': {
    lesson: S(['pawn'], [
      'A trade changes the pawns too: this one leaves your pawn on {pawn} weak.',
      'After the trade, your pawn on {pawn} has no friends.',
      'Every trade leaves a structure, and this one leaves {pawn} weak.',
      'The swap left your pawn on {pawn} where pawns can\'t guard it.',
      'Your pawn on {pawn} is alone after the trade.',
    ]),
    consequence: S(['pawn'], ['They can aim at {pawn} again and again.', 'The pawn on {pawn} becomes the thing they attack.', 'Their pieces can pile up on {pawn}.', '{pawn} is the target for the rest of the game.', 'They\'ll go after the pawn on {pawn}.']),
    habit: HABIT.trade, family: 'structure', repairs: [],
  },
  'colour-conceded': {
    lesson: S(['colour', 'target'], [
      'Your {colour}-squared bishop is gone, so {target} has no guard.',
      'Trading off your {colour}-squared bishop hands them the {colour} squares, starting with {target}.',
      'Without your {colour}-squared bishop, nothing fights for {target}.',
      'Your last {colour}-squared bishop held {target}. Now nothing guards it.',
      'With the {colour}-squared bishop traded, {target} has lost its guard.',
    ]),
    consequence: S(['opSq'], [
      'Their bishop on {opSq} will feel at home now.',
      'Their bishop on {opSq} has those squares to itself.',
      'Nothing challenges their bishop on {opSq} any more.',
      'Their bishop on {opSq} rules that colour now.',
      'Their bishop on {opSq} is the strongest piece on those squares.',
    ]),
    habit: HABIT.bishop, family: 'structure', repairs: [],
  },
  'tempo-wasted': {
    lesson: S(['piece'], [
      'Every move should add something, and the {piece} move can be ignored.',
      'A move they can ignore is a move given away: the {piece}.',
      'Time is a piece too, and the {piece} spent it.',
      'The {piece} moved without forcing anything.',
      'Their best reply doesn\'t need to answer the {piece}.',
    ]),
    consequence: null,
    habit: HABIT.tempo, family: 'tempo', repairs: ['initiative-lost'],
  },
  positional: {
    // The positional lesson is keyed on the tag (`POSITIONAL`); this row is
    // only the fallback shape and is never filled.
    lesson: null, consequence: null, habit: HABIT.plan, family: 'plan', repairs: [],
  },
  unexplained: { lesson: null, consequence: null, habit: null, family: 'plan', repairs: [] },
};

/** THE POSITIONAL LESSON, by the record tag the board files the move under.
 *  A tag with no row here speaks nothing (missing-slot) — no generic line. */
export const POSITIONAL: Partial<Record<Exclude<MisconceptionTagId, 'other'>, { lesson: SlotRecipe; consequence: SlotRecipe | null; repairs: readonly RepairState[] }>> = {
  'weakened-king-safety': {
    lesson: S(['king'], [
      'The king on {king} has less cover than it needed.',
      'Your king on {king} is more open after this.',
      'Pawns and pieces near the king on {king} are its shelter.',
      'Every pawn that leaves the king on {king} opens a door.',
      'The king on {king} lost some of its shield.',
    ]),
    consequence: null,
    repairs: ['king-exposed'],
  },
  'king-stuck-center': {
    lesson: S(['king'], [
      'A king left on {king} in the middle gets caught when lines open.',
      'Your king on {king} still wants to castle.',
      'A king belongs behind pawns, not on {king} in the centre.',
      'The king on {king} is in the open middle.',
      'Castling would have hidden the king on {king}.',
    ]),
    consequence: null,
    repairs: ['king-exposed'],
  },
  'misplaced-piece': {
    lesson: S(['tPiece', 'target'], [
      'A piece is as good as its squares: your {tPiece} on {target} has few.',
      'Your {tPiece} on {target} does less than it could.',
      'The {tPiece} on {target} is out of play.',
      'A piece belongs where it reaches most, unlike the {tPiece} on {target}.',
      'Your {tPiece} on {target} has little to do there.',
    ]),
    consequence: null,
    repairs: [],
  },
  'tempo-handed': {
    lesson: S(['tPiece', 'target'], [
      'Your move set their {tPiece} on {target} free.',
      'Their {tPiece} on {target} reaches much more now.',
      'A move that frees their pieces helps them: the {tPiece} on {target}.',
      'Their {tPiece} on {target} has open lines after this.',
      'The {tPiece} on {target} was boxed in. Now it isn\'t.',
    ]),
    consequence: null,
    repairs: [],
  },
  'passive-rook': {
    lesson: S(['file'], [
      'Rooks want open files, and the {file} was waiting.',
      'A rook belongs on an open file, and the {file} is one.',
      'A rook belongs on the open {file}, not behind pawns.',
      'The {file} was the rook\'s road into their camp.',
      'Rooks need open lines: the {file} offered one.',
    ]),
    consequence: null,
    repairs: [],
  },
  'passive-king-endgame': {
    lesson: S(['king'], [
      'In the endgame the king is a fighter, not on {king}.',
      'Your king on {king} is far from the action.',
      'Endings are won by active kings, and {king} is on the edge.',
      'In the ending, bring the king from {king} toward the centre.',
      'The king on {king} sits back while the ending is decided.',
    ]),
    consequence: null,
    repairs: [],
  },
};


export const MISTAKE_NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
/** Material in words for a count of pawns (the ledger's units). */
export function materialWords(pawns: number): string | null {
  // By count alone (`countWords.test`): a point total never names a piece —
  // three points may be a knight or three pawns.
  if (pawns === 2) return 'two pawns';
  if (pawns === 1) return 'a pawn';
  return pawns > 2 ? `${MISTAKE_NUMBER_WORDS[pawns] ?? String(pawns)} points of material` : null;
}
export const COLOUR_NAME = { dark: 'dark', light: 'light' } as const;

/** An ending's rule in words: every defender rule (`DEFENDER_RULE_TECHNIQUE`),
 *  and the three the king-and-pawn and rook readers say in their own words. */
export type TechniqueRule = DefenderRuleId | 'key-square' | 'opposition';
export const TECHNIQUE_RULE: Record<TechniqueRule, string> = {
  ...DEFENDER_RULE_TECHNIQUE,
  'key-square': 'the king in front of its pawn',
  opposition: 'kings face to face, the other must give way',
  'rook-behind-passer': 'rooks behind passed pawns',
};


/** Material in words, from the ledger's PIECES (never a net pawn count):
 *  "a bishop for a pawn", "a knight", "two pawns". `lost`: the side's own
 *  pieces that went; `got`: what it took in return. */
export function tradeWords(lost: readonly string[], got: readonly string[]): string | null {
  const NOUN: Record<string, [string, string]> = { p: ['a pawn', 'pawns'], n: ['a knight', 'knights'], b: ['a bishop', 'bishops'], r: ['a rook', 'rooks'], q: ['the queen', 'queens'] };
  const VAL: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
  const words = (xs: readonly string[]): string | null => {
    if (!xs.length) return null;
    const count = new Map<string, number>();
    for (const x of xs) count.set(x, (count.get(x) ?? 0) + 1);
    const parts = [...count.entries()].sort((a, b) => VAL[b[0]] - VAL[a[0]]).map(([t, n]) => (n === 1 ? NOUN[t][0] : `${MISTAKE_NUMBER_WORDS[n] ?? String(n)} ${NOUN[t][1]}`));
    return andList(parts);
  };
  // The pieces traded over the line, both sides — never a net that cancels
  // like for like ("a rook and a knight for a knight").
  const l = words(lost);
  if (!l) return null;
  const g = words(got);
  return g ? `${l} for ${g}` : l;
}

/** A MISSED TACTIC, by the one classifier's motif, with the piece its line
 *  actually wins (net of what comes back). */
export const MISSED_MOTIF: SlotRecipe = S(['motif', 'tPiece', 'target'], [
  '{motif} was there to win their {tPiece} on {target}.',
  'Their {tPiece} on {target} could be won with {motif}.',
  'Look for {motif}: it would have won the {tPiece} on {target}.',
  'With {motif}, the {tPiece} on {target} would have fallen.',
  'The {tPiece} on {target} was there to be won by {motif}.',
]);

/** A queen the better move would have trapped (`queenNet` on the better
 *  move): every square it had is gone. */
export const TRAPPED_LESSON: SlotRecipe = S(['tPiece', 'target'], [
  'Their {tPiece} on {target} could be trapped: it had no safe square left.',
  'One move would have left their {tPiece} on {target} with nowhere to go.',
  'Their {tPiece} on {target} was short of squares, and it could be trapped.',
  'A piece with no way out is a target: their {tPiece} on {target}.',
  'Their {tPiece} on {target} could be caught with no safe square.',
]);

/** THE CAUSE READERS' LESSONS (`causeReaders`, `mistakeCause.causeReaderKey`):
 *  a move whose cost no material reason explains, told by what it gave away.
 *  `yours` names the board; `theirs` names nothing the student's next move
 *  could find. */
export type CauseReaderKey = 'retreat' | 'missed-tempo' | 'wrong-order' | 'freed-square' | 'defender-hit' | 'pawn-let-go' | 'bishop-shut' | 'rook-activity';
export const CAUSE_READER_LESSONS: Record<CauseReaderKey, { yours: SlotRecipe; theirs: SlotRecipe }> = {
  retreat: {
    yours: S(['piece'], ['Your {piece} went back home, and the time it spent coming out is gone.', 'A piece that goes back to its first rank gives the move away.', 'Your {piece} retreats for no reason, so you are a move behind.', 'Pieces belong forward: sending your {piece} back hands them a free move.', 'Nothing made the {piece} retreat, and the tempo is lost.']),
    theirs: S(['piece'], ['Their {piece} went back for no reason.', 'They retreated a piece nothing was chasing.', 'Their {piece} retreat gives you a free move.', 'They spent a move putting their {piece} back.', 'Nothing forced their {piece} back, so you are a move up.']),
  },
  'missed-tempo': {
    yours: S(['tPiece', 'target'], ['Hit their {tPiece} on {target} first. A quiet move let them breathe.', 'A move with tempo was there, hitting their {tPiece} on {target}.', 'Attack their {tPiece} on {target} before playing slowly.', 'Their {tPiece} on {target} could be hit, and the quiet move let it be.', 'You could hit their {tPiece} on {target}, and the quiet move let them off.']),
    theirs: S(['tPiece', 'target'], ['They could have hit your {tPiece} on {target}, and played quietly.', 'Your {tPiece} on {target} was there to attack, and they let it be.', 'They let you breathe when they could have hit your {tPiece} on {target}.', 'Their quiet move left your {tPiece} on {target} alone.', 'They passed up a move with tempo against your {tPiece} on {target}.']),
  },
  'wrong-order': {
    yours: S(['tPiece', 'target'], ['Force first: your {tPiece} to {target} comes before this move.', 'Your move was good one move later, after your {tPiece} to {target}.', 'Play the forcing move first, your {tPiece} to {target}, then this one.', 'Your {tPiece} to {target} first gains a move, and the order matters.', 'Your {tPiece} to {target} forces first, and this move comes after.']),
    theirs: S([], ['They had the right idea in the wrong order.', 'Their move was better one move later, after a forcing one.', 'They skipped the forcing move that should come first.', 'Their order cost them a move.', 'They played it a move too soon.']),
  },
  'freed-square': {
    yours: S(['target', 'tPiece', 'opSq'], ['Chasing that piece freed {target} for their {tPiece} on {opSq}.', 'A chase can hand them {target}, the square their {tPiece} on {opSq} needed.', 'A chased piece leaves {target} behind, and their {tPiece} on {opSq} takes it.', 'Their {tPiece} on {opSq} was in trouble, and now it has {target}.', 'Driving that piece off {target} gave their {tPiece} on {opSq} a way home.']),
    theirs: S([], ['Their chase freed a square your piece needed.', 'They drove your piece off and opened a way out for another.', 'Their move gave your stuck piece somewhere to go.', 'The square they chased you off is now your way out.', 'Their chase helped your piece in trouble.']),
  },
  'defender-hit': {
    yours: S(['tPiece', 'target', 'opPiece', 'opSq'], ['Hit the lone guard: the {opPiece} on {opSq} alone held their {tPiece} on {target}.', 'Attack the {opPiece} on {opSq} first, and the {tPiece} on {target} it holds falls.', 'One guard held their {tPiece} on {target}. Chase the {opPiece} on {opSq}.', 'Only the {opPiece} on {opSq} held their {tPiece} on {target}. Hit it.', 'Count the guards of their {tPiece} on {target}: only the {opPiece} on {opSq}.']),
    theirs: S([], ['They missed that your piece had only one guard.', 'They could have chased the one defender of your piece.', 'Your piece hung on a single guard, and they let it be.', 'They did not hit the defender of your attacked piece.', 'One guard held your piece, and they missed it.']),
  },
  'pawn-let-go': {
    yours: S(['pawn'], ['Your pawn on {pawn} is lost a few moves later.', 'A pawn can be lost in a short line: the one on {pawn}.', 'After the trades, your pawn on {pawn} has too few guards.', 'Look two moves ahead: the pawn on {pawn} falls there.', 'The pawn on {pawn} was guarded before. Now it goes.']),
    theirs: S([], ['Their move lets a pawn of theirs go.', 'A pawn of theirs falls a few moves on.', 'They leave a pawn short of guards.', 'Their move costs them a pawn in the line.', 'One of their pawns can be won now.']),
  },
  'bishop-shut': {
    yours: S(['target', 'pawn'], ['Your pawn on {pawn} blocks your own bishop on {target}.', 'The bishop on {target} is shut in behind the pawn on {pawn}.', 'Pawns on your bishop\'s colour block it: {target} has no squares now.', 'Your bishop on {target} lost its diagonal to the pawn on {pawn}.', 'A bishop behind its own pawns does little, like the one on {target}.']),
    theirs: S([], ['Their pawn move shuts in their own bishop.', 'Their bishop is stuck behind their pawns now.', 'They blocked their own bishop with a pawn.', 'Their bishop has nowhere to go after that pawn move.', 'Their pawn sits on its bishop\'s colour, right in its way.']),
  },
  'rook-activity': {
    yours: S(['target', 'file'], ['Rooks belong on open files, and yours left the {file}-file.', 'Your rook on {target} does less than it did on the {file}-file.', 'The open {file}-file is theirs to take now.', 'Your rook gave up the {file}-file for a quieter square.', 'A rook off the open file sits idle on {target}.']),
    theirs: S([], ['Their rook left the open file.', 'They gave up an open file with their rook.', 'Their rook is quieter where it went.', 'The open file is yours to take now.', 'Their rook stepped off its best line.']),
  },
};

/** A fork's targets and the piece it lands with, in words. */
export const FORK_LESSON: { yours: SlotRecipe } = {
  // Your missed fork: their two pieces, one move away from both.
  yours: S(['a', 'b'], [
      'Their {a} and {b} could both be hit by one move: a fork.',
      'One move hit their {a} and {b} at once. One had to fall.',
      'Their {a} and {b} stood one move from a fork.',
      'Two of their pieces, the {a} and the {b}, sat one fork apart.',
      'When one move hits two pieces, look for it: their {a} and {b}.',
    ]),
};

/** THE BETTER MOVE'S JOB, said as a principle — never the move (Learn names
 *  no move). Read from the better move on the board (`betterJob` in
 *  mistakeLesson); no job read → the slot is silent. */
export type BetterJob = 'cover-king' | 'force-mate' | 'take-loose' | 'save-piece' | 'guard-piece' | 'castle' | 'develop-threat' | 'develop' | 'take-attacker' | 'pawn-break' | 'push-passer' | 'king-up';
export const BETTER_JOBS: Record<BetterJob, { yours: SlotRecipe; theirs: SlotRecipe }> = {
  'cover-king': {
    yours: S([], ['Give the king room before anything else.', 'Make an escape square for the king first.', 'King safety first: open a square for it.', 'Clear a flight square for the king before attacking.', 'First give the king air, then play on.']),
    theirs: S([], ['They needed to give their king room first.', 'Their king needed an escape square before anything else.', 'Their first job was a flight square for the king.', 'King safety came first for them.', 'They had to give their king air.']),
  },
  'force-mate': {
    yours: S([], ['Start with the checks: they force the mate.', 'Check first, and keep checking to the mate.', 'The forcing checks came before any quiet move.', 'Begin with a check and the king has no way out.', 'Checks first: the mate was forced.']),
    theirs: S([], ['They had checks that forced mate.', 'Their checks led to a forced mate.', 'They could have mated by checking first.', 'A forced mate began with their check.', 'They missed checks that end the game.']),
  },
  'take-loose': {
    yours: S(['cap'], ['Take the loose {cap} before anything else.', 'Win the undefended {cap} first.', 'Capture the hanging {cap} while it\'s there.', 'A loose {cap} comes first: take it.', 'Pick up the free {cap} first.']),
    theirs: S(['cap'], ['They could have taken a loose {cap} first.', 'An undefended {cap} was there for them.', 'They left a free {cap} on the board.', 'Taking the loose {cap} was their job.', 'They passed up a hanging {cap}.']),
  },
  'save-piece': {
    yours: S(['tPiece'], ['Move the attacked {tPiece} to safety first.', 'Rescue the {tPiece} before anything else.', 'Get the {tPiece} out of danger first.', 'The attacked {tPiece} needed to move first.', 'First save the {tPiece}, then play on.']),
    theirs: S(['tPiece'], ['They needed to move their {tPiece} to safety.', 'Their {tPiece} had to get out of danger first.', 'Saving the {tPiece} was their first job.', 'Their attacked {tPiece} needed to move.', 'They had to rescue the {tPiece} first.']),
  },
  'guard-piece': {
    yours: S(['tPiece'], ['Guard the {tPiece} before you push on.', 'Add a defender to the {tPiece} first.', 'Cover the {tPiece} before anything else.', 'First protect the {tPiece}, then play on.', 'The {tPiece} needed one more guard first.']),
    theirs: S(['tPiece'], ['They needed to guard their {tPiece} first.', 'Their {tPiece} needed one more defender.', 'Protecting the {tPiece} was their job.', 'They had to cover the {tPiece} before anything else.', 'Their {tPiece} wanted a guard first.']),
  },
  castle: {
    yours: S([], ['Get the king castled before you attack.', 'Castle first, then start the play.', 'Tuck the king away before anything else.', 'King safety first: castle.', 'Castle the king, then bring the rest out.']),
    theirs: S([], ['They needed to castle first.', 'Their king wanted to castle before anything else.', 'Castling was their first job.', 'They should have tucked the king away.', 'Their king needed the safety of castling.']),
  },
  'develop-threat': {
    yours: S([], ['Develop with a threat first.', 'Bring a piece out with an attack on something.', 'Develop and threaten in one move.', 'A developing move that hits something comes first.', 'Get a piece out that also makes a threat.']),
    theirs: S([], ['They had a developing move with a threat.', 'Their best was to develop and attack at once.', 'They could have brought a piece out with a threat.', 'A developing threat was their move.', 'They needed to develop with tempo.']),
  },
  develop: {
    yours: S([], ['Bring out another piece first.', 'Develop a piece before anything else.', 'Get the pieces out first.', 'Finish your development first.', 'Another piece into play comes first.']),
    theirs: S([], ['They needed to bring out another piece.', 'Their development came first.', 'They should have got a piece out.', 'Another piece of theirs needed to come out.', 'Their job was to finish developing.']),
  },
  'take-attacker': {
    yours: S(['opPiece'], ['Take out the attacking {opPiece} first.', 'Remove the {opPiece} that does the damage.', 'Capture the attacker, the {opPiece}, before anything else.', 'Get rid of the attacking {opPiece} first.', 'The {opPiece} doing the attacking should go first.']),
    theirs: S([], ['They needed to take out your attacker.', 'Removing your attacking piece was their job.', 'They had to deal with your attacker first.', 'Their best was to capture the attacker.', 'They should have removed the attacking piece.']),
  },
  'pawn-break': {
    yours: S([], ['Strike at their pawns with a break first.', 'Open the position with a pawn break.', 'Hit their pawn chain with a pawn first.', 'A pawn break was the timely plan.', 'Challenge their pawns with a break.']),
    theirs: S([], ['They had a timely pawn break.', 'Their pawn break was the plan.', 'They needed to strike with a pawn.', 'A break against your pawns was their move.', 'They should have challenged your pawns.']),
  },
  'push-passer': {
    yours: S([], ['Push the passed pawn while its road is open.', 'Advance the free pawn first.', 'The passed pawn wants to move: push it.', 'Run with the passed pawn first.', 'A passed pawn should be pushed while it can.']),
    theirs: S([], ['They needed to push their passed pawn.', 'Their free pawn wanted to run.', 'Advancing the passed pawn was their job.', 'Their passed pawn should have moved.', 'They let their passed pawn stand still.']),
  },
  'king-up': {
    yours: S([], ['Bring the king toward the middle first.', 'In the ending, march the king forward.', 'Activate the king before anything else.', 'The king belongs nearer the centre now.', 'Walk the king into the game.']),
    theirs: S([], ['Their king needed to come forward.', 'They had to activate their king.', 'Their king belonged nearer the centre.', 'They should have walked the king up.', 'Their king needed to join the ending.']),
  },
};

/** THE THEIR-SEAT FORMS — their mistake, told to the student. Never a square
 *  the student can now strike (that is the student's next move): their piece
 *  by type, or the idea. A cause with no row here is silent on their seat. */
export const THEIR_SEAT: Partial<Record<MistakeCauseKind, { lesson: SlotRecipe; consequence: SlotRecipe | null }>> = {
  'allowed-mate': {
    lesson: S([], ['Their king is boxed in, with checks it can\'t block coming.', 'Their move leaves their king with no room.', 'Their king has no escape square now.', 'Their king is short of air, and that decides before material.', 'Their move lets their king get trapped.']),
    consequence: null,
  },
  'king-hunt': {
    lesson: S([], ['Their king has lost its pawn cover.', 'Their move opens up their own king.', 'Their king\'s shield is gone.', 'Without its pawns, their king is a target.', 'Their king stands bare now.']),
    consequence: null,
  },
  'took-guarded': {
    lesson: S([], ['They took a piece that was guarded, so it wasn\'t free.', 'Their capture runs into a recapture.', 'They grabbed something you could take back.', 'Their capture forgot to count the recapture.', 'The piece they took was defended.']),
    consequence: S(['what'], ['The trade costs them {what}.', 'They lose {what} in the exchange.', 'When it settles, they\'ve given up {what}.', 'Their grab costs {what}.', 'They end up losing {what}.']),
  },
  'eyed-guarded': {
    lesson: S([], ['Their attack hits a piece of yours that is guarded enough.', 'They aimed at something you had defended.', 'Their threat wins nothing: your piece is covered.', 'They attacked a guarded piece.', 'Their move looks at a piece that is safe.']),
    consequence: null,
  },
  'answered-by-check': {
    lesson: S(['tPiece'], ['Their move leaves their {tPiece} open to a check that also hits it.', 'A check of yours can hit their {tPiece} at the same time.', 'Their {tPiece} can be hit by a check with a second threat.', 'They left their {tPiece} where a check also attacks it.', 'One check can attack their king and their {tPiece}.']),
    consequence: S(['what'], ['That check can win {what} back.', 'Their grab can cost {what}.', 'The check takes back {what}.', 'It can end with them losing {what}.', 'A check nets {what} back.']),
  },
  'left-hanging': {
    lesson: S(['tPiece'], ['Their {tPiece} was left with nothing guarding it.', 'Their {tPiece} stands unguarded.', 'They left their {tPiece} loose.', 'Nothing of theirs covers their {tPiece} now.', 'Their {tPiece} has no defender.']),
    consequence: null,
  },
  'abandoned-defender': {
    lesson: S(['tPiece'], ['Their move pulled the guard away from their {tPiece}.', 'Their {tPiece} lost its only defender.', 'The piece that guarded their {tPiece} walked away.', 'Their {tPiece} is unguarded now that its defender moved.', 'They moved the piece that held their {tPiece}.']),
    consequence: null,
  },
  'abandoned-fork-square': {
    lesson: S([], ['Their move left a fork square unguarded.', 'They stopped guarding a square where one jump hits two pieces.', 'A square that forks two of their pieces is open now.', 'Their move uncovered a knight fork square.', 'One of their fork squares lost its guard.']),
    consequence: null,
  },
  'walks-into-fork': {
    lesson: S([], ['Their pieces now stand where one move hits two of them.', 'Their move lines two pieces up for a fork.', 'Two of their pieces are a fork apart.', 'They put two pieces where one move attacks both.', 'Their move walks into a fork.']),
    consequence: null,
  },
  'allowed-tactic': {
    lesson: S(['motif'], ['Their move leaves room for {motif} on your side.', 'After their move, you have {motif}.', 'Their pieces now stand where {motif} works for you.', 'Their move sets up {motif} for you.', 'There is {motif} for you after that.']),
    consequence: S(['what'], ['It can win {what}.', 'That tactic nets {what}.', 'It costs them {what}.', 'They can lose {what}.', 'There is {what} to be won.']),
  },
  'allowed-capture': {
    lesson: S(['tPiece'], ['Their {tPiece} is short of defenders after that move.', 'Their move leaves their {tPiece} loose.', 'Their {tPiece} can be won after that.', 'They left their {tPiece} without enough guards.', 'Their {tPiece} is the weak point now.']),
    consequence: S(['what'], ['There is {what} to be won.', 'It can cost them {what}.', 'They can lose {what}.', 'Their move gives away {what}.', 'That drops {what}.']),
  },
  'allowed-threat': {
    lesson: S(['tPiece'], ['Their move leaves their {tPiece} open to an attack with tempo.', 'Their {tPiece} can be hit with gain of time.', 'They left their {tPiece} where it can be chased.', 'Their {tPiece} becomes a target with tempo.', 'Their {tPiece} can be attacked and must move.']),
    consequence: null,
  },
  'ignored-threat': {
    lesson: S(['tPiece', 'target', 'opPiece'], ['They left their {tPiece} on {target} under attack, and your {opPiece} takes it.', 'Their {tPiece} on {target} was attacked, and your {opPiece} wins it.', 'They ignored the threat: your {opPiece} takes their {tPiece} on {target}.', 'Their move left the {tPiece} on {target} for your {opPiece}.', 'The attack on their {tPiece} on {target} went unanswered, so your {opPiece} takes it.']),
    consequence: null,
  },
  stalemate: {
    lesson: S([], ['Their move leaves your king no move and no check: stalemate.', 'They stalemated your king.', 'Your king has no legal move, and it isn\'t check.', 'Their move ends the game in stalemate.', 'They boxed your king in without check.']),
    consequence: S([], ['The game is drawn.', 'It\'s a draw on the spot.', 'Their win turns into a draw.', 'Half a point comes your way.', 'The game ends level.']),
  },
  'technique-broken': {
    lesson: S(['n'], ['They broke the ending\'s rule: {n}.', 'Their move breaks the method: {n}.', 'The ending has a rule, {n}, and they left it.', 'They ignored the ending\'s rule: {n}.', 'Their move goes against the rule: {n}.']),
    consequence: null,
  },
  'passer-handed': {
    lesson: S([], ['Their move lets one of your pawns run free.', 'You have a passed pawn after their move.', 'Their move clears the road for a pawn of yours.', 'One of your pawns is passed now.', 'They let a pawn of yours loose.']),
    consequence: S(['n'], ['It is {n} squares from queening.', 'Your free pawn has {n} squares to go.', 'A queen is {n} steps away.', 'It needs {n} moves to queen.', '{n} squares stand between it and a queen.']),
  },
  'compensation-lost': {
    lesson: S(['down'], ['They gave {down} for an attack, then let it stop.', 'Their quiet move lets the attack fade, {down} down.', 'Down {down}, they stopped asking questions.', 'They invested {down} and then played slowly.', 'Their attack needed every move, and they paused.']),
    consequence: S(['down'], ['Now they are just {down} down.', 'You get time to regroup, {down} up.', 'The pressure is gone, and so is their {down}.', 'They\'re simply {down} short now.', 'You can consolidate the extra {down}.']),
  },
  'traded-into-target': {
    lesson: S([], ['Their trade leaves one of their pawns weak.', 'After the trade, a pawn of theirs has no friends.', 'Their swap leaves a lonely pawn behind.', 'The trade gives them a weak pawn.', 'Their pawn structure is worse after the trade.']),
    consequence: null,
  },
  'colour-conceded': {
    lesson: S(['colour'], ['Their {colour}-squared bishop is gone, so their {colour} squares are weak.', 'They traded off their {colour}-squared bishop and its squares with it.', 'Without their {colour}-squared bishop, the {colour} squares are yours.', 'Their last {colour}-squared bishop has left the board.', 'They gave up the bishop that held the {colour} squares.']),
    consequence: null,
  },
  'tempo-wasted': {
    lesson: S(['piece'], ['Their {piece} move forces nothing.', 'You can ignore their {piece} move.', 'Their {piece} moved without a threat.', 'Their {piece} move asks nothing of you.', 'The {piece} move gives you a free hand.']),
    consequence: null,
  },
};

/** The positional forms for their seat, by tag (no square named). */
export const POSITIONAL_THEM: Partial<Record<Exclude<MisconceptionTagId, 'other'>, { lesson: SlotRecipe; consequence: SlotRecipe | null }>> = {
  'weakened-king-safety': {
    lesson: S([], ['Their king has less cover than before.', 'Their move weakens their own king.', 'Their king is more open now.', 'Their king lost some of its shelter.', 'They loosened the pawns around their king.']),
    consequence: null,
  },
  'king-stuck-center': {
    lesson: S([], ['Their king is still in the middle.', 'They left their king uncastled in the centre.', 'Their king hasn\'t castled yet.', 'Their king stands on the open middle.', 'Their king is stuck in the centre.']),
    consequence: null,
  },
  'misplaced-piece': {
    lesson: S(['tPiece'], ['Their {tPiece} has few squares there.', 'Their {tPiece} is out of play.', 'They put their {tPiece} where it does little.', 'Their {tPiece} sits idle.', 'Their {tPiece} reaches little from there.']),
    consequence: null,
  },
  'tempo-handed': {
    lesson: S([], ['Their move gives one of your pieces more room.', 'They freed one of your pieces.', 'Your pieces breathe more after their move.', 'Their move opens lines for your pieces.', 'One of your pieces is unboxed now.']),
    consequence: null,
  },
  'passive-rook': {
    lesson: S([], ['Their rook stays behind its pawns.', 'They left an open file to you.', 'Their rook misses the open file.', 'Their rook isn\'t on an open line.', 'Their rook does little where it stands.']),
    consequence: null,
  },
  'passive-king-endgame': {
    lesson: S([], ['Their king stays back in the ending.', 'Their king is far from the action.', 'They kept the king passive in the endgame.', 'Their king isn\'t walking toward the centre.', 'Their king sits back while the ending is decided.']),
    consequence: null,
  },
};

export function fillStem(stem: string, fills: Fills): string {
  return stem.replace(/\{(\w+)\}/g, (_, k: string) => fills[k as FillKey] ?? `{${k}}`);
}

/** Said one slot: rotated on `key`, skipping a stem the previous turn said
 *  (`avoid`), or null when a field it needs is missing. Returns the stem
 *  used, so the next turn can avoid it. */
export function renderMistakeSlot(r: SlotRecipe | null | undefined, fills: Fills, key: number, avoid: ReadonlySet<string> = new Set()): { text: string; stem: string } | null {
  if (!r || !r.stems.length) return null;
  if (r.needs.some((k) => !fills[k])) return null;
  for (let i = 0; i < r.stems.length; i += 1) {
    const stem = rotateStem(r.stems, key + i);
    if (avoid.has(stem) && i < r.stems.length - 1) continue;
    return { text: openSentence(fillStem(stem, fills)), stem };
  }
  return null;
}

/** THEIR MOVE, ONCE PLAYED (refinement 4): the consequence may name it in
 *  words ("their king took back on f7") — it is past, never the student's
 *  next move. Used with a loss (`what`). */
export const THEIR_MOVE_CONSEQUENCE: SlotRecipe = S(['theirMove', 'what'], [
  'Then {theirMove}, and you\'ve lost {what}.',
  '{theirMove}: that costs {what}.',
  'When {theirMove}, that was {what} lost.',
  'After {theirMove}, you\'ve given up {what}.',
  '{theirMove}, which costs {what}.',
]);

/** AN EMPTY CHECK (`emptyCheckAt`): what answered it, and that it won
 *  nothing. `answer`: "block" or "king step". */
export const EMPTY_CHECK_LESSON: SlotRecipe = S(['piece', 'answer'], [
  'Your {piece} gave a check that a simple {answer} ends. Nothing was won.',
  'A check met by a {answer} wins nothing: your {piece} spent a move.',
  'Your {piece}\'s check is answered by a {answer}, and the move is gone.',
  'Checks only help when they win something. A {answer} ends this one.',
  'A {answer} answers the check, and your {piece} gained nothing.',
]);

/** THE GOOD DECISION (refinement 1): one line on why a found decision worked,
 *  only while that skill is red or grey. No move named. */
export type GoodDecision = 'only-move' | 'prophylaxis';
export const GOOD_DECISION: Record<GoodDecision, SlotRecipe> = {
  'only-move': S(['gives'], [
    'Only one move held here, and you found it: the rest {gives}.',
    'That was the only move. All the others {gives}.',
    'One move kept it together, and the others {gives}.',
    'You found the one move: all the others {gives}.',
    'Nothing else worked here. The other moves {gives}.',
  ]),
  prophylaxis: S(['victim'], [
    'You stopped their idea before it came: your {victim} stays safe.',
    'Prevention first: their plan against your {victim} is off.',
    'You saw their threat to your {victim} coming and took it away.',
    'Stopping their move against your {victim} was the right call.',
    'Their idea against your {victim} never gets started now.',
  ]),
};

// ── THE STRUCTURE'S PLANS (`structureOf` → `planOf`) ───────────────────────
/** One structural plan in players' words, rotated on the board. `whose` is
 *  "your"/"their"; `names` false keeps the student's own move unnamed (the
 *  square and the target only). `later`: said as a plan for later. */
export function structurePlanWords(
  p: { kind: 'chain' | 'minority' | 'expansion' | 'majority' | 'isolani' | 'square' | 'bad-bishop' | 'two-weaknesses' | 'regroup' | 'king-blocked' | 'passive-defence'; squares?: readonly string[]; key: { from: string; to: string; hits: string | null } | null; first: { from: string; to: string } | null; target: string | null; piece?: { type: string; square: string }; owns?: boolean },
  whose: 'your' | 'their',
  names: boolean,
  key: number,
  later = false,
): string | null {
  const Whose = whose === 'your' ? 'Your' : 'Their';
  const theirs = whose === 'your' ? 'their' : 'your';
  const pawnOf = (from: string): string => `${from[0]}-pawn`;
  const lead = later ? `${Whose} plan for later` : `${Whose} plan`;
  switch (p.kind) {
    case 'chain': {
      if (!p.key?.hits) return null;
      const how = names ? p.key.to : `the ${pawnOf(p.key.from)}`;
      return rotateStem([
        `${lead}: strike at the base of ${theirs} pawn chain, ${how} hitting ${p.key.hits}.`,
        `${lead} is to hit the chain at its base: ${how} against ${p.key.hits}.`,
        `${lead}: the pawn on ${p.key.hits} holds ${theirs} chain up, so ${how} goes after it.`,
      ], key);
    }
    case 'minority': {
      if (!p.key?.hits) return null;
      return rotateStem([
        `${lead} is the minority attack: the b-pawn runs to ${p.key.to} at the pawn on ${p.key.hits}.`,
        `${lead}: two pawns against three, the b-pawn to ${p.key.to} to break up ${p.key.hits}.`,
      ], key);
    }
    case 'expansion': {
      if (!p.key?.hits || !p.first) return null;
      const brk = names ? p.key.to : `the ${pawnOf(p.key.from)}`;
      // The pawn that gains the space is named by its file, never its square:
      // the break and its target are the two squares the plan is about.
      const gain = `the ${pawnOf(p.first.from)}`;
      return rotateStem([
        `${lead}: the break ${brk} at ${p.key.hits}, once ${gain} has taken queenside space.`,
        `${lead} is the break at ${p.key.hits} with ${brk}, after ${gain} gains space.`,
      ], key);
    }
    case 'majority': {
      if (!p.key) return null;
      const wing = p.key.from.charCodeAt(0) <= 99 ? 'queenside' : 'kingside';
      return rotateStem([
        `${lead}: push the ${wing} majority, the ${pawnOf(p.key.from)} first, to make a passed pawn.`,
        `${lead} is a passed pawn from the ${wing} majority, starting with the ${pawnOf(p.key.from)}.`,
      ], key);
    }
    case 'isolani': {
      if (!p.target) return null;
      return p.owns
        ? rotateStem([`${lead}: use the open lines around the isolated pawn on ${p.target}, and keep pieces on.`, `${lead}: activity first, with the isolated pawn on ${p.target} backing the pieces.`], key)
        : rotateStem([`${lead}: blockade the isolated pawn on ${p.target}, then trade pieces toward it.`, `${lead}: hold the square in front of the isolated pawn on ${p.target}, then win it.`], key);
    }
    case 'square': {
      if (!p.target || !p.piece) return null;
      return rotateStem([
        `${lead}: the fight for ${p.target}. No pawn of ${theirs} can cover it, and ${whose} ${PIECE_WORD[p.piece.type] ?? 'piece'} on ${p.piece.square} wants it.`,
        `${lead} is ${p.target}: ${whose} pieces cover it more, and the ${PIECE_WORD[p.piece.type] ?? 'piece'} on ${p.piece.square} can land there.`,
      ], key);
    }
    case 'bad-bishop': {
      if (!p.piece) return null;
      return rotateStem([
        `${Whose} bishop on ${p.piece.square} is bad: its own pawns are fixed on its colour. Trade it off.`,
        `${Whose} bishop on ${p.piece.square} is stuck behind its own pawns. ${lead}: trade it, or free its colour.`,
      ], key);
    }
    case 'two-weaknesses': {
      const [a, b] = p.squares ?? [];
      if (!a || !b) return null;
      return rotateStem([
        `${lead}: two weak pawns, on ${a} and ${b}. Press ${a} first, then switch to ${b}.`,
        `${lead} is the second weakness: tie ${theirs} pieces to ${a}, then go after ${b}.`,
      ], key);
    }
    case 'regroup': {
      return rotateStem([
        `${lead}: the centre is locked and no pawn break works yet. Improve the pieces first.`,
        `${lead}: no break is ready, so regroup the pieces to better squares before opening lines.`,
      ], key);
    }
    case 'king-blocked': {
      if (!p.piece) return null;
      const w = PIECE_WORD[p.piece.type] ?? 'piece';
      return rotateStem([
        `${lead}: move the ${w} off ${p.piece.square}, then castle. It is the one piece in the king's way.`,
        `${Whose} own ${w} on ${p.piece.square} blocks castling. ${lead}: develop it, then castle.`,
      ], key);
    }
    case 'passive-defence': {
      return rotateStem([
        `${lead}: defend. Keep every piece guarded and trade off the attackers.`,
        `${lead} is to hold: no loose pieces, and swap the pieces that attack.`,
      ], key);
    }
  }
}
const PIECE_WORD: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** The masters' break as a plan: "Their plan in the master games: the break
 *  …c5." `brk` is the move, or the pawn when the student's move is held. */
export function mastersBreakPlanWords(mine: boolean, brk: string): string {
  return `${mine ? 'Your' : 'Their'} plan in the master games: the break ${brk}.`;
}

// ── THE THREE THREAT COMPUTERS (rebuilt 2026-11-27): the discovered attack,
// the answering move, your own threat. Each computer returns data; the words
// are written here. `names`: the move may be named (a read the student asked
// for, Review, a lesson); Learn passes false for a move of the student's that
// is still to play, and the sentence says the idea with no move in it.
const THREAT_PIECE: Readonly<Record<string, string>> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** A discovered attack that wins by force (`discoveredAttack`), from the
 *  student's seat. `mine`: the student plays it. */
export function discoveredAttackWords(
  d: { san: string; uncovered: { square: string; piece: string }; target: { square: string; piece: string }; mate: boolean },
  mine: boolean, names: boolean, key: number,
): string {
  const own = mine ? 'your' : 'their';
  const foe = mine ? 'their' : 'your';
  const opens = `${own} ${THREAT_PIECE[d.uncovered.piece]} on ${d.uncovered.square} at ${foe} ${THREAT_PIECE[d.target.piece]} on ${d.target.square}`;
  const holds = d.mate ? 'every reply runs into mate' : mine ? 'every reply still loses them material' : 'every reply still loses you material';
  if (!mine) {
    return rotateStem([
      `Watch for their discovered attack: ${d.san} would uncover ${opens}, and ${holds}.`,
      `Their ${d.san} is a discovered attack. It uncovers ${opens}, and ${holds}.`,
    ], key);
  }
  return names
    ? rotateStem([
      `${d.san} is a discovered attack. It uncovers ${opens}, and ${holds}.`,
      `A discovered attack is here: ${d.san} opens ${opens}, and ${holds}.`,
    ], key)
    : rotateStem([
      `A discovered attack is here. One move opens ${opens}, and ${holds}.`,
      `Look for the discovered attack: one move opens ${opens}, and ${holds}.`,
    ], key);
}

/** The one answer to a threat (`answeringMove`), from the student's seat.
 *  `mine`: the student must answer it. */
export function answeringMoveWords(
  a: { san: string; target: { square: string; piece: string }; failed: number },
  mine: boolean, names: boolean, key: number,
): string {
  const piece = `${mine ? 'your' : 'their'} ${THREAT_PIECE[a.target.piece]} on ${a.target.square}`;
  const others = a.failed === 1 ? 'The other natural answer loses it.' : `The other ${countWord(a.failed)} natural answers all lose it.`;
  return names
    ? rotateStem([`Only ${a.san} saves ${piece}. ${others}`, `${a.san} is the one answer for ${piece}. ${others}`], key)
    : rotateStem([`Only one move saves ${piece}. ${others}`, `${openSentence(piece)} has one answer. ${others}`], key);
}

/** THEIR PASSER'S ROAD (`passerRoadClear`): nothing stands between their
 *  passed pawn and its queening square. Squares nearest first. */
export function renderPasserRoad(pawn: string, road: readonly string[]): string {
  return `Nothing stands in the way of their pawn on ${pawn}: ${andList([...road])} are all empty, a clear road to queening.`;
}

/** What the student's move now threatens (`ownThreat`), with the move that
 *  carries it out. */
export function ownThreatWords(
  o: { carry: { san: string }; won: { square: string; piece: string } | null; mate: boolean; trap?: boolean },
  names: boolean, key: number,
): string {
  if (o.trap && o.won) {
    const caged = `their ${THREAT_PIECE[o.won.piece]} on ${o.won.square}`;
    return names
      ? rotateStem([`Your move threatens ${o.carry.san} next, and ${caged} has no square left — it is trapped.`, `Now ${o.carry.san} would trap ${caged}: every square it has is covered.`], key)
      : rotateStem([`Your move sets a trap: one quiet move next and ${caged} has no square left.`, `Now ${caged} is one quiet move from being trapped.`], key);
  }
  if (o.mate) {
    return names
      ? rotateStem([`Your move now threatens mate with ${o.carry.san}.`, `Your move sets up ${o.carry.san}, and that is mate.`], key)
      : rotateStem(['Your move now threatens mate in one.', 'Your move sets up a mate in one.'], key);
  }
  const won = o.won ? `their ${THREAT_PIECE[o.won.piece]} on ${o.won.square}` : 'material';
  // The carrying move takes the piece it wins: the capture is said once, in
  // piece words — "Nxf2, winning their queen on f2" says it twice (SAY A
  // CAPTURE ONCE, `captureSaidOnce.gate`).
  if (o.won && o.carry.san.includes('x') && o.carry.san.replace(/[+#]$/, '').replace(/=[QRBN]$/, '').endsWith(o.won.square)) {
    return names
      // The square is in the move already ("exf6"): the piece is said by
      // name only, so f6 is not said twice (robotic-count square-repeat).
      ? rotateStem([`Your move now threatens ${o.carry.san}, winning their ${THREAT_PIECE[o.won.piece]}.`, `Your move sets up ${o.carry.san}, and their ${THREAT_PIECE[o.won.piece]} is lost.`], key)
      : rotateStem([`Your move now threatens to take ${won}.`, `Your move sets up a capture of ${won}.`], key);
  }
  return names
    ? rotateStem([`Your move now threatens ${o.carry.san}, winning ${won}.`, `Your move sets up ${o.carry.san}, and that wins ${won}.`], key)
    : rotateStem([`Your move now threatens to win ${won}.`, `Your move sets up a win of ${won}.`], key);
}

/** THE PASS THREAT (`passThreat`): what they had if the student had passed,
 *  and that the move played stopped it. Past tense in EVERY form — the claim
 *  is about the board before the move (a present "Pass there and their knight
 *  takes your rook on a1" was read against a board whose rook had left a1,
 *  the corpus sweep 2026-12-04). Review's register; the
 *  piece words and the square come from the computer, never the prose. */
export function renderPassThreat(t: { kind: 'mate' | 'wins'; attacker: string; victim: string | null; square: string; stem: number }): string {
  return t.kind === 'mate'
    ? rotateStem([
      `If you had passed, their ${t.attacker} to ${t.square} would have been mate. Your move stopped it.`,
      `Had you passed, their ${t.attacker} would have mated on ${t.square}. Your move took that away.`,
    ], t.stem)
    : rotateStem([
      `If you had passed, their ${t.attacker} would have taken your ${t.victim} on ${t.square}. Your move stopped it.`,
      `Had you passed, their ${t.attacker} would have taken your ${t.victim} on ${t.square}. Your move answered it.`,
    ], t.stem);
}

/** THE MANEUVER READS (`boardComputers.maneuvers`): one idea a sentence, each
 *  naming the piece and its squares. Worded here because one renderer writes
 *  every teaching sentence; the computer only says which maneuver it found. */
export type ManeuverWords =
  | { kind: 'xray'; slider: string; sliderPiece: string; target: string; targetPiece: string; blocker: string }
  | { kind: 'reroute'; from: string; to: string; via: string | null }
  | { kind: 'reroute-held'; from: string; to: string }
  | { kind: 'lift'; rook: string; to: string }
  | { kind: 'lift-held'; rook: string }
  | { kind: 'fianchetto'; bishop: string }
  | { kind: 'blockade'; piece: string; blocker: string; pawn: string; passed: boolean };
export function renderManeuver(m: ManeuverWords): string {
  switch (m.kind) {
    case 'xray': return `Your ${PIECE_NAMES[m.sliderPiece] ?? 'piece'} on ${m.slider} already looks through to their ${PIECE_NAMES[m.targetPiece] ?? 'piece'} on ${m.target} — only the piece on ${m.blocker} is in the way.`;
    case 'reroute': return `Your knight on ${m.from} belongs on ${m.to}${m.via ? `, and it gets there through ${m.via}` : ''}.`;
    case 'reroute-held': return `Your knight on ${m.from} has a better square waiting on ${m.to}.`;
    case 'lift': return `Your rook on ${m.rook} can lift to ${m.to} and swing across.`;
    case 'lift-held': return `Your rook on ${m.rook} has a way off the back rank — look for the lift.`;
    case 'fianchetto': return `Your bishop on ${m.bishop} rakes the long diagonal — that is the piece this whole setup is built around.`;
    case 'blockade': return `Your ${m.piece} on ${m.blocker} blockades their ${m.passed ? 'passed ' : ''}pawn on ${m.pawn}: in front of a pawn it can never be driven off by one.`;
  }
}

/** THE STOP (`boardComputers.takesAway`), two sentences: the stop, then what it
 *  stops ("Their a6 takes b5 away. Bb5 would pin their knight on c6."). */
export function renderStop(lead: string, stopSan: string, why: string): { text: string } {
  return { text: `${lead}. ${stopSan} ${why}.` };
}

// ── THE SPEEDRUN READS, 2026-12-05 (the choice-turn work on his 24 games) ──
// Each computer returns data; these write its sentence. Habit lines are fixed
// words on purpose: the same words every time is how a habit is built.


/** THE ISOLATED d-PAWN's rules (`structureRules`), from the student's seat:
 *  `owner*` is the side with the pawn, `other*` the side playing against it. */
export interface IqpRuleWords {
  key: 'iqp-owner' | 'iqp-coming' | 'iqp-tempo' | 'rook-pair';
  ownerWhose: 'your' | 'their';
  ownerWho: 'you' | 'they';
  otherWho: 'you' | 'they';
  /** The d-pawn, and for `coming`/`tempo` the c-pawn the other side takes. */
  pawn: string;
  cPawn: string | null;
  /** `tempo`: the bishop's home square, which takes back on the c-pawn's square. */
  home: string | null;
}
export function renderIqpRule(w: IqpRuleWords): string {
  switch (w.key) {
    case 'iqp-owner': return `${w.ownerWho === 'you' ? 'You' : 'They'} want to keep the pieces on and play actively: the pawn on ${w.pawn} gives ${w.ownerWhose} pieces the squares beside it, and every trade makes it weaker.`;
    case 'iqp-coming': return `Once ${w.otherWho} take on ${w.cPawn}, ${w.ownerWhose} pawn on ${w.pawn} will stand alone — an isolated pawn that ${w.otherWho} can play against.`;
    case 'rook-pair': return w.ownerWho === 'you'
      ? 'With two pieces against a rook, keep the other pair of rooks on: your rook holds your minor pieces together and meets their rook when it swings from side to side.'
      : 'With a rook against their two pieces, trading the other pair of rooks helps you: without their rook, their minor pieces are harder to hold together.';
    case 'iqp-tempo': return `No rush to take on ${w.cPawn}: ${w.ownerWhose} bishop on ${w.home} would take back in one move. Wait until it has moved — then the capture makes it move twice, and ${w.otherWho} win a tempo.`;
  }
}

/** WHAT THEIR MOVE GAVE UP (`lostSquares`): the square their moved piece no
 *  longer guards, and the student's piece that steps onto it. */
export function renderLostSquare(w: { piece: string; from: string; square: string; reachPiece: string }): string {
  return w.piece === 'pawn'
    ? `Their ${w.from[0]}-pawn moved up, so it no longer guards ${w.square} — and your ${w.reachPiece} can step in.`
    : `Their ${w.piece} left ${w.from}, and ${w.square} lost its guard — your ${w.reachPiece} can jump in.`;
}

/** THEIR BREAK, COUNTED (`breakReady`): the push their move prepares, and the
 *  student's attackers on its square against their guards. */
export function renderBreakNotReady(w: { san: string; push: string; square: string; against: number; support: number }): string {
  return `Their ${w.san} prepares ${w.push}, but you hit ${w.square} ${countWord(w.against)} times to their ${countWord(w.support)} — the push isn't ready yet.`;
}

/** THE ROAD NOT TAKEN (`roadNotTaken`): the masters' other main move here
 *  leads into another opening. The opening names come in already worded
 *  (`openingInWords`); the move played is named only where the surface may. */
export function renderRoadNotTaken(w: { alt: string; altWords: string; played: string; playedWords: string; mine: boolean; names: boolean }, key: number): string {
  const keeps = w.names ? `${w.mine ? 'Your' : 'Their'} ${w.played} keeps it ${w.playedWords}.` : `${w.mine ? 'Your' : 'Their'} move keeps it ${w.playedWords}.`;
  // Where no move is named (Learn), the road is said by where it leads.
  if (!w.names) return `The other main road here led into ${w.altWords}. ${keeps}`;
  return rotateStem([
    `The other main road here was ${w.alt}, which turns the game into ${w.altWords}. ${keeps}`,
    `${w.mine ? 'You' : 'They'} had two roads here: ${w.alt} leads into ${w.altWords}. ${keeps}`,
  ], key);
}

/** THE POISONED-PAWN CHECK (`queenGrab`): the student's queen took a flank
 *  pawn; the count of its squares after the grab is the answer. */
export function renderQueenGrab(w: { square: string; exits: number }): string {
  return `Before a queen grabs a pawn like this, ask one question: can it be trapped? From ${w.square} it has ${countWord(w.exits)} squares to go to${w.exits >= 3 ? ' — too many to be caught at once' : ' — count them carefully'}.`;
}

/** AFTER A RUN OF TRADES (`tradeRun`): the habit, fixed words. */
export function renderTradeRunHabit(): string {
  return 'After a run of trades, look at the board fresh: what is loose now, and what does their last capture hit?';
}

/** THE LINES COMPARED (`choiceTurn.lineCompare`): the move played, the line
 *  that refutes it, what it costs — and the better move. */
export function renderLineCompare(w: { played: string; best: string; moves: readonly string[]; lost: readonly string[]; took: readonly string[]; who: 'you' | 'they'; whose: 'your' | 'their'; block?: { square: string; piece: string; check: string; by: string } }): string | null {
  const raw = tradeWords(w.lost, w.took);
  if (!raw) return null;
  const what = raw.replace(/^the queen/, `${w.whose} queen`);
  const verb = /\bfor\b/.test(what) ? 'give up' : 'lose';
  // The better king move leaves a square free: the piece that blocks there.
  const why = w.block ? ` On ${w.block.square} the king stands on the square ${w.whose} ${PIECE_NAMES[w.block.piece] ?? 'piece'} needs: after ${w.best}, the check ${w.block.check} is blocked with ${w.block.by}.` : '';
  return `After ${w.moves.slice(0, 7).join(' ')}, ${w.who} ${verb} ${what}. ${w.best} keeps it.${why}`;
}

/** WHY A FROZEN PAWN CANNOT HELP ITSELF (`frozenTarget`): a man in front of
 *  it, or a step forward that only drops it to the pawn on `by`. */
export function renderFrozenStuck(stuck: { how: 'blocked' } | { how: 'covered'; by: string }, pieceOwn: string, key: number): string {
  return stuck.how === 'blocked'
    ? rotateStem([
      'It cannot move, and no pawn can come to its aid.',
      'It is frozen in place, and no pawn can step up to guard it.',
    ], key)
    : rotateStem([
      `It cannot step forward without ${pieceOwn} pawn on ${stuck.by} taking it, and no pawn can come to its aid.`,
      `A step forward only drops it to ${pieceOwn} pawn on ${stuck.by}, and no pawn can step up to guard it.`,
    ], key);
}

/** THE TRADE THE BETTER MOVE AVOIDS (`choiceTurn.tradeCompare`): the move, the
 *  pieces that come off along its line, what that does to the attack, and the
 *  move that keeps them. `mine`: the mover is the student. */
export function renderTradeCompare(w: { played: string; best: string; mover: 'w' | 'b'; moves: readonly string[]; piece: string; king: string; mine: boolean }): string {
  const dot = (san: string, i: number): string => ((w.mover === 'b') === (i % 2 === 0) ? `…${san}` : san);
  const plural = `${PIECE_NAMES[w.piece] ?? 'piece'}s`;
  const rest = w.moves.slice(1).map((m, i) => dot(m, i + 1)).join(' ');
  return `${dot(w.played, 0)} trades the ${plural}: after ${rest}, ${w.mine ? 'your' : 'their'} attack on ${w.mine ? 'their' : 'your'} king on ${w.king} has one piece fewer. ${dot(w.best, 0)} keeps the ${plural} on.`;
}

/** NOT YET, FIRST THIS (`choiceTurn.moveOrder`). */
export function renderMoveOrder(w: { played: string; first: string; cost: { moves: readonly string[]; lost: readonly string[]; took: readonly string[]; who: 'you' | 'they'; whose: 'your' | 'their' } | null }): string {
  const head = `${w.played} is the right idea in the wrong order: first ${w.first}, then ${w.played}.`;
  if (!w.cost || !w.cost.moves.length) return head;
  const raw = tradeWords(w.cost.lost, w.cost.took);
  if (!raw) return head;
  const what = raw.replace(/^the queen/, `${w.cost.whose} queen`);
  // His "timing decides: the idea can be right and the execution wrong": said
  // where the order has its price on the board.
  return `${head} Played right away, after ${w.cost.moves.slice(0, 6).join(' ')} ${w.cost.who} ${/\bfor\b/.test(what) ? 'give up' : 'lose'} ${what}.`;
}

// ── THEIR IDEA, ASKED THEN ANSWERED (David 2026-12-06, his Scandinavian
// speedrun 0:58: "what is his next move going to be … he wants to go bishop
// g4"). No hint line: "the facts around what you should play are enough to
// lead someone to find the right move. like danya does". ──
const THEIR_IDEA_ASK = ['What do they want here?', "What's their next move?", 'What are they after?'] as const;

/** Their wanted move as his question and its answer; the stop stays the
 *  student's to find. `key` rotates the question (never `Math.random`). */
export function renderTheirIdea(d: { key: number; san: string; verb: string; victim: string; square: string }): string {
  return `${rotateStem(THEIR_IDEA_ASK, d.key)} ${d.san}, to ${d.verb} your ${d.victim} on ${d.square}.`;
}

/** TIME THEY GAVE YOU (`tempoCount`): their piece moved again, or walked back
 *  home (David 2026-12-06: 2…Qxd5 3.Nc3 Qd8 — "what can be done to take
 *  advantage of it"), and the student has more minor pieces out. */
export function renderTempo(d: { piece: string; moves: number; ordinal: string; backHome: boolean; mine: number; theirs: number }): string {
  const out = `You have ${countWord(d.mine)} minor piece${d.mine === 1 ? '' : 's'} out to their ${d.theirs === 0 ? 'none' : countWord(d.theirs)}.`;
  return d.backHome
    ? `Their ${d.piece} went all the way back home: ${countWord(d.moves)} ${d.piece} moves, and it stands where it started. ${out} Use the time: develop and castle.`
    : `That's their ${d.piece}'s ${d.ordinal} move already. ${out} Every extra move with one piece is a move you gain.`;
}

/** THEIR CHAIN, ITS BASE, AND YOUR PAWNS THAT REACH IT (`chainLever`, David
 *  2026-12-06, his Nimzowitsch French): the facts that lead to the lever,
 *  never the lever. `levers` are the student's pawns' files. */
export function renderChainLever(d: { chain: readonly string[]; base: string; levers: readonly string[]; key: string }): string {
  const held = andList(d.chain.filter((s) => s !== d.base));
  const files = [...new Set(d.levers)];
  const pawns = files.length === 1 ? `your ${files[0]}-pawn` : `your ${andList(files.map((f) => `${f}-`)).slice(0, -1)}-pawns`;
  return rotateStem([
    `Their chain is ${andList(d.chain)}. ${d.base} is its base: no pawn holds it, and it holds ${held}. ${cap(pawns)} can get at it.`,
    `Look at their pawn chain, ${andList(d.chain)}. The base is ${d.base}, the one pawn holding ${held}, and ${pawns} can reach the chain.`,
  ], stemKeyOf(d.key));
}

/** THE CENTRE OPENS FOR THE BETTER-DEVELOPED SIDE (`openCentre`, David
 *  2026-12-06, the Nimzowitsch French: "who benefits in the event that the
 *  centre opens up? the side that's better developed"). */
export function renderOpenCentre(d: { pawn: string; mine: number; theirs: number; castled: boolean; notTop: 'winning' | 'better' | 'level' | null }): string {
  const king = d.castled ? ', your king is castled, and theirs is still in the middle' : ', and their king is still in the middle';
  // HE SAYS WHEN IT IS NOT THE BEST (David 2026-12-06: "he does say its maybe
  // not the best move. we need to say that too"): the principle, then the
  // honest note — the engine's best waits behind the line button.
  const stand = d.notTop === 'winning' ? 'you stay winning' : d.notTop === 'better' ? 'you keep the better game' : 'it stays level';
  const honest = d.notTop ? ` It isn't the engine's first choice, but ${stand}.` : '';
  return `Their ${d.pawn} pawn offers to open the centre. You have ${countWord(d.mine)} pieces in play to their ${countWord(d.theirs)}${king}. The side that is better developed wants the centre open.${honest}`;
}

/** THE CENTRE KEPT SHUT (`openCentre` keep-closed mirror, bc8): the student
 *  behind in development keeps their pawn's offer unanswered. `engineTakesCp`:
 *  the engine's own first choice is the capture, by this much. */
export function renderKeepClosed(d: { pawn: string; mine: number; theirs: number; king: string; quiet: string; capture: string | null; engineTakesCp: number | null }, key: string): string {
  const honest = d.engineTakesCp !== null && d.capture
    ? rotateStem([
      ` The engine itself takes, ${d.capture}, but only by ${habitCpWordsShort(d.engineTakesCp)}.`,
      ` Strictly, the engine prefers ${d.capture}, though only by ${habitCpWordsShort(d.engineTakesCp)}.`,
    ], stemKeyOf(`keep-closed-honest|${key}`))
    : '';
  return rotateStem([
    `Their ${d.pawn} pawn offers to open the centre, but you have ${countWord(d.mine)} pieces in play to their ${countWord(d.theirs)} and your king is still on ${d.king}. The side behind in development wants the centre closed: ${d.quiet} keeps it shut.${honest}`,
    `Don't rush to open the centre when you are the one behind: ${countWord(d.mine)} pieces in play to their ${countWord(d.theirs)}, king on ${d.king}. Leave their ${d.pawn} pawn and play ${d.quiet}.${honest}`,
  ], stemKeyOf(`keep-closed|${key}|${d.pawn}`));
}
const habitCpWordsShort = (cp: number): string => (cp < 40 ? 'a little' : cp < 75 ? 'about half a pawn' : 'about a pawn');

/** THE CENTRE LOCKED, A KICK COSTS LITTLE (`closedCentreKick`, David
 *  2026-12-06: "with the centre relatively closed you can afford to move the
 *  same piece twice"). */
export function renderClosedCentreKick(d: { pawn: string; piece: string; square: string }): string {
  return `Their pawn on ${d.pawn} kicks your ${d.piece} on ${d.square}. With the centre locked, a lost move costs little here: moving the ${d.piece} again is fine.`;
}

/** THE KING AS A DEFENDER (`kingDefender`, David 2026-12-06: "the king is not
 *  a good defender in these kinds of positions"). */
export function renderKingDefender(d: { kingSq: string; guarded: string; piece: string }): string {
  return `Their king came to ${d.kingSq} to guard the ${d.piece} on ${d.guarded}. A king is a poor defender: one check and it has to move.`;
}

// ───────────── EVAL WORDS (`evalWords`): the move's worth, the standing,
// whether the choice mattered — in a player's words. ─────────────


/** The standing in one short sentence, from the student's seat. `owner`
 *  'you' = the student is the favoured side. */
export function renderStandingWords(d: { band: EvalBand; favoursStudent: boolean | null; materialEdge: number; endgame: boolean; mate: boolean; lead?: string | null }, key: string): string {
  const k = stemKeyOf(key);
  if (d.favoursStudent === null || d.band === 'level') {
    return d.endgame ? rotateStem(['It is a level endgame.', 'The endgame is level.'], k) : rotateStem(['It is level.', 'The game is balanced.'], k);
  }
  const who = d.favoursStudent ? 'You are' : 'They are';
  if (d.mate) return d.favoursStudent ? 'You have a forced mate.' : 'They have a forced mate.';
  const words = d.band === 'decisive' ? 'winning' : d.band === 'clearly' ? 'clearly better' : 'slightly better';
  const count = d.materialEdge >= 1 && d.band !== 'slightly'
    ? ` — ${d.favoursStudent ? 'you are' : 'they are'} ${d.lead ?? (d.materialEdge === 1 ? 'a pawn' : d.materialEdge === 2 ? 'two pawns' : `${countWord(d.materialEdge)} pawns' worth`)} up`
    : '';
  const ending = d.endgame ? ' in this endgame' : '';
  return `${who} ${words}${ending}${count}.`;
}

/** THE STANDING IN HIS WORDS (`evalWords.standingColourOf`, work-b29): the
 *  finer grade, the attack and the calm, from the student's seat. */
export function renderStandingColour(d: { tier: 'crushing' | 'driver' | 'pleasant' | 'edge' | 'level'; favoursStudent: boolean | null; attack: boolean; calm: boolean; over: boolean }, key: string): string {
  const k = stemKeyOf(key);
  if (d.tier === 'level' || d.favoursStudent === null) {
    // (how urgent the choice is — "time to regroup" — is engineJudgements' job)
    return rotateStem([
      'Both sides are solid here: nothing is under fire.',
      'Neither side is under any immediate duress: both positions are solid.',
    ], k);
  }
  const S = d.favoursStudent ? 'You' : 'They'; const owns = d.favoursStudent ? 'yours' : 'theirs';
  switch (d.tier) {
    case 'crushing': {
      const lead = d.attack ? `The attack is crushing: ${S.toLowerCase()} are winning, and there is really not much to discuss.` : `${S} are totally crushing here.`;
      return d.over ? `${lead} The game is as good as over.` : lead;
    }
    case 'driver': return `${S} are firmly in the driver's seat${d.attack ? ', with the attack still coming' : ''}.`;
    case 'pleasant': return d.calm ? `${S} have a very pleasant position, and nothing of ${owns} is under fire.` : `${S} have a very pleasant position.`;
    case 'edge': return `${S} have a solid position, a little better, and under no immediate duress.`;
  }
}

/** The move's grade. `subject` names the move ("Nc6", "Your move"), `owner`
 *  says whose pieces ("your" / "their"). */
export function renderMoveVerdict(v: { grade: 'clear-best' | 'good' | 'simplest' | 'better-recapture' | 'inaccuracy' | 'mistake' | 'blunder' | 'practical' | 'hastens'; nature: 'retreat' | 'again' | 'develop' | 'grab' | 'centre-grab' | 'castle' | 'odd' | null; piece: string; bestSan: string | null; runnerUp: { san: string; gapCp: number } | null; costWords: string; gapWords: string | null; square: string | null; main: boolean; turning?: { before: 'level' | 'better'; now: 'level' | 'slightly' | 'clearly' | 'decisive' } | null }, subject: string, owner: 'your' | 'their', key: string): string {
  const k = stemKeyOf(key);
  const piece = PIECE_WORD[v.piece] ?? 'piece';
  // WHERE THE GAME TURNED: the error that took a level (or better) board to a
  // clearly worse or lost one, with the move that held.
  if (v.turning && (v.grade === 'inaccuracy' || v.grade === 'mistake' || v.grade === 'blunder')) {
    const who = owner === 'your' ? 'you' : 'they';
    const was = v.turning.before === 'level' ? 'the game was level' : `${who} were better`;
    const now = v.turning.now === 'decisive' ? 'losing' : 'clearly worse';
    return rotateStem([
      `${subject} is where the game turned: ${was}, and now ${who} are ${now}${v.bestSan ? `. ${v.bestSan} kept it` : ''}.`,
      `${subject} is the turning point: before it ${was}. After it ${who} are ${now}. It gives up ${v.costWords}.`,
    ], k);
  }
  // THE MAIN MISTAKE SO FAR (relative: the biggest swing of that side's game
  // up to here), said with what it cost.
  if (v.main && (v.grade === 'inaccuracy' || v.grade === 'mistake' || v.grade === 'blunder')) {
    return `${subject} is ${owner} main mistake of the game so far: it gives up ${v.costWords}${v.bestSan ? `, where ${v.bestSan} was the move` : ''}.`;
  }
  switch (v.grade) {
    case 'practical': return rotateStem([
      `${subject} is a good practical move: the game stays where it was. The engine prefers ${v.bestSan}, ${v.costWords} better.`,
      `${subject} is a sound practical choice, though the engine prefers ${v.bestSan} by ${v.costWords}.`,
    ], k);
    case 'hastens': return `${subject} makes it worse: ${v.bestSan} would have held out longer.`;
    case 'blunder': return `${subject} is a blunder: it gives away ${v.costWords}${v.bestSan ? `, where ${v.bestSan} held` : ''}.`;
    case 'mistake': return rotateStem([`${subject} is a mistake: it costs ${v.costWords}.`, `${subject} is a real mistake. It gives up ${v.costWords}.`], k);
    case 'inaccuracy': return rotateStem([`${subject} is a small inaccuracy: it gives up ${v.costWords}.`, `${subject} is a mild inaccuracy, ${v.costWords} worse than the best.`], k);
    case 'simplest': return `${subject} is not the engine's first choice, but it is the simplest: the capture keeps the game won.`;
    case 'better-recapture': return `Both ways of taking back on ${v.square} hold, but ${v.bestSan} was the slightly better recapture.`;
    case 'clear-best': {
      const next = v.runnerUp && v.gapWords ? ` The next best, ${v.runnerUp.san}, gives up ${v.gapWords}.` : '';
      const what = v.nature === 'retreat' ? 'goes backwards' : v.nature === 'again' ? `moves ${owner} ${piece} again after the pawn kicked it` : v.nature === 'develop' ? `brings out ${owner} ${piece}` : v.nature === 'grab' ? 'takes the pawn' : v.nature === 'centre-grab' ? `takes ${owner === 'your' ? 'their' : 'your'} pawn on ${v.square ?? ''} and breaks up ${owner === 'your' ? 'their' : 'your'} pawn centre` : v.nature === 'castle' ? 'castles, the natural move,' : null;
      return what ? `${subject} ${what}, and it is clearly the best move here.${next}` : `${subject} is clearly the best move here.${next}`;
    }
    case 'good':
      if (v.nature === 'retreat') return rotateStem([`${subject} goes backwards, and it is still a good move. A retreat is not a bad move by itself.`, `${subject} retreats ${owner} ${piece}, and that is fine: backwards moves can be the best ones.`], k);
      if (v.nature === 'again') return `${subject} moves ${owner} ${piece} again after the pawn kicked it, and here that costs nothing: a lost move matters little when nothing can punish it.`;
      if (v.nature === 'develop') return `${subject} brings out ${owner} ${piece}, and it is the natural, best move here.`;
      if (v.nature === 'castle') return `Castling is the natural move here: ${subject} gets ${owner} king safe.`;
      if (v.nature === 'centre-grab') return `${subject} takes ${owner === 'your' ? 'their' : 'your'} pawn on ${v.square ?? ''} and breaks up ${owner === 'your' ? 'their' : 'your'} two-pawn centre, and it costs nothing.`;
      if (v.nature === 'grab') return rotateStem([`${subject} takes the pawn, and the grab is sound: it costs nothing.`, `${subject} grabs a pawn, and it holds.`], k);
      if (v.nature === 'odd') return rotateStem([`${subject} may look odd, but nothing is wrong with it: it is as good as the engine's best here.`, `${subject} is a perfectly good move here, whatever it looks like: it costs nothing.`], k);
      return `${subject} is a good move.`;
  }
}

/** Whether the choice mattered: several moves about equally good. `played`
 *  null = the move in front of the side to move; otherwise the move already
 *  made, which is one of them. `mine`: the student chooses. */
export function renderDecisionWeight(d: { moves: readonly string[]; played: string | null; mine: boolean; mover: 'w' | 'b' }, key: string): string {
  const k = stemKeyOf(key);
  // A Black move carries its "…" (the one helper, `dotted`). A long list is
  // said as its count and the closest few by the engine's eval (best first):
  // sixteen SANs read aloud are a score sheet, not a sentence.
  const say = (m: string): string => dotted(m, d.mover);
  const CLOSEST = 3;
  if (d.played === null) {
    const all = d.moves.map(say);
    const list = all.length <= CLOSEST + 1 ? orList(all) : `${countWord(all.length)} of them, ${andList(all.slice(0, CLOSEST))} the closest`;
    return d.mine
      ? `Several moves are equally good for your next move: ${list}. Not every move is a big decision.`
      : `Several moves are about equally good for them here: ${list}.`;
  }
  const clean = (s: string): string => s.replace(/[+#!?…]/g, '');
  const others = d.moves.filter((m) => clean(m) !== clean(d.played as string)).map(say);
  const played = say(d.played);
  if (others.length <= CLOSEST) {
    return rotateStem([
      `${played} was not a big decision: ${orList(others)} ${others.length === 1 ? 'was' : 'were'} about equally good.`,
      `The choice hardly mattered here: ${andList([played, ...others])} are about equally good.`,
    ], k);
  }
  const top = others.slice(0, CLOSEST);
  return rotateStem([
    `${played} was not a big decision: ${countWord(others.length)} other moves were about equally good, ${andList(top)} the closest.`,
    `The choice hardly mattered here: ${played} and ${countWord(others.length)} other moves are about equally good, ${andList(top)} the closest.`,
  ], k);
}

/** The same weighing without naming a move (a surface that holds the move):
 *  of the move in front of the student, or of the one just played. */
export function renderDecisionWeightIdea(played: boolean, key: string): string {
  return played
    ? rotateStem(['That was not a big decision — several moves were about equally good.', 'Nothing hinged on that move — several did the same job.'], stemKeyOf(key))
    : rotateStem(['Your next move is not a big decision — several are about equally good.', 'A few moves do the same job here. It is not a critical moment.', 'Nothing hinges on your next move — several do the same job.'], stemKeyOf(key));
}
function them(mine: boolean): string { return mine ? 'them' : 'you'; }

function castleWords(san: string): string {
  return san.replace(/^…/, '').startsWith('O-O') ? ', the king to safety and a rook toward the centre' : '';
}

/** What one step of a plan does, in a player's words (`planIdeas` StepDoes). */
function stepDoesWords(d: StepDoes, your: string, their: string): string {
  const PIECE: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const unit = (piece: string, square: string): string => `${their} ${PIECE[piece] ?? 'pawn'} on ${square}`;
  switch (d.k) {
    case 'hits': return `hits ${unit(d.piece, d.square)}`;
    case 'frees': return `opens ${d.square} for ${your} bishop on ${d.bishop}`;
    case 'develops': return 'develops';
    case 'castles': return `puts ${your} king in safety`;
    case 'file': return `puts a rook on the ${d.open ? 'open' : 'half-open'} ${d.file}-file${d.target ? `, hitting ${their} pawn on ${d.target}` : ''}`;
    case 'lift': return 'lifts the rook';
    case 'toward-king': return `brings more force toward ${their} king`;
    case 'king-in': return `brings ${your} king toward the centre`;
    case 'centre': return `centralises on ${d.square}`;
    case 'takes': return `takes ${unit(d.piece, d.square)}`;
    case 'breaks': return `strikes at ${their} pawn on ${d.square}`;
    case 'passer': return 'pushes the passed pawn';
    case 'queens': return 'queens';
    case 'shield': return `aims at ${their} pawn on ${d.square} in front of ${their} king`;
    case 'guards': return `backs ${your} pawn on ${d.square}`;
    case 'heads': return `heads for ${d.square}`;
    case 'denies': return d.piece === 'p' ? `stops ${their} pawn coming to ${d.square}${d.lever ? `, ${their} break against ${your} pawn on ${d.lever}` : ''}` : `takes ${d.square} from ${their} ${PIECE[d.piece]}`;
    case 'retreats': return 'drops back';
    case 'activates': return 'gets more active';
    case 'faces': return `faces ${their} ${d.piece === 'k' ? 'king' : 'queen'} on ${d.square} down the file, ready for when it opens`;
    case 'offers-trade': return `offers the trade of ${PIECE[d.piece]}s on ${d.square}`;
    case 'backed': return `is backed by ${your} pawn on ${d.pawn} against ${unit(d.against.piece, d.against.square)}`;
    case 'presses': return d.pinned ? `piles on ${their} pinned ${PIECE[d.piece] ?? 'pawn'} on ${d.square}${d.behind ? `, lined up behind ${your} piece on ${d.behind}` : ''}` : `adds pressure on ${unit(d.piece, d.square)}`;
  }
}

/** THE PLAN READ OFF THE STRUCTURE (`planIdeas`, transcript gold 2026-12-06):
 *  one sentence per step, from the student's seat. Moves are SAN; the pawns
 *  and squares come from the computer's data, never from prose. */
/** Every move in a plan as a player says it: a Black move carries its "…"
 *  (the one helper, `dotted`), whichever side the plan is about. */
function dotPlan(p: PlanIdea): PlanIdea {
  const own = (s: string): string => dotted(s, p.side);
  const opp = (s: string): string => dotted(s, p.side === 'w' ? 'b' : 'w');
  const ownN = (s: string | null): string | null => (s === null ? null : own(s));
  switch (p.kind) {
    case 'chain-lever': return { ...p, ...(p.dead ? { dead: p.dead.map((x) => ({ ...x, move: own(x.move), taken: opp(x.taken) })) } : {}), levers: p.levers.map((l) => ({ ...l, move: own(l.move), prep: ownN(l.prep) })), order: p.order ? { ...p.order, first: own(p.order.first), later: own(p.order.later) } : null };
    case 'pawn-guard': return { ...p, move: own(p.move) };
    case 'pawn-target': return { ...p, hitters: p.hitters.map((h) => ({ ...h, move: own(h.move) })) };
    case 'capture-target': return { ...p, capture: own(p.capture), recapture: opp(p.recapture) };
    case 'fianchetto-attack': return { ...p, close: ownN(p.close), develop: p.develop.map(own), trade: ownN(p.trade) };
    case 'fianchetto-trade': return { ...p, trade: dotted(p.trade, p.tradeBy) };
    case 'storm-slow': return { ...p, piece: p.piece ? own(p.piece) : p.piece, storm: p.storm ? { ...p.storm, moves: p.storm.moves.map(own) } : null };
    case 'central-squares': return { ...p, moves: p.moves.map(own) };
    case 'majority-push': return { ...p, support: ownN(p.support), push: own(p.push) };
    case 'rooks-centre': return { ...p, open: p.open ? { ...p.open, move: own(p.open.move) } : null, behind: p.behind ? { ...p.behind, move: own(p.behind.move) } : null };
    case 'develop-next': return { ...p, moves: p.moves.map(own) };
    case 'chain-held': return p;
    case 'swing': case 'castle-signal': case 'pawn-freed': case 'plan-held': case 'material-open': case 'rook-behind': case 'outpost-trade':
      return p.kind === 'pawn-freed' ? { ...p, move: own(p.move), pushes: p.pushes.map(own) } : p.kind === 'plan-held' ? { ...p, move: own(p.move), held: own(p.held), by: own(p.by) } : { ...p, move: own(p.move) };
    case 'base-choice': return { ...p, hold: own(p.hold), develop: own(p.develop), capture: opp(p.capture) };
    case 'line-regain': return { ...p, after: opp(p.after), between: p.between.map((x, k) => (k % 2 === 0 ? own(x) : opp(x))), regain: own(p.regain) };
    case 'route': return { ...p, moves: p.moves.map(own) };
    case 'minority-attack': return { ...p, pawns: p.pawns.map(own), rook: ownN(p.rook) };
    case 'king-in': return { ...p, moves: p.moves.map(own) };
    case 'grab-or-develop': return { ...p, grab: own(p.grab), develop: own(p.develop), played: own(p.played) };
    case 'pawn-offer': return { ...p, take: own(p.take), push: ownN(p.push), best: own(p.best) };
    case 'if-kicked': return { ...p, their: opp(p.their) };
    case 'tension-gone': return p;
    case 'move-order': return { ...p, first: opp(p.first), reply: own(p.reply) };
    case 'target-shift': return { ...p, move: opp(p.move) };
    case 'open-file-king': case 'greek-gift-setup': case 'target-gone': case 'develop-lag': case 'knight-starved': return p;
    case 'line-plan': return { ...p, steps: p.steps.map((st) => ({ ...st, move: own(st.move), after: st.after === null ? null : opp(st.after) })) };
    case 'cannot-stop': return { ...p, move: own(p.move) };
    case 'ending-plan': return { ...p, king: ownN(p.king), rooks: p.rooks.map((r) => ({ ...r, move: own(r.move) })) };
    case 'clear-queening': return { ...p, move: own(p.move), promote: own(p.promote) };
    case 'rook-road': return { ...p, push: own(p.push) };
    case 'practical-move': return { ...p, move: own(p.move), best: own(p.best), then: p.then ? { ...p.then, move: own(p.then.move) } : null };
    case 'best-retreat': return { ...p, move: own(p.move), next: ownN(p.next) };
    case 'recapture-choice': return { ...p, pawn: own(p.pawn), piece: own(p.piece) };
    case 'keep-pressure': return { ...p, first: own(p.first) };
    case 'develop-race': return { ...p, strike: own(p.strike) };
    case 'split-majorities': return p;
    case 'regain-later': return { ...p, capture: own(p.capture), prep: p.prep.map(own) };
  }
}

export function renderPlanIdea(raw: PlanIdea, student: 'w' | 'b', key: string): string {
  const p = dotPlan(raw);
  const mine = p.side === student;
  const your = mine ? 'your' : 'their';
  const Your = mine ? 'Your' : 'Their';
  const their = mine ? 'their' : 'your';
  const you = mine ? 'you' : 'they';
  const PIECE: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  switch (p.kind) {
    case 'chain-lever': {
      const lead = rotateStem([
        mine ? `Take ${their} pawn chain apart with ${your} own pawns.` : `They aim to take your pawn chain apart with their own pawns.`,
        `${openSentence(their)} pawn chain is the target, and ${your} pawns are the tool.`,
      ], stemKeyOf(key));
      const steps = p.levers.map((l, i) => {
        const prep = l.prep && !p.levers.slice(0, i).some((x) => x.move === l.prep) ? `${l.prep} prepares ${l.move}, which ` : `${i === 0 ? '' : 'Then '}${l.move} `;
        return `${openSentence(prep)}hits ${their} pawn on ${l.hits}.`;
      });
      const why = p.order ? `${p.order.first} comes first: after ${p.order.later}, ${their} pawn on ${p.order.link} steps on to ${p.order.step} and ${p.order.later} hits nothing.` : null;
      // A lever that only loses its pawn is said as what it is.
      const dead = (p.dead ?? []).map((x) => `${x.move} is no break ${p.levers.length ? 'yet' : 'here'}: ${x.taken} just takes the pawn, and nothing of ${mine ? 'yours' : 'theirs'} can take back.`);
      if (p.levers.length === 0) return dead.join(' ');
      return [lead, ...steps, ...(why ? [why] : []), ...dead].join(' ');
    }
    case 'pawn-guard':
      return `${Your} pawn on ${p.pawn} has no pawn guarding it, and ${their} pieces hit it ${p.attackers === 1 ? 'once' : p.attackers === 2 ? 'twice' : `${NUM[p.attackers] ?? p.attackers} times`}. A pawn is the steadiest guard: ${p.blocker ? `once ${your} ${PIECE[p.blocker.piece]} on ${p.blocker.square} moves, ` : ''}${p.move} gives it one.`;
    case 'pawn-target': {
      const knights = p.hitters.filter((h) => h.piece === 'n').map((h) => h.move);
      const rest = p.hitters.filter((h) => h.piece !== 'n').map((h) => h.move);
      const hits = [knights.length ? `${orList(knights)} brings a knight onto it` : null, rest.length ? `${orList(rest)} adds another attacker` : null].filter(Boolean).join(', and ');
      return `${openSentence(their)} pawn on ${p.pawn} stands in ${your} half, and no pawn of ${mine ? 'theirs' : 'yours'} is left that can guard it. That makes it a target to surround and win: ${hits}.`;
    }
    case 'capture-target':
      return `${p.capture} changes the structure: after ${p.recapture} takes back, ${their} pawn on ${p.pawn} has no pawn left that can guard it, so it becomes a target.`;
    case 'fianchetto-attack': {
      const out: string[] = [`${openSentence(their)} king sits behind the fianchetto on ${p.bishop}, and ${your} king is not on that wing, so the plan is a direct attack on it.`];
      const setup = [p.close ? `${p.close} closes the centre` : null, p.develop.length ? `${andList(p.develop)} ${p.develop.length === 1 ? 'lines' : 'line'} up on the dark squares` : null, p.castleLong ? `${you} castle long` : null].filter((x): x is string => !!x);
      if (setup.length) out.push(`${openSentence(andList(setup))}.`);
      if (p.trade) out.push(`${p.trade} trades off ${their} bishop on ${p.bishop}, the best defender of that king.`);
      if (p.hPawn) out.push(`The h-pawn goes ${p.hPawn.from === p.hPawn.to ? '' : `from ${p.hPawn.from} `}to ${p.hPawn.to} to hit ${their} pawn on ${p.hPawn.hits} and open the h-file.`);
      if (p.gPawn) out.push(`${Your} pawn on ${p.gPawn.support} backs a g-pawn push${p.gPawn.kicks ? `, and ${p.side === 'w' ? 'g5' : 'g4'} would kick ${their} knight off ${p.gPawn.kicks}` : ''}.`);
      return out.join(' ');
    }
    case 'fianchetto-trade': {
      const colour = (p.bishop.charCodeAt(0) - 97 + Number(p.bishop[1])) % 2 === 1 ? 'dark' : 'light';
      return rotateStem([
        `Once ${their} bishop on ${p.bishop} is traded — ${p.trade} in the line — ${their} king on ${p.king} is a little weak: the ${colour} squares round it${p.squares.length ? `, ${andList(p.squares)},` : ''} have no bishop left to guard them.`,
        `${p.trade} trades off ${their} bishop on ${p.bishop}, the fianchetto bishop that guards ${their} king on ${p.king}. Without it the ${colour} squares${p.squares.length ? ` ${andList(p.squares)}` : ''} round that king are weak.`,
      ], stemKeyOf(key));
    }
    case 'central-squares':
      return `${Your} knight${p.moves.length > 1 ? 's have' : ' has'} a central square to go to: ${orList(p.moves)}, where no pawn of ${mine ? 'theirs' : 'yours'} hits ${p.moves.length > 1 ? 'them' : 'it'}. Put the pieces on central squares first.`;
    case 'storm-slow':
      if (p.storm?.hope) return `${mine ? 'Your' : 'Their'} hope is a pawn storm at ${their} king on ${p.storm.king}: ${andList(p.storm.moves)}.`;
      if (p.storm) return `With the kings on opposite wings, ${mine ? 'your' : 'their'} attacking plan is a pawn storm at ${their} king on ${p.storm.king}: ${andList(p.storm.moves)}.`;
      return `The kings are on opposite wings, but ${your} pawn storm is slow here: the pawn on ${p.pawn} needs ${NUM[p.pushes] ?? p.pushes} moves to reach ${p.contact} and touch the hook on ${p.hook}. ${mine ? `Attack with pieces instead: ${p.piece} is among the best moves.` : `Their attack comes with pieces instead: ${p.piece} is among their best moves.`}`;
    case 'majority-push':
      return `${Your} ${p.wing} majority, ${NUM[p.count] ?? p.count} pawns against ${p.against === 0 ? 'none' : NUM[p.against] ?? p.against}, is the plan. ${p.support ? `${p.support} and then ${p.push}` : p.push} ${p.support ? 'push' : 'pushes'} for a passed pawn.`;
    case 'rooks-centre': {
      const out = [`${Your} minor pieces are out and ${your} king is safe, so the rooks go to the centre.`];
      if (p.open) {
        const PCE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
        const pr = p.open.presses;
        const tail = pr ? (pr.pinned ? `, and it piles on ${their} pinned ${PCE[pr.piece]} on ${pr.square}${pr.behind ? `, lined up behind ${your} piece on ${pr.behind}` : ''}` : `, and it adds pressure on ${their} ${PCE[pr.piece]} on ${pr.square}`) : '';
        out.push(`${p.open.move} takes the open ${p.open.file}-file${tail}.`);
      }
      if (p.behind) out.push(`${p.behind.move} backs ${your} pawn on ${p.behind.pawn}.`);
      return out.join(' ');
    }
    case 'chain-held':
      return mine
        ? `Your pawn chain on ${andList(p.pawns)} needs nothing now: no pawn of theirs hits it, and each pawn is guarded at least as often as it is hit.`
        : `Their pawn chain on ${andList(p.pawns)} needs nothing now: no pawn of yours hits it, and each pawn is guarded at least as often as it is hit.`;
    case 'develop-next':
      if (p.then) {
        const w = p.whyFirst;
        const reasons = [w?.king ? `${your} king is still on ${w.king}` : null, w?.pawn ? `${your} pawn on ${w.pawn} has no pawn to guard it` : null].filter((x): x is string => !!x);
        const why = reasons.length ? ` While ${andList(reasons)}, ${mine ? 'you cannot' : 'they cannot'} go after ${p.then} at full strength.` : '';
        return `${mine ? 'Finish development' : 'They finish development'} before going after ${their} pawn on ${p.then}: ${p.moves.length === 1 ? p.moves[0] : `${p.moves[0]}, then ${andList(p.moves.slice(1))}`}${p.moves.length === 1 ? castleWords(p.moves[0]) : ''} first.${why}`;
      }
      return p.moves.length === 1
        ? (mine ? `Next comes development: ${p.moves[0]}${castleWords(p.moves[0])}${p.blocked ? `, though the bishop is a little passive there: ${your} own pawn on ${p.blocked} blocks its long diagonal` : ''}.` : `Their plan is development: ${p.moves[0]}${castleWords(p.moves[0])}${p.blocked ? `, though the bishop is a little passive there: ${your} own pawn on ${p.blocked} blocks its long diagonal` : ''}.`)
        : p.groups
          ? `${openSentence(mine ? 'the development plan' : 'their development plan')}: ${andList(p.groups.map((g) => orList(g)))}.`
          : `${openSentence(mine ? 'the development plan' : 'their development plan')}: ${p.moves[0]} first, then ${andList(p.moves.slice(1))}.`;
    case 'swing':
      return `${p.first ? '' : p.best ? 'In the best line, ' : 'A good option: '}${p.move} swings ${your} ${PIECE[p.piece] ?? 'piece'} to the kingside, toward ${their} king.`;
    case 'castle-signal':
      return `${Your} ${p.move} gives up castling short, so ${your} king on ${p.king} will go long.`;
    case 'plan-held':
      // The prepared break held back: a board fact (it was prepared, it is still there, another pawn moved), and
      // the habit it shows. No verdict on the choice: that is the engine's sentence, said beside it.
      return `${Your} ${p.by} made ${p.held} possible, and ${mine ? 'you hold' : 'they hold'} it back: ${p.move} comes first. The break against ${their} pawn on ${p.hits} is still there for later.`;
    case 'pawn-freed':
      return `${Your} ${p.move} frees ${your} pawn on ${p.pawn}: ${orList(p.pushes)} can come now, and a push hits ${their} pawn on ${p.hits}.`;
    case 'base-choice': {
      if (p.played) return `${Your} ${p.develop} develops and lets ${p.capture} take ${your} pawn on ${p.base}, the base of ${your} chain. ${p.hold} would have kept a pawn behind it.`;
      // The sentence names the two moves it compares (6si_sctYAS0 #9): "Two ways to meet the pressure on
      // d4: c3 keeps …" and "the developing line" opened the Nf3 board's choice and the Bd3 board's alike,
      // so the second was held as already said.
      const price = p.costCp < 25 ? 'about the same as' : p.costCp < 60 ? 'about half a pawn lower than' : 'close to a pawn lower than';
      // The two moves lead, and the choice's "develops at once" is not the played move's "develops and lets"
      // (the voice's twin rule reads a shared opening as one observation said twice — #8).
      return `${p.develop} or ${p.hold}: two ways to meet the pressure on ${your} pawn on ${p.base}. ${p.develop} develops at once and lets ${p.capture} take the base of ${your} chain, while ${p.hold} keeps a pawn behind it. The engine rates ${p.develop} ${price} ${p.hold}: that is the price of the time.`;
    }
    case 'material-open':
      return `${mine ? 'You are' : 'They are'} ${p.ahead >= 2 ? `${NUM[Math.floor(p.ahead)] ?? Math.floor(p.ahead)} pawns` : 'a pawn'} up, so opening lines with ${p.move} suits ${mine ? 'you' : 'them'}: the ${p.file}-file has no pawn of ${mine ? 'yours' : 'theirs'} on it now.`;
    case 'line-regain':
      // The line is said move by move up to the regain (v6b F23: "After …dxe5, Bxf6" skipped Bxe5 …Qa5).
      return `After ${[p.after, ...p.between].join(' ')}, ${p.regain} wins the ${p.pawns >= 3 ? 'material' : p.pawns >= 2 ? 'two pawns' : 'pawn'} back.`;
    case 'pawn-offer': {
      const pawns = (cp: number): string => (cp < 25 ? 'about the same' : cp < 60 ? 'about half a pawn worse' : cp < 120 ? 'about a pawn worse' : 'more than a pawn worse');
      const opts = [`${p.best} ignores it and is the engine's choice`, `taking with ${p.take} is ${pawns(p.takeCost)}`];
      if (p.push && p.pushCost !== null) opts.push(`${p.push} gives the pawn back on ${your} own terms, ${pawns(p.pushCost)}`);
      return `${openSentence(their)} pawn on ${p.offer} is offered. ${opts.length === 3 ? 'Three' : 'Two'} answers: ${andList(opts)}.`;
    }
    case 'route':
      if (p.moves.length === 1) return `${p.first ? '' : 'In the best line, '}${p.moves[0]} brings ${your} knight on ${p.from} back into play.`;
      return `${p.first ? '' : 'A good plan: '}${p.moves[0]} and then ${p.moves[1]}, the route for ${your} ${PIECE[p.piece] ?? 'piece'}.`;
    case 'minority-attack':
      return `This is the minority attack: ${your} two queenside pawns go at ${their} three. ${andList(p.pawns)} ${p.pawns.length > 1 ? 'push' : 'pushes'} at ${their} pawn on ${p.target} to leave ${them(mine)} a weak pawn${p.rook ? `, and ${p.rook} puts a rook behind the b-pawn` : ''}.`;
    case 'king-in':
      return `In the ending the king is a fighting piece: ${andList(p.moves)} ${p.moves.length > 1 ? 'bring' : 'brings'} ${your} king toward the centre.`;
    case 'rook-behind':
      return `${p.move} puts ${your} rook behind ${your} pawn on ${p.pawn}, backing the push to ${p.push}.`;
    case 'open-file-king':
      return `The ${p.file}-file is already ${p.half ? 'half-open' : 'open'} toward ${their} king on ${p.king}, with ${your} rook on ${p.rook}: no pawn storm is needed to get at it.`;
    case 'grab-or-develop': {
      const price = p.costCp < 60 ? 'about half a pawn' : p.costCp < 120 ? 'about a pawn' : 'more than a pawn';
      const dev = p.frees ? `${p.develop}, which frees ${your} bishop on ${p.frees},` : p.develop;
      return `Development before grabbing pawns: ${dev} is worth ${price} more than ${p.grab} by the engine.${p.played === p.grab ? ` ${Your} ${p.grab} took the pawn instead.` : ''}`;
    }
    case 'greek-gift-setup':
      return `If ${mine ? 'they' : 'you'} castle short, ${your} bishop on ${p.bishop} is already aimed at h${p.king[1] === '8' ? '7' : '2'}. With ${your} knight on ${p.knight} one jump from g${p.king[1] === '8' ? '5' : '4'} and the queen behind it, that is the Greek gift setup.`;
    case 'outpost-trade':
      return `${p.move} offers to trade ${their} bishop on ${p.bishop}, the only piece guarding ${p.hole}. With that bishop gone, ${your} knight on ${p.knight} has a square on ${p.hole} no pawn can ever chase it from.`;
    case 'move-order':
      return `${openSentence(mine ? 'your' : 'their')} last move only changes the move order: after ${p.first} and ${p.reply} this is the ${p.name}, so play it as the normal line.`;
    case 'tension-gone':
      return `${openSentence(mine ? 'their' : 'your')} pawn on ${p.pawn} drove ${your} ${PIECE[p.piece] ?? 'piece'} back from ${p.kicked}, but it no longer presses on ${your} pawn on ${p.released}: the tension is gone, and the pawn on ${p.pawn} is fixed there.`;
    case 'if-kicked': {
      const where = orList([p.to, ...p.also]);
      const piece = p.piece === 'n' ? 'knight' : 'bishop';
      if (p.played) return `${openSentence(mine ? 'their' : 'your')} ${p.their} hits ${your} ${piece} on ${p.from}, but it can drop back to ${where}, aimed at ${their} king on ${p.king}.`;
      return `If ${mine ? 'they play' : 'you play'} ${p.their} to hit ${your} ${piece}, it drops back to ${where}, aimed at ${their} king on ${p.king}.`;
    }
    case 'line-plan': {
      const doesWords = (d: StepDoes): string | null => stepDoesWords(d, your, their);
      const parts = p.steps.map((st, i) => {
        const what = st.does.map(doesWords).filter((x): x is string => !!x);
        const lead = i === 0 ? '' : i === p.steps.length - 1 ? 'then ' : '';
        return `${lead}${st.after ? `after ${st.after}, ` : ''}${st.move}${what.length ? ` ${andList(what)}` : ''}`;
      });
      const head = p.improve ? `${mine ? 'Improve your pieces' : 'They improve their pieces'}, one by one` : openSentence(mine ? (p.best ? 'your plan in the best line' : 'a good plan for you') : (p.best ? 'their plan in the best line' : 'a good plan for them'));
      return `${head}: ${parts.join(', ')}.`;
    }
    case 'cannot-stop':
      return mine ? `${p.move} comes in every good line: they cannot stop it, only get ready for it.` : `${p.move} comes in every good line for them: you cannot stop it, only get ready for it.`;
    case 'target-gone':
      return `${openSentence(their)} king on ${p.king} can only castle long now, so ${their} pawn on ${p.pawn} stops mattering as a target: ${your} ${p.move} leaves it alone.`;
    case 'develop-lag': {
      const N: Record<string, string> = { N: 'knight', B: 'bishop' };
      const homes = andList(p.home.map((h) => `${N[h[0]]} on ${h.slice(1)}`));
      const rooks = p.rooksApart ? ` and ${mine ? 'your' : 'their'} rooks are not connected` : '';
      return mine
        ? `Your ${homes} ${p.home.length > 1 ? 'are' : 'is'} still at home${rooks}: development is the priority.`
        : `Their ${homes} ${p.home.length > 1 ? 'are' : 'is'} still at home${rooks}: you are ahead in development, so strike before they finish developing.`;
    }
    case 'ending-plan': {
      const out: string[] = [];
      if (p.king) out.push(`${p.king} brings ${your} king toward the centre`);
      if (p.rooks.length) out.push(`${andList(p.rooks.map((r) => r.move))} put${p.rooks.length > 1 ? '' : 's'} ${p.rooks.length > 1 ? `${your} rooks` : `a rook`} on the ${andList([...new Set(p.rooks.map((r) => `${r.open ? 'open' : 'half-open'} ${r.file}-file`))])}`);
      if (p.pieceUp) {
        const what = ({ b: 'bishop', n: 'knight', r: 'rook', piece: 'piece' } as const)[p.pieceUp];
        const lead = rotateStem([
          `A piece up, ${your} king need not march to the centre: ${your} extra ${what} and the pawns do that work, so the usual endgame rule matters less here`,
          `With a whole ${what} more, the king can stay put: centralising it is the rule when material is level, and ${your} extra ${what} with the pawns can force the win without it`,
        ], stemKeyOf(`ending-piece-up|${your}|${out.join(',')}`));
        return out.length ? `${lead}. ${openSentence(andList(out))} instead.` : `${lead}.`;
      }
      return `With the queens off, the plan is activity: ${andList(out)}.`;
    }
    case 'rook-road':
      return `${openSentence(your)} rook on ${p.rook} has a road into the game: after ${p.push} it comes to ${p.via} and swings to ${p.to}, where it hits ${their} ${PIECE[p.target.piece] ?? 'piece'} on ${p.target.square}.`;
    case 'clear-queening':
      return `${Your} ${PIECE[p.piece] ?? 'piece'} on ${p.square} stands on the queening square of ${your} pawn on ${p.pawn}: ${p.move} clears it, and the pawn comes through with ${p.promote}.`;
    case 'practical-move': {
      const w = (ds: StepDoes[]): string[] => ds.map((d) => stepDoesWords(d, your, their)).filter((x): x is string => !!x);
      const what = [...(w(p.does).length ? [`${p.move} ${andList(w(p.does))}`] : [p.move]), ...(p.then && w(p.then.does).length ? [`then ${p.then.move} ${andList(w(p.then.does))}`] : [])].join(', ');
      if (p.costCp < 15) return `${openSentence(what)}: as good as the engine's ${p.best}${p.loosens ? `, and worth the small loosening in front of ${your} king on ${p.loosens}` : ''}.`;
      const price = p.costCp < 30 ? 'a little better' : 'about half a pawn better';
      return `${openSentence(what)}${p.loosens ? `, worth the small loosening in front of ${your} king on ${p.loosens}` : ''}: a fair plan. The engine prefers ${p.best}, ${price}.`;
    }
    case 'keep-pressure':
      return mine
        ? `You are better, but there is no tactic to cash in yet: ${NUM[p.quiet] ?? p.quiet} quiet moves are about as good, ${p.first} first. Keep piling on the pressure. The tactic grows out of it.`
        : `They are better, but there is no tactic for them yet: ${NUM[p.quiet] ?? p.quiet} quiet moves are about as good, ${p.first} first. They will keep piling on the pressure until one comes.`;
    case 'recapture-choice': {
      const NAME: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
      const price = `${habitCpWords(p.costCp)} worse`;
      return `Take back on ${p.square} with the pawn: ${p.pawn} clears ${p.clears} for ${your} ${andList(p.users.map((u) => NAME[u]))}. ${p.piece} is ${price}.`;
    }
    case 'best-retreat':
      return `The best move is a retreat: ${p.move} drops ${your} ${PIECE[p.piece] ?? 'piece'} back from ${p.from}.${p.next && p.nextCost !== null ? ` ${p.next}, the next choice, is ${habitCpWords(p.nextCost)} worse.` : ''}`;
    case 'split-majorities': {
      const n = (x: number): string => NUM[x] ?? String(x);
      return rotateStem([
        `The pawns are balanced: ${your} majority is on the queenside, ${n(p.count)} against ${n(p.against)}, and ${their} is in the centre, ${n(p.theirCount)} against ${n(p.theirAgainst)}. Each side's plan grows from its own majority.`,
        `A balanced structure: ${mine ? 'you have' : 'they have'} the queenside majority (${n(p.count)} against ${n(p.against)}), ${mine ? 'they have' : 'you have'} the central one (${n(p.theirCount)} against ${n(p.theirAgainst)}).`,
      ], stemKeyOf(`split-maj|${p.side}|${p.count}|${p.theirCount}`));
    }
    case 'develop-race': {
      const w = p.does.map((d) => stepDoesWords(d, your, their)).filter((x): x is string => !!x);
      const n = (k: number): string => (k === 0 ? 'no moves' : k === 1 ? 'one move' : 'two moves');
      return `A race: ${mine ? 'you need' : 'they need'} ${n(p.need)} to finish developing, ${mine ? 'they need' : 'you need'} ${n(p.theirNeed)}, and ${mine ? 'you are' : 'they are'} on move, so ${mine ? 'strike' : 'they strike'} first: ${p.strike}${w.length ? ` ${andList(w)}` : ''}.`;
    }
    case 'knight-starved':
      return `${openSentence(their)} knight on ${p.knight} has no square to go to: ${andList(p.takes.map((t) => `${your} pawn on ${t.pawn} takes ${t.square}`))}.`;
    case 'regain-later': {
      const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${NUM[n] ?? n} times`);
      return `${mine ? 'You are' : 'They are'} material down, but ${their} pawn on ${p.pawn} can wait: it is guarded ${times(p.guarded)} and hit ${times(p.hit)}, so ${p.capture} now loses material. ${andList(p.prep)} ${p.prep.length > 1 ? 'come' : 'comes'} first and ${p.prep.length > 1 ? 'add' : 'adds'} an attacker. Win it back later.`;
    }
    case 'target-shift':
      return `${openSentence(their)} ${p.move} ${p.sound ? 'is a sound move, but it ' : ''}changes the plan: ${their} pawn on ${p.pawn} has no pawn left that can guard it, so it is a new target${p.was.length ? `, next to ${andList(p.was)}` : ''}.${p.shieldsKing ? ` It is also the pawn in front of ${their} king on ${p.shieldsKing}.` : ''}`;
  }
}

/** THE PIECE THAT STOOD WAITING (`longBackers`): the capture a long-placed
 *  bishop makes work, said on the capture. */
export function renderLongBacker(l: { side: 'w' | 'b'; capture: string; square: string; bishop: string; placed: string; placedAt: number; at: number }, student: 'w' | 'b'): string {
  const mine = l.side === student;
  const dot = (san: string): string => `${l.side === 'b' ? '…' : ''}${san}`;
  const moves = countWord(Math.round((l.at - l.placedAt) / 2));
  return `${dot(l.capture)} works because of ${mine ? 'your' : 'their'} bishop on ${l.bishop}: it has stood there since ${dot(l.placed)}, ${moves} moves ago, and it covers ${l.square}.`;
}

// ── THE TACTIC IN A LINE (`lineTactics`, transcript gold 2026-12-06) ──────

const STRIKE_PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const unitWords = (u: StrikeUnit, student: 'w' | 'b'): string => `${u.color === student ? 'your' : 'their'} ${STRIKE_PIECE[u.piece]} on ${u.square}`;

/** SAN moves played from `fen`, a Black move marked "…". */
function markedSans(fen: string, sans: readonly string[]): string[] {
  const black0 = fen.split(' ')[1] === 'b';
  return sans.map((s, k) => ((k % 2 === 0) === black0 ? `…${s}` : s));
}

/** What the motif move does, after its SAN. */
function strikeRest(s: Strike, student: 'w' | 'b'): string {
  const t = s.targets.map((u) => unitWords(u, student));
  switch (s.motif) {
    case 'fork': {
      const taken = s.wins && !s.targets.some((u) => u.square === s.wins?.square && u.piece === 'k') ? `, and the ${STRIKE_PIECE[s.wins.piece]} on ${s.wins.square} falls` : '';
      return `forks ${andList(t)}${taken}`;
    }
    case 'pin': {
      const pinned = t[0];
      const behind = s.behind ? unitWords(s.behind, student) : 'the piece behind it';
      if (s.uncovered) return `uncovers a pin: ${unitWords(s.striker, student)} now pins ${pinned} to ${behind}`;
      if (s.check && s.behind && s.behind.piece !== 'k') return `gives check, but the pin is the point: it pins ${pinned} to ${behind}`;
      if (s.cutTakeBack) {
        const own = s.seat === 'w' ? '' : '…'; const oth = s.seat === 'w' ? '…' : '';
        return `pins ${pinned} to ${behind}, so after ${oth}${s.cutTakeBack.capture} ${own}${s.cutTakeBack.recapture} the ${STRIKE_PIECE[s.targets[0].piece]} cannot take back on ${s.cutTakeBack.square}`;
      }
      return `pins ${pinned} to ${behind}`;
    }
    case 'pinned-hit': {
      const behind = s.behind ? s.behind : null;
      return `hits ${t[0]}, pinned to ${behind ? unitWords(behind, student) : 'what stands behind it'}: it cannot move without losing the ${behind ? STRIKE_PIECE[behind.piece] : 'piece behind it'}`;
    }
    case 'discovered': {
      // A discovery that comes with check: the king has to answer first, and
      // the unit the uncovered piece hits falls (the line proves it, `wins`).
      if (s.check && s.wins && s.wins.square === s.targets[0]?.square && s.targets[0]?.piece !== 'k') return `is a discovered attack: it gives check and uncovers ${s.uncovered ? unitWords(s.uncovered, student) : 'a piece'} onto ${t[0]}, so the ${STRIKE_PIECE[s.wins.piece]} on ${s.wins.square} falls`;
      return `uncovers ${s.uncovered ? unitWords(s.uncovered, student) : 'a piece'} onto ${t[0]}`;
    }
    case 'greek-gift':
      return 'is the Greek gift: the bishop takes on h7 with check and the knight follows with check';
    case 'f7-shot':
      return `is the stock shot on ${s.striker.square}: the bishop takes the pawn with check, and the king is pulled off its home square`;
    case 'loose':
      return `takes ${t[0]}, which had no guard`;
    case 'outweighs':
      return `takes ${t[0]} for ${s.striker.color === student ? 'your' : 'their'} ${STRIKE_PIECE[s.striker.piece]}`;
    case 'mate':
      return 'mates';
    case 'double-check': {
      const by = s.uncovered ? ` and ${s.striker.color === student ? 'your' : 'their'} ${STRIKE_PIECE[s.uncovered.piece]} on ${s.uncovered.square}` : '';
      const taken = s.wins ? `, and the ${STRIKE_PIECE[s.wins.piece]} on ${s.wins.square} falls` : '';
      return `is a double check: the ${STRIKE_PIECE[s.striker.piece]}${by} both hit ${t[0]}, so the king has to move${taken}`;
    }
    case 'tempo': {
      return `hits ${t[0]} with tempo: the ${STRIKE_PIECE[s.targets[0].piece]} has to move (${markedSans(s.seat === 'w' ? 'x b' : 'x w', [s.sans[1] ?? ''])[0]}), and ${s.seat === student ? 'you gain' : 'they gain'} a move`;
    }
    case 'self-pin': {
      const pile = s.pileOn ? `, and ${s.seat === 'b' ? '…' : ''}${s.pileOn} piles on the pinned ${STRIKE_PIECE[s.targets[0].piece]}` : '';
      return `walks into a pin: ${unitWords(s.striker, student)} pins ${t[0]} to ${s.behind ? unitWords(s.behind, student) : 'what stands behind it'}${pile}`;
    }
    case 'decoy': {
      const d = s.decoy;
      const king = unitWords(s.targets[0], student).replace(/ on .*/, '');
      return d ? `starts the trades that draw ${king} to ${s.targets[0].square}: after ${d.take}, ${d.check} comes with check, and that gains the move for ${d.promotes}` : `draws ${king} to ${s.targets[0].square}`;
    }
    case 'two-for-rook':
      return `gives up the rook, and the trades that follow win ${andList(s.targets.map((u) => `the ${STRIKE_PIECE[u.piece]}`))} for it: two pieces for a rook`;
    case 'trapped':
      return `traps ${t[0]}: it is hit where it stands and has no safe square to go to`;
    case 'hunted': {
      const left = s.safe ?? [];
      return `hits ${t[0]}, which is nearly trapped: only ${andList(left)} ${left.length === 1 ? 'is' : 'are'} left for it`;
    }
    case 'xray-answer': {
      const behind = s.behind ? unitWords(s.behind, student) : 'the king';
      const slider = s.uncovered && 'brq'.includes(s.targets[0]?.piece ?? '') && !'brq'.includes(s.uncovered.piece) ? s.targets[0] : s.uncovered ?? s.targets[0];
      const mask = slider === s.targets[0] ? s.uncovered : s.targets[0];
      return `takes ${t[0]}, and it has to: ${slider ? unitWords(slider, student) : 'a piece'} stood behind ${mask ? unitWords(mask, student) : 'a piece'}, aimed at ${behind}, ready for a discovered check`;
    }
  }
}

/** One read of `lineTactics`, in a player's words: the move played, the shot
 *  the board holds, the move that walks into it, the shot that was there, a
 *  try it punishes ("if …"). */
export function renderLineTactic(r: LineTactic, student: 'w' | 'b'): string {
  const s = r.strike;
  const sans = markedSans(r.fen, s.sans);
  const move = sans[s.at];
  const pre = sans.slice(0, s.at);
  if (s.motif === 'mate') {
    const line = sans.slice(s.at).join(' ');
    const n = s.mateIn ?? 1;
    const blocks = s.blocks.length > 0 ? ` ${andList(markedSans(r.fen, s.sans).filter((x) => s.blocks.includes(x.replace(/^…/, ''))))} only blocks for one move.` : '';
    if (r.role === 'standing') {
      const whose = (r.fen.split(' ')[1] === 'b' ? 'b' : 'w') === student ? 'your' : 'their';
      return closeSentence(`${openSentence(countWord(r.count ?? 2))} of ${whose} moves here run into ${line}, mate in ${n}`);
    }
    const lead = r.role === 'try' && pre.length > 0 ? `If ${pre.join(' ')}, ` : r.role === 'walks-into' || r.role === 'try' ? '' : pre.length > 0 ? `After ${pre.join(' ')}, ` : '';
    // A check that mates next move whichever way the king goes.
    if (s.routes && s.routes.length >= 2) {
      const black0 = r.fen.split(' ')[1] === 'b';
      const defBlack = (s.at % 2 === 0) !== black0;
      const dm = (x: string): string => `${defBlack ? '…' : ''}${x}`;
      const am = (x: string): string => `${defBlack ? '' : '…'}${x}`;
      const mates = [...new Set(s.routes.map((x) => x.mate))];
      const tail = mates.length === 1
        ? `${am(mates[0])} mates after ${s.routes.length === 2 ? 'both' : 'every one'}: no square around the king is left`
        : s.routes.map((x) => `${dm(x.reply)} ${am(x.mate)}`).join(', ') + ': each is mate';
      const kingTo = s.routes.every((x) => /^K/.test(x.reply)) ? s.routes.map((x) => x.reply.replace(/^Kx?/, '').replace(/[+#]/g, '')) : null;
      if (kingTo && mates.length === 1) return closeSentence(`${lead}${move} leaves the king only ${orList(kingTo)}, and ${am(mates[0])} mates on either square: no square around it is left`);
      return closeSentence(`${lead}${move} leaves the king ${orList(s.routes.map((x) => dm(x.reply)))}, and ${tail}`);
    }
    const body = r.role === 'played' ? `${move} mates in ${n}: ${line}.` : `${lead}${unmarked(line)} is mate in ${n}.`;
    return closeSentence(`${body}${blocks}`);
  }
  if (s.motif === 'greek-gift') {
    const line = sans.slice(s.at).join(' ');
    if (r.role === 'walks-into') return closeSentence(`${r.played ?? 'That move'} walks into the Greek gift: ${line}`);
    const lead = r.role === 'try' ? `If ${pre.join(' ')}, ` : pre.length > 0 ? `After ${pre.join(' ')}, ` : '';
    return closeSentence(`${lead}${line} is the Greek gift: the bishop takes on h7 with check and the knight follows with check`);
  }
  const rest = strikeRest(s, student);
  switch (r.role) {
    case 'played': return closeSentence(`${move} ${rest}`);
    case 'missed': return closeSentence(`${move} was there: it ${rest}`);
    case 'walks-into': return closeSentence(`${r.played ?? 'That move'} walks into ${move}, which ${rest}`);
    case 'line': return closeSentence(pre.length > 0 ? `After ${pre.join(' ')}, ${move} ${rest}` : `${move} ${rest}`);
    case 'standing': {
      const whose = (r.fen.split(' ')[1] === 'b' ? 'b' : 'w') === student ? 'your' : 'their';
      // Two or three tries are named ("Bf4 and Nf4 both run into …").
      const names = (r.tries ?? []).map((u) => { try { const c = new Chess(r.fen); const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return `${m.color === 'b' ? '…' : ''}${m.san}`; } catch { return null; } });
      // THE MOVES BETWEEN THE TRY AND THE SHOT ARE SAID (danya b3: "…a5 and
      // …Bb7 both run into …Be7, which walks into a pin: your queen on c7…"
      // dropped the Qxc7+ that puts the queen there). `pre[0]` is the try
      // itself, which differs from try to try; the rest is the one line.
      const mid = pre.slice(1);
      const tail = mid.length > 0 ? `allow ${mid.join(' ')}, and ${move} ${rest}` : `run into ${move}, which ${rest}`;
      if (names.length >= 2 && names.length <= 3 && names.every((x) => x)) return closeSentence(`${andList(names as string[])} ${names.length === 2 ? 'both' : 'all'} ${tail}`);
      return closeSentence(`${openSentence(countWord(r.count ?? 2))} of ${whose} moves here ${tail}`);
    }
    case 'try': {
      if (pre.length === 0) return closeSentence(`${move} ${rest}`);
      const [first, ...mid] = pre;
      return closeSentence(`If ${first}, ${mid.length > 0 ? `${mid.join(' ')} and ` : ''}${move} ${rest}`);
    }
  }
}

/** A pin standing on the board that a cheaper unit already hits. */
export function renderHitPin(p: HitPin, student: 'w' | 'b'): string {
  const pinned = unitWords(p.pinned, student);
  return closeSentence(`${openSentence(pinned)} is pinned to ${unitWords(p.behind, student)} by the ${STRIKE_PIECE[p.pinner.piece]} on ${p.pinner.square}: it cannot move without losing the ${STRIKE_PIECE[p.behind.piece]}, and the ${STRIKE_PIECE[p.hitBy.piece]} on ${p.hitBy.square} hits it`);
}

/** The pawn defence of a hit unit whose take-back opens a line onto a loose piece. */
export function renderTakeBackDrop(d: DropRead, student: 'w' | 'b'): string {
  const other = d.mover === 'w' ? '…' : '';
  const own = d.mover === 'w' ? '' : '…';
  return closeSentence(`If ${other}${d.defence}, ${own}${d.capture}, and taking back with ${other}${d.takeBack} leaves ${unitWords(d.lost, student)} to ${own}${d.drop}`);
}

/** The lever comes before the guard (`guardsInTime`): their moves that would
 *  guard the dropped piece and close the trick, so the lever cannot wait. */
export function renderLeverBeforeGuard(d: DropRead, guards: readonly string[], lever: string, student: 'w' | 'b'): string | null {
  if (guards.length === 0) return null;
  const own = d.mover === 'w' ? '' : '…';
  return `${own}${lever} comes in time: one move later, ${orList([...guards])} would guard ${unitWords(d.lost, student)}, and then ${d.mover === 'w' ? '…' : ''}${d.defence} would hold.`;
}

/** Why the dropped piece has no guard (`DropRead.cutOff`): its own minor
 *  still at home beside it on the back rank. Null when there is no such cause. */
export function renderDropCutOff(d: DropRead, student: 'w' | 'b'): string | null {
  if (!d.cutOff) return null;
  const owner = d.lost.color === student ? 'your' : 'their';
  return `Nothing guards ${unitWords(d.lost, student)}: ${owner} ${STRIKE_PIECE[d.cutOff.piece]} on ${d.cutOff.square} is still at home, cutting it off along the back rank.`;
}

/** THE CAPTURE A LINE FORBIDS (`pinnedCaptures`, read by `lineTactics`): a
 *  pinned piece that cannot take, a capture that pins its own piece, a capture
 *  that opens a line onto a unit behind it. Said from the student's seat; the
 *  capture is always an "if". */
export function renderPinnedCapture(d: PinnedCapture, student: 'w' | 'b'): string {
  const own = d.side === student ? 'your' : 'their';
  const opp = d.side === student ? 'their' : 'your';
  const dot = (san: string, by: 'w' | 'b'): string => `${by === 'b' ? '…' : ''}${san}`;
  const them = d.side === 'w' ? 'b' : 'w';
  switch (d.kind) {
    case 'cannot-take':
      return d.absolute
        ? closeSentence(`${openSentence(`${own} ${d.taker.piece} on ${d.taker.square}`)} is pinned to ${own} king on ${d.behind.square} by the ${d.pinner.piece} on ${d.pinner.square}, so it cannot take ${opp} ${d.target.piece} on ${d.target.square}`)
        : closeSentence(`${openSentence(`${own} ${d.taker.piece} on ${d.taker.square}`)} cannot take ${opp} ${d.target.piece} on ${d.target.square}: it is pinned to ${own} queen on ${d.behind.square} by the ${d.pinner.piece} on ${d.pinner.square}`);
    case 'self-pin':
      return closeSentence(`If ${dot(d.capture, d.side)}, ${own} ${d.pinned.piece} on ${d.pinned.square} is left pinned to ${own} king on ${d.behind.square}, and ${dot(d.wins, them)} wins it`);
    case 'uncovers':
      return closeSentence(`If ${dot(d.capture, d.side)}, the ${d.line} opens onto ${own} ${d.lost.piece} on ${d.lost.square}, and ${dot(d.wins, them)} wins it`);
  }
}

/** THE GUARD THAT ONLY WORKS ON PAPER (`pinnedCaptures.guardOnPaper`, read by
 *  `lineTactics`): the new guard's take-back opens a line onto a piece of its
 *  own. Said from the student's seat. */
export function renderGuardOnPaper(x: import('./pinnedCaptures').PaperGuard, student: 'w' | 'b'): string {
  const mine = x.mover === student;
  const d = (side: 'w' | 'b', s: string): string => (side === 'b' ? `…${s}` : s);
  const them = x.mover === 'w' ? 'b' : 'w';
  const u = x.uncovers;
  return closeSentence(`${mine ? 'Your' : 'Their'} ${d(x.mover, x.san)} guards ${x.unit} only on paper: after ${d(them, x.capture)}, taking back with ${d(x.mover, u.capture)} opens the ${u.line} onto ${mine ? 'your' : 'their'} ${u.lost.piece} on ${u.lost.square}, and ${d(them, u.wins)} wins it`);
}

/** WHY NOT THAT MOVE (`whyNotMove`): the board's own reason a candidate falls
 *  short, from the student's seat, with how the engine rates it beside its
 *  best. A try is always an "if" (or "runs into"); the move played is said in
 *  the present. One sentence for the reason, one for the engine. */
export interface WhyNotData {
  /** The try as a player names it ("…Bc5"). */
  name: string;
  /** Other tries the same reason answers, most tempting first (may be empty). */
  alsoNames: readonly string[];
  /** The side that would play it is the student's. */
  mine: boolean;
  played: boolean;
  reason: WhyNotReason;
  best: string | null;
  costCp: number | null;
  engineBest: boolean;
  /** The best move named with its "…" when it is a Black move. */
  bestName: string | null;
  stem: number;
}

export function renderWhyNot(d: WhyNotData): string {
  const own = d.mine ? 'your' : 'their';
  const opp = d.mine ? 'their' : 'your';
  const oppWho = d.mine ? 'they' : 'you';
  const r = d.reason;
  let first: string;
  switch (r.kind) {
    case 'kick': {
      const seq = r.replies.length > 1 ? `${r.replies[0]} and then ${r.replies[r.replies.length - 1]}` : r.replies[0];
      const what = `${own} ${r.piece} on ${r.square}`;
      first = rotateStem([
        `${d.name} runs into ${seq}, which hits ${what}, so ${oppWho} gain a tempo`,
        `After ${d.name}, ${seq} hits ${what}, and ${oppWho} gain a tempo`,
      ], d.stem);
      break;
    }
    case 'check-hit':
      first = `${d.name} runs into ${r.reply}, a check that also hits ${own} ${r.piece} on ${r.square}, which nothing guards`;
      break;
    case 'less-central': {
      const better = d.name.startsWith('…') ? `…${r.better}` : r.better;
      first = rotateStem([`${d.name} is playable, but ${better} is a shade better: on ${r.betterSquare} ${own} ${r.piece} stands nearer the centre than on ${r.square}`, `${better} beats ${d.name} by a little: the ${r.piece} is more central on ${r.betterSquare} than on ${r.square}`], d.stem);
      break;
    }
    case 'shuts-in':
      first = rotateStem([`${d.name} shuts in ${own} ${r.piece} on ${r.square}`, `${d.name} blocks ${own} ${r.piece} on ${r.square}, which then has no square to go to`], d.stem);
      break;
    case 'opens-king-file':
      first = r.use
        ? rotateStem([`${d.name} opens the ${r.file}-file in front of ${own} king on ${r.king}, and ${r.use} comes straight down it`, `${d.name} clears the ${r.file}-file onto ${own} king on ${r.king}: ${r.use} uses it at once`], d.stem)
        : `${d.name} opens the ${r.file}-file in front of ${own} king on ${r.king}`;
      break;
    case 'outpost':
      first = `${d.name} lets ${r.reply} in, and no pawn of ${d.mine ? 'yours' : 'theirs'} can ever kick the ${r.piece} from ${r.square}`;
      break;
    case 'guarded':
      first = r.pinBlock
        ? `${d.name} pins ${opp} ${r.target} on ${r.targetSq} to ${opp} king, but that is no threat: the ${r.guard} on ${r.guardSq} guards it, and ${r.pinBlock} can step in to block the pin`
        : d.played
        ? `${d.name} hits ${opp} ${r.target} on ${r.targetSq}, but it is guarded: the ${r.guard} on ${r.guardSq} covers it${r.forward.length ? `. ${opp === 'your' ? 'Your' : 'Their'} ${r.target} can also step to ${orList(r.forward)} and stay just as far up the board` : ''}`
        : `${d.name} lines up on ${opp} ${r.target} on ${r.targetSq}, but that is no threat: the ${r.guard} on ${r.guardSq} guards it`;
      break;
    case 'can-wait': {
      const hits = [`${opp} ${r.piece} on ${r.from}`, ...r.also.map((a) => `${opp} ${a.piece} on ${a.square}`)];
      first = `${d.name} hits ${andList(hits)}, but ${r.reply} just ${r.back ? 'steps back to' : 'moves on to'} ${r.to} and nothing is won: ${d.name} does not run away, so there is no need to rush it`;
      break;
    }
    case 'met': {
      const tail = r.hits ? (r.pin ? `, and from ${r.to} it still pins ${own} ${r.hits.piece} on ${r.hits.square}` : `, and from ${r.to} it hits ${own} ${r.hits.piece} on ${r.hits.square}`) : '';
      first = `If ${d.name}, ${r.reply} answers it: ${opp} ${r.piece} steps from ${r.from} to ${r.to}${tail}`;
      break;
    }
    case 'escapes':
      first = r.safe.length === 1
        ? `${d.name} hits ${opp} ${r.piece} on ${r.from}, but it does not trap it: it still has ${r.to}, and ${r.reply} goes there`
        : `${d.name} hits ${opp} ${r.piece} on ${r.from}, but it does not trap it: it still has ${r.safe.join(' and ')}, and ${r.reply} gets out`;
      break;
    case 'block-guard':
      first = `${d.name} also hits ${opp} ${r.piece} on ${r.square}, but ${r.reply} blocks the check and guards it`;
      break;
    case 'lever': {
      const seq = r.replies.length > 1 ? `${r.replies[0]} and then ${r.replies[r.replies.length - 1]}` : r.replies[0];
      first = `${d.name} runs into ${seq}, which strikes at ${own} pawn on ${r.square}`;
      break;
    }
    case 'double':
      first = `${d.name} runs into ${r.reply}, which hits ${andList(r.targets.map((t) => `${own} ${t.piece} on ${t.square}`))} at once`;
      break;
    case 'check-king':
      {
      const n = d.alsoNames.length;
      const who = n === 0 ? d.name : n <= 2 ? andList([d.name, ...d.alsoNames]) : `${d.name}, ${d.alsoNames[0]} and ${countWord(n - 1)} other moves`;
      first = `${who} ${n === 0 ? 'runs' : 'all run'} into ${r.reply}, and ${own} king has to move, so it can no longer castle`;
    }
      break;
    case 'exposed':
      first = `${d.name} leaves ${own} ${r.piece} loose on ${r.square}: nothing guards it there, and ${r.hitter} hits it`;
      break;
    case 'block-develops':
      first = rotateStem([`${d.name} is easily met: ${r.reply} blocks the check and develops the ${r.piece}`, `After ${d.name}, ${r.reply} blocks it, and the ${r.piece} comes out at the same time`], d.stem);
      break;
    case 'king-runs':
      first = `${d.name} only chases the king: ${r.reply} steps it to ${r.to}`;
      break;
    case 'castles-into-hook':
      first = r.pawnMove ? `${d.name} makes a hook in front of ${own} king: ${opp} pawn on ${r.pawn} can march to ${r.contact} and hit ${own} pawn on ${r.hook}, prying a file open` : `${d.name} puts ${own} king behind a hook: ${opp} pawn on ${r.pawn} can march to ${r.contact} and hit ${own} pawn on ${r.hook}, prying a file open`;
      break;
    case 'ignores-threat':
      first = `${d.name} does nothing against the threat: ${own} ${r.piece} on ${r.square} was already hanging, and ${r.reply} takes it`;
      break;
    case 'doubles':
      first = `${d.name} doubles ${own} pawns on the ${r.file}-file`;
      break;
    case 'retreat-tempo':
      first = `${d.name} steps the ${r.piece} back while ${own} ${r.home.piece} on ${r.home.square} is still at home: a lost tempo`;
      break;
    case 'gets-trapped':
      first = rotateStem([`${d.name} runs into ${r.reply}, which traps ${own} ${r.piece} on ${r.square}`, `After ${d.name}, ${r.reply} leaves ${own} ${r.piece} on ${r.square} with no way out`], d.stem);
      break;
    case 'skewer':
      first = `${d.name} runs into ${r.reply}, a check that skewers ${own} king to ${own} ${r.piece} on ${r.square}`;
      break;
    case 'leaves-king':
      first = r.moves.length ? `${d.name} takes ${own} queen away from ${own} king: after ${r.moves.join(' ')}, ${r.check} comes with check` : `${d.name} takes ${own} queen away from ${own} king, and ${r.check} comes with check`;
      break;
    case 'opens-line':
      first = `${d.name} opens a line for them: after ${r.moves.join(' ')}, ${r.taker} takes ${own} ${r.piece} on ${r.square}`;
      break;
    case 'walks-into-pin':
      first = !r.reply ? `${d.name} walks into a pin: ${opp} ${r.pinner} on ${r.pinnerSq} pins ${own} ${r.piece} on ${r.square} to ${own} ${r.behind} on ${r.behindSq}` : rotateStem([`${d.name} walks into a pin: ${r.reply} pins ${own} ${r.piece} on ${r.square} to ${own} ${r.behind} on ${r.behindSq}`, `After ${d.name}, ${r.reply} pins ${own} ${r.piece} on ${r.square} against ${own} ${r.behind}`], d.stem);
      break;
    case 'discovered':
      first = `${d.name} runs into ${r.reply}${r.took ? `, which takes ${own} ${r.took}` : ''}: a discovered check from ${opp} ${r.checker} on ${r.checkerSq}`;
      break;
    case 'lure': {
      const what = r.motif === 'double' ? 'a double check' : r.motif === 'discovered' ? 'a discovered check' : r.motif === 'hits' ? `a check that also hits ${own} ${r.wins?.piece ?? 'piece'} on ${r.wins?.square ?? ''}` : r.wins ? `a check that forks ${own} king and ${own} ${r.wins.piece} on ${r.wins.square}` : 'a forking check';
      const up = r.up >= 3 ? 'a piece' : r.up >= 2 ? 'two pawns' : 'a pawn';
      first = `${d.name} runs into ${r.lure}: after ${r.take}, ${r.reply}${r.took ? ` takes ${own} ${r.took} with` : ' is'} ${what}${r.wins && (r.motif === 'discovered' || r.motif === 'double') ? `, and ${own} ${r.wins.piece} on ${r.wins.square} falls` : ''}${r.sac ? `. The sacrifice comes back with ${up} to spare` : `, and the line nets ${d.mine ? 'them' : 'you'} ${up}`}`;
      break;
    }
    case 'grab-trapped':
      first = r.stranded ? `${d.name} grabs the ${r.took}, but ${own} ${r.piece} on ${r.square} is stranded there: every square it can go to loses it`
        : r.reply
        ? rotateStem([`${d.name} grabs the ${r.took}, but after ${r.reply} ${own} ${r.piece} on ${r.square} is trapped`, `${d.name} wins ${withArticle(r.took)}, then ${r.reply} leaves ${own} ${r.piece} on ${r.square} with no way out`], d.stem)
        : `${d.name} grabs the ${r.took}, but ${own} ${r.piece} on ${r.square} has no way out`;
      break;
    case 'hole':
      first = rotateStem([
        `${d.name} gives up the ${r.square} square for good: no pawn of ${d.mine ? 'yours' : 'theirs'} can cover it again, and ${opp} ${r.by.piece} on ${r.by.square} can get there`,
        `After ${d.name}, no pawn of ${d.mine ? 'yours' : 'theirs'} can ever cover ${r.square} again, a hole for ${opp} ${r.by.piece} on ${r.by.square}`,
      ], d.stem);
      // The other side of the ledger: the mover's pieces still cover the
      // square, and a pawn behind it can step onto it later and fill it.
      if (r.cover.length > 0 || r.fill) {
        const covers = r.cover.length > 0 ? `${own} ${andList(r.cover.map((c) => `${c.piece} on ${c.square}`))} still ${r.cover.length === 1 ? 'covers' : 'cover'} ${r.square}, though` : '';
        const fills = r.fill ? `${own} pawn on ${r.fill} can still step up to ${r.square} later to fill it${covers ? '' : ', though'}` : '';
        const both = `${covers}${covers && fills ? ', and ' : ''}${fills}`;
        first += `. ${openSentence(both)}`;
      }
      break;
    case 'hands-square':
      first = rotateStem([
        `${d.name} lets ${opp} ${r.piece} on ${r.from} into ${r.square}, where it ${landingWords(r.landing, d.mine)}`,
        `After ${d.name}, ${opp} ${r.piece} on ${r.from} can come to ${r.square}, where it ${landingWords(r.landing, d.mine)}`,
      ], d.stem);
      break;
    case 'pawn-loose':
      if (r.piece) {
        const pawns = r.piece.through.length === 1 ? `the pawn on ${r.piece.through[0]}` : `the pawns on ${andList([...r.piece.through])}`;
        first = `${d.name} takes the pawn guard away from ${own} ${r.piece.piece} on ${r.square}, and ${opp} ${r.piece.by.piece} on ${r.piece.by.square} is lined up on it with only ${pawns} between${r.piece.loose ? `: once that line opens the ${r.piece.piece} hangs, so it needs a guard first` : ''}`;
        // How it opens, move by move (`whyNotMove.lineOpens`): the proof of
        // the claim, and what the mover gets back when the line is a trade.
        if (r.piece.loose && r.piece.opens) {
          const o = r.piece.opens;
          const run = o.moves.length > 1 ? `${o.moves.slice(0, -1).join(' ')} and then ${o.moves[o.moves.length - 1]}` : o.moves[0];
          // A piece comes back for it: the line is a trade, so "it needs a
          // guard first" (a verdict the board does not bear out) is not said.
          if (o.back) first = first.replace(', so it needs a guard first', '');
          first += `. The line opens with ${run}: if ${d.mine ? 'you take' : 'they take'} with ${o.take}, ${o.wins} takes the ${r.piece.piece}${o.back ? `, but ${o.back.san} takes ${opp} ${o.back.piece} on ${o.back.square} in return, so it comes to a trade of pieces and not a lost ${r.piece.piece}` : ''}`;
        }
        break;
      }
      first = `${d.name} leaves ${own} pawn on ${r.square} with no pawn to guard it${r.open ? `, on a file open to ${opp} rooks` : r.hitBy ? `, and after ${r.hitBy} it is under fire` : ''}`;
      break;
    case 'hangs':
      first = rotateStem([`${d.name} leaves ${own} ${r.piece} on ${r.square} to be taken: ${r.taker} wins it`, `${d.name} drops ${own} ${r.piece}: ${r.taker} takes it`], d.stem);
      break;
    case 'loses':
      first = rotateStem([`${d.name} fails: ${r.because}`, `${d.name} doesn't work: ${r.because}`], d.stem);
      break;
    case 'home-squares': {
      const parts = r.squares.map((x) => x.why === 'covered'
        ? `${x.to} is covered by ${opp} ${x.by?.piece ?? 'piece'} on ${x.by?.square ?? ''}`
        : x.why === 'blocks'
          ? `${x.to} takes the square from ${own} ${x.by?.piece ?? 'piece'} on ${x.by?.square ?? ''}`
          : `on ${x.to} ${x.move ?? 'a minor'} hits it at once`);
      first = rotateStem([
        `${own === 'your' ? 'Your' : 'Their'} ${r.piece} on ${r.from} has no easy square yet: ${andList(parts)}`,
        `Where does ${own} ${r.piece} on ${r.from} go? ${openSentence(andList(parts))}`,
      ], d.stem);
      break;
    }
    case 'check-taken':
      first = rotateStem([`${d.name} looks dangerous, but ${r.taker} just takes the ${r.piece}`, `${d.name} is a check at the king, yet ${r.taker} simply removes the ${r.piece}`], d.stem);
      break;
    case 'king-steps':
      first = `${d.name} uncovers a check, but ${r.reply} steps the king out${r.hits ? `, and the king hits ${own} ${r.hits.piece} on ${r.hits.square}` : ''}`;
      break;
  }
  if (d.played || !d.bestName) return `${first}.`;
  if (d.engineBest) return `${first}. The engine still rates it best, a little ahead of ${d.bestName}.`;
  // Close to the best, the engine has no preference worth saying (the moves
  // of one worth are evalWords' "any of these" claim).
  if (d.costCp !== null && d.costCp < 30) return `${first}.`;
  return `${first}. The engine prefers ${d.bestName}.`;
}

// ───────────── SQUARE READS (`squareReads`): what a square does for a piece,
// what a pawn move leaves, where the king stands (Danya gold 2026-12-06). ─────

const SQ_PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const sqOwner = (mine: boolean): string => (mine ? 'your' : 'their');
const sqOwnerCap = (mine: boolean): string => (mine ? 'Your' : 'Their');

/** The move's piece guards own units from its new square. `subject` names the
 *  move ("Be6", "Your move"). */
export function renderSquareGuards(d: { mine: boolean; piece: string; to: string; guards: readonly string[]; units: readonly string[]; hit: { by: string; byPiece: string } | null; quieter: { square: string; room: number; altRoom: number } | null; retreat: boolean }, subject: string, key: string): string {
  const own = sqOwner(d.mine);
  const piece = SQ_PIECE[d.piece] ?? 'piece';
  const things = andList(d.guards.map((s, i) => `${own} ${SQ_PIECE[d.units[i]] ?? 'piece'} on ${s}`));
  const under = d.hit && d.guards.length === 1 ? `, which ${d.mine ? 'their' : 'your'} ${SQ_PIECE[d.hit.byPiece] ?? 'piece'} on ${d.hit.by} attacks` : '';
  if (d.quieter) {
    return rotateStem([
      `${subject} puts ${own} ${piece} on a modest square, but it has a job there: on ${d.to} it guards ${things}${under}.`,
      `${d.to} is a quieter square for ${own} ${piece} than ${d.quieter.square}, and it does real work: it guards ${things}${under}.`,
    ], stemKeyOf(key));
  }
  if (d.retreat) return `${subject} drops ${own} ${piece} back to defend: on ${d.to} it guards ${things}${under}.`;
  return `On ${d.to} ${own} ${piece} guards ${things}${under}.`;
}

/** The move takes the best square of an own knight still at home. */
export function renderOwnSquareTaken(d: { mine: boolean; to: string; knight: string; left: readonly string[] }, subject: string): string {
  const own = sqOwner(d.mine);
  const left = d.left.length === 0 ? 'and it has no good square left' : `which is left with only ${andList([...d.left])}`;
  return `${subject} takes ${d.to} from ${own} own knight on ${d.knight}, ${left}.`;
}

/** The board: a home knight's square sat on by its own bishop (`squareSatOn`). */
export function renderSquareSatOn(d: { mine: boolean; knight: string; square: string; left: readonly string[] }, key: string): string {
  const own = d.mine ? 'your' : 'their';
  const Own = d.mine ? 'Your' : 'Their';
  const left = d.left.length === 0 ? 'the knight has no good square left' : `the knight is left with only ${andList([...d.left])}`;
  return rotateStem([
    `${Own} bishop on ${d.square} sits on the square ${own} knight on ${d.knight} wants: ${left}.`,
    `${Own} knight on ${d.knight} cannot use ${d.square}, where ${own} own bishop stands, so ${left}.`,
  ], stemKeyOf(key));
}

/** The move clears its square for another piece of the mover's. `arrives` is
 *  the engine's half and is said only as far as the engine's line has it:
 *  `next` the very next move, `later` within the moves after, `null` nothing
 *  is claimed about when (the board fact `relieved` then carries the read). */
export function renderVacatedFor(d: { mine: boolean; square: string; piece: string; from: string; arrives: 'next' | 'later' | null; relieved?: { to: string; guard: string } }, subject: string): string {
  const own = sqOwner(d.mine);
  const piece = SQ_PIECE[d.piece] ?? 'piece';
  const when = d.arrives === 'next' ? ', which goes there next' : d.arrives === 'later' ? ', which is headed there' : '';
  const lead = `${subject} clears ${d.square} for ${own} ${piece} on ${d.from}${when}.`;
  if (!d.relieved) return lead;
  // The weak pawn has stepped off: the piece that watched it is free to go.
  return `${lead} On ${d.square} the pawn had no pawn to guard it, so the ${piece} had to watch it. On ${d.relieved.to} ${own} pawn on ${d.relieved.guard} guards it, and nothing is left on ${d.square} for ${d.mine ? 'them' : 'you'} to take: the ${piece} is free to leave ${d.from}.`;
}

/** A pawn move hands a knight a guarded rim square that still eyes a hole. */
export function renderRimSquare(d: { mine: boolean; pawn: string; knight: string; square: string; eyes: readonly string[] }, subject: string): string {
  const foe = d.mine ? 'theirs' : 'yours';
  return `${subject} gives ${sqOwner(d.mine)} knight on ${d.knight} a safe square on ${d.square}, guarded by the pawn on ${d.pawn}. The rim is fine there: from ${d.square} the knight eyes ${andList([...d.eyes])}, where no pawn of ${foe} can chase it.`;
}

/** A knight stepped back to a square that sees nothing ahead: the hop on that does. */
export function renderKnightReroute(d: { mine: boolean; at: string; next: string; eyes: readonly string[] }): string {
  return `From ${d.at} ${sqOwner(d.mine)} knight sees nothing in ${d.mine ? 'their' : 'your'} half yet, but it can go on to ${d.next}, where it eyes ${andList([...d.eyes])}.`;
}

/** A queen deep in the other half with nothing loose to hit and few safe squares. */
export function renderQueenAdrift(d: { mine: boolean; queen: string; safe: readonly string[]; boxedRook?: { square: string; by: ReadonlyArray<{ piece: string; square: string }> } }): string {
  const back = d.safe.length === 0 ? 'and it has no safe square to go to' : `and only ${andList([...d.safe])} ${d.safe.length === 1 ? 'is' : 'are'} safe for it`;
  const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const rook = d.boxedRook
    ? ` ${sqOwnerCap(d.mine)} rook on ${d.boxedRook.square} is stuck beside it: its own ${andList(d.boxedRook.by.map((b) => `${NAME[b.piece]} on ${b.square}`))} stand on every square next to it, so it cannot move at all.`
    : '';
  return `${sqOwnerCap(d.mine)} queen on ${d.queen} is stranded in no man's land: it hits nothing loose there, ${back}.${rook}`;
}

/** A bishop captured: the colour left unopposed, or the bad bishop left over. */
export function renderBishopLeft(d: { kind: 'unopposed' | 'bad'; loserIsStudent: boolean; light: boolean; bishop: string; squares: readonly string[] }): string {
  const colour = d.light ? 'light' : 'dark';
  if (d.kind === 'unopposed') {
    const winner = sqOwner(!d.loserIsStudent);
    const aim = d.squares.length > 0 ? ` It bears on ${andList(d.squares.map((s) => `${sqOwner(d.loserIsStudent)} pawn on ${s}`))}, beside ${sqOwner(d.loserIsStudent)} king.` : '';
    return `${sqOwnerCap(d.loserIsStudent)} ${colour}-squared bishop is gone, so ${winner} bishop on ${d.bishop} has no rival on the ${colour} squares.${aim}`;
  }
  return `The trade leaves ${d.loserIsStudent ? 'you' : 'them'} the ${colour}-squared bishop on ${d.bishop}, a bad bishop shut in behind ${sqOwner(d.loserIsStudent)} own pawns on ${andList([...d.squares])}.`;
}

/** A pawn move leaves an own pawn with no pawn to guard it. */
export function renderGuardLost(d: { mine: boolean; pawn: string; left: string; piece?: string; queenTo?: string | null; king?: string; xray?: { from: string; piece: string; through: readonly string[]; loose: boolean } }, subject: string): string {
  if (d.piece && d.piece !== 'p' && d.xray) {
    const pawns = d.xray.through.length === 1 ? `the pawn on ${d.xray.through[0]}` : `the pawns on ${andList([...d.xray.through])}`;
    return `${subject} takes the pawn guard away from ${sqOwner(d.mine)} ${PIECE_NAMES[d.piece] ?? 'piece'} on ${d.left}, and ${d.mine ? 'their' : 'your'} ${PIECE_NAMES[d.xray.piece] ?? 'piece'} on ${d.xray.from} is lined up on it with only ${pawns} between. ${d.xray.loose ? `If that line opens, the ${PIECE_NAMES[d.piece] ?? 'piece'} hangs, so it needs a guard first.` : `If that line opens, only pieces hold the ${PIECE_NAMES[d.piece] ?? 'piece'}.`}`;
  }
  if (d.piece && d.piece !== 'p') return `${subject} takes the pawn guard away from ${sqOwner(d.mine)} ${PIECE_NAMES[d.piece] ?? 'piece'} on ${d.left}, ${d.queenTo ? `and ${d.mine ? 'their' : 'your'} queen can hit it from ${d.queenTo}` : `where ${d.mine ? 'they' : 'you'} already hit it`}.`;
  const king = d.king ? ` ${d.mine ? 'Your' : 'Their'} king on ${d.king} stands beside it and covers it for now, which is what lets the push be played.` : '';
  return `${subject} leaves ${sqOwner(d.mine)} pawn on ${d.left} with no pawn to guard it, a lasting weakness.${king}`;
}

/** A king move's guard duty: the pieces it now guards, the pieces it leaves without a guard. */
export function renderKingGuard(d: { mine: boolean; to: string; gains: ReadonlyArray<{ square: string; piece: string }>; loses: ReadonlyArray<{ square: string; piece: string; cut?: { square: string; piece: string } }>; thins: ReadonlyArray<{ square: string; piece: string; guard: { square: string; piece: string }; eyed: { square: string; piece: string }; through: { square: string; piece: string; mine: boolean } }> }, subject: string): string {
  const own = sqOwner(d.mine);
  const list = (xs: ReadonlyArray<{ square: string; piece: string }>): string => andList(xs.map((x, i) => `${i === 0 ? `${own} ` : ''}${PIECE_NAMES[x.piece] ?? 'piece'} on ${x.square}`));
  const out: string[] = [];
  if (d.gains.length) out.push(`${subject} also guards ${list(d.gains)}: from ${d.to} the king covers ${d.gains.length === 1 ? 'it' : 'them'}, and nothing did before.`);
  if (d.loses.length) {
    const cuts = d.loses.map((x) => (x.cut ? ` On ${d.to} the king also stands between ${own} ${PIECE_NAMES[x.cut.piece] ?? 'piece'} on ${x.cut.square} and ${x.square}.` : '')).join('');
    out.push(`${d.gains.length ? 'It' : subject} takes the king away from ${list(d.loses)}, which the king guarded: ${d.loses.length === 1 ? 'it has' : 'they have'} no guard now.${cuts}`);
  }
  for (const x of d.thins) {
    const theirs = d.mine ? 'their' : 'your';
    out.push(`${out.length ? 'It also' : subject} leaves ${own} ${PIECE_NAMES[x.piece] ?? 'piece'} on ${x.square} with one guard, the ${PIECE_NAMES[x.guard.piece] ?? 'piece'} on ${x.guard.square}: the king covered it from where it stood, and ${theirs} ${PIECE_NAMES[x.eyed.piece] ?? 'piece'} on ${x.eyed.square} looks at it through the ${PIECE_NAMES[x.through.piece] ?? 'piece'} on ${x.through.square}.`);
  }
  return out.join(' ');
}

/** An advanced pawn that takes two development squares from their minors. */
export function renderPawnClamp(d: { mine: boolean; pawn: string; taken: Array<{ square: string; piece: string; from: string }>;
  hit: { by: Array<{ square: string; piece: string }>; guards: Array<{ square: string; piece: string }> } | null }): string {
  const whose = d.mine ? 'their' : 'your';
  const own = d.mine ? 'your' : 'their';
  const parts = d.taken.map((t) => `${t.square} from ${whose} ${PIECE_NAMES[t.piece] ?? 'piece'} on ${t.from}`);
  const head = `${d.mine ? 'Your' : 'Their'} pawn on ${d.pawn} takes ${andList(parts)}: it clamps ${whose} development.`;
  if (!d.hit) return head;
  // The clamp under fire: the pawn the whole set-up rests on, so it is held,
  // never handed over for nothing.
  const u = (x: { square: string; piece: string }, w: string): string => `${w} ${PIECE_NAMES[x.piece] ?? 'piece'} on ${x.square}`;
  const guards = d.hit.guards.length ? `${d.hit.guards.length === 1 ? 'only ' : ''}${andList(d.hit.guards.map((x) => u(x, own)))} ${d.hit.guards.length === 1 ? 'guards' : 'guard'} it` : 'nothing guards it';
  return `${head} That makes it the pawn ${d.mine ? 'you have' : 'they have'} to hold: ${andList(d.hit.by.map((x) => u(x, whose)))} ${d.hit.by.length === 1 ? 'hits' : 'hit'} it, and ${guards}.`;
}

/** A knight one hop from an outpost its pawn backs and no enemy pawn can
 *  ever hit; `watcher` covers the square now, and a trade there brings the
 *  backing pawn onto it. */
export function renderOutpostWatch(d: { mine: boolean; knight: string; square: string; pawn: string; watcher: { square: string; piece: string } | null; alsoWatch: Array<{ square: string; piece: string }> }, key: string): string {
  const own = d.mine ? 'your' : 'their';
  const foe = d.mine ? 'their' : 'your';
  const pn = (x: { square: string; piece: string }): string => `${PIECE_NAMES[x.piece] ?? 'piece'} on ${x.square}`;
  const watchers = d.watcher ? [d.watcher, ...d.alsoWatch] : [];
  const tail = d.watcher
    ? ` ${foe === 'your' ? 'Your' : 'Their'} ${andList(watchers.map(pn))} ${watchers.length === 1 ? 'keeps' : 'keep'} watch on ${d.square}, but a trade there brings ${own} pawn from ${d.pawn} to ${d.square} instead.`
    : ` Nothing of ${d.mine ? 'theirs' : 'yours'} covers ${d.square} yet.`;
  return rotateStem([
    `${d.mine ? 'Your' : 'Their'} knight on ${d.knight} can jump to ${d.square}, an outpost: ${own} pawn on ${d.pawn} backs it up, and no pawn of ${d.mine ? 'theirs' : 'yours'} can ever kick it.${tail}`,
    `${d.square} is an outpost for ${own} knight on ${d.knight}, one jump away: no pawn of ${d.mine ? 'theirs' : 'yours'} can ever kick it, and ${own} pawn on ${d.pawn} backs it up.${tail}`,
  ], stemKeyOf(key));
}

/** A king that can still castle short onto a side whose f-pawn has gone. */
export function renderCastleShorn(d: { mine: boolean; king: string; castleTo: string }, key: string): string {
  const own = d.mine ? 'your' : 'their';
  return rotateStem([
    `${d.mine ? 'Your' : 'Their'} king on ${d.king} can still castle short, but that side is not as safe as it used to be: ${own} f-pawn is gone, so the f-file leads straight to ${d.castleTo}.`,
    `Castling short is not as safe for ${own} king as it used to be: with ${own} f-pawn gone, nothing covers the f-file in front of ${d.castleTo}.`,
  ], stemKeyOf(key));
}

/** A pawn pushed up the board with nothing guarding it. */
export function renderOverextended(d: { mine: boolean; pawn: string; hitFrom: string }, subject: string): string {
  return `${subject} runs ${sqOwner(d.mine)} pawn forward to ${d.pawn} with no piece or pawn guarding it, so it is overextended: ${d.hitFrom} hits it at once.`;
}

/** A pawn that pressed a chain's base steps past it. */
export function renderChainRelief(d: { mine: boolean; pawn: string; base: string; head: string }, subject: string): string {
  const chain = sqOwner(!d.mine);
  return `${subject} takes the pressure off ${chain} pawn on ${d.base}: no pawn hits the base of ${chain} ${d.base}–${d.head} chain any more, so the chain is safe.`;
}

/** The castled king with no flight square: which pawn makes luft. */
export function renderLuft(d: { mine: boolean; push: string; flight: string; instead: { push: string; flight: string; bishop: string } | null; weakened: 'light' | 'dark' | null }): string {
  const own = sqOwner(d.mine);
  const foe = d.mine ? 'their' : 'your';
  const head = `${sqOwnerCap(d.mine)} king has no flight square off the back rank, so the last safety step is luft.`;
  if (!d.instead) return `${head} ${d.push} gives it ${d.flight}.`;
  return `${head} Make it with ${d.push}, not ${d.instead.push}: ${d.instead.push} would leave ${own} king ${d.instead.flight}, a square ${foe} bishop on ${d.instead.bishop} can cover. ${d.push} weakens the ${d.weakened} squares, and that does not matter: ${d.mine ? 'they have' : 'you have'} no ${d.weakened}-squared bishop.`;
}

/** A king left in the middle with its pieces at home. */
export function renderKingStuck(d: { mine: boolean; king: string; home: readonly string[]; pieces: readonly string[]; blocksCastle: { square: string; piece: string } | null }): string {
  const own = sqOwner(d.mine);
  const at = andList(d.home.map((s, i) => `${SQ_PIECE[d.pieces[i]] ?? 'piece'} on ${s}`));
  if (d.blocksCastle) return `${sqOwnerCap(d.mine)} king is still in the middle and cannot castle until the ${SQ_PIECE[d.blocksCastle.piece] ?? 'piece'} on ${d.blocksCastle.square} gets out of the way. ${sqOwnerCap(d.mine)} ${at} have not moved yet.`;
  return `${sqOwnerCap(d.mine)} king is stuck in the middle on ${d.king}, with ${own} ${at} still at home.`;
}

/** Where the book goes when the name is not news yet: two families, or the
 *  named line the move sets up. `san` is the move. */
export function renderOpeningRoads(d: { kind: 'families'; names: readonly [string, string] } | { kind: 'sets-up'; name: string }, san: string, key: string): string {
  const move = san.replace(/[+#!?]+$/, '');
  if (d.kind === 'families') {
    return rotateStem([
      `${move} points to two openings: the ${d.names[0]} or the ${d.names[1]}.`,
      `After ${move} the game heads for the ${d.names[0]} or the ${d.names[1]}.`,
    ], stemKeyOf(key));
  }
  return `${move} sets up ${d.name}.`;
}

/** A pawn pushed onto a file the other side's heavy piece holds, where no pawn can ever guard it. */
export function renderFileTarget(d: { mine: boolean; pawn: string; heavy: string; heavyPiece: string }, subject: string): string {
  return `${subject} makes a new weakness: no pawn can ever guard ${sqOwner(d.mine)} pawn on ${d.pawn}, and ${sqOwner(!d.mine)} ${SQ_PIECE[d.heavyPiece] ?? 'piece'} on ${d.heavy} already bears on it down the ${d.pawn[0]}-file.`;
}

/** WHAT A MOVE IS FOR (`purposeIdeas`, transcript gold move-purpose /
 *  threat-made). `subject` is how the move is said ("Ne2", "Your move");
 *  `mine` whether the mover is the student. One idea a sentence. */
export function renderPurposeIdea(x: PurposeIdea, subject: string, mine: boolean, key: string): string {
  const own = mine ? 'your' : 'their';
  const other = mine ? 'their' : 'your';
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const Sub = openSentence(subject);
  switch (x.kind) {
    case 'room': {
      const piece = x.follow.piece === 'p' ? `${x.follow.to[0]}-pawn` : P(x.follow.piece);
      const when = x.next ? `${x.follow.san} comes next` : `${x.follow.san} can follow`;
      const point = x.point.kind === 'guards'
        ? `on ${x.follow.to} it guards ${own} ${P(x.point.piece)} on ${x.point.square}`
        : `from ${x.follow.to} it bears down on ${x.point.square}, beside ${other} king`;
      return rotateStem([
        `${Sub} clears ${x.vacated} for ${own} ${piece}: ${when}, and ${point}.`,
        `${Sub} clears ${x.vacated} for ${own} ${piece}. ${openSentence(when)}, and ${point}.`,
      ], stemKeyOf(key));
    }
    case 'heads':
      return rotateStem([
        `${Sub} heads for ${x.to}: from there ${own} ${P(x.piece)} bears down on ${x.square}, beside ${other} king.`,
        `${Sub} is on its way to ${x.to}, where ${own} ${P(x.piece)} eyes ${x.square} next to ${other} king.`,
      ], stemKeyOf(key));
    case 'route':
      return x.target
        ? rotateStem([
          `${Sub} is on its way to ${x.to}: from there ${own} ${P(x.piece)} hits ${other} ${P(x.target.piece)} on ${x.target.square}.`,
          `${Sub} heads for ${x.to}, where ${own} ${P(x.piece)} goes after ${other} ${P(x.target.piece)} on ${x.target.square}.`,
        ], stemKeyOf(key))
        : `${Sub} is on its way to ${x.to}, a central square where no ${other === 'your' ? 'pawn of yours' : 'pawn of theirs'} can ever kick ${own} ${P(x.piece)} away.`;
    case 'lineUp': {
      // The pieces between are lit on the board; the sentence names them by
      // what they are, so it reads one square, not a list (human voice).
      const mid = andList(x.between.map((b) => `${b.mine ? own : other} ${P(b.piece)}`));
      return `${Sub} lines up with ${other} ${P(x.target.piece)} on ${x.target.square}: only ${mid} ${x.between.length === 1 ? 'stands' : 'stand'} between.`;
    }
    case 'unpin':
      if (x.took) return `${Sub} takes ${other} ${P(x.pinner.piece)} on ${x.pinner.square} that pinned ${own} ${P(x.pinned.piece)} on ${x.pinned.square}, so the ${P(x.pinned.piece)} is free to move.`;
      return `${Sub} steps ${own} ${P(x.piece)} out of the pin: ${other} ${P(x.pinner.piece)} on ${x.pinner.square} no longer pins ${own} ${P(x.pinned.piece)} on ${x.pinned.square} to it, so the ${P(x.pinned.piece)} is free to move.`;
    case 'aimsKing':
      return rotateStem([
        `${Sub} points ${own} ${P(x.piece)} at ${other} king on ${x.king}: it now hits the pawn on ${x.pawn} in front of it.`,
        `${Sub} aims ${own} ${P(x.piece)} at ${other} king: it bears on the pawn on ${x.pawn}, the king's cover on ${x.king}.`,
      ], stemKeyOf(key));
    case 'clearsLine': {
      const mid = andList(x.between.map((b) => `${b.mine ? own : other} ${P(b.piece)} on ${b.square}`));
      return `${Sub} clears the line for ${own} ${P(x.slider.piece)} on ${x.slider.square}: it now stares at ${other} ${P(x.target.piece)} on ${x.target.square}, with only ${mid} between.`;
    }
    case 'queenOut':
      return `${Sub} brings ${own} queen off its home square and into play.`;
    case 'pressure':
      return `${Sub} adds ${x.attackers === 2 ? 'a second' : x.attackers === 3 ? 'a third' : 'another'} attacker on ${other} ${P(x.target.piece)} on ${x.target.square}. Now it is hit as often as it is guarded, so no guard can leave it.`;
    case 'twoThreats':
      return `${Sub} makes two threats at once: ${x.threats[0]} and ${x.threats[1]}. One move cannot meet both.`;
    case 'savesLeavesTwo': {
      const same = x.loose.every((l) => l.piece === x.loose[0].piece);
      const theirs = same
        ? `${other} ${P(x.loose[0].piece)}s on ${andList(x.loose.map((l) => l.square))}`
        : andList(x.loose.map((l) => `${other} ${P(l.piece)} on ${l.square}`));
      return `${Sub} takes ${own} ${P(x.piece)} off ${x.from}, where it hung, and ${theirs} still hang. They cannot save them all.`;
    }
    case 'kickSafe': {
      const k = x.kicks[0];
      return `On ${x.square} ${own} ${P(x.piece)} is safe from ${k.san}: ${own} pawn on ${k.cover} covers ${k.to}.`;
    }
    case 'handover':
      return `${Sub} adds a guard to ${own} ${P(x.target.piece)} on ${x.target.square}, which ${other} ${P(x.by.piece)} attacks. So ${own} ${P(x.leaver.piece)} is free to go to ${x.leaver.to}.`;
    case 'otherRecapture':
      return `${x.alt} was just as good, and it would also have guarded ${own} ${P(x.guards.piece)} on ${x.guards.square}, which ${other} ${P(x.by.piece)} on ${x.by.square} attacks.`;
    case 'keepsGuard':
      return `${Sub} keeps ${own} ${P(x.guard.piece)} on ${x.guard.square}, where it guards ${own} ${P(x.target.piece)} on ${x.target.square} against ${other} ${andList(x.attackers.map((a) => P(a.piece)))}.`;
    case 'backsGuard': {
      const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : n === 3 ? 'three times' : `${n} times`);
      return rotateStem([
        `${Sub} puts ${own} ${P(x.piece)} behind ${own} ${P(x.front.piece)} on ${x.front.square}, so it guards ${own} ${P(x.target.piece)} on ${x.target.square} too: hit ${times(x.attackers)}, it is now guarded ${times(x.guards + 1)}.`,
        `${Sub} backs up ${own} ${P(x.front.piece)} on ${x.front.square} from behind: one more guard for ${own} ${P(x.target.piece)} on ${x.target.square}, which ${other} pieces hit ${times(x.attackers)}.`,
      ], stemKeyOf(key));
    }
    case 'stopsPassers':
      return rotateStem([
        `${Sub} guards ${own} pawn on ${x.pawn}: if it fell, ${other} pawns on ${x.passers[0]} and ${x.passers[1]} would be two connected passed pawns.`,
        `${Sub} holds ${own} pawn on ${x.pawn}, the one thing stopping ${other} pawns on ${x.passers[0]} and ${x.passers[1]} from being two connected passed pawns.`,
      ], stemKeyOf(key));
    case 'seventh': {
      const step = dotted(x.step, x.side);
      const units = andList(x.hits.map((h) => `${other} ${P(h.piece)} on ${h.square}`));
      const does = x.check && x.hits.length ? `comes with check and hits ${units}` : x.check ? `comes with check` : `hits ${units}`;
      return rotateStem([
        `${Sub} aims for ${x.to} on the seventh rank: left alone, ${step} ${does}.`,
        `${Sub} heads for the seventh rank: if ${mine ? 'they let' : 'you let'} it, ${step} ${does}.`,
      ], stemKeyOf(key));
    }
    case 'closeButWeakens': {
      const best = mine ? x.best : `…${x.best}`;
      return `${Sub} is ${x.costCp < 10 ? 'about as good as' : 'close to'} ${best}, but it leaves ${own} pawn on ${x.loose} with no pawn to guard it.`;
    }
    case 'tradesRouter':
      return `${Sub} removes ${other} knight before it can come ${x.route[0]} and ${x.route[1]}, next to ${own} king on ${x.king}.`;
    case 'guardsRookFile':
      return `${Sub} guards ${own} rook on ${x.rook}, which faces ${other} ${P(x.enemy.piece)} on ${x.enemy.square} down the ${x.file}-file: once the pawns there trade, the file opens and the rook is not left hanging.`;
    case 'takesRetreat': {
      const kick = mine ? `…${x.kick}` : x.kick;
      return `${Sub} takes ${x.square} from ${own} knight on ${x.knight}: after ${kick} kicks it, its best square is ${orList([...x.left])}, a worse one.`;
    }
    case 'wrongWing': {
      const castle = mine ? x.castle : `…${x.castle}`;
      const by = x.costCp < 80 ? 'about two-thirds of a pawn' : x.costCp < 120 ? 'about a pawn' : 'more than a pawn';
      return `${Sub} gets ready to castle long, but the king belongs on the other wing: ${castle} is better, by ${by}.`;
    }
    case 'releasesTension':
      return `${Sub} hits ${other} ${P(x.kicked.piece)} on ${x.kicked.square}, but it lets go of ${other} pawn on ${x.released}: the tension in the centre is gone.`;
    case 'kingOffLine':
      return `After ${x.reply}, ${own} ${P(x.pinned.piece)} on ${x.pinned.square} is pinned to ${own} king on ${x.king}. ${x.kingMove} first takes the king off that ${x.line}.`;
  }
}

// ───────────── WHAT A TRY LEADS TO (`tryLines`, Danya gold about = "try",
// 2026-12-06). Relation `try`: always "if …" / "after …", the path from the
// board on screen. ─────────────

/** A try this far below the engine's best (cp) that drives their piece to a
 *  better square is said to help them. */
const TRY_HELPS_CP = 40;
const TRY_PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
function tryUnit(u: TryUnit, student: 'w' | 'b'): string {
  return `${u.color === student ? 'your' : 'their'} ${TRY_PIECE[u.piece]} on ${u.square}`;
}
const tryWho = (c: 'w' | 'b', student: 'w' | 'b', cap = false): string => (c === student ? (cap ? 'You' : 'you') : (cap ? 'They' : 'they'));

/** Who stands better after the try, in words (White's seat, cp). */
function tryStanding(cp: number | null, mate: number | null, student: 'w' | 'b'): string {
  if (mate !== null) return (mate > 0) === (student === 'w') ? 'and you have a forced mate' : 'and they have a forced mate';
  if (cp === null) return '';
  const st = tryStandingOf(cp, null, student);
  if (!st || st.band === 'level') return 'and the game stays about level';
  return `and ${st.ahead ? 'you' : 'they'} stay ${STANDING_WORDS[st.band]}`;
}

/** Where a mistake leaves the game, from the student's seat (White's cp). */
function tryStandingAfter(cp: number | null, mate: number | null, student: 'w' | 'b'): string {
  if (mate !== null) return (mate > 0) === (student === 'w') ? 'After it, you have a forced mate.' : 'After it, they have a forced mate.';
  if (cp === null) return '';
  const st = tryStandingOf(cp, null, student);
  if (!st || st.band === 'level') return 'After it, the game is about level.';
  return `After it, ${st.ahead ? 'you are' : 'they are'} ${STANDING_WORDS[st.band]}.`;
}
/** The words for a standing band, ahead side (the band is `tryStandingOf`'s). */
const STANDING_WORDS: Record<TryStanding, string> = { 'mate-for': 'mating', 'mate-against': 'getting mated', level: 'about level', little: 'a little better', clearly: 'clearly better', winning: 'winning' };

/** The verdict clause ("…h6 is about as good as …Qc7, and the game stays level."). */
function tryVerdictText(t: TryLine, student: 'w' | 'b'): string | null {
  if (t.claim.kind !== 'verdict') return null;
  const st = tryStanding(t.claim.cp, t.claim.mate, student);
  const tail = st ? `, ${st}` : '';
  switch (t.claim.band) {
    case 'best': return t.claim.near
      ? `${t.name} is about as good as ${t.claim.near}: the engine has the two within a quarter of a pawn${tail}.`
      : t.claim.tiedWith
      ? `${t.name} is one of the engine's top moves here, with ${t.claim.tiedWith} just as good${tail}.`
      : `${t.name} is the engine's own choice here${t.claim.develops ? `: it develops ${tryUnit(t.claim.develops, student).replace(/ on [a-h][1-8]$/, '')} to ${t.claim.develops.square}` : ''}${tail}.`;
    case 'close': return `${t.name} is about as good as ${t.bestName}${tail}.`;
    case 'playable': return `${t.name} is playable, a little below ${t.bestName}${tail}.`;
    // A viable try costs 60–150cp: "a little less" understated a pawn (mirror PmStO-m1Eu4 #177: …g5 a pawn below …Bb7).
    case 'viable': return `${t.name} is a viable alternative to ${t.bestName}, about ${t.costCp < 75 ? 'half a pawn' : 'a pawn'} less${tail}.`;
    case 'decides': return `${t.name} decides the game as surely as ${t.bestName}${tail}.`;
    case 'worse': return `${t.name} is a clear step down from ${t.bestName}${tail}.`;
    case 'bad': {
      // The verdict carries its answer and its price (never a bare "the engine
      // prefers X"): what goes wrong in the line is said by the try's own facts.
      const c = t.costCp;
      // MISSING A MATE IS NOT LOSING (mirror PmStO-m1Eu4: Rxd6 …Qc7 beside Qg5's mate in 7 leaves
      // White clearly better): the price is the mate let go, and what the try still keeps.
      if (t.claim.bestMate) {
        const keeps = tryStanding(t.claim.cp, t.claim.mate, student);
        const reply = t.claim.reply ? ` After ${t.claim.reply}` : '';
        return `${t.name} is a real mistake: ${t.bestName} mates by force${t.claim.bestMate <= 7 ? ` in ${t.claim.bestMate}` : ''}, and ${t.name} lets it go.${reply ? `${reply}, the mate is gone${keeps ? ` ${keeps}` : ''}.` : ''}`;
      }
      const price = c >= 900 ? `${t.name} loses by force` : c >= 250 ? `the engine rates ${t.name} far worse` : `the engine rates ${t.name} ${c < 75 ? 'about half a pawn' : c < 125 ? 'about a pawn' : c < 175 ? 'about a pawn and a half' : 'about two pawns'} worse`;
      const why = t.claim.reply ? ` The answer is ${t.claim.reply}, and ${price}.` : '';
      // WHERE THE MISTAKE LEAVES THE GAME (Danya v4 …c5 c4: "still miserable"):
      // the standing after it, said as it is, never "stay".
      const after = tryStandingAfter(t.claim.cp, t.claim.mate, student);
      return `${t.name} is a real mistake: the engine prefers ${t.bestName}.${why}${after ? ` ${after}` : ''}`;
    }
  }
  return null;
}

/** One try fact as a sentence, from the student's seat. */
/** A read this far below level (mover's cp) leaves the mover clearly worse: material the mover wins in it is not the result. */
const LOSING_LINE_CP = 120;
/** The win of a try line, worded (the `wins` claim; the offside queen is added by the caller). */
/** Pieces counted in words: "two knights", "a rook and a bishop". */
function piecesWords(ps: readonly string[]): string {
  const NUM = ['', 'a', 'two', 'three', 'four'];
  const order = ['q', 'r', 'b', 'n'];
  const parts = order.filter((p) => ps.includes(p)).map((p) => { const k = ps.filter((x) => x === p).length; return k === 1 ? withArticle(TRY_PIECE[p]) : `${NUM[k] ?? k} ${TRY_PIECE[p]}s`; });
  return andList(parts);
}
function tryWinsText(c: Extract<TryClaim, { kind: 'wins' }>, t: TryLine, student: 'w' | 'b', line: string, stem: number): string {
      const who = tryWho(c.gainer, student);
      const what = tryUnit(c.unit, student);
      const worth = MATERIAL_VALUE[c.unit.piece];
      const verdict = c.gainer === t.mover && t.costCp >= 60 ? ` Even so, the engine prefers ${t.bestName}.`
        // "Enough for it" only when the mover is not left clearly worse (mirror -FRuDd_oXz4 #183: …Bc7 loses the
        // knight and the mover stays clearly worse — it is the best there is, not compensation).
        // (A win BACK is a recapture: the mover gave nothing up, so there is nothing to have got enough for — #15's
        // board: "…Bxc3+ bxc3, you win back their bishop … they get enough for it" was a plain trade.)
        : c.back && c.gainer !== t.mover ? ''
        : c.gainer !== t.mover && t.costCp < 60 && c.moverCp !== undefined && c.moverCp <= -80 ? ` ${t.name} is still ${t.bestName ? 'about ' : ''}the best ${tryWho(t.mover, student)} have: the engine rates no other move ${t.bestName ? 'clearly ' : ''}better.`
        : c.gainer !== t.mover && t.costCp < 60 ? ` The engine still rates ${t.name} fine: ${tryWho(t.mover, student)} get enough for it.` : '';
      // (The engine's own move too: a best move that gives material back has
      // its compensation said — Nd2NeAbF3k8 c5 …Qxd4 … …Nxa1 "they come out
      // 2 pawns' worth up" with the knight on a1 trapped, the engine level.)
      if (c.back && c.stillBehind !== undefined) return `If ${line}, ${who} win back ${what}, but that does not level the material: when the line settles ${who} are still ${c.stillBehind === -1 ? 'a pawn' : `${-c.stillBehind} pawns' worth`} down.${verdict}`;
      if (c.back && c.backFor) return `If ${line}, ${tryWho(c.gainer === 'w' ? 'b' : 'w', student)} take ${tryUnit(c.backFor, student)} and ${who} win back ${what}.${verdict}`;
      if (c.back) return `If ${line}, ${who} win back ${what}.${verdict}`;
      // MATERIAL INSIDE A LOSING LINE (6si probe …O-O: "they win your bishop
      // on h7 and come out 2 pawns' worth up", the engine +3.5 the other way):
      // the mover's own gain on a read that leaves the mover clearly worse is
      // not the line's result — the line goes on, and the standing is said.
      if (c.gainer === t.mover && t.costCp >= 60 && c.moverCp !== undefined && c.moverCp <= -LOSING_LINE_CP) {
        const other = tryWho(t.mover === 'w' ? 'b' : 'w', student);
        return `If ${line}, ${who} win ${what}, but the line is not over: the engine has ${other} ${c.moverCp <= -300 ? 'winning' : 'clearly better'} after ${t.name}, and prefers ${t.bestName}.`;
      }
      const up = c.net === 1 ? 'a pawn' : `${c.net} pawns' worth`;
      // Two minors against a rook: the count is not the whole story (his "six
      // against five"); the phase says which way it usually goes.
      const imb = c.imbalance;
      const minorsWho = imb ? tryWho(imb.minorsTo, student) : '';
      const rookWho = imb ? tryWho(imb.minorsTo === 'w' ? 'b' : 'w', student) : '';
      const imbalanceWords = !imb ? ''
        : imb.phase === 'middlegame'
          ? ` That is two minor pieces for a rook, and the count undersells it: in the middlegame two pieces usually beat a rook, so ${minorsWho} stand better than a point says. Trade down to an ending, though, and the rook often catches up, picking off pawns.`
          : ` That is two minor pieces for a rook, and with little else left a rook often holds its own or better, picking off pawns: ${rookWho} have more play than the count says.`;
      if (!c.named) return `If ${line}, ${who} come out ${up} up.${imbalanceWords}${verdict}`;
      // What was paid for it, in pieces ("for two knights"), when the line took any.
      const paid = c.paid.length > 0 ? ` for ${piecesWords(c.paid)}` : '';
      if (c.net < worth) return `If ${line}, ${who} win ${what}${paid} and come out ${up} up.${imbalanceWords}${verdict}`;
      return `${rotateStem([`If ${line}, ${who} win ${what}.`, `${line} wins ${what} for ${c.gainer === student ? 'you' : 'them'}.`], stem)}${imbalanceWords}${verdict}`;
    }

export function renderTryLine(t: TryLine, student: 'w' | 'b', stem: number): string {
  const c = t.claim;
  const line = t.path.join(' ');
  const lead = t.path.length > 1 ? `After ${line}` : `After ${t.name}`;
  switch (c.kind) {
    case 'verdict': return tryVerdictText(t, student) ?? '';
    case 'wins': {
      return tryWinsText(c, t, student, line, stem) + (c.offside ? ` ${cap(tryUnit(c.offside, student))} is out of play there: it hits nothing loose of ${c.offside.color === student ? 'theirs' : 'yours'}, and every square it can safely reach is on the ${c.offside.square[0] === 'h' ? 'g- or h-file' : 'a- or b-file'}.` : '');
    }
    case 'centre': return `${lead}, ${c.side === student ? 'you have' : 'they have'} two pawns side by side in the centre, on ${c.squares[0]} and ${c.squares[1]}: a strong centre.`;
    case 'bishop-pair': {
      if (c.given) {
        const own = c.side === student ? 'your' : 'their';
        const get = c.side === student ? 'you get' : 'they get';
        const ahead = c.backs ? ` The pawn that took back can go on to ${c.side === 'b' ? '…' : ''}${c.backs.push}, where it backs ${own} pawn on ${c.backs.pawn}.` : '';
        return (c.doubled ? `${lead}, ${own} pawns are doubled, but ${get} the bishop pair.` : `${lead}, ${get} the bishop pair: ${c.capture} gives a bishop for a knight.`) + ahead;
      }
      return `${lead}, ${c.side === student ? 'you keep' : 'they keep'} the bishop pair: ${c.capture} takes the bishop with a knight.`;
    }
    case 'lands-worse': {
      const own = c.unit.color === student ? 'your' : 'their';
      const piece = TRY_PIECE[c.unit.piece];
      return `Next to ${t.bestName}, ${t.name} leaves ${own} ${piece} on ${c.trySq} instead of ${c.bestSq}: after ${c.bestPath.join(' ')} the ${piece} on ${c.bestSq} hits ${tryUnit(c.loose, student)}, which nothing guards, while after ${line} it hits nothing loose.`;
    }
    case 'room-unused': return `${t.name} makes room for ${t.mover === 'b' ? '…' : ''}${c.push}, which would hit ${tryUnit(c.target, student)}, but the engine's line never plays it: after ${line} the ${TRY_PIECE[c.piece]} is straight back on ${c.home}.`;
    case 'stuck': return `${lead}, ${tryUnit(c.unit, student)} is stuck there: it has ${c.safe === 0 ? 'no safe square' : 'only one safe square'} to go to.`;
    case 'best-alone': return `Nothing else comes close to ${t.name}: ${c.next}, the next best, is ${habitCpWords(c.gapCp)} worse for ${t.mover === student ? 'you' : 'them'}.`;
    case 'double-hit': {
      const targets = c.targets.map((u) => u.square).join(' and ');
      const owner = c.targets[0].color === student ? 'your' : 'their';
      const first = t.path.length > 1 ? `If ${t.path.slice(0, -1).join(' ')}, ${c.by} hits ${owner} units on ${targets} at once` : `${c.by} would hit ${owner} units on ${targets} at once`;
      // THE FORK TRICK, named as the pattern to look for next time.
      const trick = c.trick && !c.guard
        ? ` That is the fork trick to look for: when one push of ${owner === 'their' ? 'your' : 'their'} pawn would hit both ${owner} ${TRY_PIECE[c.trick.other.piece]} on ${c.trick.other.square} and the ${c.trick.square} square, a capture on ${c.trick.square} can be met by that fork.`
        : '';
      return c.guard ? `${first}. ${c.guard} guards both.` : `${first}.${trick}`;
    }
    case 'unpin': return c.threat
      ? `${t.name} takes the ${TRY_PIECE[t.piece]} off the line, so ${c.threat} would no longer pin ${tryUnit(c.pinned, student)}.`
      : `${t.name} steps out of the pin, so ${tryUnit(c.pinned, student)} is free to move.`;
    case 'pawn-guard': return `${t.name} puts a pawn where it guards ${tryUnit(c.guarded, student)}.`;
    case 'readies-lever': return `${t.name} also gets the pawn ready for ${t.mover === 'b' ? '…' : ''}${c.push}, hitting ${tryUnit(c.target, student)}.`;
    case 'lever': return `${t.name} hits ${tryUnit(c.target, student)}: a pawn break against the chain.`;
    case 'guard-kills': return `${c.guardMove} guards ${c.square}, and then ${c.tryName} holds: the line no longer wins ${tryUnit(c.lost, student)}.`;
    case 'clears-castle': return `${t.name} clears the way, so ${tryWho(t.mover, student)} can castle next.`;
    case 'check-tempo': return `${t.name} comes with check, so ${c.second} takes ${tryUnit(c.took, student)} as well before ${c.theirs} can come.`;
    case 'king-keeps-out': return `${t.name} takes ${c.square} from ${t.mover === student ? 'their' : 'your'} king, the square it steps to after ${c.after}.`;
    case 'route': {
      const what = [c.hits.length ? `hits ${andList(c.hits.map((h) => tryUnit(h, student)))}` : '', c.atKing ? `stands next to ${t.mover === student ? 'their' : 'your'} king's file` : '', c.eyes.length ? `eyes ${andList(c.eyes)}, ${c.eyes.length > 1 ? 'holes' : 'a hole'} no pawn can cover` : ''].filter(Boolean).join(' and ');
      const free = c.frees ? ` Moving it also frees ${tryUnit(c.frees, student)}.` : '';
      // THE TRY DROVE IT THERE: a pawn kick whose answer lands the piece on a
      // better-placed square; said as help when the engine rates the try a
      // real step below its best.
      if (c.driven && t.path.length === 2) {
        const whose = t.mover === student ? 'their' : 'your';
        const helps = t.costCp >= TRY_HELPS_CP ? ` helps ${t.mover === student ? 'them' : 'you'}: it` : '';
        return `${t.name}${helps} drives ${whose} ${TRY_PIECE[c.piece]} to ${c.to}, where it ${what}.${free}`;
      }
      return `${lead}, the ${TRY_PIECE[c.piece]} is on ${c.to}, where it ${what}.${free}`;
    }
    case 'hits': {
      const parts: string[] = [];
      if (c.targets.length) parts.push(`${t.name} ${c.took ? `takes ${tryUnit(c.took, student)} and ` : ''}hits ${andList(c.targets.map((h) => tryUnit(h, student)))}`);
      if (c.frees) parts.push(`${parts.length ? 'and it' : t.name} clears the way for ${tryUnit(c.frees, student)}`);
      if (c.pins.length) parts.push(`${c.targets.length ? 'and it' : t.name} pins ${andList(c.pins.map((h) => tryUnit(h, student)))} to the king`);
      if (c.discovered) parts.push(`${parts.length ? 'and it' : t.name} opens the line for ${tryUnit(c.discovered.by, student)} to hit ${tryUnit(c.discovered.target, student)}`);
      return closeSentence(parts.join(', '));
    }
    case 'frees-queen': return `${t.name} clears the way for ${t.mover === student ? 'your' : 'their'} queen on ${c.queen} to swing over to ${c.to}, toward ${t.mover === student ? 'their' : 'your'} king.`;
    case 'nearly-trapped': return rotateStem([
      `${lead}, ${tryUnit(c.unit, student)} is nearly trapped: only ${c.out} is open.`,
      `${lead}, ${tryUnit(c.unit, student)} is almost trapped, with only ${c.out} left to go to.`,
    ], stem) + (c.kingOn ? ` ${c.unit.color === student ? 'Your' : 'Their'} own king stands on ${c.kingOn}, the square the ${TRY_PIECE[c.unit.piece]} would otherwise drop back to.` : '');
    case 'count': {
      const n = (x: number): string => (x === 1 ? 'once' : x === 2 ? 'twice' : x === 3 ? 'three times' : `${x} times`);
      if (c.take) return rotateStem([
        `${c.take} does not win ${tryUnit(c.unit, student)}: it is defended ${n(c.defenders)}, and attacked only ${n(c.attackers)}.`.replace(', and attacked only ' + n(c.defenders) + '.', ', as often as it is attacked.'),
        `${t.name} cannot take ${tryUnit(c.unit, student)} safely, because it is defended ${n(c.defenders)}.`,
      ], stem);
      return rotateStem([
        `${lead}, ${tryUnit(c.unit, student)} is attacked ${n(c.attackers)} and defended ${n(c.defenders)}: taking it does not win it.`,
        `${lead}, ${tryUnit(c.unit, student)} is attacked ${n(c.attackers)} and defended ${n(c.defenders)}, so it cannot be won by taking.`,
      ], stem);
    }
    case 'guarded-square': if (c.second) return `${t.name} does not work: ${tryUnit(c.guard, student)} guards ${c.square}, and so does ${tryUnit(c.second, student)}, so ${c.take} takes the ${TRY_PIECE[t.piece]} at once.`;
      return rotateStem([
      `${t.name} does not quite work, because ${tryUnit(c.guard, student)} guards ${c.square}: ${c.take} takes it at once.`,
      `The trouble with ${t.name} is that ${tryUnit(c.guard, student)} guards ${c.square}, so ${c.take} comes at once and the idea does not quite work.`,
    ], stem);
    case 'trapped': {
      const said = rotateStem([
        `${lead}, ${tryUnit(c.unit, student)} is trapped: it has no safe square, and ${c.win} wins it.`,
        `${lead}, ${tryUnit(c.unit, student)} has no way out: every square it can go to loses it, and ${c.win} comes to take it.`,
      ], stem);
      // The piece that shut the door is its own (mirror PmStO-m1Eu4 #126).
      const shut = c.shutBy ? ` ${tryUnit(c.shutBy, student).replace(/^./, (x) => x.toUpperCase())} now stands where the ${TRY_PIECE[c.unit.piece]} could have gone.` : '';
      return `${said}${shut}`;
    }
    case 'run-ends-up': {
      const lead = c.words;
      return rotateStem([
        `If ${line}, ${tryWho(t.mover, student)} are still ${lead} up.`,
        `After ${line}, the trades are done and ${tryWho(t.mover, student)} are still ${lead} up.`,
      ], stem);
    }
    case 'keeps-lead': {
      const lead = c.words;
      return rotateStem([
        `If ${line}, ${tryWho(c.side, student)} stay ${lead} up: the capture changes nothing.`,
        `${t.name} gets nowhere: after ${line}, ${tryWho(c.side, student)} are still ${lead} up.`,
      ], stem);
    }
    case 'blocks-line': return c.shields
      ? `${t.name} steps into the diagonal of ${tryUnit(c.slider, student)}, so it no longer hits ${tryUnit(c.shields, student)}.`
      : rotateStem([
      `${t.name} would block the diagonal of ${tryUnit(c.slider, student)}, the line that runs on to ${c.toward} next to ${t.mover === student ? 'your' : 'their'} king.`,
      `${t.name} shuts the diagonal of ${tryUnit(c.slider, student)}, which runs on toward ${c.toward}, next to ${t.mover === student ? 'your' : 'their'} king.`,
    ], stem);
    case 'open-file': return `${t.name} puts the rook on the ${c.open ? 'open' : 'half-open'} ${c.file}-file.`;
    case 'break-reply': return `If ${t.name}, ${c.reply} strikes in the centre and hits ${tryUnit(c.target, student)}.`;
    case 'lets-escape': return `If ${t.name}, ${tryUnit(c.unit, student)} gets away with ${c.reply}. ${c.best} takes it first.`;
    case 'hit-escapes':
      return `If ${t.name} hits ${tryUnit(c.unit, student)}, it has no safe square, but ${c.line.join(' ')} gets it out.`;
    case 'trades-poor': {
      const own = t.mover === student ? 'your' : 'their';
      const where = c.squares.length === 0 ? 'with no safe square at all' : `with only ${andList([...c.squares])} to go to`;
      return `${t.name} trades ${own} ${TRY_PIECE[c.by]} for ${tryUnit(c.taken, student)}, a piece ${where}: it rids ${t.mover === student ? 'them' : 'you'} of a piece doing little.`;
    }
    case 'rooks-double': {
      const whose = t.mover === student ? 'their' : 'your';
      return `If ${t.name} ${c.reply}, ${whose} other rook can join on ${c.join}: two rooks on the ${c.open ? 'open' : 'half-open'} ${c.file}-file.`;
    }
    case 'leaves-taken': return `If ${t.name}, ${c.reply} takes ${tryUnit(c.unit, student)}. ${c.best} moves it away first.`;
    case 'safe-grab': {
      const pg = c.pinnedGuard;
      const why = pg ? ` ${openSentence(tryUnit(pg.guard, student))} guards ${c.unit.square} but is pinned to ${pg.guard.color === student ? 'your' : 'their'} king by ${tryUnit(pg.pinner, student)}, so it cannot take.` : '';
      const small = c.smallEdge ? ` In the middlegame one pawn counts for little: after it the engine has ${t.mover === student ? 'you' : 'them'} only a little better.` : '';
      return `${t.name} is a safe grab: nothing in the line wins ${tryUnit(c.unit, student).replace(/^(your|their) /, 'the ')} back.${why}${small}`;
    }
    case 'level-ending': return `${lead}, the queens are off and the engine has the ending about level.`;
    case 'pinned-pressure': {
      const times = (k: number): string => (k === 1 ? 'once' : k === 2 ? 'twice' : `${k} times`);
      return `${t.name} piles on ${tryUnit(c.pinned, student)}: pinned to ${c.pinned.color === student ? 'your' : 'their'} king by ${tryUnit(c.pinner, student)}, it is now hit ${times(c.attackers)} and ${c.guards ? `guarded ${times(c.guards)}` : 'not guarded at all'}.`;
    }
    case 'reply-pins': return `If ${t.name}, ${c.reply} pins ${tryUnit(c.pinned, student)} to ${tryUnit(c.behind, student).replace(/ on [a-h][1-8]$/, '')}.`;
    case 'reply-regains': {
      const what = TRY_PIECE[c.taken.piece] === 'pawn' ? 'a pawn' : `the ${TRY_PIECE[c.taken.piece]} on ${c.taken.square}`;
      const why = c.pinned ? `: ${tryUnit(c.pinned, student)}, the guard of ${c.taken.square}, is pinned to ${c.pinned.color === student ? 'your' : 'their'} king and cannot take back` : `, and nothing can punish it on ${c.taken.square}`;
      return `If ${t.name}, ${c.reply} takes ${what} straight back${why}. So ${t.name} wins nothing.`;
    }
    case 'reply-grab-hits': return `If ${t.name} ${c.reply}, the capture on ${c.grabbed.square} also hits ${tryUnit(c.target, student)}, and ${c.cover} covers it.`;
    case 'reply-hits': return c.takesBack ? `If ${t.name}, ${c.reply} takes back and hits ${tryUnit(c.target, student)} as it does.` : `If ${t.name}, ${c.reply} hits ${tryUnit(c.target, student)}.`;
    case 'kicked': return c.covered.length
      ? `${t.name} hits ${tryUnit(c.target, student)} and ${(c.target.color === 'b') === (+c.to[1] > +c.target.square[1]) ? 'drives it back' : 'sends it'} to ${c.to} (${c.reply}): ${andList(c.covered.map((x) => `${andList(x.by.map((u) => tryUnit(u, student)))} ${x.by.length > 1 ? 'cover' : 'covers'} ${x.square}`))}, so the ${TRY_PIECE[c.target.piece]} cannot use ${c.covered.length > 1 ? 'those squares' : 'it'}.`
      : `${t.name} hits ${tryUnit(c.target, student)}, but ${c.reply} steps it to ${c.to}.`;
    case 'eyes-hole': {
      const their = t.mover === student ? 'their' : 'your';
      const guard = c.guard ? ` For now ${tryUnit(c.guard, student)} watches ${c.hole}.` : '';
      return `${t.name} heads for ${c.hole}: no pawn of ${their === 'their' ? 'theirs' : 'yours'} can ever cover that square, deep in ${their} camp, a pawn of ${t.mover === student ? 'yours' : 'theirs'} backs it, and from ${t.uci.slice(2, 4)} the knight is one jump away.${guard}`;
    }
    case 'clears-flight': {
      const whose = t.mover === student ? 'your' : 'their';
      const piece = TRY_PIECE[c.piece];
      if (c.inCheck) return `${t.name} ${c.blocks ? 'blocks the check' : 'answers the check'} and frees ${c.square} for ${whose} king, which had no square to go to.`;
      const from = c.danger.length ? `, away from ${andList(c.danger.map((d) => tryUnit(d, student)))}` : '';
      const after = c.between.length ? `after ${c.between.join(' ')}, ` : '';
      const g = c.takesNext?.gapCp ?? 0;
      const wrong = c.takesNext ? ` But from ${c.takesNext.square} the ${piece} takes ${c.takesNext.square} away from ${whose} king once it stands on ${c.square}: the engine rates ${t.name} ${g < 125 ? 'about a pawn' : g < 175 ? 'about a pawn and a half' : g < 250 ? 'about two pawns' : 'far'} below ${c.takesNext.better}, which leaves that square free.` : '';
      return `${t.name} steps the ${piece} off ${c.square} so that ${whose} king can run there: ${after}${c.kingMove} takes it${from}. The ${piece} steps aside first, then the king goes.${wrong}`;
    }
    case 'forced-give': {
      const mine = t.mover === student;
      const worse = c.gapCp >= 300 ? 'three pawns' : c.gapCp >= 200 ? 'two pawns' : 'a pawn and a half';
      const [x, y] = c.forked;
      return `${t.name} gives up the ${TRY_PIECE[c.gives.piece]} for ${tryUnit(c.for, student)}, and nothing else saves material: ${tryUnit(c.forker, student)} hits ${tryUnit(x, student)} and ${tryUnit(y, student)} at once, and no move saves both. The engine rates every other move at least ${worse} worse for ${mine ? 'you' : 'them'}, ${c.next} the next best.`;
    }
    case 'gambit': {
      const mine = t.mover === student;
      const head = `${t.name} develops instead of taking back on ${c.pawn.square}: the line leaves ${mine ? 'you' : 'them'} a pawn down for quicker development, and the engine still has the game about level.`;
      return c.recapture ? `${head} ${c.recapture} takes the pawn back at once and gives up that idea. ${c.rival ? `The engine rates it about as good as ${c.rival}` : 'The engine rates it the best move'}.` : head;
    }
    case 'castle-waits': return `${t.name} keeps ${t.mover === student ? 'your' : 'their'} king in the centre for now: castling would still run into ${c.shot}.`;
    case 'fork-answered': return c.blockGuards
      ? `${t.name} does not hang ${tryUnit(c.piece, student)}: ${c.check} hits it with check, but ${c.reply} blocks the check and guards the ${TRY_PIECE[c.piece.piece]}.`
      : `${t.name} does not hang ${tryUnit(c.piece, student)}: ${c.check} hits it with check, but ${c.reply} answers the check and keeps the ${TRY_PIECE[c.piece.piece]} safe.`;
    case 'pin-loose': {
      const whose = t.mover === student ? 'your' : 'their';
      const p = TRY_PIECE[c.pinned.piece]; const q = TRY_PIECE[c.behind.piece];
      const end = `${t.mover === student ? 'You win' : 'They win'} ${c.back ? `the ${TRY_PIECE[c.taken.piece]} back` : `the ${TRY_PIECE[c.taken.piece]}`}`;
      return `${end} with ${t.name}: it pins ${tryUnit(c.pinned, student)} against ${tryUnit(c.behind, student)}, which nothing guards. The ${p} is now hit ${c.attackers === 2 ? 'twice' : `${c.attackers} times`} and guarded ${c.defenders === 0 ? 'by nothing' : c.defenders === 1 ? 'once' : `${c.defenders} times`}, and if it moves away ${whose} ${TRY_PIECE[t.piece]} takes the ${q} behind it.`;
    }
    case 'drops-hit': {
      const mine = t.mover === student;
      return `${t.name} takes ${mine ? 'your' : 'their'} pawn off ${c.from}, the square it hits ${tryUnit(c.target, student)} from: the pawn has to stay there to take the ${TRY_PIECE[c.target.piece]}. The engine's line is ${t.bestName} first, and then ${c.take}.`;
    }
    case 'fianchetto-room': return `${t.name} opens ${c.square} for ${tryUnit(c.bishop, student)}: one more home for it, on the long diagonal.`;
    case 'outpost-rival-gone': { const own = c.bishop.color === student ? 'your' : 'their'; const pawns = c.bishop.color === student ? 'yours' : 'theirs';
      return `${t.name} takes ${tryUnit(c.bishop, student)}, ${own} last ${c.dark ? 'dark' : 'light'}-squared bishop: no bishop of ${pawns} is left to contest ${c.square}, the outpost for ${tryUnit(c.knight, student)}, which no pawn of ${pawns} can ever hit.`; }
    case 'outpost-guard-on': return `${t.name} brings ${tryUnit(c.piece, student)} to cover ${c.square} too, the outpost for ${tryUnit(c.knight, student)}: no pawn of ${c.piece.color === student ? 'theirs' : 'yours'} can ever hit that square.`;
    case 'xray-front': {
      const where = c.line === 'diagonal' ? 'the diagonal' : c.line === 'file' ? `the ${c.piece.square[0]}-file` : `the ${c.piece.square[1]}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<string, string>)[c.piece.square[1]] ?? 'th'} rank`;
      const own = c.piece.color === student ? 'your' : 'their';
      return `${t.name} puts ${tryUnit(c.piece, student)} in front of ${tryUnit(c.behind, student)} on ${where}, and ${tryUnit(c.slider, student)} looks down it through only ${tryUnit(c.blocker, student)}: once that ${TRY_PIECE[c.blocker.piece]} moves, the ${TRY_PIECE[c.slider.piece]} hits ${own} ${TRY_PIECE[c.piece.piece]} with the ${TRY_PIECE[c.behind.piece]} behind it.`;
    }
    case 'outpost-watch-off': return `If ${t.name}, ${tryUnit(c.piece, student)} no longer covers ${c.square}, the outpost for ${tryUnit(c.knight, student)}: no pawn of ${c.piece.color === student ? 'yours' : 'theirs'} can ever hit that square.`;
    case 'stops-kick': return `${t.name} blocks ${tryUnit(c.pawn, student)}, so ${c.push} can no longer kick ${tryUnit(c.piece, student)}.`;
    case 'cuts-guard': return `${t.name} cuts ${tryUnit(c.slider, student)} off ${c.square}, so ${c.fork} next would fork ${c.target.color === student ? 'your' : 'their'} king and ${tryUnit(c.target, student).replace(/^(your|their) /, 'the ')}.`;
    case 'opens-onto': return `${t.name} moves ${t.mover === student ? 'your' : 'their'} ${TRY_PIECE[t.piece]} out of the way of ${tryUnit(c.slider, student)}, which then reaches ${tryUnit(c.target, student)}: ${c.take} comes in the line.`;
    case 'leaves-entry': return `${t.name} takes ${t.mover === student ? 'your' : 'their'} ${TRY_PIECE[t.piece]} off the guard of ${c.square}: ${c.reply} comes in there with check, a move that loses material while the ${TRY_PIECE[t.piece]} still guards ${c.square}.`;
    case 'leaves-guard': {
      const whose = t.mover === student ? 'your' : 'their';
      const cover = c.cover ? `, and ${c.cover} has to cover it` : '';
      const still = c.still ? ` ${c.still.move} adds a guard, but the count on ${c.left.square} still wins ${c.still.gain === 2 && c.left.piece === 'r' ? 'the exchange' : c.still.gain === 1 ? 'a pawn' : `${c.still.gain} pawns' worth`} for ${t.mover === student ? 'them' : 'you'}.` : '';
      return `${t.name} takes ${whose} ${TRY_PIECE[t.piece]} off ${c.from}, where it guarded ${tryUnit(c.left, student)}: the ${TRY_PIECE[c.left.piece]} is a guard short, so ${c.reply} threatens to win it${cover}.${still}`;
    }
    case 'discovery-harmless': {
      const mine = t.mover === student;
      const f = TRY_PIECE[c.front.piece];
      return `${t.name} leaves ${mine ? 'them' : 'you'} a discovered check, ${tryUnit(c.front, student)} stepping off the line of ${tryUnit(c.back, student)}, but it does no harm: no square the ${f} can go to with check hits ${mine ? 'your' : 'their'} queen on ${c.queen} or takes a piece. The engine's line lets ${c.check} happen and still has ${mine ? 'you' : 'them'} ahead.`;
    }
    case 'knight-jobs': {
      const mine = t.mover === student;
      const owner = mine ? 'your' : 'their';
      const to = t.uci.slice(2, 4);
      return `${t.name} gives each knight a job: the one on ${to} holds ${tryUnit(c.guards, student)}, and ${owner} knight on ${c.other} can go to ${c.to}, where it hits ${tryUnit(c.pawn, student)}. That pawn cannot advance and no pawn guards it, so there is no hurry to take it.`;
    }
    case 'check-connects':
      return `${t.name} is a hasty check: ${c.reply} steps out of it and connects ${t.mover === student ? 'their' : 'your'} rooks on ${c.rooks[0]} and ${c.rooks[1]}, which the king stood between${t.bestName ? `. The engine prefers ${t.bestName}` : ''}.`;
    case 'discovery-dodged': {
      const ord = (n: string): string => ({ '1': '1st', '2': '2nd', '3': '3rd' } as Record<string, string>)[n] ?? `${n}th`;
      const line = c.front.square[0] === c.king[0] ? `${c.king[0]}-file` : c.front.square[1] === c.king[1] ? `${ord(c.king[1])} rank` : 'diagonal';
      return `${t.name} sets up a discovered check: ${tryUnit(c.front, student)} is the only piece between ${tryUnit(c.back, student)} and ${t.mover === student ? 'their' : 'your'} king on ${c.king}. But ${c.reply} steps the king off the ${line} to ${c.to} before the ${TRY_PIECE[c.front.piece]} can move, so the check never comes${t.bestName ? `, and the engine prefers ${t.bestName}` : ''}.`;
    }
    case 'tied-guard': {
      const mine = t.mover === student;
      const g = TRY_PIECE[t.piece]; const a2 = TRY_PIECE[c.attacker.piece];
      const to = t.uci.slice(2, 4);
      return `${t.name} gives ${tryUnit(c.guarded, student)} the guard it needs: without the ${g}, ${c.take} wins it. So the ${g} is tied to ${to} for as long as ${tryUnit(c.attacker, student)} aims at ${c.guarded.square}. The tie runs both ways: the moment the ${a2} leaves that line, ${mine ? 'your' : 'their'} ${g} is free again.`;
    }
    case 'takes-all-lose': {
      const mine = t.mover === student;
      const lost = tryUnit(c.lost, student);
      const ways = orList(c.by.map((x) => `the ${TRY_PIECE[x]}`));
      const head = mine
        ? `Take ${tryUnit(c.checker, student)} with ${ways} and ${c.reply} wins ${lost} each time: once the ${TRY_PIECE[c.checker.piece]} is taken, nothing of yours guards the ${TRY_PIECE[c.lost.piece]}.`
        : `If they take ${tryUnit(c.checker, student)} with ${ways}, ${c.reply} wins ${lost} each time: once the ${TRY_PIECE[c.checker.piece]} is taken, nothing of theirs guards the ${TRY_PIECE[c.lost.piece]}.`;
      const keeps = !c.keeps ? '' : c.keeps.mated ? ` ${c.keeps.name} is the one capture that keeps the ${TRY_PIECE[c.lost.piece]} guarded, and the engine has it running into mate.` : ` ${c.keeps.name} is the one capture that keeps the ${TRY_PIECE[c.lost.piece]} guarded.`;
      return head + keeps;
    }
    case 'other-capture-worse': return `${t.name} is the capture to make, not ${c.other}: ${c.reply ? `after ${c.other} ${c.reply}${c.hits ? `, which hits ${tryUnit(c.hits, student)}` : ''}, ` : ''}the engine rates ${c.other} ${habitCpWords(c.costCp)} worse.`;
    case 'check-one-way-out': return c.engine
      ? `If ${t.name}, ${c.check} looks like the end, but it is a check and not mate: ${c.king.color === student ? 'your' : 'their'} king on ${c.king.square} has one square, ${c.to}, and that is enough.`
      : `After ${t.name}, ${c.check} is a check and not mate: ${c.king.color === student ? 'your' : 'their'} king on ${c.king.square} still has ${c.to}.`;
    case 'check-blocked': return `${t.name} uncovers a check from ${tryUnit(c.checker, student)} and hits ${tryUnit(c.target, student)}, but the ${TRY_PIECE[c.target.piece]} is not lost: ${c.reply} puts the attacked ${TRY_PIECE[c.target.piece]} itself in the way of the check.`;
    case 'back-piece': return `${t.name} goes after the piece at the back: ${tryUnit(c.back, student)} is the one that gives the check when ${tryUnit(c.front, student).replace(/^(your|their) /, 'the ')} moves. ${c.discovery} does uncover that check, but ${c.take} then takes the checking ${TRY_PIECE[c.back.piece]}.`;
    case 'take-opens-line': {
      const lineName = c.line === 'diagonal' ? 'the diagonal' : c.line === 'file' ? `the ${c.slider.square[0]}-file` : `the ${c.slider.square[1]}${c.slider.square[1] === '1' ? 'st' : c.slider.square[1] === '2' ? 'nd' : c.slider.square[1] === '3' ? 'rd' : 'th'} rank`;
      return `If ${t.name}, ${c.reply} opens ${lineName}: ${tryUnit(c.slider, student)} was lined up on ${tryUnit(c.target, student)} behind the ${TRY_PIECE[c.by]}, and ${c.take} takes it.`;
    }
    case 'retreats-into': {
      const nm = PIECE_NAMES[c.piece as keyof typeof PIECE_NAMES] ?? 'piece';
      return `${andList(c.tries)} ${c.tries.length === 2 ? 'both' : 'all'} run into ${c.reply}: it hits the ${nm}, and by moving it opens ${tryUnit(c.slider, student)} onto ${tryUnit(c.onto, student)}.`;
    }
    case 'threats': return `${c.moves[0].startsWith('…') === (student === 'b') ? 'Your' : 'Their'} threats here are ${andList(c.moves)}: each wins material against a move that does not meet it.`;
    case 'bad-bishop': return `${lead}, ${tryUnit(c.bishop, student)} is a bad bishop: ${c.bishop.color === student ? 'your' : 'their'} own pawns on ${andList(c.pawns)} stand on its colour and block it.`;
    case 'plan': {
      const said = renderPlanIdea(c.idea, student, `${t.key}|plan`);
      // THE PLAN ON THIS BOARD (work-b29, the top partial gap of games 26–34):
      // the engine's own line from here carries the plan, so it is said as the
      // plan on the board, not as something that lives inside a try.
      if (t.bestName === null) {
        const m = /^(your|their) (?:plan in the best line|development plan|plan): (.*)$/is.exec(said);
        const whose = m ? m[1].toLowerCase() : null;
        const rest = m ? m[2] : said;
        return whose
          ? `${whose === 'your' ? 'Your' : 'Their'} plan on this board, starting with ${line}: ${rest}`
          : `The plan on this board, starting with ${line}: ${/^(Your|Their|The|A|An|You|They)\b/.test(rest) ? continueSentence(rest) : rest}`;
      }
      return `${lead}: ${/^(Your|Their|The|A|An|You|They)\b/.test(said) ? continueSentence(said) : said}`;
    }
    case 'frees-square': return `${lead}, the pawn has left ${c.square}, so ${andList(c.pieces.map((x) => tryUnit(x, student)))} can use that square.`;
    case 'pair-now': return `${t.name} takes the bishop pair now. Given a move, ${tryUnit(c.bishop, student)} steps back to ${c.retreat}, out of the knight's reach.`;
    case 'ending-level': return 'With the queens off, the engine has this ending about level.';
    case 'opening': return `${t.name} would be the ${c.name}.`;
    case 'recapture-loses': return c.mate
      ? `If ${t.name} ${c.reply}, taking back with ${c.recapture} walks into ${c.punish.replace(/#$/, "")}, mate.`
      : c.then
      ? rotateStem([`If ${t.name} ${c.reply}, taking back with ${c.recapture} drops ${tryUnit(c.lost, student)} to ${c.punish}: ${c.then.recapture} runs into ${c.then.punish}, a discovered check.`, `If ${t.name} ${c.reply}, ${c.recapture} lets ${c.punish} take ${tryUnit(c.lost, student)}, because ${c.then.recapture} walks into ${c.then.punish}, a discovered check.`], stem)
      : c.discovered
      ? rotateStem([`If ${t.name} ${c.reply}, taking back with ${c.recapture} drops ${tryUnit(c.lost, student)} to ${c.punish}, a discovered check.`, `If ${t.name} ${c.reply}, ${c.recapture} walks into ${c.punish}: the check uncovers an attack on ${tryUnit(c.lost, student)}.`], stem)
      : c.fork
      ? `If ${t.name} ${c.reply}, taking back with ${c.recapture} runs into ${c.punish}, which forks ${c.lost.color === student ? 'your' : 'their'} king and ${tryUnit(c.lost, student).replace(/^(your|their) /, 'the ')}.`
      : c.guard
      ? `If ${t.name} ${c.reply}, taking back with ${c.recapture} drops ${tryUnit(c.lost, student)} to ${c.punish}. ${tryUnit(c.guard, student).replace(/^./, (x) => x.toUpperCase())} guards ${c.lost.square}.`
      : `If ${t.name} ${c.reply}, taking back with ${c.recapture} drops ${tryUnit(c.lost, student)} to ${c.punish}.`;
    case 'new-guard': {
      const said = c.uncovered
        ? `${t.name} clears the line, so ${tryUnit(c.guard, student)} now guards ${tryUnit(c.guarded, student)}.`
        : `${t.name} guards ${tryUnit(c.guarded, student)}, which nothing guarded before.`;
      const first = c.then?.length ? `${said.slice(0, -1)}. Then ${andList(c.then)} ${c.then.length > 1 ? 'come' : 'comes'}.` : said;
      if (!c.closes) return first;
      // What the guard is for: the take-back trick it shuts.
      const mine = t.mover === 'w' ? '' : '…'; const theirs = t.mover === 'w' ? '…' : '';
      const k = c.closes;
      return `${first} That is what lets ${mine}${k.defence} back ${tryUnit(k.target, student)} against ${theirs}${k.lever}: after ${theirs}${k.capture} ${mine}${k.takeBack}, ${theirs}${k.drop} is taken back.`;
    }
    case 'threatens-mate': {
      const mate = c.line.length === 1 ? c.line[0] : c.line.join(' ');
      return rotateStem([
        `If ${t.name}, ${t.mover === student ? 'you threaten' : 'they threaten'} mate with ${mate}. ${c.reply} stops it.`,
        `${t.name} sets up a mate: ${mate}. ${c.reply} is the answer that stops it.`,
      ], stem);
    }
    case 'no-threat': return `If ${t.name}, it hits ${andList(c.hits.map((h) => tryUnit(h, student)))} but threatens nothing serious, so ${t.mover === student ? 'they have' : 'you have'} time for ${c.reply}.${c.held ? ` ${tryUnit(c.held.unit, student).replace(/^./, (x) => x.toUpperCase())} is guarded ${c.held.guards === 1 ? 'once' : c.held.guards === 2 ? 'twice' : `${c.held.guards} times`} and hit ${c.held.hitsOn === 1 ? 'once' : c.held.hitsOn === 2 ? 'twice' : `${c.held.hitsOn} times`}, so it can be left where it is.` : ''}`;
    case 'loose-holds': return `If ${t.name}, ${tryUnit(c.pawn, student)} has no pawn left to guard it, but nothing wins it at once: ${c.reply} comes instead.`;
    case 'compare': {
      if (c.mode === 'max-back') {
        const what = c.back === 1 ? 'a pawn' : 'two pawns';
        const unit = c.lost ? ` for ${c.lost.color === student ? 'your' : 'their'} ${TRY_PIECE[c.lost.piece]}` : '';
        return rotateStem([
          `${tryWho(t.mover, student, true)} can get at most ${what}${unit}: the best is ${c.best}, and no line wins back more.`,
          `However ${tryWho(t.mover, student)} play it, ${tryWho(t.mover, student)} can get at most ${what}${unit}. ${openSentence(c.best)} is the best of it.`,
        ], stem);
      }
      if (c.mode === 'equal') return rotateStem([
        `${andList(c.moves)} are about equal in strength: the engine's read does not separate them.`,
        `In theory ${andList(c.moves)} come to the same: the engine cannot tell them apart.`,
      ], stem);
      const who = tryWho(t.mover, student, true);
      const moves = c.mateLine.length ? ` (${c.mateLine.join(' ')})` : '';
      const mate = `${t.name} runs into mate in ${c.mateIn === 1 ? 'one' : c.mateIn === 2 ? 'two' : c.mateIn === 3 ? 'three' : 'four'}${moves}`;
      return c.giveUp
        ? rotateStem([
          `${who} could give up the queen instead (${c.giveLine.join(' ')}), and the game goes on: ${mate}.`,
          `${mate}. ${who} could give up the queen instead (${c.giveLine.join(' ')}) and still play on.`,
        ], stem)
        : rotateStem([
          `${mate}. ${c.better} goes on.`,
          `${c.better} was the way to go on: ${mate}.`,
        ], stem);
    }
    case 'flight-unused': {
      const whose = t.mover === student ? 'your' : 'their';
      return c.how === 'back'
        ? `${t.name} frees ${c.square} for ${whose} king, but the engine's line never uses it: after ${c.reply}, ${c.back} puts the ${TRY_PIECE[c.piece]} straight back.`
        : `${t.name} frees ${c.square} for ${whose} king, but the engine's line never uses it: after ${c.reply}, ${c.back} takes the king to ${c.back.replace(/^…/, '').replace(/^K/, '').replace(/[+#]$/, '')} instead.`;
    }
    case 'king-guards': {
      const mine = t.mover === student;
      return `${t.name} hits ${tryUnit(c.unit, student)}, which nothing guards. The engine defends it with the king, ${c.reply}, and that costs ${mine ? 'them' : 'you'} the right to castle.`;
    }
    case 'also-hangs': {
      // The unit is named only when the gain is exactly its worth (taken for nothing); else the count is said — a
      // queen taken for a pawn is eight points, not "a rook".
      const worthOf = MATERIAL_VALUE[c.unit.piece];
      const what = c.gain === 2 && c.unit.piece === 'r' ? 'the exchange' : c.gain === worthOf ? (c.unit.piece === 'q' ? 'a queen' : c.unit.piece === 'r' ? 'a rook' : c.unit.piece === 'p' ? 'a pawn' : 'a piece') : `${c.gain} pawns' worth`;
      return `${lead}, ${c.capture} is there as well: by the count it wins ${what}${c.gainer === student ? '' : ' for them'}. The engine keeps it in reserve and plays ${c.first} first.`;
    }
    case 'settles-ahead': {
      // The lead is a count, not a unit: five points may be a bishop and two pawns, so no piece is named.
      const up = c.lead === 1 ? 'a pawn' : `${c.lead} pawns' worth`;
      const who = c.side === student ? 'you are' : 'they are';
      const tail = c.side !== t.mover ? ` ${t.name} wins nothing back.` : '';
      const opened = c.opens ? ` And ${c.opens.san} opens the ${c.opens.file}-file onto ${c.side === student ? 'their' : 'your'} pawn on ${c.opens.target}.` : '';
      return `After ${line}, every capture has been answered, and ${who} still ${up} up, exactly as before.${tail}${opened}`;
    }
    case 'backs-hole': {
      const mine = t.mover === student;
      const guard = c.guard ? ` For now ${tryUnit(c.guard, student)} watches it.` : '';
      const held = c.pawns.length > 1 ? `${mine ? 'your' : 'their'} pawns on ${andList(c.pawns)} hold it` : `${mine ? 'your' : 'their'} pawn on ${c.pawns[0]} holds it`;
      return `${t.name} also backs ${c.hole} for ${mine ? 'your' : 'their'} knight on ${c.knight}: no pawn of ${mine ? 'theirs' : 'yours'} can ever cover that square, ${held}, and the knight is one jump away.${guard}`;
    }
    case 'shield-mate': {
      const answer = c.answer ? ` The engine's answer is ${c.answer}${c.answerCaptures ? ', trading there instead' : ''}.` : '';
      return `${lead}, ${tryUnit(c.shield, student)} cannot move: wherever it goes, ${unmarked(c.mate)} is mate.${answer}`;
    }
    case 'check-first': {
      const own = t.mover === student ? 'your' : 'their';
      const piece = TRY_PIECE[c.piece];
      return rotateStem([
        `${t.name} comes first, with check: ${own} ${piece} leaves ${c.from} for ${c.to}, where ${tryUnit(c.guard, student)} guards it, and only then ${c.then}. Played at once, ${c.then} runs into ${c.punish}.`,
        `The check first: ${t.name} takes ${own} ${piece} off ${c.from} to ${c.to}, guarded there by ${tryUnit(c.guard, student)}, and ${c.then} follows. Straight away, ${c.then} loses the ${piece} to ${c.punish}.`,
      ], stem);
    }
    case 'runs-through': {
      const mine = c.runner.color === student;
      const off = c.traded.length ? `the ${andList(c.traded.map((p) => `${TRY_PIECE[p]}s`))} come off and ` : '';
      const pushes = `${countWord(c.pushes)} push${c.pushes === 1 ? '' : 'es'}`;
      const steps = `${countWord(c.kingMoves)} move${c.kingMoves === 1 ? '' : 's'}`;
      return rotateStem([
        `If ${line}, ${off}${tryUnit(c.runner, student)} runs through: ${pushes} to ${c.promo}, and ${mine ? 'their' : 'your'} king on ${c.king} is ${steps} away, too far to catch it.`,
        `After ${line}, ${off}${tryUnit(c.runner, student)} cannot be stopped: ${mine ? 'their' : 'your'} king on ${c.king} needs ${steps} to reach ${c.promo}, and the pawn needs ${pushes}.`,
      ], stem);
    }
    case 'trades-level': return rotateStem([
      `${t.name} leads to equal material: after ${line}, every capture has been answered and nobody is ahead.`,
      `If ${line}, the material is equal again: the trades leave nobody ahead.`,
    ], stem);
    case 'setup-holds': return `If ${c.side === student ? 'you play' : 'they play'} ${andList(c.moves)}, ${c.side === student ? 'you hold' : 'they hold'}: none of the best lines wins anything.`;
    case 'outpost-if-falls': return `If ${tryUnit(c.pawn, student)} falls (${t.name}), no pawn can ever kick a knight from ${c.square}: a perfect square for ${c.pawn.color === student ? 'their' : 'your'} knight.`;
    case 'gives-hole': return `${t.name} gives up ${c.hole} for good: no pawn of ${t.mover === student ? 'yours' : 'theirs'} can ever cover it again, and ${tryUnit(c.by, student)} can land there.`;
    case 'passive-post': {
      const nm = TRY_PIECE[c.unit.piece];
      const n = (k: number): string => (k === 0 ? 'no square' : k === 1 ? 'one square' : `${k} squares`);
      return `${t.name} puts the ${nm} on ${c.to}, a passive post: from there it can step to ${n(c.after)}, against ${c.before} from ${c.unit.square}.`;
    }
    case 'guard-gone': {
      const mine = t.mover === student;
      return `${t.name} takes the last pawn guard off ${tryUnit(c.unit, student)}, and no pawn of ${mine ? 'yours' : 'theirs'} can ever cover ${c.square} again: a weakness for good.`;
    }
    case 'harmless-hole': return rotateStem([
      `${t.name} gives up ${c.hole} for good, and ${tryUnit(c.by, student)} can land there, but that does not matter here: the engine plays it anyway, and ${tryWho(t.mover, student)} stay winning.`,
      `Strictly, ${t.name} leaves a hole on ${c.hole} for ${tryUnit(c.by, student)}. In this position it is a detail: the engine still picks ${t.name}, and ${tryWho(t.mover, student)} stay winning.`,
    ], stem);
  }
  void stem;
  return '';
}

// ───────────── VIDEO 6 NEW COMPUTERS (bot B, 2026-12-17): the knight in
// front of its own c-pawn, the kick that can wait, the bishop's way round a
// fork, the only active move, the file kept open for the rook.

/** THE KNIGHT IN FRONT OF ITS C-PAWN (`cPawnShut`): the clause after the move
 *  ("… — it rules out …"). `mine`: the mover is the student. */
export function renderCPawnShut(x: import('./cPawnShut').CPawnShut, mine: boolean): string {
  const own = mine ? 'your' : 'their';
  const other = mine ? 'their' : 'your';
  const back = x.push === 'd4' ? 'c3' : '…c6';
  const push = x.push === 'd4' ? 'd4' : '…d5';
  return `rules out the set-up with ${back} and ${push}: with ${own} knight on ${x.knight}, ${own} pawn on ${x.pawn} can no longer come to ${x.shutSquare} to back up ${push} against ${other} pawn on ${x.contester}`;
}

/** THE KICK THAT CAN WAIT (`kickWaits`): `moveName` / `kickName` dotted
 *  for Black ("…Qc7", "…a6"); `moveSubject` how the move opens the sentence
 *  ("…Qc7", "Your move", "Their Nc3"). `mine`: the mover is the student. */
export function renderKickWaits(x: import('./kickWaits').KickWaits, moveSubject: string, kickName: string, mine: boolean): string {
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const other = mine ? 'their' : 'your';
  return `${openSentence(moveSubject)} comes first and ${kickName} can wait: ${other} ${P(x.target.piece)} on ${x.target.square} is still there to hit after the reply, and the engine rates both orders about the same.`;
}

/** THE WAY ROUND A FORK (`forkDetour`): `name` / `directName` / `pushName`
 *  are the moves as said (dotted for Black). `mine`: the mover is the student. */
export function renderForkDetour(x: import('./forkDetour').ForkDetour, name: string, directName: string, pushName: string, mine: boolean): string {
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const own = mine ? 'your' : 'their';
  const end = x.route[x.route.length - 1];
  const via = x.route.slice(1, -1);
  const way = via.length > 0 ? `to ${end} by way of ${andList(via)}` : `to ${end}`;
  return `${openSentence(name)} takes ${own} ${P(x.piece)} the long way, ${way}: ${directName} at once runs into ${pushName}, which hits it and ${own} ${P(x.second.piece)} on ${x.second.square} together.`;
}

/** ACT AT ONCE (`actNow`): the one active move. `name` the move as said
 *  (dotted for Black); `mine`: the side to move is the student. */
export function renderOnlyActive(x: import('./actNow').ActiveTry, name: string, mine: boolean): string {
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const other = mine ? 'their' : 'your';
  const gap = x.gapCp >= 200 ? 'two pawns' : x.gapCp >= 100 ? 'a pawn' : 'half a pawn';
  const hits = andList(x.hits.map((h) => `${other} ${P(h.piece)} on ${h.square}`));
  return `Only acting at once keeps it close here: ${name} hits ${hits} together, and the engine rates every other move at least ${gap} worse.`;
}

/** ACT AT ONCE (`actNow`): the move that took the active try's backing away.
 *  `name` / `tryName` / `captureName` as said; `mine`: the mover is the student. */
export function renderBackingGone(x: import('./actNow').BackingGone, name: string, tryName: string, captureName: string, mine: boolean): string {
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const own = mine ? 'your' : 'their';
  return `${openSentence(name)} takes ${own} ${P(x.unit.piece)} off ${x.unit.from}, and ${tryName} needed it there to take back after ${captureName}, so now ${tryName} would just drop the ${P(x.active.piece)}.`;
}

/** THE FILE KEPT OPEN FOR THE ROOK (`fileKeptOpen`): `name` / `blockerName`
 *  / `rookName` as said (dotted for Black); `mine`: the mover is the student. */
export function renderFileKeptOpen(x: import('./fileKeptOpen').FileKeptOpen, name: string, blockerName: string, rookName: string, mine: boolean): string {
  const other = mine ? 'their' : 'your';
  return `${openSentence(name)} keeps the ${x.file}-file open: ${blockerName}, which the engine rates about the same, would stand in the way of ${rookName} against ${other} pawn on ${x.pawn}.`;
}

/** THE ROUTE TO PILE ON (`routePileOn`): `name` as said; `mine`: the mover is the student. */
export function renderRoutePileOn(x: import('./routePileOn').RoutePileOn, name: string, mine: boolean): string {
  const P = (t: string): string => PIECE_NAMES[t] ?? 'piece';
  const own = mine ? 'your' : 'their';
  const other = mine ? 'their' : 'your';
  const partner = x.partner.sameNow ? `${own} ${P(x.partner.piece)} on ${x.partner.square}` : `${own} ${P(x.partner.piece)}`;
  const unit = x.target.piece === 'p' ? 'pawn' : P(x.target.piece);
  return `${openSentence(name)} is on its way to ${x.to}, where ${own} ${P(x.piece)} joins ${partner} against ${other} ${unit} on ${x.target.square}.`;
}

/** NO WAY IN FOR THE ROOKS (`noRookEntry`): `rookName` the rook move as said;
 *  `mine`: the side with the minors is the student. */
export function renderNoRookEntry(x: import('./noRookEntry').NoRookEntry, rookName: string, mine: boolean): string {
  const own = mine ? 'your' : 'their';
  const other = mine ? 'their' : 'your';
  const files = x.files.length === 1 ? `the open ${x.files[0]}-file` : `the open ${andList(x.files.map((f) => `${f}-`))}files`;
  return `After ${rookName} ${other} rooks still have no way in: ${own} pieces cover ${andList(x.squares)} on ${files}, and that is what lets ${own} two minor pieces outweigh the rook.`;
}

// ───────────── BOARD JUDGEMENTS (`boardJudgements`): development and time,
// passivity, a healthy structure, a safe king, a threat the engine proves
// decisive, pressure on a wing. Each computer read is data; these write it.
const pieceAt = (squares: readonly string[], types: readonly string[]): string => andList(squares.map((s, i) => `${SQ_PIECE[types[i]] ?? 'piece'} on ${s}`));
const pawnsWord = (n: number): string => `${countWord(n)} pawn${n === 1 ? '' : 's'}`;

/** A side behind in development with its king in the middle: the move that
 *  puts a heavy piece on that king's file, or the king walk that gives up
 *  castling. `mine`: the lagging side is the student's. */
export function renderDevelopmentLag(d: { mine: boolean; kind: 'costing' | 'no-time' | 'queen-out' | 'opens'; king: string; home: readonly string[]; homeTypes: readonly string[]; heavy: { square: string; piece: string; file: string; open: 'open' | 'half-open' } | null; edgePawns: number; queen?: string; breakSan?: string; isolated?: { lag: readonly string[]; ahead: readonly string[] } }, key: string): string {
  const lag = sqOwner(d.mine); const Lag = sqOwnerCap(d.mine); const ahead = sqOwner(!d.mine);
  const at = pieceAt(d.home, d.homeTypes);
  const edge = `the engine has ${d.mine ? 'them' : 'you'} over ${pawnsWord(d.edgePawns)} ahead`;
  if (d.kind === 'costing' && d.heavy) {
    return rotateStem([
      `${Lag} king is still on ${d.king} and ${lag} ${at} have not moved, while ${ahead} ${SQ_PIECE[d.heavy.piece]} on ${d.heavy.square} is already on the ${d.heavy.open} ${d.heavy.file}-file. Falling behind in development is costing ${d.mine ? 'you' : 'them'}: ${edge}.`,
      `${Lag} slow development is costing ${d.mine ? 'you' : 'them'}. ${ahead === 'your' ? 'Your' : 'Their'} ${SQ_PIECE[d.heavy.piece]} on ${d.heavy.square} already stands on the ${d.heavy.open} ${d.heavy.file}-file, at ${lag} king on ${d.king}, with ${lag} ${at} still at home, and ${edge}.`,
    ], stemKeyOf(key));
  }
  if (d.kind === 'opens' && d.breakSan) {
    // The break by the side behind: the open centre helps the developed side.
    const san = `${d.mine ? '' : '…'}${d.breakSan}`;
    // Its second count, fewer pawn weaknesses, joins the same sentence when the board shows it.
    const iso = d.isolated && d.isolated.lag.length > 0
      ? ` and with fewer pawn weaknesses — ${ahead === 'your' ? 'you' : 'them'}: ${lag} pawn${d.isolated.lag.length === 1 ? ` on ${d.isolated.lag[0]} is` : `s on ${andList([...d.isolated.lag])} are`} isolated, ${d.isolated.ahead.length === 0 ? `${ahead === 'your' ? 'yours' : 'theirs'} are not` : `${ahead === 'your' ? 'yours' : 'theirs'} only on ${andList([...d.isolated.ahead])}`} —`
      : ` — ${ahead === 'your' ? 'you' : 'them'} —`;
    return `${san} opens the centre while ${lag} king is still on ${d.king} and ${lag} ${at} have not moved. An open centre helps the side that is ahead in development with its king castled${iso} and ${edge}.`;
  }
  if (d.kind === 'queen-out' && d.queen) {
    const minors = d.home.filter((_, i) => d.homeTypes[i] !== 'r');
    const minorTypes = d.homeTypes.filter((t) => t !== 'r');
    const atMinor = pieceAt(minors, minorTypes);
    const edgeWords = d.edgePawns >= 1 ? `the engine already has ${d.mine ? 'them' : 'you'} ${pawnsWord(d.edgePawns)} ahead` : `the engine already favours ${d.mine ? 'them' : 'you'}`;
    return rotateStem([
      `${Lag} queen is out on ${d.queen}, but ${lag} king is still on ${d.king} and ${lag} ${atMinor} have not moved. A queen alone does not win games: the side whose pieces are out is the one whose tactics come, and ${edgeWords}.`,
      `Development before the queen goes hunting: ${lag} queen is on ${d.queen} while ${lag} ${atMinor} wait at home and ${lag} king sits on ${d.king}. ${openSentence(edgeWords)}.`,
    ], stemKeyOf(key));
  }
  return `${Lag} king has given up castling on ${d.king}, with ${lag} ${at} still at home. With the engine ${d.mine ? 'giving them' : 'giving you'} over ${pawnsWord(d.edgePawns)}, ${d.mine ? 'you have' : 'they have'} no time to finish developing.`;
}

/** The side well ahead checks while one wing's pieces have not moved yet. */
export function renderWingAtHome(d: { mine: boolean; wing: string; home: readonly string[]; homeTypes: readonly string[]; edgePawns: number }): string {
  const who = d.mine ? 'You are' : 'They are';
  return `${who} over ${pawnsWord(d.edgePawns)} ahead, but ${sqOwner(d.mine)} ${pieceAt(d.home, d.homeTypes)} have not moved: the ${d.wing} is still undeveloped, so there is work left to win it.`;
}

/** Minor pieces stepping back to the back ranks, move after move. */
export function renderPassiveTurn(d: { mine: boolean; retreats: readonly string[]; back: readonly string[]; backTypes: readonly string[] }): string {
  return `${sqOwnerCap(d.mine)} pieces keep stepping back: ${andList([...d.retreats])}. Now ${sqOwner(d.mine)} ${pieceAt(d.back, d.backTypes)} stand on the back two ranks, so ${sqOwner(d.mine)} position is getting more passive.`;
}

/** A capture of the pawn that offered tension, with no weak pawn left behind. */
/** After the other side's quiet move: the king that lost castling, and the route to castle it by hand (kingWalk.castleByHandStanding). */
export function renderCastleByHandStanding(d: { mine: boolean; king: string; steps: readonly string[] }, key: string): string {
  const route = d.steps.length > 1 ? `${d.steps.slice(0, -1).join(', ')}, then ${d.steps[d.steps.length - 1]}` : (d.steps[0] ?? '');
  const own = d.mine ? 'your' : 'their';
  return rotateStem([
    `${d.mine ? 'Your' : 'Their'} king on ${d.king} can't castle any more, so the way back to safety is castling by hand: ${route}.`,
    `With castling gone, ${own} king on ${d.king} has to be tucked away by hand: ${route}. That is the repair job for ${d.mine ? 'you' : 'them'} now.`,
  ], stemKeyOf(key));
}

/** One side's pawns ruined: doubled and isolated pawns, the other side's whole. */
export function renderRuinedStructure(d: { mine: boolean; doubled: readonly string[]; isolated: readonly string[] }, key: string): string {
  const own = d.mine ? 'your' : 'their';
  const parts = [
    ...(d.doubled.length ? [`doubled ${andList(d.doubled.map((f) => `${f}-pawns`))}`] : []),
    ...(d.isolated.length ? [`${d.isolated.length === 1 ? 'an isolated pawn' : 'isolated pawns'} on ${andList([...d.isolated])}`] : []),
  ];
  return rotateStem([
    `${d.mine ? 'Your' : 'Their'} pawn structure is ruined: ${andList(parts)}, while ${d.mine ? 'theirs' : 'yours'} has no real weakness. In an ending every one of those pawns is a target.`,
    `With the queens off, ${own} pawns are the problem: ${andList(parts)}. The structure is ruined, and ${d.mine ? 'theirs' : 'yours'} is whole.`,
  ], stemKeyOf(key));
}

export function renderSoundStructure(d: { mine: boolean; pawn: string; captured: string }, subject: string): string {
  return `${subject} takes the pawn on ${d.captured} that hit ${sqOwner(d.mine)} pawn on ${d.pawn}. ${sqOwnerCap(d.mine)} pawns stay healthy, with nothing isolated, doubled or backward, so opening the position leaves no weak pawn of ${d.mine ? 'yours' : 'theirs'} to aim at.`;
}

/** The king is safe after the move kicks the piece at its door. */
export function renderKingSafe(d: { mine: boolean; king: string; door: string; doorPiece: string; near: readonly string[] }): string {
  const own = sqOwner(d.mine); const foe = sqOwner(!d.mine);
  const reach = d.near.length > 0 ? `only ${foe} ${SQ_PIECE[d.doorPiece]} on ${d.door} reaches a square next to it, and it is being kicked` : `${foe} ${SQ_PIECE[d.doorPiece]} on ${d.door} is kicked and no longer reaches it`;
  return `${sqOwnerCap(d.mine)} king on ${d.king} is safe: ${reach}. No rook or queen of ${d.mine ? 'theirs' : 'yours'} looks down a file at it, and the engine's best line has no check for ${d.mine ? 'them' : 'you'}. ${d.mine ? 'They' : 'You'} can't use ${own} king as a target.`;
}

/** The capture the move threatens, and what the engine says it leads to. */
export function renderDecisiveThreat(d: { mine: boolean; threat: string; target: string; captured: string; mateIn: number | null; edgePawns: number; desperado?: { piece: string; recapture: string } }, subject: string): string {
  const what = `winning the ${SQ_PIECE[d.captured]} on ${d.target}`;
  const result = d.mateIn !== null ? `ends in mate in ${countWord(d.mateIn)}` : `leaves ${d.mine ? 'you' : 'them'} over ${pawnsWord(d.edgePawns)} up`;
  const desp = d.desperado ? ` It is a desperado: the ${SQ_PIECE[d.desperado.piece]} was attacked anyway, so it takes something first, and if ${d.mine ? 'they' : 'you'} take it back with ${d.desperado.recapture}, ${d.threat} still comes.` : '';
  // The number is the PASS read's (`decisiveThreat`: the board where they let
  // the threat land), so the line is anchored there — "the engine's line after
  // it" read as the line after the move itself, which the engine has much
  // lower once they answer (6si ply 27: Re1 +2.6 at depth 18, +5.3 if they pass).
  return `${subject} threatens ${d.threat}, and ${what} is not just material: if ${d.mine ? 'they let' : 'you let'} it happen, the engine's line after ${d.threat} ${result}.${desp}`;
}

/** Several units hit the other side's pawns on one wing. */
export function renderWingPressure(d: { mine: boolean; wing: string; attackers: readonly string[]; attackerTypes: readonly string[]; targets: readonly string[] }): string {
  return `${sqOwnerCap(!d.mine)} ${d.wing} is under fire: ${sqOwner(d.mine)} ${pieceAt(d.attackers, d.attackerTypes)} hit ${sqOwner(!d.mine)} pawns on ${andList([...d.targets])}.`;
}

/** A wing a side may still castle to, with a square its king crosses covered
 *  (DqBi8Zt412s#60). `mine`: the castling side is the student's. */
export function renderCastleHard(d: { mine: boolean; wing: 'kingside' | 'queenside'; square: string; by: string; byPiece: string }): string {
  return `${sqOwnerCap(d.mine)} castling ${d.wing === 'kingside' ? 'short' : 'long'} will be hard: ${sqOwner(!d.mine)} ${SQ_PIECE[d.byPiece] ?? 'piece'} on ${d.by} sees ${d.square}, a square ${sqOwner(d.mine)} king has to cross.`;
}

/** A king step that gives up castling for good with the queens on
 *  (DqBi8Zt412s#61). `ahead`: the mover has the play. */
export function renderKingLeftCentre(d: { mine: boolean; king: string; ahead: boolean }, subject: string): string {
  const own = sqOwner(d.mine);
  return d.ahead
    ? `${subject} gives up castling for good. ${sqOwnerCap(d.mine)} king stays in the centre, and if ${own} attack does not land, ${own} king on ${d.king} will be weak.`
    : `${subject} gives up castling for good: ${own} king on ${d.king} will be weak in the centre.`;
}

/** A castled king two or more enemy pieces already aim at, the engine with
 *  them (91lZ8sfu-XU#63/#79/#151). `mine`: the king is the student's. */
export function renderKingUnderFire(d: { mine: boolean; king: string; attackers: readonly string[]; attackerTypes: readonly string[]; locked: boolean }): string {
  const lock = d.locked ? ' With the pawns on the other wing locked, the play is all on this king.' : '';
  return `${sqOwnerCap(!d.mine)} ${pieceAt(d.attackers, d.attackerTypes)} already hit the squares around ${sqOwner(d.mine)} king on ${d.king}, and the engine favours ${d.mine ? 'them' : 'you'}: that king is under pressure.${lock}`;
}

/** A king in the centre that its own pieces keep safe (DqBi8Zt412s#118). */
export function renderKingGuarded(d: { mine: boolean; king: string; guards: readonly string[]; guardTypes: readonly string[] }): string {
  return `${sqOwnerCap(d.mine)} ${pieceAt(d.guards, d.guardTypes)} stand around ${sqOwner(d.mine)} king on ${d.king}, and no piece of ${d.mine ? 'theirs' : 'yours'} reaches a square next to it: that king is safe in the centre.`;
}

/** Castling to the wing where the other king already sits (91lZ8sfu-XU#34). */
export function renderCastlesToo(d: { mine: boolean; wing: string }): string {
  return `${d.mine ? 'You' : 'They'} castle as well: both kings now sit on the ${d.wing}.`;
}

/** The pawn trade on the board that would open a file (91lZ8sfu-XU#74).
 *  `mine`: the side that can start it is the student's. */
export function renderTensionOpensFile(d: { mine: boolean; capture: string; recapture: string; square: string; file: string }): string {
  return `The pawn trade on ${d.square} (${d.capture}, then ${d.recapture}) is there for ${d.mine ? 'you' : 'them'} to take, and it would open the ${d.file}-file.`;
}

/** A bishop blocked in by its own men (Mre1JH64oWs#33). `mine`: the
 *  bishop is the student's. */
export function renderBishopBoxed(d: { mine: boolean; bishop: string; blockers: readonly string[]; blockerTypes: readonly string[]; queen?: string | null }, key = ''): string {
  // gaps-r7 (QJ3Y #76): the queen standing in front of its own home bishop.
  if (d.queen) {
    const rest = d.blockers.filter((b) => b !== d.queen);
    const restTypes = d.blockers.map((b, k) => (b === d.queen ? null : d.blockerTypes[k])).filter((t): t is string => t != null);
    const also = rest.length ? ` and ${sqOwner(d.mine)} ${pieceAt(rest, restTypes)} the other` : '';
    return rotateStem([
      `${sqOwnerCap(d.mine)} queen on ${d.queen} is in the way of ${sqOwner(d.mine)} bishop on ${d.bishop}: it blocks one diagonal${also}, so the bishop cannot develop until the queen moves again.`,
      `${sqOwnerCap(d.mine)} bishop on ${d.bishop} is stuck at home behind ${sqOwner(d.mine)} own queen on ${d.queen}${rest.length ? ` and ${pieceAt(rest, restTypes)}` : ''}. An early queen move in front of a bishop costs development.`,
    ], stemKeyOf(`${key}|boxed:${d.bishop}`));
  }
  return `${sqOwnerCap(d.mine)} bishop on ${d.bishop} is blocked: ${sqOwner(d.mine)} own ${pieceAt(d.blockers, d.blockerTypes)} stand on its diagonals, so it has no square to go to.`;
}

/** A queen line its own minor piece shuts (358seoKegqA #15, #26). `mine`:
 *  the queen is the student's. */
export function renderQueenLineShut(d: { mine: boolean; queen: string; blocker: string; blockerPiece: string; target: string; targetPiece: string; ownTarget: boolean; line: 'file' | 'rank' | 'diagonal' }): string {
  const lineWords = d.line === 'file' ? `the ${d.queen[0]}-file` : d.line === 'rank' ? `the ${d.queen[1]}th rank`.replace(/^the 1th/, 'the 1st').replace(/^the 2th/, 'the 2nd').replace(/^the 3th/, 'the 3rd') : 'the diagonal';
  const unit = `${sqOwner(d.ownTarget ? d.mine : !d.mine)} ${PIECE_WORD[d.targetPiece] ?? 'piece'} on ${d.target}`;
  const reach = d.ownTarget
    ? `the queen does not guard ${unit}, and nothing else does`
    : `the queen does not hit ${unit}, which nothing guards`;
  return `${sqOwnerCap(d.mine)} ${PIECE_WORD[d.blockerPiece] ?? 'piece'} on ${d.blocker} stands in front of ${sqOwner(d.mine)} queen on ${d.queen} and shuts ${lineWords}, so ${reach}.`;
}

/** A move that takes the last guard but the king off a unit beside the king,
 *  with an enemy long piece lined up on it (358seoKegqA #103). `mine`: the
 *  mover is the student. `subject`: the move, as the surface names it. */
export function renderGuardPulled(d: { mine: boolean; piece: string; unit: string; unitPiece: string; aim: { square: string; piece: string; through: string; throughPiece: string; throughOwn: boolean } }, subject: string): string {
  const own = sqOwner(d.mine); const foe = sqOwner(!d.mine);
  const through = `${d.aim.throughOwn ? own : foe} ${PIECE_WORD[d.aim.throughPiece] ?? 'piece'} on ${d.aim.through}`;
  return `${subject} takes ${own} ${PIECE_WORD[d.piece] ?? 'piece'} off the guard of ${own} ${PIECE_WORD[d.unitPiece] ?? 'piece'} on ${d.unit}: only ${own} king guards it now, and ${foe} ${PIECE_WORD[d.aim.piece] ?? 'piece'} on ${d.aim.square} is lined up on it behind ${through}.`;
}

/** A check given and taken back (358seoKegqA #24, #25). `mine`: the checking
 *  side is the student's. */
export function renderCheckTrip(d: { mine: boolean; piece: string; check: string; back: string; blocker: string; blockerPiece: string }): string {
  const who = sqOwner(d.mine); const foe = sqOwner(!d.mine);
  return `${who === 'your' ? 'Your' : 'Their'} ${PIECE_WORD[d.piece] ?? 'piece'} went to ${d.check} with check and then back to ${d.back}. What the trip leaves behind is ${foe} ${PIECE_WORD[d.blockerPiece] ?? 'piece'} on ${d.blocker}, the piece that blocked the check.`;
}

/** A pawn capture that trades away the mover's last centre pawn (358seoKegqA
 *  #47). `mine`: the mover is the student. `subject`: the move as named. */
export function renderCentreGivenUp(d: { mine: boolean; recapture: string; pawn: string; theyKeep: readonly string[] }, subject: string): string {
  const reply = d.mine ? `…${d.recapture}` : d.recapture;
  const rest = d.theyKeep.length
    ? `${d.mine ? 'they keep' : 'you keep'} ${d.theyKeep.length === 1 ? `one there, on ${d.theyKeep[0]}` : `${countWord(d.theyKeep.length)} there, on ${andList([...d.theyKeep])}`}`
    : `${d.mine ? 'they have' : 'you have'} none there either`;
  return `${subject} gives up ${sqOwner(d.mine)} last centre pawn: after ${reply}, ${d.mine ? 'you have' : 'they have'} no pawn left on the d- or e-file, and ${rest}.`;
}

/** A named gambit of the other side the move steps around (358seoKegqA #8).
 *  `mine`: the mover is the student. `subject`: the move as the surface names it. */
export function renderGambitSidestepped(d: { mine: boolean; main: string; reply: string; name: string }, subject: string): string {
  const reply = d.mine ? `…${d.reply}` : d.reply;
  const main = d.mine ? d.main : `…${d.main}`;
  return `${subject} steps around the ${d.name}, which starts ${main} ${reply}: against ${d.mine ? 'your' : 'their'} move, ${reply} is not a legal reply.`;
}

/** A fianchetto prepared against a guarded pawn on the long diagonal
 *  (Mre1JH64oWs#13). `mine`: the bishop is the student's. */
export function renderFianchettoBlunted(d: { mine: boolean; square: string; blocker: string; guards: readonly string[]; guardTypes: readonly string[] }, subject: string): string {
  return `${subject} makes room for ${sqOwner(d.mine)} bishop on ${d.square}, but from there its long diagonal runs into ${sqOwner(!d.mine)} pawn on ${d.blocker}, guarded by ${sqOwner(!d.mine)} ${pieceAt(d.guards, d.guardTypes)}: the bishop would bite on it.`;
}

/** THE FIANCHETTO DOES NOT VETO THE PAWN (`boardJudgements.fianchettoNoVeto`,
 *  bc8): their long-diagonal bishop eyes the square, the pawn goes there anyway
 *  and holds. */
export function renderFianchettoNoVeto(d: { mine: boolean; pawn: string; bishop: string; guards: readonly string[]; guardTypes: readonly string[]; blockers: readonly string[]; blockerTypes: readonly string[] }, subject: string, key: string): string {
  const own = sqOwner(d.mine); const opp = sqOwner(!d.mine);
  const guard = d.guards.length ? `, guarded by ${own} ${pieceAt(d.guards, d.guardTypes)}` : '';
  const block = d.blockers.length ? ` The bishop's view of ${d.pawn} is cut anyway, by ${opp} own ${pieceAt(d.blockers, d.blockerTypes)}.` : '';
  return rotateStem([
    `${openSentence(opp)} fianchettoed bishop on ${d.bishop} looks down the long diagonal at ${d.pawn}, but that does not rule out ${subject}: the pawn holds there${guard}.${block}`,
    `${subject} goes onto the long diagonal of ${opp} bishop on ${d.bishop} anyway, and that is fine: a fianchetto is no veto, and the pawn on ${d.pawn} cannot be won${guard}.${block}`,
  ], stemKeyOf(`fianchetto-no-veto|${key}|${d.pawn}`));
}

// ───────────── HABIT MOMENTS (`habitMoments`): his rules of thumb, said on
// the move they belong to (Danya gold, principle / habit / practical).
const habitUnitWords = (u: Unit): string => `${PIECE_NAMES[u.piece as keyof typeof PIECE_NAMES] ?? 'piece'} on ${u.square}`;
/** Centipawns as a player says them ("about half a pawn"). */
const habitCpWords = (cp: number): string => (cp < 40 ? 'a little' : cp < 75 ? 'about half a pawn' : cp < 150 ? 'about a pawn' : `about ${countWord(Math.round(cp / 100))} pawns`);
/** A gap too small to name as a cost reads as almost nothing. */
const lessWords = (cp: number): string => (cp < 15 ? 'almost nothing' : habitCpWords(cp));
/** One habit moment as a sentence. `san`: the move it is read on. */
export function renderHabitMoment(m: HabitMoment, san: string, key: string): string {
  const yours = (mine: boolean): string => (mine ? 'your' : 'their');
  switch (m.kind) {
    case 'ahead-check': {
      const check = m.loose.length === 0
        ? 'Nothing of yours is loose right now, so the simple, sound move is enough.'
        : `Your ${andList(m.loose.map(habitUnitWords))} ${m.loose.length === 1 ? 'is' : 'are'} loose, so deal with that before anything sharp.`;
      if (m.when === 'luft') return `With ${san} your king has its breathing square, and you are ${m.leadWords} up: this is when players relax. Before you do, ask what is loose and what they threaten. ${check}`;
      return `${rotateStem(['You are', 'You\'re now', 'You sit'], stemKeyOf(key))} ${m.leadWords} up. The moves right after winning material are where most players slip, so before you relax, ask what is loose and what they threaten. ${check}`;
    }
    case 'fork-scan': {
      if (m.forks.length === 0) return `Before grabbing with ${m.grab}, scan for forks: after it, no knight of theirs can land on a square that hits two of your pieces, so the grab is safe.`;
      const f = m.forks[0];
      return `Before grabbing with ${m.grab}, scan for forks: their knight on ${f.knight} can come to ${f.square} and hit your ${andList(f.targets.map(habitUnitWords))}.`;
    }
    case 'threat-bias':
      return `${m.threatSan} looks tempting because it hits their ${habitUnitWords(m.hit)}, but ${m.quietSan} is ${m.gapCp >= 50 ? 'better' : 'just as good'}. A move is not stronger just because it makes a threat — players over-value threats.`;
    case 'centre-locked':
      return `With the pawns on ${m.white} and ${m.black} blocking each other and no pawn left to take another, the centre is locked. In a closed centre nothing is decided by force: the game turns on small things, and the side that places its pieces better wins it.${m.early ? ' A line that locks the centre this early is a school for closed positions: the plans come from the pawn chain, not from tactics.' : ''}`;
    case 'second-move':
      return `${m.home === 1 ? 'A minor piece is' : `${countWord(m.home)} minor pieces are`} still at home, yet moving ${yours(m.mine)} ${PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES]} again to ${m.to} is fine here: ${m.closed ? 'the centre is closed, so the lost time is not punished' : 'nothing on the board punishes the lost time, and the engine has it among the best moves'}. "Don't move a piece twice" is a rule to weigh against the position, not to obey blindly.`;
    case 'chain-defence':
      return `${san} props up ${yours(m.mine)} pawn on ${m.pawn}. A pawn chain is worth what its defence is worth, not the space it takes: ${m.lever} is coming to hit ${m.target}.`;
    case 'open-centre':
      // gaps-r5 (J4Wz #31): the reason to castle early, said where an uncastled king meets the opened centre.
      return rotateStem([
        `${san} opens the centre while ${m.mine ? 'their' : 'your'} king is still on ${m.king} and ${m.mine ? 'you are' : 'they are'} further developed. Open lines favour the side with more pieces out, and this is why castling early matters: a king left in the middle gets caught when the centre opens.`,
        `${san} opens the centre with ${m.mine ? 'their' : 'your'} king still on ${m.king}, and ${m.mine ? 'you have' : 'they have'} more pieces out to use the open lines. Castling early matters for exactly this moment: a king left in the middle gets caught when the centre opens.`,
      ], stemKeyOf(key));
    case 'king-walk':
      return `${m.mine ? 'Your' : 'Their'} king walks out to ${m.king} with the queens still on. With a king this exposed every move needs calculating, so this is no time to play fast.`;
    case 'assets': {
      const extra = [m.material, ...(m.passers.length ? [`a passed pawn on ${andList(m.passers)}`] : []), ...(m.bishopPair ? ['the bishop pair'] : []), ...(m.kingHome ? [`their king stuck on ${m.kingHome}`] : [])];
      return `You're winning now, so before you try to convert, list your assets: ${andList(extra)}. Knowing what you have tells you which way to win.`;
    }
    case 'won-ending': {
      const plan = m.wing ? `the passed pawn will come from your ${m.wing} majority, so bring your king and rooks in first and push the majority after` : m.passers.length ? `your passed pawn on ${andList(m.passers)} is the way through, so bring the king and rooks up behind it first` : 'activate your king and rooks first, then go after their pawns';
      return `This ending is won, so name your priorities and chart their order before you play: ${plan}. With the plan set in advance you can play quickly, trusting judgement over calculation.`;
    }
    case 'ahead-trade':
      return `${m.coming ? `Once this line wins its material you are ${m.leadWords} up` : `You are ${m.leadWords} up`}, and ${san} trades like for like. When you are ahead, trade pieces: every trade leaves your extra material counting for more.`;
    case 'defender-back':
      return `${san} looks passive, but a piece that defends is underrated: from ${m.to} the ${PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES]} covers ${andList(m.covers)}.`;
    case 'see-the-mate':
      return `There is a forced mate in ${m.moves} here. See the whole line in your head, every check and every reply, before you play the first move.`;
    case 'book-standing':
      return m.band === 'main' ? `${san} is the main road: ${m.pct}% of master games here go this way, so it is the solid, well-trodden line to learn first.`
        : m.band === 'respected' ? `${san} is a fully respected master line: ${m.pct}% of master games here choose it${m.main ? `, the other road beside the main move ${m.main.san} (${m.main.pct}%)` : ''}.`
        : m.games === 0 ? `${san} is a rare move here: none of the ${m.total} master games in the database tried it, so many opponents will not know it.`
        : `${san} is a rare move here: only ${m.games} of ${m.total} master games tried it, so many opponents will not know it.`;
    case 'book-compare': {
      const other = m.other;
      return m.more
        ? `${san} is far more common than ${other} here: ${m.pct}% of master games choose it, against ${m.otherPct}%.`
        : `${other} is the usual move here (${m.otherPct}% of master games). ${san} is played in ${m.pct}%, acceptable but less common.`;
    }
    case 'castling-opens':
      return m.mine
        ? (m.both
          ? `${san} also clears the way for ${m.castle}: your king can now castle on either wing, so choose the side it will be safest on.`
          : `${san} also clears the way for your king: ${m.castle} is possible now.`)
        : `Notice what ${san} also does: it clears the way, and their king can castle ${m.wing} now with ${m.castle}${m.both ? ', so it can pick either wing' : ''}. Keep that option of theirs in mind when you plan your attack.`;
    case 'grab-or-simple': {
      const piece = PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES];
      const where = m.rim ? `on the rim on ${m.square}, under attack` : `under attack on ${m.square}`;
      const engine = m.best ? 'and the engine rates it best' : 'and the engine rates it about level with the best';
      return `${san} wins a pawn, ${engine}, but your ${piece} stands ${where} and the play gets sharp. ${m.alt} keeps it simple for ${lessWords(m.gapCp)} less — in a fast game, one pawn is not always worth the complications.`;
    }
    case 'plain-move': {
      const flash = m.how === 'check' ? `the check ${m.flashy}` : `the sacrifice ${m.flashy}`;
      return rotateStem([
        `${san} is the plain move, and it does the job: ${flash} looks more spectacular, but the engine rates it ${habitCpWords(m.gapCp)} worse.`,
        `No need for fireworks: ${flash} would give up ${habitCpWords(m.gapCp)} next to ${san}.`,
      ], stemKeyOf(key));
    }
    case 'looks-scary': {
      const who = andList(m.attackers.map(habitUnitWords));
      const verdict = m.winning ? 'the engine still has you winning' : 'the engine still has you clearly better';
      return rotateStem([
        `Your king on ${m.king} looks under fire: their ${who} all bear on the squares around it. Judge the danger by the concrete threats, not by how it looks — ${verdict}.`,
        `Their ${who} gather around your king on ${m.king}, and it looks scary. Count the real threats before you panic: ${verdict}.`,
      ], stemKeyOf(key));
    }
    case 'not-the-recapture':
      return rotateStem([
        `After ${m.took}, taking back on ${m.square} with ${m.recapture} is the reflex. Look for the line that wins the most first: ${m.best} takes their ${habitUnitWords(m.wins)}.`,
        `${m.took} invites ${m.recapture}, but before you take back on ${m.square}, see what else is on offer: ${m.best} wins their ${habitUnitWords(m.wins)}, which is worth more.`,
      ], stemKeyOf(key));
    case 'win-most':
      return m.bestWins && m.nextWins
        ? `More than one move keeps an edge here, so look for the one that wins the most: ${m.best} nets ${m.bestWins}, ${m.next} only ${m.nextWins}.`
        : `More than one move keeps an edge here, so look for the one that wins the most: ${m.best} gains clearly more than ${m.next}.`;
    case 'two-jobs': {
      const job = (j: HabitJob): string => j.job === 'blocks-check' ? 'blocks the check'
        : j.job === 'defends' ? `guards ${yours(m.mine)} ${habitUnitWords(j.unit)}`
        : j.job === 'develops' ? `develops ${m.mine ? 'a' : 'their'} ${PIECE_NAMES[j.piece as keyof typeof PIECE_NAMES]}`
        : j.job === 'threatens' ? `hits ${yours(!m.mine)} ${habitUnitWords(j.unit)}`
        : `wins ${yours(!m.mine)} ${habitUnitWords(j.unit)}`;
      return `${san} does ${countWord(m.jobs.length)} jobs at once: it ${andList(m.jobs.map(job))}. Look for moves like this — a move that does two things is worth more than one that does one.`;
    }
    case 'same-target':
      return `${san} follows from ${m.prev}: ${m.prev} took ${andList(m.took)} away from their ${habitUnitWords(m.target)}, and ${san} now hits it with ${m.safeLeft.length === 0 ? 'no safe square left' : `only ${m.safeLeft[0]} left`}. Good moves follow one logic — none of them should look like a mystery.`;
    case 'their-next': {
      const hit = andList(m.attacked.map((u) => `your ${habitUnitWords(u)}`));
      const next = m.next ? ` The engine's line has them follow with ${m.next}.` : '';
      const home = m.home.length > 0 ? ` Their ${andList(m.home.map(habitUnitWords))} still ${m.home.length === 1 ? 'has' : 'have'} to come out, so ask where ${m.home.length === 1 ? 'it goes' : 'they go'} too.` : '';
      return `${san} goes after ${hit}. Ask what they want next and how the rest of their pieces will develop.${next}${home}`;
    }
    case 'sideline-answer':
      return `Their ${m.theirs} is a sideline: only ${m.theirPct}% of master games go that way. When you don't know a sideline's theory, fall back on the sound move you do know — ${san} is played in ${m.pct}% of master games here.`;
    case 'sideline-met':
      return `You stepped off the main road with ${m.yours} (${m.yourPct === 0 ? 'no master game here plays it' : `only ${m.yourPct}% of master games`}), but ${san} is the sharpest answer, the engine's first choice. Dodging the main line does not always dodge the theory.`;
    case 'rim-for-centre':
      return `${san} leaves your ${habitUnitWords(m.rim)} for them to take, but it backs your ${andList(m.guards.map(habitUnitWords))}. A pawn on the rim is a fair price for holding the centre.`;
    case 'hypermodern':
      return `${san} is a hypermodern start: let them build the centre with their pawn on ${andList(m.pawns)}, then strike at it from a distance — your bishop from ${m.bishop}, and a pawn break later.`;
    case 'prophylaxis':
      return `${san} takes ${m.square} away from their ${habitUnitWords(m.piece)}: after ${m.plan}, ${m.reply} was their answer. A quiet move that takes away their answer keeps your plan running. Before each move, ask where their pieces want to go next.`;
    case 'looks-impossible':
      return `${san} seems to drop your ${habitUnitWords(m.piece)} to ${m.take}, yet ${m.take} runs into ${m.refute}. Look twice at a move that seems impossible: the plain capture is often the trap.`;
    case 'think-budget':
      if (m.band === 'won-many') return `You are well ahead, and ${andList(m.moves)} all keep it: pick the safest, simplest one rather than calculating the sharpest.`;
      if (m.band === 'captures') return `${openSentence(countWord(m.captures ?? 0))} captures are on the board for the two sides: go through each one for its tactics before you choose. ${m.moves[0]} is one that works.`;
      if (m.band === 'complex') return `${andList(m.moves)} all score about the same, but ${countWord(m.captures ?? 0)} captures are on the board for the two sides: a complicated position, worth a long think before you commit.`;
      return `This board deserves your time: only ${m.moves[0]} keeps the score, and the next best${m.moves[1] ? `, ${m.moves[1]},` : ''} gives up ${habitCpWords(m.gapCp)}.`;
    case 'clock': return renderClockRead(m.read);
    case 'grab-lets-attack':
      return `Their ${m.played} takes a pawn, but the engine prefers ${m.best}${m.gapCp >= 500 ? ', by a wide margin' : ` by ${habitCpWords(m.gapCp)}`}: your reply ${m.reply} ${m.mate ? 'is mate' : 'comes with check, so your attack moves first'}. A pawn is not worth a move when the king is under fire.`;
    case 'opening-recap': {
      const past = m.stops.filter((x) => !x.now).map((x) => `${x.san} took ${x.stops} away`);
      const now = m.stops.find((x) => x.now);
      const next = m.guard
        ? ` Next, your pawn on ${m.guard.pawn} wants a pawn guard: ${m.guard.blocker ? `once your ${PIECE_NAMES[m.guard.blocker.piece] ?? 'piece'} on ${m.guard.blocker.square} moves, ` : ''}${m.guard.move} secures it.`
        : '';
      return `With development done, look back at the opening: ${andList(past)}${now ? `, and ${san} takes ${now.stops} away now` : ''}. Quiet moves that take their ideas away are a plan too.${next}`;
    }
    case 'development-done': {
      const head = 'Your development is done: every minor piece is out and your king is castled.';
      if (!m.brk) return `${head} From here each move should serve a plan, not development.`;
      const dot = m.brk.dot;
      const where = m.brk.wing === 'centre' ? 'in the centre' : `on the ${m.brk.wing}`;
      return `${head} So the plan starts now, and it is ${where}: ${m.brk.held ? `${dot}${m.brk.held} is held, so your` : 'your'} pawn break is ${dot}${m.brk.square}, against their pawn on ${m.brk.hits}.`;
    }
    case 'pawn-for-initiative': {
      const upWords = m.up < 1.5 ? 'a pawn' : m.up < 2.5 ? 'two pawns' : 'material';
      return `${san} leaves you ${upWords} up, but the initiative is theirs: the engine's line goes ${andList(m.moves)}, all on the ${m.wing}, at your king on ${m.king}, and it has them ${habitCpWords(m.cp)} better. Material is not worth it when it hands over the attack.`;
    }
    case 'colour-gone':
      return `${san} hits their pawn on ${m.pawn}, and their ${m.colour}-squared bishop is gone: the engine's defence, ${m.push}, leaves ${andList(m.holes)} with no pawn and no bishop of theirs to cover ${m.holes.length === 1 ? 'it' : 'them'}, and your ${m.colour}-squared bishop has no rival there.`;
    case 'punish-many':
      return `Their ${san} can be punished in more than one way: ${andList(m.answers)} ${m.answers.length === 2 ? 'both' : 'all'} leave you a pawn or more ahead by the engine's count. ${m.answers[0]} is the strongest. Choose the one you can calculate to the end.`;
    case 'push-fails-mate':
      return `After ${san}, their ${m.push} hits your ${habitUnitWords(m.hits)}, but it fails: ${m.take} takes their ${habitUnitWords(m.took)} and threatens mate on ${m.mateOn}. The engine rates ${m.push} ${habitCpWords(m.costCp)} worse than ${m.best}.`;
    case 'liquidation':
      return `${m.mine ? 'Your' : 'Their'} ${san} leads to a liquidation on and around ${m.square}: the engine's line is ${m.line.join(' ')}. You give up ${m.off[0]}, they give up ${m.off[1]}, and the game stays level. Before a pawn break, count what comes off.`;
    case 'blocking-square-taken':
      return `${m.mine ? 'Your' : 'Their'} ${san} puts the king on the square another piece needed: in the engine's line the king goes ${m.better} and ${m.block} later blocks a check on ${m.square}. Now ${m.check} comes with that square taken, and it costs ${habitCpWords(m.costCp)}. When checks are coming, keep the blocking square free.`;
    case 'missed-lift':
      return `${m.mine ? 'Your' : 'Their'} ${san} passes over an attacking idea: ${m.best}. From ${m.from} the rook can lift to ${m.via} and swing across to ${m.to}, where it gives check to ${m.mine ? 'their' : 'your'} king on ${m.king}. The engine rates ${m.best} ${habitCpWords(m.costCp)} better.`;
    case 'break-too-soon':
      return `${m.mine ? 'Your' : 'Their'} ${san} is the right break at the wrong moment: it does hit ${m.mine ? 'their' : 'your'} pawn on ${m.target}, but the engine plays ${andList(m.first)} first and only then the same push. Played at once it costs ${habitCpWords(m.costCp)}.`;
    case 'attacker-traded': {
      const piece = PIECE_NAMES[m.piece] ?? 'piece';
      return `Their ${m.played} lets you trade off an attacker: after ${m.line.join(' ')} their ${piece} from ${m.from} is gone, and from there it was aimed at ${m.aim}, next to your king on ${m.king}.`;
    }
    case 'hurry-shield': {
      const nm = (u: { piece: string }): string => PIECE_NAMES[u.piece] ?? 'piece';
      return `With ${m.leftSec} seconds left, the quick move here is the wrong one: your ${nm(m.shield)} on ${m.shield.square} is hit by their ${nm(m.by)} on ${m.by.square}, but it is guarded, and it shields your ${nm(m.behind)} on ${m.behind.square}. Move the ${nm(m.shield)} and their ${nm(m.by)} takes the ${nm(m.behind)}.`;
    }
    case 'won-not-simple': {
      const who = m.mine ? 'you' : 'they';
      return `The engine calls this won for ${m.mine ? 'you' : 'them'}, but only ${m.only} keeps it there: after ${m.next} ${who} would be ${habitCpWords(m.bestCp - m.nextCp)} worse off and no longer clearly winning.`;
    }
    case 'dynamic':
      return `The position is dynamic: ${countWord(m.contacts.length)} captures are on the board for the two sides, so what was true a move ago can change with every move. Re-check the threats each turn.`;
    case 'lost-early':
      return `It is only move ${m.move} and their game is already lost — the damage was done in the opening. That is why the thinking has to start with the first moves, not once it is too late.`;
    case 'punish-order':
      return `There is one clean way to cash in, and it has an order: ${m.order.join(' ')}. Work the order out before you start — the next best, ${m.next}, wins clearly less.`;
    case 'key-issue': {
      const where = m.band === 'level' ? 'the engine still has it level' : m.band === 'slightly' ? 'the engine still calls it close' : 'it is far from over';
      const issue = m.threat ? `their ${habitUnitWords(m.threat.by)} hits your ${habitUnitWords(m.threat.target)}` : m.watch ? `their main idea now is ${m.watch}` : 'what they threaten next';
      const lost = m.lost === 1 ? 'a pawn' : `${countWord(m.lost)} pawns' worth of material`;
      return `You are ${lost} down from the last few moves, but don't panic: ${where}. Name the key issue first — ${issue} — and answer that.`;
    }
    case 'keep-going':
      return `${san} is a slip${m.reply ? `: ${m.reply} punishes it` : ''}. A hallucination like this happens to strong players too — don't dwell on it, keep playing the position in front of you.`;
    case 'level-not-mistake':
      return `${san} is no mistake${m.best ? (m.job ? ` — it ${m.job}, and it is a hair from ${m.best}, the engine's choice` : ` — it is a hair from ${m.best}, the engine's choice`) : ' — it is the engine\'s own choice'}. A level game does not mean someone went wrong: the position is simply balanced.`;
    case 'past-book':
      return `The master games stop at their ${m.theirs}: from here you are past the book. When you don't know the theory, fall back on a sound move you know — ${san} develops a piece and is among the engine's best.`;
    case 'toothless':
      return `${san} is no blunder — it gives up only ${habitCpWords(m.costCp)} — but it is a stock move with no bite, and the small edge they had is gone. ${m.best} was the move with a point.`;
    case 'quiet':
      return 'This is a quiet position: no capture wins anything for either side, so the game is about plans and where the pieces stand.';
    case 'squeeze':
      return `Put yourself in their shoes after ${san}: only ${m.only} keeps their score, and the next best, ${m.next}, gives up ${habitCpWords(m.gapCp)}. Patient play like this is not lame — it leaves them almost no good moves.`;
    case 'centre-piece':
      if (m.theirKing) {
        return rotateStem([
          `${san} plants your ${PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES]} in the centre, where no pawn of theirs can chase it — and with their king stuck on ${m.theirKing}, the centre is exactly where your pieces belong.`,
          `With their king still in the middle on ${m.theirKing}, bring the pieces to the centre: ${san} puts your ${PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES]} on ${m.square}, where no pawn of theirs can ever chase it.`,
        ], stemKeyOf(key));
      }
      return `${san} plants your ${PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES]} in the centre, where no pawn of theirs can ever chase it. Ask what each piece does${m.eyes.length ? ` — from ${m.square} it eyes ${andList(m.eyes)}` : ''} — but a centralised piece is worth something even before it has a target.`;
    case 'save-or-play':
      return `${san} takes your pawn from ${m.pawn} out of reach so they get no counterplay against it. ${m.best} was a touch stronger but leaves that pawn unprotected: saving a pawn costs a move, and a move can give them time to regroup.`;
    case 'cash-in':
      return `${san} cashes in: by the end of the line you are ${m.leadWords} up. Turning pressure into material is worth it when it wins this much — not for a single pawn.`;
    case 'castle-side':
      return `Castling ${m.wing === 'queenside' ? 'short' : 'long'} is right here: your ${m.wing} pawns are a fine structure, but with ${m.gap} empty they would make a poor shelter for the king.`;
    case 'opening-character': {
      const has = (c: OpeningClass): boolean => m.classes.includes(c);
      const what = andList(m.classes.map((c) => (c === 'solid' ? 'solid' : c === 'positional' ? 'positional' : c === 'attacking' ? 'attacking' : 'dynamic')));
      const gloss = has('attacking') ? (m.mine === false ? 'they play it for the initiative, so expect their pieces to come at your king and keep yours safe first' : 'it is played for the initiative, so play it in that spirit: develop fast and go after the king')
        : has('positional') && has('solid') ? 'its games are won slowly, by structure and piece placement, which makes it a sound base to learn before sharper openings'
        : has('positional') ? 'its games are won by structure and piece placement more than by early tactics'
        : has('solid') ? 'its structure is sound and its risks are few — a good base to learn before sharper openings'
        : 'its play is double-edged, with chances and risks for both sides';
      // The style is the curated line's: White's system against a defence is
      // said as the line against it, never as the defence itself.
      const named = m.against ? `${m.mine === false ? 'their' : m.mine ? 'your' : 'White\'s'} line against ${openingInWords(m.name)}` : `${m.mine === false ? 'their ' : m.mine ? 'your ' : ''}${openingInWords(m.name).replace(/^the /, m.mine == null ? 'the ' : '')}`;
      const an = `a${/^[aeiou]/.test(what) ? 'n' : ''} ${what} ${m.against ? 'one' : 'opening'}`;
      // An opening he characterizes carries its gist: what it gives and what
      // it plays for. Said as the game's frame while the game is in it.
      if (m.gist) {
        const cap = openSentence(named);
        return rotateStem([
          `${m.made ? 'This is' : 'The game is still in'} ${named}, ${an}: ${m.gist}.`,
          `${cap} is ${an} — ${m.gist}.`,
        ], stemKeyOf(key));
      }
      return `${m.made ? 'This is' : 'The game is still in'} ${named}, ${an}: ${gloss}.`;
    }
    case 'out-of-book':
      return `${san} takes the game out of the book: ${m.games === 0 ? `none of the ${m.total} master games here played it` : `the master database follows none of its ${m.games} games past this move`}, so from now on both sides are on their own. After the game, look this position up in an opening explorer.`;
    case 'study-pointer': {
      const shelf = STUDY_SHELF[m.theme];
      const chapter = shelf.heading.split(' — ').slice(-1)[0].replace(/^\d+\.\s*/, '');
      const what = m.theme === 'isolated-pawns' ? `Their pawns on ${andList(m.squares)} are isolated and none of yours are: an edge like that is won slowly, and mostly in the ending.`
        : m.theme === 'rook-ending' ? 'This is a rook ending, the ending you will meet most often.'
        : 'This is a pawn ending: every tempo counts, and it can be worked out exactly.';
      return `${what} To study it, ${shelf.author}'s ${shelf.title} teaches it in "${openSentence(chapter.toLowerCase())}" — the book is in the app's library.`;
    }
    case 'reply-findable': {
      const pc = (p: number): string => `about ${Math.max(1, Math.round(p * 100))}%`;
      return m.band === 'natural'
        ? `Their best answer is ${m.best}, and it is a natural move to find: the model of real players gives it ${pc(m.p1400)} at 1400 and ${pc(m.p2000)} at 2000 — one of the ${m.rank === 1 ? 'most likely moves' : 'likeliest few'} at club level.`
        : `Their best answer is ${m.best}, and few club players find it: the model of real players gives it ${pc(m.p1400)} at 1400 and ${pc(m.p2000)} at 2000.`;
    }
    case 'club-practice': {
      const who = 'club players (1600–2000)';
      if (m.band === 'scores-well') return `${m.motif === 'greek-gift' ? `${san}, the Greek gift, ` : `${san} `}scores ${m.score}% for ${who} here, over ${m.games} games: a pattern that wins a lot of games in practice.`;
      if (m.band === 'dubious-scores') return `${san} is the move ${who} play most here (${m.pct}% of their games), and it scores ${m.score}% for them, ${m.score >= m.others + 2 ? 'better than' : 'about as well as'} the other moves (${m.others}%), though the engine has it ${habitCpWords(m.costCp ?? 0)} behind ${m.best}: the practical result and the engine's verdict are not the same thing.`;
      if (m.band === 'met-in-practice') return `${san} comes up in practice: ${who} choose it in about 1 game in ${m.oneIn} here, while masters ${(m.masterPct ?? 0) === 0 ? 'almost never play it' : `play it in only ${m.masterPct}% of theirs`}. ${m.mine ? 'It is a club move, not a master\'s one.' : 'You will meet it, so it pays to know the answer.'}`;
      return `${san} is the most common move of ${who} here: ${m.pct}% of their games go this way, more than any other move.`;
    }
    case 'attacked-not-threat': {
      const h = m.hits[0];
      const by = andList(h.by.map(habitUnitWords));
      // Each further unit carries its own reason: what hits it and what
      // guards it, so "it is no threat" is said with the guard that makes it so.
      const more = m.hits.slice(1).map((x) => {
        const xb = andList(x.by.map(habitUnitWords));
        return x.guards.length > 0
          ? ` Your ${habitUnitWords(x.unit)} is safe too: their ${xb} ${x.by.length === 1 ? 'hits' : 'hit'} it, but your ${andList(x.guards.map(habitUnitWords))} ${x.guards.length === 1 ? 'guards' : 'guard'} it.`
          : ` The same goes for your ${habitUnitWords(x.unit)}.`;
      }).join('');
      const gave = m.gaveUp ? ' even with one guard fewer after your move' : '';
      // One move ahead: still check what they can hit next.
      const ahead = m.next.length === 0 ? ''
        : m.next.length === 1
        ? ` Still check what they can hit next: ${orList(m.next[0].moves)} would hit your ${habitUnitWords(m.next[0].unit)}, and it simply takes ${m.next[0].moves.length === 1 ? 'it' : m.next[0].moves.length === 2 ? 'either' : 'any of them'}.`
        : ` Still check what they can hit next: ${m.next.map((n, k) => `${orList(n.moves)} ${k === 0 ? 'would hit ' : ''}your ${habitUnitWords(n.unit)}`).join(', ')}, and each time your piece simply takes the one that hits it.`;
      const said = rotateStem([
        `Their ${by} ${h.by.length === 1 ? 'hits' : 'hit'} your ${habitUnitWords(h.unit)}, but it stays guarded well enough${gave}: they cannot win it.${more} Ask whether a capture is really a threat before you react.`,
        `Before reacting, ask whether it is really a threat: their ${by} ${h.by.length === 1 ? 'eyes' : 'eye'} your ${habitUnitWords(h.unit)}, yet taking it wins them nothing${gave}.${more}`,
      ], stemKeyOf(key));
      return `${said}${ahead}`;
    }
    case 'king-xray-flight': {
      const whose = m.mine ? 'your' : 'their';
      const theirs = m.mine ? 'their' : 'your';
      const pc = (u: { piece: string }): string => PIECE_NAMES[u.piece];
      // The first wording names the slider already on the king's line; with
      // none there (`again` null) only the second can be said.
      const again = m.again;
      return rotateStem([
        ...(again ? [`${openSentence(whose)} king on ${m.king} already stands on a line with ${theirs} ${pc(again)} on ${again.square}, and ${m.flight} is no way out of it: there it would sit on the line of ${theirs} ${pc(m.slider)} on ${m.slider.square}, with pieces in between that can step aside.`] : []),
        `If ${whose} king steps from ${m.king} to ${m.flight}, it is x-rayed again — this time by ${theirs} ${pc(m.slider)} on ${m.slider.square}. A king on a line with a queen, rook or bishop is one moved piece away from a discovered check.`,
      ], stemKeyOf(key));
    }
    case 'undefended': {
      if (m.how === 'xray' && m.via && m.slider) {
        const uncover = m.uncover
          ? ` A capture that uncovers an x-ray is always worth calculating: ${m.uncover.san} takes ${m.uncover.takes === 'p' ? 'a pawn' : `the ${PIECE_NAMES[m.uncover.takes] ?? 'piece'}`} and opens the line. Work it out to the end, and do not stop at the first count of material.`
          : '';
        return rotateStem([
          `Their ${habitUnitWords(m.target)} is undefended, and your ${habitUnitWords(m.slider)} x-rays it through your ${habitUnitWords(m.via)}: once the ${PIECE_NAMES[m.via.piece as keyof typeof PIECE_NAMES] ?? 'piece'} moves, it hangs. Spot the undefended pieces, above all one in an x-ray.`,
          `Spot the undefended pieces first: their ${habitUnitWords(m.target)} has no guard, and your ${habitUnitWords(m.slider)} lines up on it behind your ${habitUnitWords(m.via)} — an x-ray that strikes when the ${PIECE_NAMES[m.via.piece as keyof typeof PIECE_NAMES] ?? 'piece'} steps off.`,
        ], stemKeyOf(key)) + uncover;
      }
      const why = m.homeBishop ? ` because their bishop on ${m.homeBishop} has not moved and cuts it off from the other rook` : '';
      // gaps-r5 (J4Wz #48): a check that also hits the loose piece is the double attack a loose piece invites.
      const dbl = m.move && m.check ? rotateStem([
        ' A loose piece and a king in the open: that is where double attacks come from, the check and the hit in one move.',
        ' That is the danger of a loose piece with the king in the open: one check hits both.',
      ], stemKeyOf(`${key}|dbl`)) : '';
      const hit = m.move ? ` ${m.move} hits it${m.check ? ' with check' : ''}.${dbl}` : '';
      return rotateStem([
        `Look for the undefended pieces first: their ${habitUnitWords(m.target)} has no guard${why}.${hit}`,
        `Their ${habitUnitWords(m.target)} is undefended${why} — loose pieces are where tactics come from.${hit}`,
      ], stemKeyOf(key));
    }
    case 'threat-ignored': {
      // The unit is the MOVER's, hit by the other side; the counter-threat lands on the other side's unit
      // (the seats were swapped here: KAH 8.Be3 read "their bishop on f8 hits your pawn on d6" to Black).
      const unitOwner = m.mine ? 'your' : 'their';
      const byOwner = m.mine ? 'their' : 'your';
      const counter = m.counter ? `, and it makes a threat of its own on ${m.mine ? 'their' : 'your'} ${habitUnitWords(m.counter)}` : '';
      const playedNote = m.played ? '' : m.moved ? ` ${san} runs with the ${PIECE_NAMES[m.unit.piece as keyof typeof PIECE_NAMES] ?? 'piece'} instead.` : '';
      if (m.exposedKing) {
        // gaps-r6 (KAH #158): a pawn is fair to give when the other king is in real danger.
        const kingOwner = m.mine ? 'their' : 'your';
        return rotateStem([
          `${openSentence(byOwner)} ${habitUnitWords(m.by)} hits ${unitOwner} ${habitUnitWords(m.unit)}, and ${m.best}, the engine's best, lets it go: with ${kingOwner} king stuck on ${m.exposedKing} and no castling left, a pawn is a fair price for keeping the attack going.${playedNote}`,
          `A pawn can be given up when the enemy king is really in danger: ${kingOwner} king on ${m.exposedKing} has lost castling, so ${m.best} ignores the hit on ${unitOwner} ${habitUnitWords(m.unit)}.${playedNote}`,
        ], stemKeyOf(key));
      }
      // What the threat costs the side that made it, when the line settles it.
      // The seat: the student ignoring their threat asks what it costs them;
      // their side ignoring the student's threat is what it gains them (mirror
      // v4 game 0 ply 48 read "what your threat costs you" of their move).
      const costs = !m.nets ? ''
        : m.mine ? ` Ask what their threat costs them: the engine's line from ${m.best} nets you ${m.nets}.`
          : ` Ignoring your threat pays them: the engine's line from ${m.best} nets them ${m.nets}.`;
      return rotateStem([
        `${openSentence(byOwner)} ${habitUnitWords(m.by)} hits ${unitOwner} ${habitUnitWords(m.unit)}. The first question is whether to react at all: the engine's best, ${m.best}, leaves it there${counter}.${costs}${playedNote}`,
        `Don't get scared of a threat automatically. ${openSentence(unitOwner)} ${habitUnitWords(m.unit)} is attacked by ${byOwner} ${habitUnitWords(m.by)}, yet ${m.best} ignores it${counter} — first ask whether to react at all.${costs}${playedNote}`,
      ], stemKeyOf(key));
    }
    case 'pawn-storm-calm':
      return rotateStem([
        `Their pawn comes up to ${m.pawn}, toward your king on ${m.king}. One pawn push is not a mating attack: the engine still has you ${habitCpWords(m.cp)} better, so keep playing your normal moves.`,
        `Don't panic at ${san}: one pawn push is not a mating attack. Your king on ${m.king} is fine — the engine has you ${habitCpWords(m.cp)} better — so carry on with your own plan.`,
      ], stemKeyOf(key));
    case 'question-automatic': {
      const who = m.mine ? 'you' : 'they';
      return rotateStem([
        `The automatic move is ${m.auto}, but ${san} is stronger by ${habitCpWords(m.gapCp)}. Don't play the first capture ${who} see — question each move.`,
        `${m.auto} is the move that comes first to mind, yet ${san} gains ${habitCpWords(m.gapCp)} more. Question each move instead of playing it automatically.`,
      ], stemKeyOf(key));
    }
    case 'prophylaxis-thread':
      return rotateStem([
        `Your ${san} stops ${m.stops}, which ${m.would}. Earlier your ${m.earlierSan} stopped ${m.earlierStops}: this game you keep taking their ideas away before they come.`,
        `Again you stop their idea before it comes: ${san} takes ${m.stops} away, which ${m.would}, as ${m.earlierSan} took ${m.earlierStops} away earlier.`,
      ], stemKeyOf(key));
    case 'practical-stop':
      return rotateStem([
        `${m.mine ? 'Your' : 'Their'} ${san} is a plain move, but an unpleasant one to face: it stops ${m.stops}, which ${m.would}. The engine prefers ${m.best}, by ${habitCpWords(m.costCp)}.`,
        `${m.mine ? 'Your' : 'Their'} ${san} looks modest, yet it takes ${m.stops} away, which ${m.would}. Moves like this are annoying to meet, though the engine rates ${m.best} ${habitCpWords(m.costCp)} better.`,
      ], stemKeyOf(key));
    case 'autopilot':
      return rotateStem([
        `${m.mine ? 'Your' : 'Their'} ${san} looks natural, but ${m.best} was stronger by ${habitCpWords(m.costCp)}.`,
        `${san} is the autopilot move: ${m.best} was ${habitCpWords(m.costCp)} better.`,
      ], stemKeyOf(key));
    case 'left-loose': {
      const u = habitUnitWords(m.unit);
      if (!m.mine) {
        return rotateStem([
          `${san} takes away the guard of their ${u}: your ${habitUnitWords(m.by)} can take it now. Never assume a piece cannot capture — check whether it can.`,
          `Check whether your pieces can capture: after ${san} their ${u} is unguarded, and your ${habitUnitWords(m.by)} can take it.`,
        ], stemKeyOf(key));
      }
      const sound = m.costCp != null && m.costCp <= 30;
      return sound
        ? `${san} gives up your ${u} — their ${habitUnitWords(m.by)} can take it — and the engine still rates the move ${nearBestWords(m.costCp)}. Judge a sacrifice by the board, not because the move looks good.`
        : `${san} leaves your ${u} for their ${habitUnitWords(m.by)} to take, and the engine says it costs ${habitCpWords(m.costCp ?? 0)}. Don't give material away just because the move looks good — judge a sacrifice by the board.`;
    }
    case 'pawn-runs': {
      const clear = m.clear.length === 0 ? '' : `, plus ${countWord(m.clear.length)} more to clear your own ${andList(m.clear.map(habitUnitWords))} out of its road`;
      return `${san} sets your passed pawn running: ${countWord(m.steps)} steps to ${m.promo}${clear}, and their king on ${m.king} is ${countWord(m.kingMoves)} moves from ${m.promo}, too far to catch it. Count the king's moves before you react to their threats.`;
    }
    case 'square-first':
      return rotateStem([
        `${san} takes ${m.square} before their knight on ${m.knight} can jump there. Before each move, ask where their pieces want to go, and take that square first.`,
        `Their knight on ${m.knight} had its eye on ${m.square}, and ${san} takes it away first. Ask where their pieces want to go, then get there before them.`,
      ], stemKeyOf(key));
    case 'knight-not-rim': {
      // gaps-r6 (KwbA #61): with the usual square taken, the knight still heads for the centre.
      return rotateStem([
        `With ${m.usual} taken, ${yours(m.mine)} knight still develops toward the centre on ${m.to} rather than to ${m.rim}: a knight on the rim reaches only a few squares.`,
        `${san} keeps ${yours(m.mine)} knight pointed at the centre. ${openSentence(m.rim)} was the other way out, but knights are rarely good on the edge of the board.`,
      ], stemKeyOf(key));
    }
    case 'threat-after-check': {
      // gaps-r7 (QVw8 #51): the check is over, the old threat is not.
      const u = habitUnitWords(m.unit); const b = habitUnitWords(m.by);
      // The second fact to collect: how few squares it has to go to
      // (mirror 26ZXZEiudhA #133), said when two or fewer are safe.
      const few = m.safe && m.safe.length <= 2
        ? m.safe.length === 0 ? ' It has no safe square to go to.' : ` It has only ${m.safe.length === 1 ? `one safe square, ${m.safe[0]}` : `two safe squares, ${andList(m.safe)}`}.`
        : '';
      return rotateStem([
        `${m.answer} meets the check, but your ${u} is still hit by their ${b}.${few} Once the checks stop, look back at what was attacked and unguarded before them: save it first.`,
        `The check is answered, and the old threat is back: their ${b} still attacks your ${u}.${few} Don't let the checks make you forget a piece that was already loose.`,
      ], stemKeyOf(key));
    }
    case 'calm-threat': {
      // lessons-none-r7 (OE2p #30, QVw8 #234/#257): one move rarely decides.
      const pc = PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES];
      const whose = yours(m.mine); const king = yours(!m.mine);
      return rotateStem([
        `${san} aims ${whose} ${pc} at ${m.aim}, next to ${king} king, but one move rarely decides a game: chess is gradual, and nothing falls there yet. Answer real threats, not every one-move threat.`,
        `${openSentence(whose)} ${pc} now eyes ${m.aim} beside ${king} king. Don't be afraid of one-move threats: chess is gradual, and this one wins nothing yet.`,
      ], stemKeyOf(key));
    }
    case 'retreat-or-trade': {
      // gaps-r6 (KwbA #66/#71): a retreat is judged by what it keeps, not its direction.
      const pc = PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES];
      if (m.stage === 'kick') {
        return rotateStem([
          `The pawn on ${m.pawn} asks ${yours(m.mine)} ${pc} on ${m.from} to decide: trade itself off with ${m.trade}, or step back with ${m.retreat}. Many players trade whenever they can, but the retreat is at least as good here.`,
          `Hit by the pawn on ${m.pawn}, ${yours(m.mine)} ${pc} on ${m.from} has two choices: ${m.trade}, a trade, or ${m.retreat}, a step back. Don't trade just because it is possible: ${m.retreat} keeps the ${pc} in play and is no worse.`,
        ], stemKeyOf(key));
      }
      return rotateStem([
        `${m.retreat} is a retreat, and that is no mark against it: a retreat is good or bad by what it keeps, not by its direction. ${m.trade} was the trade on offer, and stepping back is just as sound.`,
        `Stepping back with ${m.retreat} rather than trading with ${m.trade} is fine: a backward move is not weak by nature, it is judged case by case, and here the ${pc} stays useful.`,
      ], stemKeyOf(key));
    }
    case 'escape-squares': {
      const piece = PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES] ?? 'piece';
      return rotateStem([
        `Your ${piece} on ${m.from} was attacked, and not every square is safe: on ${andList(m.bad)} it would be lost. Ask what happens if you play each move — on ${m.to} it stays safe.`,
        `When your ${piece} on ${m.from} has to move, ask what happens on each square: ${andList(m.bad)} would lose it, ${m.to} does not.`,
      ], stemKeyOf(key));
    }
    case 'queen-hunted': {
      const q = m.queenMine ? 'your' : 'their';
      const hunter = m.queenMine ? 'their' : 'your';
      const count = m.safe.length === 0 ? 'it has no safe square at all' : m.safe.length <= 2 ? `it has only ${andList(m.safe)} to go to` : `it has ${countWord(m.safe.length)} safe squares`;
      return rotateStem([
        `${san} hits ${q} queen on ${m.queen} with ${hunter} ${habitUnitWords(m.by)}. A queen in the middle of the board is easier to trap than it looks: count its safe squares — ${count}.`,
        `Count the queen's squares: ${hunter} ${habitUnitWords(m.by)} chases ${q} queen on ${m.queen}, and ${count}. Queens in the centre are easier to trap than people expect.`,
      ], stemKeyOf(key));
    }
    case 'convert-pawns': {
      // gaps-r5 (J4Wz #104/#115–#117): far ahead with rooks still on, a new queen mates faster than the rooks.
      const fast = m.rooks >= 1 && m.lead >= 9
        ? rotateStem([
          ` No piece mates faster than a queen, not even ${m.rooks >= 2 ? 'two rooks' : 'a rook'}, so make a new one rather than hunt the king with ${m.rooks >= 2 ? 'the rooks' : 'the rook'}.`,
          ` Promote rather than chase mate with ${m.rooks >= 2 ? 'two rooks' : 'the rook'}: a new queen mates faster than ${m.rooks >= 2 ? 'they do' : 'it does'}.`,
        ], stemKeyOf(`${key}|fast`))
        : '';
      return (m.played
        ? rotateStem([
          `${san} is the simple way: you are ${countWord(m.lead)} points of material up, and the pawn turns that lead into a new queen.`,
          `Use your pawns: ${san} keeps it simple with a lead of ${countWord(m.lead)} points of material.`,
        ], stemKeyOf(key))
        : rotateStem([
          `You are ${countWord(m.lead)} points of material up, and ${m.pawn} keeps the win at least as well as ${san}. Don't forget your pawns — players with a big lead often try to win with the pieces alone and struggle to convert.`,
          `Don't forget your pawns: ${m.pawn} wins as well as ${san} with a lead of ${countWord(m.lead)} points of material. A big lead is often hard to convert when only the pieces play.`,
        ], stemKeyOf(key))) + fast;
    }
    case 'push-drawback': {
      const e = m.eyed[0];
      const own = m.mine ? 'your' : 'their';
      const foe = m.mine ? 'their' : 'your';
      return rotateStem([
        // ONE OWNER PER CLAIM: the loosened cover itself is the move's
        // aspect (`moveAspects`, "loosens your own king's cover"); the habit
        // adds only what that lacks, the hole an enemy piece already eyes.
        `${san} has a drawback: ${foe} ${habitUnitWords(e.by)} already eyes ${e.hole}, beside ${own} king, and no pawn guards it now. Before every attacking pawn move, ask what it gives up.`,
        `Every pawn move has a drawback, so ask what it is: after ${san}, ${foe} ${habitUnitWords(e.by)} is already looking at ${e.hole}, a square by ${own} king no pawn guards now.`,
      ], stemKeyOf(key));
    }
    case 'tempo-not-best': {
      const how = m.how === 'check' ? 'comes with check' : `hits the ${habitUnitWords(m.target as Unit)}`;
      const pre = m.who === 'reply' ? `After ${san}, ` : '';
      return rotateStem([
        `${pre}${m.tempo} ${how}, but ${m.best} is better by ${habitCpWords(m.gapCp)}. A move is not good just because it comes with tempo — check the specifics.`,
        `${pre}the straightforward ${m.tempo} ${how}, yet it gives up ${habitCpWords(m.gapCp)} next to ${m.best}. Don't play a move only because it comes with tempo.`,
      ], stemKeyOf(key));
    }
    case 'check-answer': {
      const k = m.checkedMine ? 'your' : 'their';
      if (!m.bad) {
        const g = m.onGuard ? ` ${m.onGuard.san} goes to an attacked square, and that is fine: ${k} ${PIECE_WORD[m.onGuard.guard] ?? "piece"} on ${m.onGuard.guardOn} guards it there.` : '';
        return `${san} is check: name the threat first — the check on ${k} king on ${m.king}. Then ask whether ${m.checkedMine ? 'you' : 'they'} can cover the square in between: ${andList(m.blocks)} ${m.blocks.length === 1 ? 'blocks' : 'block'} it.${g}`;
      }
      const holds = m.hold.filter((x) => x !== m.played);
      const badWords = `blocking with ${m.bad.san} costs ${habitCpWords(m.bad.gapCp)}`;
      if (!m.given && m.played) {
        return rotateStem([
          `${m.played} is one of the answers that hold${holds.length ? `, with ${andList(holds)}` : ''}, while ${badWords}. Weigh every answer to a check: a king move is right when the natural block loses material.`,
          `Weigh every answer to a check before you pick one: ${badWords}, but ${m.played} holds${holds.length ? ` as well as ${andList(holds)}` : ''}.`,
        ], stemKeyOf(key));
      }
      return rotateStem([
        `${san} asks how to answer the check on ${k} king on ${m.king}: ${andList(m.hold)} ${m.hold.length === 1 ? 'holds' : 'hold'}, but ${badWords}. Look at every answer to a check before blocking with the first piece.`,
        `Look at every answer to a check: after ${san}, ${badWords}, while ${andList(m.hold)} ${m.hold.length === 1 ? 'keeps' : 'keep'} the game in hand. Blocking first can set off a cascade of problems.`,
      ], stemKeyOf(key));
    }
    case 'there-and-back': {
      const piece = PIECE_NAMES[m.piece] ?? 'piece';
      const mover = m.moverMine ? 'Your' : 'Their';
      const free = `${m.moverMine ? 'they' : 'you'} got ${m.free}`;
      return rotateStem([
        `${mover} ${piece} went from ${m.home} to ${m.away} and is back on ${m.home}: two moves that changed nothing for it, so ${free} in without spending a move. That is a whole tempo gained.`,
        `${mover} ${piece} is back on ${m.home} after its trip to ${m.away}. Those two moves cancel out, so ${free} in without spending a move: a tempo gained.`,
      ], stemKeyOf(key));
    }
    case 'blocks-own-piece': {
      const own = m.mine ? 'your' : 'their';
      return rotateStem([
        `${san} shuts in ${own} bishop on ${m.shut}: with a piece on ${m.by} it has no square left. Avoid blocking your own pieces — a piece that cannot come out does not play.`,
        `Avoid blocking your own pieces: after ${san}, ${own} bishop on ${m.shut} cannot move at all.`,
      ], stemKeyOf(key));
    }
    case 'careful-reply': {
      const who = m.replierMine ? 'your' : 'their';
      // HIT BACK, DON'T RUN (bc8): the hit unit stays, the best answer hits
      // a piece of theirs, and running with it costs a pawn and a half or more.
      const piece = PIECE_NAMES[m.target.piece as keyof typeof PIECE_NAMES] ?? 'piece';
      const cost = m.run ? `${m.run.exact ? '' : 'at least '}${habitCpWords(m.run.gapCp)}` : '';
      const run = m.run
        ? rotateStem([
          ` Moving the ${piece} away is not the answer: it costs ${cost}. Hitting back is.`,
          ` Don't run with the ${piece}: that gives up ${cost}, so answer the attack by attacking.`,
        ], stemKeyOf(`${key}|run`))
        : '';
      // The habit: a piece that is hit does not have to go back.
      const fwd = m.forward ? ` Never take it for granted that ${withArticle(piece)} that is hit has to go back: ${m.forward} moves it forward and holds as well.` : '';
      return rotateStem([
        `${san} hits ${who} ${habitUnitWords(m.target)}, so the next move needs care: ${andList(m.hold)} ${m.hold.length === 1 ? 'holds' : 'hold'}, while ${m.bad} gives up ${habitCpWords(m.gapCp)}.${run}${fwd}`,
        `After ${san} the next move needs care, since ${who} ${habitUnitWords(m.target)} is under attack: ${m.bad} would cost ${habitCpWords(m.gapCp)}, ${andList(m.hold)} ${m.hold.length === 1 ? 'does' : 'do'} not.${run}${fwd}`,
      ], stemKeyOf(key));
    }
    case 'castle-pick': {
      const own = m.pickerMine ? 'Your' : 'Their';
      const theirs = m.theirs ? ` while the other king has gone ${m.theirs === 'kingside' ? 'short' : 'long'}` : '';
      // gaps-r6 (KAH #149): the extra move long castling costs is not what decides the wing.
      const tempo = rotateStem([
        ' Castling long costs one move more, but that is not the real argument: what counts is which wing shelters the king better.',
        ' The extra move that long castling takes matters less than which side gives the king a safer home.',
      ], stemKeyOf(`${key}|tempo`));
      return rotateStem([
        `${own} king is still on ${m.king} with both ways to castle open${theirs}. Pick the side quickly: the engine's best, ${m.best}, clears the way to castle ${m.wing === 'kingside' ? 'short' : 'long'}.${tempo}`,
        `Time to pick the side for ${own.toLowerCase()} king on ${m.king}: ${m.best}, the engine's choice, prepares castling ${m.wing === 'kingside' ? 'short' : 'long'}${theirs}.${tempo}`,
      ], stemKeyOf(key));
    }
    case 'win-objective': {
      const piece = PIECE_NAMES[m.piece as keyof typeof PIECE_NAMES] ?? 'piece';
      const t = andList(m.targets.map(habitUnitWords));
      return rotateStem([
        `You are ${habitCpWords(m.cp)} up on the engine. Ask what your objective is and how the game will be won: ${san} brings your ${piece} to ${m.to}, where it hits their ${t}.`,
        `Winning positions are won by a plan, so ask how the game will be won: from ${m.to} your ${piece} goes after their ${t}, and the engine has you ${habitCpWords(m.cp)} ahead.`,
      ], stemKeyOf(key));
    }
    case 'attack-stalled':
      return `Their last plan was on the ${m.wing}, where your king is (${m.went}), and now ${san} turns to the other wing: the attack found nothing, and the engine has the game level. There is no way to know in advance that an attack will fail — that is exactly why attacks fail.`;
  }
}

// ─── OPENING BOOK: depth and trend (openingTheory) ────────────────────────

/** A share of games as players say it ("about a fifth"). */
export function shareFraction(share: number): string {
  const marks: Array<[number, string]> = [[0.05, 'about one in twenty'], [0.1, 'about one in ten'], [0.2, 'about a fifth'], [0.25, 'about a quarter'], [1 / 3, 'about a third'], [0.4, 'about two in five'], [0.5, 'about half'], [0.6, 'about three in five'], [2 / 3, 'about two thirds'], [0.75, 'about three quarters'], [0.9, 'nine in ten']];
  if (share < 0.035) return 'only a handful';
  let best = marks[0];
  for (const m of marks) if (Math.abs(m[0] - share) < Math.abs(best[0] - share)) best = m;
  return best[1];
}

/** HEAVY THEORY: most of the book's named lines from here run through the
 *  move (or through the usual reply to it), said with how far the masters'
 *  main line goes on when it is long. */
export function renderHeavyTheory(t: { subject: { san: string; mine: boolean } | null; depthMoves: number | null; lead: string | null }): string {
  const runs = t.depthMoves !== null ? ` Masters keep its main line going for ${t.depthMoves} more moves.` : '';
  if (t.subject === null && t.lead !== null) return `${t.lead} walks into heavy theory: most of the book's named lines from this position go through it.${runs}`;
  if (t.subject === null) {
    return rotateStem([
      `It walks into heavy theory: most of the book's named lines from here go through it.${runs}`,
      `That is the heavy-theory road: most of the named lines from this position run through it.${runs}`,
    ], stemKeyOf(`heavy|${t.depthMoves}`));
  }
  const who = t.subject.mine ? 'your' : 'their';
  if (t.lead !== null) return `${t.lead} is usually met by ${who} ${t.subject.san}, and that walks into heavy theory: most of the book's named lines from there run through it.${runs}`;
  return `The usual answer is ${who} ${t.subject.san}, and that walks into heavy theory: most of the book's named lines from there run through it.${runs}`;
}

/** "…Qd6 has grown popular": a move's share of master games, then and now. */
export function renderLineTrend(t: { san: string; mine: boolean; oldShare: number; recentShare: number; dir: 'rise' | 'fall' }): string {
  const whose = t.mine ? 'Your' : 'Their';
  const then = shareFraction(t.oldShare);
  const now = shareFraction(t.recentShare);
  return t.dir === 'rise'
    ? `${whose} ${t.san} line has grown popular with masters: ${then} of their games here chose it through 2005, ${now} since 2016.`
    : `${whose} ${t.san} line has gone out of fashion with masters: ${then} of their games here chose it through 2005, ${now} since 2016.`;
}

/** Several masters' moves the engine keeps within half a pawn of each other
 *  (`openingTheory.soundMasterRoads`): none of them is a wrong choice. */
export function renderSoundRoads(t: { moves: readonly string[]; mine: boolean }, key: string): string {
  const who = t.mine ? 'you' : 'they';
  return rotateStem([
    `Masters play ${andList(t.moves)} here, and the engine keeps every one of them within half a pawn: ${who} cannot go wrong among them, it is a matter of taste.`,
    `${andList(t.moves)} are all sound here — masters play each of them and the engine has them within half a pawn of each other.`,
  ], stemKeyOf(key));
}

/** THE NEXT REAL DECISION (`openingTheory`): the board after the move splits
 *  into two roads with different jobs, named before the decision comes. */
export function renderNextDecision(t: { whose: 'your' | 'their'; after: string | null; a: { san: string; job: string }; b: { san: string; job: string } }): string {
  const lead = t.after ? `After ${t.after}, ${t.whose} first real decision comes` : `${t.whose === 'your' ? 'Your' : 'Their'} first real decision comes next`;
  return `${lead}: ${t.a.san}, which ${t.a.job}, or ${t.b.san}, which ${t.b.job}.`;
}

/** The key decision's sharper road (`openingTheory.forcingReplyOf`): the other
 *  road lets them answer with a move that hits a unit more times than it is
 *  guarded; the road chosen gives them no such reply. */
export function renderFewerTrickyLines(t: { chosen: string; alt: string; reply: string; target: string; targetPiece: string; hits: number; mine: boolean }): string {
  const your = t.mine ? 'your' : 'their';
  const them = t.mine ? 'them' : 'you';
  const hitWord = t.hits === 2 ? 'twice' : `${countWord(t.hits)} times`;
  return `After ${t.alt}, masters often answer ${t.reply}, hitting ${your} ${t.targetPiece} on ${t.target} ${hitWord} — a sharp line to know by heart. ${t.chosen} gives ${them} no forcing answer like that: fewer tricky lines to learn.`;
}

/** A move masters play beside the main move — too often to be a sideline,
 *  too rarely to be a main move ("about one game in ten"). */
export function renderKnownAlternative(t: { share: number; top: string }): { clause: string; sentence: string } {
  const how = shareFraction(t.share);
  return {
    clause: `is a known alternative — masters choose it in ${how} of their games here, and ${t.top} is the main move`,
    sentence: `It's a known alternative: masters choose it in ${how} of their games here, and ${t.top} is the main move.`,
  };
}

/** The masters' main line on from a move, as its moves ("…Nd7, O-O, …Ngf6"). */
export function renderBookLine(moves: readonly string[]): string {
  return rotateStem([
    `The main line goes on ${moves.join(', ')}.`,
    `Theory continues ${moves.join(', ')}.`,
  ], stemKeyOf(`bookline|${moves.join(' ')}`));
}

/** THE EARLY QUEEN, EXPOSED: the queen is out with few pieces behind it, and
 *  the other side has developing moves that hit it with tempo (`queenChased`,
 *  read one move ahead). `queenOwn` is whose queen it is. */
export function renderQueenExposed(v: { queen: string; developed: number; chasers: readonly string[]; queenOwn: 'your' | 'their' }): string {
  const Q = v.queenOwn === 'your' ? 'Your' : 'Their';
  const hitters = v.queenOwn === 'your' ? 'they' : 'you';
  const out = v.developed === 0 ? 'no pieces' : v.developed === 1 ? 'one piece' : 'two pieces';
  const moves = v.chasers.length === 1 ? v.chasers[0] : `${v.chasers.slice(0, -1).join(', ')} and ${v.chasers[v.chasers.length - 1]}`;
  return rotateStem([
    `${Q} queen on ${v.queen} is out early, with ${out} developed: ${moves} would hit it while developing, so ${hitters} gain time.`,
    `${Q} queen on ${v.queen} is exposed — ${out} out behind it, and ${moves} would chase it with tempo.`,
  ], stemKeyOf(`${v.queen}|${moves}`));
}

/** PRACTICAL DIFFICULTY (`practicalRead`): only one or two moves keep the
 *  score, and a player at the rating rarely plays the best of them. `seat` is
 *  whose move it is, from the student's side. */
export function renderPracticalRead(v: { shape: 'hard-to-convert' | 'hard-to-hold' | 'hard-to-find'; bestSan: string; findPct: number; naturalSan: string | null; naturalCostCp: number | null; atLeast: boolean; holding: number; rating: number; seat: 'student' | 'opponent' }): string {
  const level = `${withArticle(Math.round(v.rating / 100) * 100)} player`;
  const who = v.seat === 'student' ? 'you' : 'they';
  const whom = v.seat === 'student' ? 'you' : 'them';
  const only = v.holding === 1 ? `only ${v.bestSan}` : `only ${v.bestSan} and one other move`;
  const holds = v.holding === 1 ? 'holds' : 'hold';
  const misses = `${v.holding === 1 ? `misses ${v.bestSan}` : 'misses both'} about ${100 - v.findPct}% of the time`;
  const cost = v.naturalCostCp === null ? '' : `${v.atLeast ? 'at least ' : ''}${habitCpWords(v.naturalCostCp)}`;
  const natural = !v.naturalSan || !cost ? '' : v.naturalCostCp !== null && v.naturalCostCp >= 900 ? ` The natural ${v.naturalSan} throws the game away.` : ` The natural ${v.naturalSan} gives up ${cost}.`;
  const key = `${v.bestSan}|${v.shape}`;
  switch (v.shape) {
    case 'hard-to-convert':
      return rotateStem([
        `On the engine's count ${who} are winning, but in practice it is far from simple: ${only} ${v.holding === 1 ? 'keeps' : 'keep'} the win, and ${level} ${misses}.${natural}`,
        `The win is real but not easy: ${only} ${v.holding === 1 ? 'keeps' : 'keep'} it, and ${level} ${misses}.${natural}`,
      ], stemKeyOf(key));
    case 'hard-to-hold':
      return rotateStem([
        `In practice this is dangerous for ${whom}: ${only} ${holds}, and ${level} ${misses}.${natural}`,
        `A hard position to play at the board: ${only} ${holds}, and ${level} ${misses}.${natural}`,
      ], stemKeyOf(key));
    case 'hard-to-find':
      return rotateStem([
        `${v.bestSan} is easy to miss: ${only} ${v.holding === 1 ? 'keeps' : 'keep'} the edge, and ${level} ${misses}.${natural}`,
        `The right move here is hard to find: ${only} ${v.holding === 1 ? 'keeps' : 'keep'} the edge, and ${level} ${misses}.${natural}`,
      ], stemKeyOf(key));
  }
}

/** THE SIDE NEARLY STUCK (`sideStuck`). `mine`: the stuck side is the student's. */
export function renderSideStuck(v: { mine: boolean; pieces: number; free: ReadonlyArray<{ square: string; piece: string }>; pawnMoves: number }): string {
  const owner = v.mine ? 'your' : 'their';
  const who = v.mine ? 'You are' : 'They are';
  const pawns = v.pawnMoves === 0 ? '' : v.pawnMoves === 1 ? ', beside one pawn move' : ', beside a few pawn moves';
  if (v.free.length === 0) return `${who} nearly stuck: none of ${owner} ${countWord(v.pieces)} pieces has a move that does not lose material${pawns}.`;
  const f = v.free[0];
  return rotateStem([
    `${who} nearly stuck: of ${owner} ${countWord(v.pieces)} pieces, only the ${SQ_PIECE[f.piece] ?? 'piece'} on ${f.square} has a move that does not lose material${pawns}.`,
    `${v.mine ? 'Your' : 'Their'} pieces are tied up: only the ${SQ_PIECE[f.piece] ?? 'piece'} on ${f.square} can move without losing something${pawns}.`,
  ], stemKeyOf(`${f.square}|${v.pieces}`));
}

/** THE QUEEN ALONE (`kingSiege.thinAttack`): `mine` — the attacking queen is
 *  the student's. */
export function renderThinAttack(v: { mine: boolean; queen: string; king: string; defenders: ReadonlyArray<{ square: string; piece: string }>; coming: ReadonlyArray<{ square: string; piece: string }> }): string {
  const kingOwner = v.mine ? 'their' : 'your';
  const defs = andList(v.defenders.map((d) => `${SQ_PIECE[d.piece] ?? 'piece'} on ${d.square}`));
  const join = v.coming.length === 1 ? ` The ${SQ_PIECE[v.coming[0].piece] ?? 'piece'} on ${v.coming[0].square} is the one piece a move from joining.` : '';
  return rotateStem([
    `${v.mine ? 'Your' : 'Their'} queen on ${v.queen} is the only piece aimed at ${kingOwner} king on ${v.king}, and the ${defs} guard it. An attack with the queen alone is not yet convincing: it needs more pieces.${join}`,
    `That is an attack with one piece: ${v.mine ? 'your' : 'their'} queen on ${v.queen} against ${kingOwner} king, with the ${defs} defending. Not enough attackers yet.${join}`,
  ], stemKeyOf(`${v.queen}|${v.king}`));
}

/** CASTLE FIRST (`castleFirst`). `mine`: the side that can castle is the student's. */
export function renderCastleFirst(v: { mine: boolean; castle: string; checks: readonly string[] }): string {
  const checks = andList(v.checks.map((s) => (v.mine ? `…${s}` : s)));
  const wing = v.castle === 'O-O' ? 'short' : 'long';
  return v.mine
    ? rotateStem([
      `Castle first: as long as your king stands in the middle, ${checks} ${v.checks.length === 1 ? 'is a check' : 'are checks'} they can give you, and castling ${wing} takes ${v.checks.length === 1 ? 'it' : 'them'} away.`,
      `Castling ${wing} now is the clean move: it takes away ${checks}, ${v.checks.length === 1 ? 'a check' : 'checks'} that would otherwise cost you time.`,
    ], stemKeyOf(`${v.castle}|${checks}`))
    : `They can castle ${wing} now, and that takes away ${checks}, ${v.checks.length === 1 ? 'a check' : 'checks'} you could give their king in the middle.`;
}

/** THE HARMLESS CHECK (`harmlessCheck`). `mine`: the side in check is the
 *  student's. Moves come marked (Black's with the ellipsis). */
export function renderHarmlessCheck(v: { mine: boolean; checkSan: string; blocks: readonly string[]; developing: readonly string[]; rescues?: ReadonlyArray<{ san: string; from: string; piece: string }> }): string {
  const blocks = orList(v.blocks);
  const dev = v.developing.length > 0 ? `, and ${orList(v.developing)} even develops a piece` : '';
  // A block by the piece that was hanging answers the check and saves it in
  // one move (his "the knight moves and answers the check at once").
  const r = v.rescues?.[0];
  if (r) {
    return v.mine
      ? rotateStem([
        `Their ${v.checkSan} misses that ${r.san} blocks the check and pulls your ${r.piece} off ${r.from}, where it stood attacked and unguarded — one move answers both.`,
        `${r.san} answers ${v.checkSan} and rescues your ${r.piece} from ${r.from} in the same move: the block is also the escape.`,
      ], stemKeyOf(`${v.checkSan}|${r.san}`))
      : rotateStem([
        `Your ${v.checkSan} lets them block with ${r.san}, and that same move takes their ${r.piece} off ${r.from}, where it stood attacked and unguarded.`,
        `${v.checkSan} gives them ${r.san}: the block answers the check and saves their ${r.piece} from ${r.from} at once.`,
      ], stemKeyOf(`${v.checkSan}|${r.san}`));
  }
  return v.mine
    ? rotateStem([
      `Their ${v.checkSan} looks scary but is a paper tiger: ${blocks} blocks it safely${dev}.`,
      `No need to fear ${v.checkSan}: a block with ${blocks} answers it and nothing is left loose${dev}.`,
    ], stemKeyOf(`${v.checkSan}|${blocks}`))
    : `Your ${v.checkSan} gains little: they block it safely with ${blocks}${dev}.`;
}

/** THE KING TUCKED AWAY (`castleFirst.kingTuck`). `mine`: the student's king.
 *  Moves come marked (Black's with the ellipsis). */
export function renderKingTuck(v: { mine: boolean; step: string; checks: readonly string[]; guards: readonly string[] }): string {
  const parts: string[] = [];
  if (v.checks.length) parts.push(`it steps away from ${andList(v.checks)}, ${v.checks.length === 1 ? 'a check' : 'checks'} ${v.mine ? 'they' : 'you'} can give on its square now`);
  if (v.guards.length) parts.push(`it guards ${v.mine ? 'your' : 'their'} pawn${v.guards.length === 1 ? '' : 's'} on ${andList(v.guards)}, which ${v.mine ? 'they' : 'you'} can win now`);
  const why = parts.join(', and ');
  return v.mine
    ? `After castling long the king is not quite home: ${v.step} tucks it away — ${why}.`
    : `Their king is not quite home after castling long: ${v.step} would tuck it away — ${why}.`;
}

/** THE WEAKENED COLOUR THAT DOES NOT MATTER (`complexMoot`). `mine`: the
 *  student made the pawn move. `san`: the move, marked. */
export function renderComplexMoot(v: { mine: boolean; san: string; colour: 'light' | 'dark'; squares: readonly string[] }): string {
  const sq = andList(v.squares);
  return rotateStem([
    `${v.san} loosens the ${v.colour} squares ${sq} around ${v.mine ? 'your' : 'their'} king, but ${v.mine ? 'they have' : 'you have'} no ${v.colour}-squared bishop to use them, so it costs little.`,
    `The ${v.colour} squares ${sq} are weaker after ${v.san}, and it does not matter yet: ${v.mine ? 'they have' : 'you have'} no ${v.colour}-squared bishop.`,
  ], stemKeyOf(`${v.san}|${sq}`));
}

/** A ROOK BEHIND ITS OWN PAWN (`fileReads.rookBlocked`). `mine`: the student's rook. */
export function renderRookBlocked(v: { mine: boolean; rook: string; pawn: string }): string {
  const owner = v.mine ? 'your' : 'their';
  return rotateStem([
    `The rook on ${v.rook} does little for now: ${owner} own pawn on ${v.pawn} shuts the ${v.rook[0]}-file in front of it. It is a move for later: once that pawn moves or is traded, the rook already stands on the opened file.`,
    `On ${v.rook} the rook looks at ${owner} own pawn on ${v.pawn}: the ${v.rook[0]}-file stays shut until that pawn moves, and then the rook is already in place on it.`,
  ], stemKeyOf(`${v.rook}|${v.pawn}`));
}

/** THE FILE LOCKED ON A ROOK (`fileReads.fileLocked`). `mine`: the student moved the pawn. */
export function renderFileLocked(v: { mine: boolean; moveSan: string; pawn: string; blocked: string; rook: string; file: string }): string {
  const owner = v.mine ? 'their' : 'your';
  return rotateStem([
    `${v.moveSan} locks the ${v.file}-file: ${owner} pawn on ${v.blocked} can no longer move, so ${owner} rook on ${v.rook} looks at a shut file.`,
    `After ${v.moveSan}, ${owner} rook on ${v.rook} does little: ${owner} pawn on ${v.blocked} is blocked for good, and the ${v.file}-file stays shut.`,
  ], stemKeyOf(`${v.rook}|${v.blocked}`));
}

/** THE PAWN THAT OPENS A FILE (`fileReads.fileOpener`). `mine`: the student's pawn. */
export function renderFileOpener(v: { mine: boolean; pawn: string; file: string; rook: string; target: string; king: string }): string {
  const owner = v.mine ? 'your' : 'their';
  const kingOwner = v.mine ? 'their' : 'your';
  return rotateStem([
    `The pawn on ${v.pawn} heads for the pawn on ${v.target}, to pry open the ${v.file}-file toward ${kingOwner} king on ${v.king} — with ${owner} rook on ${v.rook} already behind it.`,
    `With ${owner} rook on ${v.rook} behind it, the pawn on ${v.pawn} aims at ${v.target}: the point is to rip open the ${v.file}-file in front of ${kingOwner} king.`,
  ], stemKeyOf(`${v.pawn}|${v.target}`));
}

/** THE BREAK THAT WAITS FOR CASTLING (`breakWaits`). `mine`: the student's
 *  break. Moves come marked (Black's with the ellipsis). */
export function renderBreakWaits(v: { mine: boolean; breaks: readonly string[]; king: string }): string {
  const b = orList(v.breaks);
  return v.mine
    ? `${b} would open the centre, but ${v.breaks.length === 1 ? 'it opens' : 'they open'} it on your own king on ${v.king}: castle first, then break.`
    : `They are unlikely to play ${b} soon: it would open the centre with their own king still on ${v.king}.`;
}

/** THE KING STILL IN THE MIDDLE, A TARGET (`castleFirst.uncastledTarget`).
 *  `mine`: the side with the checks is the student's. Moves come marked. */
export function renderUncastledTarget(v: { mine: boolean; king: string; checks: readonly string[] }): string {
  const checks = orList(v.checks);
  return v.mine
    ? rotateStem([
      `Their king is still on ${v.king}, uncastled: look for something concrete — ${checks} ${v.checks.length === 1 ? 'is a safe check' : 'are safe checks'} to start with.`,
      `An uncastled king on ${v.king} is a target: checks first — ${checks}.`,
    ], stemKeyOf(`${v.king}|${checks}`))
    : `Your king is still on ${v.king}, and they have safe checks against it — ${checks}.`;
}

/** THE GOOD KNIGHT FOR THE BAD BISHOP (`goodForBad`). `mine`: the knight is
 *  the student's. `capture`: the move, marked. */
export function renderGoodForBad(v: { mine: boolean; capture: string; knight: string; bishop: string; pawns: readonly string[] }): string {
  const own = v.mine ? 'your' : 'their';
  const other = v.mine ? 'their' : 'your';
  return rotateStem([
    `${v.capture} is no bargain: it gives ${own} good knight on ${v.knight} for ${other} bad bishop on ${v.bishop}, hemmed in by its own pawns on ${andList(v.pawns)}.`,
    `No need for ${v.capture}: ${own} knight on ${v.knight} is the better piece, and ${other} bishop on ${v.bishop} is blocked by its own pawns on ${andList(v.pawns)}.`,
  ], stemKeyOf(`${v.capture}|${v.bishop}`));
}

/** TRADE WHEN AHEAD (`simplifyAhead`). `mine`: the side ahead is the
 *  student's. Moves come marked. */
export function renderSimplifyAhead(v: { mine: boolean; lead: number; leadWords: string; trades: readonly string[]; queenTrade: boolean }): string {
  // the lead by piece (`leadUpWords`), never a point total named as a piece
  const up = v.leadWords;
  const t = orList(v.trades);
  return v.mine
    ? rotateStem([
      `You are ${up} up: trade pieces. ${t} swaps a pair evenly, and every trade brings the won ending closer and takes away their counterplay.`,
      `${openSentence(up)} ahead, simplify rather than risk it: ${t} is an even trade${v.queenTrade ? ', and with the queens off their chances are gone' : ''}.`,
    ], stemKeyOf(`${t}|${v.lead}`))
    : `They are ${up} up and can trade pieces with ${t}: every even trade brings their won ending closer.`;
}

/** DEVELOPMENT BEFORE THE PAWN (`evalWords.developOverGrab`). `subject`
 *  names the move played; `develop` / `grab` come marked; `costWords` what
 *  the grab gives up. */
export function renderDevelopOverGrab(v: { played: 'develop' | 'grab' | 'first'; subject: string; develop: string; grab: string; costWords: string; mine: boolean }): string {
  const k = stemKeyOf(`${v.develop}|${v.grab}`);
  if (v.played === 'first') {
    return rotateStem([
      `${v.subject} keeps it simple: ${v.grab} is just as good, but that pawn is still there to take after their reply, so there is nothing to work out yet.`,
      `The pawn can wait: ${v.grab} is just as good, but it is still on offer after their reply, so there is nothing to calculate yet.`,
    ], k);
  }
  if (v.played === 'develop') {
    return rotateStem([
      `${v.subject} gets on with development and leaves the pawn: ${v.grab} would grab it but costs ${v.costWords}.`,
      `${v.subject} develops first. Taking the pawn with ${v.grab} is worse by ${v.costWords}: the pieces come before the pawn.`,
    ], k);
  }
  return rotateStem([
    `${v.subject} grabs a pawn when ${v.develop}, developing, was better by ${v.costWords}: development comes first.`,
    `${v.subject} spends a move on a pawn. ${v.develop} brings a piece out instead and is ${v.costWords} better.`,
  ], k);
}

/** WHAT THE LINE COMES TO (`evalWords.lineComesTo`). `first`: who plays the
 *  line's first move, from the student's seat; `favoursStudent`: whom the
 *  material favours where the line settles (null: level). `fenStart`: the
 *  board the line starts on; `fenEnd`: where it settles. */
export function renderLineComesTo(v: { sans: readonly string[]; first: LineSeat; fenStart: string; fenEnd: string; edgeEnd: number; endSide: 'w' | 'b'; favoursStudent: boolean | null; wasLevel: boolean }): string {
  const line = lineShape(v.sans, v.first, v.fenStart, null);
  const k = stemKeyOf(`${v.fenStart}|${v.sans.join(",")}`);
  if (v.favoursStudent === null) {
    return rotateStem([`The best line, ${line}, brings the material back level.`, `After the best line, ${line}, material is level again.`], k);
  }
  const words = boardEdgeWords(v.fenEnd, v.endSide, Math.abs(v.edgeEnd));
  const who = v.favoursStudent ? 'you' : 'they';
  // A mix ("material: a rook for a piece and a pawn") is what they HAVE; a
  // plain lead is what they are UP.
  const what = words.startsWith('material: ') ? `${who} have ${words.slice('material: '.length)}` : words === 'material' ? `${who} are ahead in material` : `${who} are ${words} up`;
  return rotateStem([
    `The best line, ${line}, leaves ${what.replace(/^you are/, 'you').replace(/^they are/, 'them').replace(/^(you|they) have/, (m) => (m.startsWith('you') ? 'you with' : 'them with'))}.`,
    `After the best line, ${line}, ${what}.`,
  ], k);
}

/** A LINE THAT GOES DRY (`evalWords.lineGoesDry`). `first`: who plays the
 *  line's first move, from the student's seat; `fenStart`: the board it
 *  starts on. */
export function renderLineGoesDry(v: { sans: readonly string[]; first: LineSeat; fenStart: string }): string {
  const line = lineShape(v.sans, v.first, v.fenStart, null);
  const k = stemKeyOf(`${v.fenStart}|${v.sans.join(',')}|dry`);
  return rotateStem([
    `After ${line}, the trades leave a dry, level position: the material is even and the engine sees no edge for either side.`,
    `Once ${line}, pieces are off, the material is even and the engine calls it dead level: a dry position.`,
  ], k);
}

/** WHAT A CAPTURE'S TRADES HAND OVER (`evalWords.moveTradesLeave`). Each
 *  gift comes with whether it goes to the student; `edgeEnd`, from the
 *  student's side, in points (within a pawn of level). */
export function renderMoveTradesLeave(v: { sans: readonly string[]; first: LineSeat; fenStart: string; edgeEnd: number; gifts: ReadonlyArray<{ kind: 'bishop-pair' | 'half-open-file' | 'doubled-isolated'; mine: boolean; file?: string; rook?: string }> }): string {
  const line = lineShape(v.sans, v.first, v.fenStart, null);
  const material = v.edgeEnd === 0 ? 'the material is level' : v.edgeEnd > 0 ? 'you are a pawn up' : 'they are a pawn up';
  const say = (g: (typeof v.gifts)[number]): string => g.kind === 'bishop-pair'
    ? `${g.mine ? 'you get' : 'they get'} the bishop pair`
    : g.kind === 'doubled-isolated' ? `${g.mine ? 'your' : 'their'} ${g.file}-pawns are doubled and isolated, a damaged pawn structure`
    : `${g.mine ? 'your' : 'their'} rook on ${g.rook} gets the half-open ${g.file}-file`;
  const gifts = andList(v.gifts.map(say));
  return rotateStem([
    `After ${line}, ${material}, but ${gifts}.`,
    `${openSentence(line)}: ${material}, and the trades leave more than the count shows: ${gifts}.`,
  ], stemKeyOf(`${v.fenStart}|${v.sans.join(',')}|gifts`));
}

/** TWO PIECES ON ONE LINE (`pinPressure.findPinLines`). `mine`: the pieces
 *  on the line are the student's. Pieces come as their words ("rook"). */
export function renderPinLine(v: { mine: boolean; front: { square: string; piece: string }; back: { square: string; piece: string }; shape: 'diagonal' | 'straight'; slider: string }): string {
  const same = v.front.piece === v.back.piece;
  const pieces = same ? `${v.mine ? 'Your' : 'Their'} ${v.front.piece}s on ${v.front.square} and ${v.back.square}` : `${v.mine ? 'Your' : 'Their'} ${v.front.piece} on ${v.front.square} and ${v.back.piece} on ${v.back.square}`;
  const line = v.shape === 'diagonal' ? 'one diagonal' : v.front.square[0] === v.back.square[0] ? 'one file' : 'one rank';
  return v.mine
    ? `${pieces} stand on ${line}: ${withArticle(v.slider)} of theirs landing on it would pin the ${v.front.piece} to the ${v.back.piece}. Watch for it.`
    : `${pieces} stand on ${line}: ${withArticle(v.slider)} of yours landing on it would pin the ${v.front.piece} to the ${v.back.piece}. Look for the pin.`;
}

/** A PIECE SHORT OF SQUARES (`queenNet.pieceCornered`). Pieces as words. */
export function renderPieceCornered(v: { mine: boolean; square: string; piece: string; hitter: string; hitterPiece: string; safe: readonly string[] }): string {
  const own = v.mine ? 'Your' : 'Their';
  const hitBy = `${v.mine ? 'their' : 'your'} ${v.hitterPiece} on ${v.hitter}`;
  const squares = v.safe.length === 1 ? `only one safe square, ${v.safe[0]}` : `only two safe squares, ${andList([...v.safe])}`;
  return rotateStem([
    `${own} ${v.piece} on ${v.square} is hit by ${hitBy} and has ${squares}. Take in both facts before you choose a move.`,
    `Two facts about ${v.mine ? 'your' : 'their'} ${v.piece} on ${v.square}: ${hitBy} hits it, and it has ${squares}.`,
  ], stemKeyOf(`${v.square}|${v.safe.join('')}|cornered`));
}

/** A long think by this move reads as leaving the book. */
const OUT_OF_BOOK_MOVE = 12;

/** THE CLOCK AND THE OPPONENT (`clockReads`), from the student's seat. */
export function renderClockRead(r: ClockRead): string {
  const t = (sec: number): string => (sec >= 120 ? `${Math.round(sec / 60)} minutes` : `${sec} seconds`);
  // a clock as it reads on the board, minutes:seconds (two clocks side by side must not round to the same words)
  const clk = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  switch (r.kind) {
    case 'clock-low': return r.mine
      ? rotateStem([
        `You are low on the clock, ${t(r.leftSec)} left: pick the simplest safe move and play fast. Once the idea is clear, commit.`,
        `You are low on the clock, ${t(r.leftSec)} left against their ${t(r.otherSec)}: play quickly and keep it simple, so you don't lose on time.`,
      ], stemKeyOf(`clock-low|mine|${r.leftSec}`))
      : rotateStem([
        `They are down to ${t(r.leftSec)} on their clock against your ${t(r.otherSec)}: keep the position complicated and make them find moves.`,
        `They are down to ${t(r.leftSec)} on their clock, you have ${t(r.otherSec)}: set them problems and let the clock work for you.`,
      ], stemKeyOf(`clock-low|theirs|${r.leftSec}`));
    case 'clock-they-fast': return rotateStem([
      `They play fast: about ${t(r.theirAvgSec)} a move to your ${t(r.yourAvgSec)}, and you have ${t(r.yourLeftSec)} left to their ${t(r.theirLeftSec)}. Speed up so you don't fall behind on the clock.`,
      `They play fast, about ${t(r.theirAvgSec)} a move against your ${t(r.yourAvgSec)}: you are down to ${t(r.yourLeftSec)} while they keep ${t(r.theirLeftSec)}. Speed up a little before the clock becomes the problem.`,
    ], stemKeyOf(`clock-fast|${r.yourLeftSec}|${r.theirLeftSec}`));
    case 'clock-both-burning': return `Both of you are spending lots of time: by move ${r.move} White has ${t(r.whiteSec)} and Black ${t(r.blackSec)} of the ${t(r.baseSec)}. This may end in a time scramble: once the idea is clear, commit to the move.`;
    case 'clock-they-burned': {
      const spent = r.over === 2 ? `They are burning their clock, ${t(r.spentSec)} over their last two moves,` : `They spent ${t(r.spentSec)} on that move,`;
      if (r.move <= OUT_OF_BOOK_MOVE) return rotateStem([
        `${spent} and a long think this early usually means they are out of their preparation.`,
        `${spent} ${t(r.theirLeftSec)} left: this early, that is a sign they are out of their preparation.`,
      ], stemKeyOf(`clock-burn|${r.move}|${r.spentSec}`));
      return rotateStem([
        `${spent} and have ${t(r.theirLeftSec)} left to your ${t(r.yourLeftSec)}. Long thinks mean they are struggling to find moves, and making them burn the clock is a gain in itself.`,
        `${spent} ${t(r.theirLeftSec)} left to your ${t(r.yourLeftSec)}: long thinks like that are a sign they are struggling, and making them burn the clock is a gain in itself.`,
      ], stemKeyOf(`clock-burn|${r.move}|${r.spentSec}`));
    }
    case 'clock-long-game': return rotateStem([
      `You still have ${t(r.yourLeftSec)} of your ${t(r.baseSec)}: there is time to think the consequences through here, which a three-minute game would not give you.`,
      `With ${t(r.yourLeftSec)} of your ${t(r.baseSec)} left, this game gives you time to think the consequences through. Use it on a move like this, unlike in blitz.`,
    ], stemKeyOf(`clock-long|${r.yourLeftSec}`));
    case 'clock-instant': return r.behindSec >= 60
      ? `They answered at once, and you are ${t(r.behindSec)} behind on the clock: they play fast, so speed up so you don't fall behind.`
      : `They answered at once, in ${t(r.spentSec)}: an instant reply here usually means they know the line.`;
    case 'clock-fast-short': return `They are short of time, ${t(r.theirLeftSec)} left, and moving fast, their last moves taking about ${t(r.theirAvgSec)}: fast moves under time pressure are where slips come from. Keep asking questions.`;
    case 'rating-gap': return `They are rated ${r.theirs - r.yours} points above you: against a much stronger opponent, play your real main repertoire, the lines you know, not a sideline.`;
    // ── games 21–25 (gaps-r5-lessons) ──
    case 'clock-behind': return rotateStem([
      `You have ${clk(r.yourLeftSec)} to their ${clk(r.theirLeftSec)}, well behind on the clock: from here keep the moves quick and simple, and keep some time in hand.`,
      `Behind on the clock, ${clk(r.yourLeftSec)} against ${clk(r.theirLeftSec)}: decide fast here, keep the moves simple, and save time for later.`,
    ], stemKeyOf(`behind|${r.yourLeftSec}|${r.theirLeftSec}`));
    case 'clock-they-short': return rotateStem([
      `They are down to ${clk(r.theirLeftSec)} against your ${clk(r.yourLeftSec)}: at this rate they may run out of time, so keep giving them problems to solve.`,
      `Their clock is getting short, ${clk(r.theirLeftSec)} to your ${clk(r.yourLeftSec)}: they could run out of time, and every hard question you set costs them more of it.`,
    ], stemKeyOf(`short|${r.theirLeftSec}|${r.yourLeftSec}`));
    case 'game-frame': {
      const tc = `${Math.round(r.baseSec / 60)}+${r.incSec}`;
      const each = `${t(r.baseSec)} each${r.incSec ? ` and ${r.incSec} seconds added a move` : ', no increment'}`;
      const gap = r.theirs != null && r.yours != null ? r.theirs - r.yours : null;
      const who = r.theirs == null ? '' : gap != null && gap >= 150 ? ` against a player rated ${r.theirs}` : gap != null && Math.abs(gap) < 50 ? ` against a player rated ${r.theirs}, close to your rating` : gap != null ? ` against a player rated ${r.theirs}, ${Math.abs(gap)} points ${gap > 0 ? 'above' : 'below'} you` : ` against a player rated ${r.theirs}`;
      return rotateStem([
        `${openSentence(withArticle(tc))} game, ${each},${who}: know the clock and the opponent before the first move.`,
        `This one is ${tc}: ${each}.${who ? ` The opponent is${who.replace(/^ against/, '')}.` : ''}`,
      ], stemKeyOf(`frame|${tc}|${r.theirs}`));
    }
  }
}

/** NO MATE YET (`noMateYet`). `mine`: the attacker is the student. Moves come marked. */
export function renderNoMateYet(v: { mine: boolean; king: string; checks: readonly string[] }): string {
  const checks = andList(v.checks);
  return v.mine
    ? `There is no mate yet against their king on ${v.king}: ${checks} all have answers. Bring another piece before going for it.`
    : rotateStem([
      `It looks dangerous, but there is no immediate mate against your king on ${v.king}: their checks — ${checks} — all have answers.`,
      `No mate in one for them: ${checks} each leave your king on ${v.king} a way out.`,
    ], stemKeyOf(`${v.king}|${checks}`));
}

/** THE QUEEN NEARLY TRAPPED (`queenNet.queenCornered`). `mine`: the student's queen. */
export function renderQueenCornered(v: { mine: boolean; queen: string; hitter: string; hitterPiece: string; safe: readonly string[] }): string {
  const Q = v.mine ? 'Your' : 'Their';
  const hit = `${SQ_PIECE[v.hitterPiece] ?? 'piece'} on ${v.hitter}`;
  const left = v.safe.length === 0 ? 'and it has no safe square left' : `and it has only ${andList(v.safe)} to go to`;
  return rotateStem([
    `${Q} queen on ${v.queen} is nearly trapped: the ${hit} hits it, ${left}.`,
    `${Q} queen on ${v.queen} is running out of room — attacked by the ${hit}, ${left}.`,
  ], stemKeyOf(`${v.queen}|${v.safe.join('')}`));
}

/** THE UNCONTESTED BISHOP (`uncontestedBishop`). `mine`: the student's bishop. */
export function renderUncontestedBishop(v: { mine: boolean; bishop: string; colour: 'light' | 'dark'; reach: number }): string {
  const own = v.mine ? 'Your' : 'Their';
  const other = v.mine ? 'they have' : 'you have';
  return rotateStem([
    `${own} bishop on ${v.bishop} is uncontested: ${other} no ${v.colour}-squared bishop to trade it off, and it sweeps long, open diagonals.`,
    `${own} bishop on ${v.bishop} has no rival — ${other} no ${v.colour}-squared bishop — and from there it sweeps long, open diagonals.`,
  ], stemKeyOf(`${v.bishop}|${v.reach}`));
}

/** KING AND QUEEN ON ONE LINE (`principleTriggers.kingQueenLine`). `mine`: the student's. */
export function renderKingQueenLine(v: { mine: boolean; king: string; queen: string; line: 'file' | 'rank' | 'diagonal'; between: readonly string[] }): string {
  const own = v.mine ? 'Your' : 'Their';
  const gap = v.between.length === 0 ? 'with nothing between them' : `with only the piece on ${v.between[0]} between them`;
  return rotateStem([
    `${own} king on ${v.king} and queen on ${v.queen} stand on one ${v.line}, ${gap}. King and queen on one line is always a tactical danger: a pin or a skewer along it.`,
    `Watch the ${v.line} from ${v.king} to ${v.queen}: ${v.mine ? 'your' : 'their'} king and queen share it, ${gap} — the shape pins and skewers are made of.`,
  ], stemKeyOf(`${v.king}|${v.queen}`));
}

/** FINISH DEVELOPING WHEN AHEAD (`principleTriggers.developWhenAhead`). `mine`: the student's side. */
export function renderDevelopWhenAhead(v: { mine: boolean; lead: number; home: readonly string[]; homeTypes: readonly string[] }): string {
  const up = v.lead >= 9 ? 'a queen' : v.lead >= 5 ? 'a rook' : 'a piece';
  const at = andList(v.home.map((s, i) => `${SQ_PIECE[v.homeTypes[i]] ?? 'piece'} on ${s}`));
  return v.mine
    ? `You are ${up} up, but your ${at} have not moved: finish developing before anything else — an extra piece only counts once it plays.`
    : `They are ${up} up, but their ${at} are still at home: the extra material only counts once they develop, and that gives you time.`;
}

/** THE MINOR GUARDED ONLY BY THE QUEEN (`principleTriggers.queenGuardsMinor`).
 *  `mine`: the student's minor. */
export function renderQueenGuardsMinor(v: { mine: boolean; minor: string; minorPiece: string; queen: string; attackers: readonly string[] }): string {
  const own = v.mine ? 'Your' : 'Their';
  const name = SQ_PIECE[v.minorPiece] ?? 'piece';
  return rotateStem([
    `${own} ${name} on ${v.minor} is attacked and guarded only by the queen on ${v.queen}. A queen guarding a minor piece invites tactics: hit the queen, or the ${name}, and one of the jobs fails.`,
    `The ${name} on ${v.minor} leans on the queen on ${v.queen} alone — a loose arrangement that tactics feed on.`,
  ], stemKeyOf(`${v.minor}|${v.queen}`));
}

/** TWO BISHOPS AGAINST TWO KNIGHTS ON AN OPEN BOARD (`principleTriggers.bishopsVsKnights`).
 *  `mine`: the bishops are the student's. */
export function renderBishopsVsKnights(v: { mine: boolean; centrePawns: number }): string {
  const open = v.centrePawns === 0 ? 'no pawns left on the d- and e-files' : `only ${countWord(v.centrePawns)} pawn${v.centrePawns === 1 ? '' : 's'} left in the centre`;
  return v.mine
    ? `Your two bishops against their two knights, with ${open}: on an open board the knights usually suffer — open it further and use the long diagonals.`
    : `Their two bishops against your two knights, with ${open}: on an open board the knights usually suffer — keep it closed and find your knights fixed squares.`;
}

/** ROOK AGAINST TWO MINORS (`principleTriggers.rookVsMinors`). `mine`: the rook is the student's. */
export function renderRookVsMinors(v: { mine: boolean; phase: 'middlegame' | 'ending' }): string {
  const rook = v.mine ? 'your rook' : 'their rook';
  const minors = v.mine ? 'their two minor pieces' : 'your two minor pieces';
  return v.phase === 'middlegame'
    ? `Counting points, ${rook} against ${minors} looks close, but in the middlegame two pieces usually beat a rook: they work together and make threats the rook cannot meet alone.`
    : `With little else left, ${rook} gets stronger against ${minors}: it goes after the pawns, and the minors struggle to guard them all.`;
}

/** THE PAWN THAT TAKES A SQUARE FROM THE KING (`pawnShutsKing`). `mine`: the
 *  student's pawn moved. The move comes marked (Black's with the ellipsis). */
export function renderPawnShutsKing(v: { mine: boolean; names: boolean; san: string; king: string; squares: readonly string[] }): string {
  const sq = andList(v.squares);
  if (v.mine) {
    const subj = v.names ? v.san : 'Your pawn move';
    return rotateStem([
      `${subj} also takes ${sq} from their king on ${v.king}.`,
      `${subj} keeps their king off ${sq}: the pawn guards it now.`,
    ], stemKeyOf(`${v.san}|${sq}`));
  }
  return `Their ${v.san} takes ${sq} from your king on ${v.king}: it cannot step there now.`;
}

/** THE PAWN MOVE THAT GIVES A BISHOP A RETREAT (`retreatMade`). `mine`: the
 *  student's move. Moves come marked (Black's with the ellipsis). */
export function renderRetreatMade(v: { mine: boolean; san: string; bishop: string; retreat: string; chasers: readonly string[] }): string {
  const chase = orList(v.chasers);
  if (v.mine) {
    return rotateStem([
      `${v.san} gives your bishop on ${v.bishop} a way back to ${v.retreat}: if they chase it with ${chase}, it steps back and stays on its diagonal.`,
      `${v.san} makes room on ${v.retreat}, so your bishop on ${v.bishop} has a retreat when ${chase} hits it.`,
    ], stemKeyOf(`${v.san}|${v.bishop}`));
  }
  return `Their ${v.san} gives their bishop on ${v.bishop} a way back to ${v.retreat} if you chase it with ${chase}.`;
}

/** THE CHECK THAT BUYS TIME (`repeatForTime`): winning, a check that loses
 *  nothing and goes back with check. `mine`: the student has it. Moves come
 *  marked (Black's with the ellipsis). */
export function renderRepeatForTime(v: { mine: boolean; check: string; back: string }): string {
  return v.mine
    ? rotateStem([
      `You can play ${v.check} and come back with ${v.back} once to gain time on the clock, but you are winning: do not settle for a draw.`,
      `${v.check} costs nothing: after any reply ${v.back} comes back with check, so it buys clock time — then find the win.`,
    ], stemKeyOf(`${v.check}|${v.back}`))
    : `They can play ${v.check} and come back with ${v.back} to gain time on the clock. They are winning, so expect them to play on after it.`;
}

/** THE PAWN THAT HOLDS A HOME PAWN BY EN PASSANT (`passantHold`). `mine`: the
 *  student pushed. Moves come marked (Black's with the ellipsis). */
export function renderPassantHold(v: { mine: boolean; san: string; held: string; step: string; double: string; capture: string }): string {
  if (v.mine) {
    return rotateStem([
      `${v.san} holds their pawn on ${v.held}: ${v.step} runs into your pawn, and ${v.double} is met by ${v.capture} en passant.`,
      `After ${v.san} their ${v.held} pawn cannot get going: a single step is taken, and the double step to ${v.double} is taken en passant with ${v.capture}.`,
    ], stemKeyOf(`${v.san}|${v.held}`));
  }
  return `Their ${v.san} holds your pawn on ${v.held}: ${v.step} runs into it, and ${v.double} is met by ${v.capture} en passant.`;
}

/** MEET THEIR QUEEN WITH YOURS (`queenMeetsQueen`). `mine`: the student's
 *  queen answers. `unit`: "pawn on b7". Moves come marked (Black's with the
 *  ellipsis). */
export function renderQueenMeetsQueen(v: { mine: boolean; raid: string; unit: string; answer: string }): string {
  if (v.mine) {
    return rotateStem([
      `Their ${v.raid} hits your ${v.unit}, but it is no danger: ${v.answer} guards it and offers the queen trade.`,
      `Their ${v.raid} goes after your ${v.unit}. Meet the queen with yours: ${v.answer} covers it and faces their queen.`,
    ], stemKeyOf(`${v.raid}|${v.answer}`));
  }
  return `Your ${v.raid} hits their ${v.unit}, but they have ${v.answer}: it guards it and offers the queen trade.`;
}

/** TIED BOTH WAYS (`mutualTie`). `mine`: the student's pawn and rook. */
export function renderMutualTie(v: { mine: boolean; pawn: string; rook: string; queen: string }): string {
  return v.mine
    ? rotateStem([
      `Your rook on ${v.rook} is tied to the pawn on ${v.pawn}, but their queen on ${v.queen} is just as tied to attacking it: the moment it leaves, your rook is free.`,
      `The pawn on ${v.pawn} ties your rook on ${v.rook} down, and it ties their queen on ${v.queen} down too — neither can leave without letting the other go.`,
    ], stemKeyOf(`${v.pawn}|${v.queen}`))
    : `Their rook on ${v.rook} is tied to the pawn on ${v.pawn}, but your queen on ${v.queen} is just as tied to attacking it: the moment it leaves, their rook is free.`;
}

/** THE WING PUSH YOUR PAWN NOW MEETS (`pushStopped`). `mine`: the student's
 *  pawn moved. Moves come marked (Black's with the ellipsis). */
export function renderPushStopped(v: { mine: boolean; san: string; push: string; trades: boolean }): string {
  const whose = v.mine ? 'their' : 'your';
  const tail = v.trades
    ? `now ${v.push} only trades pawns, so it is hard to arrange`
    : `now a pawn pushed to ${v.push} is simply taken`;
  return v.mine
    ? rotateStem([
      `${v.san} stops ${whose} ${v.push}: ${tail}.`,
      `${v.san} takes ${v.push} away from them: ${tail}.`,
    ], stemKeyOf(`${v.san}|${v.push}`))
    : `Their ${v.san} stops your ${v.push}: ${tail}.`;
}

/** LINKED FACTS (`factLinks.ts`): the lead fact, then its support, each its
 *  own sentence (one idea a sentence), said together as one idea. */
export function renderLinked(lead: string, support: string): string {
  const a = lead.trim(); const b = support.trim();
  if (!b) return a;
  if (!a) return b;
  return `${/[.!?]$/.test(a) ? a : `${a}.`} ${b}`;
}

/** THE SACRIFICE AND THE QUEEN TRADE (`compensation`, his "trading queens
 *  would be bad for White, who has sacrificed material"): the side down
 *  material, paid by the attack, wants the queens on. `who`: the side with the
 *  compensation, from the student's seat. */
export function renderCompQueens(v: { who: 'you' | 'they'; kept: { trade: readonly string[]; comp: number; first: LineSeat; fen: string } | null }): string {
  if (v.kept) {
    // THE ATTACK OUTLIVES THE QUEENS (bc8, Lkxw7bVvnHs#64): the engine's own
    // line trades them and the compensated side stays better.
    const line = lineShape(v.kept.trade, v.kept.first, v.kept.fen, null);
    return v.who === 'you'
      ? rotateStem([
        `Even with the queens off (${line} in the engine's line) your play goes on: the missing material still does not count yet.`,
        `Don't rule out a queen trade: after ${line} the engine still has you better, so the queens are not what your attack lives on.`,
      ], stemKeyOf(`comp-queens-kept|you|${line}`))
      : rotateStem([
        `Even with the queens off (${line} in the engine's line) their play goes on: your extra material still does not count yet.`,
        `A queen trade does not end their attack here: after ${line} the engine still has them better.`,
      ], stemKeyOf(`comp-queens-kept|they|${line}`));
  }
  return v.who === 'you'
    ? rotateStem([
      'Keep the queens on: trading them would end the attack, and then only your missing material counts.',
      'A queen trade would be bad for you here: the attack is what pays for the material, and it needs the queens.',
    ], stemKeyOf('comp-queens|you'))
    : rotateStem([
      'A queen trade would be bad for them: their attack is what pays for the material, and without queens your extra material starts to count.',
      'Trading queens suits you: it takes the sting out of their attack, and then the material they gave up is simply gone.',
    ], stemKeyOf('comp-queens|they'));
}

/** THE KING TAKES BACK THE QUEEN (`keepQueens.kingTakesBack`). `mine`: the
 *  king is the student's. `line`: the moves to the recapture, marked. */
export function renderKingTakesBack(v: { mine: boolean; square: string; line: string }): string {
  return v.mine
    ? rotateStem([
      `After ${v.line}, your king takes back on ${v.square} and can no longer castle, but with the queens off a king in the middle is no target: there is no mate to fear.`,
      `${openSentence(v.line)} pulls your king to ${v.square} and costs you castling. That is fine: with both queens gone, nothing can mate it there.`,
    ], stemKeyOf(`king-takes-back|${v.square}|${v.line}`))
    : rotateStem([
      `After ${v.line}, their king takes back on ${v.square} and loses castling, but with the queens off it is in no danger there.`,
      `${openSentence(v.line)} drags their king to ${v.square}, yet with both queens gone that costs them little: no mate is coming.`,
    ], stemKeyOf(`king-takes-back|${v.square}|${v.line}|theirs`));
}

/** THE GUARD OF AN ENTRY SQUARE (`entryGuard`). `mine`: the rook or queen
 *  waiting to come in is the student's. Pieces as words, the move marked. */
export function renderEntryGuard(v: { mine: boolean; guard: string; guardSq: string; piece: string; to: string; san: string; target: string; targetSq: string }): string {
  return v.mine
    ? rotateStem([
      `Their ${v.guard} on ${v.guardSq} is all that keeps your ${v.piece} off ${v.to}: once it moves, ${v.san} hits their ${v.target} on ${v.targetSq}.`,
      `Watch their ${v.guard} on ${v.guardSq}: it alone guards ${v.to}. The moment it leaves, ${v.san} comes in against their ${v.target} on ${v.targetSq}.`,
    ], stemKeyOf(`entry-guard|${v.guardSq}|${v.to}`))
    : rotateStem([
      `Your ${v.guard} on ${v.guardSq} is all that keeps their ${v.piece} off ${v.to}: if it moves, ${v.san} hits your ${v.target} on ${v.targetSq}.`,
      `Keep your ${v.guard} on ${v.guardSq} where it is: it alone guards ${v.to}, and once it leaves, ${v.san} comes in against your ${v.target} on ${v.targetSq}.`,
    ], stemKeyOf(`entry-guard|${v.guardSq}|${v.to}|theirs`));
}

/** THE PIECE TIED TO A BLOCK (`lineBlocker`, mirror PmStO-m1Eu4 #53).
 *  `mine`: the slider looking through is the student's. */
export function renderLineBlocker(v: { mine: boolean; blocker: string; blockerSq: string; slider: string; sliderSq: string; target: string; targetSq: string }): string {
  return v.mine
    ? `Their ${v.blocker} on ${v.blockerSq} is tied there: it stands between your ${v.slider} on ${v.sliderSq} and their ${v.target} on ${v.targetSq}, which can be won once it moves.`
    : `Your ${v.blocker} on ${v.blockerSq} is tied there: it stands between their ${v.slider} on ${v.sliderSq} and your ${v.target} on ${v.targetSq}, which they can win once it moves.`;
}

/** THE GUARD THAT HOLDS A KING OFF (`kingHeldOff`). `mine`: the piece held is
 *  the student's. */
export function renderKingHeldOff(v: { mine: boolean; unit: string; unitSq: string; guard: string; guardSq: string; king: string }): string {
  return v.mine
    ? `Your ${v.guard} on ${v.guardSq} is the only guard of your ${v.unit} on ${v.unitSq}, which their king on ${v.king} hits: the ${v.guard} has to stay, or the king takes the ${v.unit}.`
    : `Their ${v.guard} on ${v.guardSq} is the only guard of their ${v.unit} on ${v.unitSq}, which your king on ${v.king} hits: drive the ${v.guard} away and your king takes the ${v.unit}.`;
}

/** THE QUEEN TRADE AND THE EXPOSED KING (`keepQueens`). `mine`: the exposed
 *  king is the student's. `trade`: the trading move, marked, or null when it
 *  may not be named. */
export function renderKeepQueens(v: { mine: boolean; king: string; trade: string | null }): string {
  const offer = v.trade ? ` ${v.trade} is on the board.` : '';
  // A king on the b- or g-file is on the wing, not "in the middle" and not
  // "never castled": it is said as a king that has lost its pawn cover.
  if ('bg'.includes(v.king[0])) {
    return v.mine
      ? rotateStem([
        `Trading queens helps you: your king on ${v.king} has lost most of its pawn cover, and with the queens off it is no longer a target.${offer}`,
        `With your king on ${v.king} short of pawn cover, the queen trade is your friend: it takes their best attacker off the board.${offer}`,
      ], stemKeyOf(`${v.king}|mine`))
      : rotateStem([
        `Keep the queens on: their king on ${v.king} has lost most of its pawn cover, and your queen is your best attacker. An ending may be good too, but go for the king.${offer ? ' Do not rush into the trade.' : ''}`,
        `Their king on ${v.king} is short of pawn cover. Do not trade queens now: the attack on it needs your queen.`,
      ], stemKeyOf(`${v.king}|theirs`));
  }
  return v.mine
    ? rotateStem([
      `Trading queens helps you: your king on ${v.king} is out in the middle, and with the queens off it is no longer a target.${offer}`,
      `With your king on ${v.king} still in the middle, the queen trade is your friend: it takes their best attacker off the board.${offer}`,
    ], stemKeyOf(`${v.king}|mine`))
    : rotateStem([
      `Keep the queens on: their king on ${v.king} is stuck in the middle, and your queen is your best attacker. An ending may be good too, but go for the king.${offer ? ' Do not rush into the trade.' : ''}`,
      `Their king on ${v.king} never got castled. Do not trade queens now: the attack on it needs your queen.`,
    ], stemKeyOf(`${v.king}|theirs`));
}

/** STEP THE BISHOP WHERE THE KNIGHT CANNOT TAKE IT (`keepTheBishop`). `mine`:
 *  the bishop is the student's. Moves come marked (Black's with the
 *  ellipsis). */
export function renderKeepTheBishop(v: { mine: boolean; kick: string; bishop: string; keep: readonly string[]; traded: readonly string[] }): string {
  const keep = orList(v.keep);
  const traded = orList(v.traded);
  return v.mine
    ? rotateStem([
      `Their ${v.kick} hits your bishop on ${v.bishop}. Keep the bishop: on ${keep} the knight cannot take it, while on ${traded} it trades itself for your bishop.`,
      `After ${v.kick}, step your bishop on ${v.bishop} to ${keep}, out of the knight's reach — ${traded} lets the knight take it.`,
    ], stemKeyOf(`${v.kick}|${v.bishop}`))
    : `Your ${v.kick} hits their bishop on ${v.bishop}: on ${traded} your knight can take it, so expect it to go to ${keep}.`;
}

/** THE BETTER KNIGHT IN A KNIGHT ENDING (`knightVsKnight`). `mine`: the
 *  better knight is the student's. No counts said. */
export function renderKnightVsKnight(v: { mine: boolean; good: string; bad: string; badSquares: number }): string {
  const nowhere = v.badSquares === 0 ? 'nowhere safe to go' : 'almost nowhere safe to go';
  return v.mine
    ? rotateStem([
      `In this knight ending your knight on ${v.good} is far better than theirs: their knight on ${v.bad} has ${nowhere}.`,
      `Your knight on ${v.good} has squares everywhere, while theirs on ${v.bad} has ${nowhere}. In a knight ending that is a real edge.`,
    ], stemKeyOf(`${v.good}|${v.bad}`))
    : `In this knight ending their knight on ${v.good} is far better than yours: your knight on ${v.bad} has ${nowhere}.`;
}

/** A slider behind its own piece aimed at their king or a piece (`xraysBy`). */
export function renderXray(x: XrayRead, student: 'w' | 'b'): string {
  const target = x.target.piece === 'k' ? 'gives a discovered check' : `hits ${unitWords(x.target, student)}`;
  return closeSentence(`${openSentence(unitWords(x.slider, student))} lines up on ${x.target.piece === 'k' ? `${x.target.color === student ? 'your' : 'their'} king` : unitWords(x.target, student)} behind ${unitWords(x.mask, student)}: when the ${STRIKE_PIECE[x.mask.piece]} moves, the ${STRIKE_PIECE[x.slider.piece]} ${target}`);
}

/** A capture a guard makes work (`guardedCapture`). */
export function renderGuardedCapture(g: GuardedCaptureRead, student: 'w' | 'b'): string {
  const mv = `${g.mover === 'b' ? '…' : ''}${g.san}`;
  const guard = g.guards[0];
  const king = g.deterred.find((u) => u.piece === 'k');
  const odd = g.deterred.find((u) => u.piece !== g.capturer.piece);
  const why = king
    ? `${king.color === student ? 'your' : 'their'} king cannot take back on ${g.taken.square}`
    : !odd
      ? `taking back with the ${STRIKE_PIECE[g.deterred[0].piece]} only trades, and the ${STRIKE_PIECE[g.taken.piece]} stays won`
      : `taking back with the ${STRIKE_PIECE[odd.piece]} would lose it`;
  return closeSentence(`${mv} works because the ${STRIKE_PIECE[guard.piece]} on ${guard.square} guards ${g.taken.square}: ${why}`);
}

/** What a move does to the take-back trick (`dropsShifted`). */
export function renderDropShift(x: DropShift, student: 'w' | 'b'): string[] {
  const mv = `${x.mover === 'b' ? '…' : ''}${x.san}`;
  const out: string[] = [];
  for (const d of x.made) {
    const own = d.mover === 'w' ? '' : '…';
    const oth = d.mover === 'w' ? '…' : '';
    // What the move did: took the piece's last guard, or (the piece already
    // loose) gave the lever its target. And what the lever does: wins the
    // piece, or — when the pawn it hits can step past — wins it only if they
    // defend with the pawn (the line said as an "if", never as a win).
    const unit = unitWords(d.lost, student);
    const line = (it: string): string => `if ${oth}${d.defence}, ${own}${d.capture}, and taking back with ${oth}${d.takeBack} leaves ${it} to ${own}${d.drop}`;
    const text = d.wasLoose
      ? (d.escapes ? `${mv} gives ${own}${d.lever} a target: ${line(unit)}` : `${mv} gives ${own}${d.lever} a target, and ${own}${d.lever} wins ${unit}: ${line('it')}`)
      : (d.escapes ? `${mv} leaves ${unit} without a guard: ${line('it')}` : `${mv} leaves ${unit} without a guard, so ${own}${d.lever} wins it: ${line('it')}`);
    out.push(closeSentence(text));
  }
  for (const d of x.closed) {
    const own = d.mover === 'w' ? '' : '…';
    const oth = d.mover === 'w' ? '…' : '';
    const by = d.guard ? `${d.guard.color === student ? 'your' : 'their'} ${STRIKE_PIECE[d.guard.piece]} on ${d.guard.square} guards ${unitWords(d.lost, student)}` : `${unitWords(d.lost, student)} is guarded`;
    out.push(closeSentence(`After ${mv}, ${by}, so ${own}${d.lever} no longer wins it: after ${oth}${d.defence} ${own}${d.capture} ${oth}${d.takeBack}, ${own}${d.drop} is taken back`));
  }
  return out;
}

/** A check that only looks like a fork (`forkAnswered`). */
export function renderForkAnswered(f: ForkAnswered, student: 'w' | 'b'): string {
  const mv = `${f.mover === 'b' ? '…' : ''}${f.san}`;
  const ck = `${f.mover === 'b' ? '' : '…'}${f.check}`;
  const rp = `${f.mover === 'b' ? '…' : ''}${f.reply}`;
  return closeSentence(`${mv} does not hang ${unitWords(f.piece, student)}: ${ck} hits it with check, but ${rp} answers the check and keeps the ${STRIKE_PIECE[f.piece.piece]} safe`);
}

/** The shot a move stops (`shotsStopped`). */
export function renderShotStopped(x: ShotStopped, student: 'w' | 'b'): string {
  const mv = `${x.mover === 'b' ? '…' : ''}${x.san}`;
  const shot = `${x.mover === 'b' ? '' : '…'}${x.shot}`;
  const t = x.targets.map((u) => unitWords(u, student));
  const what = x.kind === 'pin' ? `which would pin ${t[0]} to ${x.behind ? unitWords(x.behind, student) : 'what stands behind it'}`
    : x.kind === 'fork' ? `which would fork ${andList(t)}`
    : `which would take ${t[0]}`;
  const how = x.how === 'gone' ? `${shot} is no longer possible`
    : x.how === 'moved' ? `the ${STRIKE_PIECE[(x.targets.find((u) => u.piece !== 'k') ?? x.targets[0]).piece]} has stepped away`
    : x.how === 'covered' ? `${x.by ? `the ${STRIKE_PIECE[x.by.piece]} on ${x.by.square}` : 'a guard'} would take the piece that lands there`
    : `${x.by ? `the ${STRIKE_PIECE[x.by.piece]} on ${x.by.square}` : 'a new guard'} now guards it`;
  return closeSentence(`${mv} stops ${shot}, ${what}: ${how}`);
}

/** A read on a board inside a try's line, said from the board on screen: the
 *  path that reaches it, then the read ("After gxf3 …exd4, if …"). */
export function renderInsideTry(pathSans: readonly string[], text: string): string {
  // Lower-case a leading word ("If", "Two"), never a move ("Nxe5 and Ng5 …").
  const lead = continueSentence(text);
  return `After ${andList(pathSans)}, ${lead}`;
}

/** THE MOVE THE GAME TURNED ON (`gameBreakthrough`), said in review from the
 *  breakthrough move: the file, the wing, what followed. */
export function renderBreakthrough(b: { san: string; file: string; wing: string; side: 'w' | 'b'; then: { kind: 'mate' } | { kind: 'hunt'; checks: number } | { kind: 'material'; points: number } }, student: 'w' | 'b'): string {
  const mine = b.side === student;
  const move = dotted(b.san, b.side);
  const where = b.wing === 'centre' ? `on the ${b.file}-file, in the centre` : `on the ${b.file}-file, on the ${b.wing}`;
  const theirKing = mine ? 'their king' : 'your king';
  const after = b.then.kind === 'mate' ? `from there the game was won, and it ended in mate`
    : b.then.kind === 'hunt' ? `from there the checks came and ${theirKing} fell`
      : `from there ${mine ? 'you' : 'they'} stayed ahead and won ${b.then.points >= 5 ? 'more than a rook' : b.then.points >= 3 ? 'a piece' : 'material'}`;
  return `The breakthrough came ${where}, with ${move}: ${after}.`;
}

// ── Builder 5 (Danya gold 2026-12-08): pin jobs, the pin that comes, the dead
// wing, the sideline's practical frame. Board facts only, worded from the
// student's seat (`mine`: the side the fact favours is the student's).

/** 475QvJRimkI#79: a new pin's strained jobs. */
export function renderPinStrain(t: { mine: boolean; pinner: string; pinnerPiece: string; pinned: string; pinnedPiece: string; behind: string; behindPiece: string; strained: readonly string[] }): string {
  const own = t.mine ? 'Your' : 'Their';
  const them = t.mine ? 'their' : 'your';
  const hitter = t.mine ? 'you' : 'they';
  const back = t.behindPiece === 'k' ? `${them} king on ${t.behind}` : `${them} ${PIECE_WORD[t.behindPiece]} on ${t.behind}`;
  const both = t.strained.length === 1 ? 'it' : t.strained.length === 2 ? 'both' : 'all of them';
  return `${own} ${PIECE_WORD[t.pinnerPiece]} on ${t.pinner} pins ${them} ${PIECE_WORD[t.pinnedPiece]} on ${t.pinned} to ${back}: it can't guard ${andList([...t.strained])}, and ${hitter} hit ${both}.`;
}

/** DqBi8Zt412s#33: a piece pinned to its own king with no legal move.
 *  `mine`: the pinning side is the student's. */
export function renderFrozenPin(t: { mine: boolean; pinner: string; pinnerPiece: string; pinned: string; pinnedPiece: string; king: string }): string {
  return `${t.mine ? 'Their' : 'Your'} ${PIECE_WORD[t.pinnedPiece]} on ${t.pinned} cannot move: ${t.mine ? 'your' : 'their'} ${PIECE_WORD[t.pinnerPiece]} on ${t.pinner} pins it to ${t.mine ? 'their' : 'your'} king on ${t.king}.`;
}

/** 2Mys0GRUgM4#49: once the kicked piece moves, the pin comes. `names`: the
 *  move to come may be named (it is the holder's next move). */
export function renderPinComing(t: { mine: boolean; names: boolean; kicked: string; kickedPiece: string; san: string; movingPiece: string; to: string; pinned: string; pinnedPiece: string; behind: string; behindPiece: string; strained: ReadonlyArray<{ square: string; piece: string }> }): string {
  const them = t.mine ? 'their' : 'your';
  const holder = t.mine ? 'your' : 'their';
  const lost = t.strained.map((s) => `the ${PIECE_WORD[s.piece]} on ${s.square}`);
  const comes = t.names ? `${t.san} is coming` : `${holder} ${PIECE_WORD[t.movingPiece]} can come to ${t.to}`;
  return `Once ${them} ${PIECE_WORD[t.kickedPiece]} on ${t.kicked} moves, ${comes}: it pins ${them} ${PIECE_WORD[t.pinnedPiece]} on ${t.pinned} to the ${PIECE_WORD[t.behindPiece]} on ${t.behind}, and ${andList(lost)} loses that guard.`;
}

/** 475QvJRimkI#117: the dead wing, and where the play is. `mine`: the side to
 *  move (whose targets are named) is the student. */
export function renderDeadWing(t: { mine: boolean; wing: 'queenside' | 'kingside'; kings: ReadonlyArray<{ square: string; mine: boolean }>; action: readonly string[] }): string {
  const king = t.kings.length ? ` even with ${andList(t.kings.map((k) => `${k.mine ? 'your' : 'their'} king on ${k.square}`))} there` : '';
  const zones: string[] = [];
  if (t.action.some((s) => 'de'.includes(s[0]))) zones.push('in the centre');
  const other = t.wing === 'queenside' ? 'kingside' : 'queenside';
  if (t.action.some((s) => (other === 'kingside' ? 'fgh' : 'abc').includes(s[0]))) zones.push(`on the ${other}`);
  return `The ${t.wing} is closed and quiet${king}: every file is blocked, no pawns touch and nothing there is attacked. The play is ${andList(zones)}, where ${t.mine ? 'your' : 'their'} targets are ${andList([...t.action])}.`;
}

/** The quiet wing (`wingWithoutPieces.quietWing`): what really stands there, and the pushes that would open it. */
export function renderQuietWing(t: { wing: 'queenside' | 'kingside'; student: 'w' | 'b'; held: ReadonlyArray<{ square: string; color: 'w' | 'b' }>; pushes: { w: readonly string[]; b: readonly string[] } }): string {
  const other = t.wing === 'queenside' ? 'kingside' : 'queenside';
  const whose = (c: 'w' | 'b'): string => (c === t.student ? 'your' : 'their');
  const fire = t.held.length === 0 ? 'nothing there is attacked'
    : t.held.length === 1 ? `the only unit under fire, ${whose(t.held[0].color)} pawn on ${t.held[0].square}, has a pawn guarding it`
      : `the only units under fire, the pawns on ${andList(t.held.map((h) => h.square))}, each have a pawn guarding them`;
  const named = (c: 'w' | 'b'): string | null => (t.pushes[c].length ? `${orList(t.pushes[c].map((m) => `${c === 'b' ? '…' : ''}${m}`))} for ${c === t.student ? 'you' : 'them'}` : null);
  const pushes = [named(t.student), named(t.student === 'w' ? 'b' : 'w')].filter((x): x is string => !!x);
  const opens = pushes.length ? ` It opens only with a pawn push: ${andList(pushes)}.` : ' No pawn push can open it for now.';
  return `The ${t.wing} is quiet for now: no pawns touch there, and ${fire}. Both kings are on the ${other}, and that is where the play is.${opens}`;
}

/** 475QvJRimkI#83: the sideline's practical frame, once a game. */
export function renderOffMainRoad(t: { mine: boolean; san: string; moveNo: number; pct: number; mainSan: string; games: number }): string {
  const share = t.pct < 1 ? 'under one in a hundred' : `about ${Math.round(t.pct)}%`;
  const who = t.mine ? 'Your' : 'Their';
  const prep = t.mine ? 'their deep preparation runs out about here' : 'your deep preparation runs out about here, and so does theirs';
  return `${who} ${t.san} on move ${t.moveNo} took the game off the main roads (${share} of master games there, where ${t.mainSan} is the main move). By now only ${t.games} master games reach this board: ${prep}.`;
}

// ── THE LESSON A STATE OF THE BOARD TEACHES (Builder A, gaps-r2-lessons) ──────
// `situationLesson` returns the state and its pieces; this writes the lesson.
// Each lesson keeps ONE core phrase in every rotation (the idea itself), and
// rotates the frame around it, keyed on the board.
export function renderSituationLesson(l: import('./situationLesson').SituationLesson, student: 'w' | 'b', boardKey: string): string {
  const k = stemKeyOf(`${boardKey}|${l.id}`);
  const poss = (c: 'w' | 'b'): string => (c === student ? 'your' : 'their');
  const Poss = (c: 'w' | 'b'): string => (c === student ? 'Your' : 'Their');
  const Subj = (c: 'w' | 'b'): string => (c === student ? 'You' : 'They');
  const subjAre = (c: 'w' | 'b'): string => (c === student ? 'You are' : 'They are');
  const named = (c: 'w' | 'b', ps: ReadonlyArray<{ square: string; piece: string }>): string => andList(ps.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`).map((x, i) => (i === 0 ? `${poss(c)} ${x}` : x)));
  switch (l.id) {
    case 'lead-from': {
      const mv = l.leader === 'b' ? `…${l.san}` : l.san;
      return rotateStem([
        `${Poss(l.leader)} extra pawn is the one from ${l.square}: ${mv} took it, and it has not been won back.`,
        `The extra pawn came from ${l.square}, taken with ${mv}, and ${l.leader === student ? 'they have' : 'you have'} not won it back.`,
      ], k);
    }
    case 'pawn-up-simple': {
      const pawns = l.pawns === 1 ? 'a pawn' : `${countWord(l.pawns)} pawns`;
      const tally = `${countWord(l.ownPawns)} pawns against ${countWord(l.theirPawns)}`;
      // gaps-r4 (25w0mYsx_Lk#104): three or more pawns up, the ending itself is won.
      const won = l.pawns >= 3 ? ` ${openSentence(pawns)} up, every ending is won, so there is no need to complicate it.` : '';
      const home = l.undeveloped.length ? ` Finish development first: ${named(l.leader, l.undeveloped)} still ${l.undeveloped.length === 1 ? 'sits' : 'sit'} at home.` : l.pawns >= 3 ? won : ' Trade toward the ending, where the extra pawn counts most.';
      // gaps-r7 (QVw8 #49/#186): winning a pawn is no reason to stop checking.
      const relax = ''; // no board fact rides with it (David 2026-12-17)
      return rotateStem([
        `${subjAre(l.leader)} ${pawns} up, ${tally}, so there is no need for anything fancy.${home}${relax}`,
        `With ${pawns} more (${tally}), ${poss(l.leader)} job is simple play: there is no need for anything fancy.${home}${relax}`,
      ], k);
    }
    case 'far-ahead-convert': {
      const pieces = named(l.leader === 'w' ? 'b' : 'w', l.theirPieces);
      // gaps-r7 (OE2p #81–#92): with a whole extra piece, trading is one method, not the only one.
      const extra = l.extraPiece
        ? rotateStem([
          ' Trading is not the only way, though: the extra piece can also join the attack on their king. And traded down to that piece and pawns, it has the pawns for target practice.',
          ' Trading is not the only way, though: an extra piece is one more attacker against their king. Traded down to that piece and pawns, it has the pawns for target practice.',
        ], k)
        : '';
      // A won ENDING is won on paper only: converting it is a skill of its own,
      // and the place many players let the win slip (Danya gold r4, AtNl #231/#233).
      // (the won-ending slip lines stay out: no board fact rides with them, David 2026-12-17)
      const slip = '';
      return rotateStem([
        `${subjAre(l.leader)} ${l.lead} up: convert by trading pieces or by attack. Every trade of ${pieces} brings the win closer and takes the risk out.${extra}${slip}`,
        `${openSentence(l.lead)} ahead, ${poss(l.leader)} way to win is to convert by trading pieces or by attack, not by grabbing more: ${pieces} ${l.theirPieces.length === 1 ? 'is the piece' : 'are the pieces'} to trade off.${extra}${slip}`,
        `With ${l.lead} more, ${poss(l.leader)} way to win is to convert by trading pieces or by attack. Trading ${pieces} is easier than taking new risks.${extra}${slip}`,
      ], k);
    }
    case 'far-ahead-give-back': {
      const pawns = l.pawnsAttacked.length ? ` ${Poss(l.leader)} ${l.pawnsAttacked.length === 1 ? 'pawn' : 'pawns'} on ${andList([...l.pawnsAttacked])} can go if that buys something important.` : '';
      return rotateStem([
        `${subjAre(l.leader)} ${l.lead} up, so a pawn given back is fine: winning material back is ${l.leader === student ? 'their' : 'your'} goal, not ${l.leader === student ? 'yours' : 'theirs'}. ${Poss(l.leader)} moves go into the win itself, not into guarding every pawn.${pawns}`,
        `This far ahead (${l.lead}), there is no need to hold every pawn: winning material back is ${l.leader === student ? 'their' : 'your'} goal, not ${l.leader === student ? 'yours' : 'theirs'}. A pawn given back is fine when it buys activity or safety, and ${poss(l.leader)} moves go into the win itself.${pawns}`,
      ], k) + (l.extraPiece
        // gaps-r7 (OMpu #269/#287/#288): the extra piece itself is a bargaining chip.
        ? rotateStem([
          ` Even the extra piece can be given back when the return is good: there is no duty to hold on to it just because ${l.leader === student ? 'they' : 'you'} sacrificed it.`,
          ` The extra piece is a bargaining chip too: give it back when it buys something big, rather than clinging to it because ${l.leader === student ? 'they' : 'you'} sacrificed it.`,
        ], k)
        : '');
    }
    case 'mate-threat-first': {
      const back = l.backer ? `, with the ${PIECE_WORD[l.backer.piece]} on ${l.backer.square} behind it in a battery` : '';
      const on = andList([...l.mateOn]);
      return rotateStem([
        `${Poss(l.attacker)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square} threatens mate on ${on}${back}. A mate threat has to be answered first. Other threats can wait for judgment.`,
        `Mate on ${on} is threatened by ${poss(l.attacker)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square}${back}. A mate threat has to be answered first, so everything else waits a move.`,
      ], k);
    }
    case 'mate-in-two-threat': {
      const chk = `${poss(l.attacker)} ${PIECE_WORD[l.checker.piece]} on ${l.checker.square}`;
      if (l.lead) {
        // A check with one answer first, then the net: the whole chain is forced, so the first check is the threat.
        const foe = l.attacker === 'w' ? 'b' : 'w';
        const first = `${poss(l.attacker)} ${PIECE_WORD[l.lead.checker.piece]} on ${l.lead.checker.square}`;
        return `${Poss(l.attacker)} pieces threaten a forced mate, and it starts with the check on ${l.lead.checkOn}: ${first} checks there, the only answer is ${dotted(l.lead.only, foe)}, and then ${chk} checks on ${l.checkOn} and every answer allows mate next move. A mate threat comes first, so it has to be answered now.`;
      }
      return rotateStem([
        `${Poss(l.attacker)} pieces threaten mate in two: ${chk} checks on ${l.checkOn}, and every answer allows mate next move. After ${dotted(l.reply, l.attacker === 'w' ? 'b' : 'w')}, the ${PIECE_WORD[l.mater.piece]} on ${l.mater.square} mates on ${l.mateOn}. It is a pattern worth knowing: a check that drives the king into the mating net.`,
        `A mating pattern: ${chk} can check on ${l.checkOn}, and every answer runs into mate next move: after ${dotted(l.reply, l.attacker === 'w' ? 'b' : 'w')}, the ${PIECE_WORD[l.mater.piece]} mates on ${l.mateOn}. A mate threat comes first, so it has to be answered now.`,
      ], k);
    }
    case 'battery-order': {
      const b = `${poss(l.owner)} bishop on ${l.bishop}`; const q = `${poss(l.owner)} queen on ${l.queen}`;
      if (l.order === 'queen-front') return rotateStem([
        `${Poss(l.owner)} queen on ${l.queen} leads and ${b} backs it toward ${l.aim}: the queen in front of the bishop is the strong order, because the queen is the piece that lands there.`,
        `The queen in front of the bishop: ${q} points at ${l.aim} with ${b} behind it, so the queen can land there backed by the bishop.`,
      ], k);
      if (l.order === 'bishop-front') return rotateStem([
        `${Poss(l.owner)} bishop on ${l.bishop} stands in front of the queen on ${l.queen} toward ${l.aim}, so only the bishop reaches it: the queen in front of the bishop is the stronger battery.`,
        `With ${b} in front of ${q}, the battery aimed at ${l.aim} is weaker: the queen in front of the bishop is the stronger order.`,
      ], k);
      return rotateStem([
        `${Poss(l.owner)} bishop on ${l.bishop} aims at ${l.aim}. A queen tucked behind it on ${l.queen} makes the weaker battery: the queen in front of the bishop is the stronger order.`,
        `${openSentence(b)} eyes ${l.aim}, but the queen joining behind it on ${l.queen} only backs the bishop up: the queen in front of the bishop is what makes the battery bite.`,
      ], k);
    }
    case 'loose-pieces': {
      const byColor = (c: 'w' | 'b'): string[] => l.loose.filter((p) => p.color === c).map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`);
      const parts = (['w', 'b'] as const).filter((c) => byColor(c).length).map((c) => `${poss(c)} ${andList(byColor(c))}`);
      const one = l.loose.length === 1;
      // gaps-r4 (25w0mYsx_Lk#98): a loose piece beside a king stripped of its pawns.
      const wk = l.weakKing ? rotateStem([
        ` With ${poss(l.weakKing.owner)} king on ${l.weakKing.king} this bare, that is an alarm: a weak king invites double attacks, not only mate.`,
        ` ${Poss(l.weakKing.owner)} king on ${l.weakKing.king} has almost no pawn cover too, and a weak king invites double attacks, a check that also hits the loose piece.`,
      ], k) : '';
      return rotateStem([
        `Loose pieces drop off: ${andList(parts)} ${one ? 'has' : 'have'} no defender and ${one ? 'is' : 'are'} attacked.${wk}`,
        `${andList(parts).replace(/^./, (x) => x.toUpperCase())} ${one ? 'stands' : 'stand'} attacked with no guard, and loose pieces drop off.${wk}`,
        `Nothing guards ${andList(parts)}, and ${one ? 'it is' : 'they are'} attacked: loose pieces drop off.${wk}`,
      ], k);
    }
    case 'pin-breakable': {
      const owner = l.pinnerSide === 'w' ? 'b' : 'w';
      const pinner = `${poss(l.pinnerSide)} ${PIECE_WORD[l.pinner.piece]} on ${l.pinner.square}`;
      const pinned = `${poss(owner)} ${PIECE_WORD[l.pinned.piece]} on ${l.pinned.square}`;
      const behind = `the ${PIECE_WORD[l.behind.piece]} on ${l.behind.square}`;
      const how = l.how === 'castle' ? 'castling breaks it' : l.how === 'step-off' ? `${behind} can step off the line` : `a piece can come in between${l.via ? ` on ${l.via}` : ''}`;
      const verb = l.threat ? 'could pin' : 'pins';
      // A pin one move away: the pinner is not on its square yet, so the
      // sentence names the move that puts it there (mirror 6si #7: "your
      // queen on f3" with the queen still on d1).
      const lead = l.threat && l.threatSan ? `After ${l.pinnerSide === 'b' ? '…' : ''}${l.threatSan}, ` : '';
      const duty = l.duty?.length ? ` The ${PIECE_WORD[l.pinned.piece]} guards ${andList([...l.duty])}, which ${poss(l.pinnerSide)} pieces attack, so the pin ${l.threat ? 'would add' : 'adds'} pressure on ${andList([...l.duty])}.` : '';
      // The pawn that chases the pinner leads the reason: it is the answer played on the board.
      if (l.kick) {
        const pw = PIECE_WORD[l.pinner.piece];
        const kick = `${l.pinnerSide === 'w' ? '…' : ''}${l.kick.san}`;
        const again = l.kick.again ? ` If it drops back to ${l.kick.again.retreat} to keep the pin, ${l.pinnerSide === 'w' ? '…' : ''}${l.kick.again.san} hits it again.` : '';
        return rotateStem([
          `${lead ? `${lead}${pinner}` : `${openSentence(pinner)}`} ${verb} ${pinned} to ${behind}, but ${kick} chases it: the pawn hits the ${pw}, which must trade itself off or go back, so the pin is no worry.${again}${duty}`,
          `A pin can often be chased away: ${lead}${pinner} ${verb} ${pinned} to ${behind}, yet ${kick} hits the ${pw} with a pawn, and it must trade itself off or go back.${again}${duty}`,
        ], k);
      }
      return rotateStem([
        `${lead ? `${lead}${pinner}` : `${openSentence(pinner)}`} ${verb} ${pinned} to ${behind}, but ${how}, and the pin costs only a tempo: pins are often less than they look.${duty}`,
        `A pin can often be broken: ${lead}${pinner} ${verb} ${pinned} to ${behind}, yet ${how} for the price of one tempo.${duty}`,
      ], k);
    }
    case 'king-walk': {
      const lineBit = l.lineName && l.blocks.length ? ` A piece put in between on ${andList([...l.blocks])} would stay pinned on the ${l.lineName}.` : '';
      if (l.to) return rotateStem([
        `${Poss(l.owner)} king steps from ${l.king} to ${l.to} and gives up castling for good: in the opening a king move is played with a heavy heart, only for a concrete reason.${lineBit}`,
        `The king on ${l.king} walks to ${l.to}, so castling is gone: in the opening a king move is played with a heavy heart, and here the board demands it.${lineBit}`,
      ], k);
      const ch = l.checker ? `${poss(l.owner === 'w' ? 'b' : 'w')} ${PIECE_WORD[l.checker.piece]} on ${l.checker.square}` : 'the check';
      return rotateStem([
        `${openSentence(ch)} checks ${poss(l.owner)} king on ${l.king} while it can still castle: a king move gives castling up, and in the opening a king move is played with a heavy heart.${lineBit}`,
        `With ${poss(l.owner)} king on ${l.king} in check from ${ch}, moving it gives castling up: in the opening a king move is played with a heavy heart, only for a concrete reason.${lineBit}`,
      ], k);
    }
    case 'bishops-open-board': {
      const files = l.openFiles.length ? `the ${andList([...l.openFiles])} ${l.openFiles.length === 1 ? 'is' : 'are'} open` : 'the centre has few pawns left';
      return rotateStem([
        `${Subj(l.owner)} have the two bishops, on ${andList([...l.bishops])}, and ${files}: an open board suits the two bishops.`,
        `An open board suits the two bishops: ${files}, and ${poss(l.owner)} bishops on ${andList([...l.bishops])} have the long lines.`,
      ], k);
    }
    case 'locked-centre': {
      const you = student === 'w' ? l.whiteBreaks : l.blackBreaks; const them = student === 'w' ? l.blackBreaks : l.whiteBreaks;
      const brk = [you.length ? `${andList([...you])} for you` : '', them.length ? `${andList([...them])} for them` : ''].filter(Boolean);
      const tail = brk.length ? ` The play comes from a pawn break: ${andList(brk)}.` : '';
      // gaps-r3 (-FRuDd_oXz4#23/#25/#361): in a closed centre one move counts for less.
      const order = ' Each move counts for less in a closed centre, so many move orders work: the general plan matters more than each single move.';
      return rotateStem([
        `The centre is locked, ${l.pair[0]} against ${l.pair[1]}, so nothing opens soon and development need not be rushed.${order}${tail}`,
        `With ${l.pair[0]} against ${l.pair[1]} the centre is locked: the position stays closed, and there is time to bring the pieces out.${order}${tail}`,
      ], k);
    }
    case 'c-pawn-blocked': {
      const o = poss(l.owner);
      return rotateStem([
        `In this queen's pawn structure, keep the c-pawn free: ${o} knight on ${l.knight} going to ${l.blockSquare} would block the pawn on ${l.cPawn}, which wants to reach ${l.breakSquare}.`,
        `Keep the c-pawn free: the pawn on ${l.cPawn} wants ${l.breakSquare} against the centre, and ${o} knight on ${l.knight} would block it from ${l.blockSquare}.`,
      ], k);
    }
    case 'early-queen-tactic': {
      const home = andList(l.home.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      const tg = andList(l.targets.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      const act = l.motif === 'fork' ? `forks the ${tg}` : `pins the ${tg}`;
      return rotateStem([
        `${Poss(l.owner)} queen goes to ${l.queen} with the ${home} still at home, breaking the develop-first rule for a reason: it ${act}.`,
        `Breaking the develop-first rule is right here: ${poss(l.owner)} queen on ${l.queen} ${act}, a flaw that will not wait while the ${home} come out.`,
      ], k);
    }
    // ── games 11–15 (gaps-r3-lessons) ──
    case 'rook-seventh': {
      const bits = [l.pawns.length ? `the ${l.pawns.length === 1 ? 'pawn' : 'pawns'} on ${andList([...l.pawns])} ${l.pawns.length === 1 ? 'sits' : 'sit'} on its rank` : '', l.king ? `the king on ${l.king} is cut off on its back rank` : ''].filter(Boolean);
      return rotateStem([
        `${Poss(l.owner)} rook on ${l.rook} sits on the seventh rank, the ideal place for a rook in an endgame: ${andList(bits)}.`,
        `The ideal endgame post for a rook is the seventh rank, and ${poss(l.owner)} rook on ${l.rook} is there: ${andList(bits)}.`,
      ], k);
    }
    // ── games 21–25 (gaps-r5-lessons) ──
    case 'king-lone-defender': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const pc = `${PIECE_WORD[l.piece.piece]} on ${l.piece.square}`;
      const by = andList(l.attackers.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      return rotateStem([
        `${Poss(l.owner)} ${pc} is guarded only by the king on ${l.king}, and ${poss(foe)} ${by} ${l.attackers.length === 1 ? 'hits' : 'hit'} it. A lone king defender is unstable: ${l.check} forces the king away, and the ${PIECE_WORD[l.piece.piece]} is left with no guard.`,
        `Notice a king that guards a piece: ${poss(l.owner)} king on ${l.king} is the only guard of the ${pc}, which ${poss(foe)} ${by} ${l.attackers.length === 1 ? 'attacks' : 'attack'}. A check like ${l.check} moves the king off the job, and the ${PIECE_WORD[l.piece.piece]} hangs.`,
      ], k);
    }
    case 'queens-hit-check': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const ck = orList(l.checks);
      const tail = l.played ? '' : ` Here that was ${ck}.`;
      return rotateStem([
        `Both queens are hit: ${poss(l.owner)} queen on ${l.queen} by the ${PIECE_WORD[l.hitBy.piece]} on ${l.hitBy.square}, ${poss(foe)} queen on ${l.theirQueen} by the ${PIECE_WORD[l.theirHitBy.piece]} on ${l.theirHitBy.square}. First look for a queen move with check: it saves the queen and leaves no time to save the other.${l.played ? ` ${ck} does it.` : tail}`,
        `When both queens are hit, ask first whether ${poss(l.owner)} queen on ${l.queen} can leave the attack giving check, so ${poss(foe)} queen on ${l.theirQueen} stays hit: ${ck}.`,
      ], k);
    }
    case 'knight-short-of-squares': {
      const sq = andList([...l.squares]);
      const only = `only ${sq}`;
      return rotateStem([
        `${Poss(l.owner)} knight on ${l.knight} has ${only} to go to. Restricting a knight means taking away the squares open to it, so watch ${l.key}, the one it needs most.`,
        `Look at the squares ${poss(l.owner)} knight on ${l.knight} can still use: ${only}. Control ${l.key} and the knight has almost nowhere to go.`,
      ], k);
    }
    case 'outnumbered': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const n = l.attackers.length;
      const by = andList(l.attackers.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      return rotateStem([
        `${Poss(l.owner)} ${PIECE_WORD[l.unit.piece]} on ${l.unit.square} is attacked ${n === 2 ? 'twice' : `${countWord(n)} times`}, by ${poss(foe)} ${by}, and guarded once, by the ${PIECE_WORD[l.defender.piece]} on ${l.defender.square}: attacked more than defended makes it a clear target.`,
        `Count attackers and defenders on ${l.unit.square}: ${poss(l.owner)} ${PIECE_WORD[l.unit.piece]} there is attacked ${n === 2 ? 'twice' : `${countWord(n)} times`}, by ${poss(foe)} ${by}, and guarded once, by the ${PIECE_WORD[l.defender.piece]} on ${l.defender.square}. More attackers than defenders makes it a target.`,
      ], k);
    }
    case 'minor-kick': {
      const side = l.owner === 'w' ? 'b' : 'w';
      const pc = `${PIECE_WORD[l.minor.piece]} on ${l.minor.square}`;
      return rotateStem([
        `${Poss(l.owner)} ${pc} sits in ${poss(side)} half with no guard, where ${poss(side)} pawns can reach it: ${l.push} kicks it away.`,
        `A minor piece on ${poss(side)} side of the board is a target for ${poss(side)} pawns: the ${pc} stands there with no guard, and ${l.push} hits it.`,
      ], k);
    }
    case 'gambit': {
      // gaps-r6 (KAH #12, Lkxw #10/#14/#25/#19): a pawn paid for time, and how long that lasts.
      const leader = l.gambiteer === 'w' ? 'b' : 'w';
      const pawn = l.pawns === 1 ? 'a pawn' : 'two pawns';
      const homeList = named(leader, l.leaderHome);
      const home = l.leaderHome.length ? ` ${openSentence(homeList)} ${l.leaderHome.length === 1 ? 'is' : 'are'} still at home.` : '';
      const lasts = l.devLead > 0 ? 'lasts only while you trail in development, so catch up' : 'lasts only as long as the time it buys, so develop fast';
      const kings = l.gambiteerCastled && l.leaderKingCentre
        ? (l.gambiteer === student
          ? ' With your king tucked away and theirs still in the centre, every move can go into the attack.'
          : ' Their king is already safe and yours is still in the centre: that is where the danger lies.')
        : '';
      if (l.gambiteer === student) {
        return rotateStem([
          `You are ${pawn} down for time: that is the gambit, and the point is simply to develop fast and keep the play sharp.${home}${kings}`,
          `${openSentence(pawn)} is gone in exchange for development. That lead only lasts until they finish developing, so keep bringing pieces out with tempo and aim for sharp play.${home}${kings}`,
        ], k);
      }
      return rotateStem([
        `They gave ${pawn} for time: a gambit. Its compensation ${lasts}. Giving material back in the centre to get your pieces out is the classic way to take the sting out of it.${home}${kings}`,
        `A gambit trades ${pawn} for development, and that has a shelf life: once your pieces are out, the extra material simply counts. Handing a pawn back in the centre to finish developing disarms it.${home}${kings}`,
      ], k);
    }
    case 'queens-off-early': {
      // gaps-r6 (KAH #94/#95): an early queen trade takes the sharp play out of the game.
      return rotateStem([
        `The queens are off by move ${l.move}, and with them most of the sharp, tactical play.`,
        `With the queens gone this early, the game turns quiet: good for a player who wanted calm, uncomfortable for one who chose the opening to attack.`,
      ], k);
    }
    case 'slow-setup': {
      // gaps-r6 (MMEL #121/#125): against a slow setup development is not a race.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const idle = l.idle.length ? ` ${Poss(l.owner)} ${andList(l.idle.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`))} still ${l.idle.length === 1 ? 'needs' : 'need'} a square.` : '';
      return rotateStem([
        `${Poss(foe)} pawns have not crossed their third rank and nothing is in contact, so development is not a race here: no quick win is on offer, and patience pays. Bring the pieces out to good squares behind ${poss(l.owner)} pawns on ${andList([...l.centre])}.${idle}`,
        `Nothing is in contact yet: ${poss(foe)} setup sits back while ${poss(l.owner)} pawns hold ${andList([...l.centre])}. With no pawn able to take anything, there is no hurry. Develop calmly rather than look for a win in a few moves.${idle}`,
      ], k);
    }
    case 'queen-vs-pawn': {
      const pawnWords = `${withArticle(l.fileWord)} pawn`;
      if (!l.alone) {
        return l.expect === 'draw'
          ? rotateStem([
            `A queen against ${pawnWords} on the seventh is usually a draw: the king hides in the corner, and taking the pawn on ${l.pawn} would be stalemate, unless the queen's king is close enough to help.`,
            `Queen against ${pawnWords} on ${l.pawn}, one step from queening, is usually only a draw: the king runs into the corner, and taking the pawn is stalemate.`,
          ], k)
          : rotateStem([
            `A queen against ${pawnWords} on the seventh wins: check, then pin or block, force the king in front of its own pawn on ${l.pawn}, and every tempo that buys brings the queen's king one step closer.`,
            `Queen against ${pawnWords} on ${l.pawn} wins: drive the king in front of its own pawn with checks, and each time it blocks, the queen's king steps closer.`,
          ], k);
      }
      const noWorry = l.movers.length ? ` Here stalemate is no worry, since the pawns on ${andList(l.movers)} can still move.` : '';
      return rotateStem([
        `Against the ${l.fileWord} pawn on ${l.pawn} alone, a queen would only draw: the king hides in the corner, and taking the pawn is stalemate.${noWorry}`,
        `With nothing else on the board, a queen against ${pawnWords} on ${l.pawn} would only draw, because taking it ends in stalemate.${noWorry}`,
      ], k);
    }
    case 'endgame-king': {
      // gaps-r4 (3XUh57mV8a8#78/#82): the king walks toward the centre in an ending.
      if (l.from) return rotateStem([
        `${Poss(l.owner)} king steps from ${l.from} to ${l.king}, toward the centre: in an endgame, bringing the king up is the first improvement.`,
        `In an endgame, bringing the king up is the first improvement, and ${poss(l.owner)} king does it, from ${l.from} to ${l.king}, closer to the centre.`,
      ], k);
      const chk = l.checker ? `, in check from the ${PIECE_WORD[l.checker.piece]} on ${l.checker.square}` : '';
      return rotateStem([
        `In an endgame the king belongs as close to the centre as possible: ${poss(l.owner)} king on ${l.king} stands on its back rank${chk}, where mating nets are woven, and ${l.toward} is the way in.`,
        `${Poss(l.owner)} king on ${l.king} is on its back rank${chk}. With the queens off, the king wants to be as close to the centre as possible, away from mating nets: ${l.toward} is the first step.`,
      ], k);
    }
    case 'rook-beside-passer': return rotateStem([
      `${Poss(l.owner)} rook on ${l.rook} stands beside the passed pawn on ${l.pawn}, not in front of it: on ${l.front} it would block the pawn${l.front === l.queening ? ' on its queening square' : `'s road to ${l.queening}`}. That is the technique for promoting a passed pawn.`,
      `Beside the passed pawn, not in front of it: ${poss(l.owner)} rook on ${l.rook} backs the pawn on ${l.pawn} toward ${l.queening} without standing on ${l.front}. It is the technique for promoting a passed pawn.`,
    ], k);
    case 'rook-behind-passer': {
      const q = l.stacked.length ? `, with ${poss(l.owner)} queen on ${andList([...l.stacked])} in front of it,` : '';
      return rotateStem([
        `${Poss(l.owner)} rook on ${l.rook}${q} stands behind the passed pawn on ${l.pawn}: the endgame setup, where every push toward ${l.queening} stays backed. Now the pawn runs.`,
        `Rook behind the passed pawn, as in an endgame: ${poss(l.owner)} rook on ${l.rook}${q} backs the pawn on ${l.pawn} all the way to ${l.queening}, so the plan is simply to push it.`,
      ], k);
    }
    case 'queen-trade': {
      const core = l.passers.length
        ? `${poss(l.owner)} passed ${l.passers.length === 1 ? 'pawn' : 'pawns'} on ${andList([...l.passers])} ${l.passers.length === 1 ? 'is' : 'are'} far harder to stop`
        : `${subjAre(l.owner).toLowerCase()} ${l.lead} ${l.lead === 1 ? 'point' : 'points'} up, and a lead counts for more with the queens gone`;
      const serve = l.how === 'done' ? core : `with no queens, ${core}`;
      if (l.how === 'done') return rotateStem([
        `The queens come off on ${l.square}, and the queen trade can be a weapon: ${serve}.`,
        `A queen trade can be a weapon, not a bailout: the queens are gone from ${l.square}, and ${serve}.`,
      ], k);
      return rotateStem([
        `${Poss(l.owner)} queen on ${l.square} offers the trade, and it is defended: a queen trade can be a weapon, because ${serve}.`,
        `Offering the queens on ${l.square} is no bailout: a queen trade can be a weapon here, since ${serve}.`,
      ], k);
    }
    case 'f-pawn-gone': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const h = andList(l.hFile.map((p, i) => `${i === 0 ? `${poss(foe)} ` : ''}${PIECE_WORD[p.piece]} on ${p.square}`));
      return rotateStem([
        `${Poss(l.owner)} king on ${l.king} is missing its f-pawn, so it can run through ${l.escape}: a sacrifice on the h-file rarely works against it, even with ${h} there.`,
        `Sacrifices against a king missing its f-pawn rarely work: ${poss(l.owner)} king on ${l.king} has ${l.escape} to run to, whatever ${h} on the h-file can do.`,
      ], k);
    }
    case 'check-escape': {
      const left = l.escapes.length ? `only ${andList([...l.escapes])}` : 'no square at all';
      const opens = andList([...l.other.escapes]);
      return rotateStem([
        `Before giving a check, find the king's escape routes: ${l.other.san} would let the king on ${l.king} run to ${opens}, while ${poss(l.owner)} ${PIECE_WORD[l.checker.piece]} check from ${l.checker.square} leaves it ${left}. A check that drives the king toward its escape squares helps it.`,
        `Know the king's escape routes before checking: ${opens} ${l.other.escapes.length === 1 ? 'is' : 'are'} where the king on ${l.king} wants to run, and ${l.other.san} would let it. ${Poss(l.owner)} ${PIECE_WORD[l.checker.piece]} check from ${l.checker.square} leaves it ${left}: a check that drives the king toward its escape squares only helps it out.`,
      ], k);
    }
    case 'castle-kingside': {
      if (l.stage === 'ready') return rotateStem([
        `${Poss(l.owner)} king on ${l.king} can castle kingside now: the squares between it and the rook are clear.`,
        `Nothing stands between ${poss(l.owner)} king on ${l.king} and the rook any more: castle kingside.`,
      ], k);
      const home = andList(l.home.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      const one = l.home.length === 1;
      return rotateStem([
        `${Poss(l.owner)} ${home} ${one ? 'is' : 'are'} still at home: develop the kingside so the king on ${l.king} can castle.`,
        `Develop the kingside first: ${poss(l.owner)} ${home} still ${one ? 'sits' : 'sit'} on the back rank, and the king on ${l.king} castles once ${one ? 'it is' : 'they are'} out.`,
      ], k);
    }
    case 'recapture-structure': {
      const dmg = l.damage === 'doubled' ? 'doubled pawns' : 'isolated pawns';
      const pc = PIECE_WORD[l.piece.piece];
      if (l.done) return rotateStem([
        `Taking back on ${l.square} with the ${pc} keeps the pawn structure intact: the pawn from ${l.pawn} would have left ${poss(l.owner)} ${dmg}.`,
        `The ${pc} takes back on ${l.square} and keeps the pawn structure intact, where the pawn from ${l.pawn} would have left ${dmg}.`,
      ], k);
      return rotateStem([
        `${Poss(l.owner)} recapture on ${l.square}: the ${pc} on ${l.piece.square} keeps the pawn structure intact, while the pawn from ${l.pawn} would leave ${dmg}.`,
        `Take back on ${l.square} with the ${pc} on ${l.piece.square}: that keeps the pawn structure intact, and the pawn from ${l.pawn} would leave ${poss(l.owner)} ${dmg}.`,
      ], k);
    }
    case 'backward-blockade': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const att = `${countWord(l.attackers.length)} ${l.attackers.length === 1 ? 'attacker' : 'attackers'}`;
      const def = l.defenders.length ? `${countWord(l.defenders.length)} ${l.defenders.length === 1 ? 'defender' : 'defenders'} (${andList(l.defenders.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`))})` : 'no defender';
      return rotateStem([
        `${Poss(l.owner)} ${PIECE_WORD[l.blocker.piece]} on ${l.blocker.square} blockades ${poss(foe)} backward pawn on ${l.pawn}, but winning it takes more than a blockade: ${att} against ${def}.`,
        `Blockading the backward pawn on ${l.pawn} with ${poss(l.owner)} ${PIECE_WORD[l.blocker.piece]} on ${l.blocker.square} is a start: winning it takes more than a blockade, and today it is ${att} against ${def}.`,
      ], k);
    }
    // ── games 16–20 (gaps-r4-lessons) ──
    case 'idle-pieces': {
      const list = named(l.owner, l.idle);
      const one = l.idle.length === 1;
      const List = `${openSentence(list)}`;
      if (l.stage === 'opening') return rotateStem([
        `${List} ${one ? 'is' : 'are'} still at home: finishing development is the plan, before anything else.`,
        `Finishing development is the plan here: ${list} still ${one ? 'sits' : 'sit'} on the back rank.`,
      ], k);
      if (l.stage === 'endgame') return rotateStem([
        `${List} ${one ? 'has' : 'have'} not moved from ${one ? 'its' : 'their'} starting ${one ? 'square' : 'squares'}: in an endgame every piece must be active, the extra one too.`,
        `In an endgame every piece must be active, the extra one too, and ${list} still ${one ? 'stands' : 'stand'} where ${one ? 'it' : 'they'} started.`,
      ], k);
      const lead = l.theirIdle + 2 <= l.idle.length;
      const leadBit = lead ? (l.owner === student ? ' They have a lead in development.' : ' You have a lead in development.') : '';
      const wingBit = l.wing && l.openFile ? ` With the whole ${l.wing} still undeveloped, the open ${l.openFile} is hard for ${l.owner === student ? 'you' : 'them'} to hold.` : '';
      const kingBit = l.kingAway ? ` None of them helps ${poss(l.owner)} king on ${l.kingAway}, so the ${l.wing === 'queenside' ? 'kingside' : 'queenside'} has to hold without them.` : '';
      // THEIR idle pieces are their problem: they have to find a way out for
      // them (Danya gold r4, AtNl #115), never "bring them into the game" said
      // to the student about the other side's pieces.
      if (l.owner !== student) return rotateStem([
        `${List} ${one ? 'is' : 'are'} still on ${one ? 'its' : 'their'} starting ${one ? 'square' : 'squares'}, doing nothing: they have to find a way to get ${one ? 'it' : 'them'} out, and every move spent on that is one you can use.${leadBit}${wingBit}${kingBit}`,
        `They still have to find a way out for ${list}: ${one ? 'it has' : 'they have'} not left ${one ? 'its' : 'their'} starting ${one ? 'square' : 'squares'}.${leadBit}${wingBit}${kingBit}`,
      ], k);
      return rotateStem([
        `${List} ${one ? 'is' : 'are'} still on ${one ? 'its' : 'their'} starting ${one ? 'square' : 'squares'}, doing nothing: bring the idle pieces into the game.${leadBit}${wingBit}${kingBit}`,
        `Bring the idle pieces into the game: ${list} ${one ? 'has' : 'have'} not left ${one ? 'its' : 'their'} starting ${one ? 'square' : 'squares'}.${leadBit}${wingBit}${kingBit}`,
      ], k);
    }
    case 'king-blockade': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const driven = l.drivenBy ? ` ${l.drivenBy} checks it, and every answer is a king move: the check drives it off ${l.king}, out of the pawn's way.` : '';
      return rotateStem([
        `${Poss(l.owner)} king on ${l.king} blockades ${poss(foe)} passed pawn on ${l.pawn}, and the king is the worst blockader: tied to that square, it stands open to checks.${driven}`,
        `The king is the worst blockader: ${poss(l.owner)} king on ${l.king} has to sit in front of the passed pawn on ${l.pawn}, where checks find it.${driven}`,
      ], k);
    }
    case 'weak-king-tactics': {
      const att = l.owner === 'w' ? 'b' : 'w';
      const caps = orList(l.captures);
      return rotateStem([
        `${Poss(l.owner)} king on ${l.king} has almost no pawn cover. Against a weak king, look for tactics first, and start with the captures: ${caps}.`,
        `Look for tactics first against a weak king, and start with the captures: ${poss(l.owner)} king on ${l.king} has almost no pawns in front of it, and ${poss(att)} captures are ${caps}.`,
      ], k);
    }
    case 'king-pawn-push': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const bear = l.attackers.length ? `only ${poss(foe)} ${PIECE_WORD[l.attackers[0].piece]} on ${l.attackers[0].square} bears on the king's squares` : `none of ${poss(foe)} pieces bears on the king's squares`;
      return rotateStem([
        `${Poss(l.owner)} pawn goes to ${l.pawn}, in front of the king on ${l.king}, and that alone is no danger: ${bear}. A pawn pushed in front of the king is not danger by itself.`,
        `A pawn pushed in front of the king is not danger by itself: ${poss(l.owner)} pawn on ${l.pawn} leaves the king on ${l.king} safe while ${bear}.`,
      ], k);
    }
    case 'king-centre-open-file': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const files = andList([...l.files]);
      const h = l.heavies.length ? `, and ${poss(foe)} ${andList(l.heavies.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`))} already ${l.heavies.length === 1 ? 'stands' : 'stand'} there` : '';
      return rotateStem([
        `${Poss(l.owner)} king is still in the centre on ${l.king} with the ${files} open${h}: expect sudden tactics down that line.`,
        `A king in the centre with the ${files} open is a warning sign: ${poss(l.owner)} king on ${l.king} must expect sudden tactics${h}.`,
      ], k);
    }
    case 'opposite-castling': {
      const lg = l.short === 'w' ? 'b' : 'w';
      const how = l.done ? `${poss(lg)} king castles queenside to ${l.long}` : `${poss(lg)} king on ${l.long} can castle queenside`;
      return rotateStem([
        `${Poss(l.short)} king is castled on ${l.king}, and ${how}: with kings on opposite wings both sides attack the other king, and the game fills with tactics.`,
        `Kings on opposite wings: ${poss(l.short)} king sits on ${l.king} and ${how}. Both sides then attack the other king, so tactics come thick and fast.`,
      ], k);
    }
    case 'centre-knight': {
      const tg = andList(l.targets.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`));
      return rotateStem([
        `${Poss(l.owner)} knight on ${l.knight} stands in the centre, where it reaches the most squares, so look for forks: from ${l.to} it would hit the ${tg}.`,
        `A centralised knight reaches the most squares, so look for forks: ${poss(l.owner)} knight on ${l.knight} can go to ${l.to}, hitting the ${tg}.`,
      ], k);
    }
    case 'bishop-no-rival': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const sqs = orList([...l.squares]);
      const blk = andList([...l.blockers]);
      return rotateStem([
        `${Poss(foe)} ${l.colour}-squared bishop is gone, so ${poss(l.owner)} ${l.colour}-squared bishop on ${l.bishop} has no rival: activate it, past the pawns on ${blk}${l.squares.length ? `, toward ${sqs}` : ''}.`,
        `${Poss(l.owner)} bishop on ${l.bishop} has no rival on the ${l.colour} squares, since ${poss(foe)} bishop of that colour is gone: activate it${l.squares.length ? ` via ${sqs}` : ''}, out from behind ${blk}.`,
      ], k);
    }
    case 'recapture-choice': {
      // gaps-r6 (KwbA #23/#25): toward the centre is a rule to weigh, not to obey.
      const gain = [l.opensFile ? `opens the ${l.opensFile}` : '', l.frees ? `frees the bishop on ${l.frees}` : ''].filter(Boolean).join(' and ');
      return rotateStem([
        `Two ways to take back on ${l.square}: ${l.toward} toward the centre, as the rule says, or ${l.away} away from it, which ${gain}. Capturing toward the centre is an overrated rule. Weigh what each recapture does.`,
        `${l.toward} follows the toward-the-centre rule, but ${l.away} ${gain}, and that can count for more. Even a move that follows a rule needs its pros and cons weighed.`,
      ], k);
    }
    case 'recapture-toward-centre': return rotateStem([
      `${Poss(l.owner)} pawn takes on ${l.square} from ${l.from}, toward the centre, rather than the pawn from ${l.other}: capture toward the centre is the rule.`,
      `Capture toward the centre: the pawn from ${l.from} takes on ${l.square}, not the one from ${l.other}, which would step away from the middle.`,
    ], k);
    case 'bishop-mobility': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const blk = l.blockers.length ? `, boxed in by its own pawns on ${andList([...l.blockers])}` : '';
      return rotateStem([
        `${Poss(l.owner)} bishop on ${l.bishop} has far more squares than ${poss(foe)} bishop on ${l.other}${blk}: in an ending, bishop mobility weighs a lot, more than it looks.`,
        `Bishop mobility weighs a lot in an ending, and it is easy to miss: ${poss(l.owner)} bishop on ${l.bishop} roams, while ${poss(foe)} bishop on ${l.other} has few squares${blk}.`,
      ], k);
    }
    case 'open-centre': {
      // gaps-r7 (OE2p #7/#9/#10/#11/#12/#64): an open centre is the school of development.
      const core = 'every piece has to come out to an active square, the clear lines make a piece less easy to blunder, and a slip is punished at once.';
      const behind = l.behind && l.behindHome.length
        ? ` ${openSentence(named(l.behind, l.behindHome))} ${l.behindHome.length === 1 ? 'is' : 'are'} still at home: when the centre is open, the side behind in development is the one in danger.`
        : '';
      return rotateStem([
        `The centre is open: ${core} A locked centre lets slow play go unpunished. An open one does not.${behind}`,
        `With the centre open this early, ${core} A locked centre hides that lesson. An open one teaches it.${behind}`,
      ], k);
    }
    case 'standoff': {
      // gaps-r7 (OE2p #37/#38/#39, QVw8 #210): two pieces facing each other through two units.
      const pc = (p: { square: string; piece: string; color: 'w' | 'b' }): string => `${poss(p.color)} ${PIECE_WORD[p.piece]} on ${p.square}`;
      const mid = andList(l.between.map((p) => `the ${PIECE_WORD[p.piece]} on ${p.square}`));
      const rk = Number(l.a.square[1]);
      const line = l.line === 'file' ? `${l.a.square[0]}-file` : l.line === 'rank' ? `${rk}${rk === 1 ? 'st' : rk === 2 ? 'nd' : rk === 3 ? 'rd' : 'th'} rank` : 'diagonal';
      return rotateStem([
        `${openSentence(pc(l.a))} and ${pc(l.b)} face each other on the ${line}, with ${mid} in between: a standoff. With only one unit between, and that one the attacker's own, it would be an x-ray. Keep it in view: once the line opens, a standoff can turn tactical.`,
        `A standoff: ${pc(l.a)} and ${pc(l.b)} look at each other down the ${line}, ${mid} standing between them. One unit between, and the attacker's own, would make it an x-ray. As the position opens, a line like this can turn tactical.`,
      ], k);
    }
    case 'join-attack': {
      // gaps-r7 (QJ3Y #122): an attack is all the pieces, not the queen alone.
      const pc = `${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square}`;
      const how = l.check ? 'with check' : `toward ${poss(l.owner === 'w' ? 'b' : 'w')} king on ${l.king}`;
      return rotateStem([
        `${openSentence(pc)} joins the attack ${how}, next to ${poss(l.owner)} queen on ${l.queen}: a queen alone rarely mates, so bring the other attackers in, not only the queen.`,
        `${Poss(l.owner)} queen on ${l.queen} gets help: ${pc} comes in ${how}. That is the rule of attack: bring the other attackers in, not only the queen.`,
      ], k) + rotateStem([
        // lessons-none-r7 (QJ3Y #47): the preparation is slow, the blow is fast.
        ' Prepare slowly, then attack fast: once the pieces are placed, the attack almost plays itself.',
        ' The build-up can be slow: prepare slowly, attack fast, and good preparation is what makes the attack easy.',
      ], k + 1);
    }
    // ── games 31–34 principles (lessons-none-r7, Builder A) ──
    case 'knights-first': {
      // OE2p #146: knights before bishops is the classical order.
      const pc = `${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square}`;
      if (l.event === 'kept') {
        return rotateStem([
          `${openSentence(pc)} comes out before the bishops: knights before bishops is the classical order, because a knight's best square is clear early and a bishop's often is not.`,
          `Knights before bishops is the classical development order, and ${pc} follows it. Where the bishops belong becomes clearer once the centre settles.`,
        ], k);
      }
      return rotateStem([
        `${openSentence(pc)} comes out while ${poss(l.owner)} knight on ${l.knight} is still at home: the classical order is knights before bishops, since a bishop's best square is harder to know this early.`,
        `The classical order is knights before bishops, and here a bishop goes first: ${poss(l.owner)} knight on ${l.knight} still waits at home. Not a mistake in itself, but a bishop placed early may need a second move later.`,
      ], k);
    }
    case 'queen-support': {
      // QJ3Y #38/#85/#87: the queen in a supporting role, working from afar.
      const rel = (sq: string): number => (l.owner === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
      const back = rel(l.from) > rel(l.queen) ? 'steps back to' : 'settles on';
      return rotateStem([
        `${Poss(l.owner)} queen ${back} ${l.queen}: a queen is often best in a supporting role, working from a distance behind its pieces and kept for the big tasks.`,
        `From ${l.queen}, ${poss(l.owner)} queen backs the pieces up from a distance, in a supporting role. The queen often does most in the shadows, saved for the biggest jobs rather than leading the charge.`,
      ], k);
    }
    case 'king-guard': {
      // -FRuD #121: the king is the guard the piece cannot spare.
      const foeOf = l.owner === 'w' ? 'b' : 'w';
      const unit = `${PIECE_WORD[l.piece] ?? 'piece'} on ${l.unit}`;
      return `${Poss(l.owner)} king on ${l.king} is doing a job where it stands: it guards ${poss(l.owner)} ${unit}, which ${poss(foeOf)} ${PIECE_WORD[l.hitter] ?? 'piece'} on ${l.hitBy} hits. If the king steps away the ${PIECE_WORD[l.piece] ?? 'piece'} is lost, so the king stays next to it for as long as it can.`;
    }
    case 'queen-defender': {
      // OMpu #323: a queen is a poor defender.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${Poss(l.owner)} queen on ${l.queen} is the only guard of ${l.square}, which ${poss(foe)} queen on ${l.hitBy} hits: a queen is a poor defender, because it is easy to distract or trade off.`,
        `Only ${poss(l.owner)} queen on ${l.queen} holds ${l.square} against ${poss(foe)} queen on ${l.hitBy}. A queen is a poor defender: chase it or offer a trade and the square falls.`,
      ], k);
    }
    case 'attack-order': {
      // QJ3Y #108: an attack goes in order.
      const pc = `${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square}`;
      const foe = l.owner === 'w' ? 'b' : 'w';
      const g = l.attackers[0];
      return rotateStem([
        `${openSentence(pc)} takes on ${poss(foe)} ${PIECE_WORD[g.piece]} on ${g.square}, a guard of the king on ${l.king}: an attack goes in order, guards first, rather than throwing pieces at the king at random.`,
        `Attack in order, guards first: ${pc} goes after the ${PIECE_WORD[g.piece]} on ${g.square} that guards ${poss(foe)} king on ${l.king}. Pieces thrown at a king one by one at random do not break it. A planned attack does.`,
      ], k);
    }
    case 'break-choice': {
      // QVw8 #13/#123/#249/#250: keep the choice of break open; play by their setup.
      if (l.event === 'kept' && l.target) {
        const foe = l.owner === 'w' ? 'b' : 'w';
        const both = l.breaks.length === 1 ? 'both' : 'all';
        return rotateStem([
          `${l.played} is one pawn break. ${andList([...l.breaks])} ${l.breaks.length === 1 ? 'is' : 'are'} the other, and ${both} aim at the same pawn, ${poss(foe)} pawn on ${l.target}. The plan is to bring them in turn, adding pressure on that pawn, choosing the order by what the other side has set up.`,
          `${l.played} hits ${poss(foe)} pawn on ${l.target}, and ${andList([...l.breaks])} can hit it again later: ${both} aim at the same pawn, so the pressure on it can keep growing. Stay flexible about the order.`,
        ], k);
      }
      if (l.event === 'kept') {
        return rotateStem([
          `${l.played} is one pawn break. ${andList([...l.breaks])} ${l.breaks.length === 1 ? 'was' : 'were'} the other choice. Stay flexible as long as you can, and pick the break by what the other side has set up.`,
          `${l.played} picks one break out of several (${andList([...l.breaks])} too): which break to play depends on the other side's setup, so stay flexible until it is clear.`,
        ], k);
      }
      return rotateStem([
        `${Poss(l.owner)} pawn breaks are all still there: ${andList([...l.breaks])}. Stay flexible about which one to play, and choose it by the other side's setup.`,
        `Several breaks are open to ${poss(l.owner)} side (${andList([...l.breaks])}): stay flexible and let the other side's setup decide which.`,
      ], k);
    }
    case 'flank-pawns-early': {
      // OMpu #239: queenside pawn moves can backfire.
      return rotateStem([
        `${Poss(l.owner)} pawn on ${l.pawn} has run far up the queenside while ${poss(l.owner)} king is still on ${l.king} and ${named(l.owner, l.home)} ${l.home.length === 1 ? 'sits' : 'sit'} at home: pawn moves like that can backfire badly without a compelling reason.`,
        `Moving the queenside pawns this early can backfire in a big way unless there is a strong reason: ${poss(l.owner)} pawn is already on ${l.pawn}, ${poss(l.owner)} king still on ${l.king}.`,
      ], k);
    }
    case 'exchange-no-files': {
      // mirror -FRuDd_oXz4 #218/#219: the exchange counts for little while the rooks have no file.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const mine = l.owner === student;
      const where = l.ends.length === 0
        ? 'every file has a pawn of each side on it'
        : l.ends.length === 1
          ? `the ${l.ends[0].file}-file ends on ${poss(foe)} pawn on ${l.ends[0].pawn}, which a pawn guards`
          : `the ${andList(l.ends.map((e) => `${e.file}-`))}files end on ${poss(foe)} pawns on ${andList(l.ends.map((e) => e.pawn))}, each guarded by a pawn`;
      const post = l.outpost ? ` ${Poss(foe)} knight ${l.outpost.there ? `sits on ${l.outpost.square}` : `has ${l.outpost.square} as well`}, backed by ${poss(foe)} pawn on ${l.outpost.pawn}: a square no pawn of ${l.owner === student ? 'yours' : 'theirs'} can ever kick it from.` : '';
      return `${mine ? 'You are' : 'They are'} the exchange up, but a rook needs an open file and there is none: ${where}. Until a file opens, ${poss(l.owner)} extra rook does no more than a minor piece, which is why giving the exchange can be worth it here.${post}`;
    }
    case 'open-file-at-king': {
      // OE2p #54/#62/#65: open the file against a king still in the middle.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${Poss(foe)} king is still on ${l.king}, and ${l.capture} would leave the ${l.file} with no pawns: opening lines favours the side better developed, and an open file is how checks reach a king in the middle.`,
        `With ${poss(foe)} king on ${l.king}, taking opens it up: ${l.capture} clears the ${l.file} completely, and an open file against an uncastled king can be used for checks.`,
      ], k);
    }
    case 'bishop-stares': {
      // OMpu #79: a bishop staring at a pawn by the king is a tactical alarm.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${Poss(l.owner)} pawn on ${l.pawn} now stands on the diagonal of ${poss(foe)} bishop on ${l.bishop}, right by ${poss(l.owner)} king: a bishop staring at a pawn should set off a tactical alarm.`,
        `A bishop aimed at a pawn by the king is a tactical alarm: ${poss(foe)} bishop on ${l.bishop} now looks straight at ${poss(l.owner)} pawn on ${l.pawn}.`,
      ], k);
    }
    case 'd3-then-d4': {
      // QVw8 #238/#249/#250: d3 is no promise never to play d4.
      const pawn = `${poss(l.owner)} pawn on ${l.from}`;
      if (l.event === 'kept') {
        return rotateStem([
          `The d-pawn goes on from ${l.from} to ${l.to} after all: a quiet ${l.from} does not rule out ${l.to}, whatever many players think. It only waits for the right moment, and the right moment depends on what the other side has done.`,
          `${l.to} comes a move later than it could have: ${withArticle(l.from)} setup does not rule out ${l.to}, it keeps it in reserve, and the other side's setup decides when to play it.`,
        ], k);
      }
      return rotateStem([
        `${openSentence(pawn)}, next to the pawn on ${l.ePawn}, does not rule out ${l.to} later: many players wrongly think it does. Stay flexible and play it when the other side's setup asks for it.`,
        `A pawn on ${l.from} next to ${l.ePawn} does not rule out ${l.to}: it keeps it in reserve, a flexible setup, not a promise. When the moment comes, the pawn can still go on.`,
      ], k);
    }
    case 'danger-sources': {
      // OMpu #105/#120: first find where the danger comes from.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const who = named(foe, l.attackers);
      const lift = l.lift ? ` The rook lift is done: the rook swung along the third rank from ${l.lift.from} to ${l.lift.to}, into the attack.` : '';
      return rotateStem([
        `Before choosing a move, find where the danger comes from: ${who} ${l.attackers.length === 2 ? 'both' : 'all'} bear on the squares around ${poss(l.owner)} king on ${l.king}.${lift}`,
        `First work out where the danger comes from around ${poss(l.owner)} king on ${l.king}: ${who}. Only then pick the move.${lift}`,
      ], k);
    }
    case 'square-behind-push': {
      // gaps-r7 (OMpu #214): every central pawn push leaves a square behind it.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${Poss(foe)} pawn on ${l.pawn} has gone past ${l.piece.square}, and no pawn of ${poss(foe)}s can ever guard that square again: every central pawn push leaves a square behind it, and ${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} takes it.`,
        `${Poss(l.owner)} ${PIECE_WORD[l.piece.piece]} settles on ${l.piece.square}, the square ${poss(foe)} pawn left behind when it went to ${l.pawn}: every central pawn push leaves a square behind it, and no pawn of ${poss(foe)}s can chase the piece away now.`,
      ], k);
    }
    // ── games 26–30 (lessons-none-r6, Builder b2) ──
    case 'ocb-attack': {
      // Lkxw #128: opposite-coloured bishops favour the attacking side while the queens are on.
      const lead = l.event === 'begins' ? `One bishop each is left, on ${andList([...l.bishops])}, on opposite colours, with the queens still on.` : `${l.capture} would leave one bishop each, on ${andList([...l.bishops])}, on opposite colours, with the queens still on.`;
      const who = l.favoured ? ` Here ${poss(l.favoured)} pieces bear down on the king, so that favours ${l.favoured === student ? 'you' : 'them'}.` : '';
      return rotateStem([
        `${lead} In a middlegame such bishops help the attacker: the defending bishop can never guard a square of the other colour.${who}`,
        `${lead} Opposite-coloured bishops are no drawing sign with queens on. They favour whoever attacks, since each bishop hits squares the other cannot cover.${who}`,
      ], k);
    }
    case 'isolani-avoid': {
      // KwbA #110: avoid an isolated pawn when a recapture can keep the pawns together.
      // After a possessive ("their"), no article: "their pawn on c4", never
      // "their the pawn" (mirror 6si #10). Black's moves carry the ellipsis.
      const iso = `${l.isolated.length === 1 ? 'pawn' : 'pawns'} on ${andList([...l.isolated])}`;
      const dot = l.owner === 'b' ? '…' : '';
      const clean = `${dot}${l.clean}`; const isolating = `${dot}${l.isolating}`;
      if (l.event === 'made') return rotateStem([
        `${isolating} leaves ${poss(l.owner)} ${iso} isolated, where ${clean} would have kept the pawns together. Avoid isolated pawns when you can: no pawn can ever guard them.`,
        `Taking back with ${isolating} costs structure: ${poss(l.owner)} ${iso} ${l.isolated.length === 1 ? 'is' : 'are'} now isolated, and ${clean} kept ${l.isolated.length === 1 ? 'it' : 'them'} connected. An isolated pawn is a lasting target.`,
      ], k);
      return rotateStem([
        `Two ways to take back on ${l.square}: ${clean} keeps ${poss(l.owner)} pawns together, while ${isolating} leaves the ${iso} isolated. Avoid isolated pawns when you can.`,
        `On ${l.square} ${clean} is the structural recapture: ${isolating} would leave ${poss(l.owner)} ${iso} with no pawn beside ${l.isolated.length === 1 ? 'it' : 'them'}, a weakness for the rest of the game.`,
      ], k);
    }
    case 'rim-knight-theme': {
      // MMEL #17/#110: the knight jump to a4 (a5) while their a-pawn is still home.
      const hit = andList(l.hits.map((p) => `the ${PIECE_WORD[p.piece]} on ${p.square}`));
      const jump = `N${l.to}`;
      const kick = l.owner === 'w' ? '…a6 and …b5' : 'a3 and b4';
      if (l.event === 'played') return rotateStem([
        `${Poss(l.owner)} knight jumps to ${l.to} and hits ${hit}: a common theme while ${poss(l.owner === 'w' ? 'b' : 'w')} a-pawn still stands on ${l.aPawn}, since ${kick} is how that square gets taken away.`,
        `${jump} is a theme worth knowing: from ${l.to} the knight hits ${hit}, and it stays available as long as the a-pawn on ${l.aPawn} has not moved.`,
      ], k);
      return rotateStem([
        `Keep ${jump} in mind: the knight on ${l.knight} can jump to ${l.to} and hit ${hit}, a recurring idea while the a-pawn on ${l.aPawn} has not moved.`,
        `${Poss(l.owner)} knight on ${l.knight} has the ${l.to} jump, hitting ${hit}. It is a common theme, and it stays on the radar until the pawn on ${l.aPawn} moves.`,
      ], k);
    }
    case 'h-pawn-fianchetto': {
      // MMEL #133: against a fianchetto, the h-pawn push is the instinctive plan.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const verb = l.event === 'played' ? `${Poss(l.owner)} h-pawn goes to ${l.push}` : `${l.push} is available to ${poss(l.owner)} h-pawn`;
      return rotateStem([
        `${verb} against ${poss(foe)} fianchetto on ${l.bishop}: with ${poss(l.owner)} own king not castled on that wing, the h-pawn push is the natural plan, aiming to hit the pawn on ${l.gPawn} and open the h-file.`,
        `Against a fianchettoed bishop like the one on ${l.bishop}, think of the h-pawn first: ${verb}, and its next step hits the pawn on ${l.gPawn} to pry the h-file open.`,
      ], k);
    }
    case 'knight-pin-wait': {
      // Nd2N #209/#210/#42: Nf3 invites the pin on g4; hold the knight back until the bishop commits.
      const kn = PIECE_WORD.n;
      if (l.event === 'pin') return rotateStem([
        `${Poss(l.owner === 'w' ? 'b' : 'w')} bishop goes to ${l.bishop} and pins the ${kn} on ${l.knight} to the queen on ${l.queen}.${l.secondMove ? ' The bishop had already moved once, so the pin costs a tempo, yet it is strong enough to be worth one.' : ''}`,
        `The pin lands: the bishop on ${l.bishop} holds the ${kn} on ${l.knight} against the queen on ${l.queen}.${l.secondMove ? ' It is the bishop\'s second move, a tempo spent to get the pin in.' : ''}`,
      ], k);
      const nm = `N${l.knight}`;
      if (l.event === 'allows') return rotateStem([
        `${nm} lets the bishop on ${l.bishop} come to ${l.pinSquare} and pin the ${kn} to the queen on ${l.queen}. When you can, develop the other pieces first and play the knight there only after that bishop has committed.`,
        `With ${nm}, the pin on ${l.pinSquare} is on: the bishop from ${l.bishop} can tie the ${kn} to the queen on ${l.queen}. Holding the knight back until the bishop has chosen its square avoids that.`,
      ], k);
      return rotateStem([
        `${nm} can wait: played now, it lets the bishop on ${l.bishop} pin it on ${l.pinSquare} against the queen on ${l.queen}. Develop the other pieces first. If the bishop spends a move on its own, ${poss(l.owner)} knight comes out after.`,
        `No hurry with ${nm}: the bishop on ${l.bishop} is waiting to pin it to the queen on ${l.queen} from ${l.pinSquare}. Bring out the rest first and let the bishop commit before the knight goes there.`,
      ], k);
    }
    case 'bishop-before-pawn': {
      // Nd2N #205: the bishop must come out before the e-pawn step shuts it in.
      return rotateStem([
        `${Poss(l.owner)} bishop on ${l.bishop} cannot wait much longer: the other bishop needs the e-pawn to move, and the pawn on ${l.pawn} going to ${l.shut} would lock this one in. It has to come out first.`,
        `The bishop on ${l.bishop} should come out before the pawn on ${l.pawn} steps to ${l.shut}: that pawn move is needed to free the other bishop, and once it is made this bishop is shut behind it.`,
      ], k);
    }
    case 'queen-trade-defence': {
      // KwbA #47, Lkxw #70: a queen trade defends — no queen, far less mating danger.
      const why = l.reason === 'king'
        ? `${poss(l.owner === 'w' ? 'b' : 'w')} ${andList(l.attackers.map((p) => `${PIECE_WORD[p.piece]} on ${p.square}`))} bear on ${poss(l.owner)} king, and without a queen a mate becomes far less likely`
        : `even ${l.down === 1 ? 'a point' : `${l.down} points`} down, a queen trade is worth keeping on the table: it takes the sting out of their attacking chances`;
      return rotateStem([
        l.event === 'done' ? `The queens come off on ${l.square}, a trade as a defence: ${why}.` : `${Poss(l.owner)} queen on ${l.square} offers the trade, as a defence: ${why}.`,
        l.event === 'done' ? `Trading queens on ${l.square} is a defensive move as much as anything: ${why}.` : `The queen trade offered on ${l.square} defends: ${why}.`,
      ], k);
    }
    case 'mirror-opening': {
      // KwbA #2: the symmetrical start is the most basic kind of opening.
      return rotateStem([
        `…${l.move} mirrors White's move, and the board stays symmetrical: copying each other's pawn moves is the most basic way an opening starts.`,
        `With …${l.move} Black copies White, so the position is a mirror image. Symmetrical openings like this are the classical, basic starting point.`,
      ], k);
    }
    case 'f-pawn-early': {
      // KwbA #37: an early …f6 breaks the development rules.
      const diag = l.diagonal ? ` It also opens the diagonal toward the king on ${l.king}.` : '';
      const mv = l.owner === 'b' ? `…${l.pawn}` : l.pawn;
      return rotateStem([
        `${mv} breaks the basic rules of development: it brings no piece out and takes ${l.pawn}, the best square of the knight on ${l.knight}.${diag}`,
        `${mv} develops nothing, and it takes ${l.pawn} away from the knight on ${l.knight}: an early f-pawn step goes against the rules of the opening.${diag}`,
      ], k);
    }
    case 'discovered-checks': {
      // KAH #164: before a discovered check, list every one of them.
      const pc = `${poss(l.owner)} ${PIECE_WORD[l.mask.piece]} on ${l.mask.square}`;
      const list = andList([...l.moves]);
      return rotateStem([
        `${openSentence(pc)} can uncover check from the ${PIECE_WORD[l.checker.piece]} on ${l.checker.square} in ${countWord(l.moves.length)} ways: ${list}. Before playing a discovered check, look at every one of them.`,
        `There are ${countWord(l.moves.length)} discovered checks here (${list}), each moving ${pc} out of the line of the ${PIECE_WORD[l.checker.piece]} on ${l.checker.square}. List them all before choosing one.`,
      ], k) + (l.tail ? ` ${l.owner === student ? 'Their' : 'Your'} ${l.tail} hits the ${PIECE_WORD[l.checker.piece]} on ${l.checker.square}, the tail of the discovery: every one of those checks needs that ${PIECE_WORD[l.checker.piece]}.` : '') + (l.queenAway ? ` They look alarming, but none of them wins a piece or hits ${l.owner === student ? 'their' : 'your'} queen on ${l.queenAway}: the queen only needs to be far enough away.` : '');
    }
    case 'mate-square': {
      // Lkxw #157: the pawn guarded only by the king is the target; the queen squares that threaten mate on it.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const sqs = orList([...l.squares]);
      const safe = l.safe.length ? ` Of those, ${andList([...l.safe])} ${l.safe.length === 1 ? 'is' : 'are'} safe for the queen right now.` : ` Each of those squares is covered for now, so the queen needs one prepared.`;
      return rotateStem([
        `${Poss(foe)} pawn on ${l.target} is the target: ${poss(l.owner)} ${PIECE_WORD[l.line.piece]} on ${l.line.square} hits it and only the king on ${l.king} guards it, so a queen on ${sqs} would threaten mate by taking it.${safe}`,
        `Look at ${l.target}: hit by ${poss(l.owner)} ${PIECE_WORD[l.line.piece]} on ${l.line.square}, guarded by the king alone. A queen landing on ${sqs} would threaten to take there with mate.${safe}`,
      ], k);
    }
    case 'mate-defence': {
      // work-b29 (OMpu #160/#161/#167, QJ3Y #46): a mate threat with no answer, or with the queen as the only answer.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dot = (c: 'w' | 'b', san: string): string => `${c === 'b' ? '…' : ''}${san.replace(/[+#]$/, '')}`;
      const mate = dot(l.owner, l.mate);
      const def = foe === student ? 'you' : 'they';
      const core = l.kind === 'unstoppable'
        ? (l.delays.length ? `${mate} mate is threatened and nothing stops it for long, so the game is over.` : `${mate} mate is threatened and nothing stops it: every answer ${def} have still allows mate, so the game is over.`)
        : `${mate} mate is threatened, and the only way to stop it is to give up the queen (${orList(l.stops.map((x) => dot(foe, x)))}).`;
      const delay = l.delays.length ? ` ${orList(l.delays.map((x) => dot(foe, x.move)))} only ${l.delays.length > 1 ? 'delay' : 'delays'} it: ${dot(l.owner, l.delays[0].answer)} and the threat is back.` : '';
      return l.via ? `After ${dot(l.owner, l.via)}, ${core}${delay}` : `${openSentence(core)}${delay}`;
    }
    case 'forced-recapture': {
      // work-b29 (OMpu #109): the capture forces the recapture.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dot = (x: string): string => `${foe === 'b' ? '…' : ''}${x}`;
      const unit = l.capturer.piece === 'p' ? 'pawn' : PIECE_WORD[l.capturer.piece];
      return `${Poss(l.owner)} ${unit} on ${l.capturer.square} now hits ${named(foe, l.hits)}, so ${Subj(foe).toLowerCase()} are forced to take back: ${orList(l.ways.map(dot))}.`;
    }
    case 'bishop-one-square': return `With the pawn on ${l.pawn}, ${poss(l.owner)} bishop on ${l.bishop} can only come out to ${l.to}: a serviceable square, but the only one it has.`;
    // No count as the reason (voice check 2026-12-17: "nine of them"): the
    // long diagonals are the point, not the number of squares on them.
    case 'bishop-reach': return `${Poss(l.owner)} bishop on ${l.piece.square} stands on long, open diagonals from there.`;
    case 'check-gone': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      return `${foe === 'b' ? '…' : ''}${l.check} is no longer check: ${poss(l.owner)} ${l.by.piece === 'p' ? 'pawn' : PIECE_WORD[l.by.piece]} on ${l.block} now stands in the way.`;
    }
    case 'double-pawn-hit': return `${Poss(l.owner)} ${PIECE_WORD[l.piece.piece]} on ${l.piece.square} forks ${countWord(l.pawns.length)} pawns at once: ${andList(l.pawns)}.`;
    case 'threat-check-answer': {
      // work-b29 (OMpu #33/#34): their threat is no threat — a check picks the unit up.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dt = (c: 'w' | 'b', x: string): string => `${c === 'b' ? '…' : ''}${x}`;
      return `${dt(foe, l.threat)} would hit ${poss(l.owner)} ${PIECE_WORD[l.hits.piece]} on ${l.hits.square}, but it is no real threat, for a specific reason: ${dt(l.owner, l.answer)} answers it, a check that also hits the unit on ${l.unit} and wins it.`;
    }
    case 'mate-route': {
      // work-b29 (OMpu #167): the square the piece has to reach for the mate to become unstoppable.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dt = (x: string): string => `${l.owner === 'b' ? '…' : ''}${x.replace(/[+#]$/, '')}`;
      const end = l.kind === 'unstoppable' ? `${Subj(foe).toLowerCase()} cannot stop the mate${l.mate ? ` (${dt(l.mate)})` : ''}, and the game is over` : l.mate ? `the mate (${dt(l.mate)}) can only be stopped by giving up the queen` : `the only answer is to give up the queen, and the game is over`;
      return `Once ${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} from ${l.piece.square} reaches ${l.to} (${dt(l.move)}), ${end}.`;
    }
    case 'count-take': {
      // work-b29 purpose (AtNl #141/#256): the count is why the capture works.
      // Said on the board after the capture: the capturer by its move, the
      // others where they still stand.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const word = (n: number): string => (n === 1 ? 'one' : n === 2 ? 'two' : countWord(n));
      const by = (us: ReadonlyArray<{ square: string; piece: string }>, side: 'w' | 'b'): string => andList(us.map((u) => `${poss(side)} ${u.piece === 'p' ? 'pawn' : PIECE_WORD[u.piece]} on ${u.square}`));
      const unit = l.by.piece === 'p' ? 'pawn' : PIECE_WORD[l.by.piece];
      const more = l.attackers.length ? ` with ${word(l.attackers.length)} more behind it, ${by(l.attackers, l.owner)},` : '';
      return `${l.owner === 'b' ? '…' : ''}${l.move} works by the count: ${poss(l.owner)} ${unit} took on ${l.square}${more} against ${word(l.defenders.length)} ${l.defenders.length === 1 ? 'guard' : 'guards'}, ${by(l.defenders, foe)}. More attackers than defenders, so the last capture on ${l.square} is ${l.owner === student ? 'yours' : 'theirs'}.`;
    }
    case 'guard-off': {
      // work-b29 purpose (AtNl #148/#153): take the guard first, then the target it held.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dt = (c: 'w' | 'b', x: string): string => `${c === 'b' ? '…' : ''}${x}`;
      const tgt = `${poss(foe)} ${l.target.piece === 'p' ? 'pawn' : PIECE_WORD[l.target.piece]} on ${l.target.square}`;
      const after = l.retake ? `after ${dt(foe, l.retake)}, ` : '';
      return `${l.event === 'next' ? 'Next, ' : ''}${dt(l.owner, l.take)} takes the ${PIECE_WORD[l.guard.piece]} on ${l.guard.square}, a guard of ${tgt}: ${after}${l.target.square} is hit ${l.attackers === 1 ? 'once' : l.attackers === 2 ? 'twice' : `${countWord(l.attackers)} times`} and ${l.defenders === 0 ? 'not guarded at all' : `guarded only ${l.defenders === 1 ? 'once' : l.defenders === 2 ? 'twice' : `${countWord(l.defenders)} times`}`}, so ${dt(l.owner, l.next)} wins it next.`;
    }
    case 'decoy': {
      // work-b29 (OMpu #132/#310/#312): the unit is a decoy — taking it pulls a guard off the king's squares.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const unit = l.unit.piece === 'p' ? 'pawn' : PIECE_WORD[l.unit.piece];
      return `The ${unit} on ${l.unit.square} is a decoy: if ${foe === 'b' ? '…' : ''}${l.take}, ${poss(foe)} ${PIECE_WORD[l.guard.piece]} leaves ${l.guard.square}, where it guarded ${l.square}, and then ${named(l.owner, l.attackers)} bear on ${l.square}, next to ${poss(foe)} king.`;
    }
    case 'prepare-sac': {
      // work-b29 (QJ3Y #32/#34): a sacrifice on the king's cover works once a piece is ready to take back.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dot = (c: 'w' | 'b', x: string): string => `${c === 'b' ? '…' : ''}${x}`;
      return `${dot(l.owner, l.sac)} is a sacrifice to prepare, not to play yet: right now, after ${dot(foe, l.reply)}, nothing of ${l.owner === student ? 'yours' : 'theirs'} takes back on ${l.square}. ${orList(l.prepare.map((x) => dot(l.owner, x)))} first brings ${poss(l.owner)} ${PIECE_WORD[l.piece.piece]} in, so ${dot(foe, l.reply)} would be met by ${dot(l.owner, l.retake)}.`;
    }
    case 'break-shield': {
      // work-b29 (OE2p #95): taking the break with a pawn of the king's cover breaks the cover.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const take = `${foe === 'b' ? '…' : ''}${l.take}`;
      return `If ${take}, ${poss(foe)} pawn from ${l.target} leaves the cover in front of ${poss(foe)} king on ${l.king}: taking with that pawn wrecks the pawn structure around the king.`;
    }
    case 'break-queen-trade': {
      // work-b29 (QVw8 #21): the break and its exchange put the queens face to face.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dot = (c: 'w' | 'b', x: string): string => `${c === 'b' ? '…' : ''}${x}`;
      const where = l.line === 'file' ? `the ${l.queens[0][0]}-file` : l.line === 'rank' ? `the ${l.queens[0][1]}th rank` : 'the diagonal';
      return `After ${dot(foe, l.take)} ${dot(l.owner, l.retake)}, the queens face each other on ${where} with nothing between, so the push allows a queen trade.`;
    }
    case 'last-defender': {
      // work-b29 (QJ3Y #115): the one piece left next to an exposed king is the target.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return `${Poss(l.owner)} ${PIECE_WORD[l.by.piece]} on ${l.by.square} goes after ${poss(foe)} ${PIECE_WORD[l.defender.piece]} on ${l.defender.square}, the last defender around ${poss(foe)} king on ${l.king}: with it gone, no piece stands next to the king.`;
    }
    case 'blocked-battery': {
      // work-b29 (OE2p #114/#115/#116): the second attacker on the mate square is blocked by an own piece.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const dot = (san: string): string => `${l.owner === 'b' ? '…' : ''}${san}`;
      const lift = l.leaves.length ? ` ${orList(l.leaves.map(dot))} moves it with check.` : '';
      return `${Poss(l.owner)} queen on ${l.queen} and ${PIECE_WORD[l.line.piece]} on ${l.line.square} both aim at ${l.target}, which only ${poss(foe)} king guards. ${Poss(l.owner)} ${PIECE_WORD[l.blocker.piece]} on ${l.blocker.square} stands in the ${PIECE_WORD[l.line.piece]}'s way: once it leaves ${l.blocker.square}, ${unmarked(dot(l.mate))} is mate.${lift}`;
    }
    default: return renderBoardIdeaLesson(l, student, boardKey);
  }
}

// ── BOARD IDEAS (Builder b19, work-b19: games 31–34) ────────────────────────
// `boardIdeaLessons` returns the state and its pieces; this writes the lesson.
// One core phrase per lesson in every rotation, the frame rotated on the board.
export function renderBoardIdeaLesson(l: import('./boardIdeaLessons').BoardIdeaLesson, student: 'w' | 'b', boardKey: string): string {
  const k = stemKeyOf(`${boardKey}|${l.id}`);
  const poss = (c: 'w' | 'b'): string => (c === student ? 'your' : 'their');
  const Poss = (c: 'w' | 'b'): string => (c === student ? 'Your' : 'Their');
  const mv = (c: 'w' | 'b', san: string): string => `${c === 'b' ? '…' : ''}${san}`;
  const piece = (p: { square: string; piece: string }): string => `${PIECE_WORD[p.piece]} on ${p.square}`;
  switch (l.id) {
    case 'king-decoy': {
      // OE2p #29/#41–#44: the decoy of the king off its queen, and what still stops it.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const decoy = mv(l.owner, l.decoy); const take = mv(foe, l.take);
      const others = l.guards.filter((g) => g.piece !== 'k');
      const guarded = others.length
        ? `${Poss(foe)} queen on ${l.queen} is guarded ${others.length === 1 ? 'twice' : `${countWord(others.length + 1)} times`}: by the ${andList(others.map(piece))} and by the king on ${l.king}.`
        : `${Poss(foe)} queen on ${l.queen} is guarded by the king on ${l.king} alone.`;
      if (l.event === 'works') {
        const step = l.stepUp.length ? ` The king can still step to ${orList([...l.stepUp])} instead of taking, and keep guarding the queen.` : '';
        return rotateStem([
          `${guarded} ${decoy} decoys the king away: after ${take}, ${mv(l.owner, `Qx${l.queen}`)} takes the queen.${step}`,
          `${decoy} drags the king off its queen. ${guarded} After ${take} the queen on ${l.queen} is left to ${poss(l.owner)} queen.${step}`,
        ], k);
      }
      const why: string[] = [];
      if (l.blockers.length) why.push(`the line between the queens is shut by ${andList([...l.blockers])}`);
      if (l.stillGuards.length) why.push(`the ${andList(l.stillGuards.map(piece))} still ${l.stillGuards.length === 1 ? 'guards' : 'guard'} the queen, so ${l.stillGuards.length === 1 ? 'it has' : 'they have'} to leave first`);
      const not = why.length ? ` It does not work yet: ${andList(why)}.` : '';
      return rotateStem([
        `${decoy} is no threat yet: after ${take} the ${PIECE_WORD[l.piece.piece]} is simply gone for a pawn. The idea is to decoy the king away from the queen on ${l.queen}. ${guarded}${not}`,
        `${guarded} That is why ${decoy} does not threaten anything right now: the point would be to decoy the king off the queen, but after ${take} the ${PIECE_WORD[l.piece.piece]} is just lost.${not}`,
      ], k);
    }
    case 'bishop-squares': {
      // OE2p #22, OMpu #53: the home bishop's choice of squares.
      const b = `${poss(l.owner)} bishop on ${l.bishop}`;
      if (l.event === 'choice') {
        const opts = l.active.map((a) => `${a.square}, where it hits ${andList(a.hits.map((h) => `${l.owner === student ? 'their' : 'your'} ${piece(h)}`))}`);
        return rotateStem([
          `${openSentence(b)} has two squares to consider: ${opts.join(', and ')}.`,
          `Where does ${b} go? Two squares to consider: ${opts.join(', or ')}.`,
        ], k);
      }
      return rotateStem([
        `${openSentence(b)} is the last minor piece at home, and it can be developed to a wide variety of squares: ${andList([...l.squares])}.`,
        `Only ${b} is still at home, with a wide variety of squares to choose from: ${andList([...l.squares])}.`,
      ], k);
    }
    case 'f-lever': {
      // OE2p #90/#94/#178: the f-pawn push that opens the f-file toward the king.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const takers = andList(l.takers.map((s) => `the pawn on ${s}`));
      const rook = l.rook ? `${poss(l.owner)} rook on ${l.rook} is waiting behind it` : `once ${l.owner === student ? 'you castle' : 'they castle'}, the rook on ${l.owner === 'w' ? 'f1' : 'f8'} is waiting behind it`;
      return rotateStem([
        `${Poss(l.owner)} pawn on ${l.pawn} is a lever: next comes ${mv(l.owner, l.push)}, offered as a sacrifice to ${takers}. Taken or not, it opens the f-file toward ${poss(foe)} king on ${l.king}, and ${rook}.`,
        `The plan with the pawn on ${l.pawn} is ${mv(l.owner, l.push)}, a pawn offered to ${takers}, to open the f-file as a route to ${poss(foe)} king on ${l.king}: ${rook}.`,
      ], k);
    }
    case 'h-pawn-sac': {
      // OMpu #81/#83, QVw8 #177, QJ3Y #39: the sacrifice on h6 (h3) and the battery behind it.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const sac = `${mv(l.owner, `Bx${l.pawn}`)} ${mv(foe, `gx${l.pawn}`)}`;
      const target = `${Poss(foe)} pawn on ${l.pawn} is guarded only by the pawn on ${l.guard}, and ${poss(l.owner)} bishop on ${l.bishop} is aimed at it.`;
      if (l.event === 'ready') {
        return rotateStem([
          `${target} With the queen on ${l.queen} behind the bishop, the battery is built: ${sac} lets the queen land on ${l.pawn}, next to ${poss(foe)} king on ${l.king}. That sacrifice is ready if the conditions are right.`,
          `The battery is built: ${poss(l.owner)} queen on ${l.queen} stands behind the bishop on ${l.bishop}. ${target} After ${sac} the queen lands on ${l.pawn}, beside the king on ${l.king}, so the sacrifice on ${l.pawn} is ready if the conditions are right.`,
        ], k);
      }
      return rotateStem([
        `${target} ${mv(l.owner, `Q${l.via[0]}`)} would put the queen behind the bishop and build the battery, preparing the sacrifice on ${l.pawn}: after ${sac} the queen lands on ${l.pawn}, next to the king on ${l.king}.`,
        `The sacrifice on ${l.pawn} can be prepared. ${target} The queen goes behind the bishop first (${orList(l.via.map((s) => mv(l.owner, `Q${s}`)))}), so that after ${sac} the queen lands on ${l.pawn}.`,
      ], k) + (l.cover.length
        // OMpu #264: the order — the battery before the sacrifice, or the defender covers h6 in time.
        ? ` Taking on ${l.pawn} first is premature: after ${sac} the queen is not behind the bishop yet, and ${orList(l.cover.map((c) => mv(foe, c.san)))} covers ${l.pawn} in time. The battery comes first.`
        : '');
    }
    case 'guard-first': {
      // QJ3Y #66: the move order — take the guard first, then recapture; the other order lets it take back.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const first = mv(l.owner, l.first); const then = mv(l.owner, l.then); const answer = mv(foe, l.answer);
      const guard = `${poss(foe)} ${piece(l.guard)}`;
      const gain = l.wins >= 3 ? 'wins material' : 'wins a pawn';
      if (l.event === 'played') {
        return rotateStem([
          `The move order matters: ${first} first takes ${guard}, the piece that guards ${l.square}. ${then} at once would run into ${answer}, which ${gain}. With the guard gone, ${then} is safe.`,
          `${first} comes first for a reason: ${then} straight away lets ${guard} take back with ${answer}, which ${gain}. Take the guard first, then ${then}.`,
        ], k);
      }
      // The imperative is the student's own order; theirs is said as theirs (v6b F14).
      if (l.owner !== student) {
        return rotateStem([
          `Their move order: ${first} takes ${guard} first, then ${then}. ${then} at once would run into ${answer}, which ${gain}.`,
          `For them it is ${first} before ${then}: the other way round, ${guard} takes back with ${answer} and ${gain}.`,
        ], k);
      }
      return rotateStem([
        `Mind the move order: take ${guard} first with ${first}, then ${then}. ${then} at once runs into ${answer}, which ${gain}.`,
        `${first} before ${then}: the other way round, ${guard} takes back with ${answer} and ${gain}.`,
      ], k);
    }
    case 'past-guard': {
      // QJ3Y #65/#66: the earlier capture took the guard so the other capture could follow.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${mv(l.owner, l.first)} came first for a reason: the ${piece(l.guard)} was the problem, guarding ${l.square}. ${mv(l.owner, l.then)} at once would have run into ${mv(foe, l.answer)}, so the ${PIECE_WORD[l.guard.piece]} had to be taken first to be able to take back on ${l.square}.`,
        `${Poss(foe)} ${piece(l.guard)} was the problem for ${mv(l.owner, l.then)}: it guarded ${l.square}. That is why ${mv(l.owner, l.first)} came first, to be able to recapture on ${l.square}.`,
      ], k);
    }
    case 'pin-purpose': {
      // QJ3Y #64: the bishop came to pin; then it took.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const what = `${poss(foe)} ${piece(l.pinned)} to the ${PIECE_WORD[l.behind.piece]} on ${l.behind.square}`;
      return l.take
        ? rotateStem([
          `The idea of ${mv(l.owner, l.arrival)} was to pin ${what}, and ${mv(l.owner, l.take)} cashed it in.`,
          `${mv(l.owner, l.arrival)} came to pin ${what}. ${openSentence(mv(l.owner, l.take))} then took the pinned piece.`,
        ], k)
        : rotateStem([
          `The idea of ${mv(l.owner, l.arrival)} is to pin ${what}.`,
          `${mv(l.owner, l.arrival)} pins ${what}: that is the idea of the move.`,
        ], k);
    }
    case 'diagonal-opened': {
      // OE2p #136: the pawn move that opened the bishop's diagonal.
      return rotateStem([
        `${mv(l.owner, l.move)} opened the diagonal of ${poss(l.owner)} bishop on ${l.bishop}: it now sees as far as ${l.reach}.`,
        `With ${mv(l.owner, l.move)}, ${poss(l.owner)} bishop on ${l.bishop} has its diagonal open, all the way to ${l.reach}.`,
      ], k);
    }
    case 'opens-king-diagonal': {
      // 25w #139: the pawn left the diagonal in front of its own king.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const ch = orList(l.checks.map((x) => mv(foe, x)));
      return rotateStem([
        `${mv(l.owner, l.move)} creates a weakness on the diagonal to ${poss(l.owner)} king on ${l.king}: with the pawn gone from ${l.opened}, ${ch} now comes with check.`,
        `With ${mv(l.owner, l.move)}, the pawn leaves ${l.opened}, and the diagonal to ${poss(l.owner)} king on ${l.king} is a weakness: ${ch} gives check.`,
      ], k);
    }
    case 'pawn-on-bishop-colour': {
      // 3XUh #94: the pawn lands on its own bishop's colour.
      const colour = l.dark ? 'dark' : 'light';
      return rotateStem([
        `${mv(l.owner, l.move)} puts the pawn on ${withArticle(colour)} square, the colour of ${poss(l.owner)} own bishop on ${l.bishop}: it takes ${andList(l.lost)} from the bishop.`,
        `With ${mv(l.owner, l.move)}, ${poss(l.owner)} pawn stands on ${l.pawn}, ${withArticle(colour)} square, in the way of ${poss(l.owner)} bishop on ${l.bishop}, which no longer reaches ${andList(l.lost)}.`,
      ], k);
    }
    case 'granite-bishop': {
      // 25w #4: the long-diagonal bishop runs into a pawn a pawn guards.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const g = andList(l.guards.map((x) => `the pawn on ${x}`));
      return rotateStem([
        `${cap(poss(l.owner))} bishop on ${l.bishop} bites on granite: its long diagonal runs into ${poss(foe)} pawn on ${l.pawn}, and ${g} guards it.`,
        `The long diagonal of ${poss(l.owner)} bishop on ${l.bishop} stops at ${poss(foe)} pawn on ${l.pawn}, and ${g} guards it: the bishop hits granite.`,
      ], k);
    }
    case 'underpromote-mate': {
      const p = PIECE_WORD[l.piece];
      const also = l.queenToo ? ` A queen would mate too, but a queen is not always needed.` : ` Here a queen would not even mate: the ${p} is the only promotion that does.`;
      return rotateStem([
        `Promoting to ${withArticle(p)} gives checkmate: do not be afraid to promote to ${withArticle(p)} when it is mate.${also}`,
        `The ${p} on ${l.square} mates. Do not be afraid to promote to ${withArticle(p)} when it is mate.${also}`,
      ], k);
    }
    case 'dislodge-guard': {
      // J4W #120–#127: the "type two" undefended piece — guarded once, and the guard can be driven off.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const g = l.guard.piece === 'k' ? 'the king' : `the ${PIECE_WORD[l.guard.piece]} on ${l.guard.square}`;
      const p = PIECE_WORD[l.target.piece];
      return rotateStem([
        `${Poss(foe)} ${p} on ${l.target.square} has a lone defender, ${g}. It is easy to overlook, because it looks defended, but a piece with one defender can still be in trouble: a lone defender can be chased off, hit, deflected or lured away, and each of those leaves its charge bare. This move drives ${g} away, and whatever they answer, the ${p} is left completely undefended and ${mv(l.owner, l.take)} wins it.`,
        `A piece with one defender can still be in trouble: ${poss(foe)} ${p} on ${l.target.square} has a lone defender, ${g}, and a lone defender can be chased off, hit, deflected or lured away. It is easy to overlook, because it looks defended. Once this move drives ${g} away, the ${p} is left completely undefended, and ${mv(l.owner, l.take)} wins it.`,
      ], k);
    }
    case 'removes-defender': {
      const foe = l.owner === 'w' ? 'b' : 'w';
      const after = l.recapture ? ` Even after ${mv(foe, l.recapture)}, it is attacked more than it is defended.` : '';
      return rotateStem([
        // The guard is gone from the board the sentence is read on: named by
        // what the move did to it, never as a piece standing on its square.
        `Taking on ${l.guard.square} removes the defender of ${poss(foe)} ${PIECE_WORD[l.target.piece]} on ${l.target.square}: the ${PIECE_WORD[l.guard.piece]} it takes was its guard.${after}`,
        `The ${PIECE_WORD[l.guard.piece]} taken on ${l.guard.square} was the defender of ${poss(foe)} ${PIECE_WORD[l.target.piece]} on ${l.target.square}, so the capture removes the defender.${after}`,
      ], k);
    }
    case 'gives-up-square': {
      // QJ3Y #31: the guard of a square by the king walks away, and their knight can jump in.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const weak = l.shield <= 2 ? ` ${Poss(l.owner)} king on ${l.king} is left very weak.` : '';
      return rotateStem([
        `With the ${PIECE_WORD[l.piece.piece]} gone to ${l.piece.square}, ${l.owner === student ? 'you give' : 'they give'} up control of ${l.square}: ${poss(foe)} knight on ${l.knight} can jump there now, next to the king.${weak}`,
        `${Poss(l.owner)} ${PIECE_WORD[l.piece.piece]} no longer guards ${l.square}, so ${poss(foe)} knight on ${l.knight} gets in there, close to the king on ${l.king}.${weak}`,
      ], k);
    }
    case 'home-piece-blocks': {
      // OE2p #160–#162: the same trick with the blocking piece still at home.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const p = PIECE_WORD[l.blocker.piece];
      return rotateStem([
        `This is not the same as the earlier moment. With ${poss(foe)} ${p} on ${l.home} instead of ${l.blocker.square}, ${mv(l.owner, l.check)} would come with check and take the queen back: blocking with ${mv(foe, l.block)} loses it to ${mv(l.owner, l.take)}. With the ${p} on ${l.blocker.square}, none of that works.`,
        `With the ${p} on ${l.blocker.square}, none of that works: it blocks the line. Were it still on ${l.home}, ${mv(l.owner, l.check)} would come with check, and blocking with ${mv(foe, l.block)} would drop the queen to ${mv(l.owner, l.take)}.`,
      ], k) + (l.still ? ` ${mv(l.owner, l.still)} can still be played, but without the check it loses all its effectiveness.` : '');
    }
    case 'castled-trick': {
      // QVw8 #147: the trick that needs a check, and the castled king that takes the check away.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const seq = l.line.map((m, i) => mv(i % 2 === 0 ? l.owner : foe, m)).join(' ');
      return rotateStem([
        `With ${poss(foe)} king castled, the trick ${seq} no longer comes with check (with the king on ${l.home}, ${andList(l.checks.map((m) => mv(l.owner, m)))} would be check), so ${mv(foe, l.wins)} wins a piece.`,
        `Castling took the sting out of ${seq}: the moves are no longer check (they would be with the king on ${l.home}), and ${mv(foe, l.wins)} wins a piece at the end.`,
      ], k);
    }
    case 'knight-outpost': {
      // OMpu #215/#216: the knight on an outpost is fine there, and the pawn step that cements it.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `${Poss(l.owner)} knight on ${l.knight} is fine there: no pawn of ${poss(foe)}s can ever chase it, and ${orList([...l.cement])} would cement the outpost.`,
        `The square here is ${l.knight}, and ${poss(l.owner)} knight on it is fine: no pawn can ever kick it, and ${orList([...l.cement])} would cement the outpost.`,
      ], k);
    }
    case 'home-knight-roads': {
      // OMpu #238: the home knight's roads back into the game.
      const far = l.three.length ? `, or even ${orList([...l.three])}` : '';
      return rotateStem([
        `${Poss(l.owner)} knight on ${l.knight} is still at home, but it can reach ${orList([...l.two])}${far}.`,
        `The knight on ${l.knight} has roads back into the game: ${orList([...l.two])} in two moves${far}.`,
      ], k);
    }
    case 'knight-road': {
      // QJ3Y #15/#16: a strong square for the knight, two moves away, and what covers it for now.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const via = orList([...l.via]);
      const hits = andList(l.hits.map((p) => `${poss(foe)} ${piece(p)}`));
      const cover = l.covered.length ? ` For now ${andList(l.covered.map((p) => `the ${piece(p)}`))} ${l.covered.length === 1 ? 'covers' : 'cover'} ${l.to}, so it is not there yet.` : '';
      if (l.weakPawn) {
        const one = l.hits.length === 1;
        return `${Poss(l.owner)} knight on ${l.knight} has a road to ${l.to} through ${via}: no pawn can hit it there, and from ${l.to} it presses on ${poss(foe)} ${one ? 'pawn' : 'pawns'} on ${andList(l.hits.map((p) => p.square))}, which no pawn guards.${cover}`;
      }
      return rotateStem([
        `${l.to} is a strong square for ${poss(l.owner)} knight on ${l.knight}, though not immediately: via ${via} it gets there in two moves, and from ${l.to} it hits ${hits}, by the king on ${l.king}.${cover}`,
        `${Poss(l.owner)} knight on ${l.knight} has a road to ${l.to} through ${via}: no pawn can hit it there, and it would hit ${hits}, near the king on ${l.king}.${cover}`,
      ], k);
    }
    case 'allows-mate': {
      // OE2p #118: the move allows mate in two — a check that must be answered, then mate.
      const foe = l.owner === 'w' ? 'b' : 'w';
      return rotateStem([
        `That allows mate in two: after ${mv(l.owner, l.check)}, ${l.owner === student ? 'they have' : 'you have'} to answer the check (${mv(foe, l.reply)}), and ${unmarked(mv(l.owner, l.mate))} is checkmate.`,
        `Now ${mv(l.owner, l.check)} comes with check. ${l.owner === student ? 'They must' : 'You must'} respond to it (${mv(foe, l.reply)}), and then ${mv(l.owner, l.mate)} delivers checkmate.`,
      ], k);
    }
    case 'passive-side': {
      // OMpu #75/#234, QVw8 #181: one side much more passive; its stuck pieces, clumped when they crowd together.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const stuck = andList(l.stuck.map((p) => piece(p)));
      const clump = l.clumped ? ' They are clumped together on the back ranks, in each other\'s way.' : '';
      return rotateStem([
        `${Poss(l.owner)} pieces are much more passive than ${poss(foe)}s: the ${stuck} ${l.stuck.length === 1 ? 'has' : 'have'} almost nowhere to go.${clump}`,
        `${l.owner === student ? 'You are' : 'They are'} much more passive here. The ${stuck} ${l.stuck.length === 1 ? 'has' : 'have'} two squares at most.${clump}`,
      ], k);
    }
    case 'kick-route': {
      // QVw8 #200/#201: the kick sends the knight down its road toward the kicker's king.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const reach = orList([...l.reaches]);
      return rotateStem([
        `${mv(l.owner, l.pawn)} kicks ${poss(foe)} knight on ${l.knight}, and that helps it reach ${l.via}. From ${l.via} the knight gets access to ${reach}, close to ${poss(l.owner)} king on ${l.king}.`,
        `${Poss(foe)} knight on ${l.knight} is kicked by ${mv(l.owner, l.pawn)} and heads for ${l.via}: from there it gets access to ${reach}, near ${poss(l.owner)} king on ${l.king}.`,
      ], k);
    }
    case 'unmask-bishop': {
      // OMpu #90, OE2p #185: the pawn push that opens the bishop onto the squares around their king.
      const foe = l.owner === 'w' ? 'b' : 'w';
      const sees = andList([...l.sees]);
      const b = `${poss(l.owner)} bishop on ${l.bishop}`;
      if (l.event === 'played') {
        return rotateStem([
          `${mv(l.owner, l.push)} opens the diagonal of ${b}: it now sees ${sees}, next to ${poss(foe)} king on ${l.king}.`,
          `With the pawn gone from ${l.pawn}, ${b} looks at ${sees}, right by ${poss(foe)} king on ${l.king}. That is what the push was for.`,
        ], k);
      }
      if (l.event === 'when-free' && l.blocker) {
        const blocker = l.blocker;
        return rotateStem([
          `${Poss(l.owner)} pawn on ${l.pawn} blocks ${b}. When ${poss(foe)} ${piece(blocker)} moves, ${mv(l.owner, l.push)} opens the bishop onto ${sees}, next to the king on ${l.king}.`,
          `Once ${poss(foe)} ${PIECE_WORD[blocker.piece]} leaves ${l.push}, the push ${mv(l.owner, l.push)} opens ${b} onto ${sees}, by the king on ${l.king}.`,
        ], k);
      }
      return rotateStem([
        `${mv(l.owner, l.push)} would open the diagonal of ${b} onto ${sees}, next to ${poss(foe)} king on ${l.king}.`,
        `${Poss(l.owner)} pawn on ${l.pawn} stands in front of ${b}: push it to ${l.push} and the bishop sees ${sees}, by the king on ${l.king}.`,
      ], k);
    }
  }
}

/** A PERPETUAL INSIDE A LINE (`repeatingChecks.perpetualInLine`): the line's
 *  moves before the checks (`path`, already dotted, the first one the try
 *  when `isTry`), who checks, from where, and whether the checks-only search
 *  proved it (`forced`) or the engine's line shows the checks coming back. */
export function renderLinePerpetual(t: { mine: boolean; isTry: boolean; path: readonly string[]; piece: string | null; squares: readonly string[]; king: string; forced: boolean; boardKey: string; escapes?: ReadonlyArray<{ san: string; black: boolean; why: 'mate' | 'block-hit'; mate?: string; square?: string; hits?: number }> }): string {
  const own = t.mine ? 'your' : 'their';
  const other = t.mine ? 'their' : 'your';
  const who = t.piece ? `${own} ${t.piece}` : `${own} pieces`;
  const from = andList([...t.squares]);
  const lead = t.isTry ? `If ${t.path.join(' ')}` : `After ${t.path.join(' ')}`;
  const tail = t.forced
    ? rotateStem([
      `${who} checks from ${from} and ${other} king on ${t.king} cannot get away: a perpetual.`,
      `${other} king on ${t.king} has no shelter from ${who}, which checks from ${from} again and again. That is a perpetual check.`,
    ], stemKeyOf(t.boardKey))
    : rotateStem([
      `${who} keeps checking from ${from}, and the engine's line ends in a draw by repeated checks.`,
      `${who} goes back and forth checking from ${from}, and the engine scores the line as a draw: a perpetual check.`,
    ], stemKeyOf(t.boardKey));
  // Why the king cannot get out of the checks: each way out that fails at once.
  const dot = (san: string, black: boolean): string => `${black ? '…' : ''}${san}`;
  const mates = (t.escapes ?? []).filter((e) => e.why === 'mate');
  const blocks = (t.escapes ?? []).filter((e) => e.why === 'block-hit');
  const out: string[] = [];
  if (mates.length) out.push(`The king cannot run: ${andList(mates.map((e) => `${dot(e.san, e.black)} is met by ${dot(e.mate ?? '', !e.black)}`))}.`);
  if (blocks.length) out.push(`Blocking fails too: ${andList(blocks.map((e) => `${dot(e.san, e.black)} puts a piece on ${e.square}, which is attacked ${e.hits === 2 ? 'twice' : `${e.hits} times`}`))}.`);
  return `${lead}, ${tail}${out.length ? ` ${out.join(' ')}` : ''}`;
}

/** A KNIGHT FORK ALREADY STANDING (`latentFork.standingKnightFork`): the
 *  knight, the pieces it hits (by name, `targets` already grouped), the side
 *  that has to answer it to move. */
export function renderStandingFork(t: { mine: boolean; square: string; targets: string; boardKey: string }): string {
  return t.mine
    ? rotateStem([
      `Your knight on ${t.square} already forks ${t.targets}: they cannot get both out of its reach, so one of them falls for at most the knight.`,
      `Look at your knight on ${t.square}: it hits ${t.targets} at once, and they can move only one of them.`,
    ], stemKeyOf(t.boardKey))
    : rotateStem([
      `Their knight on ${t.square} already forks ${t.targets}: you cannot get both out of its reach, so one of them falls for at most the knight.`,
      `Their knight on ${t.square} hits ${t.targets} at once, and you can move only one of them.`,
    ], stemKeyOf(t.boardKey));
}

/** A WING CRIPPLED BY A DOUBLED PAIR (`harmlessWeakPawns.crippledWing`): as
 *  many pawns as the other side there, on fewer files, so no passed pawn can
 *  come from that wing. */
export function renderCrippledWing(t: { mine: boolean; wing: string; pawns: readonly string[]; doubled: string; theirs: number; files: number; boardKey: string }): string {
  const own = t.mine ? 'Your' : 'Their';
  const other = t.mine ? 'their' : 'your';
  const n = countWord(t.pawns.length);
  const f = countWord(t.files);
  const m = countWord(t.theirs);
  return rotateStem([
    `${own} ${t.wing} pawns on ${andList([...t.pawns])} are crippled: the ${t.doubled}-pawns are doubled, so ${n} pawns do the work of ${f} against ${other} ${m}, and pushing alone they cannot make a passed pawn there.`,
    `${own} ${n} pawns on the ${t.wing}, ${andList([...t.pawns])}, stand on only ${f} files because of the doubled ${t.doubled}-pawns. Against ${other} ${m} there, pushing them cannot make a passed pawn, so that wing gives ${t.mine ? 'you' : 'them'} no pawn play.`,
  ], stemKeyOf(t.boardKey));
}

/** A GUARD A LOADED LINE TIES (`tiedDefender.loadedLoneGuards`): the unit, its
 *  one guard, the slider behind its own pawn. `mine`: the slider is the
 *  student's. */
export function renderLoadedGuard(t: { mine: boolean; target: string; targetSq: string; guard: string; guardSq: string; slider: string; sliderSq: string; blocker: string; boardKey: string }): string {
  const own = t.mine ? 'their' : 'your';
  const hold = t.mine ? 'your' : 'their';
  const Own = t.mine ? 'Their' : 'Your';
  return rotateStem([
    `${Own} ${t.target} on ${t.targetSq} has one guard, the ${t.guard} on ${t.guardSq}, and ${hold} ${t.slider} on ${t.sliderSq} already aims at it from behind ${hold} pawn on ${t.blocker}. Once that pawn moves, the ${t.guard} cannot leave without dropping the ${t.target}.`,
    `${hold === 'your' ? 'Your' : 'Their'} ${t.slider} on ${t.sliderSq} sits behind ${hold} pawn on ${t.blocker}, aimed at ${own} ${t.target} on ${t.targetSq}. The ${t.target}'s only guard is the ${t.guard} on ${t.guardSq}, so that ${t.guard} is tied to it.`,
  ], stemKeyOf(t.boardKey));
}

/** The retake that brings their rook into the attack (`tradeQuality.recaptureRookJoins`),
 *  as a clause: `you` — the trade is the student's. */
export function rookJoinsWhy(from: string, to: string, you: boolean): string {
  return `taking back brings ${you ? 'their' : 'your'} rook from ${from} to ${to}, much closer to ${you ? 'your' : 'their'} king`;
}

/** A trade made while ahead whose retake brings their rook into the attack:
 *  the trade helps the count and still costs something. */
export function renderTradeAheadRookJoins(subject: string, you: boolean, why: string): string {
  return rotateStem([
    // THE VERDICT COMES WITH THE CATCH (David 2026-12-15: "So was the trade
    // good or bad?"): this branch is reached only when the engine finds the
    // trade sound, so the sentence says so before it names the cost.
    `${subject} trades pieces while ${you ? "you're" : "they're"} ahead, and it is a sound trade: every piece that comes off leaves ${you ? 'them' : 'you'} less to attack with. The catch: ${why}, so the attack is not over.`,
    `${subject} trades pieces while ${you ? "you're" : "they're"} ahead, and it is right to: every piece that comes off leaves ${you ? 'them' : 'you'} less to attack with. The catch: ${why}.`,
  ], stemKeyOf(`${subject}|${why}`));
}

// ───────────── THE HOLES A PAWN LEFT (`findPawnLeftHoles`, read by the
// colour-complex computer): his "…b6 weakened the light squares, where the
// light bishop presses".
export function renderPawnLeftHoles(h: { side: 'w' | 'b'; file: string; home: string; complex: 'light' | 'dark'; squares: readonly string[]; bishop: string | null; hit: readonly string[]; fix?: { from: string; route: readonly string[] } }, student: 'w' | 'b', stem: number): string {
  const owner = h.side === student ? 'your' : 'their';
  const Owner = h.side === student ? 'Your' : 'Their';
  const bOwner = h.side === student ? 'their' : 'your';
  const [a, b] = h.squares;
  if (h.fix) {
    const moves = h.fix.route.map((sq) => `${h.side === 'b' ? '…' : ''}B${sq}`);
    return rotateStem([
      `${Owner} ${h.file}-pawn has left ${h.home}, so ${a} and ${b} are ${h.complex}-square holes. The fianchetto fixes that: ${andList(moves)} put ${owner} bishop on ${h.home}, covering both.`,
      `With ${owner} ${h.file}-pawn off ${h.home}, ${a} and ${b} are holes. A fianchetto covers them: ${andList(moves)} bring ${owner} bishop from ${h.fix.from} to ${h.home}.`,
    ], stem);
  }
  // the bishop is said on the holes it bears on now, never on both when it reaches one
  const on = h.hit.length >= h.squares.length ? 'them' : andList(h.hit);
  return rotateStem([
    `${Owner} ${h.file}-pawn has left ${h.home}: ${a} and ${b} are ${h.complex}-square holes no pawn of ${owner === 'your' ? 'yours' : 'theirs'} can cover, and ${bOwner} bishop on ${h.bishop} bears on ${on}.`,
    `With ${owner} ${h.file}-pawn off ${h.home}, ${a} and ${b} are ${h.complex}-square holes, and ${bOwner} bishop on ${h.bishop} presses on ${on}.`,
  ], stem);
}

/** THE SQUARE A PAWN WENT PAST (`findPawnPassedHoles`, gaps-r7 QVw8 #261/#262). */
export function renderPawnPassedHole(h: { side: 'w' | 'b'; pawn: string; square: string; complex: 'light' | 'dark'; by: 'knight' | 'bishop' }, student: 'w' | 'b', stem: number): string {
  const mine = h.side === student;
  const Owner = mine ? 'Your' : 'Their';
  const owner = mine ? 'your' : 'their';
  const other = mine ? 'their' : 'your';
  const minor = h.by === 'knight' ? `${other} knight` : `${other} bishop`;
  return rotateStem([
    `${Owner} pawn on ${h.pawn} has gone past ${h.square}, so no pawn of ${mine ? 'yours' : 'theirs'} covers it any more, and with no ${h.complex}-squared bishop ${owner} ${h.complex} squares are weak: ${minor} can settle on ${h.square}.`,
    `With ${owner} pawn on ${h.pawn} pushed past it, ${h.square} has lost its pawn guard for good. ${Owner} ${h.complex} squares are weakened, and ${h.square} is a square for ${minor}.`,
  ], stem);
}

/** THE LEVER THAT IS SHUT (`breakReady.leversShut`): the two-square push
 *  lands where the two pawns it would strike both cover it. */
export function renderLeverShut(l: { side: 'w' | 'b'; pawn: string; square: string; by: readonly string[] }, student: 'w' | 'b', stem: number): string {
  const mine = l.side === student;
  const push = `${l.side === 'b' ? '…' : ''}${l.square[0]}${l.square[1]}`;
  const foe = mine ? 'their' : 'your';
  return rotateStem([
    `${push} is no break for ${mine ? 'you' : 'them'}: ${foe} pawns on ${l.by[0]} and ${l.by[1]} both cover ${l.square}.`,
    `${mine ? 'Your' : 'Their'} ${l.pawn[0]}-pawn has no lever on ${l.square}: ${foe} pawns on ${l.by[0]} and ${l.by[1]} both cover it.`,
  ], stem);
}

/** HIS PLAIN JUDGEMENT WORDS from the engine's numbers (`engineJudgements`, Builder b19 r3). */
export function renderEngineJudgement(j: import('./engineJudgements').EngineJudgement, student: 'w' | 'b', boardKey: string): string {
  const k = stemKeyOf(`${boardKey}|judge|${j.kind}`);
  const who = (c: 'w' | 'b'): string => (c === student ? 'you' : 'they');
  const Who = (c: 'w' | 'b'): string => (c === student ? 'You' : 'They');
  const poss = (c: 'w' | 'b'): string => (c === student ? 'your' : 'their');
  switch (j.kind) {
    case 'sacrifice': {
      const down = j.down >= 5 ? 'more than a piece' : j.down >= 3 ? 'a piece' : 'a piece for a pawn';
      const them = (c: 'w' | 'b'): string => (c === student ? 'you' : 'them');
      const other = j.side === 'w' ? 'b' : 'w';
      return j.verdict === 'dubious'
        ? rotateStem([
          `This sacrifice is dubious: ${who(j.side)} are ${down} down, and the engine still has ${them(other)} better.`,
          `The sacrifice does not quite pay: ${down} down, ${who(j.side)} have some play, but the engine prefers ${poss(other)} side.`,
        ], k)
        : rotateStem([
          `The sacrifice is sound: ${who(j.side)} are ${down} down, and the engine still has ${them(j.side)} better.`,
          `${Who(j.side)} gave ${down}, and it is totally sound: the engine prefers ${poss(j.side)} side.`,
        ], k);
    }
    case 'under-control': return rotateStem([
      `${Who(j.side)} have things under control: ${j.mate ? 'there is a forced mate' : 'the position is winning'}, and with no queen left ${j.side === student ? 'they have' : 'you have'} nothing to strike back with.`,
      `Everything is under control for ${j.side === student ? 'you' : 'them'}: ${j.mate ? 'a forced mate is on the board' : 'it is winning'}, and no queen is left on the other side to cause trouble.`,
    ], k);
    case 'attack-no-mate': {
      return rotateStem([
        `${Who(j.side)} have excellent attacking chances against the king on ${j.king}, but ${who(j.side)} are nowhere near delivering checkmate: the engine finds no mate.`,
        `The attack on the king on ${j.king} gives ${j.side === student ? 'you' : 'them'} excellent chances, yet checkmate is nowhere near: the engine finds no mate.`,
      ], k);
    }
    case 'choice': {
      const list = andList(j.moves.slice(0, 4));
      if (j.verdict === 'many-good') return rotateStem([
        `There are many good moves in this position: ${list} all keep ${j.side === student ? 'you' : 'them'} clearly ahead.`,
        `${Who(j.side)} have many good moves here: ${list} all keep ${who(j.side) === 'you' ? 'you' : 'them'} clearly better.`,
      ], k);
      if (j.verdict === 'both-captures') return rotateStem([
        `${j.moves[0]} and ${j.moves[1]} both win: neither capture is winning while the other is not.`,
        `Either capture does it: ${j.moves[0]} and ${j.moves[1]} both win, and neither is winning while the other is not.`,
      ], k);
      if (j.verdict === 'dicey') return rotateStem([
        `${Who(j.side)} are in a dicey spot, though it is still only something for ${j.side === student ? 'them' : 'you'}: only ${j.moves[0]} keeps it close.`,
        `It is dicey for ${j.side === student ? 'you' : 'them'}: ${j.moves[0]} is the one move that keeps it close, though it is still only something for ${j.side === student ? 'them' : 'you'}.`,
      ], k);
      if (j.verdict === 'straightforward') return rotateStem([
        `The way is straightforward: ${j.moves[0]} wins clearly, and nothing else does.`,
        `Straightforward: ${j.moves[0]} is the clear win here. Every other move lets it slip.`,
      ], k);
      if (j.verdict === 'not-quietly') return rotateStem([
        `${Who(j.side)} are not going to go quietly: ${list} all strike back.`,
        `Losing as it is, ${who(j.side)} will not go quietly: the best tries, ${list}, all hit something.`,
      ], k);
      if (j.verdict === 'defend') return rotateStem([
        `${Who(j.side)} have a wide choice of defensive options here: ${list} all hold.`,
        `With the queen next to ${poss(j.side)} king, ${who(j.side)} still have a wide choice of defensive options: ${list} all hold.`,
      ], k);
      return rotateStem([
        `Which move is played does not really matter now: ${list} all come to the same.`,
        `${list} all come to the same: which move is played does not really matter now.`,
      ], k);
    }
    case 'king-problem': {
      const pawns = j.shield.length ? `only the pawn on ${j.shield[0]}` : 'no pawn';
      return rotateStem([
        `Material is equal, but ${poss(j.side)} king on ${j.king} is the problem: ${pawns} stands in front of it, and the engine has ${j.side === student ? 'them' : 'you'} clearly better.`,
        `The material is level, yet ${poss(j.side)} king on ${j.king} is the problem, with ${pawns} left in front of it: that is why the engine prefers ${poss(j.side === 'w' ? 'b' : 'w')} side.`,
      ], k);
    }
  }
}

/** THE ORDER THAT PREPARED THE MOVE (`preparedOrder`), from the mover's seat
 *  (`own`: 'your' | 'their'). */
export function renderPreparedOrder(x: import('./preparedOrder').PreparedOrder, own: 'your' | 'their'): string {
  const dot = (san: string): string => (x.mover === 'b' ? `…${san}` : san);
  if (x.kind === 'outside-chain') {
    return `${own === 'your' ? 'Your' : 'Their'} bishop came out to ${x.bishop} before the pawn reached ${x.pawn}, so it stands outside the pawn chain (${x.chainWith} and ${x.pawn}) instead of being shut in behind it.`;
  }
  if (x.kind === 'guard-made') {
    const other = own === 'your' ? 'their' : 'your';
    const odot = (san: string): string => (x.mover === 'b' ? san : `…${san}`);
    const them = PIECE_NAMES[x.theirPiece] ?? 'piece';
    const guard = x.prevPiece === 'k' ? 'king' : PIECE_NAMES[x.prevPiece] ?? 'piece';
    const unit = PIECE_NAMES[x.guardedPiece] ?? 'piece';
    if (x.ahead) {
      return `${dot(x.prevSan)} gets ${dot(x.pawn)} ready to meet ${odot(x.theirSan)}: ${dot(x.pawn)} would keep ${other} ${them} out of ${x.keptOut}, because from ${x.prevTo} ${own} ${guard} now guards ${own} ${unit} on ${x.guarded}. With the ${guard} still on ${x.prevFrom}, ${odot(x.loser)} would take that ${unit} with nothing guarding it.`;
    }
    return `${own === 'your' ? 'Your' : 'Their'} pawn on ${x.pawn} answers ${odot(x.theirSan)}: it keeps ${other} ${them} out of ${x.keptOut}. ${dot(x.prevSan)} readied it: from ${x.prevTo} ${own} ${guard} guards ${own} ${unit} on ${x.guarded}, and with the ${guard} still on ${x.prevFrom}, ${odot(x.loser)} would have won it.`;
  }
  const pc = PIECE_NAMES[x.piece] ?? 'piece';
  return `${dot(x.pawnSan)} earlier made room for this: ${own} ${pc} drops back to ${x.to}, the square the pawn left.`;
}

/** A GUARD TAKEN AWAY (`guardThinned`), from the mover's seat. */
export function renderGuardThinned(x: import('./guardThinned').GuardThinned, student: 'w' | 'b'): string {
  const N: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const mine = x.mover === student;
  const own = mine ? 'your' : 'their'; const other = mine ? 'their' : 'your';
  if (x.kingLeft && x.attacker) {
    return `${mine ? 'Your' : 'Their'} ${N[x.moved]} leaves ${x.from}, where it guarded ${own} ${N[x.piece]} on ${x.square}: ${other} ${N[x.attacker.piece]} on ${x.attacker.square} attacks it, and now only ${own} king guards it.`;
  }
  const who = (u: { piece: string; square: string }): string => `the ${N[u.piece] ?? 'piece'} on ${u.square}`;
  const left = x.left.length === 0 ? 'nothing guards it now' : `only ${who(x.left[0])} guards it now`;
  return `The pawn leaving ${x.from} takes a guard away from ${own} ${N[x.piece] ?? 'piece'} on ${x.square}, so it is a little looser: ${left}.`;
}

/** THE PLAN IN EVERY LINE (`nextInEveryLine`), from the mover's seat. */
export function renderNextInEveryLine(x: import('./nextInEveryLine').NextInEveryLine, own: 'your' | 'their'): string {
  const mv = x.mover === 'b' ? `…${x.san}` : x.san;
  const rep = x.replies.map((r) => (x.mover === 'b' ? r : `…${r}`));
  const whose = own === 'your' ? 'they' : 'you';
  return x.soon
    ? `Whatever ${whose} answer, ${mv} comes next: the engine plays it after ${orList(rep)}.`
    : `${mv} is the plan whatever ${whose} answer: it comes within two moves after ${orList(rep)}.`;
}

/** HIS VERDICT WORDS (`evalWords.verdictWords`), from the student's seat. */
export function renderVerdictWord(v: import('./evalWords').VerdictWord, student: 'w' | 'b'): string {
  const who = (s: 'w' | 'b'): string => (s === student ? 'you' : 'they');
  const are = (s: 'w' | 'b'): string => (s === student ? 'You are' : 'They are');
  const dot = (san: string, s: 'w' | 'b'): string => (s === 'b' ? `…${san}` : san);
  switch (v.kind) {
    case 'decided': {
      const up = v.lead ?? (v.edge === 1 ? 'a pawn' : v.edge >= 3 ? `${countWord(Math.round(v.edge))} pawns' worth` : `${countWord(Math.round(v.edge))} pawns`);
      const rest = v.easy ? ` It is an easy conversion now: several moves keep it, so ${who(v.favours)} can pick the simple ones.` : ' The rest is technique.';
      return v.endgame
        ? `${are(v.favours)} ${up} up in an ending: the game is basically decided, though not over yet.${rest}`
        : `${are(v.favours)} ${up} up: the game is effectively decided.${rest}`;
    }
    case 'dire':
      return `${v.loser === student ? 'Your' : 'Their'} position is dire whatever ${who(v.loser)} play: even the best try, ${dot(v.bestSan, v.loser)}, leaves ${v.loser === student ? 'you' : 'them'} ${evalBand(v.cp) === 'decisive' ? 'clearly lost' : 'clearly worse'}.`;
    case 'recaptures':
      return v.bothWin
        ? `Both recaptures win: ${v.played} and ${v.other} on ${v.square} are within a hair of each other, and neither gives the win away.`
        : `The difference between the two recaptures on ${v.square} is marginal: ${v.other} is about as good as ${v.played}.`;
    case 'empty-threat':
      return `${v.san} threatens to take on ${v.target}, but it is not a scary threat: ${v.answer} meets it, and the score stays where it was.`;
  }
}

/** THE OPENING ONE REPLY AWAY (`openingAhead.replyTransposes`). */
export function renderReplyTransposes(x: import('./openingAhead').ReplyTransposes, own: 'your' | 'their'): string {
  const rep = x.mover === 'w' ? `…${x.reply}` : x.reply;
  return `After ${own === 'your' ? 'your' : 'their'} move, ${rep} would transpose into the ${x.into}.`;
}
/** THE SETUP BY ITS NAME (`openingAhead.setupNamed`). */
export function renderSetupNamed(x: import('./openingAhead').SetupNamed, own: 'your' | 'their'): string {
  const sys = `the ${x.system}${x.reversed ? ' with the colours reversed' : ''}`;
  if (x.next) return `${own === 'your' ? 'Your' : 'Their'} setup is heading for ${sys}: ${x.mover === 'b' ? '…' : ''}${x.next} completes it.`;
  return `${own === 'your' ? 'Your' : 'Their'} setup is ${sys}.`;
}

/** THE ROOK IN ITS OWN PASSER'S PATH (`rookBlocksPasser`), from the student's seat. */
export function renderRookBlocksPasser(x: import('./rookBlocksPasser').RookBlocksPasser, student: 'w' | 'b'): string {
  const own = x.side === student ? 'your' : 'their';
  const Own = own === 'your' ? 'Your' : 'Their';
  return `${Own} rook on ${x.rook} stands in front of ${own} passed pawn on ${x.pawn}, in its path: the rook has to get off the ${x.pawn[0]}-file before the pawn can run.`;
}

/** TWO PIECES AIMED AT THE KING'S PAWN (`shieldAim`), from the student's seat. */
export function renderShieldAim(x: import('./shieldAim').ShieldAim, student: 'w' | 'b'): string {
  const own = x.attacker === student ? 'your' : 'their';
  const other = x.attacker === student ? 'their' : 'your';
  const n = (p: string): string => PIECE_NAMES[p] ?? 'piece';
  return `${own === 'your' ? 'Your' : 'Their'} ${n(x.direct.piece)} on ${x.direct.square} and ${n(x.behind.piece)} on ${x.behind.square} are both aimed at the pawn on ${x.pawn} in front of ${other} king: the ${n(x.behind.piece)} through ${own} piece on ${x.behind.through}, so once that piece moves the pawn is hit twice.`;
}

/** THE PIECE A PAWN BOXES IN (`boxedPiece`), from the student's seat. */
export function renderBoxedPiece(x: import('./boxedPiece').BoxedPiece, student: 'w' | 'b'): string {
  const mine = x.mover === student;
  const pc = x.piece === 'n' ? 'knight' : 'bishop';
  const sq = x.exits.length === 2 ? `${x.exits[0]} and ${x.exits[1]}` : `${x.exits.slice(0, -1).join(', ')} and ${x.exits[x.exits.length - 1]}`;
  return `${mine ? 'Your' : 'Their'} pawn on ${x.pawnTo} hits ${mine ? 'their' : 'your'} ${pc} on ${x.square}, and every square it can go to is covered: ${sq}. It is almost trapped.`;
}

/** THE CHECK THROWN IN FIRST (`inBetweenMove.checkFirst`), from the student's seat. */
export function renderCheckFirst(x: import('./inBetweenMove').CheckFirst, student: 'w' | 'b'): string {
  const you = x.actor === student;
  const dots = x.actor === 'b' ? '…' : '';
  const ans = x.answers.length === 1 ? `${x.answers[0]} is the only answer` : `only ${x.answers[0]} or ${x.answers[1]} answers it`;
  return `${you ? 'You' : 'They'} can throw in ${dots}${x.checkSan} first: ${ans}, and ${dots}${x.nextSan} still comes.`;
}

/** THE HARMLESS ATTACK (`harmlessAttack`). `mine`: the hit piece is the
 *  student's. Moves come marked (Black's with the ellipsis). */
export function renderHarmlessAttack(v: { mine: boolean; moveSan: string; target: string; targetPiece: string; steps: readonly string[]; trade: string | null; givesPair: boolean }): string {
  const steps = orList(v.steps.slice());
  // The other way out: the piece trades itself off — with the bishop pair
  // named when that is what the trade gives up (v6b #51).
  const trade = v.trade ? ` ${v.mine ? 'Or you' : 'Or they'} trade it off with ${v.trade}${v.givesPair ? `, giving up ${v.mine ? 'your' : 'their'} bishop pair` : ''}.` : '';
  return (v.mine
    ? rotateStem([
      `Their ${v.moveSan} hits your ${v.targetPiece} on ${v.target}, but it is no real threat: the ${v.targetPiece} steps away with ${steps}, safe there, and nothing else is left loose.`,
      `${v.moveSan} attacks your ${v.targetPiece} on ${v.target}, and that is all: ${steps} puts it on a safe square and nothing of yours hangs.`,
    ], stemKeyOf(`${v.moveSan}|${v.target}`))
    : `Your ${v.moveSan} hits their ${v.targetPiece} on ${v.target}, but it is no real threat: it steps away with ${steps} to a safe square.`) + trade;
}

/** THE TWO ATTACKS WEIGHED (`siegeBalance`). `mine`: the student's side is the
 *  one ahead. `ahead`: the ahead side's pieces at the other king (with a move
 *  to spare), each "the knight on f3"; `against`: the other side's at the ahead
 *  side's king. */
export function renderSiegeBalance(v: { mine: boolean; ahead: readonly string[]; against: readonly string[] }): string {
  const n = v.ahead.length;
  const m = v.against.length;
  const count = (k: number): string => countWord(k);
  const vs = m === 0 ? (v.mine ? 'and none of theirs is near yours' : 'and none of yours is near theirs')
    : v.mine ? `against ${count(m)} of theirs at yours` : `against ${count(m)} of yours at theirs`;
  return v.mine
    ? rotateStem([
      `Your attacking chances are greater than theirs: ${count(n)} of your pieces bear on their king or are a move from it (${andList(v.ahead.slice())}), ${vs}.`,
      `The attacks are not equal: ${count(n)} of your pieces are at their king or one move away (${andList(v.ahead.slice())}), ${vs}.`,
    ], stemKeyOf(`${v.ahead.join(',')}|${m}`))
    : `Their attacking chances are greater than yours: ${count(n)} of their pieces bear on your king or are a move from it (${andList(v.ahead.slice())}), ${vs}.`;
}

/** WHO COVERS THE NETTED QUEEN'S SQUARES (`queenNet` cover), one piece a
 *  sentence — two lists of squares in one sentence read as one. `piece` is
 *  already worded from the seat; `also` marks the moved piece, the lead's
 *  subject. Empty when there is nothing to add. */
export function renderQueenCover(groups: ReadonlyArray<{ piece: string; also: boolean; squares: readonly string[] }>): string {
  return groups.map((g) => ` ${openSentence(g.piece)} ${g.also ? 'also covers' : 'covers'} ${andList([...g.squares])}.`).join('');
}
/** A CROWDED QUEEN IS THE SIGN TO COUNT (`queenNet` crowd): two rotated
 *  habit lines, from the seat of the side whose pieces crowd it. */
export function renderCrowdHabit(count: string, moverIsStudent: boolean): [string, string] {
  return moverIsStudent
    ? [`${openSentence(count)} of your pieces bear on the queen's squares: a crowded queen is short of air, so count its squares.`, `With ${count} of your pieces bearing on its squares, the queen is short of air: count its squares.`]
    : [`${openSentence(count)} of their pieces bear on your queen's squares: a crowded queen is short of air, so count its squares.`, `With ${count} of their pieces bearing on its squares, your queen is short of air: count its squares.`];
}

/** THE KING STAYS THE TARGET IN AN ENDING (Danya v4 Ng5: queens off, and
 *  still the knight goes at the king, with so many pieces there). The move
 *  `moveSan` brings `piece` into the attack; `n` against `m` at the kings. */
export function renderSiegeJoin(v: { mine: boolean; moveSan: string; piece: string; n: number; m: number }): string {
  const own = v.mine ? 'your' : 'their';
  const other = v.mine ? 'their' : 'your';
  return `${v.moveSan} brings ${own} ${v.piece} to ${other} king too. The queens are off, but ${countWord(v.n)} of ${own} pieces are at ${other} king or a move from it, against ${v.m === 0 ? 'none' : countWord(v.m)} at ${v.mine ? 'yours' : 'theirs'}: the king is still the target, even in an ending.`;
}

/** THE FORK SQUARE TAKEN AWAY (`latentFork.forkDefused`). `mine`: the student
 *  made the move. `targets`: "the queen on e7 and the rook on f8". */
export function renderForkDefused(v: { mine: boolean; moveSan: string; square: string; knight: string; targets: string }): string {
  return v.mine
    ? rotateStem([
      `The point of ${v.moveSan} is to guard ${v.square}: their knight on ${v.knight} was on its way there to fork your ${v.targets}.`,
      `${v.moveSan} covers ${v.square}, the square their knight on ${v.knight} wanted, from where it would fork your ${v.targets}.`,
    ], stemKeyOf(`${v.moveSan}|${v.square}`))
    : rotateStem([
      `The point of their ${v.moveSan} is to guard ${v.square}: your knight on ${v.knight} was on its way there to fork their ${v.targets}.`,
      `Their ${v.moveSan} covers ${v.square}, the square your knight on ${v.knight} wanted, from where it would fork their ${v.targets}.`,
    ], stemKeyOf(`${v.moveSan}|${v.square}`));
}

/** THE KICK THAT SETS UP A FORK (`harmlessCheck.kickFork`). `mine`: the
 *  kicked piece is the student's. Moves come marked. `hits`: "your knight on c3
 *  and your bishop on e3". */
export function renderKickFork(v: { mine: boolean; moveSan: string; target: string; targetPiece: string; step: string; fork: string; hits: string }): string {
  return v.mine
    ? rotateStem([
      `Their ${v.moveSan} kicks your ${v.targetPiece} on ${v.target}, and the retreat walks into a fork: after ${v.step}, ${v.fork} hits ${v.hits}.`,
      `${v.moveSan} is more than a kick: wherever your ${v.targetPiece} on ${v.target} goes, a fork follows — after ${v.step}, ${v.fork} hits ${v.hits}.`,
    ], stemKeyOf(`${v.moveSan}|${v.fork}`))
    : rotateStem([
      `Your ${v.moveSan} kicks their ${v.targetPiece} on ${v.target}, and the retreat walks into a fork: after ${v.step}, ${v.fork} hits ${v.hits}.`,
      `${v.moveSan} is more than a kick: wherever their ${v.targetPiece} on ${v.target} goes, a fork follows — after ${v.step}, ${v.fork} hits ${v.hits}.`,
    ], stemKeyOf(`${v.moveSan}|${v.fork}`));
}

/** A HABIT CUE (`habitCues`): the habit in fixed words, with the board check that makes it true here. */
export function renderHabitCue(c: import('./habitCues').HabitCue): string {
  const P = (p: string): string => PIECE_NAMES[p] ?? 'piece';
  const cpW = (cp: number): string => (cp < 150 ? 'about a pawn' : cp < 250 ? 'about two pawns' : 'far more');
  switch (c.kind) {
    case 'leaves-open': {
      const g = c.mine ? 'your' : 'their'; const p = c.mine ? 'their' : 'your';
      return `Whenever a piece moves, ask which squares it leaves open: ${g} ${P(c.guard.piece)} on ${c.guard.square} is all that keeps ${p} ${P(c.piece)} off ${c.to}, where ${c.san} would hit ${g} ${P(c.target.piece)} on ${c.target.square}.`;
    }
    case 'all-weaknesses':
      return `Keep every weakness of theirs in sight and attack them all: their pawns on ${andList(c.pawns)} have no pawn guarding them: targets for your pieces.`;
    case 'watched-hole':
      return `A weak square matters less when several pieces watch it and it is hard to occupy: your ${andList(c.watchers.map((w) => `${P(w.piece)} on ${w.square}`))} ${c.watchers.length === 2 ? 'both' : 'all'} watch ${c.square}, the square their knight on ${c.knight} wants.`;
    case 'hold-chain':
      return `Hold your pawns on ${c.b} and ${c.d} where they are for as long as you can: together they take ${c.c} and ${c.e} away from their pieces.`;
    case 'phase-reset':
      return `The queens are off and the captures are done, ${c.pieces === 1 ? 'one piece' : `${c.pieces} pieces`} left beside the kings and pawns: this is an endgame now, and when the phase changes, stop and reset your goals.`;
    case 'flexible-mate':
      return `${c.threat} would set up a mate threat, but there is no forced mate here and the engine's best is ${c.best}: do not lock onto a mating idea you have seen, stay flexible.`;
    case 'no-fixation':
      return `Do not lock onto ${c.push}: it hits their ${P(c.hits.piece)} on ${c.hits.square}, but ${c.best} is better by ${cpW(c.costCp)}.`;
  }
}

/** THE QUEEN'S FIRST STEP (`queenFirstStep`): off the back rank to a safe
 *  square, with what the step clears and what it steps away from. */
export function renderQueenFirstStep(v: { mine: boolean; subject: string; to: string; from: string; rook: string | null; fileRook: string | null }): string {
  const own = v.mine ? 'your' : 'their';
  const other = v.mine ? 'their' : 'your';
  const why = [
    ...(v.rook ? [`it clears ${v.from} for ${own} rook on ${v.rook}`] : []),
    ...(v.fileRook ? [`it steps off the ${v.from[0]}-file, where ${other} rook on ${v.fileRook} stands`] : []),
  ];
  return `${v.subject} brings ${own} queen off the back rank to ${v.to}, a square no piece of ${other}s hits: ${why.join(', and ')}.`;
}

/** An opening's name as said: the table's sub-name after the family's colon,
 *  its own words ("the Nyezhmetdinov-Rossolimo Attack"); a one-word sub-name
 *  takes the family's first word ("Open" → "the Open Sicilian"). */
function openingNameSaid(name: string): string {
  const [fam, sub0] = name.split(': ');
  if (!sub0) return `the ${fam}`;
  const sub = sub0.replace(/,.*$/, '');
  const famWord = fam.split(' ')[0];
  // a sub-name of generic words only ("Normal Variation") is said with its family
  const generic = new Set(['Normal', 'Main', 'Line', 'Variation', 'Modern', 'Classical', 'Open', 'Closed', 'Exchange', 'Attack', 'Defense', 'Gambit', 'System', ...fam.split(' ')]);
  if (sub.split(/[\s-]+/).every((x) => generic.has(x))) return sub.includes(' ') ? `the ${fam}, ${sub}` : `the ${sub} ${famWord}`;
  return `the ${sub}`;
}
const pctSaid = (x: number): string => `${Math.round(x * 100)}%`;

/** THE ROADS ANOTHER MOVE ORDER OPENS (`altMoveRoads`): what the other main
 *  move would have had to meet, by the masters' answers. */
export function renderAltMoveRoads(v: { altSaid: string; altName: string | null; roads: ReadonlyArray<{ reply: string; share: number; name: string }>;
  /** REQUIRED — may the masters' shares be said? Only where the surface says
   *  the book's statistics (`bookStatistics`); the roads themselves are theory. */
  shares: boolean }): string {
  const named = v.altName ? `, ${openingNameSaid(v.altName)},` : '';
  const roads = v.roads.map((r) => `${r.reply}, ${openingNameSaid(r.name)}${v.shares ? ` (${pctSaid(r.share)} of master games)` : ''}`);
  return `With ${v.altSaid} instead${named} you would have to be ready for ${roads.length === 1 ? roads[0] : `${roads.slice(0, -1).join(', ')} or ${roads[roads.length - 1]}`}: the move order decides which openings you meet.`;
}

/** …and inside one road, the student's own later choice that names the system. */
export function renderAltMoveRoadLater(v: { altSaid: string; reply: string; run: readonly string[]; choices: ReadonlyArray<{ saidSan: string; share: number; name: string }>; shares: boolean }): string {
  const after = [v.reply, ...v.run].join(' ');
  const cs = v.choices.map((c) => `${c.saidSan} makes it ${openingNameSaid(c.name)}${v.shares ? ` (${pctSaid(c.share)} of master games there)` : ''}`);
  return `${v.altSaid} alone does not decide the system: after ${after}, ${cs.length === 1 ? cs[0] : `${cs.slice(0, -1).join(', ')} and ${cs[cs.length - 1]}`}.`;
}

const countSaid = (n: number): string => n.toLocaleString('en-US');

/** A PIECE THE STRUCTURE'S MASTER GAMES RARELY PUT THERE (`structureStats.rarePieces`). */
export function renderRarePiece(v: { mine: boolean; piece: string; square: string; title: string; games: number; count: number; usual: { piece: string; count: number } | null; cover: { square: string; count: number } | null }): string {
  const own = v.mine ? 'your' : 'their';
  const other = v.mine ? 'their' : 'your';
  const P = (p: string): string => PIECE_NAMES[p] ?? 'piece';
  const ownCap = openSentence(own);
  if (v.usual) {
    return `${ownCap} ${P(v.piece)} on ${v.square} stands where ${withArticle(P(v.usual.piece))} usually stands in ${v.title}: ${withArticle(P(v.usual.piece))} is on ${v.square} in ${countSaid(v.usual.count)} of ${countSaid(v.games)} master games with it, ${withArticle(P(v.piece))} in only ${countSaid(v.count)}.`;
  }
  return `${ownCap} ${P(v.piece)} on ${v.square} is rare in ${v.title}: ${withArticle(P(v.piece))} stands there in only ${countSaid(v.count)} of ${countSaid(v.games)} master games with it${v.cover ? `, because ${other} pawn usually stands on ${v.cover.square} by then (${countSaid(v.cover.count)} of them), covering ${v.square}` : ''}.`;
}

/** WHERE A STRUCTURE USUALLY COMES FROM (`structureStats.shapeOrigin`). */
export function renderStructureOrigin(v: { title: string; games: number; e4: number; notE4: number }): string {
  const t = openSentence(v.title);
  const most = v.e4 >= v.notE4;
  return `${t} itself comes from ${most ? 'e4 openings' : 'openings without e4'} more often than not: ${countSaid(most ? v.e4 : v.notE4)} of ${countSaid(v.games)} master games that reach it began with ${most ? 'e4' : 'another first move'}.`;
}

/** THE KNIGHT SACRIFICE ON d5, counted by the c-pawn (`structureStats.d5Sacrifice`). `mine`: White's side is the student's. */
export function renderD5Sacrifice(v: { mine: boolean; cpawn: string; seen: number; played: number; other: { cpawn: string; seen: number; played: number } }): string {
  const own = v.mine ? 'your' : 'their';
  const rarer = v.played / v.seen < v.other.played / v.other.seen;
  const backs = v.other.cpawn === 'c4' ? `, where the pawn backs d5` : '';
  const backsHere = v.cpawn === 'c4' ? `, where the pawn backs d5` : '';
  return rarer
    ? `With ${own} c-pawn on ${v.cpawn}, the knight sacrifice on d5 against the pawn on e6 is rare: masters played Nd5 from this set-up in ${countSaid(v.played)} of ${countSaid(v.seen)} games, against ${countSaid(v.other.played)} of ${countSaid(v.other.seen)} with the pawn on ${v.other.cpawn}${backs}.`
    : `With ${own} c-pawn on ${v.cpawn}${backsHere}, the knight sacrifice on d5 against the pawn on e6 is far more common: masters played Nd5 from this set-up in ${countSaid(v.played)} of ${countSaid(v.seen)} games, against ${countSaid(v.other.played)} of ${countSaid(v.other.seen)} with the pawn on ${v.other.cpawn}.`;
}

/** THE OPEN SICILIAN'S TRADE, counted after the move (`structureStats.openSicilianTrade`). `mine`: the mover is the student. */
export function renderOpenSicilianTrade(v: { moveSaid: string; mainSaid: string; mine: boolean; whiteIsStudent: boolean; games: number; opened: number; main: { games: number; opened: number } }): string {
  const w = v.whiteIsStudent ? 'your' : 'their';
  const b = v.whiteIsStudent ? 'their' : 'your';
  return `${v.moveSaid} sidesteps the open Sicilian's ${v.mainSaid}, but not for good: master games after it still reach the trade of ${w} d-pawn for ${b} c-pawn in ${countSaid(v.opened)} of ${countSaid(v.games)}, against ${countSaid(v.main.opened)} of ${countSaid(v.main.games)} after ${v.mainSaid}.`;
}

/** THE ATTACKER TRADED OFF AS IT ARRIVES (`lineTradeOff`). `subject`: the
 *  line's first move as said ("The engine's …Ne5", or the move played). */
export function renderLineTradeOff(v: { mine: boolean; subject: string; arrivesSaid: string; piece: string; square: string; pawns: readonly string[]; attackers: number }): string {
  const own = v.mine ? 'your' : 'their';
  const P = PIECE_NAMES[v.piece] ?? 'piece';
  const n = v.attackers === 2 ? 'two' : v.attackers === 3 ? 'three' : String(v.attackers);
  const each = v.pawns.length > 1 ? `each of ${own} pawns on ${andList([...v.pawns])}` : `${own} pawn on ${v.pawns[0]}`;
  return `${v.subject} answers ${v.arrivesSaid} by trading the ${P} off at once: on ${v.square} it is one of ${n} pieces hitting ${each}.`;
}

/** A RARE MATERIAL BALANCE AT A LINE'S QUIET END (`structureStats.rareBalance`). */
export function renderRareBalance(v: { lineSaid: string; own: { q: number; r: number; m: number }; their: { q: number; r: number; m: number }; games: number; sample: number }): string {
  const W = ['', 'a', 'two', 'three', 'four'];
  const part = (n: number, one: string, many: string): string[] => (n === 0 ? [] : [n === 1 ? withArticle(one) : `${W[n] ?? n} ${many}`]);
  const list = (x: { q: number; r: number; m: number }): string => andList([...part(x.q, 'queen', 'queens'), ...part(x.r, 'rook', 'rooks'), ...part(x.m, 'minor piece', 'minor pieces')]);
  const mine = list(v.own); const theirs = list(v.their);
  const words = (s: string, who: string): string => (s.startsWith('a ') ? `${who} ${s.slice(2)}` : `${who} ${s}`);
  return `After ${v.lineSaid}, ${words(mine, 'your')} stand against ${words(theirs, 'their')}: a rare balance, held for two moves in only ${countSaid(v.games)} of ${countSaid(v.sample)} master games.`;
}

// ── THE MISTAKE LADDER'S WORDS (mistakeLadder.ts computes which rung and its
// data; these are the sentences). ──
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
 *  already words. Fixed words. */
export const KIND_HABIT: Readonly<Partial<Record<MistakeKind, string>>> = {
  miscalculated: 'The habit that catches this: play the line out to its quiet end, against their best reply, not their natural one, before you commit.',
  'wrong-order': 'The habit that catches this: once you have the idea, ask which move has to come first and which square does the job best.',
};
/** Rung 3's cues, two or three wordings each, rotated by the board. */
export const CUE_WORDS = {
  capture: ['Look for a capture.', 'Is there a capture that wins something?', 'Which of their pieces is loose?'],
  check: ['What about a check?', 'Start with the checks.', 'Is there a check?'],
  mate: ['Their king is short of squares. What about a check?', 'Count their king\'s squares, then look at the checks.'],
  attacked: ['Look back at the board before your move: which of your pieces was under attack?', 'Before your move, which of your pieces needed a safe square?'],
} as const;
/** Rung 1 for a chance walked past: `won` null = a mate, else what it won. */
export function ladderChanceSlipped(won: string | null): string {
  return won === null ? 'Your move let a chance slip: there was a mate on the board.' : `Your move let a chance slip: there was ${won} to win.`;
}
/** Rung 0's threat, said from the piece that makes it. */
export function ladderNewThreat(t: { moved: boolean; piece: string; from: string; to: string; mate: boolean; victim: string }): string {
  const opener = t.moved ? `Their ${t.piece} move` : `Their last move`;
  return t.mate
    ? `${opener} set up a mate: their ${t.piece} on ${t.from} can mate on ${t.to}.`
    : `${opener} made a threat: their ${t.piece} on ${t.from} now hits your ${t.victim} on ${t.to}.`;
}
/** Rung 3: the line to block. */
export function ladderTraceCue(piece: string, from: string, target: string, own: string): string {
  return `Look back at the board before your move: trace the line from their ${piece} on ${from} to ${target}. One of your ${own}s could step onto it.`;
}
/** Rung 2 when nothing names the better move's job. */
export function ladderBetterFallback(ownChance: boolean, forcing: boolean, met: string): string {
  if (ownChance) return 'There was a move that cashed in on what they left.';
  return `There was ${forcing ? 'a ' : 'a calm '}move${met} and kept everything you had.`;
}
/** Rung 2: the board's own job for the better move. */
export function ladderBoardJob(boardJob: string): string {
  return `There was a better move here: it would ${boardJob}.`;
}
/** Rung 5 with no named answer: the move and its job. */
export function ladderWasTheMove(san: string, said: string | null): string {
  return `${san} was the move${said ? ` — ${said}` : ''}.`;
}

// ── MOVE ORDER (moveOrder.ts finds the order point and its reason; these are
// its sentences). `who`: the held student seat (the moves not named), the
// student, or their side. ──
export type OrderSeat = 'held' | 'student' | 'their';
/** Y was not possible before X: X answers the check, or makes Y possible. */
export function orderMakesPossible(v: { check: boolean; who: OrderSeat; X: string; Y: string; from: string; whose: string; piece: string; later: string }): string {
  if (v.check) {
    const lead = v.who === 'student' ? v.X : `Their ${v.X}`;
    return `${lead} answers the check and clears ${v.from} for ${v.whose} ${v.piece}: ${v.Y} comes next in the engine's line.`;
  }
  return v.who === 'held'
    ? `${v.X} first: it clears the way for your ${v.later}, which could not go there before.`
    : v.who === 'student'
    ? `${v.X} comes first because it makes ${v.Y} possible: before it, ${v.Y} could not be played.`
    : `Their ${v.X} comes first because it makes ${v.Y} possible: before it, ${v.Y} could not be played.`;
}
/** What Y is for, after X made it possible: a pawn it unblocks, or a check its king steps out of. */
export function orderWhatYIsFor(v: { kind: 'freed'; Y: string; own: string; foe: string; pawn: string; push: string; target: string } | { kind: 'dodge'; Y: string; own: string; san: string; from: string; mate: boolean }): string {
  return v.kind === 'freed'
    ? ` ${v.Y} in turn unblocks ${v.own} pawn on ${v.pawn}, so ${v.push} can come against ${v.foe} pawn on ${v.target}.`
    : ` ${v.Y} in turn takes ${v.own} king out of the way of ${v.san}: with the king still on ${v.from}, that move would be ${v.mate ? 'mate' : 'check'}.`;
}
/** Why X comes before Y, by the reason the board shows (`reason`, decided by moveOrder). */
export function orderReason(v: {
  reason: 'square-ready' | 'removes-taker' | 'later-loss' | 'readies' | 'pins' | 'plain';
  who: OrderSeat; X: string; Y: string; R: string; cost: string; heldCost: string; key: number;
  yPiece: string; yTo: string; rPiece: string; rFrom: string; rTo: string; xTo: string; xPiece: string;
  laterLoss: string; readyMove: string; readyPiece: string; readySquare: string;
}): string {
  const { X, Y, R, cost, yPiece, rPiece } = v;
  const plain = v.who === 'held'
    ? `${X} first, and the order matters: moving your ${yPiece} straight away ${v.heldCost}.`
    : v.who === 'student'
    ? rotateStem([
      `${X} first — ${Y} straight away would have run into ${R}, ${cost}.`,
      `The order matters: ${X} before ${Y}. ${Y} at once would have met ${R}, ${cost}.`,
    ], v.key)
    : rotateStem([
      `Their ${X} comes first for a reason — ${Y} straight away would have run into your ${R}, ${cost}.`,
      `They get the order right: ${X} before ${Y}, because ${Y} at once would have walked into your ${R}, ${cost}.`,
    ], v.key);
  switch (v.reason) {
    case 'square-ready': return v.who === 'held'
      ? `${X} has to come first: it makes the square safe for your ${yPiece}, which would be lost there right now.`
      : v.who === 'student'
      ? `${X} has to come first: it makes ${v.yTo} safe for your ${yPiece}. ${Y} straight away would lose it to ${R}.`
      : `Their ${X} has to come first: it makes ${v.yTo} safe for their ${yPiece}. ${Y} straight away would lose it to your ${R}.`;
    case 'removes-taker': return v.who === 'held'
      ? `${X} first: it removes the piece that would take your ${yPiece} if it went first.`
      : v.who === 'student'
      ? `${X} first: it removes their ${rPiece} on ${v.rFrom}, the piece that would meet ${Y} with ${R}.`
      : `Their ${X} comes first: it removes your ${rPiece} on ${v.rFrom}, which would meet ${Y} with ${R}.`;
    case 'later-loss': return v.who === 'held'
      ? `${X} has to come first: it guards the square your ${yPiece} goes to next, which would be lost there right now.`
      : v.who === 'student'
      ? `${X} has to come first: it guards ${v.yTo}, so ${Y} can follow safely. ${Y} straight away would lose the ${yPiece} to ${R} and ${v.laterLoss}.`
      : `Their ${X} has to come first: it guards ${v.yTo}, so ${Y} can follow safely. ${Y} straight away would lose the ${yPiece} to your ${R} and ${v.laterLoss}.`;
    case 'readies': return v.who === 'student'
      ? `${X} first: it gets ${Y} ready to meet ${v.readyMove} by keeping their ${v.readyPiece} out of ${v.readySquare}, since from ${v.xTo} your ${v.xPiece} guards ${v.rTo}. ${Y} straight away would have run into ${R}, ${cost}.`
      : `Their ${X} comes first: it gets ${Y} ready to meet your ${v.readyMove} by keeping your ${v.readyPiece} out of ${v.readySquare}, since from ${v.xTo} their ${v.xPiece} guards ${v.rTo}. ${Y} straight away would have run into your ${R}, ${cost}.`;
    case 'pins': return v.who === 'student'
      ? `${X} first: it pins their ${rPiece} on ${v.rFrom} to their king, so after it ${Y} can no longer be met by ${R}. ${Y} straight away would have run into ${R}, ${cost}.`
      : `Their ${X} comes first: it pins your ${rPiece} on ${v.rFrom} to your king, so after it ${Y} can no longer be met by your ${R}. ${Y} straight away would have run into your ${R}, ${cost}.`;
    default: return plain;
  }
}

// ── THE WHY UNIT'S WORDS (whyUnit.ts computes the cause and the contrast;
// these are its sentences). ──
const WHY_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
/** The cause as a verb phrase: past ("let their knight take …") or present. */
/** The third person of a board cause's verb, for the 'would' form turned present. */
const WHY_THIRD: Record<string, string> = { leave: 'leaves', let: 'lets', give: 'gives', keep: 'keeps', free: 'frees', answer: 'answers' };
export function whyCauseWords(c: WhyCause, voice: 'past' | 'would', named: readonly string[] = []): string {
  const did = voice === 'past';
  // The full name once (the voice rule): a square the turn already named is not said again.
  const on = c.square && !named.includes(c.square) ? ` on ${c.square}` : '';
  if (c.kind === 'mate') return c.direction === 'loss' ? (did ? 'let them mate' : 'lets them mate') : (did ? 'let a mate slip' : 'lets a mate slip');
  if (c.kind === 'king') return `${did ? 'let' : 'lets'} their ${WHY_NAME[c.by ?? 'p']} ${c.capture ? 'take on' : 'come to'} ${c.square} with check, and your king loses castling`;
  if (c.kind === 'computed') return c.board ? (did ? c.board.failsPast : c.board.failsWould.replace(/^(\w+)/, (w) => WHY_THIRD[w] ?? `${w}s`)) : (did ? 'cost something' : 'costs something');
  if (c.kind === 'bishop-pair') return c.pair === 'yours' ? `${did ? 'gave' : 'gives'} up your bishop pair` : `${did ? 'handed' : 'hands'} them the bishop pair`;
  if (c.kind === 'promotion' && c.piece === 'p') return `${did ? 'let' : 'lets'} their pawn ${c.capture ? 'take on' : 'through to'} ${c.square}, a step from promoting`;
  if (c.kind === 'promotion') return c.direction === 'loss' ? `${did ? 'let' : 'lets'} their pawn promote on ${c.square}` : `${did ? 'let' : 'lets'} your pawn's promotion on ${c.square} slip`;
  if (c.direction === 'loss') return `${did ? 'let' : 'lets'} their ${WHY_NAME[c.by ?? 'p']} take your ${WHY_NAME[c.piece ?? 'p']}${on}`;
  return `${did ? 'let' : 'lets'} their ${WHY_NAME[c.piece ?? 'p']} get away`;
}
/** The contrast's mechanism, by its kind. */
export function whyContrastText(kind: 'flight' | 'takes-attacker' | 'only-guard', piece: string): string {
  if (kind === 'flight') return 'A pawn move would give your king a flight square.';
  if (kind === 'takes-attacker') return `The better move takes the ${WHY_NAME[piece]} that does it.`;
  return `Your ${WHY_NAME[piece]} was its only guard.`;
}
/** The contrast in Review: the better move named, with its mechanism when the
 *  board shows one; never the cause turned round. */
export function whyReviewContrast(best: string, c: ContrastSaid | null): string {
  if (!c) return `${best} was the better move.`;
  if (c.kind === 'flight') return `${best} would have given your king a flight square.`;
  if (c.kind === 'takes-attacker') return `${best} would have taken the ${WHY_NAME[c.piece ?? 'p']} that does it.`;
  if (c.kind === 'job') return `${best} was the better move: it ${c.text.replace(/^The better move /, '')}`;
  return `${c.text} ${best} was the better move.`;
}
const WHY_GRADE_WORDS: Record<ReviewGrade, string> = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', blunder: 'a blunder', miss: 'a miss' };
/** Review's correction: the grade, the cause sentence, the contrast. */
export function whyReviewCorrection(move: string, grade: ReviewGrade, cause: string, contrast: string): string {
  return `Your ${move} was ${WHY_GRADE_WORDS[grade]}. ${cause} ${contrast}`;
}
/** The book move as a subject: named or not, the book's or a lesson's. */
export function whyTheBook(v: { course: boolean; namesMoves: boolean; bookSan: string; ofLesson: string }): string {
  return v.course
    ? (v.namesMoves ? `${v.bookSan} is this lesson's move` : "This lesson's move")
    : v.namesMoves ? `${v.bookSan} was the book move${v.ofLesson}` : `The book move${v.ofLesson}`;
}
/** A move off the book that is still playable. */
export function whyPlayableLead(course: boolean, mover: string): string {
  return course
    ? `${mover} is playable, but it leaves this lesson's line.`
    : `${mover} leaves the book, and it is playable.`;
}
/** The book move's job as a sentence: named ("Qa5 was the book move: it
 *  takes …"), or as its subject ("The book move takes …"). */
export function whyBookJob(theBook: string, job: string, namesMoves: boolean): string {
  return namesMoves ? `${theBook}: it ${job}.` : `${theBook} ${job}.`;
}

// ── PAWN BREAKS (pawnBreak.ts reads the break; these are its sentences, each
// opening with a space: they follow the strike in one turn). ──
/** The recapture that would leave a pawn loose. */
export function breakBadRecapture(dot: string, san: string, owner: string, loose: string): string {
  return ` ${dot}${san} would leave ${owner} pawn on ${loose} with no pawn guarding it.`;
}
/** The base held by pieces only, and the lever on the head still there. */
export function breakChainByPieces(v: { theirs: string; struck: string; guards: string; whose: string; lever: string; held: string }): string {
  return ` ${openSentence(v.theirs)} pawn on ${v.struck} had only pieces to guard it, ${v.guards}, and pieces hold a pawn chain badly: whichever takes back, ${v.whose} pawn on ${v.lever} still takes ${v.theirs} pawn on ${v.held}, the head of the chain.`;
}
/** The second lever already in place: both ends of the chain hit. */
export function breakSecondLever(v: { whose: string; lever: string; theirs: string; held: string; struck: string; dot: string; san: string }): string {
  return ` ${openSentence(v.whose)} pawn on ${v.lever} already hits ${v.theirs} pawn on ${v.held}, which the pawn on ${v.struck} holds: with ${v.dot}${v.san} both pawns of the chain are hit, and two pawn levers like these take a chain apart.`;
}
/** A file opens for the rooks whichever way they take back. */
export function breakFileOpens(whose: string, wing: string, eachWay: readonly string[]): string {
  return ` If ${whose === 'your' ? 'they take' : 'you take'}, a file opens on the ${wing} for ${whose} rooks whichever way ${whose === 'your' ? 'you take' : 'they take'} back: ${orList([...eachWay])}. The pieces join the attack, not just the pawns.`;
}
/** What the break also does: after the capture (`ifTaken`), or besides. */
export function breakAlso(ifTaken: boolean, whose: string, what: string): string {
  return ifTaken ? ` If ${whose === 'your' ? 'they take' : 'you take'}, it ${what}.` : ` It also ${what}.`;
}

// ── SMALL BOARD READS' SENTENCES (blockade, breakTiming, castlingTakenAway,
// coordinationGap compute the fact; these word it). ──
/** Why the blockading piece holds the pawn. */
export function blockadeHold(unkickable: boolean, theirs: string, name: string): string {
  return unkickable
    ? `The pawn can't move, and no pawn of ${theirs} can ever come to kick the ${name} off.`
    : `The pawn can't move while the ${name} stays there.`;
}
/** The lead of a break's preparation (`backsSquare`: one wording only). */
export function breakPrepLead(brk: string, backsSquare: boolean, key: number): string {
  return backsSquare ? `This gets the ${brk} break ready.` : rotateStem([
    `This gets the ${brk} break ready.`,
    `The point is the ${brk} break that comes next.`,
  ], key);
}
/** One piece covering a square of each wing: no castling either way. */
export function castleBothSides(v: { moved: boolean; coverer: string; both: string; who: string; mover: string }): string {
  return v.moved
    ? `${v.coverer} now sees ${v.both}, so ${v.who} can't castle on either side while it stays there.`
    : `${v.mover} opens the line from ${v.coverer}: it sees ${v.both}, so ${v.who} can't castle on either side while it stays there.`;
}
/** One army working together; the other's scattered pieces when it has them. */
export function coordinationLine(studentGood: boolean, scattered: string | null): string {
  if (scattered === null) {
    return studentGood
      ? 'Your pieces work together: every one is guarded and in the game.'
      : 'Their pieces work together: every one is guarded and in the game.';
  }
  return studentGood
    ? `Your pieces work together: every one is guarded and in the game. Theirs are scattered: ${scattered}.`
    : `Their pieces work together: every one is guarded and in the game. Yours are scattered: ${scattered}.`;
}

/** WHERE TO STUDY IT: each theme's chapter in the app's own library
 *  (src/data/library, public-domain books), by book id and the page heading as
 *  it stands there (a test holds every heading to the library). */
export const STUDY_SHELF: Record<StudyTheme, { book: string; title: string; author: string; heading: string }> = {
  'isolated-pawns': { book: 'my-system', title: 'My System', author: 'Nimzowitsch', heading: 'Chapter III · Section 3 — The isolani as an end game weakness' },
  'rook-ending': { book: 'chess-fundamentals', title: 'Chess Fundamentals', author: 'Capablanca', heading: '28. ENDINGS WITH ONE ROOK AND PAWNS' },
  'pawn-ending': { book: 'chess-fundamentals', title: 'Chess Fundamentals', author: 'Capablanca', heading: '3. PAWN ENDINGS' },
};

// ── MORE SMALL READS' SENTENCES (futures, harmlessWeakPawns, inBetweenMove,
// kingInOpen, moveStops). ──
/** A capture that leaves nothing that can mate (`bare`: only the kings). */
export function bareDrawLine(takes: string, bare: boolean): string {
  return bare ? `${openSentence(takes)}, only the kings are left: a draw.` : `${openSentence(takes)}, nothing is left that can mate: a draw.`;
}
/** The attack that only draws. */
export function onlyDrawsLine(san: string): string {
  return `${san} only reaches a level position: once the trades are done, nothing is left of the attack, and it is about a draw.`;
}
/** More space that is no edge by itself. */
export function spaceNoEdgeLine(who: string, wing: string): string {
  return `${who} more space, but it is no edge by itself: with no passed pawn to be made on the ${wing}, the engine has the game level. Space counts only where there is a plan to use it.`;
}
/** The attacked piece that takes (or checks) first instead of retreating. */
export function takesFirstWords(v: { Own: string; piece: string; from: string; how: string; san: string; thenS: string; pawns: string; doubled: string | null; foe: string }): string {
  const dbl = v.doubled ? ` Taking it back with ${v.doubled} doubles ${v.foe} pawns.` : '';
  return `${v.Own} ${v.piece} on ${v.from} is attacked, but instead of simply retreating it ${v.how}: ${v.san}.${v.thenS} A piece that has to go spends itself on the way, and the engine rates that ${v.pawns} above any retreat.${dbl}`;
}
/** A king with little pawn cover, crowded by its own pieces. */
export function kingCrowdedLine(mine: boolean, ks: string, coverWords: string, names: readonly string[]): string {
  return `${mine ? 'Your' : 'Their'} king on ${ks} has ${coverWords} near it, but it is surrounded by ${mine ? 'your' : 'their'} own pieces: the ${andList([...names])} stand right next to it.`;
}
/** The indirect defence's capture of the threatening piece. */
export function takesThreatener(take: string, piece: string): string {
  return `${take} takes the ${piece} that made the threat`;
}

// ── STRUCTURES, CHECKS AND ENDINGS (namedStructure, noSafeChecks,
// pictureLedger, positionalRead, queenVsPawn compute; these word it). ──
/** A structure's plan that a pawn holds back for now, and the break on the other wing. */
export function heldPlanLine(v: { mine: boolean; plan: string; dot: string; square: string; guards: readonly string[]; instead: { square: string; hits: string } | null }): string {
  const and = (xs: readonly string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const { mine, dot } = v; const o = v.instead;
  const guards = `${mine ? 'their' : 'your'} ${v.guards.length === 1 ? 'pawn' : 'pawns'} on ${and(v.guards)} ${v.guards.length === 1 ? 'covers' : 'cover'} it`;
  return `${mine ? 'Your plan would be' : 'Theirs would be'} to ${v.plan}, but ${dot}${v.square} is held for now: ${guards} and no pawn of ${mine ? 'yours' : 'theirs'} can back the push${o ? `. So ${mine ? 'your' : 'their'} break is on the other wing: ${dot}${o.square}, against ${mine ? 'their' : 'your'} pawn on ${o.hits}` : ''}`;
}
/** A named shape: set up once a trade is made, or one pawn short. */
export function namedShapeWords(v: { kind: 'trade'; Owner: string; pawnsWord: string; pawns: readonly string[]; title: string; traded: string } | { kind: 'would'; Owner: string; pawns: readonly string[]; title: string; other: string; missing: string; stands: string; ownTitle: string; extra: string }): string {
  if (v.kind === 'trade') return `${v.Owner} ${v.pawnsWord} on ${andList([...v.pawns])} ${v.pawns.length === 1 ? 'sets' : 'set'} up ${v.title}: once ${v.traded} are traded, it stands.`;
  return `${v.Owner} pawns on ${andList([...v.pawns])} make the shape of ${v.title}, but ${v.other} ${v.missing[0]}-pawn stands on ${v.stands}, not ${v.missing}. With that pawn on ${v.missing}, it would be ${v.ownTitle} itself${v.extra}.`;
}
/** The checks that run out: the block, and the guard of the blocker. */
export function checksRunOutLine(v: { you: boolean; before: string; blockSan: string; guardPiece: string; guardSq: string; blocker: string }): string {
  return `${v.you ? 'Their' : 'Your'} checks run out: after ${v.before}, ${v.blockSan} steps in between, and ${v.you ? 'your' : 'their'} ${v.guardPiece} on ${v.guardSq} guards the ${v.blocker}, so no safe check is left and the checking stops there.`;
}
/** Counterplay that ties both pieces down. */
export function mutualTieLine(v: { said: string; piece: string; to: string; guardOwner: string; guardPiece: string; guardSquare: string; hits: string; owner: string }): string {
  return `${v.said} If the ${v.piece} comes to ${v.to} anyway, both pieces are tied: ${v.guardOwner} ${v.guardPiece} must stay on ${v.guardSquare} to guard ${v.hits}, and ${v.owner} ${v.piece} must stay on ${v.to} to keep it there. Once the ${v.piece} leaves, the ${v.guardPiece} is free again.`;
}
/** An open file a rook can take once a minor piece steps off its back square. */
export function fileLaterLine(f: string, name: string, back: string, rookSquare: string): string {
  return `The ${f}-file is open and no rook is on it yet: once your ${name} leaves ${f}${back}, R${f}${back} puts your rook on ${rookSquare} there, ready to use the file later.`;
}
/** Queen against a rook's or bishop's pawn: a draw alone; `movers`, other pawns that can still move. */
export function queenVsPawnAlone(fileWord: string, square: string, movers: readonly string[]): string {
  return movers.length
    ? `Against the ${fileWord} pawn on ${square} alone, a queen would only draw: the king hides in the corner and taking the pawn is stalemate. Here stalemate is no worry, since the pawns on ${movers.join(' and ')} can still move.`
    : `Against the ${fileWord} pawn on ${square} alone, a queen would only draw: the king hides in the corner and taking the pawn is stalemate.`;
}

// ── REVIEW READS' SENTENCES (reviewOpeningTheory, reviewPieceItinerary,
// rookBox, statusBand compute; these word it). ──
/** Review's book departure: where the student left the book, then its why. */
export function bookDepartureLine(gameSan: string, rest: string): string {
  return `Here's where you stepped out of book, with ${gameSan}. ${rest}`;
}
/** A piece's route through one square to where it landed. */
export function journeyLine(label: string, via: string, to: string): string {
  return `Follow the ${label}'s journey: by way of ${via}, it reaches ${to}.`;
}
/** A pawn capture that gains no time: the piece it would have hit had already left. */
export function vacatedTargetWords(v: { name: string; whose: string; piece: string; square: string; left: string }): string {
  return `${v.name} takes without hitting anything: ${v.whose} ${v.piece} had already left ${v.square} with ${v.left}, so the pawn that would have attacked it there gains no time.`;
}
/** The tempo that leaving first paid: a free move, spent bringing a piece out. */
export function tempoSpentWords(v: { left: string; capture: string; mine: boolean; san: string; whose: string; piece: string; from: string }): string {
  return `${v.left} first paid off: ${v.capture} hit nothing, so ${v.mine ? 'you' : 'they'} had a free move, and ${v.san} spends it bringing ${v.whose} ${v.piece} out from ${v.from}.`;
}
/** No bishop left to fork two pieces from one square. */
export function goneBishopWords(v: { name: string; B: string; square: string; bis: string; own: string; landedPiece: string; landed: string; otherPiece: string; other: string }): string {
  return `${v.name} has nothing to fear from ${v.B}${v.square}: ${v.bis} is off the board, so no bishop is left to come to ${v.square} and hit ${v.own} ${v.landedPiece} on ${v.landed} and ${v.own} ${v.otherPiece} on ${v.other} at once.`;
}
/** The two-rook ladder: a king held to one line by the pieces cutting it. */
export function rookLadderLine(mine: boolean, on: string, cutters: ReadonlyArray<{ piece: string; square: string; holds: string }>, edge: string): string {
  const held = cutters.map((x) => `${mine ? 'your' : 'their'} ${x.piece} on ${x.square} holds the ${x.holds}`).join(' and ');
  return `${mine ? 'Their' : 'Your'} king cannot leave the ${on}: ${held}${edge}. That is the two-rook ladder: with the lines beside the king cut, a check along the ${on} leaves it nowhere to go but along it.`;
}
/** The standing crossed a band: the new band, from the student's side. */
export function statusChangeWords(cur: 'lost' | 'worse' | 'level' | 'better' | 'winning', improved: boolean): string {
  if (improved) {
    if (cur === 'winning') return `You're winning this now — technique from here.`;
    if (cur === 'better') return `You've taken the better side of this.`;
    return `You've clawed it back to level.`;
  }
  if (cur === 'lost') return `This has slipped away — make it as hard as you can.`;
  if (cur === 'worse') return `You've drifted to the worse side here.`;
  // Down from winning but still better: the edge is not gone.
  if (cur === 'better') return `You're still better, but the win isn't clear any more.`;
  return `The edge is gone — it's level again.`;
}
/** Winning, but the pieces still at home are why it takes technique. */
export function winningNotOverLine(home: readonly string[]): string {
  return `It is not over yet: your ${andList([...home])} have not left their starting squares, so the win still takes technique.`;
}

// ── TACTICS, VERDICTS, TRIES AND STANDING HOLES (tacticGeometry,
// verdictWithReasons, wrongTryRefutation, boardComputers compute; these word it). ──
/** A deflection, said now and as the way that was there: the guard pulled off
 *  a square, and what lands there — or the other guard the next move hits. */
export function deflectionWords(v: { first: string; piece: string; s: string; z: string } & ({ kind: 'lands'; lands: string; landed: string } | { kind: 'second'; second: string; guardPiece: string; guard: string })): [string, string] {
  const { first, piece, s, z } = v;
  if (v.kind === 'lands') return [
    `${first}: once their ${piece} takes on ${s}, it no longer guards ${z}, and ${v.lands}.`,
    `${first} was the way: once their ${piece} took on ${s}, it no longer guarded ${z}, and ${v.landed}.`];
  return [
    `${first}: once their ${piece} takes on ${s}, it no longer guards ${z}. Then ${v.second} goes after the other guard of ${z}, the ${v.guardPiece} on ${v.guard}.`,
    `${first} was the way: once their ${piece} took on ${s}, it no longer guarded ${z}. Then ${v.second} would have gone after the other guard of ${z}, the ${v.guardPiece} on ${v.guard}.`];
}
/** The idea behind the second guard. */
export const SECOND_GUARD_IDEA = 'When two pieces guard one square, draw off the first, then go after the second.';
/** The bishop pair on a locked board: a plus that waits. */
export function bishopPairShutClause(who: string): string {
  return `${who} have the bishop pair, which waits for the locked centre to open`;
}
/** Their doubled pawns, and any pawn of theirs left alone. */
export function doubledPawnsClause(foe: string, files: readonly string[], lone: readonly string[]): string {
  return `${foe} pawns are doubled on the ${andList(files.map((f) => `${f}-file`))}${lone.length ? ` and ${foe} pawn${lone.length > 1 ? 's' : ''} on ${andList([...lone])} ${lone.length > 1 ? 'stand' : 'stands'} alone` : ''}, a damaged structure`;
}
/** A try that holds the position, or gives up only a little of the edge. */
export function tryPlayableWords(trySan: string, holds: boolean): string {
  return holds
    ? `${trySan} works too — it keeps the position as well as the best move does.`
    : `${trySan} is playable, but it gives up some of your edge. There is a stronger move here.`;
}
/** Held form of the king that lost castling. */
export const CASTLE_BY_HAND_HELD = 'Your king has lost castling — walk it to safety by hand, a rook coming across behind it.';
/** Your colour complex with no bishop of that colour. */
export function weakComplexMine(complex: string): string {
  return `Your ${complex} squares are weak: with no bishop of that colour, several of them have no pawn or bishop of yours to cover them.`;
}

// ── THE REVIEW BOARD TEACHER'S NEW READS (reviewMoveTeaching computes; these word it). ──
/** A pawn the move fixes as a target. */
export function fixesPawnLine(whose: string, square: string): string {
  return `Fixes ${whose} pawn on ${square}: it can no longer move or capture, and no pawn can come to guard it, so it stands there as a target.`;
}
/** A piece pressing down a half-open file, and the loose unit behind its target. */
export function halfOpenFilePress(v: { Mover: string; piece: string; file: string; whose: string; target: string; at: string; behind: { piece: string; square: string } | null }): string {
  const tail = v.behind ? ` Behind it, ${v.whose} ${v.behind.piece} on ${v.behind.square} has no guard: if the ${v.target} leaves ${v.at}, the ${v.behind.piece} hangs.` : '';
  return `${v.Mover} ${v.piece} presses down the half-open ${v.file}-file at ${v.whose} ${v.target} on ${v.at}.${tail}`;
}
/** The king stepping out of the checks it could be given. */
export function kingOutOfChecks(from: string, to: string, gone: readonly string[]): string {
  return `The king steps out of the checks: on ${from} it could be checked from ${andList([...gone])}, and on ${to} none of those reaches it.`;
}
/** A bishop whose centre pawns stand on the other colour. */
export function bishopPastChainWhy(v: { Mover: string; pawns: readonly string[]; dark: boolean; to: string; own: string; behind: string }): string {
  return ` ${v.Mover} centre pawns on ${andList([...v.pawns])} stand on ${v.dark ? 'light' : 'dark'} squares, so they never block this ${v.dark ? 'dark' : 'light'}-squared bishop: ${v.to} is its square in this structure, behind ${v.own} pawn on ${v.behind}.`;
}

// ── REVIEW'S TURNING-POINT TRIES (CoachGameReview.tsx asks; these word it). ──
/** The turning point found: the reveal without its "You played …" lead. */
export function turningFoundLine(reveal: string): string {
  return `That's it. ${reveal.replace(/^You played [^.]+\. /, '')}`;
}
/** A try that holds, then the engine's own pick. */
export function tryHoldsEnginePick(tryText: string, bestSan: string): string {
  return `${tryText} ${bestSan} was the engine's pick.`;
}
/** The lead when the student retries the move they played in the game. */
export const PLAYED_IN_GAME = 'That is what you played in the game. ';
