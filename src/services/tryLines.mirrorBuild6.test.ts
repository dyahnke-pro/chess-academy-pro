// Mirror build 6 (-FRuDd_oXz4), builder E: ideas of his the engine does not bear out as stated, said correctly.
// #52 …e4 after …f5 exf5: everything comes off and the pawn stays won; #213 exf5 backs e6 for the knight on g5;
// #276 …Qxh5 Rg1: the bishop on g4 shields g7 from mate.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('the dust settles where it stood (#52)', () => {
  const FEN = 'r1b2rk1/p1p1q1pp/1p1p2n1/3PpP1n/2P5/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 14';
  const FAN: L[] = [{ moves: ['c8f5', 'f3g5', 'h5f4', 'g3f4', 'e5f4', 'd1h5', 'h7h6', 'g5e6', 'f5d3', 'c2d3', 'f4e3', 'h5g6', 'e3e2'], cp: 117 }, { moves: ['e5e4', 'f3d4', 'e4d3', 'f5g6', 'h7g6', 'd1d3', 'c8f5', 'd4f5', 'f8f5', 'e3d4', 'e7f7'], cp: 149 }, { moves: ['h5f6', 'f5g6', 'e5e4', 'f3h4', 'e4d3', 'g6h7', 'f6h7', 'c2d3'], cp: 246 }];
  it('…e4: the pieces come off and you are still the pawn up', () => {
    expect(said(FEN, FAN)).toContain('After …e4 Nd4 …exd3 fxg6 …hxg6 Qxd3 …Bf5 Nxf5 …Rxf5, every capture has been answered, and you are still a pawn up, exactly as before. …e4 wins nothing back.');
  });
  it('not said when the material was level on the board (their pawn back on f7, yours off f5)', () => {
    // same trades, but nobody was ahead: nothing is "still" up
    const level = 'r1b2rk1/p1p1q1pp/1p1p2n1/3Pp2n/2P5/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 14';
    expect(new Chess(level).fen()).toBeTruthy();
    expect(said(level, [{ moves: ['c8f5', 'f3g5'], cp: 0 }, { moves: ['e5e4', 'f3d4', 'e4d3', 'd1d3', 'c8d7', 'a1e1', 'a8e8'], cp: 300 }]).some((x) => /every capture has been answered/.test(x))).toBe(false);
  });
  it('not said when the engine scores the side that is ahead as worse', () => {
    expect(said(FEN, [FAN[0], { ...FAN[1], cp: -40 }, FAN[2]].map((l, i) => (i === 0 ? { ...l, cp: -60 } : l))).some((x) => /every capture has been answered/.test(x))).toBe(false);
  });
});

describe('the trades after a quiet move of the side ahead are not a failed shot', () => {
  it('c4 …Nxd3 Qxd3 …f5 exf5 …Bxf5: not said (c4 hit nothing)', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p2n1/2nPp3/4P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 0 16';
    const t = said(fen, [{ moves: ['c2c4', 'c5d3', 'd1d3', 'f7f5', 'e4f5', 'c8f5', 'd3d2', 'a8e8', 'g1e2'], cp: -60 }, { moves: ['f2f3', 'c5d3', 'c2d3', 'f7f5'], cp: -70 }]);
    expect(t.some((x) => /every capture has been answered/.test(x))).toBe(false);
  });
});

describe('a tie that was already there is not news', () => {
  it('bxc3 …Bxc3+ Kd1: the rook on f8 was tied to f7 on the board itself', () => {
    const fen = 'r1bqkr2/pppp1pQp/2n5/4N3/1b1P4/2n5/PPP2PPP/R1B1KB1R w KQq - 1 8';
    const t = said(fen, [{ moves: ['a2a3', 'c6d4', 'a3b4'], cp: 67 }, { moves: ['b2c3', 'b4c3', 'e1d1', 'c3d4', 'c1h6', 'd8e7', 'e5c6', 'd4g7'], cp: -61 }]);
    expect(t.some((x) => /cannot move: wherever it goes/.test(x))).toBe(false);
  });
});

describe('a pawn try backs a hole the knight is one jump from (#213)', () => {
  const FEN = 'r1b2rk1/p1p1q1pp/1p1p1nn1/3PppN1/2P1P3/3BB1PP/P1P2P1K/R2Q1R2 w - - 2 15';
  const FAN: L[] = [{ moves: ['e4f5', 'e5e4', 'f5g6', 'e4d3', 'g6h7', 'f6h7', 'g5h7', 'g8h7', 'c2d3', 'h7g8', 'f1e1', 'e7f6', 'd1h5'], cp: 194 }, { moves: ['g5e6', 'c8e6', 'e4f5', 'f6d5', 'f5g6', 'd5e3', 'g6h7', 'g8h8', 'f2e3', 'e5e4', 'd3e4', 'e6c4', 'e4d3', 'f8f1'], cp: -66 }, { moves: ['f1g1', 'f5f4', 'g3f4', 'g6f4', 'e3f4', 'e5f4', 'd1f3', 'e7e5', 'g5e6', 'c8e6'], cp: -119 }];
  it('exf5: e6 is held by two pawns, with the bishop that watches it named', () => {
    expect(said(FEN, FAN)).toContain('exf5 also backs e6 for your knight on g5: no pawn of theirs can ever cover that square, your pawns on d5 and f5 hold it, and the knight is one jump away. For now their bishop on c8 watches it.');
  });
  it('not said when a pawn of theirs can still cover the square (their pawn on d7)', () => {
    const fen = 'r1b2rk1/p1ppq1pp/1p3nn1/3PppN1/2P1P3/3BB1PP/P1P2P1K/R2Q1R2 w - - 2 15';
    expect(said(fen, FAN).some((x) => /also backs e6/.test(x))).toBe(false);
  });
  it('not said when no knight is a jump away (the knight on f3)', () => {
    const fen = 'r1b2rk1/p1p1q1pp/1p1p1nn1/3Ppp2/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 2 15';
    expect(said(fen, [{ moves: ['e4f5', 'e5e4'], cp: 194 }, { moves: ['f1g1', 'f5f4'], cp: -119 }]).some((x) => /also backs e6/.test(x))).toBe(false);
  });
});

describe('a piece that cannot move because it shields a mate (#276)', () => {
  const FEN = 'r4rk1/p1p2ppp/3p4/2pP3P/2P1P1bq/3B1pQN/P1P2P1K/R4R2 b - - 1 24';
  const FAN: L[] = [{ moves: ['h4h5', 'f1g1', 'h5h3', 'g3h3', 'g4h3', 'h2h3', 'a7a5', 'h3g3', 'g7g6', 'g3f3', 'a5a4', 'f3g3', 'a4a3', 'f2f4', 'h7h5'], cp: 335 }, { moves: ['h4g3', 'h2g3', 'g4h5', 'h3f4', 'h5g6', 'g3f3', 'f7f5', 'e4f5', 'g6f5', 'f3g3'], cp: 376 }, { moves: ['h4h3', 'g3h3', 'g4h3', 'h2h3', 'a7a5', 'h3g3', 'a5a4', 'g3f3', 'a4a3'], cp: 398 }];
  it('…Qxh5 Rg1: the bishop on g4 is tied to g7, and they trade on h3', () => {
    expect(said(FEN, FAN)).toContain("After …Qxh5 Rg1, their bishop on g4 cannot move: wherever it goes, Qxg7 is mate. The engine's answer is …Qxh3+, trading there instead.");
  });
  it('not said when g7 has a second guard (their knight on e6)', () => {
    const fen = 'r4rk1/p1p2ppp/3pn3/2pP3P/2P1P1bq/3B1pQN/P1P2P1K/R4R2 b - - 1 24';
    expect(said(fen, FAN).some((x) => /cannot move: wherever it goes/.test(x))).toBe(false);
  });
});

describe('the king itself has to guard the pawn (#186)', () => {
  const FEN = 'r1bqk2r/pppp1ppp/8/3nP3/1Q6/8/PPP2PPP/R1B1KB1R w KQkq - 1 9';
  const FAN: L[] = [{ moves: ['b4g4', 'e8f8', 'g4e4', 'd5e7', 'c1d2', 'e7c6', 'e1c1', 'd8e7'], cp: 239 }, { moves: ['b4b3', 'd5e7', 'c1f4', 'e7g6', 'f4g3', 'e8g8', 'e1c1', 'd8g5', 'c1b1', 'g5h5'], cp: 175 }, { moves: ['b4c4', 'c7c6', 'c4g4', 'g7g6', 'g4g3', 'e8g8', 'c1h6', 'd8a5'], cp: 151 }];
  it('Qg4: g7 is unguarded and …Kf8 is the defence, at the cost of castling', () => {
    expect(said(FEN, FAN)).toContain('Qg4 hits their pawn on g7, which nothing guards. The engine defends it with the king, …Kf8, and that costs them the right to castle.');
  });
  it('and it is no longer called a move that threatens nothing, with time for …Kf8', () => {
    expect(said(FEN, FAN).some((x) => /threatens nothing serious/.test(x))).toBe(false);
  });
  it('not said when the pawn is guarded already (their rook on g8)', () => {
    const fen = 'r1bqk1r1/pppp1ppp/8/3nP3/1Q6/8/PPP2PPP/R1B1KB1R w KQq - 1 9';
    expect(said(fen, FAN).some((x) => /defends it with the king/.test(x))).toBe(false);
  });
});

describe('a second capture kept in reserve (#183)', () => {
  const FEN = 'rnb1kr2/pp1pqpQp/4p2B/b3P3/8/PNn5/1PP2PPP/R3KB1R b KQq - 4 11';
  const FAN: L[] = [{ moves: ['a5c7', 'b2c3', 'b8c6', 'f2f4', 'd7d6', 'e1c1', 'd6e5', 'f1b5', 'f7f6', 'f4e5', 'e7g7', 'h6g7', 'c7e5'], cp: 226 }, { moves: ['a5d8', 'b2c3', 'f7f6', 'g7g4', 'f6e5', 'f1d3', 'f8h8'], cp: 296 }, { moves: ['b8c6', 'b3a5', 'c6a5', 'b2c3', 'b7b6', 'f1d3', 'c8b7', 'g7f8', 'e7f8', 'h6f8', 'e8f8'], cp: 314 }];
  it('…Bc7 bxc3 …Nc6: the exchange on f8 is there too, and the engine holds it back', () => {
    expect(said(FEN, FAN)).toContain('After …Bc7 bxc3 …Nc6, Qxf8+ is there as well: by the count it wins the exchange. The engine keeps it in reserve and plays f4 first.');
  });
  it('not said when the engine does not score the gainer clearly better', () => {
    expect(said(FEN, FAN.map((l) => ({ ...l, cp: l.cp - 200 }))).some((x) => /is there as well/.test(x))).toBe(false);
  });
});

describe('a square freed for the king that the line never uses (#124)', () => {
  const FEN = '5rk1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R6R w - - 2 25';
  const FAN: L[] = [{ moves: ['a1e1', 'g7g6', 'g2h2', 'f8f5', 'h1g1', 'f5e5', 'e1e5', 'd6e5', 'g1g4', 'h4f6', 'f3d3', 'g6g5'], cp: 198 }, { moves: ['a1g1', 'f8f5', 'g1e1', 'g7g6', 'e1e8', 'g8g7', 'h1e1', 'f5e5', 'e1e4', 'g6g5', 'e8e5'], cp: 179 }, { moves: ['g2h2', 'f8f6', 'h2g2', 'h5e5', 'a1g1', 'f6f5', 'g1e1', 'g7g5', 'h3g1', 'h4h1', 'g2h1', 'e5e1', 'f3h3'], cp: 164 }, { moves: ['h1g1', 'f8f6', 'g1h1', 'f6g6', 'g2f1', 'h4g4', 'f3g4', 'g6g4', 'a1e1', 'f4f3', 'h1g1', 'g4c4', 'h3g5', 'g7g6'], cp: 160 }];
  it('Rhg1: h1 is free for the king, and the rook goes straight back', () => {
    expect(said(FEN, FAN)).toContain("Rhg1 frees h1 for your king, but the engine's line never uses it: after …Rf6, Rh1 puts the rook straight back.");
  });
  it('not said when the line goes on without the rook returning', () => {
    const fan = FAN.map((l, i) => (i === 3 ? { ...l, moves: ['h1g1', 'f8f6', 'a1e1', 'f6g6', 'g2f1'] } : l));
    expect(said(FEN, fan).some((x) => /never uses it/.test(x))).toBe(false);
  });
});

describe('why the hit is no threat: the count (#58)', () => {
  const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
  const FAN: L[] = [{ moves: ['h5f6', 'f3g1', 'f6d7', 'd1h5', 'd7c5', 'e3c5', 'b6c5', 'f2f4'], cp: 0 }, { moves: ['f8e8', 'f3d2', 'h5f6', 'd1f3', 'f6d7', 'a2a4', 'a7a5', 'f3g2'], cp: 45 }, { moves: ['a7a6', 'f3d2', 'h5f6', 'f2f4', 'e5f4', 'g3f4', 'b6b5', 'c4b5'], cp: 63 }, { moves: ['c7c6', 'f3g1', 'h5f6', 'a2a4', 'h7h6', 'a4a5', 'a8b8', 'a1a3'], cp: 78 }];
  it('…c6 can be left alone: d5 is guarded twice and hit once', () => {
    expect(said(FEN, FAN)).toContain('If …c6, it hits your pawn on d5 but threatens nothing serious, so you have time for Ng1. Your pawn on d5 is guarded twice and hit once, so it can be left where it is.');
  });
  it('no count is given when nothing guards the pawn (your c4 and e4 pawns gone)', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/8/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
    expect(said(fen, FAN).some((x) => /is guarded (once|twice) and hit/.test(x))).toBe(false);
  });
});

describe('the king takes, and the home knight guards the square too (#81)', () => {
  const FEN = 'r1b2rk1/p1pn1ppp/1p1p4/3Pp3/2P1P2q/3BB3/P1P2PK1/R2Q1RN1 b - - 1 17';
  const FAN: L[] = [{ moves: ['f7f5', 'e4f5', 'e5e4', 'd3e2', 'd7e5', 'f2f4', 'e4f3', 'g1f3', 'h4g4', 'g2f2', 'c8f5'], cp: -94 }, { moves: ['d7c5', 'f2f4', 'c5d3', 'c2d3', 'f7f5', 'd1e1', 'h4h5', 'f4e5'], cp: 17 }, { moves: ['b6b5', 'd1f3', 'b5c4', 'd3e2', 'f7f5', 'e4f5', 'd7b6', 'f3g3', 'h4e4', 'e2f3', 'e4f5'], cp: 106 }, { moves: ['h4h3', 'g2h3', 'f7f5', 'e4f5', 'd7c5', 'h3h2', 'c8f5', 'd3e2'], cp: 727 }];
  it('…Qh3+: h3 is held by the king and by the knight on g1', () => {
    expect(said(FEN, FAN)).toContain('…Qh3+ does not work: your king on g2 guards h3, and so does your knight on g1, so Kxh3 takes the queen at once.');
  });
  it('not said when no knight stands on g1', () => {
    const fen = 'r1b2rk1/p1pn1ppp/1p1p4/3Pp3/2P1P2q/3BB3/P1P2PK1/R2Q1R2 b - - 1 17';
    expect(said(fen, FAN).some((x) => /and so does your knight/.test(x))).toBe(false);
  });
});

describe('the reserve capture is priced by the capture itself, not by the square', () => {
  // …f4 gxf4 …g6: the f-pawn can take the knight on e5 for two points; the queen taking it loses the queen.
  const FEN = 'r1b2rk1/p1p1q1pp/1p1p4/3Pnp1Q/2P1P3/3BB1PP/P1P2P1K/R4R2 b - - 0 15';
  it('Qxe5 is never said to win anything', () => {
    const t = said(FEN, [{ moves: ['f5e4', 'd3e2', 'f8f5', 'h5h4', 'e5f3', 'e2f3', 'e7h4', 'g3h4', 'f5f3', 'f1h1', 'f3h3', 'h2g2', 'h3f3'], cp: -179 }, { moves: ['f5f4', 'g3f4', 'g7g6', 'f1g1', 'g8h8', 'h5h6', 'e5f3', 'h2h1', 'h8g8', 'f4f5', 'f3g1', 'a1g1', 'e7g7', 'h6h4', 'g8f7'], cp: 364 }]);
    expect(t.some((x) => /Qxe5 is there as well/.test(x))).toBe(false);
  });
});

describe('only a rook stepping aside is read as making room for the king', () => {
  it('…Qc7 Bf4 …Qd8: not said of a queen', () => {
    const fen = 'rnbqk2r/p3p1bp/2p2np1/1p1p4/3P4/2N1BP2/PPPQ2PP/1K1R1BNR b kq - 1 10';
    const t = said(fen, [{ moves: ['e8g8', 'e3h6'], cp: 30 }, { moves: ['d8c7', 'e3f4', 'c7d8', 'f4h6'], cp: 90 }]);
    expect(t.some((x) => /never uses it/.test(x))).toBe(false);
  });
});

describe('a take-back that is itself taken is a trade, not a piece dropped', () => {
  it('exf5 …Bxf5 Bxf5 …Rxf5 is bishop for bishop: no "drops your bishop"', () => {
    const fen = 'r1b2rkn/p1p1q1pp/1p1p4/2nPpp1P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 w - - 0 18';
    const t = said(fen, [{ moves: ['e4f5', 'c8f5', 'd1e2', 'a8e8', 'g1h3', 'f5h3', 'h2h3', 'h8f7', 'a1e1', 'f7g5'], cp: -33 }, { moves: ['e3c5', 'b6c5', 'e4f5', 'c8f5', 'g1h3', 'f5h3', 'h2h3', 'h8f7', 'd1d2', 'e5e4'], cp: -70 }]);
    expect(t.some((x) => /drops your bishop on f5/.test(x))).toBe(false);
  });
});
