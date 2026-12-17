import fs from 'node:fs';
import { loadClaims, VIDEOS } from './claims.mjs';
const SLACK=+(process.env.SLACK||0); const D=[8,10,12,14,16,18,20,22,24]; const P='audit-reports/mirror/depthfit/';
const rd=f=>fs.existsSync(P+f)?fs.readFileSync(P+f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const R=new Map([...rd('reads-fen.jsonl'),...rd('reads-moves.jsonl')].map(r=>[r.key,r]));
const at=(r,d)=>{ for(const x of D.filter(x=>x<=d).reverse()) if(r.depths[x]?.[0]) return r.depths[x]; return null; };
const {claims}=loadClaims();
const res=[];
for(const c of claims){
  const base=R.get('P|'+c.fen); if(!base) continue;
  const need=c.tests.flatMap(t=>[t.uci,t.ua,t.ub]).filter(Boolean);
  if(need.some(u=>!R.has('S|'+c.fen+'|'+u))) continue;
  const per={}; const detail={}; const margin={};
  for(const d of D){
    const b=at(base,d)[0].cp; const mv=u=>at(R.get('S|'+c.fen+'|'+u),d)[0].cp;
    const top=Math.max(b,...need.map(mv));
    const m=Math.min(...c.tests.map(t=>{
      if(t.k==='best') return 30-(top-mv(t.uci));
      if(t.k==='bad'||t.k==='worse') return (top-mv(t.uci))-t.n;
      if(t.k==='ok') return t.n-1-(top-mv(t.uci));
      if(t.k==='cmp') return mv(t.ua)-mv(t.ub)-1;
      if(t.k==='ev'){ let v=t.uci?mv(t.uci):b; if(t.side!==c.stm) v=-v; return Math.min(v-t.lo,t.hi-v); }
    }));
    margin[d]=m; per[d]=m>=-SLACK; detail[d]={best:at(base,d)[0].uci,bestCp:b,moves:Object.fromEntries(need.map(u=>[u,mv(u)]))};
  }
  let stable=null; for(let i=D.length-1;i>=0&&per[D[i]];i--) stable=D[i];
  res.push({video:c.video,id:c.id,kind:c.kind,gist:c.gist,fen:c.fen,tests:c.tests.map(t=>({...t})),agree:per,margin,stable,detail});
}
const pct=(a,b)=>b?Math.round(1000*a/b)/10:null;
function summary(rs){
  const n=rs.length; const st=rs.filter(r=>r.stable!=null).map(r=>r.stable).sort((a,b)=>a-b);
  const agreeAt=Object.fromEntries([8,12,14,16,20,24].map(d=>[d,pct(rs.filter(r=>r.agree[d]).length,n)]));
  const rightBy=Object.fromEntries([8,10,12,14,16,18,20,22,24].map(d=>[d,pct(rs.filter(r=>r.stable!=null&&r.stable<=d).length,n)]));
  return {claims:n,agreeAt,stableBy:rightBy,neverBy24:n-st.length,neverBy24Pct:pct(n-st.length,n),
    medianStable:st.length?st[Math.floor((st.length-1)/2)]:null,meanStable:st.length?Math.round(10*st.reduce((a,b)=>a+b,0)/st.length)/10:null,
    flipFlop:rs.filter(r=>r.stable==null&&D.some(d=>r.agree[d])).length};
}
const out={slackCp:SLACK,generatedAt:new Date().toISOString(),engine:'Stockfish 16, 1 thread, 256MB hash, MultiPV 5 board read + single-move searchmoves read per named move, depths read from one iterative search to 24',
  depths:D,definitions:{agree:'every hand-written test for the claim holds at that depth',stableDepth:'shallowest depth from which the claim agrees at every deeper depth through 24',best:'named move within 30cp of the best read',bad:'named move costs at least n cp (default 100) vs best',worse:'costs at least 30cp',ok:'costs less than n',ev:'eval from the named side in [lo,hi], after the named move if given; bands level <50, slight 50-149, clear 150-299, winning >=300',cmp:'first move scores higher than second'},
  overall:summary(res),byVideo:Object.fromEntries(VIDEOS.map(v=>[v,summary(res.filter(r=>r.video===v))])),
  byKind:Object.fromEntries([...new Set(res.map(r=>r.kind))].map(k=>[k,summary(res.filter(r=>r.kind===k))])),
  byTest:Object.fromEntries(['best','bad','worse','ok','ev','cmp'].map(k=>[k,summary(res.filter(r=>r.tests.some(t=>t.k===k)))])),
  claims:res};
fs.writeFileSync(process.env.OUT||'audit-reports/mirror/depth-fit.json',JSON.stringify(out,null,1));
console.log(JSON.stringify({overall:out.overall,byVideo:out.byVideo},null,0));
for(const [k,s] of Object.entries(out.byKind)) console.log(k,s.claims,'mean',s.meanStable,'med',s.medianStable,'never',s.neverBy24Pct,'stable<=16',s.stableBy[16]);
for(const [k,s] of Object.entries(out.byTest)) console.log('test',k,s.claims,'mean',s.meanStable,'never',s.neverBy24Pct);
