// THE DANYA BENCH (the build after the wiring map, David 2026-10-30: "I want
// different computers wired in different orders and quickly compared to how
// Danya narrates"). Every note of the voiced corpus sits on a real position
// and explains the move just played. For each one this runs the app's own
// computers and composers on that position and asks one question of each:
// did it say the idea Danya said?
//
//   BUILT — some computer produced the idea (the union of every source).
//   SAID  — a surface's composer kept it (the lesson beat, Review's move
//           inventory and the live composer's candidates are measured here).
//
// ONE TAGGER reads both sides, Danya's note and the coach's sentence, so the
// comparison is symmetric: an idea is a KIND (develop, pin, prevent, the
// alternative, the order, the line, the habit, …) anchored to the squares the
// sentence names, plus the move's own square. A kind whose point is a target
// (an attack, a pin, a break) must name the same square; a general kind
// (develop, castle, the plan) matches on the kind.
//
// Engine reads are cached once by scripts/bench/danya-reads.mjs; this file
// re-scores in minutes. Run:
//   DANYA_BENCH=1 npx vitest run src/services/danyaBench.measure.test.ts
// Optional: DANYA_BENCH_READS=<dir> (default audit-reports/.fixtures/danya-bench),
// DANYA_BENCH_LIMIT=<n> (first n notes with reads), DANYA_BENCH_SOURCES=a,b,
// DANYA_BENCH_IDS=<json keyed by note id> (only those boards).
// Writes audit-reports/danya-bench/report.json and prints the tables.
//
// REACH (WO-STORY-MATRIX-01 P1-0): per computer and per surface, how many
// notes it BUILT a fact on, how many of those facts REACHED that surface's
// composer, and how many the composer SAID. DANYA_BENCH_REACH=0 skips it.
import { it, expect } from 'vitest';
import { appendFileSync, existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { analysisOf, evalOf, linesOf, moverCost, type EngineRead } from '../test/replayGame';
import { newLessonVoice, BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { computeMoveFacets, NO_TEACHING_CONTEXT } from './reviewFullData';
import type { ReviewFacet } from './reviewFacet';
import { computePositionFacts, type PositionFactsResult } from './positionFacts';
import { studentMoveTeaching } from './learnBoardTeaching';
import { stakeValue, isStaked, stakeWc } from './factStakes';
import { factRelations } from './factRelations';
import { isProof } from './proof';
import { buildDeliberation, deliberationFacts, ruleOuts, NOTHING_SAID, moveWhy, bestMoveReason } from './deliberation';
import { decisiveReason, type DecisiveReason } from './decisiveReason';
import { answerQuestionThought } from '../coach/questionThought';
import { moveJob, bookMoveWhy, MINE, THEIRS } from './bookMoveWhy';
import { mastersMovesSync, __setLocalDbForTests } from './masterPlayLookup';
import { setOpeningIdentity } from './openingIdentity';
import { setOpeningPositions } from './openingPositions';
import { setKnownSlipIndexForTests } from './knownSlips';
import { computeMoveFundamentals } from './moveFundamentals';
import { buildReviewMoveTeaching } from './reviewMoveTeaching';
import { deepFact, theirTarget } from './threeFacts';
import { findProphylaxis, prophylaxisLine } from './prophylaxis';
import { depthClauses } from './thinkAloud';
import { readBoard } from './boardComputers';
import { notYetPlayed } from './notYetPlayed';
import { moveIntent, type IntentReads } from './moveIntent';
import { afterCapture, NO_PREV_CAPTURE, type PrevCaptureContext } from './captureRun';
import { secondReadsOf } from './inaccuracyCall';
import type { StoredWeighReads } from '../types';
/** The rating the Review columns weigh at — the one `buildReviewSegments`
 *  is given below, and the one `benchReviewWalk` and `weighedMoves.test` use.
 *  A speedrun's viewers are not the 400 of the cold-start prior. */
const BENCH_STUDENT_RATING = 1500;
import { composeThought, type ComposedThought, type ThoughtFact, type ThoughtSource, NOT_LED } from './thoughtComposer';
import type { FactKind } from './reviewFacetRank';
import { moveThoughtFacts, lessonComposed } from './moveThoughtFacts';
import { buildReviewSegmentsForTests, type ReviewMoveInput, type ReviewMoveSegment } from './coachFeatureService';
import { classifyCpLoss } from './gameAnalysisService';

import type { IdeaKind } from './ideaKind';
import { TEACHING_MOVES } from './teachingMoves';
import { classifyPhase } from './gamePhaseService';
import { facetLines } from '../test/reviewFacetLines';
import { writerFor } from './writerRegister';
// THE ONE IDEA VOCABULARY (2026-12-04): his kinds and ours are named in one
// place, so a second measurement cannot score against a different enum.
import { type Kind, type Idea, ALL_KINDS, IDEA_AS_KINDS, covers, distinctIdeas, factIdeas, ideasInText, sentencesOf } from './danyaIdeaKinds';

// ── the corpus and the cached reads ─────────────────────────────────────────

/** A cached engine read: the one shape `src/test/replayGame.ts` reads (the
 *  decision baseline and the short game read the same files the same way). */
type Read = EngineRead;
interface Note {
  id: string; lineSan: string[]; phase: string; studentSide: 'white' | 'black';
  explains: string; teaches: string; plans: string;
  /** The board this note is about, as the corpus stores it: pieces, side,
   *  castling, en passant. It is what joins a note to HIS SPEECH in the video
   *  dump (`speechFor`), which is keyed the same way — the ply cannot, because
   *  the dump numbers plies from the video's own board and `lineSan.length`
   *  numbers them from the line we stored. */
  positionKey: string;
}
interface Position {
  note: Note;
  own: boolean;
  mover: 'w' | 'b';
  student: 'w' | 'b';
  fenBefore: string;
  san: string;
  to: string;
  fenAfter: string;
  history: string[];
  theirLast: { fenBefore: string; san: string } | null;
  prev: PrevCaptureContext;
  before: Read[];
  after: Read[];
  /** The null-move reads (`scripts/bench/pass-reads.mjs`, the app's one null
   *  move): the other side to move before, the mover again after — what the
   *  threat readers read. Empty where the run has none. */
  passBefore: Read[];
  passAfter: Read[];
  /** One engine line per candidate the human model names, as the record keeps
   *  it (`MoveAnnotation.weighed`). Null where the weigh shard was not run. */
  weighed: StoredWeighReads | null;
  /** The engine's best move before, and its best reply after (none when the read is empty). */
  best: Read | undefined;
  reply: Read | undefined;
  /** The game's own moves after this one (the same video's later notes): what
   *  a lesson's line is — the taught continuation — never an engine guess. */
  ahead: string[];
}

const READS = process.env.DANYA_BENCH_READS ?? 'audit-reports/.fixtures/danya-bench';
/** The notes to read: the voiced corpus, or (DANYA_BENCH_NOTES) any file of the
 *  same shape — one game written one note a ply reads every move of that game. */
const NOTES = process.env.DANYA_BENCH_NOTES ?? 'public/data/voiced-teachings.json';
const RUN = process.env.DANYA_BENCH === '1' && existsSync(READS) && existsSync(NOTES);

/** The video a note belongs to (its id is vc-<video>-<n>). */
function videoOf(id: string): string { return id.replace(/^vc-/, '').replace(/-\d+$/, ''); }

/** Each note's continuation: the longest later note of the same video whose
 *  line extends this one. The real lesson reads its taught line ahead
 *  (`line`: the next BRIEFING_LINE_PLIES moves) and Review reads the whole
 *  game; the bench read an engine PV instead, which made every line-reading
 *  computer (the trip, the deep fact) narrate moves nobody played. */
function continuations(notes: readonly Note[]): Map<string, string[]> {
  const byVideo = new Map<string, Note[]>();
  for (const n of notes) {
    const v = videoOf(n.id);
    const list = byVideo.get(v) ?? [];
    list.push(n);
    byVideo.set(v, list);
  }
  const out = new Map<string, string[]>();
  for (const list of byVideo.values()) {
    for (const n of list) {
      let best: string[] | null = null;
      for (const m of list) {
        if (m.lineSan.length <= n.lineSan.length || (best && m.lineSan.length <= best.length)) continue;
        if (n.lineSan.every((san, k) => m.lineSan[k] === san)) best = m.lineSan;
      }
      out.set(n.id, best ? best.slice(n.lineSan.length) : []);
    }
  }
  return out;
}

function loadPositions(): Position[] {
  const notes: Note[] = JSON.parse(readFileSync(NOTES, 'utf8')).notes;
  const byId = new Map(notes.map((n) => [n.id, n]));
  const aheadOf = continuations(notes);
  const reads = new Map<string, { before: Read[]; after: Read[] }>();
  for (const f of readdirSync(READS).filter((x) => /^reads-\d+\.jsonl$/.test(x))) {
    for (const line of readFileSync(`${READS}/${f}`, 'utf8').split('\n')) {
      if (!line) continue;
      let r: { id: string; before?: Read[]; after?: Read[]; skip?: string };
      try { r = JSON.parse(line); } catch { continue; } // a shard still writing its last line
      if (r.before) reads.set(r.id, { before: r.before, after: r.after ?? [] });
    }
  }
  // THE MOVES A PLAYER WEIGHS, READ (`scripts/bench/danya-weigh-reads.ts`):
  // one engine line per candidate THE HUMAN MODEL names, which is what Review
  // actually carries (`MoveAnnotation.weighed`) and a different, wider set
  // than the engine's top five above. Absent where the shard has not been
  // run: the columns then fall back to the fan, and say so.
  const weighed = new Map<string, StoredWeighReads>();
  for (const f of readdirSync(READS).filter((x) => /^weigh-\d+\.jsonl$/.test(x))) {
    for (const line of readFileSync(`${READS}/${f}`, 'utf8').split('\n')) {
      if (!line) continue;
      let r: { id: string; weighed?: StoredWeighReads };
      try { r = JSON.parse(line); } catch { continue; }
      if (r.weighed) weighed.set(r.id, r.weighed);
    }
  }
  const passes = new Map<string, { passBefore: Read[]; passAfter: Read[] }>();
  for (const f of readdirSync(READS).filter((x) => /^pass-\d+\.jsonl$/.test(x))) {
    for (const line of readFileSync(`${READS}/${f}`, 'utf8').split('\n')) {
      if (!line) continue;
      let r: { id: string; passBefore?: Read[]; passAfter?: Read[] };
      try { r = JSON.parse(line); } catch { continue; }
      if (r.passBefore || r.passAfter) passes.set(r.id, { passBefore: r.passBefore ?? [], passAfter: r.passAfter ?? [] });
    }
  }
  const out: Position[] = [];
  for (const [id, r] of reads) {
    const note = byId.get(id);
    if (!note || note.lineSan.length === 0) continue;
    const c = new Chess();
    let prev: PrevCaptureContext = NO_PREV_CAPTURE;
    let theirLast: Position['theirLast'] = null;
    let fenBefore = c.fen();
    let ok = true;
    for (let k = 0; k < note.lineSan.length; k++) {
      fenBefore = c.fen();
      if (k === note.lineSan.length - 1) break;
      try {
        const mv = c.move(note.lineSan[k]);
        prev = afterCapture(prev, mv);
        if (k === note.lineSan.length - 2) theirLast = { fenBefore, san: mv.san };
      } catch { ok = false; break; }
    }
    if (!ok) continue;
    const san = note.lineSan[note.lineSan.length - 1];
    let mv;
    try { mv = c.move(san); } catch { continue; }
    const mover = mv.color;
    const student: 'w' | 'b' = note.studentSide === 'white' ? 'w' : 'b';
    out.push({
      note, own: mover === student, mover, student, fenBefore, san: mv.san, to: mv.to, fenAfter: c.fen(),
      history: note.lineSan.slice(0, -1), theirLast, prev, before: r.before, after: r.after, passBefore: passes.get(id)?.passBefore ?? [], passAfter: passes.get(id)?.passAfter ?? [], weighed: weighed.get(id) ?? null, best: r.before.at(0), reply: r.after.at(0),
      ahead: aheadOf.get(id) ?? [],
    });
  }
  out.sort((a, b) => a.note.id.localeCompare(b.note.id));
  const every = Math.max(1, Number(process.env.DANYA_BENCH_EVERY ?? 1));
  const offset = Number(process.env.DANYA_BENCH_OFFSET ?? 0) % every;
  // DANYA_BENCH_IDS=<json file keyed by note id>: only those boards (the
  // concept check puts his transcript ideas on their boards, David 2026-11-17:
  // "run the 'have' to make sure they work").
  const idsFile = process.env.DANYA_BENCH_IDS;
  const want = idsFile ? new Set(Object.keys(JSON.parse(readFileSync(idsFile, 'utf8')) as Record<string, unknown>)) : null;
  const sampled = out.filter((p, k) => (want ? want.has(p.note.id) : k % every === offset));
  const limit = Number(process.env.DANYA_BENCH_LIMIT ?? 0);
  return limit > 0 ? sampled.slice(0, limit) : sampled;
}

// ── reads in the app's shapes ───────────────────────────────────────────────

function sansOf(fen: string, uci: readonly string[], max = BRIEFING_LINE_PLIES): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci.slice(0, max)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
}
/** The line a lesson reads ahead of the move: the taught continuation, the
 *  same BRIEFING_LINE_PLIES the generator passes. */
function lineAhead(p: Position): string[] { return p.ahead.slice(0, BRIEFING_LINE_PLIES); }
function uciOf(fen: string, san: string): string | null {
  try { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion ?? ''); } catch { return null; }
}
/** Mover-POV cost of the played move, from the two cached reads. */
/** The engine's reads around the move, as the lesson generator reads them. */
function readsOf(p: Position): IntentReads | null {
  return p.before.length || p.after.length ? { before: linesOf(p.before), after: linesOf(p.after), passBefore: linesOf(p.passBefore), passAfter: linesOf(p.passAfter) } : null;
}

/** THE reason for the move he explains, as the chat reads it. */
const chatReasonOf = (p: Position): DecisiveReason | null => {
  const reads = readsOf(p);
  if (!reads) return null;
  try {
    return decisiveReason({ fenBefore: p.fenBefore, san: p.san, reads, seat: p.own ? 'student' : 'opponent', prevCapture: p.prev, asksToSee: false, namesStudentMoves: true });
  } catch { return null; }
};

function costCp(p: Position): number | null {
  return moverCost(p.mover, p.best, p.reply);
}

// ── the one tagger ──────────────────────────────────────────────────────────

/** Danya's five steps, plus the kinds that support them. */
const STEP_OF: Record<Kind, 'changed' | 'choices' | 'notYet' | 'line' | 'habit' | 'plan' | 'theory'> = {
  develop: 'changed', castle: 'changed', center: 'changed', space: 'changed', break: 'changed', attack: 'changed',
  defend: 'changed', pin: 'changed', fork: 'changed', skewer: 'changed', discovered: 'changed', trade: 'changed',
  capture: 'changed', prevent: 'changed', prepare: 'changed', tempo: 'changed', 'king-safety': 'changed',
  weakness: 'changed', structure: 'changed', outpost: 'changed', file: 'changed', diagonal: 'changed',
  activity: 'changed', mate: 'changed', material: 'changed', endgame: 'changed', trap: 'changed',
  alternative: 'choices', order: 'notYet', line: 'line', habit: 'habit', plan: 'plan', theory: 'theory', rescue: 'changed',
};

/** 🔴 ONE HONEST NUMBER PER STEP. `review` credits only the note's own ply and
 *  `reviewGame` credits anything said earlier in the game, and on three of four
 *  videos they disagree by 38-48 points — a measure driven by its crediting
 *  rule, not by the product. Neither column is wrong; each is right for a
 *  DIFFERENT kind of claim, so `reviewHonest` takes each step from the column
 *  that fits it.
 *
 *  Game-credited: the two steps the say-once ledger genuinely says ONCE A GAME
 *  — the opening's story (`theory`) and the habit. Everything else is per-move:
 *  what the move changed, the alternatives, the order, the line and the plan
 *  all move with the board, and crediting them game-wide is the inflation that
 *  made video 4 read 98%. `plan` stays per-move on purpose: the plan thread is
 *  game-long but re-stated whenever it changes, so the note's own ply is the
 *  fair test.
 *
 *  Read THIS column for "does Review speak his ideas consistently"; the other
 *  two stay in the report as the brackets around it. */
const GAME_CREDITED: ReadonlySet<string> = new Set(['theory', 'habit']);


/** Every idea in a text, per sentence: the kinds it names, anchored to the
 *  squares it names (a sentence that names none is about the move itself). */
/** OUR OPENING SENTENCE — what the student hears first. A SAN move ends in a
 *  letter or digit, so the split is on a period followed by a space and a
 *  capital or a dash ("…on d4. Their bishop…"), which keeps "O-O." and
 *  "Qxc6+." whole. An em dash or a colon does not end a sentence here: the
 *  clause after it is the same thought ("Their Rc1 has a point: it stops your
 *  fork with Nc2"). */
function firstSentence(text: string): string {
  const t = text.trim();
  const m = /[.!?](\s+)(?=[A-Z…"'-])/.exec(t);
  return m ? t.slice(0, m.index + 1) : t;
}

/** Danya's ideas, each counted once a note: a general kind once, a targeted
 *  kind once per square set. */
function words(text: string): number { return text.trim() ? text.trim().split(/\s+/).length : 0; }

// ── the sources: each returns what it would say on this position ───────────

type SourceId =
  | 'lesson' | 'reviewInventory' | 'liveCandidates' | 'studentMove' | 'deliberation' | 'moveJob'
  | 'fundamentals' | 'boardTeacher' | 'moveWhy' | 'bestMoveReason' | 'moveIntent' | 'deepFact'
  | 'theirTarget' | 'prophylaxis' | 'notYet' | 'notYetPlayed' | 'speedRun' | 'alternatives' | 'bookDeparture' | 'thought'
  | 'review' | 'reviewGame' | 'reviewNear' | 'chatReason' | 'chatThought';

/** Which sources are a SURFACE'S COMPOSER (what the student hears there) —
 *  every other source is a computer whose output only counts toward BUILT. */
const COMPOSER: Partial<Record<SourceId, string>> = {
  lesson: 'Lessons (the beat a lesson speaks with no note)',
  thought: 'The one composer (WO-ONE-COACH-01), lesson register',
  reviewInventory: 'Review (every facet the walk computes for the move)',
  review: 'Review (the walk\'s own line for the move, before the engine projections)',
  reviewGame: 'Review (the walk\'s whole game up to the move — a once-a-game claim counts where it was said)',
  reviewNear: 'Review (the move and either neighbour — sizes the off-by-one class, never the honest number)',
  liveCandidates: 'Live composer (every clause before the door)',
  chatReason: 'Chat before the reversal ("why that move?" — THE reason alone)',
  chatThought: 'Chat after the reversal (the ideas the question asks for, composed)',
};

/** One computation per note, read by both a source and REACH: each composer's
 *  input and output, kept with their labels (REACH reads the labels, a
 *  source the words). */
function once<T>(fn: (p: Position) => T): (p: Position) => T {
  const memo = new WeakMap<Position, T>();
  return (p) => {
    if (!memo.has(p)) memo.set(p, fn(p));
    return memo.get(p) as T;
  };
}

/** THE ONE COMPOSER on the lesson's inputs: the move's facts, plus the
 *  weighing the lesson computes for the student's own moves. */
const lessonPick = once((p: Position): { facts: ThoughtFact[]; composed: ComposedThought } => {
  // The lesson's own inputs: the engine's reads around the move (its choices
  // are the move's own facts now — the weighing is no longer spliced here).
  const facts = moveThoughtFacts({ moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, plainThreatsSeen: false, theory: true, story: true, poolDepth: true, tense: 'now',
    fenBefore: p.fenBefore, san: p.san, moverIsStudent: p.own, prev: p.prev,
    line: lineAhead(p), history: p.history, theirLast: p.theirLast, phrases: null, reads: readsOf(p), costCp: costCp(p),
  });
  return { facts, composed: composeThought(facts, 'lesson', { keys: new Set<string>() }, NOT_LED, null) };
});

/** THE CANDIDATES REVIEW WEIGHS. The weigh shard's real reads — one engine
 *  line per candidate the human model names, which is what the record stores
 *  (`MoveAnnotation.weighed`) — and, where that shard has not been run, the
 *  engine's top-five fan as a floor, the same fallback a lesson uses
 *  (`moveThoughtFacts.weighReads`).
 *
 *  🔴 THE FAN IS ONLY A FLOOR, AND IT COSTS REAL COVERAGE. Measured on his
 *  game: the model at 1500 names ...Be6 (p 0.059) and ...Nb6 (0.024) — the
 *  alternatives he actually discusses — and neither is anywhere near the
 *  engine's top five, so with the fan alone Review's `choices` step could not
 *  reach one of his alternatives on any note and read 0%. The shard takes
 *  78s for 25 notes. */
function weighedFor(p: Position): StoredWeighReads | null {
  if (p.weighed) return p.weighed;
  if (p.before.length < 2) return null;
  return { depth: 14, reads: p.before.map((r) => ({ moves: [...r.pv], evaluation: evalOf(r), mate: r.mate, ...(r.earlier ? { earlier: [...r.earlier] } : {}) })) };
}

/** 🔴 HIS OWN WORDS AT THE MOVE, when `DANYA_BENCH_SPEECH=1` (David 2026-12-04:
 *  "Not our short hand notes, but the YouTube video dump that's tied to fens").
 *
 *  The bench has always scored his side from `voiced-teachings.json` —
 *  `explains` + `teaches` + `plans`, a median of TWENTY words. That is our
 *  distillation of the video, so every coverage number it produced was measured
 *  against our own paraphrase of him, and the ideas the distiller dropped were
 *  never asked for at all.
 *
 *  🔴 THE SOURCE IS THE VIDEO DUMP, `data/video-narration/<videoId>.json`,
 *  WHICH IS ALREADY TIED TO FENS (David 2026-12-04: "You are not looking at the
 *  video dump for his speed runs and narrations tied to fens. Find them").
 *
 *  A first cut re-derived the alignment itself (`transcript-align.mjs`, matching
 *  raw auto-sub cues to the game's moves) and reached 41–65% of a game's moves.
 *  The dump was already on disk and already keyed: 439 videos, 22,888 moves,
 *  21,277 of them carrying speech — 93%. So the aligner is DELETED rather than
 *  kept beside it (the Lake Butler rule): two alignments of one video that
 *  disagree is exactly the drift this repo renames things to avoid, and the
 *  worse one was mine.
 *
 *  Matched on the POSITION KEY (pieces, side, castling, en passant), not the
 *  ply: the dump numbers plies from the video's own board and a note's
 *  `lineSan.length` numbers them from the line we stored, and the two part
 *  company the moment a video rewinds or shows a side line. The key is the
 *  same four fields `positionKey` already carries, so the join is exact and a
 *  transposition lands on the right speech. Ply is the fallback.
 *
 *  A note with no speech still falls back to the paraphrase and the run REPORTS
 *  the split: a number mixing the two without saying so would be the same class
 *  of lie this flag exists to end.
 *
 *  🔒 REFERENCE ONLY (§G9.1 step 8): his words are read from gitignored
 *  `data/`, never stored as narration and never committed. */
const SPEECH = process.env.DANYA_BENCH_SPEECH === '1';
let spokenNotes = 0;
let paraphrasedNotes = 0;
interface VideoSpeech { byKey: Map<string, string>; byPly: Map<number, string> }
const speechByVideo = new Map<string, VideoSpeech | null>();
const posKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
function speechFor(p: Position): string | null {
  if (!SPEECH) return null;
  const video = videoOf(p.note.id);
  if (!speechByVideo.has(video)) {
    try {
      const raw = JSON.parse(readFileSync(`data/video-narration/${video}.json`, 'utf8')) as {
        moves?: Array<{ ply?: number; fen?: string; said?: string }>;
      };
      const byKey = new Map<string, string>();
      const byPly = new Map<number, string>();
      for (const m of raw.moves ?? []) {
        const said = (m.said ?? '').trim();
        if (!said) continue;
        if (m.fen) byKey.set(posKey(m.fen), said);
        if (typeof m.ply === 'number') byPly.set(m.ply, said);
      }
      speechByVideo.set(video, { byKey, byPly });
    } catch { speechByVideo.set(video, null); }
  }
  const v = speechByVideo.get(video) ?? null;
  if (!v) return null;
  return v.byKey.get(posKey(p.note.positionKey)) ?? v.byPly.get(p.note.lineSan.length) ?? null;
}

/** Review's own line for the move, with its `[tag]`s: the walk's segment
 *  builder over the note's line (the one door, the habit closing the turn),
 *  graded from the two cached reads; the earlier moves carry no reads and
 *  speak by need. The whole known game is walked (Review reads the game's own
 *  moves ahead of a ply); the note's move carries the two cached reads. */
/** Every position of a video, so the walk can be built once per game. Loaded
 *  from the WHOLE notes file, never the shard: a shard holds every fourth note,
 *  and a game walked from a quarter of its own moves is a different game. */
const positionsOfVideo = (() => {
  let byVideo: Map<string, Position[]> | null = null;
  return (video: string): Position[] => {
    if (!byVideo) {
      byVideo = new Map();
      for (const q of loadPositions()) {
        const v = videoOf(q.note.id);
        const list = byVideo.get(v);
        if (list) list.push(q); else byVideo.set(v, [q]);
      }
    }
    return byVideo.get(video) ?? [];
  };
})();

/** 🔴 ONE WALK PER GAME, NOT ONE PER NOTE (2026-12-04).
 *
 *  The walk below used to be built per NOTE: the game truncated at that note's
 *  ply, with the engine's reads attached to the LAST ply only. Two things were
 *  wrong with that, and the second is why the fix was worth making:
 *
 *  1. COST. Every note rebuilt every ply before it, so a game of n noted moves
 *     cost O(n²) segment builds. On the ten densest speedruns (up to 122 plies)
 *     the full-column run measured 1.3 notes a minute — eight hours for 711
 *     notes, which is not a measurement anyone will re-run.
 *  2. TRUTH. A real review has EVERY ply graded, with its reads; this gave the
 *     walk one graded ply and nulls behind it. So the walk was reading a game
 *     no student ever sees, and the `review` / `reviewGame` columns were
 *     measured against it.
 *
 *  Now the game is walked ONCE, with each note's reads at its OWN ply, and
 *  every note reads its segment out of that walk. The numbers it produces are
 *  not comparable with the per-note ones before this date — those are
 *  superseded, not a baseline to diff against.
 *
 *  A note whose line is NOT a prefix of the game's longest line (a variation
 *  the video shows off to the side) keeps its own per-note walk, because
 *  splicing it into the main line would walk a game that was never played. */
const walkOfGame = (() => {
  const memo = new Map<string, { segs: ReviewMoveSegment[]; sans: string[] }>();
  return (video: string, mates: readonly Position[]): { segs: ReviewMoveSegment[]; sans: string[] } | null => {
    if (memo.has(video)) return memo.get(video) ?? null;
    // The game is the longest line any of its notes carries, plus what follows.
    let spine: Position | null = null;
    for (const q of mates) if (!spine || q.note.lineSan.length > spine.note.lineSan.length) spine = q;
    if (!spine) return null;
    const legal = new Chess();
    const sans: string[] = [];
    for (const san of [...spine.note.lineSan, ...spine.ahead]) {
      try { sans.push(legal.move(san).san); } catch { break; }
    }
    // Each note's reads at its own ply, so the walk is graded the way a real
    // review is. A note off the spine is left out (it keeps its own walk).
    const at = new Map<number, Position>();
    for (const q of mates) {
      const k = q.note.lineSan.length - 1;
      if (k < 0 || k >= sans.length) continue;
      if (q.note.lineSan.some((san, i) => sans[i] !== san)) continue;
      at.set(k, q);
    }
    const board = new Chess();
    const inputs: ReviewMoveInput[] = sans.map((san, k) => {
      const mv = board.move(san);
      const q = at.get(k) ?? null;
      const cost = q ? costCp(q) : null;
      return {
        ply: k + 1, san: mv.san, isCoachMove: false,
        classification: q && cost !== null ? classifyCpLoss(cost, q.best ? evalOf(q.best) : null, q.reply ? evalOf(q.reply) : null, q.mover === 'w', false, q.fenBefore, q.san) : null,
        evaluation: q?.reply ? evalOf(q.reply) : null,
        preMoveEval: q?.best ? evalOf(q.best) : null,
        bestMove: q?.best?.uci ?? null,
        fenAfter: board.fen(),
        ...(q && cost !== null ? { costCp: cost } : {}),
        ...(q && weighedFor(q) ? { weighed: weighedFor(q) as StoredWeighReads } : {}),
        ...(q?.best && q?.reply ? { pv: {
          afterPlayed: [...q.reply.pv], afterBest: q.best.pv.slice(1), depth: 14,
          ...(q.reply.earlier ? { earlierPlayed: [...q.reply.earlier] } : {}),
          ...(q.best.earlier ? { earlierBest: [...q.best.earlier] } : {}),
        } } : {}),
      };
    });
    const segs = buildReviewSegmentsForTests(inputs, spine.student === 'w' ? 'white' : 'black', null, true, BENCH_STUDENT_RATING);
    const out = { segs, sans };
    memo.set(video, out);
    return out;
  };
})();

const reviewWalk = once((p: Position): { noteIdx: number; segs: ReviewMoveSegment[] } => {
  const noteIdx = p.note.lineSan.length - 1;
  const game = walkOfGame(videoOf(p.note.id), positionsOfVideo(videoOf(p.note.id)));
  // On the spine, read this note's segment out of the game's one walk.
  if (game && noteIdx < game.sans.length && p.note.lineSan.every((san, i) => game.sans[i] === san)) {
    return { noteIdx, segs: game.segs };
  }
  const sans: string[] = [];
  const legal = new Chess();
  for (const san of [...p.note.lineSan, ...p.ahead]) {
    try { sans.push(legal.move(san).san); } catch { break; }
  }
  const board = new Chess();
  const cost = costCp(p);
  const inputs: ReviewMoveInput[] = sans.map((san, k) => {
    const mv = board.move(san);
    const last = k === noteIdx;
    return {
      ply: k + 1, san: mv.san, isCoachMove: false,
      classification: last && cost !== null ? classifyCpLoss(cost, p.best ? evalOf(p.best) : null, p.reply ? evalOf(p.reply) : null, p.mover === 'w', false, p.fenBefore, p.san) : null,
      evaluation: last && p.reply ? evalOf(p.reply) : null,
      preMoveEval: last && p.best ? evalOf(p.best) : null,
      bestMove: last ? p.best?.uci ?? null : null,
      fenAfter: board.fen(),
      ...(last && cost !== null ? { costCp: cost } : {}),
      // 🔴 THE WALK GETS THE SAME INPUTS AS THE FACET COLUMN. Measured with
      // these absent, the facet column's own pool said the line 47% of the
      // time and the WALK said it 20% — the gap was the harness, not the
      // decider: `weighed` is where Review's weighing comes from
      // (`MoveAnnotation.weighed` ← `finishReviewReads({weigh: true})`), and
      // `pv` is where a line past two moves gets its second read to be named
      // at all (`lineTrust`). A real review carries both on every flagged ply.
      ...(last && weighedFor(p) ? { weighed: weighedFor(p) as StoredWeighReads } : {}),
      ...(last && p.best && p.reply ? { pv: {
        afterPlayed: [...p.reply.pv], afterBest: p.best.pv.slice(1), depth: 14,
        ...(p.reply.earlier ? { earlierPlayed: [...p.reply.earlier] } : {}),
        ...(p.best.earlier ? { earlierBest: [...p.best.earlier] } : {}),
      } } : {}),
    };
  });
  const segs = buildReviewSegmentsForTests(inputs, p.student === 'w' ? 'white' : 'black', null, true, BENCH_STUDENT_RATING);
  return { noteIdx, segs };
});

/** The walk's line for the note's own move. */
const reviewNarration = (p: Position): string | null => {
  const { noteIdx, segs } = reviewWalk(p);
  return segs.find((seg) => seg.ply === noteIdx + 1)?.narration ?? null;
};

/** 🔴 THE WALK'S WHOLE GAME UP TO AND INCLUDING THE MOVE — because Review says
 *  a once-a-game claim ONCE, EARLY, and the `review` column above keeps only
 *  the note's own segment.
 *
 *  Measured (2026-12-03, probe on video 1): the walk names the opening on plies
 *  5 and 6 ("This game is the Sicilian Defense: Smith-Morra Gambit… It offers a
 *  pawn, and you almost always take it on d4."), and his four theory notes sit
 *  on plies 7, 8, 12 and 13. Scoring each note against its own segment alone
 *  therefore read `theory` 0/4 — and 0/2, 0/2 on the next two videos, 0 of 8 —
 *  when the claim HAD been said, under the say-once ledger the design asks for.
 *  The lesson column is composed fresh per note, so it re-says the opening on
 *  every one and scored 6 of the same 8: the gap was the harness comparing a
 *  surface WITH a game-long ledger against one without.
 *
 *  Both columns are reported: `review` is "said on this move", `reviewGame` is
 *  "said on this move or earlier in this game" — which is what a once-a-game
 *  claim means. Neither replaces the other; a step that is 0 in BOTH is a real
 *  gap. */
const reviewGameNarration = (p: Position): string | null => {
  const { noteIdx, segs } = reviewWalk(p);
  const said = segs.filter((seg) => seg.ply <= noteIdx + 1).map((seg) => seg.narration).filter((t): t is string => !!t);
  return said.length ? said.join(' ') : null;
};

/** 🔴 THE MOVE AND ITS NEIGHBOURS — the instrument check on the per-move
 *  number (2026-12-03). Reading the `changed` misses by hand found a class
 *  that is a crediting artifact rather than a gap: he says the tempo gain on
 *  their RECAPTURE (vc-Q0CTfDwnd3A-14, "you've earned a tempo, since Black
 *  made an extra move with their bishop") and the walk says it on OUR capture
 *  one ply earlier ("taking back is its second move instead of its first, so
 *  that trade cost them a move"). The student heard the idea; the per-move
 *  column scored it a miss.
 *
 *  So three brackets, not two: `review` (this move), `reviewNear` (this move
 *  or either neighbour) and `reviewGame` (anywhere up to here). The honest
 *  number stays `review` for per-move steps — `reviewNear` is NOT a softer
 *  honest column, it exists to SIZE the off-by-one class. A step whose
 *  `reviewNear` is far above its `review` is a timing problem; one where both
 *  are low is a missing computer. */
const reviewNearNarration = (p: Position): string | null => {
  const { noteIdx, segs } = reviewWalk(p);
  const here = noteIdx + 1;
  const said = segs.filter((seg) => Math.abs(seg.ply - here) <= 1).map((seg) => seg.narration).filter((t): t is string => !!t);
  return said.length ? said.join(' ') : null;
};

/** Every facet Review computes for the move, as the facts its computers made
 *  — so reach is read off each fact's own `computer`, the same grain the
 *  lesson column uses (`THOUGHT_COMPUTER[f.source]`).
 *
 *  🔴 Reach used to be read by mapping each facet's TAG through a
 *  hand-written table in this file (`FACT_COMPUTER`). Many computers emit one
 *  tag, so that derivation manufactured gaps: the REACH table showed
 *  `bookMoveWhy#moveJob` reached by the lesson 17 times and by Review ZERO,
 *  and seventeen other computers the same way, which reads as "Review is
 *  wired to none of them" and was never a measurement of that. */
const reviewRecords = once((p: Position): ReviewFacet[] => {
  const best = p.best;
  const bestSan = best ? sansOf(p.fenBefore, [best.uci], 1).at(0) ?? null : null;
  const replySan = p.reply ? sansOf(p.fenAfter, [p.reply.uci], 1).at(0) ?? null : null;
  const playedUci = uciOf(p.fenBefore, p.san);
  return computeMoveFacets({
    // 🔴 REVIEW'S PLY IS 1-BASED — the move itself is `allSans[ply - 1]` and
    // `allSans[ply]` is their actual reply. Passing `p.history.length` (this
    // measure's first version) was off by one, so every ply-indexed read in
    // the column read the wrong move: the history was short by one, the
    // played move was handed back as "their reply" (`advantageWasMissed`,
    // `fundamentalVerdict`, the recapture reads), and `sacIdx: ply - 1`
    // pointed at the move before. `reviewNarration` above already numbers it
    // `noteIdx + 1`; this is the same number.
    fenBefore: p.fenBefore, fenAfter: p.fenAfter, san: p.san, ply: p.history.length + 1,
    moverColor: p.mover === 'w' ? 'white' : 'black', playerColor: p.student === 'w' ? 'white' : 'black',
    studentColorWB: p.student, evaluation: p.reply ? evalOf(p.reply) : null,
    preMoveEval: best ? evalOf(best) : null, costCp: costCp(p), heardVerdict: null, classification: null,
    bestMoveSan: bestSan, bestLineUci: best?.pv ?? [], playedLineEarlierUci: null, playedLineUci: playedUci ? [playedUci, ...(p.reply?.pv ?? [])] : [],
    secondReads: secondReadsOf({ topLines: linesOf(p.before) }, { topLines: linesOf(p.after) }),
    replyBestSan: replySan, replyEvaluation: p.reply ? evalOf(p.reply) : null,
    prevCap: p.prev, allSans: [...p.note.lineSan, ...p.ahead], forcedRunStartPly: null, forcedRunFact: null, seenFundamentals: new Set(),
    // 🔴 REVIEW IS GIVEN ITS CANDIDATE READS, exactly as the lesson column
    // derives them (`moveThoughtFacts.weighReads`): the fan before the move,
    // every line of it a read of its own first move. Measured with
    // `NO_TEACHING_CONTEXT` here instead, Review's whole weighing — the
    // tempting try and its refutation, the move of the same worth, the
    // piece's other squares — could not be produced AT ALL, and its column
    // read 0% on his choices for want of an input, not for want of a
    // computer. The ninth instrument gap of this shape; the walk measure
    // (`benchReviewWalk`) builds the same field from `candidateMoves`.
    // It UNDERSTATES production review, which carries one engine read per
    // candidate the human model says a player weighs (`MoveAnnotation.weighed`
    // ← `finishReviewReads({weigh: true})`) rather than the top-N fan. The
    // understatement is the safe direction: every fact it does produce is one
    // the app produces from reads it already has.
    // And the board before the previous ply, which every prior-move read gates
    // on (`prior = ply >= 2 && ctx.teaching.prevFenBefore`): the recapture
    // reads, the timing read, the square choice's prior move. Null here left
    // them all silent. It is `theirLast` — `allSans[ply - 2]` is its move.
    teaching: { ...NO_TEACHING_CONTEXT, prevFenBefore: p.theirLast?.fenBefore ?? null, // 🔴 AND AT THE RATING THE WALK USES, not the cold-start one. The whole
    // point of `weighedReads` is the moves a player AT THIS RATING weighs
    // (the human model picks the candidate set), and `DEFAULT_STUDENT_RATING`
    // is 400 — the naive-capture set, not the set a speedrun's viewers
    // consider. `buildReviewSegmentsForTests` above already passes 1500, so
    // the two halves of this one measure disagreed; `benchReviewWalk` and
    // `weighedMoves.test` both use 1500. The lesson column keeps the
    // cold-start rating on purpose: a lesson has no student in hand.
    weigh: { rating: BENCH_STUDENT_RATING, reads: weighedFor(p)?.reads ?? null } },
  });
});

/** The same facets as the lines Review speaks them in, `[tag]` first. */
const reviewFacets = once((p: Position): string[] => facetLines(reviewRecords(p)));

/** The live composer on the board after the move, asked (chat's posture):
 *  its candidates are every clause before the door, its clauses what spoke. */
const liveRead = once((p: Position): Promise<PositionFactsResult> => {
  const cost = costCp(p);
  return computePositionFacts({ theory: true, namesPlayedMove: true,
    boardComputers: 'composer', posture: 'asked', fen: p.fenAfter, history: [...p.note.lineSan],
    moverColor: p.mover === 'w' ? 'b' : 'w', studentColor: p.student, analysis: analysisOf(p.after),
    cpLossCp: p.own ? cost : null,
    lastMove: p.own ? { fenBefore: p.fenBefore, san: p.san, cpLoss: cost, historySans: p.history, reads: null } : undefined,
    opponentLastMove: p.own ? undefined : { fenBefore: p.fenBefore, san: p.san },
  });
});

const TAG = /\[([a-z0-9-]+)\]/gi;
const tagsOf = (text: string | null): string[] => [...(text ?? '').matchAll(TAG)].map((m) => m[1].toLowerCase());

/** The lesson's whole thought, computed once a note: its sentence is the
 *  `lesson` column, its kept facts that column's ideas (`KEPT_FACTS`). */
const lessonFull = once((p: Position) => lessonComposed({ namesPlayedMove: true, theory: true, story: true, poolDepth: true,
  fenBefore: p.fenBefore, san: p.san, prev: p.prev, moverIsStudent: p.own,
  line: lineAhead(p), history: p.history, theirLast: p.theirLast, reads: readsOf(p), costCp: costCp(p),
}, newLessonVoice(), null));

const SOURCES: Record<SourceId, (p: Position) => string | string[] | null | Promise<string | string[] | null>> = {
  lesson: (p) => lessonFull(p).spoken,
  thought: (p) => lessonPick(p).composed.spoken,
  // THE REVERSED MATRIX, measured (2026-11-06): "why that move?" asked on the
  // move he explains — the chat's old answer (THE reason alone) against the
  // composed one (the ideas the question asks for, `QUESTION_IDEAS`).
  chatReason: (p) => chatReasonOf(p)?.text ?? null,
  chatThought: (p) => {
    const reads = readsOf(p);
    const studentColor = p.student === 'w' ? 'white' as const : 'black' as const;
    if (p.own) {
      return answerQuestionThought('why-best-move', { fen: p.fenBefore, history: p.history, studentColor, bestUci: uciOf(p.fenBefore, p.san), reads, reason: chatReasonOf(p)})?.text ?? null;
    }
    return answerQuestionThought('opponent-move', { fen: p.fenAfter, history: [...p.history, p.san], studentColor, bestUci: null, reads, reason: null})?.text ?? null;
  },
  review: (p) => reviewNarration(p)?.replace(/\[[a-z0-9-]+\]\s*/gi, '') || null,
  reviewGame: (p) => reviewGameNarration(p)?.replace(/\[[a-z0-9-]+\]\s*/gi, '') || null,
  reviewNear: (p) => reviewNearNarration(p)?.replace(/\[[a-z0-9-]+\]\s*/gi, '') || null,
  reviewInventory: (p) => reviewFacets(p).map((f) => f.replace(/^\[[^\]]+\]\s*/, '')),
  liveCandidates: async (p) => (await liveRead(p)).candidates.map((c) => c.text),
  studentMove: (p) => {
    if (!p.own) return null;
    const best = p.best;
    return studentMoveTeaching({ linesAfter: [], namesStudentMoves: true, theory: true,
      fenBefore: p.fenBefore, san: p.san, history: p.history, cpLoss: costCp(p), bothCp: true,
      bestSan: best ? sansOf(p.fenBefore, [best.uci], 1).at(0) ?? null : null,
      bestLine: linesOf(p.before)[0], reply: p.reply ? sansOf(p.fenAfter, [p.reply.uci], 1).at(0) ?? null : null,
      cpAfter: p.reply ? evalOf(p.reply) : null, topLines: linesOf(p.before),
    }).map((h) => h.text);
  },
  deliberation: (p) => {
    const d = buildDeliberation({ priorMove: null, analysis: { topLines: linesOf(p.before) }, fenBefore: p.fenBefore, moverColor: p.mover, prevCapture: p.prev });
    return d ? deliberationFacts(d, new Set(), true) : null;
  },
  moveJob: (p) => moveJob(p.fenBefore, p.san, p.mover, p.own ? MINE : THEIRS, null, [])?.clause ?? null,
  fundamentals: (p) => computeMoveFundamentals(p.fenBefore, p.san, p.mover === 'w' ? 'white' : 'black').map((f) => f.selfContained),
  boardTeacher: (p) => buildReviewMoveTeaching(p.fenBefore, p.san, p.own),
  moveWhy: (p) => moveWhy(p.fenBefore, p.san, p.mover, p.prev),
  bestMoveReason: (p) => {
    const best = p.best;
    if (!best || uciOf(p.fenBefore, p.san) !== best.uci) return null;
    return bestMoveReason(p.fenBefore, p.san, p.mover, { mateIn: best.mate !== null ? Math.abs(best.mate) : null, prevCapture: p.prev });
  },
  moveIntent: (p) => moveIntent(p.fenBefore, p.san,
    { before: linesOf(p.before), passBefore: linesOf(p.passBefore), after: linesOf(p.after), passAfter: linesOf(p.passAfter) },
    p.own ? 'student' : 'opponent')?.text ?? null,
  deepFact: (p) => deepFact(p.fenBefore, p.san, lineAhead(p), p.own)?.text ?? null,
  theirTarget: (p) => theirTarget(p.theirLast, p.own, false)?.text ?? null,
  prophylaxis: (p) => {
    const ph = findProphylaxis(p.fenBefore);
    return ph && ph.prevention.san.replace(/[+#]$/, '') === p.san.replace(/[+#]$/, '') ? prophylaxisLine(ph) : null;
  },
  notYet: (p) => {
    const best = p.best;
    const bestSan = best ? sansOf(p.fenBefore, [best.uci], 1).at(0) : undefined;
    if (!best || !bestSan) return null;
    return readBoard('notYet', { fen: p.fenBefore, bestSan, pv: best.pv, student: p.mover })?.text ?? null;
  },
  // Every alternative the weighing would rule out, with its reason, whether or
  // not the position is a real fork (the composer gates that; BUILT should not).
  alternatives: (p) => {
    const d = buildDeliberation({ priorMove: null, analysis: { topLines: linesOf(p.before) }, fenBefore: p.fenBefore, moverColor: p.mover, prevCapture: p.prev });
    return d ? ruleOuts(d, NOTHING_SAID).map((r) => r.text) : null;
  },
  // The masters' main move here and what the played move left undone, when
  // the move left the book (bookMoveWhy reads the job of the main move).
  bookDeparture: (p) => {
    const masters = mastersMovesSync(p.fenBefore);
    if (!masters || masters.length === 0) return null;
    const main = [...masters].sort((a, b) => b.games - a.games)[0];
    return bookMoveWhy(p.fenBefore, main.san, p.san, p.student)?.text ?? null;
  },
  notYetPlayed: (p) => {
    const best = p.best;
    const bestSan = best ? sansOf(p.fenBefore, [best.uci], 1).at(0) ?? null : null;
    return notYetPlayed(p.fenBefore, p.san, bestSan, costCp(p) ?? 999)?.text ?? null;
  },
  speedRun: (p) => depthClauses({ theory: true,
    fen: p.fenAfter, history: [...p.note.lineSan],
    topLines: linesOf(p.after).map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate })),
    studentColor: p.student, nameMove: true,
    lastStudentMove: p.own ? { fenBefore: p.fenBefore, san: p.san } : undefined,
    lastOpponentMove: p.own ? undefined : { fenBefore: p.fenBefore, san: p.san },
  }).map((c) => c.text),
};

/** THE FACTS A COLUMN KEPT, where the column composes through the one composer
 *  — so its ideas are scored as the PRODUCER states them and not by the words
 *  it chose (`danyaIdeaKinds.factIdeas`). A column absent here is scored by its
 *  prose alone, which is a floor, never a wrong answer. */
const KEPT_FACTS: Partial<Record<SourceId, (p: Position) => ReadonlyArray<{ idea: IdeaKind; squares: readonly string[] }>>> = {
  lesson: (p) => lessonFull(p).kept,
  thought: (p) => lessonPick(p).composed.kept,
};

// ── REACH: which computer's fact reached which composer ─────────────────────
//
// WO-STORY-MATRIX-01 P1-0 (David 2026-10-30: "All of this is built! Why is it
// not wired in?"). The static map (scripts/computer-reach.mjs) says which
// computer CAN reach a surface; this says which DID, note by note:
//   BUILT   — the computer produced a fact on the note;
//   REACHED — that fact is in the surface's composer input (lesson: the one
//             composer's facts; review: the facets the walk computes, and what
//             it said; chat: the live composer's candidates);
//   SAID    — the composer kept it.
// Facts do not yet say which computer made them, so THE PROVENANCE MAP below
// reads it off the label each surface tags a fact with — temporary: P1-3 puts
// a `computer` on every fact and this map is deleted. The keys are the reach
// inventory's (`file#fn`, scripts/computer-reach/computers.json) wherever the
// producer has a row there; a producer the inventory never listed is named
// by its own function, and the table marks it (†) — the inventory's gap.
// Learn's door is assembled in CoachTeachPage, out of the bench's reach: its
// reach is read off the `learn-turn-decision` rows of the Learn audit.

/** The ThoughtFact sources (lesson, and Review's move line) → computer. */
const THOUGHT_COMPUTER: Record<ThoughtSource, string> = {
  openingStory: 'services/openingStory.ts#openingStoryAt',
  openingTheory: 'services/openingTheory.ts#openingTheoryFacts',
  moveGains: 'services/moveStops.ts#moveStops',
  speedRun: 'services/thinkAloud.ts#depthClauses',
  boardDepth: 'services/boardComputers.ts#readBoardAll',
  knownSlip: 'services/knownSlips.ts#knownSlip',
  costReason: 'services/costReason.ts#allowedClause',
  moveThreat: 'services/moveThreat.ts#moveThreat',
  gambitIdea: 'services/gambitIdea.ts#gambitIdea',
  moveWhy: 'services/deliberation.ts#moveWhy',
  briefing: 'services/reviewMoveBriefing.ts#buildReviewMoveBriefing',
  picture: 'services/pictureLedger.ts#pictureConclusions',
  boardTeacher: 'services/reviewMoveTeaching.ts#buildReviewMoveTeachingFact',
  moveJob: 'services/bookMoveWhy.ts#moveJob',
  fundamental: 'services/moveFundamentals.ts#computeMoveFundamentals',
  deepFact: 'services/threeFacts.ts#deepFact',
  binding: 'services/threeFacts.ts#binding',
  pieceRoute: 'services/pieceRoute.ts#pieceRoute',
  refuted: 'services/refutedAlternative.ts#refutedAlternative',
  alternatives: 'services/deliberation.ts#buildDeliberation',
  prophylaxis: 'services/prophylaxis.ts#findProphylaxis',
  notYet: 'services/inBetweenMove.ts#inBetweenMove',
  bestLine: 'services/deliberation.ts#buildDeliberation',
  counterThreat: 'services/counterThreat.ts#counterThreat',
  theirAim: 'services/threeFacts.ts#theirTarget',
  planChoice: 'services/planChooser.ts#planChoice',
  moveOrder: 'services/moveOrder.ts#moveOrder',
  structureLines: 'services/structureReads.ts#linesStructure',
  purpose: 'services/moveIntent.ts#moveIntent',
  studentMove: 'services/learnBoardTeaching.ts#studentMoveTeaching',
  kingWalk: 'services/kingWalk.ts#castleByHandMove',
  ifTheyPlay: 'services/ifTheyPlay.ts#ifTheyPlay',
  baitSet: 'services/ifTheyPlay.ts#baitBranch',
  weighed: 'services/weighedMoves.ts#temptingRefuted',
  teachingMove: 'services/pawnBreak.ts#pawnBreak',
  evalRead: 'services/reviewMoveBriefing.ts#evalReading',
  boardRead: 'services/boardComputers.ts#readBoardAll',
  desperado: 'services/desperado.ts#desperadoAt',
  emptyCheck: 'services/emptyCheck.ts#emptyCheckAt',
};

/** Review's facet tags and the live composer's clause kinds (ONE vocabulary,
 *  `FactKind`) → the computer that writes them. Where one label has two
 *  producers, the one that writes it most is named. */
const FACT_COMPUTER: Record<FactKind, string> = {
  move: 'services/pvPlayback.ts#computePlyFacts',
  quality: 'services/reviewFullData.ts#correctionAgainstHeard',
  principle: 'services/principleVoice.ts#(module)',
  how: 'services/principleVoice.ts#(module)',
  eval: 'services/reviewFullData.ts#computeMoveFacets',
  delta: 'services/boardDelta.ts#(module)',
  does: 'services/reviewFullData.ts#describeMoveInfluence',
  tactic: 'services/tacticsDetector.ts#detectTactics',
  threat: 'services/groundedAnswer.ts#detectNewThreat',
  loose: 'services/threatProof.ts#provenThreatLine',
  count: 'services/reviewTeachingPoints.ts#attackerDefenderCount',
  royal: 'services/reviewTeachingPoints.ts#royalDefenderTarget',
  trapped: 'services/reviewTeachingPoints.ts#trappedOnBoard',
  sac: 'services/reviewSacrifice.ts#(module)',
  'sac-why': 'services/reviewForcedSequence.ts#(module)',
  forced: 'services/reviewForcedSequence.ts#(module)',
  king: 'services/reviewSacrifice.ts#(module)',
  rook7: 'services/reviewTeachingPoints.ts#rookOnSeventh',
  passer: 'services/reviewTeachingPoints.ts#passedPawnPush',
  badbishop: 'services/reviewTeachingPoints.ts#badEnemyBishop',
  worst: 'services/reviewTeachingPoints.ts#worstPlacedFriendlyPiece',
  minority: 'services/positionReadingService.ts#findMinorityAttack',
  complex: 'services/positionReadingService.ts#findColorComplexWeakness',
  structure: 'services/boardStructure.ts#describeStructure',
  verdict: 'services/reviewPositionalAssessment.ts#assessPositionalEdge',
  opening: 'services/mastersPlanRead.ts#mastersPlanLine',
  // The opening's story names each beat's kind (P1-4); the priority before
  // the move is one kind on every surface.
  'opening-cost': 'services/openingStory.ts#openingStoryAt',
  'opening-theirs': 'services/openingStory.ts#openingStoryAt',
  'opening-story': 'services/openingStory.ts#openingStoryAt',
  'opening-fork': 'services/openingStory.ts#openingStoryAt',
  priority: 'services/playCommentary.ts#buildPriorityFirst',
  'opp-dev': 'services/reviewOpponentCommentary.ts#(module)',
  'their-habit': 'services/thinkAloud.ts#opponentHabits',
  'your-habit': 'services/thinkAloud.ts#habitsOf',
  held: 'services/coachFeatureService.ts#generateReviewNarration',
  'last-here': 'services/lastTimeHere.ts#lastTimeHere',
  'opp-target': 'services/reviewOpponentCommentary.ts#(module)',
  endgame: 'services/reviewMoveTeaching.ts#nameEndgamePhase',
  'plan-now': 'services/nextPlans.ts#deriveNextPlans',
  'plan-worst-piece': 'services/nextPlans.ts#deriveNextPlans',
  'plan-race': 'services/planRace.ts#detectPlanRace',
  'plan-arc': 'services/lookaheadPlan.ts#gameArcs',
  'plan-middlegame': 'services/reviewStrategicOrientation.ts#buildMiddlegameOrientation',
  'plan-line': 'services/pvPlayback.ts#computePvLine',
  consequence: 'services/pvPlayback.ts#computePvLine',
  note: 'services/coachFeatureService.ts#generateReviewNarration',
  method: 'services/methodBeat.ts#methodBeatRead',
  refuted: 'services/refutedAlternative.ts#refutedAlternative',
  bluff: 'services/bluffDetector.ts#detectBluff',
  technique: 'services/conversionMethod.ts#readConversion',
  contrast: 'services/moveContrast.ts#(module)',
  timing: 'services/moveTiming.ts#readTiming',
  praise: 'services/coachFeatureService.ts#generateReviewNarration',
  rule: 'services/moveFundamentals.ts#principleLine',
  stopped: 'services/opponentMovePurpose.ts#threatStoppedBy',
  stock: 'services/reviewPositionalAssessment.ts#phaseVerdictLine',
  trade: 'services/tradeQuality.ts#(module)',
  point: 'services/playCommentary.ts#studentMovePoint',
  'their-cost': 'services/theirMoveCost.ts#theirMoveCost',
  'king-read': 'services/kingAttackReads.ts#kingAttackReads',
  'trade-idea': 'services/exchangeIdeas.ts#(module)',
  'defence-idea': 'services/exchangeIdeas.ts#(module)',
  nugget: 'services/exchangeIdeas.ts#(module)',
  equivalence: 'services/openingEquivalence.ts#openingEquivalence',
  'capture-choice': 'services/captureChoice.ts#(module)',
  kick: 'services/kickMap.ts#kickOn',
  'their-read': 'services/opponentMoveReads.ts#readTheirMove',
  'prevent-test': 'services/opponentMovePurpose.ts#playItAnyway',
  'game-end': 'services/gameEndReads.ts#(module)',
  murky: 'services/reviewPositionalAssessment.ts#assessPositionalEdge',
  'attack-pattern': 'services/attackLibrary.ts#knownAttack',
  judgement: 'services/structureReads.ts#studentMoveStructure',
  // Review's move line is the one composer over the move's facts: which of
  // them spoke is not on the facet (P1-3 puts it there).
  'move-job': 'services/thoughtComposer.ts#composeThought',
  status: 'services/positionFacts.ts#computePositionFacts',
  deliberation: 'services/deliberation.ts#deliberationFacts',
  'latent-danger': 'services/latentDanger.ts#detectLatentDanger',
  'latent-chance': 'services/latentDanger.ts#detectLatentDanger',
  'must-defend': 'services/threatOut.ts#computeMustDefend',
  'key-moment': 'services/criticalMoment.ts#readCriticalMoment',
  'opponent-intent': 'services/opponentIntent.ts#buildOpponentIntent',
  'student-leans': 'services/opponentIntent.ts#buildOpponentIntent',
  'opponent-leans': 'services/opponentIntent.ts#buildOpponentIntent',
  fundamental: 'services/moveFundamentals.ts#strategicReason',
  'structure-plan': 'services/boardPlanFacts.ts#boardPlanFacts',
  convert: 'services/conversionMethod.ts#readConversion',
  concept: 'services/conceptEngine.ts#conceptForBoard',
  'not-yet': 'services/inBetweenMove.ts#inBetweenMove',
  line: 'services/thinkAloud.ts#lineAchieves',
  'stop-flaw': 'services/prophylaxis.ts#findProphylaxis',
  // The teaching moves' own kinds (2026-11-05).
  'reply-tree': 'services/ifTheyPlay.ts#ifTheyPlay',
  'trap-set': 'services/ifTheyPlay.ts#baitBranch',
  'move-order': 'services/moveOrder.ts#moveOrder',
  castling: 'services/kingWalk.ts#castleByHandMove',
  'common-wrong': 'services/refutedAlternativeCore.ts#refutedFromFan',
  'trap-ahead': 'services/knownSlips.ts#knownSlip',
  'false-alarm': 'services/falseAlarm.ts#falseAlarm',
  'rule-exception': 'services/ruleException.ts#ruleException',
  'push-or-hold': 'services/pushOrHold.ts#pushOrHold',
  'opp-think': 'services/methodBeat.ts#liveMethodBeat',
  'pawn-break': 'services/pawnBreak.ts#pawnBreak',
  'opposite-bishops': 'services/oppositeBishops.ts#oppositeBishops',
  'plan-steps': 'services/planSteps.ts#planSteps',
  compensation: 'services/compensation.ts#compensation',
  provoke: 'services/speedRunReads.ts#provokes',
  tension: 'services/speedRunReads.ts#keepTension',
  trigger: 'services/speedRunReads.ts#rejectedMoveLater',
  'their-trigger': 'services/opponentMoveReads.ts#ideaCondition',
  space: 'services/danyaBehaviors.ts#detectBehaviors',
  wishlist: 'services/danyaBehaviors.ts#detectBehaviors',
  'forcing-scan': 'services/methodBeat.ts#liveMethodBeat',
  'hole-access': 'services/moveInsight.ts#holeAccess',
  'speedrun-read': 'services/thinkAloud.ts#depthClauses',
};

/** The bench's own computer sources → the computer each one runs (the
 *  composer sources are surfaces, not computers). */
type ComputerSourceId = Exclude<SourceId, 'lesson' | 'thought' | 'review' | 'reviewGame' | 'reviewNear' | 'reviewInventory' | 'liveCandidates' | 'chatReason' | 'chatThought'>;
const SOURCE_COMPUTER: Record<ComputerSourceId, string> = {
  studentMove: 'services/learnBoardTeaching.ts#studentMoveTeaching',
  deliberation: 'services/deliberation.ts#buildDeliberation',
  moveJob: 'services/bookMoveWhy.ts#moveJob',
  fundamentals: 'services/moveFundamentals.ts#computeMoveFundamentals',
  boardTeacher: 'services/reviewMoveTeaching.ts#buildReviewMoveTeachingFact',
  moveWhy: 'services/deliberation.ts#moveWhy',
  bestMoveReason: 'services/deliberation.ts#bestMoveReason',
  moveIntent: 'services/moveIntent.ts#moveIntent',
  deepFact: 'services/threeFacts.ts#deepFact',
  theirTarget: 'services/threeFacts.ts#theirTarget',
  prophylaxis: 'services/prophylaxis.ts#findProphylaxis',
  notYet: 'services/inBetweenMove.ts#inBetweenMove',
  notYetPlayed: 'services/notYetPlayed.ts#notYetPlayed',
  speedRun: 'services/thinkAloud.ts#depthClauses',
  alternatives: 'services/deliberation.ts#buildDeliberation',
  bookDeparture: 'services/bookMoveWhy.ts#bookMoveWhy',
};
const isComputerSource = (id: SourceId): id is ComputerSourceId => id in SOURCE_COMPUTER;

type ReachSurface = 'lesson' | 'review' | 'chat';
const REACH_SURFACES: readonly ReachSurface[] = ['lesson', 'review', 'chat'];
interface ReachTally { built: number; reached: Record<ReachSurface, number>; said: Record<ReachSurface, number> }
/** A fact label a surface never declared — counted, so a new label is seen. */
const unmapped = (label: string): string => `(unmapped label: ${label})`;
const factComputer = (label: string): string => (label in FACT_COMPUTER ? FACT_COMPUTER[label as FactKind] : unmapped(label));

/** One note's reach: per surface, the computers whose facts reached the
 *  composer and the ones it said. */
async function reachOf(p: Position): Promise<Record<ReachSurface, { reached: Set<string>; said: Set<string> }>> {
  const lesson = lessonPick(p);
  const narration = reviewNarration(p);
  const said = new Set(tagsOf(narration).map(factComputer));
  const live = await liveRead(p);
  return {
    lesson: {
      reached: new Set(lesson.facts.map((f) => THOUGHT_COMPUTER[f.source])),
      said: new Set(lesson.composed.kept.map((f) => THOUGHT_COMPUTER[f.source])),
    },
    // A facet the walk said reached it, even where the standalone facet read
    // (which lacks the walk's game context) did not compute it.
    //
    // 🔴 `said` IS STRUCTURALLY EMPTY HERE AND THE TABLE PRINTS `?` FOR IT,
    // never 0. `tagsOf` reads `[tag]` markers, and the walk's narration is
    // finished prose with none: measured, 0 of 25 notes carry one, so every
    // row of the REACH table's review column read `N/0` — "Review reaches 25
    // computers and says nothing from any of them", on a column that
    // demonstrably speaks 139 words a note. A false zero in an instrument is
    // worse than a gap, so it is named rather than printed. Deriving it needs
    // the walk's OWN facet list (it builds its segments from facets and drops
    // the tags); matching the standalone facet text against the narration
    // would under-count, because the two legitimately compute different
    // things — the comment above says so.
    review: { reached: new Set(reviewRecords(p).map((f) => f.computer)), said },
    chat: {
      reached: new Set([...live.candidates, ...live.clauses].map((c) => factComputer(c.kind))),
      said: new Set(live.clauses.map((c) => factComputer(c.kind))),
    },
  };
}

/** The reach inventory's computer keys, to mark a producer it never listed. */
function inventoryKeys(): Set<string> {
  const rows = JSON.parse(readFileSync('scripts/computer-reach/computers.json', 'utf8')) as Array<{ file: string; fn: string }>;
  return new Set(rows.map((r) => `${r.file}#${r.fn}`));
}

// ── scoring ─────────────────────────────────────────────────────────────────

// ── the composer variants ───────────────────────────────────────────────────

interface KeptSentence { source: SourceId; text: string; ideas: Idea[] }
interface KeptNote { video: string; danya: Idea[]; sentences: KeptSentence[] }
type ThoughtStep = 'changed' | 'choices' | 'notYet' | 'line' | 'habit' | 'plan' | 'theory';
/** Danya's order (THE HEART: what changed, the choices, not yet, the line,
 *  the habit), with the plan and the theory he weaves in after them. */
const THOUGHT_STEPS: ThoughtStep[] = ['changed', 'choices', 'notYet', 'line', 'habit', 'plan', 'theory'];
const stepsOf = (s: KeptSentence): Set<ThoughtStep> => new Set(s.ideas.map((i) => STEP_OF[i.kind]));
/** A deterministic half of his videos: the priorities are learned on one half
 *  and scored on the other, so a variant cannot win by memorising notes. */
function trainHalf(video: string): boolean {
  let h = 0;
  for (const ch of video) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 2 === 0;
}

interface VariantResult { name: string; any: string; lead: string; words: number; steps: Partial<Record<ThoughtStep, string>> }

/** One thought from the kept sentences: for each step in `order`, the first
 *  sentence (by source priority for that step) that adds an idea not yet said,
 *  up to `perStep` sentences a step, until `budget` words. */
function compose(note: KeptNote, order: readonly ThoughtStep[], priority: Record<ThoughtStep, SourceId[]>, perStep: number, budget: number): KeptSentence[] {
  const out: KeptSentence[] = [];
  const said = new Set<string>();
  const key = (i: Idea): string => `${i.kind}:${[...i.squares].sort().join(',')}`;
  let used = 0;
  for (const st of order) {
    let taken = 0;
    for (const src of priority[st]) {
      for (const s of note.sentences) {
        if (taken >= perStep || used >= budget) break;
        if (s.source !== src || !stepsOf(s).has(st)) continue;
        if (!s.ideas.some((i) => !said.has(key(i)))) continue;
        out.push(s);
        for (const i of s.ideas) said.add(key(i));
        used += words(s.text);
        taken += 1;
      }
    }
  }
  return out;
}

function scoreVariant(name: string, notes: readonly KeptNote[], pick: (n: KeptNote) => KeptSentence[]): VariantResult {
  const any: Tally = { danya: 0, covered: 0 };
  const lead: Tally = { danya: 0, covered: 0 };
  const steps = new Map<string, Tally>();
  let w = 0;
  let n = 0;
  for (const note of notes) {
    if (note.danya.length === 0) continue;
    const chosen = pick(note);
    const ideas = chosen.flatMap((s) => s.ideas);
    any.danya += 1; if (note.danya.some((d) => covers(ideas, d))) any.covered += 1;
    lead.danya += 1; if (covers(ideas, note.danya[0])) lead.covered += 1;
    const seen = new Map<string, boolean>();
    for (const d of note.danya) seen.set(STEP_OF[d.kind], (seen.get(STEP_OF[d.kind]) ?? false) || covers(ideas, d));
    for (const [st, c] of seen) bump(steps, st, c);
    w += chosen.reduce((a, s) => a + words(s.text), 0);
    n += 1;
  }
  return { name, any: pct(any), lead: pct(lead), words: Math.round(w / Math.max(1, n)), steps: Object.fromEntries(THOUGHT_STEPS.map((st) => [st, pct(steps.get(st))])) };
}

function composerVariants(kept: readonly KeptNote[], ids: readonly SourceId[]): VariantResult[] {
  const train = kept.filter((k) => trainHalf(k.video));
  const test = kept.filter((k) => !trainHalf(k.video));
  // PRIORITY PER STEP, LEARNED: a source's sentences of that step, how often
  // they carry an idea Danya said there (precision), on the training half.
  const prec = (st: ThoughtStep): SourceId[] => {
    const hit = new Map<SourceId, number>();
    const tot = new Map<SourceId, number>();
    for (const note of train) {
      for (const s of note.sentences) {
        if (!stepsOf(s).has(st)) continue;
        tot.set(s.source, (tot.get(s.source) ?? 0) + 1);
        if (note.danya.some((d) => STEP_OF[d.kind] === st && covers(s.ideas, d))) hit.set(s.source, (hit.get(s.source) ?? 0) + 1);
      }
    }
    return [...ids].filter((id) => (tot.get(id) ?? 0) >= 5)
      .sort((a, b) => (hit.get(b) ?? 0) / (tot.get(b) ?? 1) - (hit.get(a) ?? 0) / (tot.get(a) ?? 1));
  };
  const learned = Object.fromEntries(THOUGHT_STEPS.map((st) => [st, prec(st)])) as Record<ThoughtStep, SourceId[]>;
  const fixed = Object.fromEntries(THOUGHT_STEPS.map((st) => [st, [...ids]])) as Record<ThoughtStep, SourceId[]>;
  const valueOrder: ThoughtStep[] = ['line', 'choices', 'changed', 'notYet', 'plan', 'theory', 'habit'];
  const results: VariantResult[] = [
    scoreVariant('today: lesson beat', test, (n) => n.sentences.filter((s) => s.source === 'lesson')),
    scoreVariant('today: Review pool (all of it)', test, (n) => n.sentences.filter((s) => s.source === 'reviewInventory' || s.source === 'moveJob' || s.source === 'studentMove')),
    scoreVariant('everything built (upper bound)', test, (n) => n.sentences),
  ];
  for (const [budget, label] of [[30, 'Learn length'], [80, 'Review length']] as const) {
    results.push(scoreVariant(`his order · learned sources · 1 a step · ${label}`, test, (n) => compose(n, THOUGHT_STEPS, learned, 1, budget)));
    results.push(scoreVariant(`his order · learned sources · 2 a step · ${label}`, test, (n) => compose(n, THOUGHT_STEPS, learned, 2, budget)));
    results.push(scoreVariant(`his order · sources as listed · 1 a step · ${label}`, test, (n) => compose(n, THOUGHT_STEPS, fixed, 1, budget)));
    results.push(scoreVariant(`value order · learned sources · 1 a step · ${label}`, test, (n) => compose(n, valueOrder, learned, 1, budget)));
  }
  console.log('learned source order per step: ' + THOUGHT_STEPS.map((st) => `${st}=[${learned[st].slice(0, 4).join(',')}]`).join(' '));
  return results;
}

interface Tally { danya: number; covered: number }
function bump(m: Map<string, Tally>, k: string, covered: boolean): void {
  const t = m.get(k) ?? { danya: 0, covered: 0 };
  t.danya += 1;
  if (covered) t.covered += 1;
  m.set(k, t);
}
const pct = (t: Tally | undefined): string => (t && t.danya ? `${Math.round((100 * t.covered) / t.danya)}%` : '–');

it.runIf(RUN)('Danya bench: built vs said, per idea and per source', async () => {
  // The books the app loads over the network, from disk.
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  setKnownSlipIndexForTests((JSON.parse(readFileSync('public/data/club-gems.json', 'utf8')) as { boards: Record<string, never[]> }).boards);
  const positions = loadPositions();
  expect(positions.length).toBeGreaterThan(0);
  const only = (process.env.DANYA_BENCH_SOURCES ?? '').split(',').filter(Boolean) as SourceId[];
  const ids = (only.length ? only : Object.keys(SOURCES)) as SourceId[];

  const byKind = new Map<string, Map<string, Tally>>();   // source → kind → tally
  const byStep = new Map<string, Map<string, Tally>>();   // source → step → tally
  const noteHit = new Map<string, Tally>();                // source → notes with ≥1 idea covered
  const lead = new Map<string, Tally>();                   // source → note's FIRST idea covered
  // 🔴 AND WHETHER WE OPEN ON IT. `lead` above asks whether his first idea is
  // in our text ANYWHERE, so it scores COVERAGE and is blind to our order —
  // a composer that says his point last scores the same as one that leads
  // with it. Measured 2026-12-03: moving the grade of their move to the
  // verdict step turned five of his notes from "Their Bd3 was an inaccuracy,
  // costing about half a point" into "Their dark-squared bishop props up d4,
  // the base of their pawn chain", and this table could not see it. This
  // column asks the order question: OF the notes where we say his lead idea
  // at all, did our FIRST sentence carry it? Only a source with its own text
  // can answer (the synthetic pools print –).
  const leadFirst = new Map<string, Tally>();
  const wordStats = new Map<string, { n: number; words: number; empty: number; errors: number }>();
  const examples: Array<{ id: string; danya: string; said: Record<string, string> }> = [];
  // DANYA_BENCH_MISSES=<kind,…> keeps every note where he states one of those
  // ideas and the lesson does not — the gap read note by note, never guessed.
  const missKinds = new Set((process.env.DANYA_BENCH_MISSES ?? '').split(',').filter(Boolean));
  // `by` names every OTHER source whose ideas cover the miss (David 2026-12-03:
  // "get the wiring to 100% no more computers we have that never get said").
  // Without it a miss file cannot tell "no computer says this" (a BUILD) from
  // "a computer says it and this surface never gets it" (a WIRE) — the whole
  // question. `by: []` is the build gap; anything else is the wiring list.
  const misses: Array<{ id: string; kind: string; own: boolean; san: string; fen: string; danya: string; lesson: string; by: string[] }> = [];
  // 🔴 DANYA_BENCH_TIMING=1 — the NEAR-MISSES, read one by one (David
  // 2026-12-03: "Do you think the 'wrong ply' is actually an issue? Is there
  // noticeable disadvantages to when we said the ideas?"). `reviewNear` reads
  // 75% against `review`'s 57%, and the difference was reported as a defect
  // list before anything had been shown to be broken. It is a BRACKET: a ply's
  // difference can be better placement (we say a tempo gain on the move that
  // CAUSES it, he says it where a viewer SEES it). So this keeps every idea the
  // neighbouring plies DO say and the note's own ply does not, with both texts,
  // so the subset that actually costs the student something is read rather than
  // assumed.
  const timing: Array<{ id: string; kind: string; own: boolean; san: string; danya: string; onItsPly: string; nearby: string }> = [];
  // 🔴 DANYA_BENCH_LESSONGAP=1 — the ideas the LESSON says on the note's own ply
  // and REVIEW does not (David 2026-12-03: "look into the lessons gap too").
  // Both read the ONE composer (`composeThought`, Review with its own register),
  // so a difference is the facts reaching it, not the composer.
  //
  // Per step over four videos: `changed` lesson 61% / Review 50%, `notYet`
  // 50/39, `theory` 80/70 — while Review WINS `choices` 58/25, `line` 71/43 and
  // `habit` 33/0. They are complementary, and the whole 8-point overall deficit
  // sits in `changed`, the biggest bucket (123 of 132 ideas).
  //
  // The tempting shortcut is to read the mechanism off the aggregates: Review
  // game-wide reads 93% on `changed`, which would say it says them once early
  // and the lesson is merely flattered by composing fresh per note. That number
  // is NOT trusted — the ±1 bracket was measured as about half spurious credits
  // (the same kind about a different thing), and a whole-game window is looser
  // still. So the pairs are read note by note instead.
  const lessonGap: Array<{ id: string; kind: string; own: boolean; san: string; danya: string; lesson: string; review: string }> = [];
  const kept: KeptNote[] = [];
  const factValues = new Map<string, { n: number; hits: number; lead: number }>();
  const dump: string[] | null = process.env.DANYA_BENCH_DUMP ? [] : null;
  // SAVED AS IT GOES (2026-11-12: a 2-hour dump hit its time limit and kept
  // nothing): each note's line is appended to <dump>.partial the moment it is
  // made, and the line count there is the run's progress.
  const partial = process.env.DANYA_BENCH_DUMP ? `${process.env.DANYA_BENCH_DUMP}.partial` : null;
  if (partial) { writeFileSync(partial, ''); writeFileSync(`${process.env.DANYA_BENCH_DUMP}.reach.partial`, ''); }
  const keep = (line: string): void => { dump?.push(line); if (partial) appendFileSync(partial, line + '\n'); };
  const reachOn = process.env.DANYA_BENCH_REACH !== '0';
  const reach = new Map<string, ReachTally>();
  const tally = (c: string): ReachTally => {
    let t = reach.get(c);
    if (!t) { t = { built: 0, reached: { lesson: 0, review: 0, chat: 0 }, said: { lesson: 0, review: 0, chat: 0 } }; reach.set(c, t); }
    return t;
  };
  let danyaWords = 0;
  const started = Date.now();

  for (const [n, p] of positions.entries()) {
    const danyaText = speechFor(p) ?? [p.note.explains, p.note.teaches, p.note.plans].filter(Boolean).join(' ');
    if (SPEECH) { if (speechFor(p)) spokenNotes += 1; else paraphrasedNotes += 1; }
    danyaWords += words(p.note.explains);
    const d = distinctIdeas(ideasInText(danyaText, p.to));
    const said: Record<string, string> = {};
    const ideasBy = new Map<string, Idea[]>();
    for (const id of ids) {
      const ws = wordStats.get(id) ?? { n: 0, words: 0, empty: 0, errors: 0 };
      let text = '';
      try {
        const r = await SOURCES[id](p);
        text = Array.isArray(r) ? r.filter(Boolean).join(' ') : (r ?? '');
      } catch { ws.errors += 1; }
      ws.n += 1;
      if (text.trim()) ws.words += words(text); else ws.empty += 1;
      wordStats.set(id, ws);
      said[id] = text;
      // OUR IDEAS ARE THE PRODUCER'S, UNIONED WITH THE PROSE'S (2026-12-04):
      // `factIdeas` reads the idea each kept fact SAYS it states, so a claim we
      // word differently from him is not a miss; `ideasOf` keeps the half a
      // sentence carries that no single fact labels. Columns whose kept facts
      // are in hand (`KEPT_FACTS`) get both; the rest keep the prose alone.
      ideasBy.set(id, [...ideasInText(text, p.to), ...factIdeas(KEPT_FACTS[id]?.(p) ?? [], p.to)]);
    }
    // The ideas our OPENING sentence carries, per source that has text.
    const firstIdeasBy = new Map<string, Idea[]>();
    for (const [id, text] of Object.entries(said)) firstIdeasBy.set(id, ideasInText(firstSentence(text), p.to));
    const builtIdeas = [...ideasBy.values()].flat();
    ideasBy.set('BUILT', builtIdeas);
    // Review's per-move pool: the walk's facets plus the two lanes it adds
    // beside them (the move's job, the student-move hints).
    ideasBy.set('REVIEW_POOL', ['reviewInventory', 'moveJob', 'studentMove'].flatMap((k) => ideasBy.get(k) ?? []));
    // The honest column: per-step, from the column that fits the step (see
    // GAME_CREDITED). Its ideas are chosen per danya idea in the loop below;
    // the set here only makes it appear as a source.
    ideasBy.set('reviewHonest', ideasBy.get('review') ?? []);
    for (const [src, ideas] of ideasBy) {
      const kinds = byKind.get(src) ?? new Map<string, Tally>();
      const steps = byStep.get(src) ?? new Map<string, Tally>();
      const seenStep = new Map<string, boolean>();
      const perIdea = (di: Idea): Idea[] => (src !== 'reviewHonest' ? ideas
        : (GAME_CREDITED.has(STEP_OF[di.kind]) ? ideasBy.get('reviewGame') : ideasBy.get('review')) ?? []);
      for (const di of d) {
        const c = covers(perIdea(di), di);
        bump(kinds, di.kind, c);
        const st = STEP_OF[di.kind];
        seenStep.set(st, (seenStep.get(st) ?? false) || c);
      }
      for (const [st, c] of seenStep) bump(steps, st, c);
      byKind.set(src, kinds);
      byStep.set(src, steps);
      if (d.length > 0) {
        bump(noteHit, src, d.some((di) => covers(perIdea(di), di)));
        bump(lead, src, covers(perIdea(d[0]), d[0]));
        // Order, not coverage: scored only where the idea is said at all, and
        // only for a source whose own text we have.
        const firstIdeas = firstIdeasBy.get(src);
        if (firstIdeas && covers(ideas, d[0])) bump(leadFirst, src, covers(firstIdeas, d[0]));
        // The same, split by whose move the note is about (a seat-worded
        // computer only speaks for the student's move).
        // 🔴 The seat split must use the SAME crediting as the column (2026-12-03):
        // reading `ideas` here made `reviewHonest@own` identical to `review@own`
        // on every video, so the seat question could not be asked of the honest
        // column at all.
        bump(noteHit, `${src}@${p.own ? 'own' : 'their'}`, d.some((di) => covers(perIdea(di), di)));
        bump(lead, `${src}@${p.own ? 'own' : 'their'}`, covers(perIdea(d[0]), d[0]));
      }
    }
    if (examples.length < 40 && n % 37 === 0) examples.push({ id: p.note.id, danya: danyaText, said });
    if (missKinds.size > 0) {
      // DANYA_BENCH_MISS_SRC names the column the miss is measured against
      // (default `lesson`). `reviewHonest` routes per step, exactly as the
      // column's own numbers do, so what lands here is what that number counted.
      const missSrc = process.env.DANYA_BENCH_MISS_SRC ?? 'lesson';
      const against = (di: Idea): Idea[] => (missSrc === 'reviewHonest'
        ? (GAME_CREDITED.has(STEP_OF[di.kind]) ? ideasBy.get('reviewGame') : ideasBy.get('review')) ?? []
        : ideasBy.get(missSrc) ?? []);
      for (const di of d) {
        if (missKinds.has(di.kind) && !covers(against(di), di)) {
          const by = [...ideasBy.entries()]
            .filter(([src, ideas]) => src !== missSrc && covers(ideas, di))
            .map(([src]) => src);
          misses.push({ id: p.note.id, kind: di.kind, own: p.own, san: p.san, fen: p.fenBefore, danya: danyaText, lesson: said[missSrc] ?? said.lesson ?? '', by });
        }
      }
    }
    if (process.env.DANYA_BENCH_LESSONGAP === '1') {
      const les = ideasBy.get('lesson') ?? [];
      const rev = ideasBy.get('review') ?? [];
      for (const di of d) {
        if (!covers(les, di) || covers(rev, di)) continue;
        lessonGap.push({ id: p.note.id, kind: di.kind, own: p.own, san: p.san, danya: danyaText, lesson: said.lesson ?? '', review: said.review ?? '' });
      }
    }
    if (process.env.DANYA_BENCH_TIMING === '1') {
      const own = ideasBy.get('review') ?? [];
      const near = ideasBy.get('reviewNear') ?? [];
      for (const di of d) {
        if (covers(own, di) || !covers(near, di)) continue;
        timing.push({ id: p.note.id, kind: di.kind, own: p.own, san: p.san, danya: danyaText, onItsPly: said.review ?? '', nearby: said.reviewNear ?? '' });
      }
    }
    // DANYA_BENCH_SHOW=<n> prints the first n notes beside each composer's line.
    if (n < Number(process.env.DANYA_BENCH_SHOW ?? 0)) {
      console.log(`\n# ${p.note.id} ${p.own ? 'yours' : 'theirs'} ${p.san}\n  DANYA: ${danyaText}\n${Object.entries(COMPOSER).map(([k]) => `  ${k}: ${said[k] ?? ''}`).join('\n')}`);
    }
    // EVERY COMPOSER FACT, SCORED BY ITS OWN IDEA: how often Danya says the
    // idea a source states, when that source states it (the learned order).
    {
      const facts = moveThoughtFacts({ moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, plainThreatsSeen: false, theory: true, story: true, poolDepth: true, tense: 'now',
        fenBefore: p.fenBefore, san: p.san, moverIsStudent: p.own, prev: p.prev,
        line: lineAhead(p), history: p.history, theirLast: p.theirLast, phrases: null, reads: readsOf(p), costCp: costCp(p),
      });
      // DANYA_BENCH_DUMP=<file> keeps every fact the composer had on this note,
      // with the ideas its words carry, beside his ideas — the input an offline
      // replay of the composer's selection is tuned on (WO-ONE-COACH-01 Build 5).
      if (dump) {
        // The one composer's own pick on this move (the `thought` source's
        // inputs): what it kept, in spoken order, and why each other fact held.
        const pick = lessonPick(p).composed;
        keep(JSON.stringify({
          id: p.note.id, video: videoOf(p.note.id), own: p.own, to: p.to, san: p.san, fenBefore: p.fenBefore,
          danyaText, lesson: said.lesson, sources: said,
          composer: {
            spoken: pick.spoken,
            kept: pick.kept.map((f) => ({ source: f.source, step: f.step, idea: f.idea, weight: f.weight, text: f.text })),
            held: pick.held.map((h) => ({ source: h.fact.source, step: h.fact.step, idea: h.fact.idea, why: h.why, text: h.fact.text })),
          },
          danya: d.map((x) => ({ kind: x.kind, squares: [...x.squares] })),
          facts: facts.map((f) => ({
            source: f.source, computer: f.computer, idea: f.idea, step: f.step, weight: f.weight, squares: [...f.squares], restates: f.restates === true,
            // What rides on it (P1-10): the order's value, the expected-score
            // gap and the decision it answers — the replay's stakes and news.
            sv: stakeValue(f.stakes) ?? 0, wc: isStaked(f.stakes) ? stakeWc(f.stakes) : null, decision: isStaked(f.stakes) ? f.stakes.decision ?? null : null,
            // What the matrix reads (Phase 2): the story thread, how strong the
            // proof is, and the relations the fact needs and causes (links).
            group: f.group, thread: f.thread, proof: isProof(f.proof) ? (f.proof.exact ? 'exact' : 'engine') : f.proof.none,
            ...(() => { const r = factRelations(f); return { needs: [...r.needs], causes: [...r.causes] }; })(),
            line: isProof(f.proof) && f.proof.line ? f.proof.line.sans.join(' ') : (f.lines?.[0]?.sans.join(' ') ?? null),
            text: f.text, alsoText: f.alsoText ?? f.text, words: words(f.text), alsoWords: words(f.alsoText ?? f.text),
            ideas: ideasInText(f.text, p.to).map((x) => ({ kind: x.kind, squares: [...x.squares] })),
            alsoIdeas: ideasInText(f.alsoText ?? f.text, p.to).map((x) => ({ kind: x.kind, squares: [...x.squares] })),
          })),
        }));
      }
      for (const f of facts) {
        const sq = new Set<string>(f.squares.length ? f.squares : [p.to]);
        const ideas = IDEA_AS_KINDS[f.idea].map((k) => ({ kind: k, squares: sq }));
        const hit = d.some((di) => covers(ideas, di));
        const key = `${f.source}|${f.idea}`;
        const t = factValues.get(key) ?? { n: 0, hits: 0, lead: 0 };
        t.n += 1;
        if (hit) t.hits += 1;
        if (d[0] && covers(ideas, d[0])) t.lead += 1;
        factValues.set(key, t);
      }
    }
    if (reachOn) {
      const r = await reachOf(p);
      // BUILT: a computer source spoke on the note, or the computer's fact
      // reached any composer (it was made to get there).
      const built = new Set<string>();
      for (const id of ids) if (isComputerSource(id) && (said[id] ?? '').trim()) built.add(SOURCE_COMPUTER[id]);
      for (const s of REACH_SURFACES) for (const c of r[s].reached) built.add(c);
      for (const c of built) tally(c).built += 1;
      // With a dump, each note's BUILT computers go beside it, saved as it goes.
      if (partial) appendFileSync(`${process.env.DANYA_BENCH_DUMP}.reach.partial`, JSON.stringify({ id: p.note.id, built: [...built] }) + '\n');
      for (const s of REACH_SURFACES) {
        for (const c of r[s].reached) tally(c).reached[s] += 1;
        for (const c of r[s].said) tally(c).said[s] += 1;
      }
    }
    kept.push({
      video: videoOf(p.note.id), danya: d,
      sentences: ids.flatMap((id) => sentencesOf(said[id] ?? '').map((text) => ({ source: id, text, ideas: ideasInText(text, p.to) }))),
    });
    // PROGRESS TO A FILE (the console never reaches a backgrounded log): one
    // line every 100 notes, so a long run can be watched, not guessed at.
    if ((n + 1) % 100 === 0) {
      mkdirSync('audit-reports/danya-bench', { recursive: true });
      appendFileSync(`audit-reports/danya-bench/progress${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.log`, `bench: ${n + 1}/${positions.length} notes, ${Math.round((Date.now() - started) / 1000)}s\n`);
    }
  }

  // ── report ──
  const srcs = ['BUILT', 'REVIEW_POOL', ...ids];
  const kinds = ALL_KINDS.filter((k) => (byKind.get('BUILT')?.get(k)?.danya ?? 0) > 0)
    .sort((a, b) => (byKind.get('BUILT')!.get(b)!.danya) - (byKind.get('BUILT')!.get(a)!.danya));
  const steps = ['changed', 'choices', 'notYet', 'line', 'habit', 'plan', 'theory'];
  const lines: string[] = [];
  lines.push(`Danya bench — ${positions.length} notes (${positions.filter((p) => p.own).length} on the student's move), Danya ${Math.round(danyaWords / positions.length)} words a note, ${Math.round((Date.now() - started) / 1000)}s`);
  lines.push('');
  lines.push(['source', 'any idea', 'his lead idea', 'opens on it', 'words', 'silent', 'err', ...steps].join(' | '));
  for (const s of srcs) {
    const ws = wordStats.get(s);
    lines.push([
      s + (COMPOSER[s as SourceId] ? ' *' : ''), pct(noteHit.get(s)), pct(lead.get(s)), pct(leadFirst.get(s)),
      ws ? String(Math.round(ws.words / Math.max(1, ws.n - ws.empty))) : '–',
      ws ? `${Math.round((100 * ws.empty) / ws.n)}%` : '–', ws ? String(ws.errors) : '–',
      ...steps.map((st) => pct(byStep.get(s)?.get(st))),
    ].join(' | '));
  }
  lines.push('');
  lines.push(['kind (Danya count)', ...srcs].join(' | '));
  for (const k of kinds) lines.push([`${k} (${byKind.get('BUILT')!.get(k)!.danya})`, ...srcs.map((s) => pct(byKind.get(s)?.get(k)))].join(' | '));
  lines.push('');
  lines.push('by seat (any idea / his lead idea): ' + srcs.map((s) => `${s} own ${pct(noteHit.get(`${s}@own`))}/${pct(lead.get(`${s}@own`))} their ${pct(noteHit.get(`${s}@their`))}/${pct(lead.get(`${s}@their`))}`).join(' · '));
  console.log(lines.join('\n'));

  // ── the composer orders (David: "different computers wired in different
  // orders") — learned on half his videos, scored on the other half ──
  const variants = composerVariants(kept, ids);
  const vLines = ['', 'composer variant (held-out half) | any idea | his lead idea | words | ' + THOUGHT_STEPS.join(' | ')];
  for (const v of variants) vLines.push([v.name, v.any, v.lead, String(v.words), ...THOUGHT_STEPS.map((st) => v.steps[st] ?? '–')].join(' | '));
  console.log(vLines.join('\n'));

  // REACH, most-built first: BUILT, then reached/said on each surface.
  if (reachOn) {
    const inInventory = inventoryKeys();
    const rLines = ['', `REACH (${positions.length} notes) | BUILT | ${REACH_SURFACES.map((s) => `${s} reached/${s === 'review' ? '?' : 'said'}`).join(' | ')}   († not in the reach inventory)`];
    for (const [c, t] of [...reach.entries()].sort((a, b) => b[1].built - a[1].built || a[0].localeCompare(b[0]))) {
      // `?` where the surface has no honest `said` read (review — see `reachOf`).
      rLines.push([`${c}${inInventory.has(c) ? '' : ' †'}`, String(t.built), ...REACH_SURFACES.map((s) => `${t.reached[s]}/${s === 'review' ? '?' : t.said[s]}`)].join(' | '));
    }
    console.log(rLines.join('\n'));
  }

  // The learned values, per source and idea, most-said first.
  const fv = [...factValues.entries()].sort((a, b) => b[1].n - a[1].n);
  console.log('\nfact values (source|idea: said, Danya says it too, his lead):\n' + fv.map(([k, v]) => `${k}: ${v.n}, ${Math.round((100 * v.hits) / v.n)}%, lead ${Math.round((100 * v.lead) / v.n)}%`).join('\n'));

  mkdirSync('audit-reports/danya-bench', { recursive: true });
  writeFileSync(`audit-reports/danya-bench/fact-values${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.json`, JSON.stringify(Object.fromEntries(fv), null, 1));
  const toObj = (m: Map<string, Map<string, Tally>>): Record<string, Record<string, Tally>> =>
    Object.fromEntries([...m].map(([k, v]) => [k, Object.fromEntries(v)]));
  if (dump && process.env.DANYA_BENCH_DUMP) writeFileSync(process.env.DANYA_BENCH_DUMP, dump.join('\n') + '\n');
  if (missKinds.size > 0) writeFileSync(`audit-reports/danya-bench/misses${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.json`, JSON.stringify(misses, null, 1));
  if (process.env.DANYA_BENCH_LESSONGAP === '1') writeFileSync(`audit-reports/danya-bench/lessongap${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.json`, JSON.stringify(lessonGap, null, 1));
  if (process.env.DANYA_BENCH_TIMING === '1') writeFileSync(`audit-reports/danya-bench/timing${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.json`, JSON.stringify(timing, null, 1));
  if (SPEECH) console.log(`[speech] his own words on ${spokenNotes} notes, our paraphrase on ${paraphrasedNotes} (${Math.round((100 * spokenNotes) / Math.max(1, spokenNotes + paraphrasedNotes))}% spoken)`);
  writeFileSync(`audit-reports/danya-bench/report${process.env.DANYA_BENCH_TAG ? `-${process.env.DANYA_BENCH_TAG}` : ''}.json`, JSON.stringify({
    ...(SPEECH ? { speech: { spokenNotes, paraphrasedNotes } } : {}),
    notes: positions.length, own: positions.filter((p) => p.own).length, danyaWordsPerNote: danyaWords / positions.length,
    composers: COMPOSER, byKind: toObj(byKind), byStep: toObj(byStep),
    anyIdea: Object.fromEntries(noteHit), leadIdea: Object.fromEntries(lead), words: Object.fromEntries(wordStats), examples, variants,
    ...(reachOn ? { reach: Object.fromEntries(reach) } : {}),
  }, null, 1));
}, 6 * 3600_000);

// ── THE DECIDER'S TRAINING ROWS (2026-11-05, David: "we train it … by feeding
// these games and positions") ───────────────────────────────────────────────
//
//   DANYA_TRAIN=<out.jsonl> npx vitest run src/services/danyaBench.measure.test.ts -t "training rows"
//
// One row per position of his with engine reads: the moment (whose move, what
// kind of move, the phase, what it cost, how forced the position was) and
// EVERY fact the one composer computed there — its kind, the teaching moves
// that kind makes (`TEACHING_MOVES`), its stakes and producer weight, and
// whether the decider as it stands kept it. Joined offline with the teaching
// moves HE made at the same board (scripts/scoreboard/his-bank-tags.json),
// these are what the decider's weights are fitted on. No word of his is read
// or written here.
const TRAIN_OUT = process.env.DANYA_TRAIN ?? '';
it.runIf(TRAIN_OUT !== '' && existsSync(READS) && existsSync(NOTES))('training rows: every computed fact at each of his positions', () => {
  const positions = loadPositions();
  // Resumable: rows already written (a run cut off by a restart) are kept and
  // their positions skipped.
  const done = new Set(existsSync(TRAIN_OUT) ? readFileSync(TRAIN_OUT, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l).id as string]; } catch { return []; } }) : []);
  if (!existsSync(TRAIN_OUT)) writeFileSync(TRAIN_OUT, '');
  let rows = done.size; let facts = 0;
  for (const p of positions) {
    if (done.has(p.note.id)) continue;
    let pick: { facts: ThoughtFact[]; composed: ComposedThought };
    try { pick = lessonPick(p); } catch { continue; }
    const keptIds = new Set(pick.composed.kept.map((f) => f.id));
    const heldWhy = new Map(pick.composed.held.map((h) => [h.fact.id, h.why]));
    const top = p.before[0]; const second = p.before[1];
    const forcedGap = top && second && top.cp !== null && second.cp !== null ? Math.abs(top.cp - second.cp) : (top?.mate != null && second?.mate == null ? 1000 : null);
    const row = {
      id: p.note.id, vid: videoOf(p.note.id), ply: p.note.lineSan.length, board: p.fenAfter.split(' ').slice(0, 4).join(' '),
      // The app's ONE phase classifier, the one the door reads — never the
      // corpus's ply rule — so training and the coach split phases alike.
      own: p.own, phase: classifyPhase(p.fenAfter, { ply: p.note.lineSan.length }),
      capture: p.san.includes('x'), check: /[+#]$/.test(p.san), castle: p.san.startsWith('O-O'),
      costCp: costCp(p), forcedGap,
      facts: pick.facts.map((f) => ({
        kind: f.kind, source: f.source, idea: f.idea, step: f.step, seat: f.seat, weight: f.weight,
        restates: !!f.restates, names: f.namesStudentMove, stake: stakeValue(f.stakes),
        codes: TEACHING_MOVES[f.kind] ?? [], kept: keptIds.has(f.id), held: heldWhy.get(f.id) ?? null,
      })),
    };
    appendFileSync(TRAIN_OUT, `${JSON.stringify(row)}\n`);
    rows += 1; facts += row.facts.length;
    if (rows % 500 === 0) console.log(`training rows ${rows}/${positions.length}`);
  }
  console.log(`training rows: ${rows} positions, ${facts} facts → ${TRAIN_OUT}`);
  expect(rows).toBeGreaterThan(0);
}, 3_600_000);
