// 358seoKegqA #110: Nh4 takes the knight on f3 off its watch on d4, the
// outpost for their knight on c6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = '3r1rk1/pp1bq1p1/2n1pn1p/2p5/2P5/2N2NP1/PP2BP1P/R2QR1K1 w - - 3 17';
const R = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });
// The stored read of the board (bench r4), White's view.
const READS = [
  R(['d1c2', 'c6d4', 'f3d4', 'c5d4', 'c3e4', 'd7c6'], -109),
  R(['e2d3', 'e6e5', 'd1b1', 'd7g4', 'f3h4', 'e7f7'], -114),
  R(['d1c1', 'e6e5', 'e2f1', 'e7f7', 'f1g2', 'f6g4'], -120),
  R(['e2f1', 'd7e8', 'd1b1', 'f6g4', 'f1h3', 'e8h5'], -121),
  R(['f3h4', 'e7f7', 'f2f4', 'e6e5', 'f4e5', 'd7h3'], -132),
];

describe('tryLines — the watch on an outpost given up', () => {
  const all = tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Bf1' });
  it('Nh4: the knight on f3 no longer covers d4, the outpost for their knight on c6', () => {
    const t = all.find((x) => x.uci === 'f3h4' && x.claim.kind === 'outpost-watch-off');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('If Nh4, your knight on f3 no longer covers d4, the outpost for their knight on c6: no pawn of yours can ever hit that square.');
  });
  it('control: Bf1 never covered d4 — no claim', () => {
    expect(all.some((x) => x.uci === 'e2f1' && x.claim.kind === 'outpost-watch-off')).toBe(false);
  });
});

// 358seoKegqA #85: after …Nxg3 hxg3, …Bf6 brings the bishop on e7 to d4 too.
const FEN85 = 'r2q1rk1/pp1bb1p1/2n1p2p/2p5/2P5/2N2NP1/PP2BPP1/R2Q1RK1 b - - 0 15';
// The board's read (bench r4 reads-extra, depth 12), White's view.
const READS85 = [
  R(['d7e8', 'd1c2', 'd8b6', 'f1e1', 'e7f6', 'c3e4', 'b6b2', 'c2b2', 'f6b2'], 20),
  R(['e7f6', 'c3e4', 'f6e7', 'd1c2', 'd8b6', 'f1e1', 'a8d8', 'e4c3'], 31),
  R(['f8f6', 'd1c2', 'd7e8', 'a1d1', 'd8b6', 'f1e1', 'e8g6'], 44),
  R(['a8b8', 'e2d3', 'e7f6', 'd1e1', 'c6d4', 'a1d1', 'd4f3', 'g2f3', 'f6d4', 'c3b5', 'd4b2'], 54),
  R(['d8e8', 'e2d3', 'e7f6', 'c3e4', 'f6e7', 'd3c2', 'a8d8', 'd1e2'], 63),
];

describe('tryLines — one more guard on the outpost', () => {
  const all = tryLines({ fen: FEN85, reads: READS85, rating: 1500, played: null });
  it('…Bf6: the bishop on e7 covers d4 too, the outpost for their knight on c6', () => {
    const t = all.find((x) => x.uci === 'e7f6' && x.claim.kind === 'outpost-guard-on');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('…Bf6 brings their bishop on e7 to cover d4 too, the outpost for their knight on c6: no pawn of yours can ever hit that square.');
  });
  it('control: …Be8 covers nothing new on d4 — no claim', () => {
    expect(all.some((x) => x.uci === 'd7e8' && x.claim.kind === 'outpost-guard-on')).toBe(false);
  });
});

// 358seoKegqA #74: after Bf4 …Ne4 Nxe4, …Rxf4 takes White's last dark-squared bishop.
const FEN74 = 'r2q1rk1/pp1bb1pp/2n1p3/2p5/2P1NB2/5N2/PP2BPPP/R2Q1RK1 b - - 0 13';
// The board's read (bench r4 reads-extra, depth 12), White's view.
const READS74 = [
  R(['f8f4', 'd1d3', 'd8c7', 'a1d1', 'a8d8', 'd3e3', 'b7b6', 'f1e1'], 35),
  R(['c6d4', 'f4g3', 'd7a4', 'b2b3', 'a4c6', 'f3d4', 'd8d4', 'd1d4'], 476),
  R(['d7e8', 'd1d8', 'a8d8', 'f4g3', 'e8g6', 'e4c3', 'c6d4', 'e2d1'], 495),
  R(['d8e8', 'f4g3', 'a8d8', 'd1e1', 'e6e5', 'e4c3', 'c6d4', 'e2d1'], 514),
  R(['e6e5', 'f4e3', 'c6d4', 'e4g3', 'd4e2', 'd1e2', 'f8f3', 'g2f3'], 523),
];

describe('tryLines — the outpost loses its last rival bishop', () => {
  const all = tryLines({ fen: FEN74, reads: READS74, rating: 1500, played: null });
  it('…Rxf4 takes your last dark-squared bishop: nothing contests d4 with a bishop', () => {
    const t = all.find((x) => x.uci === 'f8f4' && x.claim.kind === 'outpost-rival-gone');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('…Rxf4 takes your bishop on f4, your last dark-squared bishop: no bishop of yours is left to contest d4, the outpost for their knight on c6, which no pawn of yours can ever hit.');
  });
  it('control: …e5 takes no bishop — no claim', () => {
    expect(all.some((x) => x.uci === 'e6e5' && x.claim.kind === 'outpost-rival-gone')).toBe(false);
  });
});

// 358seoKegqA #65/#66: b3 opens b2 for the bishop on c1, a try the engine has close to its best.
const FEN66 = 'r2q1rk1/pp1bb1pp/2n1pn2/2p5/2P5/2N2N2/PP2BPPP/R1BQ1RK1 w - - 6 12';
// As the probe hands them: the board's top three reads (bench r4, depth 12) and the weighing read of
// the tries b3 and g3 (try-reads-extra), White's view.
const READS66 = [
  R(['c1f4', 'd7e8', 'd1b3', 'f6h5', 'a1d1', 'd8c8', 'f4e3', 'h7h6'], 31),
  R(['f1e1', 'd8b6', 'e2d3', 'a8d8', 'c1f4', 'b6b2', 'c3a4', 'b2a3'], 25),
  R(['h2h3', 'd7e8', 'f1e1', 'e8g6', 'c1e3', 'd8d1', 'a1d1', 'a8d8'], 20),
  R(['b2b3', 'd7e8', 'd1e1', 'c6d4', 'e2d1', 'd8b6', 'c1a3'], -12),
  R(['g2g3', 'e6e5', 'c3d5', 'e5e4', 'd5f6', 'e7f6', 'd1d5', 'g8h8', 'd5e4'], -80),
];

describe('tryLines — room for a fianchetto', () => {
  const all = tryLines({ fen: FEN66, reads: READS66, rating: 1500, played: 'Bf4' });
  it('b3 opens b2 for the bishop on c1', () => {
    const t = all.find((x) => x.uci === 'b2b3' && x.claim.kind === 'fianchetto-room');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('b3 opens b2 for your bishop on c1: one more home for it, on the long diagonal.');
  });
  it('control: g3 has no bishop on f1 behind it — no claim', () => {
    expect(all.some((x) => x.uci === 'g2g3' && x.claim.kind === 'fianchetto-room')).toBe(false);
  });
});
