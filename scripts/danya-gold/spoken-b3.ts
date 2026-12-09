// Dump (b3 match packet): what each board's facts are and what the two
// composers KEEP (spokenOn), so an idea counts only when it is said.
// Args: <in.json [{id, fen, san, video?}]> <out.jsonl>; DANYA_FACTS_DIR names the round's reads.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { spokenOn } from '../../src/test/danyaFactsOn';
const [file, out] = process.argv.slice(2);
const seatFile = existsSync(`${process.env.DANYA_FACTS_DIR}/seats.json`) ? `${process.env.DANYA_FACTS_DIR}/seats.json` : process.env.SEATS ?? '';
const seats = (seatFile ? JSON.parse(readFileSync(seatFile, 'utf8')) : {}) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) { const j = JSON.parse(l); done.add(`${j.id}|${j.san}`); }
for (const r of rows) {
  if (done.has(`${r.id}|${r.san}`)) continue;
  const video = r.id.split('#')[0];
  const student = seats[video] ?? 'w';
  const facts: string[] = [];
  const s = spokenOn(r.fen, r.san, student, { video });
  const live = [...new Set(s.live.map((f) => `${f.computer}: ${f.text}`))];
  const review = [...new Set(s.review.map((f) => `${f.computer}: ${f.text}`))];
  appendFileSync(out, JSON.stringify({ id: r.id, fen: r.fen, san: r.san, facts, live, review }) + '\n');
  console.log(r.id, r.san, facts.length, live.length, review.length);
}
