import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { verdictWords } from '../src/services/evalWords';
const dir = process.argv[2];
const reads = new Map<string, any>();
for (const d of dir.split(',')) for (const l of readFileSync(`data/danya-build-benchmark-${d}/reads.jsonl`, 'utf8').split('\n')) if (l) { const j = JSON.parse(l); reads.set(j.fen.split(' ').slice(0, 4).join(' '), j); }
const lines = (fen: string) => (reads.get(fen.split(' ').slice(0, 4).join(' '))?.lines ?? []).map((x: any) => ({ moves: x.uci, evaluation: x.cp, mate: x.mate, cp: x.cp }));
for (let k = 3; k < process.argv.length; k += 2) {
  const f = process.argv[k], s = process.argv[k + 1];
  const c = new Chess(f); c.move(s);
  console.log(s, lines(f).length, lines(c.fen()).length, JSON.stringify(verdictWords(f, s, lines(f), lines(c.fen()))));
}
