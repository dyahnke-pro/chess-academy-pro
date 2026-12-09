// Quick probe (Builder A, r7): situationLesson sentences on each gap pair (no engine). Args: <gaps.json> [id-regex] [lesson-id-regex]
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
import { renderSituationLesson } from '../../src/services/teachingSentence';
const [file, only, ids] = process.argv.slice(2);
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; idea: string; pairs: [string, string][] }>;
const re = new RegExp(ids ?? '.');
for (const r of rows) {
  if (only && !new RegExp(only).test(r.id)) continue;
  const v = r.id.split('#')[0];
  console.log(`\n${r.id}: ${r.idea}`);
  for (const [fen, san] of r.pairs) for (const l of situationLessons(fen, san)) if (re.test(l.id)) console.log(`  ${san} [${l.id}] ${renderSituationLesson(l, seats[v], fen)}`);
}
