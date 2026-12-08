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

describe('a shot that punishes many tries is said once (reviewer, 2026-12-06)', () => {
  // aHzb3XGiG08 after 12.Ng5: Nxe6 forks the f8 rook and the c7 pawn after
  // …Rb8, …h5 or …Kh8 alike — one threat, not three "If …" lines.
  const fen = 'r3qrk1/2p1b1pp/p1nppn2/1p2p1N1/4P3/P1NP3P/1PP2PP1/R1BQ1RK1 b - - 3 12';
  const lines = [
    { moves: ['c6d8', 'a3a4', 'h7h6', 'g5f3', 'b5b4'], cp: -16, mate: null },
    { moves: ['a8b8', 'g5e6', 'f8f7', 'e6c7', 'e8c8'], cp: 310, mate: null },
    { moves: ['h7h5', 'g5e6', 'e8g6', 'e6c7', 'a8c8'], cp: 328, mate: null },
    { moves: ['g8h8', 'g5e6', 'e8d7', 'e6f8', 'a8f8'], cp: 377, mate: null },
  ];
  it('one standing read, counting the tries, and no per-try line of the same fork', () => {
    const r = lineTactics({ fen, prior: null, priorLines: null, lines, tries: null });
    const fork = r.filter((x) => x.strike.motif === 'fork' && x.strike.path[x.strike.at] === 'g5e6');
    expect(fork).toHaveLength(1);
    expect(fork[0]).toMatchObject({ role: 'standing', count: 3 });
    const t = renderLineTactic(fork[0], 'b');
    expect(t).toMatch(/^Three of your moves here run into Nxe6, which forks your rook on f8 and your pawn on c7/);
    const b = new Chess(fen); b.move('Rb8'); b.move('Nxe6');
    expect(b.attackers('f8', 'w')).toContain('e6');
    expect(b.attackers('c7', 'w')).toContain('e6');
  });
});

describe('one standing read per striking move', () => {
  it('a move that takes after some tries and pins after others is said once', () => {
    const fen = 'r3qrk1/2p1b1pp/p1nppn2/1p2p1N1/4P3/P1NP3P/1PP2PP1/R1BQ1RK1 b - - 3 12';
    const lines = [
      { moves: ['c6d8', 'a3a4', 'h7h6', 'g5f3', 'b5b4'], cp: -16, mate: null },
      { moves: ['a8b8', 'g5e6', 'f8f7', 'e6c7', 'e8c8'], cp: 310, mate: null },
      { moves: ['h7h5', 'g5e6', 'e8g6', 'e6c7', 'a8c8'], cp: 328, mate: null },
      { moves: ['e8d8', 'g5e6', 'd8d7', 'e6f8', 'a8f8'], cp: 377, mate: null },
    ];
    const r = lineTactics({ fen, prior: null, priorLines: null, lines, tries: null }).filter((x) => x.strike.path[x.strike.at] === 'g5e6');
    expect(r.filter((x) => x.role === 'standing')).toHaveLength(1);
    // …Qd8 Nxe6 forks the queen: its own "if", not folded into the rook-and-pawn fork.
    expect(r.filter((x) => x.role === 'try').map((x) => x.tryFirst)).toEqual(['e8d8']);
  });
});

describe('a mate that punishes many tries is one standing line (reviewer, 2026-12-06)', () => {
  // HvrXmUORIcQ: after …Rxg2+ Kf1, every knight move walks into …Rg2+ Ke1 …Qe2#.
  const fen = '4r1k1/pb3pb1/4pnN1/1p6/2qP1P2/2N1B2R/PP2r3/R4K2 w - - 0 29';
  const lines = [
    { moves: ['c3e2', 'f7g6', 'b2b3', 'c4d3', 'f1e1', 'f6h5'], cp: -703, mate: null },
    { moves: ['c3b5', 'e2g2', 'f1e1', 'c4e2'], cp: null, mate: -2 },
    { moves: ['c3b1', 'e2g2', 'f1e1', 'c4e2'], cp: null, mate: -2 },
    { moves: ['c3a4', 'e2g2', 'f1e1', 'c4e2'], cp: null, mate: -2 },
    { moves: ['c3d1', 'e2g2', 'f1e1', 'c4e2'], cp: null, mate: -2 },
  ];
  it('says the mate once, with the count of tries it answers', () => {
    const r = lineTactics({ fen, prior: null, priorLines: null, lines, tries: null }).filter((x) => x.strike.motif === 'mate');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ role: 'standing', count: 4 });
    expect(renderLineTactic(r[0], 'w')).toBe('Four of your moves here run into …Rg2+ Ke1 …Qe2#, mate in 2.');
    const b = new Chess(fen); b.move('Nb1'); b.move('Rg2+'); b.move('Ke1'); b.move('Qe2#');
    expect(b.isCheckmate()).toBe(true);
  });
});

describe('a shot is said only when new or changed on this board', () => {
  // lLkqjBOGgek move 29…Qxd4+: the board before (…Qxd4+ Qxd4 Ne2+ Kh1 Nxg3+)
  // already held the knight fork, so the board after it does not say it again.
  const before = '5rk1/1p4p1/2pq4/7p/p2Ppn2/P5PP/1P1Q2PN/5RK1 b - - 0 29';
  const after = '5rk1/1p4p1/2p5/7p/p2qpn2/P5PP/1P1Q2PN/5RK1 w - - 0 30';
  const now = { moves: ['d2d4', 'f4e2', 'g1h1', 'e2g3', 'h1g1', 'g3e2'], cp: 388, mate: null };
  it('without the board before, the fork in the line is said', () => {
    expect(lineTactics({ fen: after, prior: null, priorLines: null, lines: [now], tries: null }).some((r) => r.role === 'line' && r.strike.motif === 'fork')).toBe(true);
  });
  it('with the same fork in the line before the move, it is not said again', () => {
    const prior = [{ moves: ['d6d4', 'd2d4', 'f4e2', 'g1h1', 'e2g3', 'h1g1'], cp: -388, mate: null }];
    expect(lineTactics({ fen: after, prior: { fenBefore: before, san: 'Qxd4+' }, priorLines: prior, lines: [now], tries: null }).some((r) => r.role === 'line')).toBe(false);
  });
});
