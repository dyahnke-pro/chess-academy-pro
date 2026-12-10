// Fixer (unfired): one row, everything Review's walk said and held at its ply,
// and the row computer's facts in the review register.
import { readFileSync, readdirSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const ids = new Set(process.argv.slice(2));
for (const n of readdirSync('scripts/danya-gold').filter((n) => /^fires-.*\.json$/.test(n)).sort())
  for (const r of JSON.parse(readFileSync(`scripts/danya-gold/${n}`, 'utf8')) as any[]) {
    if (!ids.has(r.id)) continue;
    const spoken = { live: [] as any[], review: [] as any[] }; const held = { live: [] as any[], review: [] as any[] };
    const facts = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w', { history: r.history ?? null, video: r.game ?? r.video, spoken, held });
    console.log('=====', r.id, r.computer, '|', r.claim);
    console.log('facts of computer:', facts.filter((f) => f.computer === r.computer).length);
    for (const f of spoken.review) console.log('  R SAID', f.computer, '|', f.text.slice(0, 110));
    for (const h of held.review) console.log('  R HELD', h.why, f2(h.fact));
  }
function f2(f: any): string { return `${f.computer} | ${f.text.slice(0, 110)}`; }
