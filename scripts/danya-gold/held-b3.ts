// Dump (b3): per board, what the two composers keep AND hold (with the reason),
// so a computed-but-held idea is told from an idea no computer computes.
// Args: <in.json [{id, fen, san}]> <out.jsonl>; DANYA_FACTS_DIR names the round's reads (SEATS for r1).
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file, out] = process.argv.slice(2);
const seatFile = existsSync(`${process.env.DANYA_FACTS_DIR}/seats.json`) ? `${process.env.DANYA_FACTS_DIR}/seats.json` : process.env.SEATS ?? '';
const seats = (seatFile ? JSON.parse(readFileSync(seatFile, 'utf8')) : {}) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) done.add(JSON.parse(l).id);
for (const r of rows) {
  if (done.has(r.id)) continue;
  const video = r.id.split('#')[0];
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] }; const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
  factsOn(r.fen, r.san, seats[video] ?? 'w', { video, spoken, held });
  const fmt = (f: ThoughtFact): string => `${f.computer}: ${f.text}`;
  appendFileSync(out, JSON.stringify({ id: r.id, fen: r.fen, san: r.san,
    kept: { live: [...new Set(spoken.live.map(fmt))], review: [...new Set(spoken.review.map(fmt))] },
    held: { live: [...new Set(held.live.map((h) => `${h.why} | ${fmt(h.fact)}`))], review: [...new Set(held.review.map((h) => `${h.why} | ${fmt(h.fact)}`))] } }) + '\n');
  console.log(r.id);
}
