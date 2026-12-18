// REAL-GAME WHY MOMENTS (step 1 of the why wiring): reads David's own games
// (data/sources/knight_mare_01-chesscom, gitignored) with one small Stockfish
// process, and writes the student's decision and correction moments with
// their engine lines. Output: audit-reports/why-real.reads.json (gitignored).
// usage: node scripts/why-real/real-reads.mjs <games-dir> <maxMoments> [depth]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { Chess } from 'chess.js';

const [dir, maxArg, depthArg] = process.argv.slice(2);
const MAX = Number(maxArg ?? 160); const DEPTH = Number(depthArg ?? 12);
const ME = 'knight_mare_01';
const sf = spawn('/usr/games/stockfish');
let buf = ''; let waiter = null;
sf.stdout.on('data', (d) => { buf += d; if (waiter) waiter(); });
const send = (s) => sf.stdin.write(s + '\n');
async function until(re) { for (;;) { const m = buf.match(re); if (m) { const out = buf; buf = ''; return out; } await new Promise((r) => { waiter = r; }); waiter = null; } }
send('uci'); await until(/uciok/); send('setoption name Threads value 1'); send('setoption name Hash value 32'); send('setoption name UCI_ShowWDL value true'); send('isready'); await until(/readyok/);

function parse(out, mp) {
  const lines = new Map();
  for (const l of out.split('\n')) {
    if (!l.startsWith('info') || !l.includes(' pv ')) continue;
    const d = Number(l.match(/ depth (\d+)/)?.[1]); const k = Number(l.match(/ multipv (\d+)/)?.[1] ?? 1);
    const cp = l.match(/score cp (-?\d+)/); const mt = l.match(/score mate (-?\d+)/); const wd = l.match(/ wdl (\d+) (\d+) (\d+)/);
    const pv = l.split(' pv ')[1].trim().split(/\s+/);
    lines.set(k, { d, cp: cp ? Number(cp[1]) : null, mate: mt ? Number(mt[1]) : null, wdl: wd ? [Number(wd[1]), Number(wd[2]), Number(wd[3])] : null, pv });
  }
  return [...lines.entries()].sort((a, b) => a[0] - b[0]).slice(0, mp).map(([, v]) => v);
}
// Stockfish scores are side-to-move; turn into White's view.
// WDL turned to White's view too: { win, draw, loss } per mille.
const white = (fen, l) => { const s = fen.split(' ')[1] === 'w' ? 1 : -1; const w = l.wdl ? (s === 1 ? l.wdl : [l.wdl[2], l.wdl[1], l.wdl[0]]) : null; return { evaluation: l.cp === null ? (Math.sign(l.mate) * 2000) * s : l.cp * s, mate: l.mate === null ? null : l.mate * s, wdl: w ? { win: w[0], draw: w[1], loss: w[2] } : null, moves: l.pv.slice(0, 10) }; };
async function search(fen, mp, only) {
  send(`setoption name MultiPV value ${mp}`); send(`position fen ${fen}`);
  send(`go depth ${DEPTH}${only ? ` searchmoves ${only}` : ''}`);
  const out = await until(/bestmove/); return parse(out, mp).map((l) => white(fen, l));
}

// RESUME: the moments already read are kept (their WDL backfilled where the
// first run had none), and their games are skipped.
const OUT = 'audit-reports/why-real.reads.json';
let moments = []; let games = 0;
try { const prev = JSON.parse(readFileSync(OUT, 'utf8')); moments = prev.moments; games = prev.games; } catch { /* fresh */ }
const done = new Set(moments.map((m) => m.game));
for (const m of moments) {
  if (m.lines[0] && m.lines[0].wdl === undefined) { const t = await search(m.fen, 1, m.lines[0].moves[0]); m.lines[0].wdl = t[0]?.wdl ?? null; }
}
// THEIR LAST MOVE (round 5): moments read before it was kept get it from
// the game itself — no engine needed.
if (moments.some((m) => m.prior === undefined)) {
  const byUrl = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) for (const row of readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean)) { const g = JSON.parse(row); if (g.url && g.pgn) byUrl.set(g.url, g.pgn); }
  for (const m of moments) {
    if (m.prior !== undefined) continue;
    const c = new Chess(); try { c.loadPgn(byUrl.get(m.game) ?? ''); } catch { m.prior = null; continue; }
    const h = c.history({ verbose: true }); const p = h[m.ply - 1];
    m.prior = p && h[m.ply]?.before === m.fen ? { fenBefore: p.before, san: p.san } : null;
  }
}
writeFileSync(OUT, JSON.stringify({ depth: DEPTH, games, moments }, null, 1));
process.stderr.write(`resumed ${moments.length} moments from ${done.size} games (WDL backfilled)\n`);
const files = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort().reverse();
outer: for (const f of files) {
  for (const row of readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean)) {
    const g = JSON.parse(row); if (!g.pgn || g.rules && g.rules !== 'chess' || done.has(g.url)) continue;
    const c = new Chess(); try { c.loadPgn(g.pgn); } catch { continue; }
    const hist = c.history({ verbose: true });
    const seat = (g.pgn.match(/\[White "([^"]+)"/)?.[1] ?? '').toLowerCase() === ME ? 'w' : 'b';
    const elo = Number(g.pgn.match(seat === 'w' ? /\[WhiteElo "(\d+)"/ : /\[BlackElo "(\d+)"/)?.[1] ?? 1200);
    games += 1; let taken = 0;
    for (let i = 0; i < hist.length; i += 1) {
      const m = hist[i]; if (m.color !== seat || i < 6) continue;
      const fen = m.before;
      const top = await search(fen, 4);
      if (top.length === 0) continue;
      const sign = seat === 'w' ? 1 : -1;
      const uci = m.from + m.to + (m.promotion ?? '');
      const best = top[0]; const bestCp = best.evaluation * sign;
      if (Math.abs(bestCp) > 600) continue; // decided: no lesson
      let own = top.find((l) => l.moves[0] === uci);
      if (!own) own = (await search(fen, 1, uci))[0];
      if (!own) continue;
      const cost = bestCp - own.evaluation * sign;
      const gap = top[1] ? bestCp - top[1].evaluation * sign : 0;
      let kind = null;
      if (best.moves[0] === uci && gap >= 60) kind = 'decision';
      else if (best.moves[0] !== uci && cost >= 50) kind = 'correction';
      if (!kind) continue;
      moments.push({ game: g.url, ply: i, seat, elo, fen, prior: i > 0 ? { fenBefore: hist[i - 1].before, san: hist[i - 1].san } : null, played: m.san, playedUci: uci, cost, gap, kind, lines: top, own });
      taken += 1;
      if (moments.length >= MAX) break outer;
    }
    process.stderr.write(`game ${games} moments ${moments.length}\n`);
    writeFileSync(OUT, JSON.stringify({ depth: DEPTH, games, moments }, null, 1));
  }
}
writeFileSync(OUT, JSON.stringify({ depth: DEPTH, games, moments }, null, 1));
send('quit');
console.log(`games ${games} moments ${moments.length} (${moments.filter((m) => m.kind === 'decision').length} decisions)`);
