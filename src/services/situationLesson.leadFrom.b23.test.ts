// Builder 23 (video 1671V8LrEwk ply 18, mirror #98): a pawn up — the e4 pawn
// fell to …Nxe4 four plies back and was never won back.
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const H = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Nxe4', 'Nc3', 'Nxd2', 'Nxd2'];
const FEN = 'r1bqk2r/pppp1ppp/2n5/8/1bBP4/2N5/PP1N1PPP/R2QK2R b KQkq - 0 9';

describe('where the extra pawn came from', () => {
  it('…O-O a pawn up: the pawn from e4, taken with …Nxe4', () => {
    const l = situationLessons(FEN, 'O-O', H).find((x) => x.id === 'lead-from');
    expect(l).toMatchObject({ leader: 'b', square: 'e4', san: 'Nxe4', pliesAgo: 4 });
    expect(renderSituationLesson(l!, 'b', 'k')).toMatch(/e4/);
  });
  it('no history, no lesson', () => {
    expect(situationLessons(FEN, 'O-O', []).some((x) => x.id === 'lead-from')).toBe(false);
  });
});
