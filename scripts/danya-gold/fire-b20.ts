// Fire count for build 20's new reads over a bench's game boards (every ply, the student's seat).
// usage: tsx scripts/danya-gold/fire-b20.ts <bench dir>
import { readFileSync } from 'node:fs';
import { readPosition } from '../../src/services/positionalRead';
const dir = process.argv[2];
const seats = JSON.parse(readFileSync(`${dir}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const clocks = JSON.parse(readFileSync(`${dir}/clocks.json`, 'utf8')) as Record<string, Array<{ moves: Array<{ fen: string; san: string | null }> }>>;
let boards = 0; let later = 0;
for (const [v, games] of Object.entries(clocks)) for (const g of games) for (let k = 0; k + 1 < g.moves.length; k += 1) {
  const fen = g.moves[k].fen; boards += 1;
  const after = g.moves[k + 1].fen;
  const seat = seats[v];
  if (fen.split(' ')[1] === seat) continue; // the walk reads it after THEIR move only
  if (after && readPosition(after, seat === 'w' ? 'white' : 'black').some((o) => /^student-file-[a-h]-later$/.test(o.key))) { later += 1; console.log('later', v, k + 1, after); }
}
console.log({ boards, later });
