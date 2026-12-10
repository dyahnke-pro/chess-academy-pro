// For each id: the row's claim, then every line the Review composer kept
// on its board (to re-word a row to what is said, or find what crowds it).
import { readFileSync, readdirSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const ids = new Set(readFileSync(process.argv[2], 'utf8').split(/\s+/).filter(Boolean));
for (const f of readdirSync('scripts/danya-gold').filter((x) => /^fires-b1.*\.json$/.test(x))) {
  let rows: any[] = [];
  try { rows = JSON.parse(readFileSync(`scripts/danya-gold/${f}`, 'utf8')); } catch { continue; }
  for (const r of rows) {
    if (!ids.has(r.id) || r.status) continue;
    const sp = { live: [] as any[], review: [] as any[] };
    const all = factsOn(r.readFen ?? r.fen, r.san, r.student, { spoken: sp, video: r.video } as any) as any;
    console.log(`=== ${r.id} ${r.san} [${r.computer}] ${r.claim}`);
    for (const x of (all?.facts ?? all ?? [])) if (x.computer === r.computer) console.log('  ALL', x.text);
    for (const x of sp.review) console.log('  REV', x.computer, '|', x.text);
  }
}
