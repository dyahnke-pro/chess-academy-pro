// The pawn storm a side can make with the kings on opposite wings (Danya gold
// plan, 475QvJRimkI 23: "Black's dream: …g5, …h5, …h4"), said only when the
// engine's read leaves that side no worse than a pawn down.
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const FEN200 = '2k2r2/ppqnn2p/2p2pp1/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K w - - 0 23';
// The move that reached it: …g6 (a storm pawn on the king's wing).
const PRIOR = { fenBefore: '2k2r2/ppqnn1pp/2p2p2/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K b - - 0 22', san: 'g6' };
describe('storm-slow: the storm the engine supports', () => {
  it('Black\'s storm at h1 is …h5, …g5 and …h4 — when the read supports it', () => {
    const p = planIdeas({ fen: FEN200, prior: PRIOR, lines: [{ moves: ['d3c2'], cp: 50, mate: null }] }).find((x) => x.kind === 'storm-slow' && !!x.storm && x.side === 'b');
    expect(p).toMatchObject({ kind: 'storm-slow', storm: { king: 'h1', moves: ['h5', 'g5', 'h4'] } });
    expect(renderPlanIdea(p!, 'w', 'k')).toMatch(/With the kings on opposite wings, their attacking plan is a pawn storm at your king on h1: …h5, …g5 and …h4/);
  });
  it('at the real read, White +3: Black\'s storm is said as its hope (a try), on the gold board', () => {
    const fen = '2k2r2/ppqnn2p/2p2pp1/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K w - - 0 23';
    const p = planIdeas({ fen, prior: null, lines: [{ moves: ['d3c2'], cp: 301, mate: null }] }).find((x) => x.kind === 'storm-slow' && !!x.storm && x.side === 'b');
    expect(p).toMatchObject({ storm: { hope: true, moves: ['h5', 'g5', 'h4'] } });
    expect(renderPlanIdea(p!, 'w', 'k')).toBe('Their hope is a pawn storm at your king on h1: …h5, …g5 and …h4.');
  });
  it('no hope said when the game is decided (White +7)', () => {
    expect(planIdeas({ fen: FEN200, prior: null, lines: [{ moves: ['d3c2'], cp: 700, mate: null }] }).some((x) => x.kind === 'storm-slow' && !!x.storm)).toBe(false);
  });
  it('silent when the move that reached the board changed nothing for the storm (a queenside move)', () => {
    const quiet = { fenBefore: '2k2r2/1pqnn2p/p1p2pp1/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K b - - 0 22', san: 'a6' };
    expect(planIdeas({ fen: '2k2r2/1pqnn2p/p1p2pp1/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K w - - 0 23', prior: quiet, lines: [{ moves: ['d3c2'], cp: 50, mate: null }] }).some((x) => x.kind === 'storm-slow' && !!x.storm)).toBe(false);
  });
  it('silent with no read', () => {
    expect(planIdeas({ fen: FEN200, prior: null, lines: [] }).some((x) => x.kind === 'storm-slow' && !!x.storm)).toBe(false);
  });
  it('no storm with both kings on the same wing', () => {
    expect(planIdeas({ fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQ1RK1 w - - 6 6', prior: null, lines: [{ moves: ['d2d3'], cp: 20, mate: null }] }).some((x) => x.kind === 'storm-slow' && !!x.storm)).toBe(false);
  });
});
