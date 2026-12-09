import { readFileSync } from 'node:fs';
import { paperGuard } from '../src/services/paperGuard';
console.log(paperGuard('r1b1kbnr/p4ppp/1qn1p3/1p1pP3/P1pP4/1P3N2/2P1BPPP/RNBQK2R b KQkq - 0 8', 'a6'));
let n = 0, f = 0; const ex: string[] = [];
for (const d of ['r1','r4','r5','r6','r7']) { let C: any; try { C = JSON.parse(readFileSync(`data/danya-build-benchmark-${d}/clocks.json`, 'utf8')); } catch { continue; }
  for (const games of Object.values(C) as any[]) for (const g of games) for (let i = 1; i < g.moves.length; i++) { n++; const x = paperGuard(g.moves[i - 1].fen, g.moves[i].san); if (x) { f++; if (ex.length < 10) ex.push(`${g.moves[i-1].fen} ${x.san}: ${x.capture} ${x.retake} ${x.punish}`); } } }
console.log(n, f, (f / n).toFixed(4)); console.log(ex.join('\n'));
