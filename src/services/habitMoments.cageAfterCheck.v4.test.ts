// The second fact after the checks (mirror 26ZXZEiudhA #133): after Kxb2 the
// bishop on f5 is still hit by the pawn on g4, and it has one safe square,
// c8 (e6 hangs to the rook on e1, d7 to the rook on d5, e4 to the pawn). Control: a hit piece with many safe squares gets no count.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const L = (moves: string[]): AnalysisLine[] => [{ rank: 1, evaluation: -500, mate: null, moves }];
const run = (fen: string) => habitMoments({ fenBefore: fen, san: 'Kxb2', history: [], student: 'b', before: [], after: L(['f5c8', 'd2b3']), every: null, clock: null }).find((x) => x.kind === 'threat-after-check');

describe('threat-after-check counts the hit piece\'s safe squares', () => {
  it('the row board: one safe square for the bishop on f5', () => {
    const m = run('r5k1/4p3/1p3bpp/2pR1b2/5rP1/2P2P1P/Pp1N4/2K1R3 w - - 0 24');
    expect(m).toBeDefined();
    if (!m || m.kind !== 'threat-after-check') return;
    expect([...(m.safe ?? [])].sort()).toEqual(['c8']);
    expect(renderHabitMoment(m, 'Kxb2', 'k')).toMatch(/still hit by their pawn on g4\. It has only one safe square, c8\./);
  });
  it('control: with the rook off d5 the bishop has more room and no count is said', () => {
    const m = run('r5k1/4p3/1p3bpp/2p2b2/5rP1/2P2P1P/Pp1N4/2K1R3 w - - 0 24');
    if (m && m.kind === 'threat-after-check') expect(renderHabitMoment(m, 'Kxb2', 'k')).not.toMatch(/safe square/);
  });
});
