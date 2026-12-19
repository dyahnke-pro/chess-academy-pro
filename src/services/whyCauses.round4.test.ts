// THE BOARD CAUSES ON 400 OF DAVID'S MOMENTS (wiring round 4, 2026-12-18):
// each board is a real moment where a chosen cause was false or a side effect.
import { describe, expect, it } from 'vitest';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';

const readers = (fen: string, good: string[], other: string[], cost: number | null = null): string[] => boardCauses(fen, good, other, cost, NO_BOARD_CONTEXT).map((b) => b.reader);

describe('round 4: board causes read on 400 real moments', () => {
  it('"let their king castle short" only when they could castle there (…Bb7: their bishop still on f1)', () => {
    const fen = 'r1bqrnkb/p4p1p/2pp2pP/4p1P1/2P1P3/2B2P2/PP1N4/R2QKB1R b KQ - 3 17';
    expect(readers(fen, ['d8g5', 'd1e2', 'f8e6', 'e1c1', 'g5e7', 'd2b3'], ['c8b7', 'd2b3', 'd8g5', 'b3a5', 'a8b8', 'd1d2'], 109)).not.toContain('castling-taken');
  });
  it('the other line plays the good move next: its own job is not the reason (…exd3 Bxd3 Nc6)', () => {
    const fen = 'rnbqkb1r/pp2pppp/5n2/2p3N1/4pB2/3P4/PPP2PPP/RN1QKB1R b KQkq - 1 5';
    expect(readers(fen, ['b8c6', 'g5e4', 'f6d5', 'f4d2', 'e7e5', 'g2g3'], ['e4d3', 'f1d3', 'b8c6', 'b1c3', 'e7e5', 'f4g3'], 52)).not.toContain('development');
  });
  it('the same: …Qe4+ Ka1 Kd7 gets the king out one move later', () => {
    const fen = 'r3kn1Q/4npB1/4q3/2p4P/2r5/P7/1P6/1K4RR b - - 9 39';
    expect(readers(fen, ['e8d7', 'g7f8', 'e7f5', 'g1d1', 'c4d4', 'b1a1'], ['e6e4', 'b1a1', 'e8d7', 'g7f8', 'e7d5', 'g1d1'], 56)).not.toContain('king-shelter');
  });
  it('the endgame king beside a capture: the trade is the reason (…Bxe4 against …Kc7)', () => {
    const fen = 'b2k4/p2n3p/n4bp1/1R2p1p1/4P3/5N1P/PPP2PP1/2KR4 b - - 1 22';
    expect(readers(fen, ['d8c7', 'b5a5', 'a8b7', 'f3d2', 'd7b8', 'a5a3'], ['a8e4', 'f3e5', 'f6e5', 'b5e5', 'e4g2', 'e5g5'], 60)).not.toContain('endgame-king');
  });
  it('controls: the readers still fire where they are true', () => {
    // Development: Nc3 against fxe5 (the other line never develops the knight).
    expect(readers('r1bqkb1r/ppp2ppp/2np3n/4p3/5P2/5NP1/PPPPP1BP/RNBQK2R w KQkq - 0 5', ['b1c3', 'e5f4', 'd2d4', 'f4g3', 'c1h6', 'g7h6'], ['f4e5', 'd6e5', 'd2d3', 'h6f5', 'c2c3', 'f8c5'], 112)).toContain('development');
    // Castling: Bc4 covers g8 where their king could castle now; a3 does not.
    expect(readers('r3k2r/ppppp1pp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', ['f1c4', 'h7h6'], ['a2a3', 'h7h6'], null)).toContain('castling-taken');
  });
});
