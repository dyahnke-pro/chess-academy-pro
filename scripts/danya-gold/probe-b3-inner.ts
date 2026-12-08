// The shots inside the top tries' lines (innerBoards + lineTactics, the path
// moveThoughtFacts reads from reads.inner), on the given ideas' boards.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { weighCandidateUcis, innerBoards } from '../../src/services/weighedMoves';
import { lineTactics } from '../../src/services/lineTactics';
import { renderLineTactic, renderInsideTry } from '../../src/services/teachingSentence';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: R) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const tries = new Map<string, { wide: R[]; fan: R[] }>();
for (const l of readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
const items = new Map((JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]).map((i) => [i.id, i]));
const cands = (fen: string, san: string | null) => {
  const t = tries.get(key(fen)); if (!t) return null;
  const wide = linesOf(t.wide.filter((x) => x.uci.length).map(toRead)).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, san, wide, foldScore));
  return linesOf(t.fan.filter((x) => x.uci.length).map(toRead)).filter((l) => picks.has(l.moves[0]));
};
for (const id of process.argv[2].split(',')) {
  const it = items.get(id);
  const v = id.split('#')[0];
  const g = (JSON.parse(readFileSync(`/home/claude/wt-r1/data/danya-gold-r1/${v}.json`, 'utf8')).ideas as any[]).find((x) => x.idea === it.idea);
  console.log(`\n=== ${id} ${it.idea}`);
  const boards: Array<{ fen: string; san: string; tag: string }> = it.moves.map((m: any) => ({ fen: m.fenBefore, san: m.san, tag: `${m.role}:${m.san}` }));
  if (g?.fen) { const c = new Chess(g.fen); const san = (() => { try { return g.san ? new Chess(g.fen).move(g.san).san : null; } catch { return null; } })() ?? c.moves()[0]; boards.push({ fen: g.fen, san, tag: 'r1' }); }
  const seen = new Set<string>();
  for (const b of boards) {
    const fan = cands(b.fen, b.san); if (!fan || fan.length < 2) continue;
    for (const ib of innerBoards(b.fen, b.san, fan)) {
      const inner = cands(ib.fen, null); if (!inner || inner.length < 2) continue;
      const c = new Chess(b.fen); const path = ib.path.map((u) => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return `${m.color === 'b' ? '…' : ''}${m.san}`; });
      const ls = inner.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }));
      const side = c.turn() === 'w' ? 1 : -1;
      const best = [...ls].sort((x, y) => side * ((y.mate != null ? Math.sign(y.mate) * 1e5 : y.cp ?? 0) - (x.mate != null ? Math.sign(x.mate) * 1e5 : x.cp ?? 0)));
      for (const r of lineTactics({ fen: c.fen(), prior: null, priorLines: null, lines: best, tries: ls })) {
        if (r.role !== 'try' && r.role !== 'standing') continue;
        const t = renderInsideTry(path, renderLineTactic(r, it.student));
        if (!seen.has(t)) { seen.add(t); console.log(`  @${b.tag} | ${t}`); }
      }
    }
  }
}
