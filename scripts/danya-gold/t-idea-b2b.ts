// b2b: what Review keeps and holds on one board, with each fact's idea/step/squares.
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [fen, san, student, video, grep, reg] = process.argv.slice(2);
const re = new RegExp(grep ?? '.', 'i');
const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] }; const held = { live: [] as any[], review: [] as any[] };
factsOn(fen, san, student as 'w' | 'b', { video, spoken, held });
const k = (reg ?? 'review') as 'live' | 'review';
const d = (f: ThoughtFact): string => `[${f.computer} ${(f as any).idea}/${(f as any).step}/${((f as any).squares ?? []).join(',')}${process.env.CLAIMS ? ' {' + f.claims.join(';') + '}' : ''}] ${f.text.slice(0, Number(process.env.TLEN ?? 140))}`;
for (const f of spoken[k]) if (re.test(`${f.computer}: ${f.text}`)) console.log('KEPT', d(f));
for (const h of held[k]) if (re.test(`${h.fact.computer}: ${h.fact.text}`)) console.log('HELD', h.why, d(h.fact));
