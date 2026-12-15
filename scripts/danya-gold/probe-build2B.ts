// Builder B (build 2) probe: each idea's own board through the real Review walk.
// Args: <rows.json [{id, fen, san, student}]> <out.jsonl>   (DANYA_FACTS_DIR = the round's reads)
// Out per row: said (review), held (review, with reason), computed (every fact), live.
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, out] = process.argv.slice(2);
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const rows = (JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string; student: 'w' | 'b' }>).filter((r) => !ONLY || ONLY.has(r.id));
const done = new Set<string>();
if (!process.env.REDO && existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) { try { const j = JSON.parse(l); done.add(`${j.id}|${j.fen}|${j.san}`); } catch { /* */ } }
for (const r of rows) {
  if (done.has(`${r.id}|${r.fen}|${r.san}`)) continue;
  const spoken = { live: [] as any[], review: [] as any[] };
  const held = { live: [] as Array<{ fact: any; why: string }>, review: [] as Array<{ fact: any; why: string }> };
  let facts: any[] = []; let err: string | null = null;
  // PROBE_FACTS_ONLY: what is computed (the game's history, no walk): fast discovery.
  try { facts = factsOn(r.fen, r.san, r.student, process.env.PROBE_FACTS_ONLY ? { video: r.id.split('#')[0] } : { video: process.env.PROBE_NO_GAME ? null : r.id.split('#')[0], spoken, held }); } catch (e) { err = String(e); }
  const u = (xs: string[]): string[] => [...new Set(xs)];
  appendFileSync(out, JSON.stringify({ id: r.id, fen: r.fen, san: r.san, err,
    said: u(spoken.review.map((f) => `${f.computer}: ${f.text}`)),
    held: u(held.review.map((h) => `${h.why} | ${h.fact.computer}: ${h.fact.text}`)),
    computed: u(facts.map((f) => `${f.computer}: ${f.text}`)),
    live: u(spoken.live.map((f) => `${f.computer}: ${f.text}`)) }) + '\n');
  console.log(r.id, r.san, spoken.review.length, facts.length, err ?? '');
}
