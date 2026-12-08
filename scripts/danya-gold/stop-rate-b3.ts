// THE "STOPS IT" RATE over the bench boards that have every read the two
// readers need (the board before and after, and both pass boards): how often
// moveIntent says the move stops a reply, how often shotsStopped fires, and
// the two together, each board's best move taken as the move played.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveIntent } from '../../src/services/moveIntent';
import { shotsStopped } from '../../src/services/lineTactics';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const pk = (f: string): string => { const p = f.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };
type R = { uci: string[]; cp: number | null; mate: number | null };
const reads = new Map<string, R[]>(); const order: string[] = [];
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (!reads.has(key(r.fen))) order.push(r.fen); reads.set(key(r.fen), r.lines.filter((x: R) => x.uci.length)); } catch { /* */ } }
const L = (rs: R[]) => linesOf(rs.map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
let n = 0, mi = 0, ss = 0, both = 0;
for (const fen of order) {
  const b = reads.get(key(fen))!; if (!b.length) continue;
  let san: string; let after: string;
  try { const c = new Chess(fen); san = c.move({ from: b[0].uci[0].slice(0, 2), to: b[0].uci[0].slice(2, 4), promotion: b[0].uci[0][4] }).san; after = c.fen(); } catch { continue; }
  const a = reads.get(key(after)); const pb = reads.get(pk(fen)); const pa = reads.get(pk(after));
  if (!a || !pb || !pa) continue;
  n++;
  let m = false, s = false;
  try { m = !!moveIntent(fen, san, { before: L(b), after: L(a), passBefore: L(pb), passAfter: L(pa) }, 'student')?.prevents; } catch { /* */ }
  try { s = shotsStopped(fen, san, pb.map((x) => ({ moves: x.uci, cp: x.cp, mate: x.mate })), b.map((x) => ({ moves: x.uci, cp: x.cp, mate: x.mate }))).length > 0; } catch { /* */ }
  if (m) mi++; if (s) ss++; if (m || s) both++;
}
const pct = (x: number) => `${(100 * x / Math.max(1, n)).toFixed(1)}%`;
console.log(`boards with all four reads: ${n}\nmoveIntent stops: ${mi} (${pct(mi)})\nshotsStopped: ${ss} (${pct(ss)})\neither: ${both} (${pct(both)})`);
