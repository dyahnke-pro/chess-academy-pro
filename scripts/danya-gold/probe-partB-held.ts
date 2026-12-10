// Part B: why Review holds a computer's line on a board (real game walk).
// Args: <rows.json [{id, fen, san, student}]> <computerRegex>
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, comp] = process.argv.slice(2);
const re = new RegExp(comp ?? '.');
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string; student: 'w' | 'b' }>;
for (const r of rows) {
  const spoken = { live: [], review: [] }; const held = { live: [] as Array<{ fact: { computer: string; text: string }; why: string }>, review: [] as Array<{ fact: { computer: string; text: string }; why: string }> };
  try { factsOn(r.fen, r.san, r.student, { video: r.id.split('#')[0], spoken, held } as never); } catch (e) { console.log(r.id, 'ERR', String(e)); continue; }
  console.log('==', r.id, r.san);
  for (const h of held.review) if (re.test(h.fact.computer)) console.log('  HELD', h.why, '|', h.fact.computer, '|', h.fact.text.slice(0, 160));
}
