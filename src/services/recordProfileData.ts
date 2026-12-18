// recordProfileData — THE CHILDREN'S DATA RULES (PLAN-KIDS-PERSONA §D1, David
// 2026-12-17; the US children's privacy rule, 16 CFR 312 as amended 2025).
// A child's record rows stay on the device: left out of the backup, the cloud
// sync and the data drop unless a parent consents (`UserProfile.kidDataConsent`,
// default off), never forwarded to analytics (`mirrorAuditEvent`), and deleted
// with the child's profile. Not legal advice: the check before a kids release
// is still owed.
import { db, RECORD_TABLES } from '../db/schema';
import { MAIN_PROFILE_ID, isChildProfile, profileOfRow } from './recordProfile';

/** Whether a parent has consented to the child's rows leaving the device.
 *  Any failure reads as no. */
export async function childDataConsented(): Promise<boolean> {
  try { return (await db.profiles.get(MAIN_PROFILE_ID))?.kidDataConsent === true; } catch { return false; }
}

export async function setChildDataConsent(on: boolean): Promise<void> {
  await db.profiles.update(MAIN_PROFILE_ID, { kidDataConsent: on });
}

/** A row that may leave the device: an adult's, or a child's with consent. A
 *  demoted row is judged by the record row it holds. */
export function mayLeaveDevice(row: unknown, consent: boolean): boolean {
  if (consent || !row || typeof row !== 'object') return true;
  const r = row as { profileId?: string; store?: string; row?: { profileId?: string } };
  const held = typeof r.store === 'string' && r.row && typeof r.row === 'object' ? r.row : r;
  return !isChildProfile(profileOfRow(held));
}

/** Only the rows that may leave the device. */
export function leavingDevice<T>(rows: readonly T[], consent: boolean): T[] {
  return rows.filter((r) => mayLeaveDevice(r, consent));
}

/** Delete a profile's whole record: every record store, and the demoted rows
 *  that were its. Returns how many rows went. */
export async function deleteProfileRecord(profileId: string): Promise<number> {
  let removed = 0;
  await db.transaction('rw', [...RECORD_TABLES.map((t) => db.table(t)), db.demotedRows], async () => {
    for (const name of RECORD_TABLES) {
      removed += await db.table(name).filter((r: { profileId?: string }) => profileOfRow(r) === profileId).delete();
    }
    removed += await db.demotedRows.filter((d) => profileOfRow((d as unknown as { row?: { profileId?: string } }).row ?? {}) === profileId).delete();
  });
  return removed;
}
