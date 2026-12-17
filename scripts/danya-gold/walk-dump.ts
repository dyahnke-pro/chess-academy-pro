// Dump the REAL Review walk of one video's game(s): every sentence said and held on every move.
// usage: DANYA_FACTS_DIR=<bench dir> DANYA_RAW_FIRING=1 tsx scripts/danya-gold/walk-dump.ts <video> <out.jsonl>
import './second-reads-load';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
// the sentence's proof and lines, so the truth check can replay them (PLAN-DECIDER: proofs as the truth gate)
const proofOf = (f: ThoughtFact) => {
  const p = f.proof as { kind?: string; exact?: boolean; line?: { fen: string; sans: readonly string[] } } | null | undefined;
  const lines = (f.lines ?? []) as unknown as Array<{ fen: string; sans: readonly string[] }>;
  return { proof: p ? { kind: p.kind ?? null, exact: p.exact ?? null, line: p.line ? { fen: p.line.fen, sans: [...p.line.sans] } : null } : null,
    lines: lines.map((l) => ({ fen: l.fen, sans: [...l.sans] })) };
};
const [video, out, only] = process.argv.slice(2);
// optional third arg: the plies to walk ("25,26,28") — the rest are kept from the cached dump
const ONLY = only ? new Set(only.split(',').map(Number)) : null;
const dir = process.env.DANYA_FACTS_DIR!;
const seat = (JSON.parse(readFileSync(`${dir}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>)[video];
const games = (JSON.parse(readFileSync(`${dir}/clocks.json`, 'utf8')) as Record<string, Array<{ studentSeat?: 'w' | 'b'; moves: Array<{ ply: number; fen: string; san: string | null }> }>>)[video] ?? [];
writeFileSync(out, '');
games.forEach((g, gi) => {
  for (let k = 0; k + 1 < g.moves.length; k += 1) {
    const fen = g.moves[k].fen; const san = g.moves[k + 1].san; if (!san) continue;
    if (ONLY && !ONLY.has(k + 1)) continue;
    const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
    const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
    let err: string | null = null;
    let all: ThoughtFact[] = [];
    try { all = factsOn(fen, san, g.studentSeat ?? seat, { video, spoken, held }); } catch (e) { err = String(e).slice(0, 200); }
    appendFileSync(out, JSON.stringify({ game: gi, ply: k + 1, fen, san, seat: g.studentSeat ?? seat, err,
      // the fact's own features, for the fit's label table (scripts/danya-fit/label-table.py)
      all: all.map((f) => ({ computer: f.computer, text: f.text, idea: f.idea, kind: f.kind, weight: f.weight, stakes: f.stakes ?? null, squares: f.squares, source: f.source, restates: f.restates ?? false, claims: f.claims ?? [] })),
      said: spoken.review.map((f) => ({ computer: f.computer, text: f.text, ...proofOf(f) })),
      // the Learn (live play) surface on the same move, for the play-side mirror
      saidLive: spoken.live.map((f) => ({ computer: f.computer, text: f.text, ...proofOf(f) })),
      // what Learn held on this move and why (quiet-turn = the moment gate): testing reads said + held together, gates off
      heldLive: held.live.map((h) => ({ why: h.why, computer: h.fact.computer, text: h.fact.text })),
      held: held.review.map((h) => ({ why: h.why, computer: h.fact.computer, text: h.fact.text })) }) + '\n');
    if (ONLY || k % 5 === 0) console.log(`game ${gi} ply ${k + 1}/${g.moves.length - 1}`);
  }
});
console.log('DONE');
