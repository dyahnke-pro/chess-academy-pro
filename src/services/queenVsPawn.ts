// QUEEN AGAINST A PAWN ON THE SEVENTH (Naroditsky, Pawn Races: after a race,
// one side queens and the other's pawn stands one step from promotion; the
// classic rule every endgame manual states). Kings, one queen, one pawn on its
// seventh rank with its own king beside it:
//   • a centre or knight pawn (b, d, e, g) LOSES — the queen checks and pins
//     her way in until her king can come over;
//   • a rook or bishop pawn (a, c, f, h) usually DRAWS — the defending king
//     hides in the corner and taking the pawn would be stalemate — unless the
//     stronger side's king is already close enough to help.
// With other pawns on the board (Builder b2, r4) only the drawing rule is said,
// as what that pawn ALONE would give, with the defending side's pawns that can
// still move (then the stalemate trick is gone).
// A LEAF: chess.js only. It states the rule; whether THIS position follows it
// is the tablebase's job (the drill generator keeps only positions it agrees on).
import { Chess } from 'chess.js';
import { withArticle } from '../utils/andList';

interface QueenVsPawn {
  /** The side with the queen. */
  queenSide: 'w' | 'b';
  pawn: string;
  kind: 'centre-or-knight' | 'rook-or-bishop';
  /** What the rule expects: the queen wins, or (rook/bishop pawn) a draw. */
  expect: 'win' | 'draw';
  text: string;
  /** Other pawns are on the board too (Builder b2, r4, his "queen against this
   *  pawn alone would be drawn"): the rule is said as what the pawn ALONE
   *  would give; `movers` are the defending side's other pawns that can still
   *  move, so the stalemate trick does not work now ("stalemate is not a worry
   *  here"). */
  alone?: { movers: string[] };
}

export function queenVsSeventh(fen: string): QueenVsPawn | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const all = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  const q = all.find((p) => p.type === 'q');
  if (!q || all.filter((p) => p.type !== 'k' && p.type !== 'p').length !== 1) return null;
  // The defending side's pawn on its seventh (one step from queening); every
  // other man on the board is a pawn.
  const sevenths = all.filter((p) => p.type === 'p' && p.color !== q.color && Number(p.square[1]) === (p.color === 'w' ? 7 : 2));
  if (sevenths.length !== 1) return null;
  const pawn = sevenths[0];
  const pcs = all;
  const defK = pcs.find((p) => p.type === 'k' && p.color === pawn.color);
  if (!defK) return null;
  const near = Math.max(Math.abs(defK.square.charCodeAt(0) - pawn.square.charCodeAt(0)), Math.abs(Number(defK.square[1]) - Number(pawn.square[1]))) <= 1;
  if (!near) return null;
  const file = pawn.square[0];
  const rookOrBishop = 'acfh'.includes(file);
  const queenSide = q.color;
  const kind = rookOrBishop ? 'rook-or-bishop' : 'centre-or-knight';
  const fileWord = file === 'a' || file === 'h' ? 'rook' : file === 'c' || file === 'f' ? 'bishop' : file === 'b' || file === 'g' ? 'knight' : 'centre';
  const text = rookOrBishop
    ? `A queen against ${withArticle(fileWord)} pawn on the seventh is usually a draw: the defending king runs into the corner, and taking the pawn would be stalemate — unless the queen's king is close enough to help.`
    : `A queen against ${withArticle(fileWord)} pawn on the seventh wins: check, then pin or block, force the king in front of its own pawn, and every tempo that buys brings the queen's king one step closer.`;
  const others = all.filter((p) => p.type === 'p' && p.square !== pawn.square);
  if (others.length === 0) return { queenSide, pawn: pawn.square, kind, expect: rookOrBishop ? 'draw' : 'win', text };
  // Other pawns on the board: only the drawing case teaches anything (a
  // centre or knight pawn loses alone, and with more pawns it is no rule).
  if (!rookOrBishop) return null;
  const turn = new Chess(fen.replace(/ [wb] /, ` ${pawn.color} `).replace(/ ([KQkq-]+) [a-h1-8-]+ /, ' $1 - '));
  const movers = [...new Set(turn.moves({ verbose: true }).filter((m) => m.piece === 'p' && m.from !== pawn.square).map((m) => m.from))].sort();
  const aloneText = movers.length
    ? `Against the ${fileWord} pawn on ${pawn.square} alone, a queen would only draw: the king hides in the corner and taking the pawn is stalemate. Here stalemate is no worry, since the pawns on ${movers.join(' and ')} can still move.`
    : `Against the ${fileWord} pawn on ${pawn.square} alone, a queen would only draw: the king hides in the corner and taking the pawn is stalemate.`;
  return { queenSide, pawn: pawn.square, kind, expect: 'draw', text: aloneText, alone: { movers } };
}
