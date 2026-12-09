// The inner boards (innerBoards) of the weighed tries on the r7 pairs of the
// given work packet: a JSON list of FENs with no try read yet, for
// extra-reads.py tries. Args: <jobs.json> <work.json> <out.json>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { weighCandidateUcis, innerBoards } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const DIR = process.env.DANYA_FACTS_DIR ?? '/home/claude/wt-r1/data/danya-build-benchmark-r7';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: R) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const tries = new Map<string, { wide: R[]; fan: R[] }>();
for (const n of ['try-reads.jsonl', 'try-reads-extra.jsonl']) {
  if (!existsSync(`${DIR}/${n}`)) continue;
  for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
}
const jobs = new Map((JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id: string; pairs: [string, string][] }>).map((j) => [j.id, j]));
const ids = (JSON.parse(readFileSync(process.argv[3], 'utf8')) as Array<{ id: string }>).map((x) => x.id);
const out = new Set<string>();
for (const id of ids) for (const [fen, san] of jobs.get(id)?.pairs ?? []) {
  const t = tries.get(key(fen));
  if (!t) continue;
  const wide = linesOf(t.wide.filter((x) => x.uci.length).map(toRead)).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, san, wide, foldScore));
  const fan = linesOf(t.fan.filter((x) => x.uci.length).map(toRead)).filter((l) => picks.has(l.moves[0]));
  if (fan.length < 2) continue;
  for (const ib of innerBoards(fen, san, fan)) if (!tries.has(key(ib.fen))) out.add(ib.fen);
}
writeFileSync(process.argv[4], JSON.stringify([...out]));
console.log(out.size, 'inner boards');
