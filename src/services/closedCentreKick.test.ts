import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { closedCentreKick } from './closedCentreKick';

const board = (sans: string): { fen: string; last: { from: string; to: string; piece: string } } => {
  const c = new Chess(); let last = { from: '', to: '', piece: '' };
  for (const s of sans.split(' ')) { const m = c.move(s); last = { from: m.from, to: m.to, piece: m.piece }; }
  return { fen: c.fen(), last };
};

describe('closedCentreKick — a kick costs little with the centre locked (6si_sctYAS0, 5…c4)', () => {
  it('after 5…c4 with the engine wanting the bishop to move: said, the move not named', () => {
    const { fen, last } = board('e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4');
    const r = closedCentreKick(fen, 'w', last, ['d3e2', 'd3c4']);
    expect(r?.text).toBe('Their pawn on c4 kicks your bishop on d3. With the centre locked, a lost move costs little here: moving the bishop again is fine.');
    expect(r?.text).not.toMatch(/Be2/);
  });
  it('silent when the engine would rather do something else', () => {
    const { fen, last } = board('e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4');
    expect(closedCentreKick(fen, 'w', last, ['b2b3'])).toBeNull();
  });
  it('silent with an open centre (an Italian, …d5 kick)', () => {
    const { fen, last } = board('e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 e5 d5');
    expect(closedCentreKick(fen, 'w', last, ['c4b5'])).toBeNull();
  });
});
