// THE ROUND-4 READERS, EACH WHERE IT IS THE CAUSE (wiring round 5,
// 2026-12-18): a chess.js-legal board and both lines, where the reader fires
// and its sentence says the board. Each fails on code without that reader;
// the x-ray fails on round 4's own draft (it asked for a blocker of theirs,
// which the ready read never returns), the hole on a board whose bishop of
// that colour is gone (the colour complex's case, said once).
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';

const legal = (fen: string, line: readonly string[]): boolean => {
  const c = new Chess(fen);
  for (const u of line) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; } }
  return true;
};
const find = (fen: string, good: string[], other: string[], reader: string) => {
  expect(legal(fen, good) && legal(fen, other)).toBe(true);
  return boardCauses(fen, good, other, null, NO_BOARD_CONTEXT).find((b) => b.reader === reader) ?? null;
};

describe('round 4 readers: each the cause on its own board', () => {
  it('x-ray: Bd3 lines the bishop up on their queen on g6 behind your knight on e4', () => {
    const r = find('6rk/pp4pp/6q1/8/4N3/8/PPP2PPP/5BK1 w - - 0 20', ['f1d3', 'h7h6'], ['a2a3', 'h7h6'], 'x-ray');
    expect(r?.job).toBe('lines your bishop up on their queen on g6 behind your knight on e4');
  });
  it('queen-grab-trap: Qxb7 walks into Rb8 (real board, David\'s game)', () => {
    const r = find('r2qk2r/pp3ppp/2ppbn2/1Qb1p3/1n2P3/3P1NP1/PPP2PBP/RNB1K2R w KQkq - 0 9', ['b1a3', 'e8g8'], ['b5b7', 'a8b8'], 'queen-grab-trap');
    expect(r?.failsPast).toBe('grabbed with your queen on b7, where Rb8 traps it');
  });
  it('hole: g3 leaves f3 a hole their bishop on c6 hits (your light bishop still on d1)', () => {
    const fen = '4r1k1/pp3ppp/2b5/8/8/8/PPP2PPP/3BR1K1 w - - 0 20';
    expect(find(fen, ['h2h3', 'g8f8'], ['g2g3', 'g8f8'], 'hole')?.failsPast).toBe('left a hole on f3 their bishop already hits');
    expect(find(fen, ['h2h3', 'g8f8'], ['g2g3', 'g8f8'], 'colour-complex')).toBeNull();
  });
  it('colour-complex: with no light bishop of yours, g3 gives up the light squares — the hole is not said beside it', () => {
    const fen = '4r1k1/pp3ppp/2b5/8/8/8/PPP2PPP/4R1K1 w - - 0 20';
    expect(find(fen, ['h2h3', 'g8f8'], ['g2g3', 'g8f8'], 'colour-complex')?.job).toBe('keeps your light squares covered');
    expect(find(fen, ['h2h3', 'g8f8'], ['g2g3', 'g8f8'], 'hole')).toBeNull();
  });
  it('rook-lift: Rd3 lifts the rook to swing at their king on c8 (real board)', () => {
    const r = find('2kr3r/pp1b3p/n1p2p2/2b1p3/8/1BN5/PPP2pPP/R2R1K2 w - - 2 18', ['d1d3', 'd7e6'], ['a2a3', 'd7e6'], 'rook-lift');
    expect(r?.job).toBe('lifts your rook to d3, to swing it at their king');
  });
  it('knight-reroute: …Nb5 takes the rim knight on a3 toward its outpost (real board)', () => {
    const r = find('6k1/5pp1/pp5p/3N4/1P1PB1P1/n5P1/5P2/6K1 b - - 0 35', ['a3b5', 'e4d3'], ['g8f8', 'd5b6'], 'knight-reroute');
    expect(r?.job).toBe('starts your knight on a3 toward the outpost on b5');
  });
  it('piece-wish: Rh1 starts the shut-in rook on h2 toward f1 (real board)', () => {
    const r = find('r1r3k1/p5pp/2p1bp2/3p4/3Nn3/1P4PP/P3K1BR/1N6 w - - 0 21', ['h2h1', 'g8f7'], ['a2a4', 'g8f7'], 'piece-wish');
    expect(r?.failsPast).toBe('left your rook on h2, your worst piece');
  });
  it('rook-joins: Rxf6 takes back with the rook, next to their king', () => {
    const r = find('r5k1/p4p1p/5bp1/8/3Q4/8/P5PP/5RK1 w - - 0 25', ['f1f6', 'a8e8'], ['d4f6', 'a8e8'], 'rook-joins');
    expect(r?.job).toBe('takes back with the rook and brings it next to their king');
  });
  it('own-break: c4 strikes at their pawn on d5 and stands (the bishop on d3 holds it)', () => {
    const r = find('r4rk1/pp3ppp/4pn2/3p4/3P4/3BPN2/PPP2PPP/R4RK1 w - - 0 14', ['c2c4', 'b7b6'], ['h2h3', 'b7b6'], 'own-break');
    expect(r?.job).toBe('strikes at their pawn on d5 with a pawn break');
  });
  it('pawn-damage: bxc3 leaves the a-pawn isolated, Qxc3 does not; bxc3 doubles where there was no d-pawn', () => {
    expect(find('6k1/pp3ppp/8/8/3P4/2n5/PP1Q1PPP/2R3K1 w - - 0 20', ['d2c3', 'g8f8'], ['b2c3', 'g8f8'], 'pawn-damage')?.failsPast).toBe('left your pawn on a2 isolated');
    expect(find('6k1/pp3ppp/8/8/8/2n5/PPPQ1PPP/2R3K1 w - - 0 20', ['d2c3', 'g8f8'], ['b2c3', 'g8f8'], 'pawn-damage')?.failsPast).toBe('doubled your pawns on the c-file');
  });
});
