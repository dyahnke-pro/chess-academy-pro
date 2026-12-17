// Mirror build 7, -FRuDd_oXz4 #188: the engine's capture, and why the natural
// one (taking back on e5) is worse.
import '../test/trySecondReads';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const read = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });
// Inside his line (Nxe5): Black to move. Lines from the bench's every-move read.
const FEN = 'r1bqk2r/pppp1ppp/2n2n2/4N3/1b1PP3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 5';
const BEST = read(['f6e4', 'd1f3', 'e4f6', 'c1e3', 'd8e7', 'f1c4'], 0);
const CASTLE = read(['e8g8', 'd1d3', 'b4c3', 'd3c3', 'f6e4', 'c3e3'], 25);
const BACK = read(['c6e5', 'd4e5', 'f6e4', 'd1d4', 'e4c3', 'd4b4', 'c3d5', 'b4e4'], 138);
const said = (reads: ReturnType<typeof read>[]) => tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.uci === 'f6e4').map((t) => renderTryLine(t, 'w', 'k'));

describe('other-capture-worse', () => {
  it('the row board: …Nxe4, not …Nxe5 — dxe5 would hit the knight on f6', () => {
    expect(said([BEST, CASTLE, BACK])).toContain('…Nxe4 is the capture to make, not …Nxe5: after …Nxe5 dxe5, which hits their knight on f6, the engine rates …Nxe5 about a pawn worse.');
  });
  it('control: the other capture is read about as good — not said', () => {
    expect(said([BEST, CASTLE, { ...BACK, evaluation: 40 }]).some((x) => x?.includes('is the capture to make'))).toBe(false);
  });
  it('control: no read of the other capture — not said', () => {
    expect(said([BEST, CASTLE, read(['d7d6', 'e5c6', 'b7c6'], 153)]).some((x) => x?.includes('is the capture to make'))).toBe(false);
  });
});
