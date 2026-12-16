// Mirror build 9, -FRuDd_oXz4 #257: after Bxc5 the engine's line opens with
// the checks (…Qg5+ Kh1 …Qh4+ Kg2, the same board again) while the
// checks-only search proves no perpetual: the line is the evidence.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const FEN = 'r1b2rk1/p1p2ppp/1p1p4/2nP3P/2P1Pp1q/3BB3/P1P2PK1/R2Q1RN1 w - - 0 19';
const texts = (tries: Array<{ cp: number | null; mate: number | null; moves: string[] }>, replies: Array<{ cp: number | null; mate: number | null; moves: string[] }> = []): string[] =>
  readBoardAll('perpetualCheck', { fenBefore: FEN, san: 'Bxc5', student: 'w', replies, tries } as never).map((f) => (f as { text: string }).text);

describe('perpetualCheck — the checks right after the move', () => {
  it('the move\'s own line repeats: after Bxc5 their queen checks from g5 and h4', () => {
    const out = texts([{ cp: 0, mate: null, moves: ['e3c5', 'h4g5', 'g2h1', 'g5h4', 'h1g2'] }]);
    expect(out.some((t) => t.startsWith('After Bxc5, their queen') && /g5 and h4/.test(t) && /draw/.test(t))).toBe(true);
  });
  it('a reply line opening with the check, the move played in front', () => {
    const out = texts([], [{ cp: 0, mate: null, moves: ['h4g5', 'g2h1', 'g5h4', 'h1g2'] }]);
    expect(out.some((t) => t.startsWith('After Bxc5, their queen'))).toBe(true);
  });
  it('control: the checks do not come back, so no perpetual', () => {
    const out = texts([{ cp: 0, mate: null, moves: ['e3c5', 'h4g5', 'g2h1', 'c8g4', 'f1e1', 'g5h5'] }]);
    expect(out.some((t) => /Bxc5/.test(t))).toBe(false);
  });
  it('control: the line is not level, so no perpetual is read off it', () => {
    const out = texts([{ cp: -250, mate: null, moves: ['e3c5', 'h4g5', 'g2h1', 'g5h4', 'h1g2'] }]);
    expect(out.some((t) => /Bxc5/.test(t))).toBe(false);
  });
});
