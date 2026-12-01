// Walk full PGNs for challenged bishops: what was played, the structure, the result.
// Complements the aggregates — these reach past ply 30 and carry a game result.
// Usage: node scripts/research/walk-games.mjs [out.json]
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { challengedBishops, readChallenge, classifyMove } from './challenged-bishop-lib.mjs';

const OUT = process.argv[2] || '/tmp/cb-games.json';
const labels = JSON.parse(fs.readFileSync('public/data/opening-positions.json', 'utf8'));

const SRC = [
  { id: 'pro', file: 'public/data/pro-game-references.json',
    note: 'pro-game-references: 2,209 wins by strong players (chess.com/OTB), student side only' },
  { id: 'master', file: 'src/data/model-games.json',
    note: 'model-games: 642 hand-picked master games' },
];

const rows = [];
let games = 0, bad = 0, plies = 0;

for (const src of SRC) {
  let arr;
  try { arr = JSON.parse(fs.readFileSync(src.file, 'utf8')); }
  catch (e) { console.error(`[skip] ${src.file}: ${e.message}`); continue; }
  console.error(`[${src.id}] ${arr.length} games`);
  for (const g of arr) {
    if (!g.pgn) continue;
    const chess = new Chess();
    const sans = String(g.pgn).replace(/\{[^}]*\}/g, ' ').replace(/\d+\.(\.\.)?/g, ' ')
      .replace(/[?!]+/g, '').trim().split(/\s+/).filter((s) => s && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(s));
    games++;
    let ply = 0;
    for (const san of sans) {
      // read BEFORE the move
      let challenged = [];
      try { challenged = challengedBishops(chess, { pending: false }); } catch { /* read fails, move on */ }
      for (const b of challenged) {
        let read;
        try { read = readChallenge(chess, b); } catch { continue; }
        if (!read.knightAvailable) continue; // the trade question needs a knight to take
        const cls = classifyMove(chess, b.square, san);
        if (!cls) continue;
        const mover = chess.turn();
        const res = g.result || null;
        const label = labels[chess.fen().split(' ').slice(0, 4).join(' ')];
        rows.push({
          src: src.id,
          gameId: g.id || null,
          opening: Array.isArray(label) ? label[0] : (g.openingId || null),
          white: g.white || null, black: g.black || null,
          ply, mover,
          result: res,
          moverScore: res === '1-0' ? (mover === 'w' ? 1 : 0) : res === '0-1' ? (mover === 'w' ? 0 : 1) : res ? 0.5 : null,
          fen: chess.fen(),
          played: san,
          choice: cls.kind,
          retreatTo: cls.kind === 'retreat' ? cls.to : null,
          read,
        });
      }
      try { if (!chess.move(san)) { bad++; break; } } catch { bad++; break; }
      ply++; plies++;
    }
  }
}

console.error(`games=${games} plies=${plies} rows=${rows.length} unparsedGames=${bad}`);
fs.writeFileSync(OUT, JSON.stringify({
  meta: { games, plies, rows: rows.length, unparsedGames: bad, sources: SRC, generatedAt: new Date().toISOString() },
  rows,
}));
console.error(`wrote ${OUT}`);
