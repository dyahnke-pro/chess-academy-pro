// Probe (why-review): every try verdict on the bench boards, with the sibling facts of the same try.
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, type EngineRead } from '../../src/test/replayGame';
import { weighCandidateUcis } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { tryLines } from '../../src/services/tryLines';
import { refutationOf } from '../../src/services/weighedMoves';
import { renderTryLine } from '../../src/services/teachingSentence';
const DIR = process.env.DANYA_FACTS_DIR ?? 'data/danya-build-benchmark-r1';
const LIMIT = Number(process.env.LIMIT ?? 200);
const BANDS = new Set((process.env.BANDS ?? 'bad,worse').split(','));
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: Raw): EngineRead => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
let n = 0; let boards = 0;
const out: unknown[] = [];
for (const name of ['try-reads.jsonl', 'try-reads-extra.jsonl']) {
  if (!existsSync(`${DIR}/${name}`)) continue;
  for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
    if (!l || n >= LIMIT) continue;
    let r: { fen: string; wide: Raw[]; fan: Raw[] };
    try { r = JSON.parse(l); } catch { continue; }
    const wide = linesOf(r.wide.filter((x) => x.uci.length).map(toRead)).map((x) => ({ uci: x.moves[0], evaluation: x.evaluation, mate: x.mate }));
    const picks = new Set(weighCandidateUcis(r.fen, null, wide, foldScore));
    const fan = linesOf(r.fan.filter((x) => x.uci.length).map(toRead)).filter((x) => picks.has(x.moves[0]));
    if (fan.length < 2) continue;
    const reads = fan.map((x) => ({ evaluation: x.evaluation, mate: x.mate, moves: x.moves, earlier: null }));
    boards += 1;
    const student = new Chess(r.fen).turn();
    let all;
    try { all = tryLines({ fen: r.fen, reads, rating: 1500, played: null }); } catch (e) { console.error('ERR', r.fen, String(e)); continue; }
    for (const t of all) {
      if (t.claim.kind !== 'verdict' || !BANDS.has(t.claim.band)) continue;
      n += 1;
      const sib = all.filter((x) => x.uci === t.uci && x !== t).map((x) => `${x.claim.kind}: ${renderTryLine(x, student, 0)}`);
      let because: string | null = null; try { because = refutationOf({ fen: r.fen, uci: t.uci, student, reads, priorMove: null, rating: null })?.because ?? null; } catch { because = 'ERR'; }
      out.push({ because, kinds: all.filter((x) => x.uci === t.uci && x !== t).map((x) => x.claim.kind + (x.claim.kind === 'wins' ? (x.claim.gainer === t.mover ? ':mover' : ':other') + (x.claim.back ? ':back' : '') : '')), fen: r.fen, try: t.name, band: t.claim.band, cost: t.costCp, said: renderTryLine(t, student, 0), line: reads.find((x) => x.moves[0] === t.uci)?.moves.join(' '), sib });
    }
  }
}
console.log(JSON.stringify({ boards, n }));
for (const o of out) console.log(JSON.stringify(o));
