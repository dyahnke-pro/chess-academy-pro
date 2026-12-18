import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import { exportUserData, getOrCreateMainProfile } from './dbService';
import { buildDropPayload } from './dataDrop';
import { auditEntryMayMirror } from './analytics';
import { childDataConsented, deleteProfileRecord, setChildDataConsent } from './recordProfileData';
import { KID_PROFILE_ID, MAIN_PROFILE_ID } from './recordProfile';
import { recordKidPuzzle } from './kidRecord';
import { logAppAudit, type AuditEntry } from './appAuditor';

vi.mock('./appAuditor', async (orig) => ({ ...(await orig<typeof import('./appAuditor')>()), logAppAudit: vi.fn(async () => undefined) }));

// THE CHILDREN'S DATA RULES (PLAN-KIDS-PERSONA §D1). Before this build a
// child's rows would have gone out in the backup, the cloud sync and the data
// drop like any other, and nothing could delete them alone.

const FEN = '3r2k1/5pp1/7p/8/8/8/5PPP/3Q2K1 w - - 0 1';
const ev = (id: string, profileId: string) => ({ id, profileId, tag: 'hung-material' as const, outcome: 'held' as const, fen: FEN, playedSan: 'Qxd8+', posedImportance: 100, recordedAt: 1, origin: 'puzzle' as const, prompted: false });
const slip = (id: string, profileId: string) => ({ id, profileId, tag: 'hung-material', source: 'auto-analysis' as const, status: 'open' as const, createdAt: 1, fen: FEN, masteryHits: 0, dueAt: 1 });

async function seed(): Promise<void> {
  await db.capabilityEvidence.bulkAdd([ev('e-main', MAIN_PROFILE_ID), ev('e-kid', KID_PROFILE_ID)]);
  await db.misconceptionTags.bulkAdd([slip('m-main', MAIN_PROFILE_ID), slip('m-kid', KID_PROFILE_ID)] as never);
  await db.learnFocusResults.bulkAdd([
    { id: 'focus-a', gameId: 'a', focus: 'tactics', at: 1, profileId: MAIN_PROFILE_ID },
    { id: 'focus-k', gameId: 'k', focus: 'tactics', at: 1, profileId: KID_PROFILE_ID },
  ]);
  await db.demotedRows.add({ id: 'misconceptionTags:m-kid2', demotedAt: 1, rev: 'r', costCp: 0, store: 'misconceptionTags', row: slip('m-kid2', KID_PROFILE_ID) } as never);
}

describe('a child\'s record stays on the device', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await getOrCreateMainProfile();
    await seed();
  });

  it('consent is off by default', async () => {
    expect(await childDataConsented()).toBe(false);
  });

  it('the backup and cloud sync leave the child\'s rows out without consent, and carry them with it', async () => {
    const out = JSON.parse(await exportUserData()) as Record<string, Array<{ id: string }>>;
    expect(out.capabilityEvidence.map((r) => r.id)).toEqual(['e-main']);
    expect(out.misconceptionTags.map((r) => r.id)).toEqual(['m-main']);
    expect(out.learnFocusResults.map((r) => r.id)).toEqual(['focus-a']);
    expect(out.demotedRows).toEqual([]);
    await setChildDataConsent(true);
    const withConsent = JSON.parse(await exportUserData()) as Record<string, Array<{ id: string }>>;
    expect(withConsent.capabilityEvidence.map((r) => r.id).sort()).toEqual(['e-kid', 'e-main']);
    expect(withConsent.demotedRows).toHaveLength(1);
  });

  it('the data drop leaves the child\'s rows out without consent', async () => {
    const p = await buildDropPayload() as { stores: Record<string, Array<{ id: string }>> };
    expect(p.stores.capabilityEvidence.map((r) => r.id)).toEqual(['e-main']);
    expect(p.stores.misconceptionTags.map((r) => r.id)).toEqual(['m-main']);
    expect(p.stores.learnFocusResults.map((r) => r.id)).toEqual(['focus-a']);
  });

  it('deleting the child\'s profile deletes every row of it and nothing of the adult\'s', async () => {
    expect(await deleteProfileRecord(KID_PROFILE_ID)).toBe(4);
    expect((await db.capabilityEvidence.toArray()).map((r) => r.id)).toEqual(['e-main']);
    expect((await db.misconceptionTags.toArray()).map((r) => r.id)).toEqual(['m-main']);
    expect((await db.learnFocusResults.toArray()).map((r) => r.id)).toEqual(['focus-a']);
    expect(await db.demotedRows.count()).toBe(0);
  });

  it('a child\'s row never reaches analytics: the kid writer tags its audit row and the mirror refuses it', async () => {
    await recordKidPuzzle({ fen: FEN, solve: { from: 'd1', to: 'd8' }, solved: true, misses: 0, showedMe: false });
    const calls = vi.mocked(logAppAudit).mock.calls.map(([e]) => e as AuditEntry);
    const logged = calls.find((e) => e.kind === 'lane-evidence');
    expect(logged?.recordProfile).toBe(KID_PROFILE_ID);
    expect(auditEntryMayMirror(logged!)).toBe(false);
    expect(auditEntryMayMirror({ recordProfile: KID_PROFILE_ID })).toBe(false);
    expect(auditEntryMayMirror({ recordProfile: MAIN_PROFILE_ID })).toBe(true);
    expect(auditEntryMayMirror({})).toBe(true);
  });
});
