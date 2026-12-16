// queenNet — LIST THE QUEEN'S ESCAPES (Danya speedrun hv0P 12.Nd4: "to trap
// the queen, list its escapes: everything is covered except …Qe6, so Nd4
// covers e6"; 13.Qc1: "cover b2 first"; LJa5 9…Bg4: "…Bg4 on the boxed-in
// queen").
//
// The move takes a safe square away from the other side's queen, and leaves
// it one safe square or none:
//   · the queen stands in the mover's half (it went raiding), or
//   · the move attacks it and it has no safe square left.
// A square is SAFE when the queen can go there and not be won by the legal
// exchange (the one trapped-piece rule, `trappedPiece`). The claim is the
// count of squares — never "trapped": a block or a counter-move may still
// save it, which is the engine's question, not this one.
// PURE: chess.js and the legal static exchange.
import { openSentence } from '../utils/openSentence';
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainOn } from './positionReadingService';
import { MATERIAL_VALUE } from './pieceValues';
import { sideToMoveAs } from './threatOut';
import { PIECE_NAMES } from '../types/tacticTypes';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { seatPieceWords } from './pieceRef';
import { andList } from '../utils/andList';

export interface QueenNet {
  /** Their queen. */
  queen: Square;
  queenColor: Color;
  /** The safe squares the move took away (covered by the moved piece). */
  taken: Square[];
  /** The safe squares left. */
  left: Square[];
  /** The move attacks the queen. */
  hits: boolean;
  /** The mover's piece and where it went. */
  piece: string;
  to: Square;
  /** WHO COVERS WHAT (Danya v4 g3 against …Qf4: the rook on e6 covers d6,
   *  the knights the rest): with no safe square left, each empty square the
   *  queen could step to and one of the mover's pieces that covers it, the
   *  fewest pieces first (greedy). Empty when a safe square is left. */
  cover: ReadonlyArray<{ by: Square; squares: Square[] }>;
  /** How many of the mover's pieces bear on a square the queen could go to
   *  (his "lots of pieces around the queen": the sign to count its squares). */
  crowd: number;
  key: string;
}

/** The empty squares the queen on `queen` could step to, each with one piece
 *  of `side` that covers it, as few pieces as cover them all (greedy); and
 *  how many of `side`'s pieces bear on any square it could go to. Read on a
 *  board with the queen lifted, so a piece behind it on the line counts. */
function whoCovers(fen: string, queen: Square, side: Color): { cover: Array<{ by: Square; squares: Square[] }>; crowd: number } {
  const own = sideToMoveAs(fen, side === 'w' ? 'b' : 'w');
  if (!own) return { cover: [], crowd: 0 };
  const c = new Chess(own);
  const lifted = new Chess(own);
  lifted.remove(queen);
  const empty: Square[] = [];
  const bearers = new Set<Square>();
  const by = new Map<Square, Set<Square>>();
  for (const m of c.moves({ verbose: true })) {
    if (m.from !== queen) continue;
    for (const a of lifted.attackers(m.to, side)) {
      if (lifted.get(a)?.type === 'k') continue;
      bearers.add(a);
      if (!m.captured) { const set = by.get(a) ?? new Set<Square>(); set.add(m.to); by.set(a, set); }
    }
    if (!m.captured) empty.push(m.to);
  }
  const left = new Set(empty);
  const cover: Array<{ by: Square; squares: Square[] }> = [];
  while (left.size > 0) {
    let best: Square | null = null; let n = 0;
    for (const [a, set] of by) { const k = [...set].filter((s) => left.has(s)).length; if (k > n) { n = k; best = a; } }
    if (!best) break;
    const squares = empty.filter((s) => left.has(s) && by.get(best)?.has(s));
    cover.push({ by: best, squares });
    for (const s of squares) left.delete(s);
  }
  return { cover, crowd: bearers.size };
}

/** The squares the queen on `square` can go to without being won by the
 *  legal exchange, its owner handed the move; null when the read cannot stand
 *  (the owner is in check, or the board cannot be flipped). */
export function queenSafeSquares(fen: string, square: Square): Square[] | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const q = c.get(square);
  if (!q || q.type !== 'q') return null;
  return pieceSafeSquares(fen, square);
}

/** The squares the piece on `square` can go to without being won there (the
 *  queen's read, for any piece). Null when its side is in check or no piece. */
export function pieceSafeSquares(fen: string, square: Square): Square[] | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const q = c.get(square);
  if (!q || q.type === 'k') return null;
  const own = sideToMoveAs(fen, q.color);
  if (!own) return null;
  const probe = new Chess(own);
  if (probe.inCheck()) return null;
  const out: Square[] = [];
  for (const m of probe.moves({ verbose: true })) {
    if (m.from !== square) continue;
    const a = new Chess(own);
    a.move(m.san);
    if (legalSeeGainOn(a, m.to) - (m.captured ? MATERIAL_VALUE[m.captured] : 0) < 1) out.push(m.to);
  }
  return out;
}

/** In the mover's half: ranks 1–4 for White's side, 5–8 for Black's. */
function inHalfOf(square: Square, side: Color): boolean {
  const r = Number(square[1]);
  return side === 'w' ? r <= 4 : r >= 5;
}

/** The net the move `san` on `fenBefore` draws round the other side's queen,
 *  or null. */
export function queenNet(fenBefore: string, san: string): QueenNet | null {
  let c: Chess;
  let mv;
  try { c = new Chess(fenBefore); mv = c.move(san); } catch { return null; }
  if (mv.piece === 'k' || c.inCheck()) return null;
  const them: Color = mv.color === 'w' ? 'b' : 'w';
  const fenAfter = c.fen();
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.color !== them || cell.type !== 'q') continue;
    // The queen the move took is no net; one that just captured is the
    // trade's, read by the capture.
    if (mv.captured === 'q') continue;
    const beforeSafe = queenSafeSquares(fenBefore, cell.square);
    const afterSafe = queenSafeSquares(fenAfter, cell.square);
    // One safe square left, or two when the move hits it (transcript gold
    // 2026-12-06, 21.Ng4 against …Qh6: "the queen is nearly trapped").
    if (!beforeSafe || !afterSafe || afterSafe.length > 2) continue;
    // The squares the moved piece now covers, which were safe before.
    const covered = new Set<Square>();
    for (const s of beforeSafe) if (!afterSafe.includes(s) && c.attackers(s, mv.color).includes(mv.to)) covered.add(s);
    const taken = [...covered];
    const hits = c.attackers(cell.square, mv.color).includes(mv.to);
    // A move that hits the queen counts its squares whether or not it took
    // one of them; a raid net needs a square taken.
    if (taken.length === 0 && !hits) continue;
    const raid = inHalfOf(cell.square, mv.color);
    if (afterSafe.length === 2 && !hits) continue;
    if (!((raid && afterSafe.length <= 1) || (hits && afterSafe.length <= 2))) continue;
    const who = afterSafe.length === 0 ? whoCovers(fenAfter, cell.square, mv.color) : { cover: [], crowd: 0 };
    return { queen: cell.square, queenColor: them, taken, left: afterSafe, hits, piece: mv.piece, to: mv.to, cover: who.cover, crowd: who.crowd, key: `queen-net:${cell.square}:${afterSafe.join('')}` };
  }
  return null;
}

/** Said from the student's seat (`moverIsStudent`): the mover's piece takes
 *  the squares, and what is left. Learn names no student move: the piece and
 *  its square carry it. Rotated on the board after. */
export function queenNetLine(n: QueenNet, moverIsStudent: boolean, fenAfter: string): string {
  const own = moverIsStudent ? 'your' : 'their';
  const queenOwn = moverIsStudent ? 'their' : 'your';
  const piece = PIECE_NAMES[n.piece];
  const taken = n.taken.length === 1 ? n.taken[0] : `${n.taken.slice(0, -1).join(', ')} and ${n.taken[n.taken.length - 1]}`;
  const left = n.left.length === 0
    ? 'It has no safe square left.'
    : n.left.length === 1 ? `Its only safe square left is ${n.left[0]}.`
      : `Only two safe squares are left: ${n.left[0]} and ${n.left[1]}.`;
  // Each piece by what it is (`pieceRef`): the squares that matter are the
  // ones taken and the one left; the pieces' own squares are lit, not read.
  const mover = seatPieceWords(fenAfter, n.to, own, `${own} ${piece} on ${n.to}`);
  const queen = seatPieceWords(fenAfter, n.queen, queenOwn, `${queenOwn} queen on ${n.queen}`);
  const lead = n.hits
    ? (n.taken.length ? `${cap(mover)} hits ${queen} and covers ${taken}.` : `${cap(mover)} hits ${queen}.`)
    : `${cap(queen)} is running short of squares: ${mover} covers ${taken}.`;
  // Who covers the squares the lead has not named, piece by piece.
  const said = new Set<Square>(n.taken);
  const groups = n.cover.map((g) => ({ by: g.by, squares: g.squares.filter((s) => !said.has(s)) })).filter((g) => g.squares.length > 0);
  const coverText = groups.length === 0 ? '' : ((): string => {
    // One piece a sentence: two lists of squares in one sentence read as one.
    // The moved piece is the lead's subject: what else it covers is "also".
    return groups.map((g) => ` ${cap(seatPieceWords(fenAfter, g.by, own, `${own} piece on ${g.by}`))} ${g.by === n.to ? 'also covers' : 'covers'} ${andList(g.squares)}.`).join('');
  })();
  // A CROWDED QUEEN IS THE SIGN TO COUNT (his "lots of traffic round the
  // queen"): four or more of the mover's pieces bear on its squares.
  const crowded = n.crowd >= CROWD;
  const habit = moverIsStudent
    ? crowded
      ? [`${cap(numberWord(n.crowd))} of your pieces bear on the queen's squares: a crowded queen is short of air, so count its squares.`, `With ${numberWord(n.crowd)} of your pieces bearing on its squares, the queen is short of air: count its squares.`]
      : ['List the queen\'s escapes.', 'Count the queen\'s squares.']
    : crowded
      ? [`${cap(numberWord(n.crowd))} of their pieces bear on your queen's squares: a crowded queen is short of air, so count its squares.`, `With ${numberWord(n.crowd)} of their pieces bearing on its squares, your queen is short of air: count its squares.`]
      : ['Count your queen\'s squares before it goes raiding.', 'List your queen\'s escapes.'];
  return rotateStem([
    `${lead} ${left}${coverText}`,
    `${habit[0]} ${lead} ${left}${coverText}`,
    `${lead} ${left}${coverText} ${habit[1]}`,
  ], stemKeyOf(fenAfter));
}

/** Four of the mover's pieces bearing on the queen's squares: a crowd. */
const CROWD = 4;
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function numberWord(k: number): string { return NUMBER_WORDS[k] ?? String(k); }

function cap(s: string): string {
  return openSentence(s);
}

/** THE QUEEN NEARLY TRAPPED (his "the h6 queen is nearly trapped"): a queen
 *  hit by a lesser piece that has one or two squares it can go to without
 *  being won (none is `trappedPiece`'s). Built on this file's safe-square read. Read on the board as it stands, either queen. */
export interface QueenCornered { side: Color; queen: Square; hitter: Square; hitterPiece: string; safe: Square[] }

export function queenCornered(fen: string): QueenCornered[] {
  return pieceCornered(fen).filter((p) => p.piece === 'q').map((p) => ({ side: p.side, queen: p.square, hitter: p.hitter, hitterPiece: p.hitterPiece, safe: p.safe }));
}

/** A PIECE SHORT OF SQUARES (his "gather the data first: the bishop hangs and
 *  has few squares"): any piece but a pawn or king, hit by something cheaper,
 *  with one or two squares it can go to without being won (none is
 *  `trappedPiece`'s). One path for every piece: `queenCornered` is its queen
 *  rows. Either side, the board as it stands. */
export interface PieceCornered { side: Color; square: Square; piece: string; hitter: Square; hitterPiece: string; safe: Square[] }
export function pieceCornered(fen: string): PieceCornered[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: PieceCornered[] = [];
  for (const x of c.board().flat()) {
    if (!x || x.type === 'p' || x.type === 'k') continue;
    const them: Color = x.color === 'w' ? 'b' : 'w';
    // hit by something cheaper (a queen: by anything but a queen or the king)
    const hitters = c.attackers(x.square, them).filter((s) => { const p = c.get(s); return !!p && p.type !== 'k' && MATERIAL_VALUE[p.type] < MATERIAL_VALUE[x.type]; });
    if (hitters.length === 0) continue;
    const safe = pieceSafeSquares(fen, x.square);
    if (!safe || safe.length === 0 || safe.length > 2) continue;
    out.push({ side: x.color, square: x.square, piece: x.type, hitter: hitters[0], hitterPiece: c.get(hitters[0])?.type ?? 'p', safe });
  }
  return out;
}
