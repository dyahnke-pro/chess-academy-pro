// A piece that is hit does not have to go back (mirror -FRuDd_oXz4 #241):
// after 16.h5 the knight on g6 holds on h8 and, going forward, on f4.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const line = (moves: string[], evaluation: number, rank: number): AnalysisLine => ({ moves, evaluation, mate: null, rank } as AnalysisLine);
const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/2nPp3/2P1P2P/3BB1P1/P1P2P1K/R2Q1RN1 w - - 1 16';
const run = (after: AnalysisLine[]) => habitMoments({ fenBefore: FEN, san: 'h5', history: [], student: 'w', before: [line(['h4h5'], -20, 1)], after })
  .filter((m) => m.kind === 'careful-reply');

describe('a hit piece need not go back', () => {
  it('…Nf4 and …Nh8 both hold: the forward move is named as the habit', () => {
    const ms = run([line(['g6f4', 'e3c5'], -20, 1), line(['g6h8', 'f2f3'], -10, 2), line(['g6h4', 'g3h4'], 90, 3)]);
    expect(ms).toHaveLength(1);
    expect(ms[0]).toMatchObject({ forward: 'Nf4' });
    expect(renderHabitMoment(ms[0], 'h5', 'k')).toMatch(/Never take it for granted that a knight that is hit has to go back: Nf4 moves it forward and holds as well\.$/);
  });
  it('only the retreat holds: no such habit is said', () => {
    const ms = run([line(['g6h8', 'f2f3'], -10, 1), line(['g6f4', 'g3f4'], 250, 2), line(['g6h4', 'g3h4'], 290, 3)]);
    expect(ms).toHaveLength(1);
    expect(ms[0].kind === 'careful-reply' ? ms[0].forward : 'x').toBeUndefined();
    expect(renderHabitMoment(ms[0], 'h5', 'k')).not.toMatch(/has to go back/);
  });
});
