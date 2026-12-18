// v6b #101 (Sicilian ply 29): b6 is Black's worst weak spot, and if it falls
// White has three queenside pawns against one.
import { describe, it, expect } from 'vitest';
import { readEveryComputer } from './boardBundle';
import type { EngineLine } from './engineLineRead';
import { ledgerText, pictureConclusions } from './pictureLedger';

const FEN = '3r1rk1/1bqnbppp/pp1p1n2/4p1B1/P1N1P3/2N1Q2P/1PP2PP1/R2R1BK1 b - - 1 15';
const LINES: EngineLine[] = [
  { moves: ['d8b8', 'e3e1', 'f8e8', 'c4e3', 'b8c8', 'f1c4', 'd7c5', 'g5f6', 'e7f6', 'c3d5'], cp: 142, mate: null },
  { moves: ['b7a8', 'g5h4', 'c7b8', 'h4f6', 'e7f6', 'c4d6', 'g7g6', 'd6c4', 'f6e7', 'c3d5'], cp: 150, mate: null },
  { moves: ['g7g6', 'g1h1', 'b7c6', 'f2f3', 'b6b5', 'a4b5', 'c6b5', 'g5f6', 'd7f6', 'c3b5'], cp: 153, mate: null },
];

describe('the weak wing pawn whose loss gives the other side the wing', () => {
  it('b6: if it falls, they have three queenside pawns against one', () => {
    const facts = readEveryComputer({ fen: FEN, student: 'b', lines: LINES, rating: 1800, history: [], priorMove: null, priorMoveSeat: null, priorLines: null });
    const c = pictureConclusions(facts, FEN, LINES);
    const text = ledgerText(c!.ledger, 'b') ?? '';
    expect(text).toContain('If that pawn is lost, they have three queenside pawns against one.');
  });
});
