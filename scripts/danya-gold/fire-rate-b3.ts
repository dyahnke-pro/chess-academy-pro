// FIRE RATE of the b3 computers over the bench boards (reads.jsonl): each
// board's best move taken as the move played, its after-board read (or the
// rest of the line), the try reads where they exist. Prints, per computer and
// motif, on how many boards it fires. Offline measure only.
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { lineTactics, newXrays, guardedCapture, dropsShifted, forkAnswered, shotsStopped } from '../../src/services/lineTactics';
import { weighCandidateUcis } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const pk = (f: string): string => { const p = f.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };
type R = { uci: string[]; cp: number | null; mate: number | null };
const boards: Array<{ fen: string; lines: R[] }> = [];
const reads = new Map<string, R[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (!reads.has(key(r.fen))) boards.push({ fen: r.fen, lines: r.lines }); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const tries = new Map<string, { fan: R[]; wide: R[] }>();
for (const l of readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); tries.set(key(r.fen), r); } catch { /* */ } }
const EL = (x: R) => ({ moves: x.uci, cp: x.cp, mate: x.mate });
const count = new Map<string, number>();
const perBoard: number[] = [];
const whyCount = new Map<string, number>();
const bump = (k: string, s: Set<string>) => { if (!s.has(k)) { s.add(k); count.set(k, (count.get(k) ?? 0) + 1); } };
let n = 0;
const limit = Number(process.env.LIMIT ?? 1e9);
for (const b of boards) {
  if (n >= limit) break;
  const L = b.lines.filter((x) => x.uci.length);
  if (!L.length) continue;
  let san: string; let after: string;
  try { const c = new Chess(b.fen); san = c.move({ from: L[0].uci[0].slice(0, 2), to: L[0].uci[0].slice(2, 4), promotion: L[0].uci[0][4] }).san; after = c.fen(); } catch { continue; }
  n++;
  const fired = new Set<string>();
  const ONLY = process.env.ONLY;
  const aL = (reads.get(key(after)) ?? [{ uci: L[0].uci.slice(1), cp: L[0].cp, mate: L[0].mate }]).filter((x) => x.uci.length).map(EL);
  if (!ONLY) try { for (const r of lineTactics({ fen: after, prior: { fenBefore: b.fen, san }, priorLines: L.map(EL), lines: aL, tries: null })) bump(`lineTactics:${r.role}:${r.strike.motif}`, fired); } catch { /* */ }
  const t = tries.get(key(b.fen));
  // The app's candidate pick, as Review's weighing read makes it.
  const picks = t ? new Set(weighCandidateUcis(b.fen, san, linesOf(t.wide.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate })), foldScore)) : null;
  if (!ONLY && t && picks) { try { let k = 0; for (const r of lineTactics({ fen: b.fen, prior: null, priorLines: null, lines: L.map(EL), tries: t.fan.filter((x) => x.uci.length && picks.has(x.uci[0])).map(EL) })) if (r.role === 'try' || r.role === 'standing') { bump(`tries:${r.role}:${r.strike.motif}`, fired); k++; const w = (r as { candidateWhy?: string | null }).candidateWhy ?? 'standing'; whyCount.set(w, (whyCount.get(w) ?? 0) + 1); } perBoard.push(k); } catch { /* */ } }
  if (!ONLY && (newXrays as (...a: unknown[]) => unknown[])(after, b.fen, aL).length) bump('newXrays', fired);
  if (!ONLY && guardedCapture(b.fen, san)) bump('guardedCapture', fired);
  if (!ONLY && dropsShifted(b.fen, san)) bump('dropsShifted', fired);
  if (!ONLY && forkAnswered(b.fen, san)) bump('forkAnswered', fired);
  const pass = reads.get(pk(b.fen));
  if (pass && (shotsStopped as (...a: unknown[]) => unknown[])(b.fen, san, pass.map(EL), L.map(EL)).length) bump('shotsStopped', fired);
  if (fired.size) bump('ANY', fired);
}
const rows = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${(100 * v / n).toFixed(1).padStart(5)}%  ${String(v).padStart(5)}  ${k}`);
const dist = [0, 1, 2, 3].map((x) => `${x}${x === 3 ? '+' : ''}: ${perBoard.filter((k) => (x === 3 ? k >= 3 : k === x)).length}`).join(', ');
const out = `boards ${n} (${tries.size} with try reads)\ntry facts per try board (${perBoard.length} boards): mean ${(perBoard.reduce((a, b) => a + b, 0) / Math.max(1, perBoard.length)).toFixed(2)}; ${dist}\ncandidateWhy: ${[...whyCount.entries()].map(([k, v]) => `${k} ${v}`).join(', ')}\n${rows.join('\n')}\n`;
console.log(out);
if (process.env.OUT) writeFileSync(process.env.OUT, out);
