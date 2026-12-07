// The boards of every purpose/threat spec entry (fenBefore, the move, the
// board after, the history), resolved once into a jobs file the Stockfish
// reader and the grade both use. Offline helper for the gold grade.
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { gamePath } from './purpose-games.mjs';
const spec = JSON.parse(fs.readFileSync('scripts/danya-gold/purpose-spec.json', 'utf8'));
const games = {}; const jobs = {};
for (const s of spec.ideas) {
  if (s.exclude) continue;
  let history = s.history ?? null; let san = s.san ?? null; let fenBefore = s.fenBefore ?? null; let line = null;
  if (s.ply) { const g = (games[s.v] ??= gamePath(s.v)); history = g.slice(0, s.ply - 1); san = g[s.ply - 1]; line = g.slice(s.ply, s.ply + 8); }
  const c = new Chess(fenBefore ?? undefined);
  if (!fenBefore) for (const m of history) c.move(m);
  fenBefore = c.fen();
  const m = c.move(san);
  jobs[`${s.v}:${s.k}`] = { fenBefore, san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fenAfter: c.fen(), history: history ?? [], line };
}
fs.writeFileSync('scripts/danya-gold/purpose-jobs.json', JSON.stringify(jobs, null, 1));
console.log(Object.keys(jobs).length, 'jobs');
