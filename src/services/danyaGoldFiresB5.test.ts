// Builder 5: my fires-b5.json rows through the lesson's one fact set
// (moveThoughtFacts + purposeFact + studentMoveFacts + lessonBoardFacts), the
// same path danyaGoldFires.test's factsOn reads on danya-build-r1, with the
// bench's stored engine reads. Rows carrying `history` get it (the gate's
// factsOn passes an empty history); rows that need the masters tables get the
// real slices of their own line.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, moverCost, type EngineRead } from '../test/replayGame';
import { newLessonVoice, BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import type { ThoughtFact } from './thoughtComposer';
import { moveThoughtFacts, purposeFact, studentMoveFacts, lessonBoardFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { NO_PREV_CAPTURE } from './captureRun';
import { plyOfFen } from '../utils/plyOfFen';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setExplorerBookForTests } from './mastersContinuation';
import { FIRING } from './danyaFiring';
import type { ComputerName } from './coachFact';

interface Row { id: string; fen: string; readFen?: string; san?: string; history?: string[]; computer: ComputerName; claim: string; status?: string }
const ROWS = (JSON.parse(readFileSync('scripts/danya-gold/fires-b5.json', 'utf8')) as Row[]);
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const passKey = (fen: string): string => { const p = fen.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const READS = new Map<string, EngineRead[]>();
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();

beforeAll(() => {
  for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; lines: Raw[] }; READS.set(key(r.fen), r.lines.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))); } catch { /* */ }
  }
  // The masters' tables for the rows' own lines (the real files, sliced).
  const local = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')).positions as Record<string, unknown>;
  const book = JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')).positions as Record<string, unknown>;
  const a: Record<string, unknown> = {}; const b: Record<string, unknown> = {};
  for (const r of ROWS.filter((x) => x.history)) {
    const c = new Chess();
    for (let i = 0; i <= r.history!.length + 1; i += 1) {
      const k = key(c.fen());
      if (local[k]) a[k] = local[k];
      if (book[k]) b[k] = book[k];
      const m = i < r.history!.length ? r.history![i] : i === r.history!.length ? r.san! : null;
      if (m) c.move(m);
    }
  }
  __setLocalDbForTests({ positions: a } as never);
  __setExplorerBookForTests({ positions: b } as never);
});
afterAll(() => { __setLocalDbForTests(null); __setExplorerBookForTests(null); });

function factsOn(fen: string, san: string, student: 'w' | 'b', history: readonly string[]): ThoughtFact[] {
  const c = new Chess(fen); c.move(san); const fenAfter = c.fen();
  const mover = fen.split(' ')[1] as 'w' | 'b';
  const before = READS.get(key(fen)) ?? []; const after = READS.get(key(fenAfter)) ?? [];
  const reads = before.length || after.length ? { before: linesOf(before), after: linesOf(after), passBefore: linesOf(READS.get(passKey(fen)) ?? []), passAfter: linesOf(READS.get(passKey(fenAfter)) ?? []) } : null;
  const costCp = before.length && after.length ? moverCost(mover, before[0], after[0]) : null;
  const line = (after[0]?.pv ?? []).length ? ((): string[] => { const b = new Chess(fenAfter); const o: string[] = []; for (const u of after[0].pv) { try { o.push(b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o; })().slice(0, BRIEFING_LINE_PLIES) : null;
  const out: ThoughtFact[] = [];
  for (const reg of ['live', 'review'] as const) {
    const w = writerFor(reg === 'live' ? 'lesson' : 'review');
    const shown = { register: reg, namesPlayedMove: true, poolDepth: true, theory: true, story: true, namesOpening: true,
      fenBefore: fen, san, prev: NO_PREV_CAPTURE, moverIsStudent: mover === student, line, history, theirLast: null, reads, costCp } as const;
    const input = { ...shown, tense: (reg === 'live' ? 'now' : w.tense), plainThreatsSeen: false, moveReads: w.moveReads, soundPlies: null, unpricedCredit: w.unpricedCredit } as const;
    const voice = newLessonVoice();
    voice.story.reach(plyOfFen(fen));
    out.push(...moveThoughtFacts({ ...input, phrases: voice.phrases } as unknown as Parameters<typeof moveThoughtFacts>[0]));
    const p = purposeFact(input as unknown as Parameters<typeof purposeFact>[0], voice);
    if (p) out.push(p);
    out.push(...studentMoveFacts(input as unknown as Parameters<typeof studentMoveFacts>[0]), ...lessonBoardFacts(input as unknown as Parameters<typeof lessonBoardFacts>[0]));
  }
  return out;
}

describe('Builder 5 ideas come out of the lesson fact set on their gold boards', () => {
  it.each(ROWS.filter((r) => !r.status).map((r) => [r.id, r] as const))('%s', (_id, r) => {
    const facts = factsOn(r.readFen ?? r.fen, r.san!, 'w', r.history ?? []).filter((f) => f.computer === r.computer);
    expect(facts.some((f) => norm(f.text).includes(norm(r.claim))), `${r.computer} said: ${facts.map((f) => f.text).join(' | ') || 'nothing'}\nrule: ${FIRING[r.computer].constraint}`).toBe(true);
  }, 120_000);
});
