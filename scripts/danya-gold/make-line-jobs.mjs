import { Chess } from 'chess.js';
import { readFileSync, writeFileSync } from 'node:fs';
const [mapP, out] = process.argv.slice(2);
const b = JSON.parse(readFileSync(mapP, 'utf8'));
const jobs = []; let bad = 0;
for (const r of b.records) {
  const bd = r.board ?? {};
  if (r.status !== 'mapped' || bd.kind !== 'line' || !(bd.line ?? []).length) continue;
  try {
    const c = new Chess(bd.from.fen);
    for (const s of bd.line.slice(0, -1)) c.move(s);
    const fenBefore = c.fen(); const m = c.move(bd.line[bd.line.length - 1]);
    jobs.push({ id: r.id, fenBefore, san: m.san, fenAfter: c.fen() });
  } catch (e) { bad++; }
}
writeFileSync(out, JSON.stringify(jobs, null, 1));
console.log(jobs.length, 'jobs', bad, 'bad');
