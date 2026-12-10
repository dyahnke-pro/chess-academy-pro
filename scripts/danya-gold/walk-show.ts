// Print Review's said and held lines on one move (the real walk).
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [fen, san, student, video] = process.argv.slice(2);
const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
factsOn(fen, san, student as 'w' | 'b', { video, spoken, held });
for (const f of spoken.review) console.log('SAID', f.computer, '|', f.text.slice(0, 160));
for (const h of held.review) console.log('HELD', h.why, h.fact.computer, '|', h.fact.text.slice(0, 160));
