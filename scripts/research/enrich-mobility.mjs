// Post-process a walk file: add the read the named cases showed was missing —
// does the bishop have a retreat that keeps it DOING something?
//
// `retreatBand: clean` only says "some square no pawn can hit", which in the
// Nimzo is Be7 (passive) and in the Ruy is Ba4 (still pressing). Masters take
// in one and retreat in the other, so "clean" cannot be the deciding read.
// Mobility can: count the squares the bishop attacks from each square.
// Usage: node scripts/research/enrich-mobility.mjs <walk.json>
import { Chess } from 'chess.js';
import fs from 'node:fs';

const FILE = process.argv[2];
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const FILES = 'abcdefgh';
const idx = (s) => [FILES.indexOf(s[0]), Number(s[1]) - 1];

/** Squares a bishop on `from` would attack, with `from` vacated. */
function bishopMobility(board, from, color) {
  const [f0, r0] = idx(from);
  let n = 0;
  for (const [df, dr] of DIAG) {
    for (let k = 1; k < 8; k++) {
      const f = f0 + df * k, r = r0 + dr * k;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      const p = board[7 - r][f];
      if (!p) { n++; continue; }
      if (p.color !== color) n++;  // can capture it
      break;
    }
  }
  return n;
}

let touched = 0;
for (const row of data.rows) {
  const read = row.read;
  if (!read || !Array.isArray(read.retreats)) continue;
  let chess;
  try { chess = new Chess(row.fen.split(' ').length === 4 ? `${row.fen} 0 1` : row.fen); } catch { continue; }
  const me = chess.turn();
  // vacate the bishop's square so the diagonal through it is not blocked by itself
  const probe = new Chess(chess.fen());
  probe.remove(read.bishopSquare);
  const board = probe.board();
  const here = bishopMobility(board, read.bishopSquare, me);
  read.mobilityHere = here;
  for (const r of read.retreats) {
    r.mobility = bishopMobility(board, r.to, me);
    r.keepsMobility = r.mobility >= here;
  }
  const clean = read.retreats.filter((r) => !r.hitByPawnNext);
  const activeClean = clean.filter((r) => r.keepsMobility);
  read.bestCleanMobility = clean.length ? Math.max(...clean.map((r) => r.mobility)) : null;
  read.bestRetreatMobility = read.retreats.length ? Math.max(...read.retreats.map((r) => r.mobility)) : null;
  // the band the cases asked for: is there a square that is BOTH safe from
  // pawns and no worse than where the bishop stands?
  read.activeRetreatBand = !read.retreats.length ? 'none'
    : activeClean.length ? 'active-safe'
    : clean.length ? 'safe-but-passive'
    : 'harried';
  // how much the best safe retreat gives up
  read.cleanMobilityDelta = read.bestCleanMobility == null ? null : read.bestCleanMobility - here;
  touched++;
}

fs.writeFileSync(FILE, JSON.stringify(data));
console.error(`enriched ${touched} rows in ${FILE}`);
