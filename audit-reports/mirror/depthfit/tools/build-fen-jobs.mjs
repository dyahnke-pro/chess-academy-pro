import fs from 'node:fs';
const V=['FRuDd_oXz4','6si_sctYAS0','1671V8LrEwk','26ZXZEiudhA','358seoKegqA','PmStO-m1Eu4'];
const K=new Set(['evaluation','decision-weight','why-not-move','tactic-found','tactic-missed','threat-made','threat-answered','move-purpose']);
const M='audit-reports/mirror/'; const seen=new Set(); const out=[];
for(const v of V){const m=JSON.parse(fs.readFileSync(M+'map--'+v+'.json'));const o=JSON.parse(fs.readFileSync(M+'opinion-'+v+'.json'));
 for(const r of m.records){ if(r.status==='set-aside'||!K.has(r.kind)||!r.board?.fen) continue; const c=o[r.id]?.class??o[r.id]; if(c==='opinion') continue;
  const f=r.board.fen; if(seen.has(f)) continue; seen.add(f); out.push({key:'P|'+f,fen:f}); }}
fs.writeFileSync(process.argv[2], out.map(j=>JSON.stringify(j)).join('\n')+'\n'); console.log(out.length);
