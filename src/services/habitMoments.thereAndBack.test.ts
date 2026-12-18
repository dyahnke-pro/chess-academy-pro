// There and back (mirror -FRuDd_oXz4 #49): …Nh5 and …Nf6 again, so the move
// in between (g3) came for free: a tempo gained.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const line = (moves: string[], evaluation: number, rank: number): AnalysisLine => ({ moves, evaluation, mate: null, rank } as AnalysisLine);
// the game, up to 13.g3
const GAME = ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'Bb4', 'd5', 'Ne7', 'Bd3', 'd6', 'O-O', 'Bxc3', 'bxc3', 'Ng6', 'h3', 'O-O', 'c4', 'b6', 'Be3', 'Qe7', 'Kh2', 'Nh5', 'g3'];
const fenAfter = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };
const moments = (history: string[], san: string) => habitMoments({ fenBefore: fenAfter(history), san, history, student: 'w',
  before: [line(['h5f6'], 10, 1)], after: [line(['f3g1'], 10, 1)] }).filter((m) => m.kind === 'there-and-back');

describe('there and back', () => {
  it('13…Nf6: the knight is back where it stood, so g3 came for free', () => {
    expect(fenAfter(GAME)).toBe('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13');
    const ms = moments(GAME, 'Nf6');
    expect(ms).toEqual([{ kind: 'there-and-back', moverMine: false, piece: 'n', home: 'f6', away: 'h5', free: 'g3' }]);
    expect(renderHabitMoment(ms[0], 'Nf6', 'k')).toMatch(/^Their knight (went from f6 to h5 and is back on f6: two moves that changed nothing for it, so you got g3 in without spending a move\. That is a whole tempo gained\.|is back on f6 after its trip to h5\. Those two moves cancel out, so you got g3 in without spending a move: a tempo gained\.)$/);
  });
  it('a knight that goes on somewhere else is not there-and-back', () => {
    expect(moments(GAME, 'Nf4')).toEqual([]);
  });
  it('not when the other side only shuffled back too (a repetition)', () => {
    // 12.Kh2 Nh5 13.Kh1 … then Nf6: the king stepped back where it came from? no — Kg1 is: use Kg1
    const rep = [...GAME.slice(0, 22), 'Kh2', 'Nh5', 'Kg1'];
    expect(moments(rep, 'Nf6')).toEqual([]);
  });
});
