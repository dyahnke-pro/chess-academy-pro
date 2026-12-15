// Mirror build 6, -FRuDd_oXz4 #121: the king is the guard a piece cannot spare.
import { describe, it, expect } from 'vitest';
import { kingHoldsPiece, situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

// The game board before White's move 24 (Rh1 was played).
const FEN = 'r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R4R2 w - - 0 24';
describe('king-guard', () => {
  it('the row board: the king on g2 holds the knight on h3 against the queen on h4', () => {
    expect(kingHoldsPiece(FEN, 'w')).toEqual({ king: 'g2', unit: 'h3', piece: 'n', hitBy: 'h4', hitter: 'q' });
    const l = situationLessons(FEN, 'Rae1').find((x) => x.id === 'king-guard');
    expect(l).toMatchObject({ id: 'king-guard', owner: 'w', king: 'g2', unit: 'h3' });
    expect(renderSituationLesson(l!, 'w', 'k')).toBe('Your king on g2 is doing a job where it stands: it guards your knight on h3, which their queen on h4 hits. If the king steps away the knight is lost, so the king stays next to it for as long as it can.');
    expect(renderSituationLesson(l!, 'b', 'k')).toMatch(/^Their king on g2 .* guards their knight on h3, which your queen on h4 hits\./);
  });
  it('control: after Rh1 the rook guards the knight too — the king is no longer the one that holds it', () => {
    expect(kingHoldsPiece('r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R6R b - - 1 24', 'w')).toBeNull();
  });
  it('control: nothing hits the knight (their queen elsewhere) — no lesson', () => {
    expect(kingHoldsPiece('r5k1/p1p3pp/3p4/2pP4/2P2p2/5Q1N/P1P2PK1/R4R2 w - - 0 24', 'w')).toBeNull();
  });
});
