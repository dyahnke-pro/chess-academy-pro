// Builder 19, video 2 (6si_sctYAS0): false sentences at their computers.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const line = (cp: number, uci: string) => ({ evaluation: cp, mate: null, moves: uci.split(' ') });

describe('situationLesson: "finish development first" yields to a decisive other plan', () => {
  // Ply 33, d5: White is far ahead (depth 20: …Na5 Rb6 +7.1 is Black's best),
  // the win is the attack, not the minors at home.
  const PLY33 = 'r4b1r/p2k2pp/1qn1Rn2/6N1/2pP4/8/2P2PPP/RNBQ2K1 w - - 1 17';
  const develop = (lines: ReturnType<typeof line>[] | null) => readBoardAll('situationLesson', { fenBefore: PLY33, san: 'd5', student: 'w', lines })
    .filter((f) => /Finish development first/.test(f.text));
  it('held on the decisive read', () => {
    expect(develop([line(712, 'c6a5 e6b6 a7b6'), line(797, 'a8d8 e6c6 b6b7')])).toEqual([]);
  });
  it('control: said with no read, and on a read that is not decisive', () => {
    expect(develop(null).length).toBe(1);
    expect(develop([line(120, 'c6a5 e6b6 a7b6'), line(150, 'a8d8 e6c6 b6b7')]).length).toBe(1);
  });
});

describe('tryLines: a piece is not "nearly trapped" because its king is in check', async () => {
  const { tryLines } = await import('./tryLines');
  const { renderTryLine } = await import('./teachingSentence');
  const { DEFAULT_STUDENT_RATING } = await import('./ratingBands');
  // The …Be7 board (6si #130): Qc6+ …Kf7 — the f6 knight's only legal move
  // after the check is the block on d7.
  const FEN = 'r3k2r/p3b1pp/4Qn2/8/2pq4/8/2P2PPP/RNB2RK1 w kq - 1 17';
  const read = (cp: number, uci: string) => ({ evaluation: cp, mate: null, moves: uci.split(' '), earlier: null });
  const said = (reads: ReturnType<typeof read>[]) => tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null })
    .filter((t) => t.uci === 'e6c6').map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);
  // The bench's depth-18 fan (try-reads-extra), top three and the check.
  const reads = [read(380, 'f1e1 d4d7 e6c4 e8f8 a1a6 a8c8 c4b3 d7c7 c1a3 e7a3 b3a3 c7c5 a3c5 c8c5 a6a7'), read(345, 'a1a5 e8f8 f1e1 d4d6 e6e3 d6c7 a5e5 e7d6 c1a3 d6a3 b1a3 f8f7 a3b5'),
    read(286, 'a1a6 d4d7 f1e1 d7e6 a6e6 f6g8 b1a3 a8c8 c1g5 c8c7 a3b5 c7d7 b5d6 e8f8 g5e7'), read(63, 'e6c6 e8f7 a1a6 h8c8 c6e6 f7f8 e6e2 c4c3 b1a3 e7c5 a3b5 d4d7 b5c3 f8g8 c3e4')];
  it('no nearly-trapped knight on f6; the check-connects reason still said', () => {
    const t = said(reads);
    expect(tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null }).some((x) => x.uci === 'e6c6' && x.claim.kind === 'nearly-trapped')).toBe(false);
    expect(t.some((x) => /Qc6\+ is a hasty check: …Kf7 steps out of it and connects their rooks/.test(x))).toBe(true);
  });
});

describe('planIdeas: the Greek-gift setup needs a bishop that stands', async () => {
  const { planIdeas } = await import('./planIdeas');
  const gg = (fen: string) => planIdeas({ fen, prior: null, lines: [] }).filter((p) => p.kind === 'greek-gift-setup');
  it('after …Ng6 Bxg6 (6si #99) the bishop on g6 is taken next: no setup', () => {
    expect(gg('r1bqk2r/pp3ppp/1bn1p1B1/3pP3/3p4/1N3N2/PPP2PPP/R1BQR1K1 b kq - 0 10')).toEqual([]);
  });
  it('control: the bishop on d3, the same board before …Ng6, is the setup', () => {
    expect(gg('r1bqk2r/pp2nppp/1bn1p3/3pP3/3p4/1N1B1N2/PPP2PPP/R1BQR1K1 b kq - 9 9').length).toBe(1);
  });
});
