// Mirror build 6, -FRuDd_oXz4 #280: their move lets the student trade off a
// piece that was aimed at the student's king.
import { describe, it, expect } from 'vitest';
import { attackerTrade, habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// The game board before Black's move 20 (…f5 was played).
const FEN = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
// The engine's depth-20 line after …f5 (bench r3).
const LINE = ['e4f5', 'c8f5', 'd3f5', 'f8f5', 'g1h3', 'f5h5'];
const after = (moves: string[]): AnalysisLine[] => [{ rank: 1, evaluation: 230, mate: null, moves }];

describe('attacker-traded', () => {
  it('the row board: …f5 lets White trade off the bishop from c8, which was aimed at h3', () => {
    expect(attackerTrade(FEN, 'f5', LINE, 'w')).toEqual({ line: ['exf5', '…Bxf5', 'Bxf5'], piece: 'b', from: 'c8', aim: 'h3', king: 'g2' });
    const m = habitMoments({ fenBefore: FEN, san: 'f5', history: [], student: 'w', before: [], after: after(LINE), every: null, clock: null }).find((x) => x.kind === 'attacker-traded');
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toBe('Their …f5 lets you trade off an attacker: after exf5 …Bxf5 Bxf5 their bishop from c8 is gone, and from there it was aimed at h3, next to your king on g2. Each attacker traded makes the defence easier.');
  });
  it('control: the engine line makes no trade of pieces — not said', () => {
    expect(attackerTrade(FEN, 'f5', ['e4e5', 'd6e5', 'f3h3', 'h4g5'], 'w')).toBeNull();
  });
  it('control: no engine line after the move — not said', () => {
    expect(habitMoments({ fenBefore: FEN, san: 'f5', history: [], student: 'w', before: [], after: [], every: null, clock: null }).some((x) => x.kind === 'attacker-traded')).toBe(false);
  });
  it('control: the traded piece was aimed at nothing next to the king — not said', () => {
    // The same trade with White's king on b1, far from the bishop's diagonal.
    const fen = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2P2/RK3RN1 b - - 1 20';
    expect(attackerTrade(fen, 'f5', ['e4f5', 'c8f5', 'd3f5', 'f8f5'], 'w')).toBeNull();
  });
  it('control: they took there themselves and you take back — a recapture, not a trade their move allowed', () => {
    expect(attackerTrade('1r4k1/1q6/8/4P3/p1PpB3/Pr2b3/KPQ1N3/1R5R b - - 2 34', 'Rxb2+', ['b1b2', 'b7b2'], 'w')).toBeNull();
  });
  it("control: the student's own move — the lesson is about what their move allows", () => {
    expect(attackerTrade('r1b2rk1/p1p3pp/3p4/2pP1p1P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 0 21', 'exf5', ['c8f5', 'd3f5', 'f8f5'], 'w')).toBeNull();
  });
});
