// The re-board fire rows, each read on its own board: is the claim SAID by
// the Review composer (spokenOn review)? args: ids file; env FIRES_GLOB dir.
import { readFileSync, readdirSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const ids = new Set(readFileSync(process.argv[2], 'utf8').split(/\s+/).filter(Boolean));
const rows: any[] = [];
for (const f of readdirSync('scripts/danya-gold').filter((x) => /^fires-.*\.json$/.test(x))) {
  try { for (const r of JSON.parse(readFileSync(`scripts/danya-gold/${f}`, 'utf8'))) if (ids.has(r.id) && !r.status) rows.push({ ...r, file: f }); } catch { /* not rows */ }
}
for (const r of rows) {
  const sp = { live: [] as any[], review: [] as any[] };
  factsOn(r.readFen ?? r.fen, r.san, r.student, { spoken: sp, video: r.video } as any);
  const said = sp.review.some((f) => f.computer === r.computer && f.text.includes(r.claim));
  const live = sp.live.some((f) => f.computer === r.computer && f.text.includes(r.claim));
  console.log(JSON.stringify({ id: r.id, file: r.file, review: said, live }));
}
