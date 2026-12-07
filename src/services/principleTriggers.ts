// PRINCIPLES THAT FIRE WHEN THE BOARD SHOWS THEIR CONDITION (the lead's
// order: a principle is said only on a board that has it). Pure (chess.js).
// Data only; `teachingSentence` words them.
//
//   kingQueenLine — his "king and queen on one line is always a tactical
//     danger": a side's king and queen on one file, rank or diagonal with at
//     most one piece between them, and the other side has a slider that moves
//     along that kind of line (a rook or queen for a file or rank, a bishop or
//     queen for a diagonal).
//   developWhenAhead — his "even a piece up, finish developing before
//     anything else": a side at least a piece up on material with two or more
//     knights and bishops still on their starting squares.
import { Chess, type Color, type Square } from 'chess.js';
import { sideMaterial } from './pieceValues';
import { isOnHomeSquare } from './development';

export interface KingQueenLine { side: Color; king: Square; queen: Square; line: 'file' | 'rank' | 'diagonal'; between: Square[] }

const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r}` as Square;

export function kingQueenLine(fen: string): KingQueenLine[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: KingQueenLine[] = [];
  const cells = c.board().flat();
  for (const side of ['w', 'b'] as const) {
    const k = cells.find((x) => x?.type === 'k' && x.color === side);
    const q = cells.find((x) => x?.type === 'q' && x.color === side);
    if (!k || !q) continue;
    const kf = k.square.charCodeAt(0) - 97; const kr = Number(k.square[1]);
    const qf = q.square.charCodeAt(0) - 97; const qr = Number(q.square[1]);
    const df = Math.sign(qf - kf); const dr = Math.sign(qr - kr);
    const line = kf === qf ? 'file' : kr === qr ? 'rank' : Math.abs(qf - kf) === Math.abs(qr - kr) ? 'diagonal' : null;
    if (!line) continue;
    const between: Square[] = [];
    for (let f = kf + df, r = kr + dr; f !== qf || r !== qr; f += df, r += dr) if (c.get(sq(f, r))) between.push(sq(f, r));
    if (between.length > 1 || Math.max(Math.abs(qf - kf), Math.abs(qr - kr)) < 2) continue;
    const them: Color = side === 'w' ? 'b' : 'w';
    const sliders = line === 'diagonal' ? ['b', 'q'] : ['r', 'q'];
    // A slider of theirs can step onto the line beyond either end next move,
    // with nothing between it and that end: the pin or skewer is one move away.
    const ends: Array<[number, number, number, number]> = [[kf, kr, -df, -dr], [qf, qr, df, dr]];
    const asThem = fen.split(' ');
    asThem[1] = them; asThem[3] = '-';
    let t: Chess;
    try { t = new Chess(asThem.join(' ')); } catch { continue; }
    const landing = new Set<string>();
    for (const [f0, r0, ef, er] of ends) {
      for (let f = f0 + ef, r = r0 + er; f >= 0 && f < 8 && r >= 1 && r <= 8; f += ef, r += er) {
        const p = c.get(sq(f, r));
        if (p && p.color === side) break;
        landing.add(sq(f, r));
        if (p) break;
      }
    }
    if (!t.moves({ verbose: true }).some((m) => sliders.includes(m.piece) && landing.has(m.to))) continue;
    out.push({ side, king: k.square, queen: q.square, line, between });
  }
  return out;
}

export interface DevelopWhenAhead { side: Color; lead: number; home: Square[] }

export function developWhenAhead(fen: string): DevelopWhenAhead[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: DevelopWhenAhead[] = [];
  for (const side of ['w', 'b'] as const) {
    const them: Color = side === 'w' ? 'b' : 'w';
    const lead = sideMaterial(fen, side) - sideMaterial(fen, them);
    if (lead < 3) continue;
    const home = c.board().flat().filter((x) => x && x.color === side && (x.type === 'n' || x.type === 'b') && isOnHomeSquare(x.type, side, x.square)).map((x) => x?.square as Square);
    if (home.length < 2) continue;
    out.push({ side, lead, home });
  }
  return out;
}
