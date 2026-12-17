// 358seoKegqA builder 1: a guard pulled off a unit by the king (#103) and a
// check given and taken back (#24, #25).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { guardPulled, checkTrip, centreGivenUp, gambitSidestepped } from './boardJudgements';
import { renderGuardPulled, renderCheckTrip, renderCentreGivenUp, renderGambitSidestepped } from './teachingSentence';

describe('guardPulled', () => {
  const fen = '3r1rk1/pp1bq1p1/2n1p2p/2p4n/2P5/2N2NP1/PP2BP1P/R2Q1RK1 w - - 1 16';
  it('Re1 takes the rook off f2, which only the king guards now, with their rook on f8 behind the knight on f3', () => {
    const g = guardPulled(fen, 'Re1');
    expect(g).toEqual({ side: 'w', piece: 'r', from: 'f1', unit: 'f2', unitPiece: 'p', king: 'g1', aim: { square: 'f8', piece: 'r', through: 'f3', throughPiece: 'n', throughOwn: true } });
    expect(renderGuardPulled({ ...g!, mine: true }, 'Re1')).toBe('Re1 takes your rook off the guard of your pawn on f2: only your king guards it now, and their rook on f8 is lined up on it behind your knight on f3.');
  });
  it('not on a move that guarded nothing next to the king (control)', () => {
    expect(guardPulled(fen, 'Qc2')).toBeNull();
  });
});

describe('checkTrip', () => {
  const game = ['e4', 'd5', 'exd5', 'Nf6', 'Bb5+', 'Bd7', 'Be2', 'Nxd5', 'd4', 'c5', 'c4', 'Nf6'];
  const before = (n: number): string => { const c = new Chess(); for (const s of game.slice(0, n)) c.move(s); return c.fen(); };
  it('after d4: the bishop went to b5 with check and back to e2, leaving their bishop on d7', () => {
    const t = checkTrip(game.slice(0, 8), before(8), 'd4');
    expect(t).toEqual({ side: 'w', piece: 'b', from: 'f1', check: 'b5', back: 'e2', blocker: 'd7', blockerPiece: 'b' });
    expect(renderCheckTrip({ ...t!, mine: true })).toBe('Your bishop went to b5 with check and then back to e2. What the trip leaves behind is their bishop on d7, the piece that blocked the check.');
  });
  it('not once the trip is more than six plies back (control)', () => {
    expect(checkTrip(game.slice(0, 11), before(11), 'Nf6')).toBeNull();
  });
});

describe('centreGivenUp', () => {
  const fen = 'rn1qkb1r/pp1b1ppp/4pn2/2pP4/2P5/8/PP2BPPP/RNBQK1NR w KQkq - 0 8';
  const line = (moves: string[]) => ({ rank: 1, evaluation: 0, moves, mate: null });
  it('dxe6 …fxe6: your last centre pawn is gone, and they keep one on e6', () => {
    const g = centreGivenUp(fen, 'dxe6', line(['f7e6']));
    expect(g).toEqual({ side: 'w', capture: 'dxe6', recapture: 'fxe6', pawn: 'd5', theyKeep: ['e6'] });
    expect(renderCentreGivenUp({ ...g!, mine: true }, 'dxe6')).toBe('dxe6 gives up your last centre pawn: after …fxe6, you have no pawn left on the d- or e-file, and they keep one there, on e6.');
  });
  it('dxe6 …Bxe6: neither side keeps a centre pawn', () => {
    const g = centreGivenUp(fen, 'dxe6', line(['d7e6']));
    expect(renderCentreGivenUp({ ...g!, mine: true }, 'dxe6')).toBe('dxe6 gives up your last centre pawn: after …Bxe6, you have no pawn left on the d- or e-file, and they have none there either.');
  });
  it('not when the best reply does not take back (control)', () => {
    expect(centreGivenUp(fen, 'dxe6', line(['d7c6']))).toBeNull();
  });
});

describe('gambitSidestepped', () => {
  const hist = ['e4', 'd5', 'exd5', 'Nf6'];
  const before = (): string => { const c = new Chess(); for (const s of hist) c.move(s); return c.fen(); };
  it('Bb5+ steps around the Portuguese Gambit (d4 …Bg4): …Bg4 cannot answer the check', () => {
    const g = gambitSidestepped(hist, before(), 'Bb5+');
    expect(g).toEqual({ side: 'w', main: 'd4', reply: 'Bg4', name: 'Portuguese Gambit' });
    expect(renderGambitSidestepped({ ...g!, mine: true }, 'Bb5+')).toBe('Bb5+ steps around the Portuguese Gambit, which starts d4 …Bg4: against your move, …Bg4 is not a legal reply.');
  });
  it('not on the main road itself (control)', () => {
    expect(gambitSidestepped(hist, before(), 'd4')).toBeNull();
  });
  it("not the mover's own gambit: Nf3 instead of the Vienna Gambit's f4 (control)", () => {
    const vh = ['e4', 'e5', 'Nc3', 'Nf6'];
    const c = new Chess(); for (const s of vh) c.move(s);
    expect(gambitSidestepped(vh, c.fen(), 'Nf3')).toBeNull();
  });
  it("not the mover's own gambit under a longer name: c3 instead of the Evans Gambit's b4 (control, 1671V8LrEwk ply 7)", () => {
    const eh = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];
    const c = new Chess(); for (const s of eh) c.move(s);
    expect(gambitSidestepped(eh, c.fen(), 'c3')).toBeNull();
  });
});
