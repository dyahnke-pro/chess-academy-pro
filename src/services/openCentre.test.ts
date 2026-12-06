import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { openCentre } from './openCentre';

const G = 'e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4 Be2 b5 b3 Qb6 a4 Ba6 axb5 Bxb5 bxc4 Bxc4 Bxc4 dxc4 O-O f6';
const board = (sans: string): { fen: string; last: { from: string; to: string; piece: string } } => {
  const c = new Chess(); let last = { from: '', to: '', piece: '' };
  for (const s of sans.split(' ')) { const m = c.move(s); last = { from: m.from, to: m.to, piece: m.piece }; }
  return { fen: c.fen(), last };
};

describe('openCentre — the better-developed side wants the centre open (6si_sctYAS0, 12…f6)', () => {
  it('after 12…f6, with the engine wanting exf6: said, and the capture is not named', () => {
    const { fen, last } = board(G);
    const r = openCentre(fen, 'w', last, ['e5f6', 'd4d5']);
    expect(r?.text).toMatch(/Their f6 pawn offers to open the centre/);
    expect(r?.text).toMatch(/two pieces in play to their one/);
    expect(r?.text).not.toMatch(/exf6|takes/);
  });
  it('silent when the engine does not want the capture', () => {
    const { fen, last } = board(G);
    expect(openCentre(fen, 'w', last, ['b1d2'])).toBeNull();
  });
  it('silent on a non-pawn move', () => {
    const { fen } = board(G);
    expect(openCentre(fen, 'w', { from: 'g8', to: 'f6', piece: 'n' }, ['e5f6'])).toBeNull();
  });
});
