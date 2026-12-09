// THE ORDER THAT PREPARED THE MOVE (danya b3r6, games 26–30): two move-order
// facts read off the board and the game so far, no engine.
//
// · OUTSIDE THE CHAIN (Lkxw7bVvnHs#95, "…e6 now, so the bishop on f5 sits
//   outside the pawn chain"): a pawn lands on a square of its own bishop's
//   colour, next to another pawn of that side on the same colour (a chain),
//   and that bishop already stands in front of the new pawn — it came out
//   first, so the chain does not shut it in.
// · ROOM MADE EARLIER (Lkxw7bVvnHs#111, "h6 was played so the bishop could
//   go to h7"): a piece goes to a square an own pawn left earlier in the game,
//   and nothing has stood there since.
//
// Pure: chess.js only. Null rather than a vague line.
import { Chess, type Color, type Square } from 'chess.js';

export interface OutsideChain { kind: 'outside-chain'; mover: Color; pawn: string; bishop: string; chainWith: string }
export interface RoomMade { kind: 'room-made'; mover: Color; pawnSan: string; pawnFrom: string; piece: string; to: string; pliesAgo: number }
export type PreparedOrder = OutsideChain | RoomMade;

const light = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;
const ahead = (c: Color, a: string, b: string): boolean => (c === 'w' ? Number(a[1]) > Number(b[1]) : Number(a[1]) < Number(b[1]));
const HOME: Record<Color, string[]> = { w: ['c1', 'f1'], b: ['c8', 'f8'] };
/** How far back in the game a pawn's step still counts as preparing a square. */
const ROOM_PLIES = 16;

/** A pawn move that joins a chain while its own bishop of that colour is already in front of it. */
export function outsideChain(fenBefore: string, san: string): OutsideChain | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.piece !== 'p' || m.captured) return null;
  const to = m.to;
  const col = light(to);
  const diagNbrs = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([f, r]) => `${String.fromCharCode(to.charCodeAt(0) + f)}${Number(to[1]) + r}`)
    .filter((s) => /^[a-h][1-8]$/.test(s));
  const chainWith = diagNbrs.find((s) => { const p = c.get(s as Square); return !!p && p.type === 'p' && p.color === m.color; });
  if (!chainWith) return null;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type !== 'b' || p.color !== m.color || light(p.square) !== col) continue;
    if (HOME[m.color].includes(p.square)) continue;
    if (!ahead(m.color, p.square, to)) continue;
    return { kind: 'outside-chain', mover: m.color, pawn: to, bishop: p.square, chainWith };
  }
  return null;
}

/** A piece move onto a square an own pawn left earlier in `history` (the moves before `fenBefore`, from the start). */
export function roomMade(fenBefore: string, san: string, history: readonly string[]): RoomMade | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.piece === 'p' || m.piece === 'k' || m.captured || m.san.includes('+')) return null;
  // A retreat (toward its own side): the square was made as a way back, not
  // as the developing square every pawn move frees (d4 and Nbd2).
  if (!ahead(m.color, m.from, m.to)) return null;
  const g = new Chess();
  const moves: Array<{ san: string; from: string; to: string; piece: string; color: Color }> = [];
  try { for (const s of history) { const x = g.move(s); moves.push({ san: x.san, from: x.from, to: x.to, piece: x.piece, color: x.color }); } } catch { return null; }
  if (g.fen().split(' ').slice(0, 2).join(' ') !== fenBefore.split(' ').slice(0, 2).join(' ')) return null;
  for (let k = moves.length - 1, back = 1; k >= 0 && back <= ROOM_PLIES; k -= 1, back += 1) {
    const x = moves[k];
    if (x.to === m.to) return null; // something stood there since
    if (x.from === m.to && x.color === m.color && x.piece === 'p') {
      return { kind: 'room-made', mover: m.color, pawnSan: x.san, pawnFrom: x.from, piece: m.piece, to: m.to, pliesAgo: back };
    }
  }
  return null;
}
