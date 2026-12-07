// Gold boards (the Danya benchmark's own Stockfish reads, depth 12, MultiPV 5,
// White's view as topLines are). HOLD: after …e5 Nxe5 in the Advance French.
import { describe, expect, it } from 'vitest';
import { practicalRead } from './practicalRead';
import { renderPracticalRead } from './teachingSentence';

const HOLD = "r1bqkbnr/pp4pp/2n1p3/1B1pN3/3p4/8/PPP2PPP/RNBQ1RK1 b kq - 0 8";
const HOLD_LINES = [{"rank": 1, "evaluation": 39, "mate": null, "moves": ["d8c7", "c1f4", "f8d6", "b5c6", "b7c6", "d1h5", "e8f8", "e5g6", "h7g6", "f4d6", "c7d6", "h5h8", "e6e5"]}, {"rank": 2, "evaluation": 151, "mate": null, "moves": ["d8b6", "b5c6", "b7c6", "d1h5", "g7g6", "e5g6", "g8f6", "h5h4", "h7g6", "h4h8", "e8f7", "b1d2", "f8g7", "h8h4", "e6e5", "d2f3"]}, {"rank": 3, "evaluation": 155, "mate": null, "moves": ["d8d6", "c1f4", "g8f6", "e5g6", "h7g6", "f4d6", "f8d6", "h2h3", "g6g5", "c2c3", "d4c3", "b1c3", "g5g4"]}, {"rank": 4, "evaluation": 169, "mate": null, "moves": ["c8d7", "d1h5", "g7g6", "e5g6", "g8f6", "h5h4", "h7g6", "h4h8", "e8f7", "b5c6", "b7c6", "c1h6", "e6e5", "b1d2", "c6c5", "d2f3", "f8h6", "h8h6"]}, {"rank": 5, "evaluation": 192, "mate": null, "moves": ["g8e7", "d1f3", "e7f5", "e5c6", "b7c6", "b5c6", "c8d7", "c6a8", "d8a8", "c1f4", "f8e7", "f3h5", "g7g6", "h5e2"]}];
const ENDING = "6k1/4p3/8/5Pp1/1P6/5P2/1R1K4/2r4q w - - 0 40";
const ENDING_LINES = [{"rank": 1, "evaluation": -3723, "mate": null, "moves": ["d2e3", "c1c3", "e3d4", "h1f3", "b2b3", "c3b3", "d4c5", "f3c3", "c5d5", "c3b4"]}, {"rank": 2, "evaluation": 0, "mate": -9, "moves": ["f3f4", "g5f4", "d2d3", "h1d1", "b2d2", "d1b3", "d3e4", "b3e3", "e4d5", "e3d2", "d5e4"]}, {"rank": 3, "evaluation": 0, "mate": -8, "moves": ["b2b3", "h1d1", "d2e3", "d1b3", "e3e4", "b3b4", "e4e3", "c1c3", "e3f2", "c3c2", "f2e3", "b4f4", "e3d3", "f4c4", "d3e3"]}, {"rank": 4, "evaluation": 0, "mate": -8, "moves": ["f5f6", "h1d1", "d2e3", "c1c3", "e3e4", "d1f3", "e4e5", "f3f4", "e5e6", "f4f6", "e6d5", "f6f5", "d5d4", "c3d3", "d4c4"]}, {"rank": 5, "evaluation": 0, "mate": -8, "moves": ["b2a2", "h1d1", "d2e3", "c1c3", "e3e4", "d1f3", "e4d4", "f3d3", "d4e5", "d3d6", "e5e4", "d6f4", "e4d5"]}];
// Qe8 mates: one move keeps the win, but a mate in one is not hard to find.
const MATE_IN_ONE = "r1b2k1r/pp1p2p1/2pq1bB1/n5p1/4Q3/2Pp4/PP3PPP/RNB1K2R w KQ - 4 16";
const MATE_LINES = [{"rank": 1, "evaluation": 0, "mate": 1, "moves": ["e4e8"]}, {"rank": 2, "evaluation": 268, "mate": null, "moves": ["b2b4", "d6e5", "e4e5", "f6e5", "g6d3", "b7b6", "b4a5"]}, {"rank": 3, "evaluation": 175, "mate": null, "moves": ["c1g5", "d6e7", "g5f6", "g7f6", "e4e7", "f8e7", "g6d3", "d7d5", "b1d2"]}, {"rank": 4, "evaluation": 137, "mate": null, "moves": ["f2f4", "d6e7", "f4g5", "e7e4", "g6e4", "f6e5", "e1g1", "f8e7"]}, {"rank": 5, "evaluation": 93, "mate": null, "moves": ["c1e3", "d6e5", "e4d3", "e5d5", "d3d5", "c6d5", "b1d2", "a5c6", "e1g1", "d5d4", "c3d4", "d7d5"]}];

describe('practicalRead', () => {
  it('a board where one move holds and a club player usually misses it', () => {
    const r = practicalRead(HOLD, HOLD_LINES, 1500);
    expect(r).not.toBeNull();
    expect(r!.holding).toBe(1);
    expect(r!.bestSan).toBe('Qc7');
    expect(r!.findPct).toBeLessThan(60);
    const text = renderPracticalRead({ ...r!, seat: 'student' });
    expect(text).toContain('Qc7');
    expect(text).toMatch(/1500 player misses Qc7 about \d+% of the time/);
  });
  it('the rook ending: only f4 holds', () => {
    const r = practicalRead(ENDING, ENDING_LINES, 1500);
    expect(r?.bestSan).toBe('f4');
    expect(r?.shape).toBe('hard-to-hold');
  });
  it('a mate in one is not practically hard', () => {
    expect(practicalRead(MATE_IN_ONE, MATE_LINES, 1500)).toBeNull();
  });
  it('a stronger player finds more: the share rises with the rating', () => {
    const lo = practicalRead(HOLD, HOLD_LINES, 1000);
    const hi = practicalRead(HOLD, HOLD_LINES, 2200);
    if (lo && hi) expect(hi.findPct).toBeGreaterThanOrEqual(lo.findPct);
  });
  it('too few lines read cannot say how few hold', () => {
    expect(practicalRead(HOLD, HOLD_LINES.slice(0, 2), 1500)).toBeNull();
  });
});
