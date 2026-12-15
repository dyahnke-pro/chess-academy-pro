import { factsOn } from '../../src/test/danyaFactsOn';
const [fen, san, st, comp] = process.argv.slice(2);
const sp = { live: [] as any[], review: [] as any[] };
const all = factsOn(fen, san, st as any, { spoken: sp } as any) as any[];
for (const f of all) if (f.computer === comp) console.log('ALL', f.text.slice(0, 140));
for (const f of sp.review) if (f.computer === comp) console.log('REVIEW', f.text.slice(0, 140));
