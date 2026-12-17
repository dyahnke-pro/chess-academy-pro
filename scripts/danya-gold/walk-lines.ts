// The Review computers on boards INSIDE his lines (the board after the line's last move), cheaply:
// no all-move try reads. usage: DANYA_FACTS_DIR=<bench> DANYA_RAW_FIRING=1 DANYA_NO_TRIES=1 tsx walk-lines.ts <jobs.json> <out.jsonl> <seat> <part k/n>
import './second-reads-load';
import { readFileSync, appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [jobsPath, out, seat, part] = process.argv.slice(2);
const [k, n] = (part ?? '0/1').split('/').map(Number);
const jobs = JSON.parse(readFileSync(jobsPath, 'utf8')) as Array<{ id: number; fenBefore: string; san: string; fenAfter: string }>;
const uniq = [...new Map(jobs.map((j) => [`${j.fenBefore}|${j.san}`, j])).values()];
if (!existsSync(out)) writeFileSync(out, '');
uniq.forEach((j, i) => {
  if (i % n !== k) return;
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
  let err: string | null = null; let all: ThoughtFact[] = [];
  try { all = factsOn(j.fenBefore, j.san, seat as 'w' | 'b', { video: null, spoken, held }); } catch (e) { err = String(e).slice(0, 200); }
  appendFileSync(out, JSON.stringify({ fenBefore: j.fenBefore, san: j.san, fenAfter: j.fenAfter, ids: jobs.filter((x) => x.fenBefore === j.fenBefore && x.san === j.san).map((x) => x.id), err, all: [...new Map(all.map((f) => [f.text, { computer: f.computer, text: f.text }])).values()],
    // what each surface SAYS on the line's board (the key-on line walk measures said, not only computed)
    said: spoken.review.map((f) => ({ computer: f.computer, text: f.text })), saidLive: spoken.live.map((f) => ({ computer: f.computer, text: f.text })),
    held: held.review.map((h) => ({ why: h.why, computer: h.fact.computer, text: h.fact.text })), heldLive: held.live.map((h) => ({ why: h.why, computer: h.fact.computer, text: h.fact.text })) }) + '\n');
  console.log(`line board ${i + 1}/${uniq.length}`);
});
console.log('DONE');
