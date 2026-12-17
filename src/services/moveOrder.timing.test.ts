// The right idea, the wrong timing (Danya v4 26ZXZEiudhA game 1, after 12.Nd3:
// at this level the order decides). Said where the order has its price.
import { it, expect } from 'vitest';
import { renderMoveOrder } from './teachingSentence';

it('with a price on the board, the price closes the sentence (no maxim, David 12-16)', () => {
  const s = renderMoveOrder({ played: '…Qd6', first: '…b6', cost: { moves: ['Qe3', '…Qxe3'], lost: ['p'], took: [], who: 'you', whose: 'your' } });
  expect(s).toMatch(/Played right away/);
  expect(s).not.toMatch(/timing decides/);
});

it('without a price, the sentence stays as it was (control)', () => {
  expect(renderMoveOrder({ played: 'Bxe5', first: 'Rxe5', cost: null })).toBe('Bxe5 is the right idea in the wrong order: first Rxe5, then Bxe5.');
});
