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
  // The real reads (Stockfish 18, depth 16): Nbd2 +4.05, exf6 +3.09.
  const best = { uci: 'b1d2', studentCp: 405 };
  it('his exf6, a pawn below the best and still winning: said, the capture not named', () => {
    const { fen, last } = board(G);
    const r = openCentre(fen, 'w', last, best, { uci: 'e5f6', studentCp: 309 });
    expect(r?.text).toMatch(/Their f6 pawn offers to open the centre/);
    expect(r?.text).toMatch(/two pieces in play to their one/);
    expect(r?.text).not.toMatch(/exf6|takes/);
    // He says it is maybe not the best (David 2026-12-06): said, and the
    // engine's best waits behind the line button.
    expect(r?.text).toMatch(/isn't the engine's first choice, but you stay winning/);
    expect(r?.bestLine?.[0]).toBe('Nbd2');
  });
  it("the engine's own pick: no note, no line", () => {
    const { fen, last } = board(G);
    const r = openCentre(fen, 'w', last, { uci: 'e5f6', studentCp: 320 }, { uci: 'e5f6', studentCp: 320 });
    expect(r?.text).not.toMatch(/first choice/);
    expect(r?.bestLine).toBeNull();
  });
  it('silent past the margin', () => {
    const { fen, last } = board(G);
    expect(openCentre(fen, 'w', last, best, { uci: 'e5f6', studentCp: 280 })).toBeNull();
  });
  it('silent when the capture changes the standing (better to level)', () => {
    const { fen, last } = board(G);
    expect(openCentre(fen, 'w', last, { uci: 'b1d2', studentCp: 90 }, { uci: 'e5f6', studentCp: 10 })).toBeNull();
  });
  it('silent with no score for the capture', () => {
    const { fen, last } = board(G);
    expect(openCentre(fen, 'w', last, best, null)).toBeNull();
  });
  it('silent on a non-pawn move', () => {
    const { fen } = board(G);
    expect(openCentre(fen, 'w', { from: 'g8', to: 'f6', piece: 'n' }, best, { uci: 'e5f6', studentCp: 309 })).toBeNull();
  });
});
