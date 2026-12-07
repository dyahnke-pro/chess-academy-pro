// THE GOLD GRADE for move-purpose and threat-made (2026-12-06): every one of
// his ideas of these kinds on a real board in the five hand-labelled games,
// with the line our computers produce for it on the move it is about, or MISS
// / EXCLUDED and why. Every fact the lesson's pool computes for the move is
// read (moveThoughtFacts + the lesson's board reads + the student-move facts),
// seated as the lesson is. Reads are saved Stockfish reads (depth 14,
// MultiPV 5, before / after / both null-move reads), never re-run here.
// Run: DANYA_PURPOSE=1 npx vitest run src/services/danyaPurpose.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts, lessonBoardFacts, studentMoveFacts, purposeFact } from './moveThoughtFacts';
import { newLessonVoice } from './reviewMoveBriefing';
import { WRITER, thoughtSettings } from './writerRegister';
import { NO_PREV_CAPTURE } from './captureRun';
import type { AnalysisLine } from '../types';

const RUN = process.env.DANYA_PURPOSE === '1';
const KINDS = new Set(['move-purpose', 'threat-made']);
interface Spec { v: string; k: number; exclude?: string; expect?: string; miss?: string }
interface Job { fenBefore: string; san: string; uci: string; fenAfter: string; history: string[]; line: string[] | null }
type Raw = { evaluation: number; mate: number | null; moves: string[] };
interface Reads { before: Raw[]; after: Raw[]; passBefore: Raw[]; passAfter: Raw[] }
const ranked = (ls: Raw[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }));

/** Every fact the lesson's pool computes for the move, seated as the lesson. */
export function purposeTexts(job: Job, reads: Reads, seat: 'w' | 'b', line: string[] | null): string[] {
  const mover = new Chess(job.fenBefore).turn();
  const before = ranked(reads.before); const after = ranked(reads.after);
  const sign = mover === 'w' ? 1 : -1;
  const costCp = before[0] && after[0] && before[0].mate == null && after[0].mate == null ? Math.max(0, sign * (before[0].evaluation - after[0].evaluation)) : null;
  const prevBoard = new Chess(); for (const m of job.history.slice(0, -1)) prevBoard.move(m);
  const theirLast = job.history.length ? { fenBefore: prevBoard.fen(), san: job.history[job.history.length - 1] } : null;
  const input = {
    ...thoughtSettings(WRITER.lesson), tense: 'now' as const, fenBefore: job.fenBefore, san: job.san, moverIsStudent: mover === seat,
    prev: NO_PREV_CAPTURE, line, theirLast: job.history.length && theirLast && new Chess(theirLast.fenBefore).turn() !== mover ? theirLast : null,
    history: job.history, phrases: null, costCp, plainThreatsSeen: false, story: false, soundPlies: null, unpricedCredit: WRITER.lesson.unpricedCredit,
    reads: { before, after, passBefore: ranked(reads.passBefore), passAfter: ranked(reads.passAfter) },
  };
  // The lesson's own extra fact: what the move prepares or stops (`lessonThought`).
  const purpose = purposeFact(input, newLessonVoice());
  return [...moveThoughtFacts(input), ...lessonBoardFacts(input), ...studentMoveFacts(input), ...(purpose ? [purpose] : [])].map((f) => f.text);
}

describe.skipIf(!RUN)('move purpose and threats made against the transcript gold', () => {
  it('prints every idea with its line and the totals', () => {
    const spec = JSON.parse(readFileSync('scripts/danya-gold/purpose-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    const jobs = JSON.parse(readFileSync('scripts/danya-gold/purpose-jobs.json', 'utf8')) as Record<string, Job>;
    const reads = JSON.parse(readFileSync('src/services/__fixtures__/danyaPurpose.reads.json', 'utf8')) as Record<string, Reads>;
    const dir = 'data/danya-gold-transcript';
    const byKind: Record<string, { on: number; got: number; ex: number }> = {};
    let total = 0; let got = 0; let ex = 0;
    for (const file of readdirSync(dir).sort()) {
      const g = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as { video: string; ideas: Array<{ fen: string | null; kind: string; idea: string; computedBy: string[] }> };
      g.ideas.forEach((idea, k) => {
        if (!KINDS.has(idea.kind) || !idea.fen) return;
        total += 1; const row = (byKind[idea.kind] ??= { on: 0, got: 0, ex: 0 }); row.on += 1;
        const key = `${g.video}:${k}`; const head = `${g.video.slice(0, 4)}#${k} [${idea.kind}] ${idea.idea}`;
        if (idea.computedBy.length) { got += 1; row.got += 1; console.log(`OK(existing ${idea.computedBy.join(',')}) ${head}`); return; }
        const s = spec.ideas.find((x) => x.v === g.video && x.k === k);
        if (!s) { console.log(`MISS ${head} — no spec`); return; }
        if (s.exclude) { ex += 1; row.ex += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); return; }
        const job = jobs[key];
        // A lesson walks the game: what follows the move is the game's own moves.
        const texts = purposeTexts(job, reads[key], spec.seats[g.video], job.line && job.line.length ? job.line : null);
        const hit = s.expect ? texts.find((t) => new RegExp(s.expect as string).test(t)) : undefined;
        if (hit) { got += 1; row.got += 1; console.log(`OK ${head}\n     ${job.san} on ${job.fenBefore}\n     → ${hit}`); }
        else console.log(`MISS ${head}\n     ${job.san} on ${job.fenBefore}${s.miss ? `\n     why: ${s.miss}` : ''}${process.env.DANYA_PURPOSE_DUMP ? `\n${texts.map((t) => `       > ${t}`).join('\n')}` : ''}`);
      });
    }
    console.log(`\nTOTAL on boards ${total}; excluded ${ex}; produced ${got}/${total - ex} (${Math.round((100 * got) / (total - ex))}%)`);
    for (const [kind, r] of Object.entries(byKind)) console.log(`  ${kind}: ${r.got}/${r.on - r.ex} (excluded ${r.ex})`);
    expect(total).toBeGreaterThan(0);
  }, 300_000);
});
