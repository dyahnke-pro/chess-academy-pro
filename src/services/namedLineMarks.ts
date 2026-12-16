/**
 * THE MARKS A REVIEW BEAT'S WORDS CALL FOR, EACH ON ITS OWN BOARD (G6, the
 * Learn-focus marks rule: every move a spoken line names gets an arrow, a line
 * played out is arrowed move by move). The one resolver (`namedMarks`) reads
 * every named move on the board it is played on; this splits what it found
 * into the arrows the board on screen carries and the lines the walk plays
 * out ply by ply — each ply through the arrow door on the board before it.
 * Flattening a line onto the board on screen drew 1,789 of the locked game's
 * line moves as plain arrows there, 150 of them from an empty square or the
 * other side's piece (Review marks check 2026-12-16).
 */
import type { BoardArrow } from '../types';
import { admitArrow, admitArrows } from './arrowDoor';
import { namedMarks } from './learnBoardTeaching';

export interface NamedLineMark {
  /** The line's arrows, its moves in order. */
  arrows: BoardArrow[];
  /** Each ply as the mark schedule takes it: the move and the board before it. */
  moves: Array<{ from: string; to: string; fen: string }>;
  /** The sentence that says the line. */
  said: string;
}

export function namedLineMarks(
  narration: string | null,
  fenAfter: string,
  fenBefore: string | null,
  studentColor: 'white' | 'black',
): { arrows: BoardArrow[]; lines: NamedLineMark[] } {
  if (!narration) return { arrows: [], lines: [] };
  const viewer: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const m = namedMarks(narration, fenAfter, viewer, fenBefore);
  const arrows = admitArrows(m.onScreen, { fen: fenAfter, studentColor }).arrows;
  const lines: NamedLineMark[] = [];
  for (const l of m.lines) {
    const drawn = l.plies.flatMap((c) => {
      const a = c.fen ? admitArrow(c, { fen: c.fen, studentColor }) : null;
      return a && c.fen ? [{ a, move: { from: c.from, to: c.to, fen: c.fen } }] : [];
    });
    // A line drawn only in part would show moves out of order: all or nothing.
    // One ply is a line too when it is played on another board than the one
    // shown (the alternative whose piece has since moved).
    const another = drawn.length === 1 && drawn[0].move.fen.split(' ')[0] !== fenAfter.split(' ')[0];
    if (drawn.length === l.plies.length && (drawn.length >= 2 || another)) lines.push({ arrows: drawn.map((d) => d.a), moves: drawn.map((d) => d.move), said: l.said });
  }
  return { arrows, lines };
}
