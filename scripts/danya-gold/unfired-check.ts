// Fixer (unfired): for each work-unfired item, its fire row(s) on their own board
// through the real Review walk + lesson composer. One line per row to OUT (resumes).
// Args: <round>  (DANYA_FACTS_DIR must be that round's reads)
import { readFileSync, existsSync, appendFileSync, readdirSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const round = process.argv[2];
const OUT = process.env.OUT ?? 'audit-reports/unfired-check.jsonl';
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();
const W = (JSON.parse(readFileSync('audit-reports/work-unfired.json', 'utf8')) as Array<{ id: string; round: string; idea: string; kind: string }>).filter((w) => w.round === round && (!ONLY || ONLY.has(w.id)));
const want = new Set(W.map((w) => w.id));
type Row = Record<string, any>;
const rows: Array<Row & { file: string }> = [];
for (const n of readdirSync('scripts/danya-gold').filter((n) => /^fires-.*\.json$/.test(n)).sort())
  for (const r of JSON.parse(readFileSync(`scripts/danya-gold/${n}`, 'utf8')) as Row[]) if (r.id && want.has(r.id)) rows.push({ ...r, file: n });
rows.sort((a, b) => String(a.game ?? a.video).localeCompare(String(b.game ?? b.video)));
const done = new Set<string>();
if (!process.env.REDO && existsSync(OUT)) for (const l of readFileSync(OUT, 'utf8').split('\n')) if (l) { try { const j = JSON.parse(l); done.add(`${j.id}|${j.file}|${j.computer}|${j.claim}`); } catch { /* */ } }
for (const r of rows) {
  const k = `${r.id}|${r.file}|${r.computer}|${r.claim}`;
  if (done.has(k)) continue;
  if (r.status) { appendFileSync(OUT, JSON.stringify({ id: r.id, round, file: r.file, computer: r.computer, claim: r.claim, status: r.status }) + '\n'); continue; }
  const spoken = { live: [] as any[], review: [] as any[] };
  const held = { live: [] as Array<{ fact: any; why: string }>, review: [] as Array<{ fact: any; why: string }> };
  let facts: any[] = [];
  try { facts = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w', { history: r.history ?? null, video: r.game ?? r.video, spoken, held }); } catch (e) { facts = []; }
  const c = norm(r.claim);
  const mine = facts.filter((f) => f.computer === r.computer);
  const hit = mine.filter((f) => norm(f.text).includes(c));
  const rs = spoken.review.filter((f) => norm(f.text).includes(c)).map((f) => f.text);
  const ls = spoken.live.filter((f) => norm(f.text).includes(c)).map((f) => f.text);
  const hr = [...held.review.map((h) => ({ ...h, reg: 'review' })), ...held.live.map((h) => ({ ...h, reg: 'live' }))].filter((h) => norm(h.fact.text).includes(c)).map((h) => `${h.reg}: ${h.why} :: ${h.fact.computer}`);
  appendFileSync(OUT, JSON.stringify({ id: r.id, round, file: r.file, computer: r.computer, claim: r.claim, fired: hit.length > 0, computed: hit.length ? hit.map((f) => f.text) : mine.map((f) => f.text).slice(0, 6), reviewSaid: rs, liveSaid: ls, heldReason: [...new Set(hr)].slice(0, 4), reviewAll: spoken.review.map((f) => `${f.computer} | ${f.text}`), reviewHeld: held.review.map((h) => `${h.why} | ${h.fact.computer} | ${h.fact.text}`), liveAll: spoken.live.map((f) => `${f.computer} | ${f.text}`) }) + '\n');
  console.log(r.id, hit.length > 0 ? 'FIRE' : 'nofire', rs.length ? 'R' : '-', ls.length ? 'L' : '-');
}
