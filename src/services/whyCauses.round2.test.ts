// THE ROUND-2 BOARD CAUSES (the census wiring, 2026-12-18): each reader fires
// on its board, contrastively, in players' words — and never names the good
// move's landing square. Real-game boards first (David's own moments).
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { boardCauses } from './whyCauses';

const u = (fen: string, san: string): string => { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion ?? ''); };
const to = (fen: string, san: string): string => new Chess(fen).move(san).to;
// Real: …Rxe2+ against …Rbe7 is NOT 'left them the e-file' (…Re8 still holds it).
it('a rook trade is not handing them the file', () => {
  const fen = '4r3/1r3kpp/5p2/p4P2/3B2P1/1PP5/P3RK1P/8 b - - 0 30';
  expect(boardCauses(fen, [u(fen, 'Rbe7')], [u(fen, 'Rxe2+')]).some((b) => b.reader === 'file-trade')).toBe(false);
});
const CASES: Array<{ name: string; fen: string; good: string; rest?: string[]; other: string; reader: string; job: RegExp; fails: RegExp }> = [
  { name: 'real: …Bf5 stops Ne4 (…Ndxc2 let it)', fen: 'r1b2rk1/pp3pp1/7p/2b1p3/1nBn4/2N3B1/PPP2PPP/1K1R3R b - - 1 16', good: 'Bf5', other: 'Ndxc2', reader: 'prophylaxis', job: /^stops Ne4, which would hit your bishop on c5/, fails: /^let them play Ne4/ },
  { name: 'real: …c6 took the guard off d6', fen: 'r2r4/1qpbk3/3p1p1b/pNpPp1pP/P1P1P1P1/2R2P2/KP1QB3/7R b - - 6 33', good: 'Rdb8', other: 'c6', reader: 'guard-thinned', job: /keeps your pawn on d6 guarded/, fails: /took the guard off your pawn on d6/ },
  { name: '…Re7 challenges for the e-file', fen: '5k2/1r3ppp/8/8/8/8/4RPPP/5K2 b - - 0 1', good: 'Re7', other: 'h6', reader: 'file-trade', job: /challenges their rook for the open e-file/, fails: /left them the open e-file/ },
  { name: 'g3 cages the knight on g6', fen: 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13', good: 'g3', other: 'a3', reader: 'piece-cage', job: /takes the squares their knight on g6 needs/, fails: /room to get out/ },
  { name: '…Bd4 on the outpost', fen: 'k7/b7/8/4p3/8/3P4/8/7K b - - 0 1', good: 'Bd4', other: 'Kb8', reader: 'outpost', job: /no pawn of theirs can ever hit/, fails: /off the outpost/ },
  { name: 'g4 sets the majority moving', fen: '1r5r/1p1npk2/p2pNb2/P1pP1P1p/2P2P2/1R1RB2P/1P4P1/6K1 w - - 3 27', good: 'g4', other: 'Kh2', reader: 'pawn-majority', job: /sets your kingside majority moving/, fails: /standing still/ },
  { name: 'Bh3 trades off their key defender', fen: '1q3r1k/3nrp1p/3N4/p1pPP3/Pp3Q2/1P1b4/6BP/2R1R2K w - - 0 30', good: 'Bh3', other: 'h3', reader: 'key-defender', job: /trade their knight on d7, the piece that guards/, fails: /left their knight on d7 on guard/ },
  { name: '…Nd7 reroutes to pile on e4', fen: 'bnr5/4kpp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/3RRK2 b - - 5 30', good: 'Nd7', rest: ['e1e2', 'a8b7', 'e2d2', 'd7f6', 'g2g4', 'c8b8', 'f2f3'], other: 'f6', reader: 'route-pile-on', job: /reroutes your knight to pile on their pawn on e4/, fails: /with one attacker/ },
  { name: '…c6 takes the knight\'s square', fen: 'rnbqkbnr/pppp1ppp/8/4p3/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2', good: 'Nc6', other: 'c6', reader: 'knight-square', job: /natural square/, fails: /took the square your knight on b8 wants/ },
  { name: 'Bd3 blocks the queen\'s line', fen: 'rnbqkb1r/ppp2ppp/5n2/3p4/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 5', good: 'Be2', other: 'Bd3', reader: 'line-cut', job: /keeps the line of your queen open/, fails: /blocked your queen, which no longer sees your pawn on d4/ },
  { name: '…Nd6 blockades the passed d-pawn', fen: '4k3/1n6/8/3P4/8/8/8/4K3 b - - 0 1', good: 'Nd6', other: 'Kf7', reader: 'blockade', job: /stops their passed pawn on d5 with your knight in front of it/, fails: /free to run/ },
  { name: 'Ra6 puts the rook in front of its own passer', fen: '4k3/8/1R6/P7/8/8/8/4K3 w - - 0 1', good: 'Kd2', other: 'Ra6', reader: 'rook-behind-passer', job: /road clear for your passed pawn on a5/, fails: /in front of your own passed pawn on a5/ },
  { name: 'a rook up, Bg5 offers the bishop trade', fen: '4k3/4b3/8/8/7P/8/8/R1B1K3 w - - 0 1', good: 'Bg5', other: 'Kd2', reader: 'simplify', job: /offers to trade your bishop for their bishop while you are a rook up/, fails: /kept the pieces on while you were ahead/ },
];

describe('round-2 board causes', () => {
  for (const c of CASES) {
    it(c.name, () => {
      const got = boardCauses(c.fen, [u(c.fen, c.good), ...(c.rest ?? [])], [u(c.fen, c.other)]).find((b) => b.reader === c.reader);
      expect(got?.job).toMatch(c.job);
      expect(got?.failsPast).toMatch(c.fails);
      const land = to(c.fen, c.good);
      expect(got?.job).not.toMatch(new RegExp(`\\b${land}\\b`));
    });
  }
});
