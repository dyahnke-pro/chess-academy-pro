// The pawn that chases a pinning piece (mirror -FRuDd_oXz4 #20, #33): the pin
// lesson gives the pawn push as the reason the pin is no worry.
import { describe, it, expect } from 'vitest';
import { situationLessons, pinKick } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const pinText = (fenBefore: string, san: string, student: 'w' | 'b'): string | null => {
  const l = situationLessons(fenBefore, san).find((x) => x.id === 'pin-breakable');
  return l ? renderSituationLesson(l, student, fenBefore) : null;
};

describe('the pawn that chases the pinner', () => {
  it('their bishop could pin the knight on f3: h3 chases it', () => {
    // the game board before 7.O-O; after it …Bg4 is one move away
    const t = pinText('r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7', 'O-O', 'w');
    expect(t).toMatch(/bishop on g4 could pin your knight on f3 to the queen on d1/);
    expect(t).toMatch(/h3 /);
    expect(t).toMatch(/must trade itself off or go back/);
    expect(t).not.toMatch(/…h3/);
  });
  it('…and again: on h5 the bishop is hit by g4', () => {
    const t = pinText('r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7', 'O-O', 'w');
    expect(t).toMatch(/If it drops back to h5 to keep the pin, g4 hits it again\./);
  });
  it('no second kick when the g-pawn cannot move', () => {
    // their bishop already on g4, your knight on g3 in front of the g-pawn: h3 still kicks, g4 cannot follow
    const l = situationLessons('r2qk2r/ppp1nppp/3p1n2/3Pp3/1b2P1b1/3B1NN1/PPP2PPP/R1BQ1RK1 b kq - 0 8', 'a6').find((x) => x.id === 'pin-breakable');
    expect(l && l.id === 'pin-breakable' ? l.kick?.san : null).toBe('h3');
    expect(l && l.id === 'pin-breakable' ? l.kick?.again : 'x').toBeUndefined();
  });
  it('your bishop could pin the knight on f6: …h6 chases it', () => {
    // the game board before 10…b6; after it Bg5 is one move away
    const t = pinText('r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 b - - 0 10', 'b6', 'w');
    expect(t).toMatch(/Your bishop on g5 could pin their knight on f6 to the queen on d8|your bishop on g5 could pin their knight on f6 to the queen on d8/);
    expect(t).toMatch(/…h6 /);
  });
  it('no kick when the pawn has already gone past: the old reason stands', () => {
    // same as the first board but White's h-pawn is on h4, so no pawn can hit g4
    const fen = 'r2qk2r/ppp1nppp/3p1n2/3Pp3/1b2P1bP/2NB1N2/PPP2PP1/R1BQ1RK1 w kq - 0 9';
    expect(pinKick(fen, 'w', 'g4')).toBeNull();
  });
  it('no kick when the pinner just takes the pawn for nothing', () => {
    // a bishop on g4, the pawn on h3 would be unguarded (no g-pawn, king far away)
    const fen = '4k3/8/8/8/6b1/5N2/7P/3QK3 w - - 0 1';
    expect(pinKick(fen, 'w', 'g4')).toBeNull();
  });
});
