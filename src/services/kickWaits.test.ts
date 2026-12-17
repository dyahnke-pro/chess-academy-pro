// THE KICK THAT CAN WAIT (`kickWaits`, bot B, video 6 PmStO #43 #253). Reads:
// the bench's d16 review reads of these boards (data/danya-build-benchmark-r8).
import { describe, it, expect } from 'vitest';
import { kickWaits } from './kickWaits';
import { readBoardAll } from './boardComputers';
import type { IntentReads } from './moveIntent';
import type { AnalysisLine } from '../types';

const L = (evaluation: number, moves: string): AnalysisLine => ({ rank: 1, evaluation, mate: null, moves: moves.split(' ') });
const reads = (after: AnalysisLine, ff: { uci: string; line: AnalysisLine } | null, alts: Array<{ uci: string; line: AnalysisLine }> = []): IntentReads =>
  ({ before: [], after: [after], passBefore: [], passAfter: [], followFirst: ff, followFirstAlts: alts });
const words = (fenBefore: string, san: string) => ({ fenBefore, san, moverIsStudent: true, tense: 'past' as const, namesPlayedMove: true });

// Ply 18: …Qc7, holding …a6 back a move (the game's next own move is …a6).
const F18 = 'r1bq1rk1/pp1nbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1BR2K1 b - - 2 9';
const R18 = reads(L(32, 'a4a5 a7a6 b5e2 h7h6'), null, [{ uci: 'a7a6', line: L(28, 'b5e2 d8c7 a4a5 h7h6') }]);
// Ply 12: …Be7, putting …a6 off (the engine's follow-up after …Be7 is …a6).
const F12 = 'r1bqkb1r/pp1n1ppp/3ppn2/1Bp5/P3P3/2N2N2/1PPP1PPP/R1BQ1RK1 b kq - 1 6';
const R12 = reads(L(25, 'a4a5 a7a6 b5e2 b7b6'), { uci: 'a7a6', line: L(20, 'b5c4 d8c7 a4a5 f8e7') });

describe('kickWaits', () => {
  it('…Qc7 first, …a6 can wait: the bishop on b5 is still there after the reply', () => {
    expect(kickWaits(F18, 'Qc7', R18)).toMatchObject({ kickSan: 'a6', target: { piece: 'b', square: 'b5' } });
    const f = readBoardAll('kickWaits', { words: words(F18, 'Qc7'), reads: R18 });
    expect(f.map((x) => x.text)).toEqual(['…Qc7 comes first and …a6 can wait: their bishop on b5 is still there to hit after the reply, and the engine rates both orders about the same.']);
  });
  it('…Be7 puts …a6 off the same way', () => {
    expect(readBoardAll('kickWaits', { words: words(F12, 'Be7'), reads: R12 })[0]?.text).toMatch(/^…Be7 comes first and …a6 can wait: their bishop on b5/);
  });
  it('…a6 found down the engine\'s second line (followFirstMore) counts the same', () => {
    const r = { ...reads(L(28, 'd2d4 c5d4 d1d4 a7a6'), null), followFirstMore: [{ uci: 'a7a6', line: L(18, 'b5c4 d8c7 a4a5 f8e7'), xLine: L(26, 'a4a5 a7a6 b5e2 b7b6') }] };
    expect(kickWaits(F12, 'Be7', r)).toMatchObject({ kickSan: 'a6', target: { square: 'b5' } });
  });
  it('silent when the kick first is clearly better, or the reply takes the piece off its square', () => {
    const better = reads(L(32, 'a4a5 a7a6 b5e2 h7h6'), null, [{ uci: 'a7a6', line: L(-40, 'b5e2 d8c7 a4a5 h7h6') }]);
    expect(kickWaits(F18, 'Qc7', better)).toBeNull();
    const leaves = reads(L(32, 'b5d7 c8d7 c1f4 d7c6'), null, [{ uci: 'a7a6', line: L(28, 'b5e2 d8c7 a4a5 h7h6') }]);
    expect(kickWaits(F18, 'Qc7', leaves)).toBeNull();
    expect(kickWaits(F18, 'Qc7', null)).toBeNull();
  });
});
