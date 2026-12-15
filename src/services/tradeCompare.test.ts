// THE TRADE THE BETTER MOVE AVOIDS (mirror -FRuDd_oXz4 #279). At depth 12 the
// engine answered …f5 exf5 with …Rxf5, and the coach said "they give up a rook
// for a bishop". The depth-20 read has …Bxf5 Bxf5 …Rxf5: no material changes
// hands, the bishops come off, and the old sentence was false. What is true
// of both reads' boards: the better move keeps the bishop for the attack.
import { describe, it, expect } from 'vitest';
import { tradeCompare, lineCompare } from './choiceTurn';
import { renderTradeCompare } from './teachingSentence';
import type { AnalysisLine } from '../types';

const line = (moves: string[], evaluation: number, rank = 1): AnalysisLine => ({ rank, evaluation, moves, mate: null });
const FEN = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
// depth 20 on this board, and on the board after …f5
const FAN = [line(['f8e8', 'd3e2', 'h4g5', 'g2h2', 'g5h4'], 0), line(['g7g5', 'd3e2', 'f7f5', 'e4e5', 'd6e5', 'f3h3'], 10, 2)];
const AFTER_F5 = ['e4f5', 'c8f5', 'd3f5', 'f8f5', 'g1h3', 'f5h5', 'g2h2', 'h5f5', 'f1g1', 'a8e8', 'a1e1', 'e8e1'];

describe('tradeCompare', () => {
  it('…f5 at depth 20: no material is lost, so the material compare is silent', () => {
    expect(lineCompare(FEN, 'f5', FAN, ['f7f5', ...AFTER_F5], 230)).toBeNull();
  });
  it('…f5 trades the bishops their attack needed; …Re8 keeps them', () => {
    const t = tradeCompare(FEN, 'f5', FAN, ['f7f5', ...AFTER_F5], 230);
    expect(t).toMatchObject({ played: 'f5', best: 'Re8', piece: 'b', king: 'g2', moves: ['f5', 'exf5', 'Bxf5', 'Bxf5', 'Rxf5'] });
    expect(t && renderTradeCompare({ ...t, mine: false })).toBe('…f5 trades the bishops: after exf5 …Bxf5 Bxf5 …Rxf5, their attack on your king on g2 has one piece fewer. …Re8 keeps the bishops on.');
  });
  it('control: a move that costs nothing says nothing', () => {
    expect(tradeCompare(FEN, 'f5', FAN, ['f7f5', ...AFTER_F5], 40)).toBeNull();
  });
  it('control: no queen near their king, no "attack" is claimed (queen on d8)', () => {
    const quiet = 'r1bq1rk1/p1p2ppp/3p4/2pP3P/2P1Pp2/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
    expect(tradeCompare(quiet, 'f5', [line(['f8e8', 'd3e2'], 0)], ['f7f5', ...AFTER_F5], 230)).toBeNull();
  });
  it('control: the best line trades the same piece too — nothing is kept, nothing is said', () => {
    const fan = [line(['c8g4', 'f3g4', 'h4g4'], 0)];
    expect(tradeCompare(FEN, 'f5', fan, ['f7f5', ...AFTER_F5], 230)).toBeNull();
  });
  it('control: the old depth-12 line (…Rxf5 Bxf5 …Bxf5) is a material loss, not a swap', () => {
    expect(tradeCompare(FEN, 'f5', FAN, ['f7f5', 'e4f5', 'f8f5', 'd3f5', 'c8f5', 'f1e1', 'a8f8'], 230)).toBeNull();
  });
});
