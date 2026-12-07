// The tactic in a line, on real boards from the transcript gold (Naroditsky
// speedruns, 2026-12-06): positive cases say the motif and its targets,
// negative cases stay silent where the board does not hold the claim.
import { describe, it, expect } from 'vitest';
import { strikesInLine, standingHitPins, takeBackDrops, pinsBy, lineTactics } from './lineTactics';
import { renderLineTactic, renderTakeBackDrop, renderHitPin } from './teachingSentence';
import { Chess } from 'chess.js';

describe('strikesInLine', () => {
  it('Ng5+ forks the king and the e6 pawn the king alone guards', () => {
    const s = strikesInLine('r4b1r/p4kpp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 w - - 2 15', ['f3g5', 'f7g8', 'g5e6']);
    expect(s[0]).toMatchObject({ motif: 'fork', at: 0, seat: 'w' });
    expect(s[0].targets.map((u) => u.square)).toEqual(['f7', 'e6']);
  });
  it('Rxe6+ pins the c6 knight to the queen, with check', () => {
    const s = strikesInLine('r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16', ['e1e6', 'e7d7', 'd4d5'])[0];
    expect(s).toMatchObject({ motif: 'pin', check: true });
    expect([s.targets[0].square, s.behind?.square]).toEqual(['c6', 'b6']);
  });
  it('a mate line counts the mating side\'s moves and the block on the way', () => {
    const s = strikesInLine('2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18', ['d5c6', 'd7c7', 'c1f4', 'f8d6', 'd1d6']).find((x) => x.motif === 'mate');
    expect(s).toMatchObject({ mateIn: 3, blocks: ['Bd6'] });
  });
  it('a take-back is never a loose piece taken', () => {
    // Rxb6 takes the queen, …axb6 takes the rook back: no "loose rook".
    const s = strikesInLine('2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18', ['b1c3', 'c6e5', 'e6b6', 'a7b6']);
    expect(s.some((x) => x.motif === 'loose')).toBe(false);
  });
});

describe('pins', () => {
  it('a bishop behind its own rook pins nothing yet', () => {
    const b = new Chess('r2rb1k1/2p1n1pp/pp2R3/3n1p2/P1BP1qN1/1P3NPP/2P2P2/R2Q2K1 b - - 0 25');
    expect(pinsBy(b, 'c4')).toEqual([]);
  });
  it('no standing pin on the start board', () => {
    expect(standingHitPins(new Chess().fen())).toEqual([]);
  });
  it('the pinned knight the d5 pawn hits', () => {
    const [p] = standingHitPins('2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18');
    expect(renderHitPin(p, 'w')).toBe('Their knight on c6 is pinned to their queen on b6 by the rook on e6: it cannot move without losing the queen, and the pawn on d5 hits it.');
  });
});

describe('takeBackDrops', () => {
  it('a4: …a6 axb5 …axb5 leaves the a8 rook to Rxa8 once the queen has left d8', () => {
    const d = takeBackDrops('r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'a4');
    expect(d.map((x) => renderTakeBackDrop(x, 'w'))).toContain('If …a6, axb5, and taking back with …axb5 leaves their rook on a8 to Rxa8.');
  });
  it('with …Bd7 played the queen guards a8, so the take-back drops nothing', () => {
    const d = takeBackDrops('r2qkbnr/p2b1ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'a4');
    expect(d).toEqual([]);
  });
});

describe('lineTactics roles', () => {
  it('a move that walks into a pin', () => {
    const out = lineTactics({
      fen: 'r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16',
      prior: { fenBefore: 'r4b1r/p4kpp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 b - - 3 15', san: 'Ke7' },
      priorLines: [{ moves: ['f7g8', 'g5e6'], cp: 391, mate: null }],
      lines: [{ moves: ['e1e6', 'e7d7', 'd4d5'], cp: 628, mate: null }],
      tries: null,
    });
    expect(out.map((r) => renderLineTactic(r, 'w'))).toContain('…Ke7 walks into Rxe6+, which gives check, but the pin is the point: it pins their knight on c6 to their queen on b6.');
  });
  it('a quiet best line with no shot says nothing', () => {
    expect(lineTactics({ fen: new Chess().fen(), prior: null, priorLines: null, lines: [{ moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], cp: 30, mate: null }], tries: null })).toEqual([]);
  });
});

describe('no pin the pinned piece simply takes (reviewer, 2026-12-06)', () => {
  // 26ZXZEiudhA: "If Qe1, …Qxe1 pins their rook on f1 to their king on g1" —
  // the rook on f1 takes the queen on e1 along the same rank.
  it('…Qxe1 with the rook on f1 and the king on g1 is no pin', () => {
    const fen = 'r1br2k1/1pp1bppp/p1n1p3/3n2B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 w - - 1 13';
    const b = new Chess(fen); b.move('Qe1'); b.move('Qxe1');
    expect(pinsBy(b, 'e1')).toEqual([]);
    const s = strikesInLine(fen, ['d1e1', 'b4e1']);
    expect(s.some((x) => x.motif === 'pin')).toBe(false);
  });
  it('a knight between a rook and the king is still pinned', () => {
    const b = new Chess('4k3/8/8/8/4r3/8/4N3/4K3 w - - 0 1');
    expect(pinsBy(b, 'e4').map((p) => p.pinned.square)).toEqual(['e2']);
  });
});
