// The tactic in each try on the r1 (re-pinned) gold boards of the row-5/8
// ideas: "app" = a move the app's weighing read picks, "all" = any legal.
import { readFileSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { lineTactics, newXrays } from '../../src/services/lineTactics';
import { renderLineTactic, renderXray } from '../../src/services/teachingSentence';
import { weighCandidateUcis } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const reads = new Map<string, R[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const tries = new Map<string, { wide: R[]; fan: R[] }>();
for (const l of readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
const DIR = process.env.R1 ?? '/home/claude/wt-r1/data/danya-gold-r1';
const items = (JSON.parse(readFileSync('data/danya-build-benchmark/items.json', 'utf8')) as any[]);
const byId = new Map(items.map((i) => [i.id, i]));
for (const id of process.argv[2].split(',')) {
  const [v] = id.split('#');
  const old = byId.get(id);
  const g = (JSON.parse(readFileSync(`${DIR}/${v}.json`, 'utf8')).ideas as any[]).find((x) => x.idea === old.idea);
  console.log(`\n=== ${id} ${old.idea}\n    ${g?.fen}`);
  if (!g?.fen) continue;
  const fen = g.fen;
  const t = tries.get(key(fen));
  const before = (reads.get(key(fen)) ?? []).map((l) => ({ moves: l.uci, cp: l.cp, mate: l.mate }));
  if (!t || !before.length) { console.log('  (no read)'); continue; }
  const c = new Chess(fen);
  const played = g.san && (() => { try { return new Chess(fen).move(g.san).san; } catch { return null; } })() || c.moves()[0];
  const wide = linesOf(t.wide.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, played, wide, foldScore));
  for (const x of newXrays(fen, null)) console.log(`  xray | ${renderXray(x, old.student)}`);
  for (const r of lineTactics({ fen, prior: null, priorLines: null, lines: before, tries: t.fan.filter((x) => x.uci.length).map((x) => ({ moves: x.uci, cp: x.cp, mate: x.mate })) })) {
    console.log(`  ${r.role === 'try' ? (picks.has(r.tryFirst ?? '') ? 'app' : 'all') : r.role} | ${renderLineTactic(r, old.student)}`);
  }
}
