import {Chess} from 'chess.js'; import fs from 'fs';
const D='/home/claude/wt-r1/data/danya-build-benchmark-r7/'; const key=f=>f.split(' ').slice(0,4).join(' ');
const R=new Map(); for (const n of ['reads.jsonl','reads-extra.jsonl']) for (const l of fs.readFileSync(D+n,'utf8').split('\n')) { if(!l) continue; try{const r=JSON.parse(l);R.set(key(r.fen),r.lines);}catch{} }
for (const [fen,san] of JSON.parse(process.argv[2])) { const c=new Chess(fen); c.move(san); const ls=R.get(key(c.fen())); console.log(san, c.fen(), ls?ls.map(x=>[x.uci[0],x.cp,x.mate].join(' ')).join(' | '):'none'); }
