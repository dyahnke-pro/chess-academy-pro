// Builder 9a: one pass over the bench reads — where do the two new moveOrder
// wordings (the answer it readies, the guard the next push needs) fire?
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveOrder } from '../../src/services/moveOrder';
import type { AnalysisLine } from '../../src/types';
const DIR = process.env.DANYA_FACTS_DIR!;
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type L = { uci: string[]; cp: number | null; mate: number | null };
const R = new Map<string, L[]>();
for (const n of ['reads.jsonl', 'reads-extra.jsonl']) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l) as { fen: string; lines: L[] }; R.set(key(r.fen), r.lines); }
const al = (l: L, moves: string[]): AnalysisLine => ({ rank: 1, evaluation: l.cp ?? 0, mate: l.mate, moves });
let n = 0; const hits: string[] = [];
for (const [k, lines] of R) {
  const fen = `${k} 0 1`;
  for (const l of lines.slice(0, 3)) {
    const X = l.uci[0]; if (!X) continue;
    let san = ''; let after = '';
    try { const c = new Chess(fen); const m = c.move({ from: X.slice(0, 2), to: X.slice(2, 4), promotion: X[4] }); san = m.san; after = c.fen(); } catch { continue; }
    const aft = R.get(key(after)) ?? [];
    for (const a of aft.slice(0, 4)) for (const y of [a.uci[1], a.uci[3]]) {
      if (!y) continue;
      let sw = ''; try { const c = new Chess(fen); if (!c.move({ from: y.slice(0, 2), to: y.slice(2, 4), promotion: y[4] })) continue; sw = c.fen(); } catch { continue; }
      const yl = R.get(key(sw)); if (!yl || !yl.length) continue;
      const best = [...yl].sort((p, q) => (sw.split(' ')[1] === 'w' ? -1 : 1) * ((p.cp ?? 0) - (q.cp ?? 0)))[0];
      n += 1;
      const mo = moveOrder(fen, san, y, al(a, a.uci), al(best, best.uci), fen.split(' ')[1] === 'w' ? 'student' : 'opponent', true);
      if (mo && /ready to meet|so .* can follow safely/.test(mo.text)) hits.push(`${fen} | ${san} | ${mo.text}`);
    }
  }
}
console.log('pairs', n, 'hits', hits.length);
for (const h of [...new Set(hits)].slice(0, 40)) console.log(h);
