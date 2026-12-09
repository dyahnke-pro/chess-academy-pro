// compensation — WHO IS BETTER, AND WHAT PAYS FOR IT (WO-OPENINGS-
// REWRITE-01 composer, 2026-11-12: the writers say "a pawn down but slightly
// better", "roughly level despite being a pawn down"). Said only when the
// material and the engine disagree — a side down material and still level or
// better — and only with a reason the board shows: a development lead, a king
// left in the middle, the bishop pair, an advanced passed pawn. No board
// reason, no line: the eval alone is not a why (G0).
//
// PURE: the board, the engine's number and chess.js. Dual use: the same
// assessment a lesson explains is the one a student's gambit is judged by.
import { Chess, type Color } from 'chess.js';
import { developedMinorCount } from './development';
import { quietBalance } from './material';
import { materialBalance } from './pieceValues';
import { evalBand, evalBandWords } from './evalBand';
import { initiativeRead } from './initiativeRead';
import { boardEdgeWords } from '../utils/countWords';
import { renderCompQueens } from './teachingSentence';

export interface Assessment {
  /** Whose compensation it is, from the student's seat. */
  who: 'you' | 'they';
  /** Pawns the compensated side is down (1, 2, …). */
  down: number;
  /** The band in words for the compensated side ("level", "slightly better"). */
  band: string;
  reasons: string[];
  squares: string[];
  text: string;
}

const kingOf = (board: Chess, c: Color): string | null => board.board().flat().find((p) => p && p.type === 'k' && p.color === c)?.square ?? null;
// A king tucked in the corner is castled too: g1 → h1 after O-O, c1 → b1 →
// a1 after O-O-O (Danya's article board, mastering the queen sacrifice #2:
// White's king on h1, Black's on e8, two pawns down — "the compensation is
// real", and the read found no reason because h1 did not count).
const castled = (sq: string | null, c: Color): boolean => !!sq && sq[1] === (c === 'w' ? '1' : '8') && 'abcgh'.includes(sq[0]);
const middle = (sq: string | null): boolean => !!sq && 'de'.includes(sq[0]);
const bishops = (board: Chess, c: Color): number => board.board().flat().filter((p) => p && p.type === 'b' && p.color === c).length;
const NUM = ['no', 'one', 'two', 'three', 'four'];

/** The assessment after a move, on `fenAfter`, with the engine's value of it
 *  from the student's seat (cp) and the engine's line from there (UCI, the
 *  side to move first). Null unless one side is down material and still level
 *  or better, with a board reason for it (`compensationReasons`, or the
 *  initiative in the line, `initiativeRead`) — and null while a trade is still
 *  going: when the line's next move is a capture or a check, the material on
 *  the board is not the material the position settles on (Bxg5 said "two
 *  pawns down" with …Qxg5 Qxg5 to come). No line, no read. */
/** One MultiPV line after the move: its moves (UCI, side to move first) and
 *  its value from the student's seat. */
export interface CompLine { moves: readonly string[]; studentCp: number }

/** The ply (1-based) at which both queens are off the board walking `moves`
 *  from `fen`, within `max` plies; null when they stay on or a move fails. */
function queensOffAt(fen: string, moves: readonly string[], max: number): number | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  for (let k = 0; k < Math.min(moves.length, max); k += 1) {
    try { c.move({ from: moves[k].slice(0, 2), to: moves[k].slice(2, 4), promotion: moves[k].slice(4, 5) || undefined }); } catch { return null; }
    if (c.findPiece({ type: 'q', color: 'w' }).length === 0 && c.findPiece({ type: 'q', color: 'b' }).length === 0) return k + 1;
  }
  return null;
}
const sanOf = (fen: string, moves: readonly string[], n: number): string[] => {
  const out: string[] = [];
  try { const c = new Chess(fen); for (const u of moves.slice(0, n)) out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4, 5) || undefined }).san); } catch { /* */ }
  return out;
};

export function compensation(fenAfter: string, student: Color, studentCp: number, line: readonly string[], lines: readonly CompLine[] = []): Assessment | null {
  let board: Chess;
  try { board = new Chess(fenAfter); } catch { return null; }
  const first = line[0];
  if (!first) return null;
  try {
    const m = new Chess(fenAfter).move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first.slice(4, 5) || undefined });
    if (m.captured || m.san.includes('+') || m.san.includes('#')) return null;
  } catch { return null; }
  // DOWN IS WHAT THE BOARD AND THE QUIET COUNT AGREE ON (blind grade
  // 2026-11-13): the quiet count takes the capture on offer, so after O-O in
  // the Ruy (…Nxe4 on offer, won straight back) it called a level board "a
  // pawn down", and a pawn on offer counted twice. The smaller of the two,
  // and only when both say the same side is down.
  const quiet = quietBalance(fenAfter); // White-positive, the capture on offer counted
  const raw = materialBalance(fenAfter);
  const bal = Math.sign(quiet) === Math.sign(raw) ? Math.sign(raw) * Math.min(Math.abs(quiet), Math.abs(raw)) : 0;
  const mine = student === 'w' ? bal : -bal;
  let comp: Color | null = null; let down = 0;
  if (mine <= -1 && studentCp >= -50) { comp = student; down = Math.round(-mine); }
  else if (mine >= 1 && studentCp <= 50) { comp = student === 'w' ? 'b' : 'w'; down = Math.round(mine); }
  if (!comp || down < 1) return null;
  const other: Color = comp === 'w' ? 'b' : 'w';
  const { reasons, squares } = compensationReasons(board, comp, student);
  // THE INITIATIVE PAYS TOO (WO-DANYA-READS-01 #2, his "White's initiative
  // rages on" two pawns down): the compensated side making the threats in the
  // engine's own line.
  const ini = initiativeRead(fenAfter, [{ moves: line }]);
  if (ini && ini.side === comp) {
    reasons.push(`${comp === student ? 'you have' : 'they have'} the initiative`);
    for (const sq of ini.squares) if (!squares.includes(sq)) squares.push(sq);
  }
  if (!reasons.length) return null;
  const compCp = comp === student ? studentCp : -studentCp;
  const band = evalBandWords(evalBand(compCp), compCp >= 0 ? 'better' : 'worse');
  const who = comp === student ? 'you' : 'they';
  const pawns = down === 1 ? 'a pawn' : `${NUM[down] ?? down} pawns`;
  const bandWords = band === 'level' ? 'it is about level' : `${who === 'you' ? "you're" : "they're"} ${band}`;
  const why = reasons.length === 1 ? reasons[0] : `${reasons.slice(0, -1).join(', ')} and ${reasons.at(-1)}`;
  // A deficit the board shows as a mix of pieces is named by its pieces, from
  // the side that has more ("They're up material: a piece for a pawn") —
  // "two pawns down" for a knight given for a pawn counted points, not pawns.
  const words = boardEdgeWords(fenAfter, other, down);
  const head = words.startsWith('material:')
    ? `${who === 'you' ? "They're" : "You're"} up ${words}`
    : `${who === 'you' ? "You're" : "They're"} ${pawns} down`;
  // Both queens on and the pay is the attack (their king in the middle, or the
  // initiative): the queen trade decides it, so say which side wants it.
  const attackPays = reasons.some((r) => r.includes('king is still in the middle') || r.includes('the initiative'));
  const queensOn = board.findPiece({ type: 'q', color: 'w' }).length > 0 && board.findPiece({ type: 'q', color: 'b' }).length > 0;
  // WHICH SIDE WANTS THE QUEENS — PROVEN, never assumed (bc8,
  // Lkxw7bVvnHs#64: "a queen trade would be bad for them" was said where the
  // engine's own line trades queens, …Qa5 Qxa5 Nxa5, and keeps the gambiteer
  // a pawn and a half up with the other king stuck in the middle). Said only
  // from the engine's lines: a line that takes the queens off a pawn or more
  // worse for the compensated side while the best line keeps them on (the
  // trade is bad for them); or the best line, or one within a third of a pawn
  // of it, trading queens with the compensated side still better (the attack
  // goes on without them, his "queens off does not end the attack").
  let queens = '';
  if (attackPays && queensOn && compCp >= -50 && lines.length) {
    const compOf = (l: CompLine): number => (comp === student ? l.studentCp : -l.studentCp);
    const top = lines[0];
    const bestOff = queensOffAt(fenAfter, top.moves, 8);
    const keptOff = lines.find((l) => compOf(top) - compOf(l) <= 30 && queensOffAt(fenAfter, l.moves, 8) !== null && compOf(l) >= 50);
    const badOff = lines.find((l) => l !== top && queensOffAt(fenAfter, l.moves, 6) !== null && compOf(top) - compOf(l) >= 100);
    if (keptOff) {
      const at = queensOffAt(fenAfter, keptOff.moves, 8) ?? 0;
      queens = ` ${renderCompQueens({ who, kept: { trade: sanOf(fenAfter, keptOff.moves, at), comp: compOf(keptOff), first: fenAfter.split(' ')[1] === student ? 'you' : 'they', fen: fenAfter } })}`;
    } else if (bestOff === null && badOff) queens = ` ${renderCompQueens({ who, kept: null })}`;
  }
  const text = `${head}, but ${bandWords}: ${why}.${queens}`;
  return { who, down, band, reasons, squares, text };
}

/** WHAT PAYS FOR MATERIAL, read off the board (the one list: `compensation`
 *  and `gambitIdea` both say it): a development lead of two pieces, the other
 *  king still in the middle while this side has castled, the bishop pair, an
 *  advanced passed pawn. Worded from the student's seat. */
export function compensationReasons(board: Chess, comp: Color, student: Color, minLead = 2): { reasons: string[]; squares: string[] } {
  const other: Color = comp === 'w' ? 'b' : 'w';
  const reasons: string[] = []; const squares: string[] = [];
  const lead = developedMinorCount(board, comp) - developedMinorCount(board, other);
  if (lead >= minLead) reasons.push(`${comp === student ? "you're" : "they're"} ${lead === 1 ? 'a piece' : `${NUM[lead] ?? lead} pieces`} ahead in development`);
  const ok = kingOf(board, other);
  if (middle(ok) && castled(kingOf(board, comp), comp)) { reasons.push(`${comp === student ? 'their' : 'your'} king is still in the middle`); if (ok) squares.push(ok); }
  if (bishops(board, comp) === 2 && bishops(board, other) < 2) reasons.push(`${comp === student ? 'you have' : 'they have'} the bishop pair`);
  for (const row of board.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color !== comp) continue;
    const rank = Number(p.square[1]); const adv = comp === 'w' ? rank >= 5 : rank <= 4;
    if (!adv) continue;
    const passed = !board.board().flat().some((q) => q && q.type === 'p' && q.color === other && Math.abs(q.square.charCodeAt(0) - p.square.charCodeAt(0)) <= 1 && (comp === 'w' ? Number(q.square[1]) > rank : Number(q.square[1]) < rank));
    if (passed) { reasons.push(`${comp === student ? 'your' : 'their'} passed pawn on ${p.square}`); squares.push(p.square); }
  }
  return { reasons, squares };
}
