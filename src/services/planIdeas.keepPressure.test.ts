// keep-pressure needs two or more different quiet moves (475QvJRimkI 16…: the
// lines all opened with Raf1 and the app said "one quiet moves are about as
// good").
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';


describe('keep-pressure', () => {
  it('silent when every good line opens with the same quiet move', () => {
    const lines = [{ moves: ['a1f1', 'f7f6'], cp: 205, mate: null }, { moves: ['a1f1', 'g8h6'], cp: 210, mate: null }, { moves: ['a1f1', 'h7h6'], cp: 215, mate: null }];
    const fen = '2k1rrn1/ppqn1ppp/2pb4/4p3/2NPP3/2PBBRQ1/PP4PP/R5K1 w - - 12 17';
    expect(planIdeas({ fen, prior: null, lines }).some((p) => p.kind === 'keep-pressure')).toBe(false);
  });
});
