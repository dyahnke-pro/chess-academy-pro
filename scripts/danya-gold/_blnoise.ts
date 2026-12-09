import { tryLines } from '../../src/services/tryLines';
import { readFileSync } from 'node:fs';
import { linesOf } from '../../src/test/replayGame';
let tot = 0, hit = 0;
for (const l of readFileSync('/home/claude/wt-r1/data/danya-build-benchmark-r7/try-reads-extra.jsonl', 'utf8').split('\n')) {
  if (!l) continue; const r = JSON.parse(l); tot++;
  const reads = linesOf(r.fan.filter((x: any) => x.uci.length).map((x: any) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((x) => ({ evaluation: x.evaluation, mate: x.mate, moves: x.moves, earlier: null }));
  try { if (tryLines({ fen: r.fen, reads, rating: 1500, played: null }).some((t) => t.claim.kind === 'blocks-line')) hit++; } catch { /* */ }
}
console.log(hit, '/', tot);
