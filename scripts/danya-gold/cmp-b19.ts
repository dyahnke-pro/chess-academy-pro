// Probe (Builder b19 r5): the comparison computer alone on a board's try reads. Args: <fen> <played|-> <student>
import { readFileSync } from 'node:fs';
import { tryLines } from '../../src/services/tryLines';
import { renderTryLine } from '../../src/services/teachingSentence';
import { linesOf } from '../../src/test/replayGame';
import { stemKeyOf } from '../../src/utils/rotateStem';
import { DEFAULT_STUDENT_RATING } from '../../src/services/ratingBands';
const DIR = process.env.DANYA_FACTS_DIR ?? '/home/claude/wt-r1/data/danya-build-benchmark-r7';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const [fen, played, st] = process.argv.slice(2);
for (const n of ['try-reads-extra.jsonl']) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) {
  if (!l) continue; const r = JSON.parse(l); if (key(r.fen) !== key(fen)) continue;
  const reads = linesOf(r.fan.filter((x: any) => x.uci.length).map((x: any) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((x) => ({ evaluation: x.evaluation, mate: x.mate, moves: x.moves, earlier: null }));
  for (const t of tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: played === '-' ? null : played })) if (!process.argv[5] || new RegExp(process.argv[5], 'i').test(t.key + renderTryLine(t, st as 'w', stemKeyOf(`${fen}|try|${t.key}`)))) console.log(t.key, '::', renderTryLine(t, st as 'w', stemKeyOf(`${fen}|try|${t.key}`)));
  break;
}
