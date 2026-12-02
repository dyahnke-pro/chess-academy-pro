import { describe, expect, it } from 'vitest';
import { methodBeatRead, type MethodHabit, type MethodSignals } from './methodBeat';

// CONVERTING A WON GAME IS A HABIT, AND IT IS EARNED BY THE POSITION (David's
// own speedrun game, 2026-12-02). Five of the seventeen habits he taught in it
// are this one lesson, at the moment he was a piece up and a thematic rook move
// was tempting: with that much advantage anything wins, so do not only look for
// mate — look for material; do not play for a brilliancy prize; get every piece
// in instead of hunting a sacrifice.
//
// Every beat in the habit layer was earned by an ERROR, so on a game he played
// cleanly the layer said nothing at all. This one is earned by the board.
const BASE: MethodSignals = {
  tier: 'none', cpLossCp: 0, bestSan: 'Nxd4', ignoredThreat: false, isStudentMove: true,
};

function beat(over: Partial<MethodSignals>): { habit: MethodHabit; text: string } | null {
  return methodBeatRead({ ...BASE, saidHabits: new Set<MethodHabit>(), ...over }, 0);
}

describe('the conversion habit', () => {
  it('fires on a won board that is tempting a stray', () => {
    const b = beat({ aheadCp: 650, strayTempting: true });
    expect(b?.habit).toBe('convert');
    expect(b?.text).toMatch(/simplest wins|brilliancy|keeps it simple/);
  });

  it('stays quiet when nothing on the board tempts a stray', () => {
    // It is a correction, and with every candidate fine there is nothing to
    // correct — "do not get fancy" to someone with no fancy move on offer.
    expect(beat({ aheadCp: 650, strayTempting: false })).toBeNull();
  });

  it('stays quiet when the game is not won — "anything wins" would be false', () => {
    expect(beat({ aheadCp: 120, strayTempting: true })).toBeNull();
    expect(beat({ aheadCp: -650, strayTempting: true })).toBeNull();
  });

  it('stays quiet on an ungraded ply rather than guessing the standing', () => {
    expect(beat({ aheadCp: null, strayTempting: true })).toBeNull();
    expect(beat({ strayTempting: true })).toBeNull();
  });

  it('is taught to the player, and once a game', () => {
    expect(beat({ aheadCp: 650, strayTempting: true, isStudentMove: false })).toBeNull();
    const said = new Set<MethodHabit>();
    expect(methodBeatRead({ ...BASE, aheadCp: 650, strayTempting: true, saidHabits: said }, 0)?.habit).toBe('convert');
    expect(methodBeatRead({ ...BASE, aheadCp: 650, strayTempting: true, saidHabits: said }, 1)).toBeNull();
  });

  it('yields to a real error — a slip is the student\'s own lesson first', () => {
    const b = beat({ aheadCp: 650, strayTempting: true, ignoredThreat: true });
    expect(b?.habit).toBe('opponent-threat');
  });
});
