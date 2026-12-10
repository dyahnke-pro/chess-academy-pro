// Dump (b3): for fire rows that fire but are not said in Review, the held
// reason of the row's own fact on its board. Args: <rows.json [{id, computer,
// claim, fen, san, student}]> <out.jsonl>; DANYA_FACTS_DIR / SEATS name the round.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; computer: string; claim: string; fen: string; san: string; student: 'w' | 'b' | null }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) done.add(JSON.parse(l).key);
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9…+#=]+/g, ' ').trim();
for (const r of rows) {
  const key = `${r.id}|${r.computer}`;
  if (done.has(key)) continue;
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
  const fs = factsOn(r.fen, r.san, r.student ?? 'w', { video: r.id.split('#')[0], spoken, held });
  const c = norm(r.claim);
  const hit = (f: ThoughtFact): boolean => f.computer === r.computer && norm(f.text).includes(c);
  const fired = (fs as ThoughtFact[]).filter(hit).map((f) => f.text);
  const kept = spoken.review.filter(hit).map((f) => f.text);
  const hs = held.review.filter((h) => hit(h.fact)).map((h) => ({ why: h.why, text: h.fact.text }));
  // what led the fact's step, for a same-idea / already-said hold
  const own = (fs as ThoughtFact[]).find(hit);
  const leaders = own ? spoken.review.filter((p) => p.step === own.step).map((p) => `${p.computer}: ${p.text.slice(0, 140)}`) : [];
  appendFileSync(out, JSON.stringify({ key, id: r.id, computer: r.computer, fired: [...new Set(fired)], kept: [...new Set(kept)], held: hs, step: own?.step ?? null, idea: own?.idea ?? null, claims: own?.claims ?? null, leaders }) + '\n');
  console.log(key, kept.length ? 'KEPT' : hs.map((h) => h.why).join(',') || (fired.length ? 'fired-not-in-review' : 'NOT-FIRED'));
}
