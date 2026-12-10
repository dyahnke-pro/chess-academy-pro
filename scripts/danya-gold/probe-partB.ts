// Part B probe: what Review says on each idea's own board (fire row fen/san).
// Args: <rows.json [{id, fen, san, student}]> <out.jsonl> [round]
import { readFileSync, appendFileSync } from 'node:fs';
import { spokenOn } from '../../src/test/danyaFactsOn';
const [file, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string; student: 'w' | 'b' }>;
for (const r of rows) {
  const video = process.env.PROBE_NO_GAME ? null : r.id.split('#')[0];
  let s;
  try { s = spokenOn(r.fen, r.san, r.student, { video }); } catch (e) { appendFileSync(out, JSON.stringify({ id: r.id, err: String(e) }) + '\n'); continue; }
  const review = [...new Set(s.review.map((f) => `${f.computer}: ${f.text}`))];
  const live = [...new Set(s.live.map((f) => `${f.computer}: ${f.text}`))];
  appendFileSync(out, JSON.stringify({ id: r.id, san: r.san, review, live }) + '\n');
  console.log(r.id, r.san, review.length);
}
