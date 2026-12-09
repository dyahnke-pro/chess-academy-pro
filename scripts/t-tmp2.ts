import { readFileSync } from 'node:fs';
import { pushStopped } from '../src/services/pushStopped';
let n = 0, f = 0; const ex: string[] = [];
for (const d of ['r4', 'r6', 'r7']) {
  const reads = new Map<string, any>();
  for (const l of readFileSync(`data/danya-build-benchmark-${d}/reads.jsonl`, 'utf8').split('\n')) if (l) { const j = JSON.parse(l); reads.set(j.fen.split(' ').slice(0, 4).join(' '), j); }
  const lines = (fen: string) => (reads.get(fen.split(' ').slice(0, 4).join(' '))?.lines ?? []).map((x: any) => ({ moves: x.uci, evaluation: x.cp, mate: x.mate }));
  const C = JSON.parse(readFileSync(`data/danya-build-benchmark-${d}/clocks.json`, 'utf8'));
  for (const games of Object.values(C) as any[]) for (const g of games) for (let i = 1; i < g.moves.length; i++) {
    const fb = g.moves[i - 1].fen; const L = lines(fb); if (!L.length) continue; n++;
    const x = pushStopped(fb, g.moves[i].san, L, []);
    if (x) { f++; if (ex.length < 8) ex.push(`${fb} ${x.san} stops ${x.push}`); }
  }
}
console.log(n, f, (f / n).toFixed(3)); console.log(ex.join('\n'));
