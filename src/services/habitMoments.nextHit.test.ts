// One move ahead: still check what they can hit next (Danya v4 26ZXZEiudhA
// game 1, 34…h3 — the rook on h1 is not hit, Re1 or Ra1 would hit it, and it
// takes either for free).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const run = (fen: string, san: string) => habitMoments({ fenBefore: fen, san, history: [], student: 'b', before: [], after: [], every: null, clock: null } as never);

it('…h3: Ra1 or Re1 would hit the rook on h1, and it takes either', () => {
  const m = run('2r3k1/4p3/R4b2/5Pp1/1P5p/1KP1RP2/8/7r b - - 3 34', 'h3').find((x) => x.kind === 'attacked-not-threat');
  expect(m && m.kind === 'attacked-not-threat' ? m.next : null).toEqual(expect.arrayContaining([{ unit: { square: 'h1', piece: 'r' }, moves: ['Ra1', 'Re1'] }]));
  expect(renderHabitMoment(m!, '…h3', 'k')).toMatch(/Still check what they can hit next: .*Ra1 or Re1 your rook on h1/);
});

it('a hit that is not simply taken is never called safe (control)', () => {
  // the rook on h1 guarded by nothing, and Rd1 would hit it (Re1) from a square their king on d2 guards: no "simply takes"
  const m = run('2r3k1/4p3/R4b2/5Pp1/1P5p/2P1RP2/3K4/7r b - - 3 34', 'h3').find((x) => x.kind === 'attacked-not-threat');
  expect(m).toBeDefined();
  const next = m && m.kind === 'attacked-not-threat' ? m.next : [];
  expect(next.some((n) => n.unit.square === 'h1')).toBe(false);
});
