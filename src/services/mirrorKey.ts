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

// One fact, said in either register: the lesson says "You play d5 — it …" / "Your d5 …" / "You go
// d5, which …", Review says "You played d5 — it …". The key matches the fact, not the register, so the
// move's intro is read as one form (subject, move, then the clause).
const SAN = String.raw`…?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?`;
const INTRO = new RegExp(String.raw`^(You|They) (?:play|played|go|went|went for|chose|choose) (${SAN})(?: —|,|:)? (?:which|it) `);
const OWN = new RegExp(String.raw`^(Your|Their) (${SAN}) `);
// The standing a verdict closes on ("…, and the game stays about level") is read off the
// surface's own engine read, so Learn and Review word it by their own band; the idea is the
// verdict before it.
const STANDING_TAIL = /, and (?:the game stays|you stay|they stay) [^.]*\.$/;
const normOne = (raw: string): string => {
  const s = raw.replace(STANDING_TAIL, '.');
  const a = INTRO.exec(s);
  if (a) return `${a[1]}|${a[2]}|${s.slice(a[0].length)}`;
  const b = OWN.exec(s);
  if (b) return `${b[1] === 'Your' ? 'You' : 'They'}|${b[2]}|${s.slice(b[0].length)}`;
  return s;
};
const norm = (t: string): string => t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).map(normOne).join(' ');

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

/** His order for a passage that CARRIES keyed sentences — the moment door's facets hand a whole
 *  composed thought as one fact (`moveThoughtFacts`), whose kept sentences the composer already
 *  chose from the key. The earliest keyed sentence inside it, or null when it carries none. */
export function mirrorOrderWithin(text: string): number | null {
  if (!key) return null;
  const t = norm(text);
  const exact = key.get(t);
  if (exact !== undefined) return exact;
  let best: number | null = null;
  for (const [k, o] of key) if (k.length > 0 && t.includes(k) && (best === null || o < best)) best = o;
  return best;
}
