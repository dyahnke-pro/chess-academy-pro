import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { settledCountFen } from '../../src/services/evalWords';
const [walk, bench] = process.argv.slice(2);
const reads = new Map<string, any>();
for (const f of ['reads.jsonl','reads-extra.jsonl']) { try { for (const l of readFileSync(`${bench}/${f}`,'utf8').split('\n')) { if(!l) continue; const r=JSON.parse(l); reads.set(r.fen.split(' ').slice(0,4).join(' '), r); } } catch {} }
const hit: number[] = [];
for (const l of readFileSync(walk,'utf8').split('\n')) { if(!l) continue; const r=JSON.parse(l);
  const txt = [...(r.all??[])].filter((x:any)=>x.computer==='evalWords' && / up[.:]/.test(x.text)).map((x:any)=>x.text);
  if (!txt.length) continue;
  const c = new Chess(r.fen); c.move(r.san); const fa=c.fen();
  const rd = reads.get(fa.split(' ').slice(0,4).join(' ')); if(!rd) { console.log('noread', r.ply); continue; }
  const t=rd.lines[0]; if (settledCountFen(fa,{evaluation:t.cp,mate:t.mate,moves:t.uci})!==fa) { hit.push(r.ply); console.log(r.ply, txt[0]); }
}
console.log('PLIES', hit.join(','));
