import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { situationLessons } from '../src/services/situationLesson';
import { habitMoments } from '../src/services/habitMoments';
import { linesOf } from '../src/test/replayGame';
const DIR = '/home/claude/wt-r1/data/danya-build-benchmark-r7';
const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
const READS = new Map<string, any[]>();
for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); READS.set(key(r.fen), r.lines.filter((x: any) => x.uci.length).map((x: any) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))); } catch {} }
const clocks = JSON.parse(readFileSync(`${DIR}/clocks.json`, 'utf8'));
const HIST = new Map<string, string[]>();
const BOARDS: Array<{ v: string; fen: string; san: string; hist: string[] }> = [];
for (const [v, games] of Object.entries<any>(clocks)) for (const g of games) for (let k = 0; k + 1 < g.moves.length; k++) { const n = g.moves[k + 1]; if (!n.san) continue; const hist = g.moves.slice(1, k + 1).map((m: any) => m.san); HIST.set(`${v}|${key(g.moves[k].fen)}|${n.san}`, hist); BOARDS.push({ v, fen: g.moves[k].fen, san: n.san, hist }); }
const seats = JSON.parse(readFileSync(`${DIR}/seats.json`, 'utf8'));
function read(v: string, fen: string, san: string) {
  const c = new Chess(fen); c.move(san); const after = c.fen();
  const student = seats[v] ?? 'w';
  const sit = situationLessons(fen, san);
  let hab: any[] = [];
  try { hab = habitMoments({ fenBefore: fen, san, history: HIST.get(`${v}|${key(fen)}|${san}`) ?? [], student, before: linesOf(READS.get(key(fen)) ?? []), after: linesOf(READS.get(key(after)) ?? []), every: null, clock: null }); } catch (e) { hab = [{ kind: 'ERR' + e }]; }
  return { sit, hab };
}
const mode = process.argv[2];
if (mode === 'ideas') {
  const jobs = new Map(JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r7.json', 'utf8')).map((j: any) => [j.id, j]));
  const ids = process.argv[3] ? process.argv[3].split(',') : JSON.parse(readFileSync('/home/claude/wt-b1/scripts/danya-gold/lessons-none-r7.json', 'utf8')).map((x: any) => x.id);
  for (const id of ids) { const j: any = jobs.get(id); for (const [fen, san] of j.pairs) { const r = read(id.split('#')[0], fen, san); console.log(id, san, 'SIT', JSON.stringify(r.sit.map((l: any) => process.argv[4] ? l : l.id)), 'HAB', JSON.stringify(r.hab.map((h: any) => process.argv[4] ? h : h.kind))); } }
} else {
  const ids = (process.argv[3] ?? '').split(',');
  const n: Record<string, number> = {};
  for (const b of BOARDS) { const r = read(b.v, b.fen, b.san); for (const x of [...r.sit.map((l: any) => l.id + (l.event ? ':' + l.event : '')), ...r.hab.map((h: any) => 'h:' + h.kind)]) if (ids.some((i) => x.startsWith(i))) n[x] = (n[x] ?? 0) + 1; }
  console.log('boards', BOARDS.length, JSON.stringify(n));
}
if (mode === 'hist') {
  const jobs = new Map(JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r7.json', 'utf8')).map((j: any) => [j.id, j]));
  for (const id of process.argv[3].split(',')) { const j: any = jobs.get(id); for (const [fen, san] of j.pairs) {
    const v = id.split('#')[0]; const h = HIST.get(`${v}|${key(fen)}|${san}`);
    const b = READS.get(key(fen)) ?? []; const c = new Chess(fen); const toSan = (u: string) => { try { return new Chess(fen).move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] }).san; } catch { return u; } };
    c.move(san); const a = READS.get(key(c.fen())) ?? [];
    console.log(id, san, 'hist', h ? h.slice(-8).join(' ') : 'none', '| before', b.slice(0,4).map((x: any) => `${toSan(x.uci)}:${x.cp ?? 'M' + x.mate}`).join(' '), '| after0', a[0] ? `${a[0].cp ?? 'M' + a[0].mate}` : '-');
  } }
}
if (mode === 'render') {
  const { renderSituationLesson, renderHabitMoment } = await import('../src/services/teachingSentence');
  const jobs = new Map(JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r7.json', 'utf8')).map((j: any) => [j.id, j]));
  for (const spec of process.argv[3].split(';')) {
    const [id, san, want, claim] = spec.split('|');
    const j: any = jobs.get(id); const pr = j.pairs.find((p: any) => p[1] === san);
    const v = id.split('#')[0]; const student = seats[v];
    const r = read(v, pr[0], san);
    const after = new Chess(pr[0]); after.move(san);
    const texts = [...r.sit.filter((l: any) => l.id === want).map((l: any) => renderSituationLesson(l, student, after.fen().split(' ').slice(0, 4).join(' '))),
      ...r.hab.filter((h: any) => h.kind === want).map((h: any) => renderHabitMoment(h, san, `${pr[0]}|${san}`))];
    const ok = texts.some((t) => t.toLowerCase().includes(claim.toLowerCase()));
    console.log(ok ? 'OK ' : 'MISS', id, san, want, '::', texts.join(' || '));
  }
}
