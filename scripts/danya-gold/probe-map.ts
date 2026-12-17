// Probe every mapped idea that names a move nobody played (a try, or a move inside a line): what does
// the try computer say when it looks at THAT move on THAT board? One process, cached to a file.
// usage: DANYA_FACTS_DIR=<bench> DANYA_RAW_FIRING=1 tsx scripts/danya-gold/probe-map.ts <map.json> <out.jsonl> [seat]
import './second-reads-load';
import { readFileSync, existsSync, writeFileSync, appendFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tryLines } from '../../src/services/tryLines';
import { renderTryLine } from '../../src/services/teachingSentence';
import { linesOf } from '../../src/test/replayGame';
import { stemKeyOf } from '../../src/utils/rotateStem';
import { DEFAULT_STUDENT_RATING } from '../../src/services/ratingBands';
const DIR = process.env.DANYA_FACTS_DIR!;
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type R = { uci: string[]; cp: number | null; mate: number | null };
const FAN = new Map<string, R[]>();
for (const n of ['try-reads.jsonl', 'try-reads-extra.jsonl']) if (existsSync(`${DIR}/${n}`)) for (const l of readFileSync(`${DIR}/${n}`, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l) as { fen: string; fan: R[] }; FAN.set(key(r.fen), r.fan); }
const [mapPath, out, seatArg] = process.argv.slice(2);
const seat = (seatArg ?? 'w') as 'w' | 'b';
const raw = JSON.parse(readFileSync(mapPath, 'utf8'));
const recs = (Array.isArray(raw) ? raw : raw.records ?? Object.values(raw)) as Array<{ id: number; status: string; board?: { kind: string; fen: string; move?: string; moveIsGameMove?: boolean; line?: string[] } }>;
writeFileSync(out, '');
for (const r of recs) {
  const B = r.board;
  if (r.status !== 'mapped' || !B?.move || B.moveIsGameMove) continue;
  const fan = FAN.get(key(B.fen));
  let uci = ''; try { const m = new Chess(B.fen).move(B.move.replace('…', '')); uci = m.from + m.to + (m.promotion ?? ''); } catch { /* */ }
  if (!fan || !uci) { appendFileSync(out, JSON.stringify({ id: r.id, move: B.move, line: B.line ?? [], err: !fan ? 'no read' : 'move not legal', said: [] }) + '\n'); continue; }
  const all = linesOf(fan.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
  const white = new Chess(B.fen).turn() === 'w';
  const ranked = [...all].sort((a, b) => (white ? 1 : -1) * ((b.evaluation ?? 0) - (a.evaluation ?? 0)));
  // TWO PASSES. (1) The quick cut — the top three reads plus the try — so the try
  // is among the moves the computer weighs. (2) THE APP'S WEIGHING READ HOLDS
  // EVERY LEGAL MOVE, and a claim about "every other move" (`forced-give`,
  // `takes-all-lose`) is said only with all of them: the whole read is handed
  // once more and only those claims are added from it.
  const shape = (l: (typeof ranked)[number]) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null });
  const reads = [...ranked.slice(0, 3), ...ranked.slice(3).filter((l) => l.moves[0] === uci)].map(shape);
  let said: Array<{ kind: string; text: string }> = []; let err: string | null = null;
  try {
    said = [...tryLines({ fen: B.fen, reads, rating: DEFAULT_STUDENT_RATING, played: null }),
      ...tryLines({ fen: B.fen, reads: ranked.map(shape), rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.claim.kind === 'forced-give' || t.claim.kind === 'takes-all-lose' || t.claim.kind === 'castle-waits')].filter((t) => t.uci === uci)
      .map((t) => ({ kind: t.claim.kind, text: renderTryLine(t, seat, stemKeyOf(`${B.fen}|try|${t.key}`)) })).filter((x) => x.text);
  } catch (e) { err = String(e).slice(0, 160); }
  appendFileSync(out, JSON.stringify({ id: r.id, move: B.move, line: B.line ?? [], rank: ranked.findIndex((l) => l.moves[0] === uci) + 1, of: ranked.length, err, said }) + '\n');
}
console.log('DONE');
