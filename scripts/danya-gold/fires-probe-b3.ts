// For each id: the r1 gold board, the moves read there (gold san, the engine's
// best, the weighed candidates), and the lineTactics facts each produces.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { factsOn } from '../../src/test/danyaFactsOn';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const items = new Map((JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]).map((i) => [i.id, i]));
const reads = new Map<string, any[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const COMP = process.env.COMP ?? 'lineTactics';
for (const id of process.argv[2].split(',')) {
  const it = items.get(id); const v = id.split('#')[0];
  const g = (JSON.parse(readFileSync(`/home/claude/wt-r1/data/danya-gold-r1/${v}.json`, 'utf8')).ideas as any[]).find((x) => x.idea === it.idea);
  console.log(`\n=== ${id} ${it.idea}\n    ${g?.fen}`);
  if (!g?.fen) continue;
  const c = new Chess(g.fen);
  const sans = new Set<string>();
  try { if (g.san) sans.add(new Chess(g.fen).move(g.san).san); } catch { /* */ }
  for (const l of (reads.get(key(g.fen)) ?? [])) { try { sans.add(new Chess(g.fen).move({ from: l.uci[0].slice(0, 2), to: l.uci[0].slice(2, 4), promotion: l.uci[0][4] }).san); } catch { /* */ } }
  if (!sans.size) sans.add(c.moves()[0]);
  const seen = new Set<string>();
  for (const s of sans) for (const f of factsOn(g.fen, s, it.student)) if (f.computer === COMP && !seen.has(f.text)) { seen.add(f.text); console.log(`  [${s}] ${f.text.slice(0, 230)}`); }
}
