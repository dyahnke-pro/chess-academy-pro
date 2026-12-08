// keepQueens — THE QUEEN TRADE AND THE EXPOSED KING (Danya build, 2026-12-07).
//
// His "don't trade queens: the ending is better, but go for mate" and "trading
// queens favours the side under attack": one king is out of its home and not
// castled, stuck in the middle with the queens still on, and a queen trade is
// on the board. The side against that king keeps the queens; the side with it
// wants them off. Existing reads do not cover it: `practicalReads` judges a
// queen trade the student made by the material lead, `simplifyAhead` says
// trade when three points up, `kingSiege` counts attackers on a king. None
// ties the queen trade to a king left in the middle.
//
// chess.js and the legal exchange only. Both queens on, material within two
// points. The exposed king: off its back rank, on the b- to g-files. The
// trade: the side to move can take the other queen, or step its queen to a
// square that hits the other queen where taking it wins nothing.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { sideMaterial } from './pieceValues';

export interface KeepQueens { exposed: Color; king: Square; trade: string; trader: Color }

export function keepQueens(fen: string): KeepQueens | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck()) return null;
  const pieces = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  const queens = pieces.filter((p) => p.type === 'q');
  if (queens.length !== 2 || queens[0].color === queens[1].color) return null;
  if (Math.abs(sideMaterial(fen, 'w') - sideMaterial(fen, 'b')) > 2) return null;
  let exposed: { color: Color; square: Square } | null = null;
  for (const k of pieces.filter((p) => p.type === 'k')) {
    const back = k.color === 'w' ? '1' : '8';
    if (k.square[1] !== back && 'bcdefg'.includes(k.square[0])) {
      if (exposed) return null; // both kings out: no one side's attack
      exposed = { color: k.color, square: k.square };
    }
  }
  if (!exposed) return null;
  const trader = c.turn();
  const mine = queens.find((q) => q.color === trader);
  const theirs = queens.find((q) => q.color !== trader);
  if (!mine || !theirs) return null;
  const them: Color = trader === 'w' ? 'b' : 'w';
  for (const m of c.moves({ square: mine.square, verbose: true })) {
    if (m.to === theirs.square) return { exposed: exposed.color, king: exposed.square, trade: m.san, trader };
    if (m.captured) continue;
    const a = new Chess(fen);
    a.move(m.san);
    if (a.inCheck()) continue;
    if (!a.attackers(theirs.square, trader).includes(m.to)) continue;
    if (legalSeeGainFor(a.fen(), m.to, them) > 0) continue;
    return { exposed: exposed.color, king: exposed.square, trade: m.san, trader };
  }
  return null;
}
