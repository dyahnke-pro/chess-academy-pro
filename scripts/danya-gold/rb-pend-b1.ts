// Dumped pairs for the given ids: the Review lines of the named computers.
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [dump, idsFile, comps] = process.argv.slice(2);
const ids = new Set(readFileSync(idsFile, 'utf8').split(/\s+/).filter(Boolean));
const want = new Set(comps.split(','));
for (const l of readFileSync(dump, 'utf8').split('\n')) {
  if (!l) continue;
  let d: any; try { d = JSON.parse(l); } catch { continue; }
  if (!ids.has(d.id)) continue;
  const sp = { live: [] as any[], review: [] as any[] };
  const all = factsOn(d.fen, d.san, d.student, { spoken: sp, video: d.id.split('#')[0] } as any) as any[];
  console.log(`=== ${d.id} ${d.san} :: ${d.idea}`);
  for (const f of all) if (want.has(f.computer)) console.log('  ALL', f.computer, '|', f.text);
  for (const f of sp.review) if (want.has(f.computer)) console.log('  REV', f.computer, '|', f.text);
}
