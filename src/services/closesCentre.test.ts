// The push that closes the centre (mirror -FRuDd_oXz4 #10).
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

const led = (fen: string, san: string, who: 'white' | 'black'): string | undefined =>
  computeMoveFundamentals(fen, san, who).find((f) => f.id === 'center')?.led;

describe('a pawn push that closes the centre', () => {
  it('5.d5 in the Four Knights with …Bb4: space, and the centre is closed', () => {
    expect(led('r1bqk2r/pppp1ppp/2n2n2/4p3/1b1PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 1 5', 'd5', 'white'))
      .toBe('grabs space and closes the centre: it steps past their pawn on e5, so the tension is gone, and e4 and e5 block each other');
  });
  it('the French advance 3.e5 closes it too, for the same board reason', () => {
    expect(led('rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3', 'e5', 'white'))
      .toBe('grabs space and closes the centre: it steps past their pawn on d5, so the tension is gone, and e5 and e6 block each other');
  });
  it('1.e4 touches nothing: it only stakes out the centre', () => {
    expect(led('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4', 'white')).toBe('stakes out the center and grabs space');
  });
  it('a push past a pawn that leaves another centre capture on is not closed', () => {
    // White d4 e4 f4 vs Black e5 d6... d5 steps past e5, but f4 still attacks e5
    expect(led('rnbqkbnr/ppp2ppp/3p4/4p3/3PPP2/8/PPP3PP/RNBQKBNR w KQkq - 0 4', 'd5', 'white')).toBe('stakes out the center and grabs space');
  });
});
