// Builder 13, video 2 (6si): sentences that were false or misleading on their board.
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const lessonText = (fenBefore: string, san: string, id: string, student: 'w' | 'b'): string | null => {
  const l = situationLessons(fenBefore, san).find((x) => x.id === id);
  return l ? renderSituationLesson(l, student, fenBefore) : null;
};

describe('#7 a pin one move away names the move that makes it', () => {
  it('after …Ke7 the queen is on d1: Qf3 is the move, not a queen already on f3', () => {
    const t = lessonText('r4b1r/p4kpp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 b - - 3 15', 'Ke7', 'pin-breakable', 'w');
    expect(t).not.toBeNull();
    expect(t).toMatch(/After Qf3, your queen on f3 could pin their knight on c6/);
    expect(t).not.toMatch(/^Your queen on f3/);
  });
  it('control: a pin that stands is said in the present, with no move named', () => {
    // ply 34: your rook on e6 already pins the knight on c6 to the queen on b6
    const t = lessonText('r4b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 17', 'Rc8', 'pin-breakable', 'w');
    if (t) {
      expect(t).not.toMatch(/^After /);
      expect(t).toMatch(/rook on e6 pins/);
    }
  });
});

describe('#10 the structural recapture reads as English', () => {
  it('after bxc4: …Bxc4 keeps their pawns together, …dxc4 isolates their pawn on c4', () => {
    const t = lessonText('r3kbnr/p4ppp/1qn1p3/1b1pP3/2pP4/1P3N2/2P1BPPP/RNBQK2R w KQkq - 0 10', 'bxc4', 'isolani-avoid', 'w');
    expect(t).not.toBeNull();
    expect(t).not.toMatch(/their the/);
    expect(t).toMatch(/…Bxc4/);
    expect(t).toMatch(/…dxc4/);
    expect(t).toMatch(/their pawn on c4|the pawn on c4/);
  });
});
