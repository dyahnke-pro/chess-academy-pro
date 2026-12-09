import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { trappedOn } from '../../src/services/tryLines';
const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
const fen = process.argv[2];
for (const l of readFileSync('/home/claude/wt-r1/data/danya-build-benchmark-r7/try-reads-extra.jsonl', 'utf8').split('\n')) {
  if (!l) continue; const r = JSON.parse(l); if (key(r.fen) !== key(fen)) continue;
  for (const x of r.fan) { const c = new Chess(fen); const sans: string[] = [];
    for (const u of x.uci.slice(0, 10)) { try { sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
      const t = trappedOn(c); if (t.length) { console.log(sans.join(' '), '=>', JSON.stringify(t)); break; } } }
}
