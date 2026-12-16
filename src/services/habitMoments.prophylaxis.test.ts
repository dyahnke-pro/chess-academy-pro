// The prophylaxis thread of a game (Danya v4 26ZXZEiudhA game 0: h3 against
// …Bg4, then a4 against …b5).
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const HISTORY = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'Nc6', 'h3', 'a6', 'Bc4', 'e6', 'O-O', 'Be7', 'Bg5', 'O-O'];
const FEN = 'r1b2rk1/1pp1bppp/p1nqpn2/6B1/2BP4/2N2N1P/PPP2PP1/R2Q1RK1 w - - 4 10';

describe('prophylaxis thread', () => {
  it('a4 stops …b5, as h3 stopped …Bg4 earlier', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'a4', history: HISTORY, student: 'w', before: [], after: [] }).find((x) => x.kind === 'prophylaxis-thread');
    expect(m).toBeTruthy();
    expect(renderHabitMoment(m!, 'a4', 'k')).toMatch(/…b5.*h3.*…Bg4|h3.*…Bg4.*…b5/);
  });
  it('no earlier stop in the game: nothing (control)', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'a4', history: [], student: 'w', before: [], after: [] }).find((x) => x.kind === 'prophylaxis-thread');
    expect(m).toBeUndefined();
  });
});

describe('the opening recap where development is done', () => {
  it('a4 (first developed board): h3 took …Bg4 away, and a4 takes …b5 away now', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'a4', history: HISTORY, student: 'w', before: [], after: [] }).find((x) => x.kind === 'opening-recap');
    expect(m).toBeTruthy();
    expect(renderHabitMoment(m!, 'a4', 'k')).toBe('With development done, look back at the opening: h3 took …Bg4 away, and a4 takes …b5 away now. Quiet moves that take their ideas away are a plan too.');
  });
});
