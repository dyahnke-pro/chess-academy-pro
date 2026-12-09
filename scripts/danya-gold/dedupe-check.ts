// Dedupe check: a fire row moved to another computer must still be SAID in
// Review (and is reported for Learn) on its own board. Args: <rows.json
// [{id, fen, san, student, computer, frag}]>. Prints PASS/FAIL per row.
import { readFileSync } from 'node:fs';
import { spokenOn, factsOn } from '../../src/test/danyaFactsOn';
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id: string; fen: string; san: string; student: 'w' | 'b'; computer: string; frag: string }>;
let fail = 0;
for (const r of rows) {
  const s = spokenOn(r.fen, r.san, r.student, { video: r.id.split('#')[0] });
  const hit = (xs: Array<{ computer: string; text: string }>) => xs.find((f) => f.computer === r.computer && f.text.toLowerCase().includes(r.frag.toLowerCase()));
  const rv = hit(s.review); const lv = hit(s.live);
  const fired = factsOn(r.fen, r.san, r.student, { video: r.id.split('#')[0] }).find((f) => f.computer === r.computer && f.text.toLowerCase().includes(r.frag.toLowerCase()));
  if (!rv) fail++;
  console.log(rv ? 'PASS' : 'FAIL', r.id, r.computer, '| review:', rv?.text ?? '-', '| live:', lv ? 'said' : 'no', '| fires:', fired ? fired.text : 'no');
  if (!rv) for (const f of s.review) console.log('     ', f.computer, ':', f.text.slice(0, 140));
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
