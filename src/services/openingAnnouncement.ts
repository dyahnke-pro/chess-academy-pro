// openingAnnouncement — WHEN the live coach names the opening, and what it says
// (WO-TEACH-02 S1, David 2026-09-24: every line teaches).
//
// A live Learn game announced the opening four times in ten plies on prod:
// "This game is now the Scandinavian Defense" → "…sharpened into the Main
// Line" → "…Main Line, Mieses Variation" → "…Lasker Variation". Each is the
// detector refining its guess, not the student learning anything. The rule:
//  1. the FIRST identification is said — naming the opening opens the arc;
//  2. refinements while the game is still in book wait silently;
//  3. the name the game settled on is said ONCE, at the ply the game leaves
//     book — which is itself the teaching: how far their theory went.
//
// One function, so the two Learn lanes that build this sentence cannot drift.

import type { BookSource } from './openingSlip';
import { bookDeparture, warmBookPosition, type BookDeparture } from './bookDeparture';
import { sayMoveNoun } from './spokenMove';
import { costWords, MISTAKE_CP } from './engineConstants';
import { transposedOpening, openingAtPosition } from './openingPositions';
import { bookFamiliesThrough, bookMovesOfName } from './openingDetectionService';
import { isWaypointOpening, planFor } from './openingIdentity';
import type { DetectedOpening } from '../types';
import type { MastersPlanRead } from './mastersPlanRead';
import { Chess } from 'chess.js';

interface DetectedName {
  name: string;
}

/**
 * `departure` is REQUIRED and must be `bookDeparture(history)` — the ply that
 * left THEORY (the masters DB), or null while the game is still in book. It
 * used to be `isBookLine(history)`, the NAME database, which is prefix-sparse:
 * its Philidor Exchange entry ends at 3…exd4, so the main-line 4.Nxd4 was told
 * "You've left the book here" (hand walk 2026-09-24). The departure also says
 * WHO left and the usual move there, so the line teaches instead of blaming.
 * `studentColor` is REQUIRED: "you left" and "they left" are different claims.
 */
/** Lichess filler labels that name no line a student can look up. */
// A PLURAL "… Variations" is the DB's grouping label, not a line ("Sicilian
// Defense: Modern Variations" → "It's the Modern Variations", 1200 walk
// 2026-09-27); a singular named variation stays.
const GENERIC_TAIL = /^(?:main line|normal variation|rare (?:defen[cs]es?|variations?|lines?)|other (?:variations?|lines?)|\w+ variations$)/i;
/** A tail part that NAMES a line ends on a naming noun ("Alapin Variation",
 *  "Fried Liver Attack", "Deferred Fianchetto"); one that does not is a LABEL
 *  ("Closed", "Open") and goes in front of its family. */
const NAMING_NOUN = /\b(?:variation|attack|defen[cs]e|gambit|countergambit|counterattack|system|line|opening|trap|formation|setup|game|declined|accepted|fianchetto|exchange)$/i;

/** "the Alapin Variation of the Sicilian Defense", but "the Closed Sicilian
 *  Defense, Traditional" — never "the Closed, Traditional of the Sicilian
 *  Defense" (prod focus audit 2026-11-07). */
function tailOfFamily(parts: readonly string[], family: string): string {
  if (NAMING_NOUN.test(parts[0])) return `the ${parts.join(', ')} of the ${family}`;
  // A label that already carries its opening's own word is a NAME of its own
  // ("Old Sicilian", "King's English", "French Benoni"): put in front of the
  // family it read "the Old Sicilian Sicilian Defense" (prod focus audit
  // 2026-11-09). Eleven DB labels share a word with their family.
  const familyWords = new Set(family.toLowerCase().split(/\s+/));
  if (parts[0].toLowerCase().split(/\s+/).some((w) => familyWords.has(w))) return `the ${parts.join(', ')}`;
  const rest = parts.slice(1);
  return `the ${parts[0]} ${family}${rest.length ? `, ${rest.join(', ')}` : ''}`;
}

/** The name as it is SAID: a filler tail is dropped ("Indian Defense: Normal
 *  Variation" → "Indian Defense"), a real one kept. */
export function spokenOpeningLabel(name: string): string {
  return spoken(name);
}
/** An opening's name as a player says it in a sentence: "the Advance
 *  Variation of the French Defense", "the Sicilian Defense". */
export function openingInWords(name: string): string {
  const [family, ...rest] = spoken(name).split(':');
  const parts = rest.join(':').split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length ? tailOfFamily(parts, family.trim()) : `the ${family.trim()}`;
}
/** THE NAME PLAYERS USE, where the database's is not it (David 2026-11-16:
 *  "most people call it 'the fantasy' variation"). Keyed by the family and
 *  the database's part, so a namesake in another family keeps its own name. */
const COMMON_PART: Record<string, string> = {
  'Caro-Kann Defense|Maróczy Variation': 'Fantasy Variation',
};
/** THE ROADS AHEAD when the name is not news yet (Danya gold 2026-12-06:
 *  "…g6 — a King's Indian or a Grünfeld"; "f3, the Sämisch"). Two answers:
 *  - `families`: the book splits after the move into two families that
 *    between them hold most of its named lines, each at least a fifth;
 *  - `sets-up`: one reply away the board is a named position whose line (or
 *    an ancestor of its name) is defined BY the move just played — its book
 *    order ends on that move — reached here by another order.
 *  `history` includes the move; `fenAfter` is the board it leaves. G3: every
 *  name is a DB entry. */
export function openingRoadsAhead(history: readonly string[], fenAfter: string, current: string | null):
  { kind: 'families'; names: [string, string] } | { kind: 'sets-up'; name: string } | null {
  const curFamily = current ? current.split(':')[0].trim() : null;
  const fams = bookFamiliesThrough(history);
  const total = fams.reduce((n, f) => n + f.lines, 0);
  if (fams.length >= 2 && total > 0) {
    const [a, b] = fams;
    if (a.lines / total >= 0.2 && b.lines / total >= 0.2 && (a.lines + b.lines) / total >= 0.7 && a.family !== curFamily && b.family !== curFamily) {
      return { kind: 'families', names: [a.family, b.family] };
    }
  }
  const san = history[history.length - 1];
  if (!san) return null;
  const clean = (s: string): string => s.replace(/[+#!?]+$/, '');
  let board: Chess;
  try { board = new Chess(fenAfter); } catch { return null; }
  const found = new Set<string>();
  for (const reply of board.moves()) {
    const c = new Chess(fenAfter);
    c.move(reply);
    const at = openingAtPosition(c.fen());
    if (!at) continue;
    // The name and each ancestor up its comma hierarchy.
    const [family, ...rest] = at.name.split(':');
    const parts = rest.join(':').split(',').map((p) => p.trim()).filter(Boolean);
    for (let n = parts.length; n >= 1; n--) {
      const name = `${family.trim()}: ${parts.slice(0, n).join(', ')}`;
      const pgn = bookMovesOfName(name);
      if (!pgn || clean(pgn[pgn.length - 1]) !== clean(san) || pgn.length % 2 !== history.length % 2) continue;
      if (current && (current === name || current.startsWith(name))) continue;
      if (GENERIC_TAIL.test(parts[n - 1])) continue;
      found.add(name);
    }
  }
  if (found.size !== 1) return null;
  return { kind: 'sets-up', name: [...found][0] };
}

/** WHERE AN OPENING SITS AMONG ITS RELATIVES, said with its first name: the
 *  set-up it shares with a sister opening, or the main road it steers away
 *  from (Danya gold r4: "Nc3 is an anti-Sicilian", "the Pirc is the Modern's
 *  sister"). Keyed on the name's family and first part, so every game of that
 *  line hears it, never one board. */
const OPENING_KIN: ReadonlyArray<{ test: (family: string, part: string) => boolean; say: string }> = [
  { test: (f, p) => f === 'Sicilian Defense' && /^(?:Closed|Grand Prix Attack|Bowdlerian Attack|Nyezhmetdinov-Rossolimo Attack|Canal Attack|Moscow Variation|McDonnell Attack|Wing Gambit|Snyder Variation)$/.test(p),
    say: 'It is an anti-Sicilian: White does not open the centre with an early d4, so the sharp Open Sicilian lines are avoided, though White can still play d4 later and transpose into one.' },
  { test: (f) => f === 'Pirc Defense',
    say: 'The Pirc is a sister of the Modern Defense: both are built on …d6 and …g6, with the bishop on g7. The Pirc adds …Nf6 early, so e4 comes under fire at once.' },
  { test: (f) => f === 'Modern Defense',
    say: 'The Modern is a sister of the Pirc: both are built on …d6 and …g6, with the bishop on g7, but the Modern keeps the knight back on g8 for longer.' },
];
function openingKin(name: string): string | null {
  const [family, ...rest] = name.split(':');
  const part = rest.join(':').split(',')[0]?.trim() ?? '';
  return OPENING_KIN.find((k) => k.test(family.trim(), part))?.say ?? null;
}

function spoken(name: string): string {
  const [family, ...rest] = name.split(':');
  const tail = rest.join(':').trim();
  if (!tail) return name.trim();
  const parts = tail.split(',').map((p) => p.trim()).filter((p) => p && !GENERIC_TAIL.test(p))
    .map((p) => COMMON_PART[`${family.trim()}|${p}`] ?? p);
  return parts.length ? `${family.trim()}: ${parts.join(', ')}` : family.trim();
}

export function openingAnnouncement(
  det: DetectedName | null,
  departure: BookDeparture | null,
  spokenName: string | null,
  studentColor: 'w' | 'b',
  /** THE LINE'S MASTER PLAN (`planFor`), or null when none is known — REQUIRED,
   *  so a departure is said with the plan it leaves behind (David 2026-10-13:
   *  "state what the plan is and why not following that line can hurt"). */
  plan: MastersPlanRead | null,
  /** The name was read off the POSITION after a different move order
   *  (`transposedOpening`) — a family change is then news, said as one. */
  transposed = false,
): string | null {
  if (!det || !det.name || det.name === spokenName) return null;
  if (spokenName === null) {
    const kin = openingKin(det.name);
    return `This game is the ${spoken(det.name)}.${kin ? ` ${kin}` : ''}`;
  }
  if (!departure) {
    // STILL IN BOOK, BUT THE NAME SHARPENED — "Sicilian Defense" became
    // "Sicilian Defense: Alapin Variation" on c3. That is the variation name,
    // and the student heard only the family (hand walk 2340: his "c3 — the
    // Alapin"). A name that is not a refinement of the one spoken stays quiet:
    // that is a transposition, not news.
    // A FAMILY that sharpens is news too: "Indian Defense: Normal Variation"
    // → "King's Indian Defense" (hand walk 2026-09-25 — his "another King's
    // Indian" was never named). The new family CONTAINS the spoken one.
    const spokenFamily = spokenName.split(':')[0].trim();
    const newFamily = det.name.split(':')[0].trim();
    if (!det.name.startsWith(spokenName)) {
      // FROM A WAYPOINT, THE FIRST REAL NAME IS NEWS — and no transposition:
      // "King's Knight Opening" → the Scotch by the Scotch's own move order
      // (walk 2026-10-02: "By a different move order, the game has transposed
      // into the Scotch Game: Lolli Variation" on 3.d4 exd4 4.Nxd4 Nxd4).
      if (isWaypointOpening(spokenName) && newFamily !== spokenFamily) return `It's the ${spoken(det.name)}.`;
      if (transposed && newFamily !== spokenFamily) return `By a different move order, the game has transposed into the ${spoken(det.name)}.`;
      // A SIBLING LINE OF THE SAME OPENING, reached by the move order — "Two
      // Knights Defense, Knight Attack" → "Two Knights Defense, Fried Liver
      // Attack" on 6.Nxf7 (review tape 2026-10-20: the Fried Liver was never
      // named). It shares the spoken name's variation and differs in its
      // tail: the new tail is news, said with the variation it belongs to.
      if (!transposed && newFamily === spokenFamily) {
        const was = spokenName.split(/[:,]/).map((x) => x.trim());
        const now = det.name.split(/[:,]/).map((x) => x.trim());
        let shared = 0;
        while (shared < was.length && shared < now.length && was[shared] === now[shared]) shared += 1;
        const tail = now.slice(shared).filter((x) => x && !GENERIC_TAIL.test(x));
        if (shared >= 2 && tail.length) return `It's ${tailOfFamily(tail, now[shared - 1])}.`;
      }
      if (newFamily === spokenFamily || !newFamily.includes(spokenFamily)) return null;
      return `It's the ${newFamily}.`;
    }
    // THE TAIL STARTS AT A NAME BOUNDARY (":" or ","), never mid-word:
    // "Smith-Morra Gambit" → "Smith-Morra Gambit Accepted" sliced to the bare
    // word "Accepted" — "It's the Accepted of the Sicilian Defense"
    // (Smith-Morra replay 2026-10-19).
    const rest = det.name.slice(spokenName.length);
    if (!/^\s*[:,]/.test(rest)) {
      // THE FAMILY ITSELF GREW ("Queen's Gambit" → "Queen's Gambit Accepted",
      // "King's Gambit" → "King's Gambit Declined: Petrov's Defense"): the
      // new name is said whole, with its own family — never a sub-variation
      // hung on the old one ("the Petrov's Defense of the King's Gambit").
      if (newFamily !== spokenFamily) return `It's the ${spoken(det.name)}.`;
    }
    // Each part of the tail is weighed on its own, the way `spoken` weighs
    // them: a filler part ("Normal Variation, Deferred Fianchetto") goes and
    // the real one after it stays. A part the spoken name only extended
    // ("Smith-Morra Gambit Accepted") is said whole.
    const tailParts = /^\s*[:,]/.test(rest)
      ? rest.split(/[:,]/).map((x) => x.trim())
      : spoken(det.name).slice(newFamily.length).split(/[:,]/).map((x) => x.trim());
    // The players' name for a part, as `spoken` says it (the Maróczy is "the
    // Fantasy Variation" — gold labels 2026-12-06).
    const tailNamed = tailParts.filter((x) => x && !GENERIC_TAIL.test(x)).map((x) => COMMON_PART[`${spokenFamily}|${x}`] ?? x);
    const tail = tailNamed.join(', ');
    // "Main Line" names nothing the student can look up — the family is enough.
    // (nor do the DB's filler labels — "Normal Variation", "Rare Defenses",
    // hand walk 2026-09-25).
    if (!tail) return null;
    // WITH ITS FAMILY: a bare tail can name another opening outright — after
    // "This game is the Sicilian Defense", "It's the French Variation" was
    // heard as the French (live walk 2026-10-08).
    return `It's ${tailOfFamily(tailNamed, spokenFamily)}.`;
  }
  const who = departure.mover === studentColor ? 'You' : 'They';
  // THE LINE IS THE ONE ALREADY NAMED unless the move-order name sharpens it
  // (Learn walk 2026-10-01: "transposed into the King's Indian Defense" and
  // then, at the departure, "The line was the English Opening: Anglo-Indian
  // Defense" — the move-order name the transposition had replaced). A name the
  // student has just heard is not repeated.
  // A generic family ("King's Pawn Game") still gives way to the real name.
  const spokenIsVariation = spokenName.includes(':');
  const line = det.name.startsWith(spokenName) || !spokenIsVariation ? det.name : spokenName;
  const lineTail = line === spokenName ? '' : ` The line was the ${spoken(line)}.`;
  // The book move and its job ride their own lane (`bookMove`, the "but"
  // beat), not this sentence: the name line names, the door orders the why.
  const why = departure.mover === studentColor ? departureAgainstPlan(departure, plan, studentColor) : null;
  const tail = why ?? '';
  return `${leftBookSentence(who, departure.san, departure.fen, 'theory')}${lineTail}${tail ? ` ${tail}` : ''}`;
}

/** "You left the book with the knight to f3." / "They left the book with …" —
 *  ONE wording, said by Learn's opening lane and the Openings Play rung. */
export function leftBookSentence(who: 'You' | 'They', san: string, fen: string, source: BookSource): string {
  // A course's own line (the Play rung) is "this line", never "the book".
  return `${who} left ${source === 'course' ? 'this line' : 'the book'} with ${sayMoveNoun(san, fen)}.`;
}

const PIECE_WORD: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king', p: 'pawn' };

/**
 * WHAT THE STUDENT'S DEPARTURE DOES TO THE LINE'S PLAN — read off the board,
 * never a guess. The plan is the break master games play in this line
 * (`mastersPlanRead`). A departing piece that lands in the break pawn's path
 * blocks it; otherwise the plan still stands and is said, so leaving the book
 * is never a bare fact. The book move and its job are the `bookMove` lane's;
 * what a costly departure allows is the verdict lane's (`errorWhy`).
 */
export function departureAgainstPlan(departure: BookDeparture, plan: MastersPlanRead | null, studentColor: 'w' | 'b'): string | null {
  const brk = plan ? (studentColor === 'w' ? plan.white : plan.black) : null;
  if (!brk) return null;
  const say = `${studentColor === 'b' ? '…' : ''}${brk.san}`;
  let after: Chess;
  let to: string;
  let piece: string;
  try {
    after = new Chess(departure.fen);
    const m = after.move(departure.san);
    to = m.to; piece = m.piece;
  } catch { return null; }
  // The break pawn must still be at home for the plan to be "this line's".
  const pawn = after.get(brk.from as never);
  if (!pawn || pawn.type !== 'p' || pawn.color !== studentColor) return null;
  // The squares the pawn must cross to reach its break: c7→c5 is c6 and c5.
  const file = brk.from[0];
  const fromRank = Number(brk.from[1]);
  const toRank = Number(brk.square[1]);
  const step = toRank > fromRank ? 1 : -1;
  const path: string[] = [];
  for (let r = fromRank + step; r !== toRank + step; r += step) path.push(`${file}${r}`);
  const inPath = piece !== 'p' && path.includes(to);
  if (inPath) {
    return `Your ${PIECE_WORD[piece] ?? 'piece'} on ${to} now stands in front of your ${file}-pawn, so ${say}, the break masters play in this line, cannot come while it stays there.`;
  }
  return `The plan is still ${say}, the break masters play in this line.`;
}

/** The same announcement read straight off the game's move history — the
 *  departure is computed here, so a surface composes ONE computer, not two
 *  (the surface-composition ceiling). */
export function openingAnnouncementForGame(
  det: DetectedName | null,
  history: readonly string[],
  spokenName: string | null,
  studentColor: 'w' | 'b',
  transposed = false,
): string | null {
  const dep = bookDeparture(history);
  // The line's master plan is read here, beside the name it belongs to — the
  // surface never composes it (surfaceComposition).
  const plan = det?.name ? planFor(det.name) : null;
  // A DEPARTURE IS NEWS ONLY WHEN IT JUST HAPPENED. Found late — a name the
  // detector sharpened forty moves in — it announced "You left the book with
  // the pawn to h5" at move 39 (run C walk 2026-09-30). Stale: say nothing.
  if (spokenName !== null && dep && history.length - dep.ply > 1) return null;
  const said = openingAnnouncement(det, dep, spokenName, studentColor, plan, transposed);
  if (said || !det || !spokenName || transposed || dep) return said;
  // A SIBLING VARIATION BY THE MOVE ORDER ITSELF (Danya gold 2026-12-06: "the
  // …Qd6 Scandinavian" was never named — "Mieses-Kotroc" → "Gubinsky-Melts"
  // share only the family, which the general rule reads as a transposition).
  // When the move just played is the last move of the new name's own book line,
  // the new variation is the move's news.
  const byOrder = (det as Partial<DetectedOpening>).plyCount;
  const family = det.name.split(':')[0].trim();
  if (byOrder !== history.length || spokenName.split(':')[0].trim() !== family || det.name.startsWith(spokenName)) return null;
  const tail = spoken(det.name).split(':').slice(1).join(':').split(',').map((x) => x.trim()).filter(Boolean);
  return tail.length ? `It's ${tailOfFamily(tail, family)}.` : null;
}

/** Warm the book read for the position now on the board — the surface calls
 *  this once per new position, so the announcement never waits on a fetch. */
export function warmOpeningBook(fen: string, surface: string): void {
  warmBookPosition(fen, surface);
}

/** Did THIS student move leave the book? The opening lane announces such a
 *  departure; a lane that would say it again reads this instead of the book. */
export function studentJustLeftBook(history: readonly string[], studentColor: 'w' | 'b'): boolean {
  const dep = bookDeparture(history);
  return !!dep && dep.mover === studentColor && history.length - dep.ply <= 1;
}

/** The name to announce for this board: the move-order match, or — when the
 *  board is a named DB position the move order never reached — that position's
 *  name, flagged as a transposition (`openingPositions`). */
/** Does a move list of this length reach `fen` from the start? The board's own
 *  counters (full move, side to move) give its ply from the opening position. */
export function historyLengthReachesBoard(fen: string, historyLength: number): boolean {
  const parts = fen.split(' ');
  const full = Number(parts[5]);
  if (!Number.isFinite(full) || full < 1) return true;
  return (full - 1) * 2 + (parts[1] === 'b' ? 1 : 0) === historyLength;
}

/** The moves replayed from the starting position reach `fen` (piece
 *  placement): only then does their order name the board's opening. */
export function historyReachesBoard(history: readonly string[], fen: string): boolean {
  try { const g = new Chess(); for (const x of history) g.move(x); return g.fen().split(' ')[0] === fen.split(' ')[0]; } catch { return false; }
}

export function openingNameForBoard(
  byOrder: DetectedOpening | null,
  fen: string,
  historyLength: number,
): { det: DetectedName | null; transposed: boolean } {
  // THE ORDER MUST BE THIS BOARD'S (mirror 6si #11): a move list that does not
  // start at the opening position (a board inside a line, handed only its last
  // move) is not the game's order, so naming by it called a move-9 board "the
  // Nimzo-Larsen Attack" off a lone b3. The fen's own move counter says how
  // many plies reach it; a list of another length names nothing by order, and
  // only the position itself may still be a book board.
  if (!historyLengthReachesBoard(fen, historyLength)) {
    const pos = transposedOpening(fen, historyLength, null);
    return { det: pos ? { name: pos } : null, transposed: false };
  }
  const t = transposedOpening(fen, historyLength, byOrder);
  if (t) return { det: { name: t }, transposed: true };
  return { det: byOrder, transposed: false };
}

/** Below this an opponent's sideline is fair — the announcement already named
 *  the usual move, and a verdict would be noise. */
const SIDELINE_FAIR_CP = 30;
/** From here their sideline is dubious, said as such. */
const SIDELINE_DUBIOUS_CP = 80;

/**
 * A VERDICT ON THEIR OPENING CHOICE (pass-2 walk 2026-09-30, his most frequent
 * missing idea: "…Bg4 is dubious", "c3 is already a mediocre move"). Only on
 * the move that just left the masters' book, only the opponent's, and only
 * with the engine's cost of it — the book says what is usual, the engine says
 * whether leaving it costs anything. A fair sideline says nothing.
 */
export function theirOpeningVerdict(
  history: readonly string[], studentColor: 'w' | 'b', cpLoss: number,
  /** The coach chose this move itself — a real slip (>= the mistake floor) is
   *  then the coach-verdict lane's, not this one's. */
  coachChose: boolean,
): string | null {
  if (coachChose && cpLoss >= MISTAKE_CP) return null;
  const dep = bookDeparture(history);
  if (!dep || dep.ply !== history.length || dep.mover === studentColor || !dep.mainSan) return null;
  if (cpLoss < SIDELINE_FAIR_CP) return null;
  const main = sayMoveNoun(dep.mainSan, dep.fen);
  if (cpLoss >= SIDELINE_DUBIOUS_CP) return `That is a dubious choice — ${main} is the move here, and this one costs them ${costWords(cpLoss)}.`;
  return `It is a weaker choice than ${main} — it costs them ${costWords(cpLoss)}.`;
}

/**
 * MAY LEARN SAY THIS OPENING'S NAME NOW? (lead 2026-10-20, Learn Scandinavian
 * walk: "This game is the Scandinavian Defense." to a student who had asked
 * for the Mieses-Kotroc.)
 *  - not the opening the student ASKED to play, nor its family — unless the
 *    moves transposed into it; a deeper name the moves reach is still news;
 *  - otherwise AT ONCE, the move it is known (David 2026-11-16: "It didn't
 *    state the opening name until move 3. The Karo can be identified right
 *    away"). The first name used to wait for its idea; an idea that names a
 *    move of the student's still to come waited past the opening's first moves
 *    and took the name with it. The idea rides with the name when it is
 *    ready, and on its own turn when it is not.
 */
export function learnNameMaySpeak(i: { name: string; asked: string | null; transposed: boolean }): boolean {
  return !(i.asked && !i.transposed && i.asked.startsWith(i.name));
}

