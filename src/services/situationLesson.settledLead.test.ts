import { describe, expect, it } from 'vitest';
import { situationLessons } from './situationLesson';

// Video 26ZXZEiudhA game 1 ply 32: …Nxe5 takes a knight with dxe5 to come.
// Before it Black is one minor piece up; the lead is the SETTLED one, never
// the two pieces the board shows for one ply.
const MID_TRADE = 'r5k1/2p1p1b1/1pnq2pp/p2pNb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R b - - 1 16';

describe('situationLesson — the lead counts the settled material', () => {
  it('a capture with a recapture to come is one piece up, not two', () => {
    const ls = situationLessons(MID_TRADE, 'Nxe5');
    const give = ls.find((l) => l.id === 'far-ahead-give-back');
    const conv = ls.find((l) => l.id === 'far-ahead-convert');
    // The quiet end (material.quietEnd) plays dxe5 …Qxe5: the d-pawn falls too
    // (Stockfish d16 −5.19, pv dxe5 Qxe5 Nd4) — a piece and a pawn, never two pieces.
    expect(give && 'lead' in give ? give.lead : null).toBe('a piece and a pawn');
    expect(conv && 'lead' in conv ? conv.lead : null).toBe('a piece and a pawn');
  });
  it('control: a quiet move keeps the plain count', () => {
    const ls = situationLessons(MID_TRADE, 'Qd7');
    const conv = ls.find((l) => l.id === 'far-ahead-convert');
    expect(conv && 'lead' in conv ? conv.lead : null).toBe('a piece');
  });
});
