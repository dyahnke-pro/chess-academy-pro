// purposeIdeas on the Danya v4 boards (26ZXZEiudhA game 0), saved depth-12 reads.
import { describe, it, expect } from 'vitest';
import { purposeIdeas } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';
import type { AnalysisLine } from '../types';

type Raw = { evaluation: number; mate: number | null; moves: string[] };
const rk = (ls: Raw[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }));

// Before …Qb4: their queen on d6, your bishop on c4, your pawn on d4.
const QB4_FEN = 'r1br2k1/1pp1bppp/p1nqpn2/6B1/P1BP4/5N1P/1PP1NPP1/R2Q1RK1 b - - 2 11';
const QB4 = {
  before: rk([{ evaluation: 24, mate: null, moves: ['b7b6', 'c2c3', 'c6a5', 'c4a2', 'c8b7', 'f3e5'] }]),
  after: rk([
    { evaluation: 64, mate: null, moves: ['c4d3', 'b4b2', 'a4a5', 'b2b4', 'g5f4', 'f6d5'] },
    { evaluation: 63, mate: null, moves: ['c4a2', 'b4b6', 'c2c3', 'b6b2', 'a2b3', 'c6a5'] },
    { evaluation: 51, mate: null, moves: ['b2b3', 'b4b6', 'f1e1', 'c6a5', 'f3e5', 'h7h6'] },
  ]),
  passAfter: rk([
    { evaluation: -471, mate: null, moves: ['b4c4', 'f1e1', 'c4b4', 'c2c3', 'b4d6', 'f3e5'] },
    { evaluation: -147, mate: null, moves: ['c6d4', 'e2d4', 'b4c4', 'c2c3', 'c4d5', 'd1e2'] },
    { evaluation: -106, mate: null, moves: ['h7h6', 'g5f6', 'e7f6', 'c4d3', 'b4b2', 'c2c3'] },
  ]),
};

describe('two threats need a reply that cannot meet both', () => {
  it('…Qb4 (Qxc4 and Nxd4) is met by one move: no "two threats" claim', () => {
    const xs = purposeIdeas({ fenBefore: QB4_FEN, san: 'Qb4', lines: [], ...QB4 });
    expect(xs.map((x) => x.kind)).not.toContain('twoThreats');
  });
});

describe('the piece saved, theirs left hanging', () => {
  const FEN = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1PN1/1P1B1N1P/2P2P2/R2n2K1 w - - 0 25';
  const after = rk([{ evaluation: 494, mate: null, moves: ['e7d5', 'a1d1', 'b6b5', 'g1h2', 'd5f4', 'd3f5'] }]);
  it('Nge5 saves the g4 knight, and their knights on d1 and e7 both still hang', () => {
    const x = purposeIdeas({ fenBefore: FEN, san: 'Nge5', lines: [], before: [], after, passAfter: [] }).find((p) => p.kind === 'savesLeavesTwo');
    expect(x).toBeTruthy();
    expect(renderPurposeIdea(x!, 'Nge5', true, FEN)).toBe('Nge5 takes your knight off g4, where it hung, and their knights on e7 and d1 still hang. They cannot save them all.');
  });
  it('Rxd1 takes one of them: no claim (control)', () => {
    const xs = purposeIdeas({ fenBefore: FEN, san: 'Rxd1', lines: [], before: [], after: rk([{ evaluation: 383, mate: null, moves: ['f5g4', 'h3g4'] }]), passAfter: [] });
    expect(xs.map((x) => x.kind)).not.toContain('savesLeavesTwo');
  });
});
