// b2b: for each fire row in fires-b2b.json, is the claim in what Review keeps on
// the row's board (readFen ?? fen, san)? DANYA_FACTS_DIR per row's round.
// Usage: tsx verify-b2b.ts <round> [ids,...]   (run one round per process)
import { readFileSync } from 'node:fs';
const [round, idList] = process.argv.slice(2);
const want = idList ? new Set(idList.split(',')) : null;
const rows = (JSON.parse(readFileSync('scripts/danya-gold/fires-b2b.json', 'utf8')) as Array<Record<string, string>>)
  .filter((r) => !r.status && r.round === round && (!want || want.has(r.id)));
(async () => {
  const { spokenOn } = await import('../../src/test/danyaFactsOn');
  for (const r of rows) {
    const s = spokenOn(r.readFen ?? r.fen, r.san, r.student as 'w' | 'b', { video: r.video });
    const hit = s.review.find((f) => f.text.includes(r.claim));
    const any = hit ?? s.live.find((f) => f.text.includes(r.claim));
    console.log(hit ? 'SAID ' : any ? 'LIVE ' : 'MISS ', r.id, hit ? hit.computer : '', '|', r.claim.slice(0, 70));
  }
})();
