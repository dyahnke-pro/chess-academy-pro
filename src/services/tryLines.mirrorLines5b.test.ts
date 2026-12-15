// Mirror build 5 (-FRuDd_oXz4), second pass: #216 nothing saves both forked pieces, so the exchange is given;
// the guard that "holds" must hold in its own engine line; #191 a pin against a loose piece wins the knight back.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

// …f5 exf5 …Bxf5 Bxf5 …Rxf5 g4: the pawn forks rook and knight. Every legal move, the bench's depth-12 fan.
const F216 = 'r5k1/p1p1q1pp/1p1p2n1/3Ppr1n/2P3P1/4BN1P/P1P2P1K/R2Q1R2 b - - 0 16';
const FAN216: L[] = [{"moves": ["f5f3", "d1f3", "a8f8", "f3e4", "h5f6", "e4f5", "f6d5", "e3g5", "e7e8"], "cp": -69}, {"moves": ["e5e4", "g4f5", "e4f3", "d1f3", "e7e5", "h2g1", "g6f4", "e3f4", "e5f5"], "cp": 164}, {"moves": ["f5f7", "g4h5", "g6f4", "f1g1", "h7h6", "f3d2", "a8f8", "d2e4", "g8h8"], "cp": 295}, {"moves": ["f5f6", "g4h5", "e5e4", "f3d4", "g6e5", "e3g5", "h7h6", "g5f6", "e7f6"], "cp": 303}, {"moves": ["a8f8", "g4f5", "f8f5", "f1g1", "g6f4", "f3d2", "f4h3", "d1g4", "h3f4"], "cp": 317}, {"moves": ["f5f4", "g4h5", "a8f8", "e3f4", "g6f4", "f3g1", "f8f5", "a2a4", "f5h5"], "cp": 335}, {"moves": ["f5f8", "g4h5", "g6f4", "h5h6", "f8f5", "f1g1", "g7g6", "f3d2", "a8f8"], "cp": 344}, {"moves": ["e7f6", "g4f5", "f6f5", "f3d2", "h5f6", "f1g1", "a8f8", "g1g5", "f5d7"], "cp": 364}, {"moves": ["e7d7", "g4f5", "d7f5", "f3d2", "h5f6", "d1f3", "f5c2", "f1c1", "c2a4"], "cp": 366}, {"moves": ["e7f8", "g4f5", "f8f5", "f3d2", "h5f4", "d1g4", "f5c2", "f1g1", "a8f8"], "cp": 367}, {"moves": ["e7f7", "g4f5", "f7f5", "f3d2", "h5f6", "f1g1", "a8f8", "d1e2", "g6f4"], "cp": 378}, {"moves": ["g6f4", "g4f5", "e7f6", "f3d2", "f6f5", "d1f3", "f5c2", "a2a4", "a7a5"], "cp": 380}, {"moves": ["b6b5", "g4f5", "g6f4", "f1g1", "a8f8", "f3g5", "f8f5", "d1g4", "g7g6"], "cp": 417}, {"moves": ["g8h8", "g4f5", "g6f4", "f1g1", "a8f8", "f3g5", "f8f5", "g5e4", "g7g6"], "cp": 419}, {"moves": ["h5f4", "g4f5", "e7d7", "f3g5", "d7f5", "d1g4", "a8f8", "g4f5", "f8f5"], "cp": 420}, {"moves": ["a8c8", "g4f5", "g6f4", "f1g1", "c8f8", "f3g5", "f8f5", "d1g4", "g7g6"], "cp": 423}, {"moves": ["h7h6", "g4f5", "g6f4", "f3d2", "e7d7", "f1g1", "a8f8", "e3f4", "h5f4"], "cp": 426}, {"moves": ["h5g3", "f2g3", "f5f8", "h2g2", "e5e4", "f3d2", "f8f1", "d1f1", "g6e5"], "cp": 432}, {"moves": ["a7a5", "g4f5", "g6f4", "f1g1", "a8f8", "f3g5", "f8f5"], "cp": 433}, {"moves": ["a8b8", "g4f5", "g6f4", "f3d2", "b8f8", "d1g4"], "cp": 438}, {"moves": ["a7a6", "g4f5", "g6f4", "f1g1", "a8f8", "f3d2", "e7d7", "d1g4", "f8f5"], "cp": 439}, {"moves": ["c7c6", "g4f5", "g6f4", "f3d2", "c6d5", "d1g4", "d5c4", "f1g1", "a8f8"], "cp": 445}, {"moves": ["a8e8", "g4f5", "g6f4", "f3d2", "e5e4", "d1g4", "e7e5", "h2h1", "e8f8"], "cp": 453}, {"moves": ["g6h4", "f3h4", "f5f7", "h4f5", "e7f6", "f5h6", "g7h6", "g4h5", "a8f8"], "cp": 456}, {"moves": ["a8d8", "g4f5", "g6f4", "f3d2", "e7d7", "f1g1", "d7f5", "d1g4", "f5c2"], "cp": 459}, {"moves": ["c7c5", "g4f5", "g6f4", "f3d2", "a8f8", "f1g1", "f8f5", "d1g4", "e7f7"], "cp": 479}, {"moves": ["e7d8", "g4f5", "g6f4", "f3d2", "d8f6", "d1g4"], "cp": 481}, {"moves": ["f5g5", "e3g5", "h5f6", "f3h4", "g6h4", "g5h4", "a8f8", "h2h1", "e7f7"], "cp": 508}, {"moves": ["e7e8", "g4f5", "g6e7", "f3h4", "e8f7", "d1g4", "a8f8", "f1g1", "e7f5"], "cp": 509}, {"moves": ["h5f6", "g4f5", "e5e4", "f5g6", "e4f3", "d1f3", "h7g6", "h2g1", "a8f8"], "cp": 512}, {"moves": ["g8f7", "g4f5", "g6f4", "f1g1", "f7g8", "f3g5", "a8f8"], "cp": 514}, {"moves": ["g6h8", "g4f5", "a8f8", "f3g5", "h7h6", "d1h5", "h6g5", "h5g4", "e7d7"], "cp": 518}, {"moves": ["g8f8", "g4f5", "g6f4", "f1g1", "f8g8", "f3g5", "a8f8", "g5e6", "f4e6"], "cp": 531}, {"moves": ["g6f8", "g4f5", "e7f6", "f1g1", "h5f4", "e3f4", "a8e8", "f4e3"], "cp": 551}, {"moves": ["e7h4", "f3h4", "g6h4", "g4f5", "h5f6", "f1g1", "a8f8"], "cp": 663}, {"moves": ["e7g5", "e3g5", "f5f3", "d1f3", "h5f6", "f1g1", "g6f4", "f3e3", "a8f8"], "cp": 703}, {"moves": ["e7e6", "d5e6", "f5f3", "d1f3", "a8f8", "f3b7", "h5f4", "b7c7", "f4e6"], "cp": 779}];
// …Kxe7 at the end of his pin-variation line: they are a knight up, Bd2 pins it against the loose bishop on a5.
const F191 = 'r1b2r2/ppp1kp1p/2p5/b7/3P4/P1n5/1PP2PPP/R1B1KB1R w KQ - 0 12';
const FAN191: L[] = [{"moves": ["c1d2", "c8f5", "f2f3", "f8e8", "d2c3", "a5c3", "b2c3", "f5c2"], "cp": 48}, {"moves": ["c1g5", "e7d7", "g5e3", "c3d5", "b2b4", "a5b6", "f1d3", "a7a5", "e1g1"], "cp": -222}, {"moves": ["f1d3", "c3d5", "e1f1", "b7b5", "d3h7", "f8h8", "h7e4", "a5b6", "c2c3"], "cp": -232}, {"moves": ["h2h4", "f8e8", "f1d3", "c3b5", "c2c3", "b5d4", "e1g1", "d4e6", "f1e1"], "cp": -271}, {"moves": ["c1e3", "c3d5", "b2b4", "a5b6", "c2c4", "d5e3", "f2e3", "a7a5", "c4c5"], "cp": -285}, {"moves": ["f1c4", "c3d5", "c2c3", "b7b5", "c4d3", "f8g8", "e1f1", "h7h5"], "cp": -291}];

describe('nothing saves both forked pieces (#216)', () => {
  it('…Rxf3 gives the exchange, with the fork as the reason and the engine gap as the proof', () => {
    expect(said(F216, FAN216)).toContain("…Rxf3 gives up the rook for your knight on f3, and nothing else saves material: your pawn on g4 hits their rook on f5 and their knight on h5 at once, and no move saves both. The engine rates every other move at least two pawns worse for them, …e4 the next best.");
  });
  it('not said when only some of the legal moves are read (no proof that every other move is worse)', () => {
    expect(said(F216, FAN216.slice(0, 5)).some((x) => /nothing else saves material/.test(x))).toBe(false);
  });
  it('a guard move that itself loses the knight is never said to make …e4 hold', () => {
    expect(said(F216, FAN216).some((x) => /guards f5, and then …e4 holds/.test(x))).toBe(false);
  });
});

describe('pinned against a loose piece (#191)', () => {
  it('Bd2 wins the knight back, and why', () => {
    expect(said(F191, FAN191)).toContain('You win the knight back with Bd2: it pins their knight on c3 against their bishop on a5, which nothing guards. The knight is now hit twice and guarded once, and if it moves away your bishop takes the bishop behind it.');
  });
  it('not said when the bishop behind is guarded (their pawn on b6)', () => {
    const t = said('r1b2r2/p1p1kp1p/1pp5/b7/3P4/P1n5/1PP2PPP/R1B1KB1R w KQ - 0 12', FAN191);
    expect(t.some((x) => /pins their knight on c3 against/.test(x))).toBe(false);
  });
});

describe('the guard is a knight still on its home square (#272)', () => {
  // …Qg5+ Kh2 …Qh4+ Kg2 …Bg4 Qxf4: the check on h3 is met by the knight that never left g1.
  const FEN = 'r4rk1/p1p2ppp/3p4/2pP3P/2P1PQbq/3B4/P1P2PK1/R4RN1 b - - 0 21';
  const BEST: L[] = [
    { moves: ['f7f5', 'f4g3', 'h4g5', 'e4f5', 'g5h5', 'a1e1', 'f8f7', 'e1e6'], cp: 347 },
    { moves: ['h4h5', 'f2f3', 'g4c8', 'f4h2', 'h5g6', 'h2g3', 'g6g3', 'g2g3'], cp: 359 },
  ];
  it('…Bh3+ fails to the knight on g1, named as the guard of h3', () => {
    const t = said(FEN, [...BEST, { moves: ['g4h3', 'g1h3', 'h4h5', 'f1g1', 'f7f5', 'f4g3', 'f5f4', 'h3f4'], cp: 652 }]);
    expect(t.some((x) => /…Bh3\+.*your knight on g1 guards h3.*Nxh3/.test(x))).toBe(true);
  });
  it('not said when the knight has left its home rank (on f2 it is a developed piece like any other)', () => {
    const t = said('r4rk1/p1p2ppp/3p4/2pP3P/2P1PQbq/3B4/P1P2NK1/R4R2 b - - 0 21', [...BEST.map((l) => ({ ...l, moves: l.moves.slice(0, 1) })), { moves: ['g4h3', 'f2h3', 'h4h5'], cp: 652 }]);
    expect(t.some((x) => /guards h3/.test(x))).toBe(false);
  });
});

describe('the same step aside on the wrong square (#286/#302/#312)', () => {
  // 20…Re8: the rook leaves f1 so the king can run there; on e1 it stands on the king's next square.
  const FEN = 'r1b1r1k1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 2 21';
  const BE2: L = { moves: ['d3e2', 'e8e4', 'f3e4', 'h4g5', 'g2h2', 'g5h4'], cp: 0 };
  const RFC1: L = { moves: ['f1c1', 'e8e5', 'g2f1', 'e5g5', 'e4e5', 'h4h2', 'e5e6', 'h2g1', 'f1e2', 'g1g4'], cp: -21 };
  const RFE1: L = { moves: ['f1e1', 'e8e5', 'g2f1', 'e5g5', 'e4e5', 'c8g4', 'f3g2', 'h4h5', 'd3e4', 'g4h3'], cp: -239 };
  it('Rfe1 clears f1 too, but takes e1 from the king: about two pawns below Rfc1', () => {
    const t = said(FEN, [BE2, RFC1, RFE1]);
    expect(t).toContain('Rfe1 steps the rook off f1 so that your king can run there: after …Re5, Kf1 takes it, away from their bishop on c8 and their queen on h4. The rook steps aside first, then the king goes. But from e1 the rook takes e1 away from your king once it stands on f1: the engine rates Rfe1 about two pawns below Rfc1, which leaves that square free.');
    expect(t.some((x) => /^Rfc1 steps the rook off f1.*then the king goes\.$/.test(x))).toBe(true);
  });
  it('no comparison when Rfc1 is not read', () => {
    expect(said(FEN, [BE2, { ...RFC1, moves: ['a1c1', 'e8e5'] }, RFE1]).some((x) => /takes e1 away/.test(x))).toBe(false);
  });
});

describe('a pawn push that leaves its hit on a piece (#181)', () => {
  const FEN = 'rnb1kr2/pp1pqpQp/4p2B/b3P3/3N4/P1n5/1PP2PPP/R3KB1R w KQq - 3 11';
  const NB3: L = { moves: ['d4b3', 'a5c7', 'b2c3', 'b8c6', 'f2f4', 'd7d6', 'e1c1', 'd6e5', 'c1b2'], cp: 280 };
  const BD2: L = { moves: ['h6d2', 'b8c6', 'b2c3', 'c6d4', 'c3d4', 'a5d2', 'e1d2', 'e7h4', 'd2c3'], cp: 142 };
  const B4: L = { moves: ['b2b4', 'a5b6', 'd4b5', 'c3b5', 'f1b5', 'f7f6', 'g7g3', 'b8c6', 'b5c6'], cp: -110 };
  it('b4 is wrong because the pawn must stay on b2 to take the knight', () => {
    expect(said(FEN, [NB3, BD2, B4])).toContain('b4 takes your pawn off b2, the square it hits their knight on c3 from: the pawn has to stay there to take the knight. The engine\'s line is Nb3 first, and then bxc3.');
  });
  it('not said when the engine\'s best line does not take the knight with that pawn', () => {
    const t = said(FEN, [{ moves: ['d4b3', 'a5c7', 'f2f4', 'b8c6'], cp: 280 }, BD2, B4]);
    expect(t.some((x) => /has to stay there/.test(x))).toBe(false);
  });
});

describe('the piece that moves away was a guard (#180)', () => {
  const FEN = 'rnbqkr2/pp1p1pQp/4p3/4P3/1b1N4/P1n5/1PP2PPP/R1B1KB1R b KQq - 0 9';
  const NB5: L = { moves: ['c3b5', 'a3b4', 'b5d4', 'c1g5', 'd8b6', 'g5h6', 'b6b4', 'c2c3', 'd4f5'], cp: 173 };
  const NC6: L = { moves: ['b8c6', 'a3b4', 'c6d4', 'b2c3', 'd4f5', 'g7f6', 'd8c7', 'c1d2', 'f8g8'], cp: 226 };
  const BA5: L = { moves: ['b4a5', 'c1h6', 'd8e7', 'd4b3', 'a5c7', 'b2c3', 'b8c6', 'f2f4', 'd7d6'], cp: 281 };
  it('…Ba5 leaves the rook on f8 a guard short, and Bh6 threatens it', () => {
    expect(said(FEN, [NB5, NC6, BA5])).toContain('…Ba5 takes their bishop off b4, where it guarded their rook on f8: the rook is a guard short, so Bh6 threatens to win it. …Qe7 adds a guard, but the count on f8 still wins the exchange for you.');
  });
  it('not said for …Be7: the bishop still guards f8 from e7', () => {
    const t = said(FEN, [NB5, NC6, { moves: ['b4e7', 'c1h6', 'a7a6'], cp: 265 }]);
    expect(t.some((x) => /a guard short/.test(x))).toBe(false);
  });
});

describe('a discovered check that does no harm (#176)', () => {
  // the pin variation: …Nxc3, and Qxg7 allows the knight to move with check from the bishop on b4.
  const FEN = 'rnbqk2r/pp1p1ppp/4p3/4P3/1b1N2Q1/2n5/PPP2PPP/R1B1KB1R w KQkq - 0 8';
  const QXG7: L = { moves: ['g4g7', 'h8f8', 'a2a3', 'd8a5', 'd4b3', 'c3e4', 'a3b4', 'a5b4', 'b3d2', 'e4d2'], cp: 137 };
  const A3: L = { moves: ['a2a3', 'b4f8', 'b2c3', 'd8c7', 'g4g3', 'a7a6', 'f1e2', 'd7d6', 'c1f4'], cp: 49 };
  it('Qxg7: the knight can check by stepping away, and none of its squares hits the queen', () => {
    expect(said(FEN, [QXG7, A3])).toContain("Qxg7 leaves them a discovered check, their knight on c3 stepping off the line of their bishop on b4, but it does no harm: no square the knight can go to with check hits your queen on g7 or takes a piece. The engine's line lets …Ne4+ happen and still has you ahead.");
  });
  it('not said when a knight check would hit the queen (queen left on f4 by h3: …Ne2+ and …Nd5+ hit it)', () => {
    const t = said('rnbqk2r/pp1p1ppp/4p3/4P3/1b1N1Q2/2n5/PPP2PPP/R1B1KB1R w KQkq - 0 8', [{ moves: ['h2h3', 'c3e4', 'c2c3', 'e4f6'], cp: 137 }, { moves: ['a2a3', 'b4f8', 'b2c3'], cp: 49 }]);
    expect(t.some((x) => /discovered check/.test(x) && /does no harm/.test(x))).toBe(false);
  });
});

describe('a win back that still leaves the side behind (#54)', () => {
  // …f5 exf5 …e4 fxg6: you have taken the knight; …exd3 takes the bishop back, and you take on h7 and d3.
  const FEN = 'r1b2rk1/p1p1q1pp/1p1p2P1/3P3n/2P1p3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 15';
  const RXF3: L = { moves: ['f8f3', 'g6h7', 'g8h8', 'f1g1', 'h5g3', 'd1f3', 'e4f3', 'g1g3', 'e7e5', 'a1g1'], cp: 142 };
  const EXF3: L = { moves: ['e4f3', 'g6h7', 'g8h8', 'f1e1', 'c8d7', 'd3f1', 'a8e8', 'e3d4', 'e7f7', 'd1d2'], cp: 200 };
  const EXD3: L = { moves: ['e4d3', 'g6h7', 'g8h7', 'f3g5', 'h7g6', 'c2d3', 'f8h8', 'f1e1', 'h5f6', 'h2g2'], cp: 372 };
  it('…exd3 wins the bishop back but not the material', () => {
    const t = said(FEN, [RXF3, EXF3, EXD3]);
    expect(t.some((x) => /^If …exd3 .*they win back your bishop on d3, but that does not level the material: when the line settles they are still 2 pawns' worth down\. Even so, the engine prefers …Rxf3\.$/.test(x))).toBe(true);
  });
  it('a plain recapture that levels the material says nothing more (gxf3 after …Bxf3)', () => {
    const t = said('r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP3/2P2b2/PP4PP/RNB1QRK1 w kq - 0 10', [{ moves: ['g2f3', 'f8d6', 'c1e3', 'e8g8'], cp: 30 }, { moves: ['f1f3', 'e5d4', 'c3d4', 'd7b6'], cp: 10 }]);
    expect(t.some((x) => /does not level the material/.test(x))).toBe(false);
  });
});

describe('nearly trapped because its own king has the retreat square (#285)', () => {
  // 20…Re8 21.Nh3 Bg4: with the king on g2 the queen cannot drop back there.
  const BEST: L = { moves: ['d3e2', 'e8e4', 'f3e4', 'h4g5', 'g2h2', 'g5h4'], cp: 0 };
  const NH3: L = { moves: ['g1h3', 'c8g4', 'h3f4', 'g4f3', 'g2f3', 'e8e5', 'f1h1', 'h4f6'], cp: -424 };
  it('king on g2: the queen has only f4, and g2 is named as the square its king takes', () => {
    const t = said('r1b1r1k1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 2 21', [BEST, NH3]);
    expect(t.some((x) => /^After Nh3 …Bg4, your queen on f3 is (nearly|almost) trapped.*f4.* Your own king stands on g2, the square the queen would otherwise drop back to\.$/.test(x))).toBe(true);
  });
  it('king on h2: no such sentence (g2 is free for the queen)', () => {
    const t = said('r1b1r1k1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2P1K/R4RN1 w - - 2 21', [{ moves: ['d3e2', 'e8e4'], cp: 0 }, { moves: ['g1h3', 'c8g4', 'f3g2', 'g4h3'], cp: -100 }]);
    expect(t.some((x) => /own king stands on/.test(x))).toBe(false);
  });
});

describe('a guard that is tied down, and the attacker with it (#64/#65)', () => {
  const FEN = 'r1b2rk1/p1pq1ppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 1 14';
  const NG1: L = { moves: ['f3g1', 'h5f6', 'a2a4', 'a7a5', 'f2f4', 'e5f4', 'g3f4', 'f8e8'], cp: 51 };
  const KG1: L = { moves: ['h2g1', 'h5f6', 'h3h4', 'd7h3', 'f3g5', 'h3g4', 'd3e2'], cp: -35 };
  it('Ng1: the knight is tied to g1 while the queen aims at h3, and free once it leaves', () => {
    expect(said(FEN, [NG1, KG1])).toContain('Ng1 gives your pawn on h3 the guard it needs: without the knight, …Qxh3+ wins it. So the knight is tied to g1 for as long as their queen on d7 aims at h3. The tie runs both ways: the moment the queen leaves that line, your knight is free again.');
  });
  it('not said when the pawn is not hit (their queen on d8)', () => {
    const t = said('r1bq1rk1/p1p2ppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 1 14', [NG1, KG1]);
    expect(t.some((x) => /tied to g1/.test(x))).toBe(false);
  });
});

describe('a plain trade is not "enough for it" (#15 board)', () => {
  const FEN = 'r1bqk2r/ppppnppp/5n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQK2R b KQkq - 2 6';
  const t = said(FEN, [
    { moves: ['c7c6', 'e1g1', 'e7g6', 'd5c6', 'b7c6', 'c3e2', 'b4e7', 'h2h3'], cp: 0 },
    { moves: ['d7d6', 'e1g1', 'b4c3', 'b2c3', 'e7g6', 'f3d2', 'a7a5', 'd2c4'], cp: 0 },
    { moves: ['b4c3', 'b2c3', 'd7d6', 'e1g1', 'e8g8', 'f3d2', 'f6d7', 'd2b3'], cp: 5 },
  ]);
  it('…Bxc3+ bxc3 is said as a win back with no compensation tail', () => {
    expect(t).toContain('If …Bxc3+ bxc3, you win back their bishop on c3.');
    expect(t.some((x) => /win back.*enough for it/.test(x))).toBe(false);
  });
  it('and the recapturing pawn\'s road to c4 is said (#15)', () => {
    expect(t).toContain('After …Bxc3+ bxc3, your pawns are doubled, but you get the bishop pair. The pawn that took back can go on to c4, where it backs your pawn on d5.');
  });
});
