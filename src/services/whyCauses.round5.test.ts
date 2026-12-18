// ROUND 4's READERS (the census, persona order) ON DAVID'S 400 MOMENTS
// (2026-12-18): each board a real moment; the first three fail on the first
// draft of the readers.
import { describe, expect, it } from 'vitest';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';
import { conceptPhrase } from './conceptNames';
import { Chess } from 'chess.js';

const find = (fen: string, good: string[], other: string[], cost: number | null, reader: string) => boardCauses(fen, good, other, cost, NO_BOARD_CONTEXT).find((b) => b.reader === reader) ?? null;

describe('round 4 readers on real boards', () => {
  it('…c6 does not "double" c-pawns that were doubled already (c7 and c5)', () => {
    const fen = 'r2r4/1qpbk3/3p1p1b/pNpPp1pP/P1P1P1P1/2R2P2/KP1QB3/7R b - - 6 33';
    expect(find(fen, ['d8b8', 'e2d1', 'e7f8', 'a2b1', 'b7c8', 'c3e3'], ['c7c6', 'd5c6', 'b7c6', 'c3b3', 'd7e6', 'h1d1'], 163, 'pawn-damage')).toBeNull();
  });
  it('gxh3 doubles the h-pawns where Qxh3 does not (true, kept)', () => {
    const fen = 'r2q1bnr/ppp3k1/2np2pp/3N4/4P3/5Q1b/PPP2PPP/R1B1K2R w KQ - 0 14';
    expect(find(fen, ['f3h3', 'd8c8', 'h3b3', 'g7h7', 'c1d2', 'f8g7'], ['g2h3', 'd8d7', 'f3b3', 'a8e8', 'c1e3', 'e8e4'], 87, 'pawn-damage')?.failsPast).toBe('doubled your pawns on the h-file');
  });
  it('an aim their reply blocks at once is not the reason (…Bf5, g4)', () => {
    const fen = 'r4rk1/pppq2p1/2n1b2p/2Pp4/5p2/2P2NPP/PP3PBK/R2Q1R2 b - - 0 16';
    expect(find(fen, ['e6f5', 'g3g4', 'f5e4', 'f1e1', 'a8e8', 'd1d2'], ['f8f5', 'g3g4', 'f5f8', 'b2b4', 'a8e8', 'f1e1'], 154, 'shield-aim')).toBeNull();
  });
  it('"an x-ray", never "a x-ray"', () => {
    expect(conceptPhrase('motif:x-ray')).toBe('an x-ray');
  });
  it('the pawn break strikes the pawn it hits (…d5 against …d6, e4)', () => {
    const fen = 'r1bqkb1r/pppp1pp1/2n2p1p/8/4P3/3P1N2/PPP2PPP/RN1QKB1R b KQkq - 2 5';
    expect(find(fen, ['d7d5', 'e4d5', 'd8d5', 'd3d4', 'g7g5', 'b1c3'], ['d7d6', 'd3d4', 'c6e7', 'f1b5', 'c7c6', 'b5d3'], 62, 'own-break')?.job).toBe('strikes at their pawn on e4 with a pawn break');
  });
  it('their fork trick taken away (Philidor, Bb3) and the king off the file their rook aims down: controls', () => {
    const c = new Chess();
    for (const m of 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Be7 Nc3 Nf6 Bc4 O-O'.split(' ')) c.move(m);
    expect(find(c.fen(), ['c4b3', 'f8e8'], ['a2a3', 'f8e8'], null, 'fork-trick')?.job).toBe('takes away their fork trick');
    expect(find('4r1k1/8/8/3p4/4P3/8/8/1N2K2R w K - 0 12', ['e1g1', 'g8f8'], ['b1c3', 'g8f8'], null, 'central-king')?.job).toBe('castles your king off the file their rook on e8 aims down');
  });
  it('the minority attack, the rook lift, the recapture that opens a file: synthetic controls', () => {
    // Carlsbad: b4-b5 is the lever at c6.
    const carls = 'r1q1r1k1/pp3ppp/2p2n2/3p4/1P1P4/2N1PN2/P4PPP/2RQ1RK1 w - - 0 15';
    expect(find(carls, ['b4b5', 'c6b5'], ['h2h3', 'a7a6'], null, 'minority-attack')?.job).toBe('starts the minority attack against their pawn on c6');
    // A knight takes on b3: axb3 opens the a-file for the rook on a1, Qxb3 opens nothing.
    const retake = 'r3k2r/ppp2ppp/8/8/8/1n6/P4PPP/R2QK2R w KQkq - 0 1';
    expect(find(retake, ['a2b3', 'e8g8'], ['d1b3', 'e8g8'], null, 'recapture-file')?.job).toBe('takes back with the pawn and opens the a-file for your rook');
  });
});
