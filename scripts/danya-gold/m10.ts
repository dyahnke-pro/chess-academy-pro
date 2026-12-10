// Per board: Review's spoken lines (count, words) on the real walk, and whether the row's claim is said.
import { readFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, out, tag] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; computer: string; claim: string; fen: string; san: string; student: 'w' | 'b' }>;
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9…+#=]+/g, ' ').trim();
for (const r of rows) {
  const spoken = { live: [] as any[], review: [] as any[] }; const held = { live: [] as any[], review: [] as any[] };
  factsOn(r.fen, r.san, r.student, { video: r.id.split('#')[0], spoken, held });
  const said = spoken.review.some((f) => f.computer === r.computer && norm(f.text).includes(norm(r.claim)))
    || spoken.review.some((f) => f.computer === 'moveThoughtFacts' && norm(f.text).includes(norm(r.claim)));
  const words = spoken.review.reduce((n, f) => n + f.text.split(/\s+/).length, 0);
  appendFileSync(out, JSON.stringify({ tag, id: r.id, computer: r.computer, said, lines: spoken.review.length, words, live: spoken.live.length }) + '\n');
  console.log(tag, r.id, said ? 'SAID' : 'not', spoken.review.length, words);
}
