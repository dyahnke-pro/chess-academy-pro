// recordProfile — WHOSE RECORD (PLAN-KIDS-PERSONA, David 2026-12-17: "kid keeps
// same record as main, it will show their progression" — per PERSON, not per
// device). The student record (slips, capability evidence, the focus and
// mission rows, puzzle misses) used to be device-wide, so a parent's misses
// shaped the child's lessons and the reverse. Every record row now carries the
// profile it belongs to, stamped at the writer (the field is REQUIRED on each
// row type, so a new writer cannot compile without naming it), and every
// hold-rate reader sees only the ACTIVE profile's rows.
//
// A leaf: zero imports, so the pure computers and the db layer can both read it.

/** The adult/main profile — every row written before profiles existed is its. */
export const MAIN_PROFILE_ID = 'main';
/** The child's own profile on this device (the kid section writes under it). */
export const KID_PROFILE_ID = 'kid';

/** Profiles whose rows are a CHILD's (COPPA, PLAN-KIDS-PERSONA §D1): kept out of
 *  analytics, the data drop and cloud sync unless a parent consents. */
export function isChildProfile(profileId: string): boolean {
  return profileId === KID_PROFILE_ID;
}

let active = MAIN_PROFILE_ID;
const listeners = new Set<(id: string) => void>();

/** The profile the record is read for right now. */
export function activeRecordProfile(): string {
  return active;
}

/** Switch whose record is read (the kid section sets the child's on mount and
 *  hands it back on unmount). Every memo over the record listens and drops. */
export function setActiveRecordProfile(id: string): void {
  if (id === active) return;
  active = id;
  for (const l of [...listeners]) l(id);
}

export function onRecordProfileChange(l: (id: string) => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** A row's profile. A row with none predates profiles (or is a restored
 *  backup from before them) and is the main profile's — the v49 upgrade stamps
 *  stored rows the same way. */
export function profileOfRow(r: { profileId?: string }): string {
  return r.profileId ?? MAIN_PROFILE_ID;
}

/** Only this profile's rows. Returns the same array when nothing is dropped,
 *  so a snapshot's identity still works as a memo key. */
export function ofProfile<T extends { profileId?: string }>(rows: readonly T[], profileId: string): readonly T[] {
  for (const r of rows) {
    if (profileOfRow(r) !== profileId) return rows.filter((x) => profileOfRow(x) === profileId);
  }
  return rows;
}

/** Only the active profile's rows — what every hold-rate reader sees. */
export function ofActiveProfile<T extends { profileId?: string }>(rows: readonly T[]): T[] {
  return ofProfile(rows, active) as T[];
}

/** The profile a row joins. A row read from a stored GAME is the main
 *  profile's: the kid section stores no games (its boards are puzzles and
 *  guided games, never saved to `games`), so a game sweep running in the
 *  background while a child is on the kid screens still files to the adult.
 *  A live row with no game is the active profile's. */
export function profileForWrite(sourceGameId: string | null | undefined): string {
  return sourceGameId ? MAIN_PROFILE_ID : active;
}
