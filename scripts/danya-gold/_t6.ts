import { factsOn } from '../../src/test/danyaFactsOn';
const [fen, san, student, comp] = process.argv.slice(2);
const sp = { live: [] as any[], review: [] as any[] };
const all = factsOn(fen, san, student as any, { spoken: sp } as any) as any;
for (const f of (all?.facts ?? all ?? [])) if (f.computer === comp) console.log('ALL', f.text);
for (const f of sp.review) console.log('REVIEW', f.computer, f.squares?.join(','), f.ideaKind ?? f.idea, f.text);
