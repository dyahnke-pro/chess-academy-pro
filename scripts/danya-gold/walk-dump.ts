// Dump the REAL Review walk of one video's game(s): every sentence said and held on every move.
// usage: DANYA_FACTS_DIR=<bench dir> DANYA_RAW_FIRING=1 tsx scripts/danya-gold/walk-dump.ts <video> <out.jsonl>
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [video, out] = process.argv.slice(2);
const dir = process.env.DANYA_FACTS_DIR!;
const seat = (JSON.parse(readFileSync(`${dir}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>)[video];
const games = (JSON.parse(readFileSync(`${dir}/clocks.json`, 'utf8')) as Record<string, Array<{ moves: Array<{ ply: number; fen: string; san: string | null }> }>>)[video] ?? [];
writeFileSync(out, '');
games.forEach((g, gi) => {
  for (let k = 0; k + 1 < g.moves.length; k += 1) {
    const fen = g.moves[k].fen; const san = g.moves[k + 1].san; if (!san) continue;
    const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
    const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
    let err: string | null = null;
    let all: ThoughtFact[] = [];
    try { all = factsOn(fen, san, seat, { video, spoken, held }); } catch (e) { err = String(e).slice(0, 200); }
    appendFileSync(out, JSON.stringify({ game: gi, ply: k + 1, fen, san, seat, err,
      all: all.map((f) => ({ computer: f.computer, text: f.text })),
      said: spoken.review.map((f) => ({ computer: f.computer, text: f.text })),
      held: held.review.map((h) => ({ why: h.why, computer: h.fact.computer, text: h.fact.text })) }) + '\n');
    if (k % 5 === 0) console.log(`game ${gi} ply ${k + 1}/${g.moves.length - 1}`);
  }
});
console.log('DONE');
