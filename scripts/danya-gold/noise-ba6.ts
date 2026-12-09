// Noise (Builder A, r6): the share of r6's graded (board, move) pairs on which each r6 trigger fires —
// situationLessons straight, habitMoments with the bench's engine reads (no clocks: the r6 kinds read none).
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
import { habitMoments } from '../../src/services/habitMoments';
import { linesOf, type EngineRead } from '../../src/test/replayGame';
import { Chess } from 'chess.js';
const DIR = process.env.DANYA_FACTS_DIR!;
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id: string; pairs: [string, string][] }>;
const seats = JSON.parse(readFileSync(`${DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const READS = new Map<string, EngineRead[]>();
for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); READS.set(key(r.fen), r.lines.filter((x: { uci: string[] }) => x.uci.length).map((x: { uci: string[]; cp: number | null; mate: number | null }) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))); } catch { /* */ } }
const pairs = new Map<string, { fen: string; san: string; student: 'w' | 'b' }>();
for (const j of jobs) for (const [fen, san] of j.pairs) pairs.set(`${fen}|${san}`, { fen, san, student: seats[j.id.split('#')[0]] });
const S = new Set(['gambit', 'queens-off-early', 'slow-setup', 'recapture-choice', 'far-ahead-give-back']);
const H = (m: { kind: string } & Record<string, unknown>): string | null => m.kind === 'retreat-or-trade' ? `retreat-or-trade:${m.stage}` : m.kind === 'knight-not-rim' ? 'knight-not-rim' : m.kind === 'threat-ignored' && m.exposedKing ? 'threat-ignored:exposedKing' : m.kind === 'centre-piece' && m.theirKing ? 'centre-piece:theirKing' : m.kind === 'castle-pick' ? 'castle-pick' : null;
const count = new Map<string, number>();
let n = 0;
for (const { fen, san, student } of pairs.values()) {
  let after: string; try { const c = new Chess(fen); c.move(san); after = c.fen(); } catch { continue; }
  n += 1;
  const seen = new Set<string>();
  for (const l of situationLessons(fen, san)) if (S.has(l.id)) seen.add(l.id);
  try { for (const m of habitMoments({ fenBefore: fen, san, history: [], student, before: linesOf(READS.get(key(fen)) ?? []), after: linesOf(READS.get(key(after)) ?? []) })) { const k = H(m as never); if (k) seen.add(k); } } catch { /* */ }
  for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1);
}
console.log(`pairs ${n}`);
for (const [k, v] of [...count].sort()) console.log(`${k}: ${v} (${(100 * v / n).toFixed(1)}%)`);
