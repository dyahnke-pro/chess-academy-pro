// THE COMPOSER ON HIS GOLD GAMES (WO-DANYA-COMPOSER2, 2026-12-07).
//
// Walks every move of the 7 transcript-gold games (`data/danya-gold-transcript/`)
// the way a lesson walks them — one say-once memory a game, the lesson's own
// fact set (`lessonThought`'s inputs) — in two registers: LIVE (the lesson's
// writer, what Learn and lessons say) and REVIEW (Review's writer and its
// composer surface). Dumps, per move, every fact the composer had and which of
// them each door kept, so `scripts/danya-gold/fit-composer.py` can score them
// against his ideas on the same boards.
//
// Inputs (`scripts/danya-gold/gold-moves.py`): <dir>/moves.json, the
// read-notes file and its engine reads (`scripts/bench/danya-reads.mjs`).
//
//   COMPOSER_GOLD=/tmp/c2 [COMPOSER_GOLD_TABLES=<dir of select-<reg>-<video>.json>] \
//   COMPOSER_GOLD_TAG=<name> npx vitest run src/services/composerGold.measure.test.ts
import { it } from 'vitest';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, moverCost, type EngineRead } from '../test/replayGame';
import { newLessonVoice, BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { composeThought, NOT_LED, type ThoughtFact, type ThoughtMemory } from './thoughtComposer';
import { moveThoughtFacts, moveSquaresOf, purposeFact, studentMoveFacts, lessonBoardFacts } from './moveThoughtFacts';
import { setComposerSelectForTests, setReviewSelectForTests, setDanyaSelectTableForTests, type SelectTable } from './danyaSelect';
import { writerFor } from './writerRegister';
import { afterCapture, NO_PREV_CAPTURE, type PrevCaptureContext } from './captureRun';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setContinuationsForTests, __setExplorerBookForTests } from './mastersContinuation';
import { setOpeningIdentity } from './openingIdentity';
import { setOpeningPositions } from './openingPositions';
import { setKnownSlipIndexForTests } from './knownSlips';
import { plyOfFen } from '../utils/plyOfFen';
import type { IntentReads } from './moveIntent';
import { stakeValue } from './factStakes';
import { eyeRead } from './weighedMoves';
import { bestCaptureGainFor } from './positionReadingService';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

/** THE TRY's first move and how a player at the rating eyes it (the measure's
 *  usefulness features): which board it is on (before / after the move), the
 *  human model's P, its rank among the legal moves, and whether it is the move
 *  played. */
function tryMeta(id: string, fenBefore: string, fenAfter: string | null, played: string): Record<string, unknown> | null {
  const m = /(?:^|[:|])([a-h][1-8][a-h][1-8][qrbn]?)(?=[:|,]|$)/.exec(id);
  if (!m) return null;
  const uci = m[1];
  for (const [board, fen] of [['before', fenBefore], ['after', fenAfter]] as const) {
    if (!fen) continue;
    if (!eyeRead(fen, DEFAULT_STUDENT_RATING).some((e) => e.uci === uci)) continue;
    const out: Record<string, unknown> = { uci, board, played: board === 'before' && uci === played };
    // ON ITS FACE: what one capture of theirs wins right after the try,
    // against what it won before it (a hung piece anyone sees).
    try {
      const c = new Chess(fen);
      const me = c.turn();
      const them = me === 'w' ? 'b' : 'w';
      const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.faceLoss = bestCaptureGainFor(c.fen(), them) - bestCaptureGainFor(fen, them);
      out.capture = !!mv.captured;
      out.check = /[+#]/.test(mv.san);
    } catch { /* not legal on this board */ }
    for (const r of [DEFAULT_STUDENT_RATING, 1200, 2000]) {
      const eye = eyeRead(fen, r);
      const k = eye.findIndex((e) => e.uci === uci);
      if (k < 0) return null;
      const sorted = [...eye].sort((a, b) => b.p - a.p);
      out[`p${r}`] = eye[k].p;
      out[`rank${r}`] = sorted.findIndex((e) => e.uci === uci);
      out.legal = eye.length;
    }
    return out;
  }
  return null;
}

const DIR = process.env.COMPOSER_GOLD ?? '';
const RUN = DIR !== '' && existsSync(`${DIR}/moves.json`);
type Read = EngineRead;
type Register = 'live' | 'review';
type Door = 'order' | 'danya';

interface Move { key: string; goldKey: string | null; video: string; student: 'w' | 'b'; history: string[]; san: string; ahead: string[]; main: boolean; startFen?: string }

function loadReads(): Map<string, { before: Read[]; after: Read[] }> {
  const out = new Map<string, { before: Read[]; after: Read[] }>();
  for (const f of readdirSync(`${DIR}/reads`).filter((x) => /^reads-\d+\.jsonl$/.test(x))) {
    for (const l of readFileSync(`${DIR}/reads/${f}`, 'utf8').split('\n')) {
      if (!l) continue;
      try { const r = JSON.parse(l) as { id: string; before?: Read[]; after?: Read[] }; if (r.before) out.set(r.id, { before: r.before, after: r.after ?? [] }); } catch { /* a shard mid-write */ }
    }
  }
  return out;
}

/** Every move to walk: each game's main line in order (one memory a game),
 *  then the gold's off-line moves (a try, a review variation), each alone. */
function loadMoves(): Move[] {
  const notes = (JSON.parse(readFileSync(`${DIR}/read-notes.json`, 'utf8')) as { notes: Array<{ id: string; lineSan: string[]; main: boolean; startFen?: string; goldKey?: string }> }).notes;
  const gold = JSON.parse(readFileSync(`${DIR}/moves.json`, 'utf8')) as Array<{ key: string; video: string; student: 'w' | 'b'; history: string[]; san: string }>;
  const goldKey = new Map(gold.map((g) => [`${g.video}|${JSON.stringify([...g.history, g.san])}`, g.key]));
  const seat = new Map(gold.map((g) => [g.video, g.student]));
  const mainOf = new Map<string, string[]>();
  for (const n of notes) {
    const video = n.id.split(':')[0];
    if (n.main && (mainOf.get(video)?.length ?? 0) < n.lineSan.length) mainOf.set(video, n.lineSan);
  }
  return notes.map((n) => {
    const video = n.id.split(':')[0];
    const main = mainOf.get(video) ?? [];
    // an analysis board off the game's path starts from its own board
    if (n.startFen) return { key: n.id, goldKey: n.goldKey ?? null, video, student: seat.get(video) ?? 'w', history: [], san: n.lineSan[0], main: false, ahead: [], startFen: n.startFen };
    return { key: n.id, goldKey: goldKey.get(`${video}|${JSON.stringify(n.lineSan)}`) ?? null, video, student: seat.get(video) ?? 'w',
      history: n.lineSan.slice(0, -1), san: n.lineSan[n.lineSan.length - 1], main: n.main,
      ahead: n.lineSan.every((s, k) => main[k] === s) ? main.slice(n.lineSan.length) : [] };
  });
}

function tablesFor(reg: Register, video: string): SelectTable | null {
  const dir = process.env.COMPOSER_GOLD_TABLES;
  if (!dir) return null;
  const f = `${dir}/select-${reg}-${video}.json`;
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as SelectTable : null;
}

it.runIf(RUN)('the composer on his gold games, both registers', { timeout: 6 * 3600_000 }, () => {
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  __setContinuationsForTests(JSON.parse(readFileSync('public/data/masters-continuations.json', 'utf8')).positions);
  if (existsSync('public/data/masters-explorer-book.json')) __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')));
  setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  setKnownSlipIndexForTests((JSON.parse(readFileSync('public/data/club-gems.json', 'utf8')) as { boards: Record<string, never[]> }).boards);

  const reads = loadReads();
  const onlyVideos = (process.env.COMPOSER_GOLD_VIDEOS ?? '').split(',').filter(Boolean);
  const moves = loadMoves().filter((m) => onlyVideos.length === 0 || onlyVideos.includes(m.video)).slice(0, Number(process.env.COMPOSER_GOLD_LIMIT ?? 1e9));
  const doors: Door[] = (process.env.COMPOSER_GOLD_DOORS ?? 'order,danya').split(',') as Door[];
  const regs: Register[] = (process.env.COMPOSER_GOLD_REGS ?? 'live,review').split(',') as Register[];
  // WRITTEN ROW BY ROW, RESUMABLE: a killed worker (the shared machine runs
  // out of memory) loses one move, never the run; a rerun walks the moves
  // already written only to rebuild each game's memory.
  const outFile = `${DIR}/out/facts-${process.env.COMPOSER_GOLD_TAG ?? 'run'}.jsonl`;
  const done = new Set<string>(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map((l) => { try { return (JSON.parse(l) as { key: string }).key; } catch { return ''; } }) : []);
  // one say-once memory per (game, register, door): the lesson walks the game
  const memories = new Map<string, ReturnType<typeof newLessonVoice> | ThoughtMemory>();
  const started = Date.now();
  let n = 0;
  for (const m of moves) {
    n++;
    const r = reads.get(m.key);
    const c = m.startFen ? new Chess(m.startFen) : new Chess();
    let prev: PrevCaptureContext = NO_PREV_CAPTURE;
    let theirLast: { fenBefore: string; san: string } | null = null;
    for (let k = 0; k < m.history.length; k++) {
      const fb = c.fen();
      const mv = c.move(m.history[k]);
      prev = afterCapture(prev, mv);
      if (k === m.history.length - 1) theirLast = { fenBefore: fb, san: mv.san };
    }
    const fenBefore = c.fen();
    const mover = c.turn();
    let fenAfterMove: string | null = null;
    let playedUci = '';
    try { const cc = new Chess(fenBefore); const mv = cc.move(m.san); fenAfterMove = cc.fen(); playedUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`; } catch { /* the gold's move */ }
    const own = mover === m.student;
    const ir: IntentReads | null = r && (r.before.length || r.after.length) ? { before: linesOf(r.before), after: linesOf(r.after), passBefore: [], passAfter: [] } : null;
    const costCp = r ? moverCost(mover, r.before.at(0), r.after.at(0)) : null;
    const offLine = !m.main;
    const row: Record<string, unknown> = { key: m.key, video: m.video, own, san: m.san, fenBefore, goldKey: m.goldKey, main: m.main, hasReads: !!ir };
    for (const reg of regs) {
      const w = writerFor(reg === 'live' ? 'lesson' : 'review');
      const memKey = (door: Door): string => `${m.video}|${reg}|${door}`;
      const shown = { register: reg, namesPlayedMove: true, poolDepth: true, theory: true, story: true, namesOpening: true,
        fenBefore, san: m.san, prev, moverIsStudent: own, line: m.ahead.slice(0, BRIEFING_LINE_PLIES), history: m.history, theirLast, reads: ir, costCp } as const;
      const input = { ...shown, tense: (reg === 'live' ? 'now' : w.tense), plainThreatsSeen: false, moveReads: w.moveReads, soundPlies: null, unpricedCredit: w.unpricedCredit } as const;
      let facts: ThoughtFact[] | null = null;
      const kept: Record<string, number[]> = {};
      const regDoors: Door[] = reg === 'review' && process.env.COMPOSER_GOLD_REVIEW_SURFACE !== 'lesson' && process.env.COMPOSER_GOLD_REVIEW_DANYA !== '1' ? ['order'] : doors;
      for (const door of regDoors) {
        let voice = memories.get(memKey(door)) as ReturnType<typeof newLessonVoice> | undefined;
        if (!voice || offLine) { voice = newLessonVoice(); if (!offLine) memories.set(memKey(door), voice); }
        voice.story.reach(plyOfFen(fenBefore));
        if (!facts) {
          // the facts are the move's, whatever door: computed once a register
          const fs = moveThoughtFacts({ studentRating: 400, ...input, phrases: voice.phrases } as Parameters<typeof moveThoughtFacts>[0]);
          const purpose = purposeFact(input as Parameters<typeof purposeFact>[0], voice);
          facts = [...fs, ...(purpose ? [purpose] : []), ...studentMoveFacts(input as Parameters<typeof studentMoveFacts>[0]), ...lessonBoardFacts(input as Parameters<typeof lessonBoardFacts>[0])];
        }
        const all = facts;
        setComposerSelectForTests(door);
        setReviewSelectForTests(door);
        const surface = reg === 'live' || process.env.COMPOSER_GOLD_REVIEW_SURFACE === 'lesson' ? 'lesson' : 'review';
        setDanyaSelectTableForTests(tablesFor(reg, m.video), surface);
        const composed = composeThought(all, surface, voice, NOT_LED, null, moveSquaresOf(fenBefore, m.san));
        const keptIds = new Set(composed.kept.map((f) => f.id));
        const keptTexts = composed.kept.map((f) => f.text);
        kept[door] = all.map((f, i) => (keptIds.has(f.id) || keptTexts.includes(f.text) ? i : -1)).filter((i) => i >= 0);
        kept[`${door}Text`] = keptTexts as unknown as number[];
        const heldWhy = new Map(composed.held.map((h) => [h.fact.id, h.why]));
        kept[`${door}Held`] = all.map((f) => heldWhy.get(f.id) ?? '') as unknown as number[];
      }
      row[reg] = { facts: (facts ?? []).map((f) => ({ id: f.id, computer: f.computer, idea: f.idea, step: f.step, source: f.source, group: f.group, squares: f.squares, text: f.text, alsoText: f.alsoText ?? '', kind: f.kind, seat: f.seat, weight: f.weight, stake: stakeValue(f.stakes) ?? null, try: tryMeta(f.id, fenBefore, fenAfterMove, playedUci), tryEye: f.tryEye ?? null })), kept };
    }
    if (!done.has(m.key)) appendFileSync(outFile, JSON.stringify(row) + '\n');
    if (n % 25 === 0) writeFileSync(`${DIR}/out/progress-${process.env.COMPOSER_GOLD_TAG ?? 'run'}.log`, `${n}/${moves.length} ${Math.round((Date.now() - started) / 1000)}s\n`);
  }
  setComposerSelectForTests(null);
  setReviewSelectForTests(null);
  setDanyaSelectTableForTests(null, 'lesson');
  setDanyaSelectTableForTests(null, 'review');
});
