// THE COUNT IS NEVER CUT INSIDE AN EXCHANGE (mirror -FRuDd_oXz4 #173 / #12).
// The depth-20 line after …Nxe4 is Qg4 …d5 Qxg7 …Rf8 Bd3 …Nxc3 a3 …Be7 bxc3:
// the six-move count ended after a3, with the knight on c3 not yet taken back,
// so the fork (true on the board at every depth) was not said.
import { describe, it, expect } from 'vitest';
import { strikesInLine } from './lineTactics';

const FEN = 'r1bqk2r/pppp1ppp/8/4P3/1b2n3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 7';
const D20 = ['d1g4', 'd7d5', 'g4g7', 'h8f8', 'f1d3', 'e4c3', 'a2a3', 'b4e7', 'b2c3', 'c8e6', 'g7h7', 'e8d7'];
const D12 = ['d1g4', 'd7d5', 'g4g7', 'h8f8', 'a2a3', 'd8h4', 'a3b4', 'h4f2', 'e1d1'];

describe('a fork whose line takes back a move after the count window', () => {
  it('depth 20: Qg4 forks the knight on e4 and the pawn on g7, and g7 falls', () => {
    const f = strikesInLine(FEN, D20).find((x) => x.motif === 'fork' && x.at === 0);
    expect(f?.targets.map((t) => t.square).sort()).toEqual(['e4', 'g7']);
    expect(f?.wins).toMatchObject({ piece: 'p', square: 'g7' });
  });
  it('depth 12 (the line the sentence used to lean on): the same fork', () => {
    const f = strikesInLine(FEN, D12).find((x) => x.motif === 'fork' && x.at === 0);
    expect(f?.wins).toMatchObject({ piece: 'p', square: 'g7' });
  });
  it('control: the same line with no take-back on c3 (the knight really is lost) is no fork', () => {
    const lost = ['d1g4', 'd7d5', 'g4g7', 'h8f8', 'f1d3', 'e4c3', 'a2a3', 'b4e7', 'c1h6', 'c8e6'];
    expect(strikesInLine(FEN, lost).find((x) => x.motif === 'fork' && x.at === 0)).toBeUndefined();
  });
  it('control: a gain is not overstated either — a capture taken back after the window is counted back', () => {
    // Qg4 …d5 Qxg7 and the queen is then taken on g7 seven plies on: no pawn was won.
    const fen = 'r1bqk2r/pppp1ppp/8/4P3/1b2n3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 7';
    const line = ['d1g4', 'e4c3', 'g4g7', 'c3e4', 'c2c3', 'b4f8'];
    const f = strikesInLine(fen, line).find((x) => x.motif === 'fork' && x.at === 0);
    expect(f?.wins ?? null).toBeNull();
  });
});
