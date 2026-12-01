// Walk the position aggregates for challenged bishops and record what was played.
// Usage: node scripts/research/walk-aggregates.mjs [out.json]
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { challengedBishops, readChallenge, classifyMove } from './challenged-bishop-lib.mjs';

const OUT = process.argv[2] || '/tmp/cb-aggregates.json';

const ONLY = process.env.POP ? process.env.POP.split(',') : null;

const POPS = [
  { id: 'masters-db', file: 'public/data/openings-masters-db.json', pick: (d) => d.positions,
    note: 'openings-masters-db: master games, per-move game counts, no results' },
  { id: 'masters-twic', file: 'public/data/masters-continuations.json', pick: (d) => d.positions,
    note: 'masters-continuations: TWIC >=2500 Elo, 99,464 games, per-move W/D/L' },
  { id: 'club', file: 'public/data/danya-play-db.json', pick: (d) => d,
    note: 'danya-play-db: club-level games, per-move W/D/L' },
];

const labels = JSON.parse(fs.readFileSync('public/data/opening-positions.json', 'utf8'));

function gamesOf(m) { return m.games ?? m.n ?? 0; }
function wdl(m) {
  if (m.white !== undefined) return { w: m.white, d: m.draws ?? 0, l: m.black ?? 0, side: 'abs' };
  if (m.w !== undefined) return { w: m.w, d: m.d ?? 0, l: m.l ?? 0, side: 'abs' };
  return null;
}

const rows = [];
let scanned = 0, withBishop = 0, skipped = 0, skippedShape = 0;

for (const pop of POPS) {
  if (ONLY && !ONLY.includes(pop.id)) continue;
  let raw;
  try { raw = JSON.parse(fs.readFileSync(pop.file, 'utf8')); }
  catch (e) { console.error(`[skip] ${pop.file}: ${e.message}`); continue; }
  const positions = pop.pick(raw);
  const keys = Object.keys(positions);
  console.error(`[${pop.id}] ${keys.length} positions`);
  let n = 0;
  for (const key of keys) {
    scanned++;
    if (++n % 20000 === 0) console.error(`  [${pop.id}] ${n}/${keys.length} — ${rows.length} rows`);
    // masters-db and masters-continuations store an ARRAY of moves per FEN;
    // danya-play-db stores { total, moves: [...] }. An `Array.isArray` guard
    // alone silently dropped every one of the club DB's 31,842 positions and
    // the run still reported success, so normalise both shapes here.
    const cell = positions[key];
    const moves = Array.isArray(cell) ? cell : (cell && Array.isArray(cell.moves) ? cell.moves : null);
    if (!moves || !moves.length) { if (cell) skippedShape++; continue; }
    let chess;
    try { chess = new Chess(key.split(' ').length === 4 ? `${key} 0 1` : key); }
    catch { skipped++; continue; }
    let challenged;
    try { challenged = challengedBishops(chess); } catch { skipped++; continue; }
    if (!challenged.length) continue;
    withBishop++;
    // one row per challenged bishop
    for (const b of challenged) {
      let read;
      try { read = readChallenge(chess, b); } catch { skipped++; continue; }
      const choices = {};
      let total = 0;
      const retreatTo = {};
      let resByKind = {};
      for (const m of moves) {
        const g = gamesOf(m);
        if (!g) continue;
        const cls = classifyMove(chess, b.square, m.san);
        if (!cls) continue;
        choices[cls.kind] = (choices[cls.kind] || 0) + g;
        total += g;
        if (cls.kind === 'retreat') retreatTo[cls.to] = (retreatTo[cls.to] || 0) + g;
        const r = wdl(m);
        if (r) {
          const side = chess.turn(); // the mover
          const movW = side === 'w' ? r.w : r.l;
          const movL = side === 'w' ? r.l : r.w;
          const acc = (resByKind[cls.kind] ||= { w: 0, d: 0, l: 0 });
          acc.w += movW; acc.d += r.d; acc.l += movL;
        }
      }
      if (!total) continue;
      const label = labels[key];
      rows.push({
        pop: pop.id,
        fen: key,
        opening: Array.isArray(label) ? label[0] : null,
        ply: Array.isArray(label) ? label[1] : null,
        mover: chess.turn(),
        total,
        choices,
        retreatTo,
        results: Object.keys(resByKind).length ? resByKind : null,
        read,
      });
    }
  }
}

console.error(`scanned=${scanned} withChallengedBishop=${withBishop} rows=${rows.length} skipped=${skipped} skippedShape=${skippedShape}`);
if (skippedShape) console.error(`WARNING: ${skippedShape} positions had an unrecognised move-cell shape`);
fs.writeFileSync(OUT, JSON.stringify({
  meta: { scanned, withBishop, rows: rows.length, skipped, skippedShape, pops: POPS.map((p) => ({ id: p.id, note: p.note })), generatedAt: new Date().toISOString() },
  rows,
}));
console.error(`wrote ${OUT}`);
