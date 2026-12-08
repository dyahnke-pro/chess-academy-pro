// The inner boards (innerBoards) of the weighed tries on the given ideas'
// boards (their moves' boards and the r1 board): prints one FEN per line for
// reads-r1-b3.py to read. Boards with no try read yet are printed with "#".
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { weighCandidateUcis, innerBoards } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: R) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const tries = new Map<string, { wide: R[]; fan: R[] }>();
for (const l of readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
const items = new Map((JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]).map((i) => [i.id, i]));
const out = new Set<string>();
for (const id of process.argv[2].split(',')) {
  const it = items.get(id);
  const v = id.split('#')[0];
  const g = (JSON.parse(readFileSync(`/home/claude/wt-r1/data/danya-gold-r1/${v}.json`, 'utf8')).ideas as any[]).find((x) => x.idea === it.idea);
  const boards: Array<{ fen: string; san: string }> = it.moves.map((m: any) => ({ fen: m.fenBefore, san: m.san }));
  if (g?.fen) { const c = new Chess(g.fen); const san = (() => { try { return g.san ? new Chess(g.fen).move(g.san).san : null; } catch { return null; } })() ?? c.moves()[0]; boards.push({ fen: g.fen, san }); }
  for (const b of boards) {
    const t = tries.get(key(b.fen));
    if (!t) { out.add(`#${b.fen}`); continue; }
    const wide = linesOf(t.wide.filter((x) => x.uci.length).map(toRead)).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
    const picks = new Set(weighCandidateUcis(b.fen, b.san, wide, foldScore));
    const fan = linesOf(t.fan.filter((x) => x.uci.length).map(toRead)).filter((l) => picks.has(l.moves[0]));
    if (fan.length < 2) continue;
    for (const ib of innerBoards(b.fen, b.san, fan)) if (!tries.has(key(ib.fen))) out.add(ib.fen);
  }
}
console.log([...out].join('\n'));
