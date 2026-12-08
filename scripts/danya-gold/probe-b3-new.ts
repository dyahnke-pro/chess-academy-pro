// The new tactic reads (lineTactics + xrays + guarded capture) on every move
// of the row-5/8 gap ideas, offline. Prints only what the new motifs add.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { lineTactics, newXrays, guardedCapture } from '../../src/services/lineTactics';
import { renderLineTactic, renderXray, renderGuardedCapture } from '../../src/services/teachingSentence';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const reads = new Map<string, { uci: string[]; cp: number | null; mate: number | null }[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const items = new Map((JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]).map((i) => [i.id, i]));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const NEW = /double check|traps|nearly trapped|ready for a discovered check|leaves the king|works because|lines up on/;
const gaps = (JSON.parse(readFileSync('scripts/danya-gold/gaps-b3.json', 'utf8')) as any[]).filter((g) => (only ? only.includes(g.id) : g.status !== 'covered'));
const lines = (f: string) => (reads.get(key(f)) ?? []).map((l) => ({ moves: l.uci, cp: l.cp, mate: l.mate }));
for (const g of gaps) {
  const it = items.get(g.id);
  console.log(`\n=== ${g.id} [${g.kind}] ${g.idea}`);
  if (!it) continue;
  const seen = new Set<string>();
  for (const m of it.moves) {
    const student = it.student;
    const out: string[] = [];
    for (const r of lineTactics({ fen: m.fenAfter, prior: { fenBefore: m.fenBefore, san: m.san }, priorLines: lines(m.fenBefore), lines: lines(m.fenAfter), tries: null })) out.push(renderLineTactic(r, student));
    for (const x of newXrays(m.fenAfter, m.fenBefore)) out.push(renderXray(x, student));
    const gc = guardedCapture(m.fenBefore, m.san); if (gc) out.push(renderGuardedCapture(gc, student));
    for (const t of out) if ((process.env.ALL || NEW.test(t)) && !seen.has(t)) { seen.add(t); console.log(`  ${m.role}:${m.san} | ${t}`); }
  }
}
