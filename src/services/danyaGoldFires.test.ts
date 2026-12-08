// HIS IDEAS FIRE ON THEIR OWN BOARDS (David 2026-12-08): every computer built
// or tightened for one of his ideas must fire, under its firing rules, on that
// idea's gold board, saying his idea. One row per idea in
// scripts/danya-gold/fires-b{1,2,3}.json: {video, idea, fen, computer, claim},
// with the move the board is read with (`san`, the next move there) and, when
// the idea is about the board one move earlier, `readFen`. A failing row names
// the computer's firing constraint (`danyaFiring.FIRING`).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { factsOn } from '../test/danyaFactsOn';
import { FIRING } from './danyaFiring';
import type { ComputerName } from './coachFact';

interface FireRow { video: string; idea: string; fen: string; computer: ComputerName; claim: string; san: string; student?: 'w' | 'b'; readFen?: string; id?: string }
const ROWS: Array<FireRow & { file: string }> = ['b1', 'b2', 'b3'].flatMap((b) => {
  const f = `scripts/danya-gold/fires-${b}.json`;
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as FireRow[]).map((r) => ({ ...r, file: f })) : [];
});
const RUN = existsSync('data/danya-build-benchmark/reads.jsonl') && ROWS.length > 0;
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();

describe.runIf(RUN)('his ideas fire on their own boards', () => {
  it.each(ROWS.map((r) => [`${r.computer} · ${r.id ?? r.video} · ${r.idea}`, r] as const))('%s', (_name, r) => {
    const facts = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w').filter((f) => f.computer === r.computer);
    const said = facts.some((f) => norm(f.text).includes(norm(r.claim)));
    expect(said, `${r.file}: ${r.computer} did not say "${r.claim}" on ${r.readFen ?? r.fen} (${r.san}).\nIts firing rule: ${FIRING[r.computer]?.constraint ?? 'none'}\nIt said: ${facts.map((f) => f.text).join(' | ') || 'nothing'}`).toBe(true);
  }, 120_000);
});
