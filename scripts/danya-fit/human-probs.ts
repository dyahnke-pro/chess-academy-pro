// The app's human-move model probability (src/services/humanMove.ts) for every
// legal move on each board where he discusses a try (try-rows2.json). One
// Stockfish, MultiPV = all legal moves, depth 10 (the depth the model was
// fitted on: scripts/meter/all-moves-reads.mjs). One line per board, resumable.
//   tsx scripts/danya-fit/human-probs.ts <try-rows2.json> <out.jsonl> [depth=10]
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { humanMoveProbabilities } from '../../src/services/humanMove';
const [ROWS, OUT, DEPTH = '10'] = process.argv.slice(2);
const HELD = new Set(['KNwKz9Ssi8c', 'Y-a6cV08zDM', 'lLkqjBOGgek']);
const rows = JSON.parse(readFileSync(ROWS, 'utf8')) as Array<{ v: string; k: string; hasTry: number }>;
const boards = [...new Set(rows.filter((r) => r.hasTry && !HELD.has(r.v)).map((r) => r.k))];
const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).k as string) : []);
const sf = spawn('/usr/games/stockfish');
let buf = ''; const waiters: Array<(l: string) => void> = [];
sf.stdout.on('data', (d) => { buf += d.toString(); let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); for (const w of [...waiters]) w(line); } });
const send = (c: string): void => { sf.stdin.write(`${c}\n`); };
const until = (pred: (l: string) => boolean): Promise<string[]> => new Promise((res) => { const lines: string[] = []; const w = (l: string): void => { lines.push(l); if (pred(l)) { waiters.splice(waiters.indexOf(w), 1); res(lines); } }; waiters.push(w); });
send('uci'); await until((l) => l === 'uciok');
send('setoption name Threads value 1'); send('setoption name Hash value 32'); send('isready'); await until((l) => l === 'readyok');
const RATINGS = [1200, 1500, 1800, 2100];
let n = 0; const t0 = Date.now();
for (const k of boards) {
  if (done.has(k)) continue;
  const fen = `${k} 0 1`;
  let legal = 0;
  try { legal = new Chess(fen).moves().length; } catch { continue; }
  if (!legal) continue;
  send(`setoption name MultiPV value ${legal}`); send(`position fen ${fen}`); send(`go depth ${DEPTH}`);
  const lines = await until((l) => l.startsWith('bestmove'));
  const by = new Map<number, [string, number]>();
  for (const l of lines) {
    if (!l.startsWith('info ') || /\b(lowerbound|upperbound)\b/.test(l)) continue;
    const mpv = /\bmultipv (\d+)/.exec(l); const s = /score (cp|mate) (-?\d+)/.exec(l); const p = / pv (\S+)/.exec(l);
    if (!mpv || !s || !p) continue;
    const v = Number(s[2]);
    by.set(Number(mpv[1]), [p[1], s[1] === 'cp' ? v : Math.sign(v || 1) * (2000 + (100 - Math.min(99, Math.abs(v))))]);
  }
  const scored = [...by.values()].map(([uci, cp]) => ({ uci, cp }));
  const probs: Record<string, Record<string, number>> = {};
  for (const r of RATINGS) for (const x of humanMoveProbabilities(fen, scored, r)) (probs[x.uci] ??= {})[r] = Math.round(x.p * 1e4) / 1e4;
  appendFileSync(OUT, `${JSON.stringify({ k, legal, cands: scored, probs })}\n`);
  n += 1; if (n % 25 === 0) console.log(`${n} boards, ${Math.round((Date.now() - t0) / 1000)}s`);
}
console.log('done', n); send('quit'); process.exit(0);
