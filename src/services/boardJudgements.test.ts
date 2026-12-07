// Board judgements on real gold boards (Danya transcripts), each with a
// negative case on a nearby board where the judgement is not news or not true.
import { describe, it, expect } from 'vitest';
import { developmentLag, wingAtHome, passiveTurn, soundStructure, kingSafe, decisiveThreat, wingPressure } from './boardJudgements';
import type { AnalysisLine } from '../types';

const line = (evaluation: number, moves: string[] = ['a2a3'], mate: number | null = null): AnalysisLine => ({ rank: 1, evaluation, moves, mate });

describe('developmentLag', () => {
  const beforeRe1 = 'r3kb1r/p5pp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQ1RK1 w kq - 0 14';
  it('Re1 onto the half-open e-file at their uncastled king: costing them', () => {
    const r = developmentLag(beforeRe1, 'Re1', line(254));
    expect(r).toMatchObject({ kind: 'costing', side: 'b', king: 'e8', home: ['a8', 'f8', 'h8'], heavy: { square: 'e1', open: 'half-open' }, edgePawns: 2 });
  });
  it('not when the engine does not agree', () => {
    expect(developmentLag(beforeRe1, 'Re1', line(80))).toBeNull();
  });
  it('the king walk that gives up castling: no time', () => {
    const r = developmentLag('r3kb1r/p5pp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 b kq - 1 14', 'Kf7', line(398));
    expect(r).toMatchObject({ kind: 'no-time', side: 'b', king: 'f7' });
  });
  it('not on a quiet developing move', () => {
    expect(developmentLag('r3kb1r/p5pp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 b kq - 1 14', 'Be7', line(300))).toBeNull();
  });
});

describe('wingAtHome', () => {
  const fen = 'r4b1r/p4kpp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 w - - 2 15';
  it('the check while a1, b1 and c1 are still at home and well ahead', () => {
    expect(wingAtHome(fen, 'Ng5+', line(376))).toMatchObject({ side: 'w', wing: 'queenside', home: ['a1', 'b1', 'c1'] });
  });
  it('not on a quiet move, nor when the edge is small', () => {
    expect(wingAtHome(fen, 'Nbd2', line(376))).toBeNull();
    expect(wingAtHome(fen, 'Ng5+', line(150))).toBeNull();
  });
});

describe('passiveTurn', () => {
  const history = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'a6', 'Bc4', 'b5', 'Bb3', 'e6', 'O-O', 'Bb7', 'Re1', 'Nbd7', 'a4', 'b4', 'Ne4', 'Nxe4', 'Rxe4', 'Be7', 'Qe2', 'Nf6', 'Re1', 'O-O', 'Ne5', 'Rad8', 'Bf4', 'Qd5', 'Bxe7', 'c5'];
  const real = ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qd6", "d4", "Nf6", "Nf3", "Nc6", "h3", "a6", "Bc4", "e6", "O-O", "Be7", "Bg5", "O-O", "a4", "Rd8", "Ne2", "Qb4", "b3", "Nd5", "Bxe7", "Qxe7", "Re1", "Bd7", "Ng3", "Qf6", "Ne4", "Qh6", "Nc5", "b6", "Nd3", "Nce7", "Nde5", "Be8", "Bd3"];
  const f6 = 'r2rb1k1/2p1nppp/pp2p2q/3nN3/P2P4/1P1B1N1P/2P2PP1/R2QR1K1 b - - 5 20';
  it('…f6 after …Nce7 and …Be8: minors stepping back to the back ranks', () => {
    expect(passiveTurn(real, f6, 'f6')).toEqual({ side: 'b', retreats: ['Nce7', 'Be8'], back: ['e7', 'e8'] });
    // history may also end on the move itself
    expect(passiveTurn([...real, 'f6'], f6, 'f6')).not.toBeNull();
  });
  it('needs a history that replays to the board', () => {
    expect(passiveTurn(history, 'r2rb1k1/2p1nppp/pp2p2q/3nN3/P2P4/1P1B1N1P/2P2PP1/R2QR1K1 b - - 5 20', 'f6')).toBeNull();
  });
});

describe('soundStructure', () => {
  const fen = 'r2q1rk1/p2b1pbp/2np1np1/1p2p3/2P1P3/2N1BP2/PP1Q2PP/2KR1BNR w - - 0 11';
  it('Nxb5 takes the pawn that hit c4, every white pawn healthy', () => {
    expect(soundStructure(fen, 'Nxb5')).toEqual({ side: 'w', pawn: 'c4', captured: 'b5' });
  });
  it('not on a move that captures nothing', () => {
    expect(soundStructure(fen, 'Kb1')).toBeNull();
  });
});

describe('kingSafe', () => {
  const fen = 'r2q1rk1/3b1pbp/3Q1np1/pN2p3/1nP1P3/4BP2/PP4PP/2KR1BNR w - - 1 13';
  const after = [line(207, ['d8c8', 'b5c7', 'a8b8', 'a3b4', 'a5b4'])];
  it('a3 kicks the knight at the door of the c1 king', () => {
    expect(kingSafe(fen, 'a3', after)).toEqual({ side: 'w', king: 'c1', door: 'b4', near: ['b4'] });
  });
  it('not on a move that leaves the knight alone', () => {
    expect(kingSafe(fen, 'Kb1', after)).toBeNull();
  });
  it('not when the engine line gives them a check', () => {
    expect(kingSafe(fen, 'a3', [line(207, ['b4a2', 'c1b1'])])).toBeNull();
  });
});

describe('decisiveThreat', () => {
  const fen = 'r3kb1r/p5pp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQ1RK1 w kq - 0 14';
  it('Re1 threatens Rxe6+, decisive in the null-move line', () => {
    expect(decisiveThreat(fen, 'Re1', line(254), line(474, ['e1e6', 'f8e7']))).toMatchObject({ side: 'w', san: 'Rxe6+', target: 'e6', captured: 'p', edgePawns: 4 });
  });
  it('not when the threat is worth little more than the move itself', () => {
    expect(decisiveThreat(fen, 'Re1', line(400), line(474, ['e1e6', 'f8e7']))).toBeNull();
  });
});

describe('wingPressure', () => {
  const fen = 'r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8';
  it('a4 adds the third unit hitting b5 and c4', () => {
    expect(wingPressure(fen, 'a4')).toEqual({ side: 'w', wing: 'queenside', attackers: ['a4', 'b3', 'e2'], targets: ['b5', 'c4'] });
  });
  it('not on a move that adds no attacker there', () => {
    expect(wingPressure(fen, 'O-O')).toBeNull();
  });
});

// Gold boards: the Alapin speedrun (KNwKz9Ssi8c), Black's queen on e4 with
// three pieces at home; the engine's score after the move (White's view).
describe('developmentLag — the queen out, the pieces at home', () => {
  const at = (cp: number) => ({ rank: 1, evaluation: cp, mate: null, moves: [] as string[] } as never);
  it('Black queen on e4, knight b8 / bishop c8 / knight g8 home, king e8, White better', () => {
    const r = developmentLag('rnb1k1nr/pp2ppbp/6p1/8/2Bpq3/N1P2N2/PP3PPP/R1BQK2R w KQkq - 2 8', 'Be3', at(42));
    expect(r?.kind).toBe('queen-out');
    expect(r?.side).toBe('b');
    expect(r?.queen).toBe('e4');
    expect(r?.home).toEqual(expect.arrayContaining(['b8', 'c8', 'g8']));
  });
  it('silent when the engine does not favour the developed side', () => {
    expect(developmentLag('rnb1k1nr/pp2ppbp/6p1/8/2Bpq3/N1P2N2/PP3PPP/R1BQK2R w KQkq - 2 8', 'Be3', at(-20))).toBeNull();
  });
  it('silent once the king has castled', () => {
    expect(developmentLag('rnb2rk1/pp2ppbp/6p1/8/2Bpq3/N1P2N2/PP3PPP/R1BQK2R w KQ - 2 8', 'Be3', at(150))).toBeNull();
  });
});
