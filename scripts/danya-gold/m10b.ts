// Per board on the real Review walk: lines/words said, and the row's claim — said, or why not.
import { readFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import { isHisIdea } from '../../src/services/danyaIdeas';
const [file, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; computer: string; claim: string; fen: string; san: string; student: 'w' | 'b' }>;
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9…+#=]+/g, ' ').trim();
for (const r of rows) {
  const spoken = { live: [] as any[], review: [] as any[] }; const held = { live: [] as any[], review: [] as any[] };
  const fired = factsOn(r.fen, r.san, r.student, { video: r.id.split('#')[0], spoken, held });
  const c = norm(r.claim);
  const hit = (f: any): boolean => norm(f.text).includes(c);
  const said = spoken.review.some((f) => (f.computer === r.computer || f.computer === 'moveThoughtFacts') && hit(f));
  const h = held.review.find((x) => x.fact.computer === r.computer && hit(x.fact));
  const firedText = (fired as any[]).find((f) => f.computer === r.computer && hit(f))?.text ?? null;
  const reason = said ? 'said' : h ? `held:${h.why}` : firedText ? (isHisIdea(r.computer, firedText) ? 'fired-not-reaching-door' : 'fired-not-his-shape') : 'not-fired';
  const words = spoken.review.reduce((n, f) => n + f.text.split(/\s+/).length, 0);
  const perComputer: Record<string, number> = {};
  for (const f of spoken.review) perComputer[f.computer] = (perComputer[f.computer] ?? 0) + 1;
  appendFileSync(out, JSON.stringify({ id: r.id, computer: r.computer, claim: r.claim, reason, lines: spoken.review.length, words, perComputer, firedText, tries: spoken.review.filter((f) => f.computer === 'tryLines').map((f) => [f.candidateWhy, f.text]), capped: held.review.filter((x) => x.why === 'try-cap').map((x) => [x.fact.candidateWhy, x.fact.claims, x.fact.text]) }) + '\n');
  console.log(r.id, reason, spoken.review.length, words);
}
