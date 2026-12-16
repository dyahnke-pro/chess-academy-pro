// Probe ONE try on ONE board, cheaply (no Review walk): what does the try computer say when it
// looks at this move? Reads: the bench's all-move read of the board (try-reads*.jsonl).
// usage: DANYA_FACTS_DIR=<bench> tsx scripts/danya-gold/probe-try.ts "<fen>" <san[,san]> <seat w|b> [regex]
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tryLines } from '../../src/services/tryLines';
import { renderTryLine } from '../../src/services/teachingSentence';
import { linesOf } from '../../src/test/replayGame';
import { stemKeyOf } from '../../src/utils/rotateStem';
import { DEFAULT_STUDENT_RATING } from '../../src/services/ratingBands';
const DIR = process.env.DANYA_FACTS_DIR!;
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const [fen, sans, seat, rxs] = process.argv.slice(2);
let fan: R[] | null = null;
for (const n of ['try-reads.jsonl', 'try-reads-extra.jsonl']) if (existsSync(`${DIR}/${n}`)) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l) as { fen: string; fan: R[] }; if (key(r.fen) === key(fen)) fan = r.fan; }
if (!fan) { console.log('NO READ for this board'); process.exit(1); }
const want = new Set(sans.split(',').map((s) => { const c = new Chess(fen); const m = c.move(s.replace('…', '')); return m.from + m.to + (m.promotion ?? ''); }));
const all = linesOf(fan.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
const white = new Chess(fen).turn() === 'w';
const ranked = [...all].sort((a, b) => (white ? 1 : -1) * ((b.evaluation ?? 0) - (a.evaluation ?? 0)));
// TWO PASSES. (1) The quick cut the probe always used — the top three reads plus
// the try — so the try is among the moves the computer weighs. (2) THE APP'S
// WEIGHING READ HOLDS EVERY LEGAL MOVE, and a claim about "every other move"
// (`forced-give`, `takes-all-lose`) is said only with all of them: the whole
// read is handed once more and only those claims are added from it.
// `castle-waits` reads ANOTHER move (castling) and its answer, so it needs that read too.
const EVERY_MOVE_KINDS = new Set(['forced-give', 'takes-all-lose', 'castle-waits']);
const shape = (l: (typeof ranked)[number]) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null });
const reads = [...ranked.slice(0, 3), ...ranked.slice(3).filter((l) => want.has(l.moves[0]))].map(shape);
for (const l of reads) console.log('  read', l.moves.slice(0, 8).join(' '), l.evaluation);
const rx = rxs ? new RegExp(rxs, 'i') : null;
const tries = [...tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null }),
  ...tryLines({ fen, reads: ranked.map(shape), rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => EVERY_MOVE_KINDS.has(t.claim.kind))];
for (const t of tries) {
  if (!want.has(t.uci)) continue;
  const text = renderTryLine(t, seat as 'w' | 'b', stemKeyOf(`${fen}|try|${t.key}`));
  if (text && (!rx || rx.test(text))) console.log(`[${t.claim.kind}] ${text}`);
}
