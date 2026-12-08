// Builder 5, Danya gold (danya-gold-r1): the pin's strained jobs and the pin
// that comes once a kicked piece moves — each read on his own board.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { pinStrain, pinnedDuties, pinComing, pinComingAfter } from './pinPressure';

// 475QvJRimkI#79 — after Qh3 the d7 knight is pinned to the king on c8.
const G79_BEFORE = '2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 w - - 0 18';
const G79 = '2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBR1Q/PP4PP/5RK1 b - - 1 18';
// 2Mys0GRUgM4#49 — after a3 the b4 knight must move; Bg5 comes either way.
const G49_BEFORE = 'r2q1rk1/3b1pbp/3Q1np1/pN2p3/1nP1P3/4BP2/PP4PP/2KR1BNR w - - 1 13';
const G49 = 'r2q1rk1/3b1pbp/3Q1np1/pN2p3/1nP1P3/P3BP2/1P4PP/2KR1BNR b - - 0 13';

describe('pinStrain — 475QvJRimkI#79', () => {
  it('the gold board is the board after Qh3', () => {
    const c = new Chess(G79_BEFORE); c.move('Qh3');
    expect(c.fen()).toBe(G79);
  });
  it('Qh3 makes the pin on d7 and strains e5 and f6 (fires on his board, now)', () => {
    const s = pinStrain(G79_BEFORE, 'Qh3');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ holder: 'w', pinner: 'h3', pinned: 'd7', behind: 'c8', pinnedPiece: 'n', behindPiece: 'k' });
    expect(s[0].strained.map((x) => x.square)).toEqual(['e5', 'f6']);
    expect(pinnedDuties(G79, 'w')[0].strained.map((x) => x.square)).toEqual(['e5', 'f6']);
  });
  it('is silent on a move that made no pin (not new)', () => {
    expect(pinStrain(G79_BEFORE, 'h3')).toEqual([]);
  });
});

describe('pinComing — 2Mys0GRUgM4#49', () => {
  it('the gold board is the board after a3', () => {
    const c = new Chess(G49_BEFORE); c.move('a3');
    expect(c.fen()).toBe(G49);
  });
  it('once the b4 knight moves, Bg5 is coming: it pins f6 to the queen and strains d7', () => {
    const r = pinComingAfter(G49_BEFORE, 'a3');
    expect(r).not.toBeNull();
    expect(r!).toMatchObject({ holder: 'w', kicked: 'b4', kickedPiece: 'n', san: 'Bg5' });
    expect(r!.retreats.sort()).toEqual(['Na6', 'Nc6']);
    expect(r!.duties).toMatchObject({ pinner: 'g5', pinned: 'f6', behind: 'd8', behindPiece: 'q' });
    expect(r!.duties.strained.map((x) => x.square)).toEqual(['d7']);
    expect(pinComing(G49)?.san).toBe('Bg5');
  });
  it('is silent when the move was not the pawn kick (not new)', () => {
    expect(pinComingAfter(G49_BEFORE, 'Kb1')).toBeNull();
  });
});
