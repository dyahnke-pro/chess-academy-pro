import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { practicalRead } from './practicalRead';
import { renderPracticalRead } from './teachingSentence';

it.runIf(process.env.PRACTICAL_SCAN === '1')('practicalRead over the benchmark boards', () => {
  let n = 0; let fired = 0; const shapes: Record<string, number> = {}; const sample: string[] = [];
  for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) {
    if (!l.trim()) continue;
    const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
    if (r.fen.includes('#')) continue;
    n++;
    // reads.jsonl scores are White's view (bench-prep: `score.white()`).
    const top = r.lines.map((x, i) => ({ rank: i + 1, evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }));
    const p = practicalRead(r.fen, top, 1500);
    if (!p) continue;
    fired++; shapes[p.shape] = (shapes[p.shape] ?? 0) + 1;
    if (sample.length < 25) sample.push(`${r.fen} | ${renderPracticalRead({ ...p, seat: 'student' })}`);
  }
  console.log(JSON.stringify({ n, fired, shapes }, null, 1));
  for (const s of sample) console.log(s);
}, 600_000);
