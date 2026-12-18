import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/schema';
import { evidenceMirror, slipMirror } from './recordMirror';
import { getCapabilityProfile } from './capabilityEvidence';
import { recordKidPuzzle } from './kidRecord';
import { KID_HABIT_TAG, kidLadderOutcome } from './kidLadder';
import { KID_PROFILE_ID, MAIN_PROFILE_ID, setActiveRecordProfile } from './recordProfile';

// The kid ladder feeds the SAME record as the main coach, on the child's own
// profile (PLAN-KIDS-PERSONA, David 2026-12-17). Before this the kid puzzles
// wrote nothing: a child's finds and misses were lost.

// White to move: Qxd8+ takes a loose rook; the king has h7 (a free capture, not mate).
const FREE = { fen: '3r2k1/5pp1/7p/8/8/8/5PPP/3Q2K1 w - - 0 1', solve: { from: 'd1', to: 'd8' } };

describe('kid puzzles on the record', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    evidenceMirror.clear();
    slipMirror.clear();
  });
  afterEach(() => setActiveRecordProfile(MAIN_PROFILE_ID));

  it('the outcome follows the main ladder: unaided held, after a hint prompted, Show me a miss', () => {
    expect(kidLadderOutcome({ solved: true, misses: 0, showedMe: false })).toEqual({ outcome: 'held', prompted: false });
    expect(kidLadderOutcome({ solved: true, misses: 1, showedMe: false })).toEqual({ outcome: 'held', prompted: true });
    expect(kidLadderOutcome({ solved: false, misses: 2, showedMe: true })).toEqual({ outcome: 'broken', prompted: false });
    expect(kidLadderOutcome({ solved: false, misses: 3, showedMe: false })).toEqual({ outcome: 'broken', prompted: false });
  });

  it('writes one row on the child\'s profile, under the main coach\'s own skill', async () => {
    expect(await recordKidPuzzle({ ...FREE, solved: true, misses: 0, showedMe: false })).toBe(true);
    const rows = await db.capabilityEvidence.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ profileId: KID_PROFILE_ID, tag: KID_HABIT_TAG.free, outcome: 'held', prompted: false, playedSan: 'Qxd8+' });
  });

  it('the hold rate reads the child\'s rows on the kid profile and never on the adult\'s', async () => {
    for (let i = 0; i < 8; i++) await recordKidPuzzle({ ...FREE, solved: true, misses: 0, showedMe: false });
    await recordKidPuzzle({ ...FREE, solved: false, misses: 2, showedMe: true });
    await recordKidPuzzle({ ...FREE, solved: true, misses: 1, showedMe: false });
    setActiveRecordProfile(KID_PROFILE_ID);
    const kid = (await getCapabilityProfile('use')).get(KID_HABIT_TAG.free);
    expect(kid?.hold.posed).toBe(9);           // the prompted find counts neither way
    expect(kid?.hold.held).toBe(8);
    setActiveRecordProfile(MAIN_PROFILE_ID);
    expect((await getCapabilityProfile('use')).get(KID_HABIT_TAG.free)).toBeUndefined();
  });
});
