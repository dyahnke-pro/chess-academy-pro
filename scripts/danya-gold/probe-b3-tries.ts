// The tactic in each try on the gap ideas' boards: the app's candidate set
// (weighCandidateUcis over try-reads.jsonl) marked "app", every other legal
// move marked "all". Offline diagnostic only.
import { readFileSync } from 'node:fs';
import { lineTactics } from '../../src/services/lineTactics';
import { renderLineTactic } from '../../src/services/teachingSentence';
import { weighCandidateUcis } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: R) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const reads = new Map<string, R[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const tries = new Map<string, { wide: R[]; fan: R[] }>();
for (const l of readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
const items = new Map((JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]).map((i) => [i.id, i]));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const gaps = (JSON.parse(readFileSync('scripts/danya-gold/gaps-b3.json', 'utf8')) as any[]).filter((g) => (only ? only.includes(g.id) : g.status === 'missing'));
for (const g of gaps) {
  const it = items.get(g.id);
  console.log(`\n=== ${g.id} [${g.kind}] ${g.idea}`);
  if (!it) continue;
  const seen = new Set<string>();
  for (const m of it.moves) {
    const t = tries.get(key(m.fenBefore));
    const before = (reads.get(key(m.fenBefore)) ?? []).map((l) => ({ moves: l.uci, cp: l.cp, mate: l.mate }));
    if (!t || !before.length) continue;
    const wide = linesOf(t.wide.filter((x) => x.uci.length).map(toRead)).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
    const picks = new Set(weighCandidateUcis(m.fenBefore, m.san, wide, foldScore));
    const fan = t.fan.filter((x) => x.uci.length).map((x) => ({ moves: x.uci, cp: x.cp, mate: x.mate }));
    for (const r of lineTactics({ fen: m.fenBefore, prior: null, priorLines: null, lines: before, tries: fan })) {
      if (r.role !== 'try' && r.role !== 'standing') continue;
      const txt = renderLineTactic(r, it.student);
      if (seen.has(txt)) continue; seen.add(txt);
      console.log(`  ${picks.has(r.tryFirst ?? '') ? 'app' : 'all'} @${m.role}:${m.san} | ${txt}`);
    }
  }
}
