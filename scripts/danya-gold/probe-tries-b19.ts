// Probe (Builder b19 r4): only the try computer (tryLines) on each idea's pairs — the board before
// (the weighed candidates), the board after (the engine's lines there) and the inner try boards —
// as factsOn hands it, from the bench reads. Args: <id,id,...> [regex]
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tryLines } from '../../src/services/tryLines';
import { renderTryLine } from '../../src/services/teachingSentence';
import { weighCandidateUcis, innerBoards } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
import { stemKeyOf } from '../../src/utils/rotateStem';
import { DEFAULT_STUDENT_RATING } from '../../src/services/ratingBands';
const DIR = process.env.DANYA_FACTS_DIR ?? '/home/claude/wt-r1/data/danya-build-benchmark-r7';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: R) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const READS = new Map<string, R[]>(); const TRIES = new Map<string, { wide: R[]; fan: R[] }>();
for (const n of ['reads.jsonl', 'reads-extra.jsonl']) if (existsSync(`${DIR}/${n}`)) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); READS.set(key(r.fen), r.lines.filter((x: R) => x.uci.length)); } catch { /* */ } }
for (const n of ['try-reads.jsonl', 'try-reads-extra.jsonl']) if (existsSync(`${DIR}/${n}`)) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); TRIES.set(key(r.fen), r); } catch { /* */ } }
function candidates(fen: string, san: string | null) {
  const t = TRIES.get(key(fen)); if (!t) return undefined;
  const wide = linesOf(t.wide.filter((x) => x.uci.length).map(toRead)).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, san, wide, foldScore));
  const fan = linesOf(t.fan.filter((x) => x.uci.length).map(toRead)).filter((l) => picks.has(l.moves[0]));
  return fan.length >= 2 ? fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
}
const jobs = JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r7.json', 'utf8')) as Array<{ id: string; idea: string; pairs: [string, string][] }>;
const seats = JSON.parse(readFileSync(`${DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const ids = process.argv[2].split(',');
const rx = process.argv[3] ? new RegExp(process.argv[3], 'i') : null;
const say = (fen: string, reads: any, played: string | null, st: 'w' | 'b', tag: string): void => {
  if (!reads) return;
  for (const t of tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played })) {
    const text = renderTryLine(t, st, stemKeyOf(`${fen}|try|${t.key}`));
    if (text && (!rx || rx.test(text))) console.log(`   ${tag} [${t.key}] :: ${text}`);
  }
};
for (const j of jobs) {
  if (!ids.includes(j.id)) continue;
  const st = seats[j.id.split('#')[0]];
  console.log(`\n${j.id}: ${j.idea}`);
  for (const [fen, san] of j.pairs) {
    console.log(`  ${san} @ ${fen}`);
    const w = candidates(fen, san);
    say(fen, w, san, st, 'before');
    try {
      const c = new Chess(fen); c.move(san);
      const a = READS.get(key(c.fen()));
      if (a && a.length >= 2) say(c.fen(), linesOf(a.map(toRead)).map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })), null, st, 'after');
    } catch { /* */ }
    if (w && process.env.INNER) for (const b of innerBoards(fen, san, w)) say(b.fen, candidates(b.fen, null), null, st, `inner ${b.path.join(' ')}`);
  }
}
