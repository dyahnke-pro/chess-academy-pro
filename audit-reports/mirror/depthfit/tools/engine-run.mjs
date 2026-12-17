// Offline measurement: Stockfish reads at depths 8..24 for each job. Checkpoints jsonl.
// usage: node engine-run.mjs <jobs.jsonl> <out.jsonl> [workers]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [,, jobsPath, outPath, W = '2'] = process.argv;
const DEPTHS = [8,10,12,14,16,18,20,22,24];
const jobs = fs.readFileSync(jobsPath,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
const done = new Set(fs.existsSync(outPath) ? fs.readFileSync(outPath,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l).key) : []);
const todo = jobs.filter(j=>!done.has(j.key));
console.log(`jobs ${jobs.length} done ${done.size} todo ${todo.length}`);
let next = 0, finished = 0; const t0 = Date.now();
function engine() {
  const p = spawn('/usr/games/stockfish'); let buf = ''; let waiter = null;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0,i); buf = buf.slice(i+1); waiter && waiter(line); } });
  const send = s => p.stdin.write(s+'\n');
  const until = (pred, onLine) => new Promise(res => { waiter = l => { onLine && onLine(l); if (pred(l)) { waiter = null; res(); } }; });
  return { p, send, until };
}
async function worker(id) {
  const e = engine();
  e.send('uci'); await e.until(l=>l==='uciok');
  e.send('setoption name Hash value 256'); e.send('setoption name Threads value 1');
  while (next < todo.length) {
    const job = todo[next++];
    const multi = job.searchmoves ? 1 : 5;
    e.send('ucinewgame'); e.send(`setoption name MultiPV value ${multi}`); e.send('isready'); await e.until(l=>l==='readyok');
    e.send(`position fen ${job.fen}`);
    const per = {};
    const onLine = l => {
      if (!l.startsWith('info ') || !l.includes(' pv ') || l.includes('bound')) return;
      const t = l.split(' ');
      const d = +t[t.indexOf('depth')+1]; const k = t.includes('multipv') ? +t[t.indexOf('multipv')+1] : 1;
      const si = t.indexOf('score'); let cp = t[si+1]==='cp' ? +t[si+2] : (+t[si+2] > 0 ? 10000 - +t[si+2] : -10000 - +t[si+2]);
      const pv = t.slice(t.indexOf('pv')+1);
      if (!DEPTHS.includes(d)) return;
      (per[d] ||= [])[k-1] = { uci: pv[0], cp, pv: pv.slice(0,8).join(' ') };
    };
    e.send(`go depth 24${job.searchmoves ? ' searchmoves '+job.searchmoves.join(' ') : ''}`);
    await e.until(l=>l.startsWith('bestmove'), onLine);
    fs.appendFileSync(outPath, JSON.stringify({ key: job.key, fen: job.fen, searchmoves: job.searchmoves||null, depths: per })+'\n');
    finished++;
    if (finished % 10 === 0) { const s=(Date.now()-t0)/1000; console.log(`${new Date().toISOString()} ${finished}/${todo.length} ${(s/finished).toFixed(1)}s/job eta ${((todo.length-finished)*s/finished/60).toFixed(0)}m`); }
  }
  e.send('quit');
}
await Promise.all(Array.from({length:+W},(_,i)=>worker(i)));
console.log('ALL DONE', finished);
