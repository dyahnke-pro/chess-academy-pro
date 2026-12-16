/**
 * THE MIRROR KEY (David 2026-12-15 5:52–5:59 PM: "I don't want anything extra. If Danya didn't
 * say the idea then we don't. If he does, then we do" → "use that to adjust the decider. Only the
 * ideas he said get spoken by our coach").
 *
 * On a MIRRORED video the decider is the key: for every board, the sentences that carry one of
 * his ideas there (`audit-reports/mirror/mirror-<video>.json`, judged against the recording). With
 * a key set, a fact is handed to the voice only when its sentence is keyed, and it is said in his
 * order (the second of the video he says it at). Everything else is computed and held as
 * not-his-idea. With no key set (the app, every user's game) nothing changes: the fitted rules
 * decide there, and they are trained FROM these keys (README, the road, step 3).
 *
 * Set only by a bench script or the mirror recorder (`setMirrorKey`); never by the app.
 */
export interface MirrorKeyEntry { text: string; order: number }

let key: Map<string, number> | null = null;

const norm = (t: string): string => t.replace(/\s+/g, ' ').trim();

/** Load a key: every keyed sentence with his order (seconds into the video). `null` clears it. */
export function setMirrorKey(entries: readonly MirrorKeyEntry[] | null): void {
  if (!entries) { key = null; return; }
  key = new Map();
  for (const e of entries) {
    const k = norm(e.text);
    const prev = key.get(k);
    if (prev === undefined || e.order < prev) key.set(k, e.order);
  }
}

/** Whether a key is loaded. */
export function mirrorKeyOn(): boolean {
  return key !== null;
}

/** His order for a keyed sentence, or null when the sentence is not one of his ideas. */
export function mirrorOrder(text: string): number | null {
  if (!key) return null;
  return key.get(norm(text)) ?? null;
}
