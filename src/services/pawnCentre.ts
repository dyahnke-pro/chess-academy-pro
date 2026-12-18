// pawnCentre — WHO OWNS THE CENTRE WITH PAWNS (Danya have-check, 2026-11-19).
//
// Danya names a pawn centre as a standing fact of the position: "Black has
// built an impressive pawn center" (Carlsen–Anand, Black's d5 and e5), "White
// has a menacing pawn centre" (his own game, White's d4 with e3-e4 coming). No
// computer said it: the structure reads name chains, holes and breaks, never
// the plain fact that one side's pawns stand in the centre and the other side
// has nothing there to contest them.
//
// The read, chess.js only:
//   - a side's CENTRE PAWNS are its pawns on d- and e-file squares of its own
//     fourth rank (d4/e4 for White, d5/e5 for Black);
//   - a pawn on its third rank behind an EMPTY centre square JOINS the centre
//     when that push is not met by an enemy pawn capture (e3 behind e4);
//   - the side has a pawn centre when it has one centre pawn and at least two
//     with the joiners, and the other side has NO pawn on d4, e4, d5 or e5.
// WHY it matters is computed too: the squares those pawns take from the other
// side's pieces (their diagonal captures into the enemy half).
//
// Measured over the 209 Danya boards: it fires on 6 (2 of the 5 boards where he
// speaks of the centre; the other 4 are boards where one side's d/e duo stands
// unopposed). The three centre ideas it misses are about PIECES on central
// squares, which this read deliberately does not claim.
import { Chess, type Color, type Square } from 'chess.js';
import { andList, countWord } from '../utils/andList';
import { withMover } from '../utils/sideToMove';
import { homeSquaresOf } from './development';

export interface PawnCentre {
  side: Color;
  /** The side's pawns standing on its fourth-rank centre squares. */
  pawns: Square[];
  /** Third-rank pawns that can push safely into the centre. */
  joins: Square[];
  /** Squares in the enemy half the centre pawns cover (taken from their pieces). */
  takes: Square[];
  text: string;
  squares: Square[];
}

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function pawnOf(c: Chess, sq: string, col: Color): boolean {
  const p = c.get(sq as Square);
  return !!p && p.type === 'p' && p.color === col;
}

function pawnHits(c: Chess, sq: string, by: Color): boolean {
  return c.attackers(sq as Square, by).some((a) => c.get(a)?.type === 'p');
}

function pawnCaptureSquares(sq: Square, col: Color): Square[] {
  const f = sq.charCodeAt(0);
  const r = Number(sq[1]) + (col === 'w' ? 1 : -1);
  const out: Square[] = [];
  for (const df of [-1, 1]) {
    const ff = f + df;
    if (ff >= 97 && ff <= 104 && r >= 1 && r <= 8) out.push(`${String.fromCharCode(ff)}${r}` as Square);
  }
  return out;
}

function centreOf(c: Chess, col: Color): { pawns: Square[]; joins: Square[] } {
  const r4 = col === 'w' ? 4 : 5;
  const r3 = col === 'w' ? 3 : 6;
  const pawns = (['d', 'e'] as const).map((f) => `${f}${r4}` as Square).filter((s) => pawnOf(c, s, col));
  const joins = (['d', 'e'] as const)
    .filter((f) => !c.get(`${f}${r4}` as Square) && pawnOf(c, `${f}${r3}`, col) && !pawnHits(c, `${f}${r4}`, other(col)))
    .map((f) => `${f}${r3}` as Square);
  return { pawns, joins };
}

/** Squares on one rank whose files run without a gap (sorted by file). */
function isRow(sqs: readonly Square[]): boolean {
  return sqs.every((q, i) => q[1] === sqs[0][1] && (i === 0 || q.charCodeAt(0) === sqs[i - 1].charCodeAt(0) + 1));
}

/** How the side without a centre can still hit it (video 4, the Modern: the
 *  centre given up, then hit by …Bg7 and the …c5/…e5 breaks). `pieces`: a
 *  knight or bishop still at home whose one move lands on a square from which
 *  it attacks a centre pawn; `breaks`: a pawn push (one step, or two from its
 *  start) onto a square from which the pawn attacks a centre pawn. SAN, sorted. */
function hitsOnCentre(c: Chess, side: Color, pawns: readonly Square[]): { pieces: string[]; breaks: string[] } {
  const foe = other(side);
  const partsFen = withMover(c.fen(), foe) ?? '';
  let b: Chess;
  try { b = new Chess(partsFen); } catch { return { pieces: [], breaks: [] }; }
  if (b.inCheck()) return { pieces: [], breaks: [] };
  const home: readonly string[] = [...homeSquaresOf('n', foe), ...homeSquaresOf('b', foe)];
  const pieces = new Set<string>(); const breaks = new Set<string>();
  for (const m of b.moves({ verbose: true })) {
    if (m.captured || m.san.includes('+')) continue;
    const isMinor = (m.piece === 'n' || m.piece === 'b') && home.includes(m.from);
    if (!isMinor && m.piece !== 'p') continue;
    const a = new Chess(partsFen);
    a.move(m.san);
    if (!pawns.some((p) => a.attackers(p, foe).includes(m.to))) continue;
    (m.piece === 'p' ? breaks : pieces).add(m.san);
  }
  return { pieces: [...pieces].sort(), breaks: [...breaks].sort() };
}

/** The pawn centre one side owns unopposed, or null. `student` decides "you" / "they". */
export function pawnCentre(fen: string, student: Color): PawnCentre | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  for (const side of ['w', 'b'] as Color[]) {
    const { pawns, joins } = centreOf(c, side);
    if (pawns.length < 1 || pawns.length + joins.length < 2) continue;
    if ((['d4', 'e4', 'd5', 'e5'] as Square[]).some((s) => pawnOf(c, s, other(side)))) continue;
    const takes = [...new Set(pawns.flatMap((p) => pawnCaptureSquares(p, side)))].sort();
    const mine = side === student;
    // One perspective (CLAUDE.md): the opponent is "their", never a colour.
    const owner = mine ? 'Your' : 'Their';
    const foe = mine ? 'They have' : 'You have';
    // Two centre pawns are named by their files ("your d- and e-pawns"), the
    // way a player says them; the board lights their squares.
    const pawnWord = pawns.length === 1 ? `pawn on ${pawns[0]}` : `${pawns.map((p) => p[0]).join('- and ')}-pawns`;
    const joinClause = joins.length
      ? `, and ${andList(joins.map((j) => `the pawn on ${j}`))} can step up beside it`
      : '';
    // A person names a row of squares by its ends ("the four squares from c5
    // to f5"), never square by square; the board lights each one.
    const taken = takes.length >= 3 && isRow(takes) ? `the ${countWord(takes.length)} squares from ${takes[0]} to ${takes[takes.length - 1]}` : andList(takes);
    const text = `${owner} ${pawnWord} ${pawns.length === 1 ? 'holds' : 'hold'} the centre${joinClause}. ${foe} no centre pawn to challenge ${pawns.length === 1 ? 'it' : 'them'}, and ${pawns.length === 1 ? 'it takes' : 'they take'} ${taken} away from ${mine ? 'their' : 'your'} pieces.`;
    const hit = hitsOnCentre(c, side, pawns);
    const them = pawns.length === 1 ? 'it' : 'them';
    const dot = side === 'w' ? '…' : '';
    const hitText = hit.pieces.length || hit.breaks.length
      ? ` ${mine ? 'They' : 'You'} can still hit ${them}${hit.pieces.length && hit.breaks.length ? ' with pieces and pawns' : ''}: ${[
        hit.pieces.length ? `${andList(hit.pieces.map((x) => `${dot}${x}`))} ${hit.pieces.length === 1 ? 'aims' : 'aim'} at ${them}` : '',
        hit.breaks.length ? `${andList(hit.breaks.map((x) => `${dot}${x}`))} ${hit.breaks.length === 1 ? 'strikes' : 'strike'} at ${them}` : '',
      ].filter(Boolean).join(', and ')}.`
      : '';
    return { side, pawns, joins, takes, text: text + hitText, squares: [...new Set([...pawns, ...joins, ...takes])] };
  }
  return null;
}
