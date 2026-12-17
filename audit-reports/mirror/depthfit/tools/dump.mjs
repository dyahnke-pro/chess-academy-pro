import fs from 'node:fs';
const v=process.argv[2];
const K=new Set(['evaluation','decision-weight','why-not-move','tactic-found','tactic-missed','threat-made','threat-answered','move-purpose']);
const M='audit-reports/mirror/';const m=JSON.parse(fs.readFileSync(M+'map--'+v+'.json'));const o=JSON.parse(fs.readFileSync(M+'opinion-'+v+'.json'));
for(const r of m.records){ if(r.status==='set-aside'||!K.has(r.kind)||!r.board?.fen) continue; const c=o[r.id]?.class??o[r.id]; if(c==='opinion') continue;
 const b=r.board; console.log(`${r.id}|${r.kind}|${b.fen.split(' ').slice(0,2).join(' ')}|${b.move||''}|${(b.then||[]).join(' ')}|${r.gist}`);}
