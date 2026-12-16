// Mirror build 8 (-FRuDd_oXz4) #232: …Ng4+ hxg4 …Qxe4 wins the bishop back, and White's queen on h5 is
// left doing nothing — it hits nothing loose, and no square it can safely go to does either.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { tryLines, queenOutOfPlay } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('the queen left out of play after a win (#232)', () => {
  const FEN = 'r1b2rk1/p1p1q1pp/1p1p4/3Pn2Q/2P1B3/4B1PP/P1P2P1K/R4R2 b - - 0 16';
  const FAN: L[] = [
    { moves: ['e5g4', 'h3g4', 'e7e4', 'h2h3', 'c8d7', 'a1d1', 'e4f3', 'd1e1', 'f8f5', 'e3g5'], cp: -222 },
    { moves: ['g7g6', 'h5e2', 'e7d7', 'e4g2', 'c8a6', 'f1e1', 'a8e8', 'e2d1'], cp: 49 },
  ];
  it('…Ng4+ hxg4 …Qxe4: the bishop is won back and your queen on h5 is out of play', () => {
    expect(said(FEN, FAN)).toContain('If …Ng4+ hxg4 …Qxe4, they win back your bishop on e4. Your queen on h5 is out of play there: it hits nothing loose of theirs, and every square it can safely reach is on the g- or h-file.');
  });
  it('the board read itself: the queen on h5 after …Qxe4', () => {
    const b = new Chess(FEN);
    for (const m of ['Ng4+', 'hxg4', 'Qxe4']) b.move(m);
    expect(queenOutOfPlay(b, 'w')).toEqual({ piece: 'q', square: 'h5', color: 'w' });
  });
  it('not said of a queen that hits a loose pawn (Qh5 against an unguarded e5)', () => {
    const b = new Chess();
    for (const m of ['e4', 'e5', 'Qh5', 'Nf6']) b.move(m);
    b.undo();
    expect(queenOutOfPlay(b, 'w')).toBeNull();
  });
  it('not said of a queen in the middle that merely hits nothing loose (their queen on e7)', () => {
    const b = new Chess('r1b2rk1/p1p1qppp/1p1p2n1/2nPp2P/2P1P3/3BB1P1/P1P2P1K/R2Q1RN1 b - - 0 16');
    expect(queenOutOfPlay(b, 'b')).toBeNull();
  });
  it('not said when the queen can come back off the wing: no pawn on g4 cutting the e2-h5 diagonal', () => {
    const b = new Chess('r1b2rk1/p1p3pp/1p1p4/3P3Q/2P1q3/4B1P1/P1P2PK1/R4R2 w - - 0 18');
    expect(queenOutOfPlay(b, 'w')).toBeNull();
  });
});
