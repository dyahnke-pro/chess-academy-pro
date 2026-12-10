// Dump (b3): for fire rows that fire but are not said in Review, the held
// reason of the row's own fact on its board. Args: <rows.json [{id, computer,
// claim, fen, san, student}]> <out.jsonl>; DANYA_FACTS_DIR / SEATS name the round.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { factsOn, gameMovesAround } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; computer: string; claim: string; fen: string; san: string; student: 'w' | 'b' | null; readFen?: string; history?: string[] }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) done.add(JSON.parse(l).key);
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9…+#=]+/g, ' ').trim();
for (const r of rows) {
  const key = `${r.id}|${r.computer}`;
  if (done.has(key)) continue;
  // The boards to try: the gold move, and the game move(s) the row's read
  // board belongs to (played from it, or onto it).
  const vid = r.id.split('#')[0];
  const boards = [{ fen: r.fen, san: r.san }, ...(r.readFen ? [{ fen: r.readFen, san: r.san }, ...gameMovesAround(vid, r.readFen)] : [])];
  const c = norm(r.claim);
  const hit = (f: ThoughtFact): boolean => f.computer === r.computer && norm(f.text).includes(c);
  // Said or held by any computer: one idea can have two producers.
  const hitAny = (f: ThoughtFact): boolean => norm(f.text).includes(c);
  let best: { fired: string[]; kept: string[]; hs: Array<{ why: string; text: string }>; own?: ThoughtFact; spoken: ThoughtFact[]; board: { fen: string; san: string } } | null = null;
  const score = (b: NonNullable<typeof best>): number => (b.kept.length ? 3 : b.hs.length ? 2 : b.fired.length ? 1 : 0);
  for (const b of boards) {
    const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
    const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
    let fs: ThoughtFact[] = [];
    try { fs = factsOn(b.fen, b.san, r.student ?? 'w', { video: vid, spoken, held, history: r.history ?? null }); } catch { continue; }
    const cand = { fired: [...new Set((fs as ThoughtFact[]).filter(hit).map((f) => f.text))], kept: [...new Set(spoken.review.filter(hitAny).map((f) => f.text))], hs: held.review.filter((h) => hitAny(h.fact)).map((h) => ({ why: h.why, text: h.fact.text })), own: (fs as ThoughtFact[]).find(hit), spoken: spoken.review, board: b };
    if (!best || score(cand) > score(best)) best = cand;
    if (score(best) === 3) break;
  }
  if (!best) { appendFileSync(out, JSON.stringify({ key, id: r.id, computer: r.computer, fired: [], kept: [], held: [], step: null, idea: null, claims: null, leaders: [], board: null }) + '\n'); console.log(key, 'NOT-FIRED'); continue; }
  const { fired, kept, hs, own } = best;
  const leaders = own ? best!.spoken.filter((p) => p.step === own.step).map((p) => `${p.computer}: ${p.text.slice(0, 140)}`) : [];
  appendFileSync(out, JSON.stringify({ key, id: r.id, computer: r.computer, fired: [...new Set(fired)], kept: [...new Set(kept)], held: hs, step: own?.step ?? null, idea: own?.idea ?? null, claims: own?.claims ?? null, leaders, board: best!.board }) + '\n');
  console.log(key, kept.length ? 'KEPT' : hs.map((h) => h.why).join(',') || (fired.length ? 'fired-not-in-review' : 'NOT-FIRED'));
}
