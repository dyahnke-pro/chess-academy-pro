// Builder A (build2) probe: what Review says on an idea's own board(s).
// usage: tsx probe-build2A.ts <round> <id,id,...>   env FACTS=1 (all facts) GREP=<regex over fact text>
import { readFileSync, appendFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [round, idsArg] = process.argv.slice(2);
const ids = idsArg.startsWith('@') ? readFileSync(idsArg.slice(1), 'utf8').split(/\s+/).filter(Boolean) : idsArg.split(',');
const OUT = process.env.OUT ?? '/tmp/probeA';
const w = (kind: string, line: string): void => appendFileSync(`${OUT}.${kind}`, `${line}\n`);
const jobs = JSON.parse(readFileSync(`audit-reports/danya-grade-jobs-${round}.json`, 'utf8')) as Array<{ id: string; idea: string; kind: string; fen: string; pairs: Array<[string, string]> }>;
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const grep = process.env.GREP ? new RegExp(process.env.GREP, 'i') : null;
for (const id of ids) {
  const j = jobs.find((x) => x.id === id);
  if (!j) { w('R', `no job ${id}`); continue; }
  const video = id.split('#')[0];
  const head = `\n=== ${id} [${j.kind}] ${j.idea}`;
  for (const k of ['R', 'H', 'F']) w(k, head);
  const pairs = process.env.PAIR ? [process.env.PAIR.split('|') as [string, string]] : j.pairs;
  for (const [fen, san] of pairs) {
    const t0 = Date.now();
    const seat = (process.env.SEAT as 'w' | 'b') ?? seats[video] ?? 'w';
    // one read per unique board+move, kept on disk (a rerun or a second idea on the same board is free)
    const cdir = process.env.CACHE ?? '/tmp/pairsA'; mkdirSync(cdir, { recursive: true });
    const cf = `${cdir}/${createHash('sha1').update(`${video}|${seat}|${fen}|${san}`).digest('hex')}.json`;
    let rec: { R: string[]; H: string[]; F: string[] };
    if (existsSync(cf) && !process.env.FRESH) rec = JSON.parse(readFileSync(cf, 'utf8'));
    else {
      const s = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
      const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
      let all: ThoughtFact[] = [];
      try { all = factsOn(fen, san, seat, { video, spoken: s, held }); } catch (e) { w('R', `  THREW ${String(e)}`); }
      rec = { R: s.review.filter((f) => f.computer !== 'moveThoughtFacts').map((f) => `${f.computer}: ${f.text}`), H: held.review.map((h) => `[${h.why}] ${h.fact.computer}: ${h.fact.text}`), F: [...new Set(all.map((f) => `${f.computer}: ${f.text}`))] };
      writeFileSync(cf, JSON.stringify(rec));
    }
    const h2 = `  -- ${san} on ${fen}  (facts ${rec.F.length}, said ${rec.R.length}, ${Math.round((Date.now() - t0) / 1000)}s)`;
    for (const k of ['R', 'H', 'F']) w(k, h2);
    for (const x of rec.R) if (!grep || grep.test(x)) w('R', `   R ${x}`);
    for (const x of rec.H) if (!grep || grep.test(x)) w('H', `   H${x}`);
    for (const x of rec.F) if (!grep || grep.test(x)) w('F', `   F ${x}`);
  }
}
