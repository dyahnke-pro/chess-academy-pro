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
import { withMover } from '../utils/sideToMove';
import { homeSquaresOf } from './development';

export interface OutsideChain { kind: 'outside-chain'; mover: Color; pawn: string; bishop: string; chainWith: string }
export interface RoomMade { kind: 'room-made'; mover: Color; pawnSan: string; pawnFrom: string; piece: string; to: string; pliesAgo: number }
/** The answer the mover's previous move readied (mirror build 9, -FRuD #39). */
export interface GuardMade { kind: 'guard-made'; mover: Color; pawn: string; keptOut: string; theirSan: string; theirPiece: string; theirFrom: string; prevSan: string; prevPiece: string; prevFrom: string; prevTo: string; guarded: string; guardedPiece: string; loser: string; /** Said from the move that readied it, before the answer is played. */ ahead?: boolean }
export type PreparedOrder = OutsideChain | RoomMade | GuardMade;

const light = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;
const ahead = (c: Color, a: string, b: string): boolean => (c === 'w' ? Number(a[1]) > Number(b[1]) : Number(a[1]) < Number(b[1]));
const HOME: Record<Color, readonly string[]> = { w: homeSquaresOf('b', 'w'), b: homeSquaresOf('b', 'b') };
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

/** THE ANSWER READIED (mirror build 9, -FRuD #39: Kh2 …Nh5 g3 — g3 keeps the
 *  knight out of f4, and it works because the king on h2 guards h3): a quiet
 *  pawn push that takes from the piece the other side just moved a square it
 *  could go to next (no pawn of the mover hit it before), where the mover's
 *  own previous move put a piece that now guards one of the mover's units —
 *  with that piece back where it came from, the push would leave the unit to
 *  be won by exchange (the capture named). `history`: the moves before
 *  `fenBefore`, from the start. */
export function guardMade(fenBefore: string, san: string, history: readonly string[]): GuardMade | null {
  if (history.length < 2) return null;
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.piece !== 'p' || m.captured || /[+#]/.test(m.san)) return null;
  const g = new Chess();
  const xs: Array<{ san: string; from: string; to: string; piece: string; color: Color; captured?: string }> = [];
  try { for (const h of history) { const x = g.move(h); xs.push({ san: x.san, from: x.from, to: x.to, piece: x.piece, color: x.color, captured: x.captured }); } } catch { return null; }
  if (g.fen().split(' ').slice(0, 4).join(' ') !== fenBefore.split(' ').slice(0, 4).join(' ')) return null;
  const theirs = xs[xs.length - 1]; const prev = xs[xs.length - 2];
  if (theirs.color === m.color || prev.color !== m.color || theirs.piece === 'p' || theirs.piece === 'k' || prev.captured) return null;
  const opp: Color = m.color === 'w' ? 'b' : 'w';
  const dir = m.color === 'w' ? 1 : -1;
  const before = new Chess(fenBefore);
  const turnTo = (fen: string, side: Color): string => withMover(fen, side) ?? '';
  let reach: string[] = [];
  try { reach = new Chess(turnTo(fenBefore, opp)).moves({ square: theirs.to as Square, verbose: true }).map((x) => x.to); } catch { return null; }
  const hits = [-1, 1].map((df) => `${String.fromCharCode(m.to.charCodeAt(0) + df)}${Number(m.to[1]) + dir}`).filter((q) => /^[a-h][1-8]$/.test(q));
  const keptOut = hits.find((q) => reach.includes(q) && !before.attackers(q as Square, m.color).some((a) => before.get(a)?.type === 'p'));
  if (!keptOut) return null;
  // The units the previous move's piece guards after the push.
  for (const row of c.board()) for (const u of row) {
    if (!u || u.color !== m.color || u.type === 'k' || u.square === prev.to) continue;
    if (!c.attackers(u.square, m.color).includes(prev.to as Square)) continue;
    // The piece back where it came from: is the unit won?
    const back = new Chess(turnTo(c.fen(), opp));
    const piece = back.get(prev.to as Square);
    if (!piece || back.get(prev.from as Square)) continue;
    back.remove(prev.to as Square); back.put(piece, prev.from as Square);
    let fen2: string; try { fen2 = new Chess(back.fen()).fen(); } catch { continue; }
    const b2 = new Chess(fen2);
    if (b2.inCheck()) continue;
    const takes = b2.moves({ verbose: true }).filter((x) => x.to === u.square && x.captured);
    for (const t of takes) {
      const b3 = new Chess(fen2); b3.move(t);
      const back3 = b3.attackers(u.square, m.color).length;
      if (back3 > 0) continue; // only a unit left with no guard at all is said lost
      // and in the real board, the same capture is answered by the guard
      const real = new Chess(turnTo(c.fen(), opp));
      let ok = false; try { const r = real.move({ from: t.from, to: t.to }); ok = !!r && real.attackers(u.square, m.color).includes(prev.to as Square); } catch { ok = false; }
      if (!ok) continue;
      return { kind: 'guard-made', mover: m.color, pawn: m.to, keptOut, theirSan: theirs.san, theirPiece: theirs.piece, theirFrom: theirs.to, prevSan: prev.san, prevPiece: prev.piece, prevFrom: prev.from, prevTo: prev.to, guarded: u.square, guardedPiece: u.type, loser: t.san };
    }
  }
  return null;
}

/** THE SAME IDEA BEFORE THE FACT (folded in from situationLesson's
 *  bishop-before-pawn, 2026-12-09): moves ≤ 12, queens on, the side to move
 *  has both bishops home, its e-pawn home, d7 (d2) and e6 (e3) empty, and a
 *  way out for the c8 (c1) bishop past that rank — get it out before …e6
 *  (e3) shuts it in the chain. `outsideChain` is the after: the bishop
 *  already out when the chain forms. */
export function bishopBeforeChain(c: Chess): { owner: Color; bishop: Square; pawn: Square; shut: Square } | null {
  if (c.moveNumber() > 12) return null;
  const queens = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p && p.type === 'q');
  if (!queens.some((p) => p.color === 'w') || !queens.some((p) => p.color === 'b')) return null;
  const owner = c.turn();
  const [bishop, other] = homeSquaresOf('b', owner);
  const [pawn, dSq, shut] = (owner === 'b' ? ['e7', 'd7', 'e6'] : ['e2', 'd2', 'e3']) as Square[];
  const is = (sq: Square, t: string): boolean => { const p = c.get(sq); return !!p && p.type === t && p.color === owner; };
  if (!is(bishop, 'b') || !is(other, 'b') || !is(pawn, 'p') || c.get(dSq) || c.get(shut)) return null;
  const out = c.moves({ verbose: true }).some((m) => m.from === bishop && m.to[1] !== dSq[1] && m.to !== shut);
  if (!out) return null;
  return { owner, bishop, pawn, shut };
}
