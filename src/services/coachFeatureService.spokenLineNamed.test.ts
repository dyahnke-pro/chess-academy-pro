import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { segmentMarks } from './coachFeatureService';

// THE SPOKEN LINE IS DRAWN AS FAR AS ITS WORDS NAME IT (G8.5 rule 3). The
// Review marks check with the mirror key on (2026-12-16, the locked game)
// found 73 line arrows the words never named: a held fact's whole line drawn
// over words about something else, a line drawn because it began with the
// move just played, every ply of a line drawn when the words named two.
// Rows: the app's own Review walk on that game (segments as recorded).
type Row = { narration: string; fenBefore: string; fenAfter: string; classification: string | null; bestMoveUci: string | null; spokenLine: string[]; lineStart: string | null; said: string | null };
const ROWS: Record<string, Row> = {
 "14": {
  "narration": "Their Bxc3 cuts both ways for them: taking back doubles your pawns, but it hands you the bishop pair.",
  "fenBefore": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQ1RK1 b kq - 1 7",
  "fenAfter": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/4P3/2bB1N2/PPP2PPP/R1BQ1RK1 w kq - 0 8",
  "classification": "good",
  "bestMoveUci": "b4c3",
  "spokenLine": [
   "b4c3",
   "b2c3"
  ],
  "lineStart": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQ1RK1 b kq - 1 7",
  "said": "Their Bxc3 cuts both ways for them: taking back doubles your pawns, but it hands you the bishop pair."
 },
 "15": {
  "narration": "\u2026Ng6 is the engine's own choice here, and the game stays about level. Roughly balanced \u2014 their king is still in the middle, you have the bishop pair, which waits for the locked centre to open, your pawns are doubled on the c-file and your pawn on a2 stands alone, a damaged structure. Your three pawns on the queenside, a2, c2 and c3, stand on only two files because of the doubled c-pawns. Against their three there, pushing them cannot make a passed pawn, so that wing gives you no pawn play. That was an only-move position and you solved it. Learn the feel of them: when just one move keeps the balance, it is worth every second you can give it.",
  "fenBefore": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/4P3/2bB1N2/PPP2PPP/R1BQ1RK1 w kq - 0 8",
  "fenAfter": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/4P3/2PB1N2/P1P2PPP/R1BQ1RK1 b kq - 0 8",
  "classification": "good",
  "bestMoveUci": "b2c3",
  "spokenLine": [
   "e7g6",
   "f3d2",
   "e8g8",
   "d2c4",
   "f6d7",
   "c1a3"
  ],
  "lineStart": "r1bqk2r/ppp1nppp/3p1n2/3Pp3/4P3/2PB1N2/P1P2PPP/R1BQ1RK1 b kq - 0 8",
  "said": "Your knight on f3 has a better road. It goes d2 and then c4. There it lines up on their pawn on d6. No pawn guards it, so only pieces can."
 },
 "58": {
  "narration": "\u2026Kh7 looked natural for them, but it doesn't work: you play Rg5+ and Qxf8+ two moves later, and, a move later, you play Rg7#.",
  "fenBefore": "6k1/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R b - - 1 29",
  "fenAfter": "5k2/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R w - - 2 30",
  "classification": "good",
  "bestMoveUci": "g8f8",
  "spokenLine": [
   "g8h7",
   "g6g5",
   "h7h8",
   "e4e8",
   "f7f8",
   "e8f8",
   "h8h7",
   "g5g7"
  ],
  "lineStart": "6k1/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R b - - 1 29",
  "said": "\u2026Kh7 looked natural for them, but it doesn't work: you play Rg5+ and Qxf8+ two moves later, and, a move later, you play Rg7#."
 },
 "81": {
  "narration": "Your Re6+ was an inaccuracy. Rg1 was stronger: it would take the open g-file, where the rook belongs, and it would also line up an x-ray at their king.",
  "fenBefore": "8/p1p5/3p2kp/2pP4/5R2/8/r4PK1/4R3 w - - 2 41",
  "fenAfter": "8/p1p5/3pR1kp/2pP4/5R2/8/r4PK1/8 b - - 3 41",
  "classification": "inaccuracy",
  "bestMoveUci": "e1g1",
  "spokenLine": [
   "e1g1",
   "g6h7",
   "g2h3",
   "a2e2"
  ],
  "lineStart": "8/p1p5/3p2kp/2pP4/5R2/8/r4PK1/4R3 w - - 2 41",
  "said": "Your Re6+ was an inaccuracy. Rg1 was stronger: it would take the open g-file, where the rook belongs, and it would also line up an x-ray at their king."
 },
 "82": {
  "narration": "Their king left g6, and f7 lost its guard \u2014 your rook can jump in. \u2026Kh5 was the obvious try for them, but it doesn't hold up: you play Kg3 and Rxf3 three moves later, and, a move later, you play R3f5#. Kg3 is easy to miss: it's a quiet move, not a capture or a check. Their \u2026Kg5 hits your rook on f4, but it is no real threat: the rook steps away with Rff6, Rf7, Rf8, Rf3, Rfe4 or Rc4, safe there, and nothing else is left loose.",
  "fenBefore": "8/p1p5/3pR1kp/2pP4/5R2/8/r4PK1/8 b - - 3 41",
  "fenAfter": "8/p1p5/3pR2p/2pP2k1/5R2/8/r4PK1/8 w - - 4 42",
  "classification": "good",
  "bestMoveUci": "g6g5",
  "spokenLine": [
   "g6h5",
   "g2g3",
   "h5g5",
   "e6f6",
   "a2a3",
   "f2f3",
   "a3f3",
   "f4f3",
   "a7a5",
   "f3f5"
  ],
  "lineStart": "8/p1p5/3pR1kp/2pP4/5R2/8/r4PK1/8 b - - 3 41",
  "said": "\u2026Kh5 was the obvious try for them, but it doesn't hold up: you play Kg3 and Rxf3 three moves later, and, a move later, you play R3f5#. Kg3 is easy to miss: it's a quiet move, not a capture or a check."
 }
};

const plies = (r: Row): Array<{ uci: string; fenBefore: string; fenAfter: string }> => {
  if (!r.lineStart) return [];
  const c = new Chess(r.lineStart);
  return r.spokenLine.map((uci) => { const fenBefore = c.fen(); c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as 'q' | undefined }); return { uci, fenBefore, fenAfter: c.fen() }; });
};
const marks = (r: Row, narration = r.narration) => segmentMarks({
  narration, fenBefore: r.fenBefore, fenAfter: r.fenAfter, classification: r.classification as 'good', bestMoveUci: r.bestMoveUci,
  keySquares: [], keySquareSaid: [], planArrows: undefined, planArrowsSaid: undefined,
  spokenLineArrows: plies(r), spokenLineSaid: r.said ?? undefined,
}, 'white');
const lineKeys = (r: Row, narration?: string): string[][] => marks(r, narration).lines.map((l) => l.map((a) => `${a.startSquare}${a.endSquare}`));

describe('Review draws a spoken line only as far as its words name it', () => {
  it('a line whose sentence the narration does not carry draws nothing', () => {
    // ply 15: the knight-road fact was held; its line rode on "…Ng6" named elsewhere.
    expect(lineKeys(ROWS['15'])).toEqual([]);
  });
  it('the move just played names no line', () => {
    // ply 14: "Their Bxc3 …" names only the move on the board; "taking back" is no move.
    expect(lineKeys(ROWS['14'])).toEqual([]);
  });
  it('a line said by its key moves ("two moves later") is drawn in full between them', () => {
    // ply 58: …Kh7, Rg5+ and, two moves later, Qxf8+, then Rg7# — the line from …Kh7 to the mate.
    expect(lineKeys(ROWS['58'])).toEqual([ROWS['58'].spokenLine]);
  });
  it('otherwise only the plies the sentence names are drawn, a move named once drawn once', () => {
    const r = ROWS['58'];
    const words = 'After …Kh7, Rg5+ comes, then Qxf8+ and Rg7#.';
    expect(lineKeys({ ...r, said: null }, words)[0]).toEqual(['g8h7', 'g6g5', 'e8f8', 'g5g7']);
  });
  it('a move without "…" is White\'s when the words mark Black\'s moves', () => {
    // ply 82's line: "Rxf3" is your rook's (f4f3), not their …Rxf3 (a3f3) a move before.
    const r = ROWS['82'];
    const l = lineKeys({ ...r, said: null }, 'After …Kh5 you play Kg3, they go …Kg5, and you win with Rxf3.')[0];
    expect(l).toContain('f4f3');
    expect(l).not.toContain('a3f3');
  });
  it('one named ply on the board before is still drawn: the better move', () => {
    // ply 81: "Rg1 was stronger" — the rook has left e1 on the board shown.
    expect(lineKeys(ROWS['81'])).toEqual([['e1g1']]);
  });
  it('control: words that name the whole line draw it whole', () => {
    const r = ROWS['58'];
    const full = r.narration + ' The line: …Kh7 Rg5+ …Kh8 Qe8+ …Rf8 Qxf8+ …Kh7 Rg7#.';
    expect(lineKeys({ ...r, said: null }, full)[0]).toEqual(r.spokenLine);
  });
});
