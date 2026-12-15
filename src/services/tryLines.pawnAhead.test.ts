// After a bishop takes a knight and a pawn takes back, the pawn that took back
// can step on to back an advanced pawn (mirror -FRuDd_oXz4 #15: bxc3, then c4 backs d5).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, moves: string[]): string[] =>
  tryLines({ fen, reads: [{ evaluation: 5, mate: null, moves: ['e8g8', 'e1g1', 'd7d6'], earlier: null }, { evaluation: 0, mate: null, moves, earlier: null }], rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('the pawn that took back has a job ahead', () => {
  it('…Bxc3+ bxc3: the c-pawn can go on to c4 and back d5', () => {
    const t = said('r1bqk2r/ppppnppp/5n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQK2R b KQkq - 4 6', ['b4c3', 'b2c3', 'd7d6']);
    expect(t.some((x) => /your pawns are doubled, but you get the bishop pair\. The pawn that took back can go on to c4, where it backs your pawn on d5\.$/.test(x))).toBe(true);
  });
  it('no advanced pawn beside its path: only the pair is said', () => {
    // the same trade with the d-pawn still on d4 (nothing on d5 or b5 to back from c4)
    const t = said('r1bqk2r/ppppnppp/5n2/4p3/1b1PP3/2NB1N2/PPP2PPP/R1BQK2R b KQkq - 4 6', ['b4c3', 'b2c3', 'd7d6']);
    expect(t.some((x) => /bishop pair/.test(x))).toBe(true);
    expect(t.some((x) => /took back can go on/.test(x))).toBe(false);
  });
});
