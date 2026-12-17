// Parse the hand-written tests into claims; resolve SAN -> UCI on each claim's own board.
import fs from 'node:fs';
import { Chess } from 'chess.js';
export const VIDEOS=['FRuDd_oXz4','6si_sctYAS0','1671V8LrEwk','26ZXZEiudhA','358seoKegqA','PmStO-m1Eu4'];
const M='audit-reports/mirror/';
export function loadClaims(){
  const out=[]; const errors=[];
  for(const v of VIDEOS){
    const recs=new Map(JSON.parse(fs.readFileSync(M+'map--'+v+'.json')).records.map(r=>[String(r.id),r]));
    for(const line of fs.readFileSync(M+'depthfit/tests/'+v+'.txt','utf8').split('\n')){
      if(!line.trim()||line.startsWith('#')) continue;
      const [id,spec]=line.split('|'); const r=recs.get(id); const fen=r.board.fen;
      const uci=san=>{ try{ const c=new Chess(fen); const m=c.move(san); return m.from+m.to+(m.promotion||''); }catch{ errors.push(`${v}#${id} illegal ${san}`); return null; } };
      const tests=spec.split(';').map(s=>{
        const t=s.trim().split(/\s+/); const k=t[0];
        if(k==='best') return {k,move:t[1],uci:uci(t[1])};
        if(k==='bad') return {k,move:t[1],uci:uci(t[1]),n:+(t[2]||100)};
        if(k==='worse') return {k,move:t[1],uci:uci(t[1]),n:30};
        if(k==='ok') return {k,move:t[1],uci:uci(t[1]),n:+(t[2]||100)};
        if(k==='cmp') return {k,a:t[1],b:t[2],ua:uci(t[1]),ub:uci(t[2])};
        if(k==='ev'){ const f=x=>x==='inf'?Infinity:x==='-inf'?-Infinity:+x; return {k,side:t[1],lo:f(t[2]),hi:f(t[3]),move:t[4]||null,uci:t[4]?uci(t[4]):null}; }
        errors.push(`${v}#${id} bad test ${s}`); return null; });
      out.push({video:v,id:+id,kind:r.kind,gist:r.gist,fen,stm:fen.split(' ')[1],tests});
    }
  }
  return {claims:out,errors};
}
if(process.argv[2]==='jobs'){
  const {claims,errors}=loadClaims(); console.log('claims',claims.length,'errors',errors);
  const seen=new Set(); const jobs=[];
  for(const c of claims) for(const t of c.tests){ for(const u of [t?.uci,t?.ua,t?.ub]) if(u){ const key='S|'+c.fen+'|'+u; if(!seen.has(key)){seen.add(key); jobs.push({key,fen:c.fen,searchmoves:[u]});} } }
  fs.writeFileSync(process.argv[3], jobs.map(j=>JSON.stringify(j)).join('\n')+'\n'); console.log('move jobs',jobs.length);
}
