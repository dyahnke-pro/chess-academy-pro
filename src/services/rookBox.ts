// rookBox — THE TWO-ROOK LADDER, AS IT STANDS ON THE BOARD.
//
// A king that cannot leave its file (or its rank) because the lines on both sides are cut: each by a
// rook or queen of the other side standing on that line, or by the edge of the board. With the
// lines beside it cut, a check along the king's own line leaves it nowhere to go but along it:
// that is how two rooks mate. chess.js only. Read for either king; said from the student's seat.
import { Chess, type Color, type Square } from 'chess.js';

export interface RookBox { king: Square; owner: Color; line: 'file' | 'rank'; on: string; cutters: Array<{ piece: 'rook' | 'queen'; square: Square; holds: string }>; text: string; squares: Square[] }

const FILES = 'abcdefgh';
const sq = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${FILES[f]}${r}` as Square) : null);

function boxFor(c: Chess, owner: Color, student: Color): RookBox | null {
  const attacker: Color = owner === 'w' ? 'b' : 'w';
  const units = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  const king = units.find((p) => p.type === 'k' && p.color === owner);
  if (!king) return null;
  if (units.filter((p) => p.color === attacker && (p.type === 'r' || p.type === 'q')).length < 2) return null;
  const kf = FILES.indexOf(king.square[0]); const kr = Number(king.square[1]);
  for (const line of ['file', 'rank'] as const) {
    const cutters: RookBox['cutters'] = [];
    let shut = true;
    for (const d of [-1, 1]) {
      const beside = [-1, 0, 1].map((k) => (line === 'file' ? sq(kf + d, kr + k) : sq(kf + k, kr + d))).filter((s): s is Square => !!s);
      if (!beside.length) continue; // the edge of the board cuts this side
      // one heavy piece standing ON that line must hit every square of it next to the king
      const holder = units.find((p) => p.color === attacker && (p.type === 'r' || p.type === 'q')
        && (line === 'file' ? p.square[0] === beside[0][0] : p.square[1] === beside[0][1])
        && beside.every((s) => s !== p.square && (c.attackers(s, attacker).includes(p.square) || c.get(s)?.color === owner))
        // …and it really reaches the king's side of the line: a rook shut off
        // behind pawns, with the king's own pieces filling those squares, holds nothing.
        && beside.some((s) => c.attackers(s, attacker).includes(p.square)));
      if (!holder) { shut = false; break; }
      cutters.push({ piece: holder.type === 'r' ? 'rook' : 'queen', square: holder.square, holds: line === 'file' ? `${holder.square[0]}-file` : `${holder.square[1] === '1' ? 'first' : holder.square[1] === '2' ? 'second' : holder.square[1] === '3' ? 'third' : holder.square[1] === '4' ? 'fourth' : holder.square[1] === '5' ? 'fifth' : holder.square[1] === '6' ? 'sixth' : holder.square[1] === '7' ? 'seventh' : 'eighth'} rank` });
    }
    if (!shut || !cutters.length) continue;
    // two different pieces when both sides are cut by pieces
    if (cutters.length === 2 && cutters[0].square === cutters[1].square) continue;
    const on = line === 'file' ? `${king.square[0]}-file` : `${kr === 1 ? 'first' : kr === 8 ? 'eighth' : `${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][kr]}`} rank`;
    const mine = attacker === student;
    const held = cutters.map((x) => `${mine ? 'your' : 'their'} ${x.piece} on ${x.square} holds the ${x.holds}`).join(' and ');
    const edge = cutters.length === 1 ? ' and the edge of the board is on the other side' : '';
    const text = `${mine ? 'Their' : 'Your'} king cannot leave the ${on}: ${held}${edge}. That is the two-rook ladder: with the lines beside the king cut, a check along the ${on} leaves it nowhere to go but along it.`;
    return { king: king.square, owner, line, on, cutters, text, squares: [king.square, ...cutters.map((x) => x.square)] };
  }
  return null;
}

/** Each king that is shut on its file or rank by the other side's rooks (or a rook and the edge). */
export function rookBoxes(fen: string, student: Color): RookBox[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  if (c.isGameOver()) return [];
  return (['w', 'b'] as const).map((o) => boxFor(c, o, student)).filter((x): x is RookBox => !!x);
}
