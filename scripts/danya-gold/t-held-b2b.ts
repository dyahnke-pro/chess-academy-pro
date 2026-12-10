import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [fen, san, student, video, grep] = process.argv.slice(2);
const re = new RegExp(grep ?? '.', 'i');
const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] }; const held = { live: [] as any[], review: [] as any[] };
factsOn(fen, san, student as 'w' | 'b', { video, spoken, held });
for (const k of ['live', 'review'] as const) { for (const f of spoken[k]) if (re.test(`${f.computer}: ${f.text}`)) console.log(k, 'KEPT', f.computer, f.text.slice(0, 120)); for (const h of held[k]) if (re.test(`${h.fact.computer}: ${h.fact.text}`)) console.log(k, 'HELD', h.why, h.fact.computer, h.fact.text.slice(0, 120)); }
