// Probe (Builder b19): engineJudgements + their words on (tag, fen, san, student) cases, from the bench reads.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { engineJudgements } from '../../src/services/engineJudgements';
import { renderEngineJudgement } from '../../src/services/teachingSentence';
const DIR = process.env.DANYA_FACTS_DIR ?? '/home/claude/wt-r1/data/danya-build-benchmark-r7';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const R = new Map<string, { evaluation: number; mate: number | null }>();
for (const n of ['reads.jsonl', 'reads-extra.jsonl']) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); const x = r.lines[0]; if (x) R.set(key(r.fen), { evaluation: x.cp ?? 0, mate: x.mate }); } catch { /* */ } }
for (const [tag, fen, san, st] of JSON.parse(process.argv[2]) as Array<[string, string, string, 'w' | 'b']>) {
  const c = new Chess(fen); c.move(san);
  const after = R.get(key(c.fen()));
  console.log(tag, san, after ? JSON.stringify(after) : 'no read');
  for (const j of engineJudgements(fen, san, after)) console.log('  ', j.kind, '::', renderEngineJudgement(j, st, key(c.fen())));
}
