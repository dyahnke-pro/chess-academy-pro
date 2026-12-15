// Mirror build 7, -FRuDd_oXz4 #15: the pawn that takes back has a job — its
// next step backs a pawn already past the middle.
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

const said = (fen: string, san: string, who: 'white' | 'black' = 'white') => computeMoveFundamentals(fen, san, who).map((f) => f.led);

describe('the recapturing pawn has a job', () => {
  it('the row board: bxc3 puts a pawn on c3, and c4 next would back d5', () => {
    expect(said('r1bqk2r/ppppnppp/5n2/3Pp3/4P3/2bB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7', 'bxc3'))
      .toContain('puts a pawn on c3 with a job of its own: c4 next would back your pawn on d5');
  });
  it('control: no pawn past the middle next to the push square — not said', () => {
    expect(said('r1bqk2r/ppppnppp/5n2/4p3/4P3/2bB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7', 'bxc3').some((l) => l.includes('with a job of its own'))).toBe(false);
  });
  it('control: their pawn covers the push square (black pawn on b5) — not said', () => {
    expect(said('r1bqk2r/p1ppnppp/5n2/1p1Pp3/4P3/2bB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7', 'bxc3').some((l) => l.includes('with a job of its own'))).toBe(false);
  });
  it('control: the push square is occupied (own pawn on c4) — not said', () => {
    expect(said('r1bqk2r/ppppnppp/5n2/3Pp3/2P1P3/2bB1N2/PP3PPP/R1BQK2R w KQkq - 0 7', 'bxc3').some((l) => l.includes('with a job of its own'))).toBe(false);
  });
});
