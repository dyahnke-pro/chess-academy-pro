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
/** WHERE HE SAID IT (David 2026-12-16, builder 26's find: a keyed sentence was spoken on plies he never
 *  said it on, and the measures counted it as his). A board is a position key (pieces, side, castling —
 *  never a ply number, so a transposition into his board counts): `after` is the board a move lands on
 *  (a game move, the last move of a line he walks), `at` a board he reads with no move of its own (a probe:
 *  the move under discussion is played from it, or the line arrives at it). */
export interface MirrorBoard { after?: string; at?: string }
/** One keyed sentence: his order (the second of the video), and the boards he said it on. `boards: null`
 *  — the idea has no board (it is said wherever its computer says it). */
export interface MirrorKeyEntry { text: string; order: number; boards: readonly MirrorBoard[] | null }

/** A board's position key: pieces, side to move, castling (the en-passant field differs by generator). */
export const mirrorBoardKey = (fen: string): string => fen.split(' ').slice(0, 3).join(' ');

let key: Map<string, Array<{ order: number; boards: readonly MirrorBoard[] | null }>> | null = null;
/** The move the surface is speaking about now (`setMirrorBoard`). */
let here: { before: string; after: string } | null = null;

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
// The same for a cost the sentence prices ("…, and the engine rates it about half a pawn worse"): the
// number is the surface's own engine read (Learn and Review read the board at their own depth, so the
// same refutation is "a pawn" on one and "half a pawn" on the other — 6si_sctYAS0 #154); the idea is
// the refutation the sentence names, so the price is read as one token.
const PRICE = /\bthe engine rates (\S+) (?:(?:about|close to|nearly|roughly|far|much|more than|a little|slightly) )?(?:(?:a|half a|one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?) (?:pawns?|points?)(?: and a half)? )?(worse|lower|better)\b/g;
const normOne = (raw: string): string => {
  const s = raw.replace(STANDING_TAIL, '.').replace(PRICE, 'the engine rates $1 ~ $2');
  const a = INTRO.exec(s);
  if (a) return `${a[1]}|${a[2]}|${s.slice(a[0].length)}`;
  const b = OWN.exec(s);
  if (b) return `${b[1] === 'Your' ? 'You' : 'They'}|${b[2]}|${s.slice(b[0].length)}`;
  return s;
};
const norm = (t: string): string => t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).map(normOne).join(' ');

/** Load a key: every keyed sentence with his order (seconds into the video) and its boards. `null` clears it. */
export function setMirrorKey(entries: readonly MirrorKeyEntry[] | null): void {
  if (!entries) { key = null; return; }
  key = new Map();
  for (const e of entries) {
    const k = norm(e.text);
    key.set(k, [...(key.get(k) ?? []), { order: e.order, boards: e.boards ?? null }]);
  }
}

/** THE BOARD ON SCREEN for the key: the move the surface is about to say things about (its board before and
 *  after), set by the walk before it composes or decides that move; `null` when no move is under
 *  discussion. A keyed sentence passes only on one of its own boards. Does nothing to any decision while
 *  no key is loaded (the app). */
export function setMirrorBoard(board: { fenBefore: string; fenAfter: string } | null): void {
  here = board ? { before: mirrorBoardKey(board.fenBefore), after: mirrorBoardKey(board.fenAfter) } : null;
}

const onBoard = (boards: readonly MirrorBoard[] | null): boolean => {
  if (boards === null) return true;
  const at = here;
  if (!at) return false;
  return boards.some((b) => b.after === at.after || (b.at !== undefined && (b.at === at.before || b.at === at.after)));
};
/** His order for a normalized sentence on the board on screen, or undefined. */
const keyed = (k: string): number | undefined => {
  let best: number | undefined;
  for (const e of key?.get(k) ?? []) if (onBoard(e.boards) && (best === undefined || e.order < best)) best = e.order;
  return best;
};

/** Whether a key is loaded. */
export function mirrorKeyOn(): boolean {
  return key !== null;
}

/** His order for a keyed sentence, or null when the sentence is not one of his ideas. */
export function mirrorOrder(text: string): number | null {
  if (!key) return null;
  return keyed(norm(text)) ?? null;
}

/** His order for a passage that CARRIES keyed sentences — the moment door's facets hand a whole
 *  composed thought as one fact (`moveThoughtFacts`), whose kept sentences the composer already
 *  chose from the key. The earliest keyed sentence inside it, or null when it carries none. */
export function mirrorOrderWithin(text: string): number | null {
  if (!key) return null;
  const t = norm(text);
  const exact = keyed(t);
  if (exact !== undefined) return exact;
  let best: number | null = null;
  for (const k of key.keys()) { if (k.length === 0 || !t.includes(k)) continue; const o = keyed(k); if (o !== undefined && (best === null || o < best)) best = o; }
  return best;
}

/** The keyed part of a fact (a fact can carry his idea in some of its sentences and say more besides —
 *  "b3 adds a second attacker on their pawn on c4." keyed, "Now it is hit as often as it is guarded…"
 *  not): every run of the fact's own sentences that is a keyed sentence, in the fact's order, with the
 *  earliest order among them. The whole text when the whole fact is keyed; null when nothing is. */
export function mirrorKeyedText(text: string): { text: string; order: number } | null {
  if (!key) return null;
  const whole = keyed(norm(text));
  if (whole !== undefined) return { text, order: whole };
  const ss = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  let order: number | null = null;
  for (let i = 0; i < ss.length;) {
    let hit = -1;
    // the longest keyed run starting here
    for (let j = ss.length; j > i; j -= 1) {
      const o = keyed(norm(ss.slice(i, j).join(' ')));
      if (o !== undefined) { hit = j; if (order === null || o < order) order = o; break; }
    }
    if (hit < 0) { i += 1; continue; }
    kept.push(ss.slice(i, hit).join(' '));
    i = hit;
  }
  return order === null ? null : { text: kept.join(' '), order };
}
