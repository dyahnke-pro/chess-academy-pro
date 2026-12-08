// HIS IDEAS FIRE ON THEIR OWN BOARDS (David 2026-12-08): every computer built
// or tightened for one of his ideas must fire, under its firing rules, on that
// idea's gold board, saying his idea. One row per idea in
// scripts/danya-gold/fires-b{1,2,3}.json: {video, idea, fen, computer, claim},
// with the move the board is read with (`san`, the next move there) and, when
// the idea is about the board one move earlier, `readFen`. A failing row names
// the computer's firing constraint (`danyaFiring.FIRING`).
import { describe, it, expect, afterAll } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { factsOn } from '../test/danyaFactsOn';
import { FIRING } from './danyaFiring';
import type { ComputerName } from './coachFact';

type FireStatus = 'excluded' | 'board-doubt' | 'depth-dependent';
interface FireRow { video: string; idea: string; fen: string; computer: ComputerName; claim: string; san: string; student?: 'w' | 'b'; readFen?: string; id?: string;
  /** A row that is not expected to fire, with the REQUIRED reason. Rows are
   *  never deleted to pass. */
  status?: FireStatus; why?: string }
const ROWS: Array<FireRow & { file: string }> = ['b1', 'b2', 'b3'].flatMap((b) => {
  const f = `scripts/danya-gold/fires-${b}.json`;
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as FireRow[]).map((r) => ({ ...r, file: f })) : [];
});
const RUN = existsSync('data/danya-build-benchmark/reads.jsonl') && ROWS.length > 0;
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();

const COUNTS: Record<'fired' | FireStatus, number> = { fired: 0, excluded: 0, 'board-doubt': 0, 'depth-dependent': 0 };

describe('the fires rows are well formed', () => {
  it('every status row says why', () => {
    expect(ROWS.filter((r) => r.status && !(r.why ?? '').trim()).map((r) => `${r.file}: ${r.id ?? r.idea}`)).toEqual([]);
  });
});

describe.runIf(RUN)('his ideas fire on their own boards', () => {
  afterAll(() => { console.log(`fires: fired ${COUNTS.fired}, excluded ${COUNTS.excluded}, board-doubt ${COUNTS['board-doubt']}, depth-dependent ${COUNTS['depth-dependent']} (of ${ROWS.length})`); });
  for (const r of ROWS.filter((x) => x.status)) {
    it(`${r.status} · ${r.computer} · ${r.id ?? r.video} · ${r.idea}`, () => { COUNTS[r.status!] += 1; expect((r.why ?? '').length).toBeGreaterThan(0); });
  }
  it.each(ROWS.filter((r) => !r.status).map((r) => [`${r.computer} · ${r.id ?? r.video} · ${r.idea}`, r] as const))('%s', (_name, r) => {
    const facts = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w').filter((f) => f.computer === r.computer);
    const said = facts.some((f) => norm(f.text).includes(norm(r.claim)));
    if (said) COUNTS.fired += 1;
    expect(said, `${r.file}: ${r.computer} did not say "${r.claim}" on ${r.readFen ?? r.fen} (${r.san}).\nIts firing rule: ${FIRING[r.computer]?.constraint ?? 'none'}\nIt said: ${facts.map((f) => f.text).join(' | ') || 'nothing'}`).toBe(true);
  }, 120_000);
});
