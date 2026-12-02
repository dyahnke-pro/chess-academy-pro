// EVERY LEGAL MOVE'S WORTH, at every position of a bench game (2026-12-02).
//
// WHY IT EXISTS. The review walk reaches the moves a player WEIGHS through
// `MoveAnnotation.weighed` — one engine read per candidate the human model
// picks (`candidateMoves`), which is how Review can say which tempting move
// fails. The bench walk had been filling that field with the engine's own
// MultiPV 5, where every move is already good, so the tempting-but-bad human
// candidates were simply absent: the conversion habit found nothing to warn
// against on a board where he himself was tempted by a thematic rook move.
//
// One read per position with MultiPV set to every legal move, so the test can
// pick whichever candidates the human model names and always has an eval for
// them. Resumable: written position by position, a killed run loses one.
//
//   node scripts/bench/game-all-moves.mjs <game.json> <out.jsonl> [depth=14]
//
// Writes one line per ply: { ply, fen, cands: [[uci, cp]] }, cp from the
// MOVER's view with a mate folded to ±(2000 + plies to mate).
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const [GAME, OUT, DEPTH = '14'] = process.argv.slice(2);
if (!GAME || !OUT) { console.error('usage: game-all-moves.mjs <game.json> <out.jsonl> [depth]'); process.exit(1); }
const ENGINE = existsSync('/usr/games/stockfish') ? '/usr/games/stockfish' : 'stockfish';
const done = new Set(existsSync(OUT)
  ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).ply)
  : []);
const plies = JSON.parse(readFileSync(GAME, 'utf8')).plies;

const sf = spawn(ENGINE);
let buf = '';
const waiters = [];
sf.stdout.on('data', (d) => {
  buf += d.toString();
  let k;
  while ((k = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, k).trim();
    buf = buf.slice(k + 1);
    for (const w of [...waiters]) if (w.test(line)) { waiters.splice(waiters.indexOf(w), 1); w.done(line); }
    if (line.startsWith('info ')) lines.push(line);
  }
});
let lines = [];
const send = (s) => sf.stdin.write(`${s}\n`);
const wait = (test) => new Promise((done) => waiters.push({ test, done }));

send('uci');
await wait((l) => l === 'uciok');
send('setoption name Threads value 2');

for (const p of plies) {
  if (done.has(p.ply)) continue;
  const legal = new Chess(p.fenBefore).moves({ verbose: true }).length;
  if (legal === 0) continue;
  send(`setoption name MultiPV value ${legal}`);
  send(`position fen ${p.fenBefore}`);
  lines = [];
  send(`go depth ${DEPTH}`);
  await wait((l) => l.startsWith('bestmove'));
  // The LAST info line per multipv index at the deepest depth reached.
  const best = new Map();
  for (const l of lines) {
    const d = Number(/ depth (\d+)/.exec(l)?.[1] ?? 0);
    const pv = Number(/ multipv (\d+)/.exec(l)?.[1] ?? 0);
    const uci = / pv ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(l)?.[1];
    const cp = /score cp (-?\d+)/.exec(l);
    const mate = /score mate (-?\d+)/.exec(l);
    if (!pv || !uci || (!cp && !mate)) continue;
    const score = mate
      ? (Number(mate[1]) > 0 ? 2000 + (100 - Math.abs(Number(mate[1]))) : -(2000 + (100 - Math.abs(Number(mate[1])))))
      : Number(cp[1]);
    const prev = best.get(pv);
    if (!prev || d >= prev.d) best.set(pv, { d, uci, score });
  }
  const cands = [...best.values()].sort((a, b) => b.score - a.score).map((x) => [x.uci, x.score]);
  appendFileSync(OUT, `${JSON.stringify({ ply: p.ply, fen: p.fenBefore, cands })}\n`);
  console.log(`ply ${p.ply} — ${cands.length} moves, best ${cands[0]?.[0]} ${cands[0]?.[1]}`);
}
sf.kill();
