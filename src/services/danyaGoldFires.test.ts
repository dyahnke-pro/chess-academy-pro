// HIS IDEAS FIRE ON THEIR OWN BOARDS (David 2026-12-08): every computer built
// or tightened for one of his ideas must fire, under its firing rules, on that
// idea's gold board, saying his idea. One row per idea in
// scripts/danya-gold/fires-*.json (every builder's): {video, idea, fen, computer, claim},
// with the move the board is read with (`san`, the next move there) and, when
// the idea is about the board one move earlier, `readFen`. A failing row names
// the computer's firing constraint (`danyaFiring.FIRING`).
import { describe, it, expect, afterAll } from 'vitest';
import { existsSync, readFileSync, readdirSync, appendFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { factsOn } from '../test/danyaFactsOn';
import { FIRING } from './danyaFiring';
import type { ComputerName } from './coachFact';

type FireStatus = 'excluded' | 'board-doubt' | 'depth-dependent' | 'not-built';
interface FireRow { video: string; idea: string; fen: string; computer: ComputerName; claim: string; san: string; student?: 'w' | 'b'; readFen?: string; id?: string; history?: string[]; game?: string;
  /** A row that is not expected to fire, with the REQUIRED reason. Rows are
   *  never deleted to pass. */
  status?: FireStatus; why?: string }
// Every builder's rows: scripts/danya-gold/fires-*.json.
const FIRE_DIR = 'scripts/danya-gold';
const ROWS: Array<FireRow & { file: string }> = (existsSync(FIRE_DIR) ? readdirSync(FIRE_DIR) : [])
  .filter((n) => /^fires-.*\.json$/.test(n)).sort()
  // DANYA_FIRES_FILES=fires-ba4.json,fires-bb4.json: only the rows whose engine
  // reads sit in DANYA_FACTS_DIR (each round's rows are read on its own reads).
  .filter((n) => !process.env.DANYA_FIRES_FILES || process.env.DANYA_FIRES_FILES.split(',').includes(n))
  .flatMap((n) => (JSON.parse(readFileSync(`${FIRE_DIR}/${n}`, 'utf8')) as FireRow[]).map((r) => ({ ...r, file: `${FIRE_DIR}/${n}` })));
const RUN = existsSync('data/danya-build-benchmark/reads.jsonl') && ROWS.length > 0;
// PROOF OF BUILT (David 2026-12-09: "make sure we cannot report computers done when they aren't"):
// every row that fires writes what the computer ACTUALLY said there, with the commit, so the
// ledger can count it built only after a labeller has read that text against his idea.
const PROOF = process.env.DANYA_PROOF ?? 'audit-reports/danya-fires-proof.jsonl';
const HEAD = ((): string => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'unknown'; } })();
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();

const COUNTS: Record<'fired' | FireStatus, number> = { fired: 0, excluded: 0, 'board-doubt': 0, 'depth-dependent': 0, 'not-built': 0 };

describe('the fires rows are well formed', () => {
  it('every status row says why', () => {
    expect(ROWS.filter((r) => r.status && !(r.why ?? '').trim()).map((r) => `${r.file}: ${r.id ?? r.idea}`)).toEqual([]);
  });
});

describe.runIf(RUN)('his ideas fire on their own boards', () => {
  afterAll(() => { console.log(`fires: fired ${COUNTS.fired}, excluded ${COUNTS.excluded}, board-doubt ${COUNTS['board-doubt']}, depth-dependent ${COUNTS['depth-dependent']}, not-built ${COUNTS['not-built']} (of ${ROWS.length})`); });
  for (const r of ROWS.filter((x) => x.status)) {
    it(`${r.status} · ${r.computer} · ${r.id ?? r.video} · ${r.idea}`, () => { COUNTS[r.status!] += 1; expect((r.why ?? '').length).toBeGreaterThan(0); });
  }
  it.each(ROWS.filter((r) => !r.status).map((r) => [`${r.computer} · ${r.id ?? r.video} · ${r.idea}`, r] as const))('%s', (_name, r) => {
    const spoken = { live: [] as ReturnType<typeof factsOn>, review: [] as ReturnType<typeof factsOn> };
    const facts = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w', { history: r.history ?? null, video: r.game ?? r.video, spoken }).filter((f) => f.computer === r.computer);
    // SAID, not only computed (David 2026-12-09): the composers' kept facts on this board.
    const spokenBy = (reg: 'live' | 'review'): string[] => spoken[reg].filter((f) => norm(f.text).includes(norm(r.claim))).map((f) => f.text);
    const said = facts.some((f) => norm(f.text).includes(norm(r.claim)));
    if (said) { COUNTS.fired += 1; appendFileSync(PROOF, `${JSON.stringify({ id: r.id ?? null, video: r.video, idea: r.idea, computer: r.computer, claim: r.claim, said: facts.filter((f) => norm(f.text).includes(norm(r.claim))).map((f) => f.text), spokenReview: spokenBy('review'), spokenLive: spokenBy('live'), head: HEAD, at: new Date().toISOString() })}\n`); }
    expect(said, `${r.file}: ${r.computer} did not say "${r.claim}" on ${r.readFen ?? r.fen} (${r.san}).\nIts firing rule: ${FIRING[r.computer]?.constraint ?? 'none'}\nIt said: ${facts.map((f) => f.text).join(' | ') || 'nothing'}`).toBe(true);
  }, 120_000);
});
