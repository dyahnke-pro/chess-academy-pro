import { readFileSync } from 'node:fs';
import { habitCues } from '../../src/services/habitCues';
import { renderHabitCue } from '../../src/services/teachingSentence';
const rows = readFileSync('/home/claude/wt-finish/audit-reports/mirror/walk--PmStO-m1Eu4.v3.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
for (const r of rows) {
  const cs = habitCues({ fenBefore: r.fen, san: r.san, student: 'b', costCp: null, bestSan: null, afterBest: null });
  for (const c of cs) console.log(r.ply, r.san, c.kind, '|', renderHabitCue(c));
}
