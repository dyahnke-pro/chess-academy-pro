import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { db } from '../db/schema';
import { evidenceMirror, slipMirror } from './recordMirror';
import { getCapabilityProfile, recordLaneEvidence } from './capabilityEvidence';
import { loadFocusSetupInput } from './learnFocusRecord';
import { KID_PROFILE_ID, MAIN_PROFILE_ID, activeRecordProfile, ofProfile, setActiveRecordProfile } from './recordProfile';

// The record is PER PERSON (PLAN-KIDS-PERSONA, David 2026-12-17): a parent and
// a child on one device never mix. Before v49 every record row was device-wide
// and every reader read every row.

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function laneRow(profileId: string, outcome: 'held' | 'broken', i: number): Promise<void> {
  await recordLaneEvidence({
    profileId, lane: 'teaching', studentSeat: 'white', tag: 'hung-material', outcome,
    fen: FEN, playedSan: 'e4', posedImportance: 100, origin: 'puzzle', prompted: false,
    sourceGameId: `${profileId}-g${i}`,
  });
}

describe('the record is keyed per profile', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    evidenceMirror.clear();
    slipMirror.clear();
    setActiveRecordProfile(MAIN_PROFILE_ID);
  });
  afterEach(() => setActiveRecordProfile(MAIN_PROFILE_ID));

  it('a writer stamps the profile it was given', async () => {
    await laneRow(KID_PROFILE_ID, 'held', 0);
    const rows = await db.capabilityEvidence.toArray();
    expect(rows.map((r) => r.profileId)).toEqual([KID_PROFILE_ID]);
  });

  it('two profiles on one device never mix in the hold-rate readers', async () => {
    for (let i = 0; i < 9; i++) await laneRow(MAIN_PROFILE_ID, 'held', i);
    for (let i = 0; i < 9; i++) await laneRow(KID_PROFILE_ID, 'broken', i);

    // The adult: nine held, none of the child's misses.
    const adult = await evidenceMirror.rows();
    expect(adult).toHaveLength(9);
    expect(adult.every((r) => r.profileId === MAIN_PROFILE_ID)).toBe(true);
    const adultProfile = await getCapabilityProfile('use');
    const adultEntry = adultProfile.get('hung-material');

    // The child: nine missed, none of the adult's holds — a switch drops every memo.
    setActiveRecordProfile(KID_PROFILE_ID);
    expect(activeRecordProfile()).toBe(KID_PROFILE_ID);
    const kid = await evidenceMirror.rows();
    expect(kid).toHaveLength(9);
    expect(kid.every((r) => r.profileId === KID_PROFILE_ID)).toBe(true);
    const kidEntry = (await getCapabilityProfile('use')).get('hung-material');
    expect(kidEntry).toBeDefined();
    expect(adultEntry).toBeDefined();
    expect(kidEntry).not.toEqual(adultEntry);
    expect(kidEntry?.held ?? 0).toBe(0);
    expect(adultEntry?.broken ?? 0).toBe(0);
  });

  it('the focus history reads only the active profile', async () => {
    const base = { focus: 'tactics' as const, rung: 1 as const, at: 1 };
    await db.learnFocusResults.bulkPut([
      { ...base, id: 'focus-a', gameId: 'a', profileId: MAIN_PROFILE_ID, tempoRun: 7, atRung: { found: 3, missed: 0 } },
      { ...base, id: 'focus-b', gameId: 'b', profileId: KID_PROFILE_ID, tempoRun: 2, atRung: { found: 0, missed: 2 } },
    ]);
    setActiveRecordProfile(KID_PROFILE_ID);
    const kid = await loadFocusSetupInput();
    expect(kid.tempoBest).toBe(2);
    expect(kid.games).toEqual([{ rung: 1, found: 0, missed: 2, at: 1 }]);
    setActiveRecordProfile(MAIN_PROFILE_ID);
    expect((await loadFocusSetupInput()).tempoBest).toBe(7);
  });

  it('a row with no profile (an old backup restored) reads as the main profile', () => {
    const rows = [{ id: 'x' }, { id: 'y', profileId: KID_PROFILE_ID }];
    expect(ofProfile(rows, MAIN_PROFILE_ID).map((r) => r.id)).toEqual(['x']);
  });
});

describe('the v49 upgrade', () => {
  it('stamps every existing record row with the main profile and keeps it', async () => {
    db.close();
    await Dexie.delete('ChessAcademyDB');
    const old = new Dexie('ChessAcademyDB');
    old.version(48).stores({
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId, rulesRev',
      capabilityEvidence: 'id, tag, outcome, recordedAt, origin, sourceGameId, [tag+outcome]',
      learnFocusResults: 'id, gameId, focus, at',
      puzzleMisses: 'id, tacticType, recordedAt, puzzleId',
      missionResults: 'id, gameId, missionId, at, [missionId+outcome]',
    });
    await old.open();
    await old.table('capabilityEvidence').add({ id: 'ev1', tag: 'hung-material', outcome: 'held', fen: FEN, playedSan: 'e4', posedImportance: 100, recordedAt: 1, origin: 'play', prompted: false });
    await old.table('misconceptionTags').add({ id: 'mt1', tag: 'hung-material', source: 'auto-analysis', status: 'open', createdAt: 1, fen: FEN });
    await old.table('learnFocusResults').add({ id: 'focus-g', gameId: 'g', focus: 'tactics', at: 1 });
    await old.table('puzzleMisses').add({ id: 'pm1', puzzleId: 'p', tacticType: null, themes: [], fen: FEN, rating: 1000, surface: 'classic', recordedAt: 1 });
    await old.table('missionResults').add({ id: 'g:m', gameId: 'g', missionId: 'm', at: 1 });
    old.close();

    await db.open();
    expect(db.verno).toBeGreaterThanOrEqual(49);
    const ev = await db.capabilityEvidence.get('ev1');
    expect(ev?.profileId).toBe(MAIN_PROFILE_ID);
    expect(ev?.tag).toBe('hung-material');
    expect((await db.misconceptionTags.get('mt1'))?.profileId).toBe(MAIN_PROFILE_ID);
    expect((await db.learnFocusResults.get('focus-g'))?.profileId).toBe(MAIN_PROFILE_ID);
    expect((await db.puzzleMisses.get('pm1'))?.profileId).toBe(MAIN_PROFILE_ID);
    expect((await db.missionResults.get('g:m'))?.profileId).toBe(MAIN_PROFILE_ID);
    expect(await db.capabilityEvidence.where('profileId').equals(MAIN_PROFILE_ID).count()).toBe(1);
  });
});
