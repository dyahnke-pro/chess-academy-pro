// THE FREE GRADER, step 1 (David 2026-12-08: "We have exact fens and know what he says.
// We can reconstruct and grade computers"). Every gold idea: its exact board, read with each
// move his idea is about (the record's move when legal there, and every move his words name
// that is legal there), through the same calls the lessons make (factsOn). One line per idea,
// appended as it is read (a restart keeps what is done). Grading is scripts/danya-gold/grade.py.
import { it } from 'vitest';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { factsOn } from '../test/danyaFactsOn';

const OUT = process.env.DANYA_GRADE_OUT ?? 'audit-reports/danya-grade-facts.jsonl';
const [si, sn] = (process.env.DANYA_GRADE_SHARD ?? '0/1').split('/').map(Number);
const SEATS: Record<string, 'w' | 'b'> = JSON.parse(process.env.DANYA_GRADE_SEATS ?? '{}');

it.runIf(process.env.DANYA_GRADE === '1')('read every gold idea on its board', () => {
  const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { id: string }).id) : []);
  // One read per UNIQUE board and move (614 for 853 ideas): ideas sharing a board share its read.
  const JOBS = process.env.DANYA_GRADE_JOBS ?? 'audit-reports/danya-grade-jobs-r1.json';
  const jobs = JSON.parse(readFileSync(JOBS, 'utf8')) as Array<{ id: string; idea: string; kind: string; fen: string; pairs: Array<[string, string]> }>;
  const seat = new Map<string, 'w' | 'b'>();
  for (const j of jobs) for (const [fen, san] of j.pairs) seat.set(`${fen}|${san}`, SEATS[j.id.split('#')[0]] ?? 'w');
  // The game a pair belongs to, so the clocks read are that game's (clocks.json is keyed by video).
  const video = new Map<string, string>();
  for (const j of jobs) for (const [fen, san] of j.pairs) if (!video.has(`${fen}|${san}`)) video.set(`${fen}|${san}`, j.id.split('#')[0]);
  [...seat.keys()].sort().forEach((k, n) => {
    if (n % sn !== si || done.has(k)) return;
    const [fen, san] = k.split('|');
    let rec: object;
    try { rec = { id: k, fen, san, facts: factsOn(fen, san, seat.get(k)!, { video: video.get(k) ?? null }).map((x) => ({ computer: x.computer, text: x.text, kind: (x as { kind?: string }).kind ?? null, claims: (x as { claims?: readonly string[] }).claims ?? [] })) }; }
    catch (e) { rec = { id: k, fen, san, err: String(e).slice(0, 200) }; }
    appendFileSync(OUT, JSON.stringify(rec) + '\n');
  });
}, 6 * 3600_000);
