// exchangeLedger — WHO WON WHAT, across a projected line (unified-coach N7,
// David 2026-09-16: "Now is the time for it").
//
// The review speaks engine lines under headings like "Here's how you take
// advantage: …". The per-ply line renderer (deleted 2026-10-04) rendered each
// capture as a subjectless "winning the rook" — fine on a one-sided line,
// ambiguous the moment the line
// ALTERNATES, because half those captures belong to the opponent. At ply 29 of
// David's Alapin the spoken line reads "Kxd7, winning the knight … then Nxa8,
// winning the rook" under a heading promising the student an advantage; the
// rook is the student's, taken from them. The app's most engaged real user
// wrote exactly this in feedback: "I have a hard time understanding if they are
// talking about me or the opponent."
//
// This computes the NET of the sequence from the student's seat and says it in
// piece names — "you come out with two knights for the rook" — which is the
// sentence that settles the ambiguity AND carries the lesson (why an engine
// still calls that fork a mistake). Pure chess.js, no engine, no model (G0/G3).
import { lineShape, seatedLine, withArticle } from '../utils/andList';
import type { Proof } from './proof';
import { Chess, type Square } from 'chess.js';
import { legalSeeGain, legalSeeGainFor } from './positionReadingService';
import { materialBalance } from './pieceValues';

export type PieceLetter = 'p' | 'n' | 'b' | 'r' | 'q';

export interface ExchangeLedger {
  /** Enemy pieces the STUDENT captured, in capture order. */
  studentWon: PieceLetter[];
  /** The student's OWN pieces the opponent captured, in capture order. */
  opponentWon: PieceLetter[];
  /** Net material from the student's seat, in pawns (positive = student up). */
  netPawns: number;
  /** Pieces each side MADE by promotion and still has at the line's end — in
   *  `netPawns`, never in the captures, so a line that queens names the queen
   *  instead of a point count (prod Review 2026-11-06: "making a queen — they
   *  win 8 points of material"). */
  studentPromoted: PieceLetter[];
  opponentPromoted: PieceLetter[];
  /** True when BOTH sides captured — the case a subjectless line garbles. */
  isExchange: boolean;
  /** False when the line stops mid-trade: the side to move at its end can
   *  still take back on the last capture's square. A net read there is the
   *  middle of an exchange, not its result (walk 6, R7: "you come out behind,
   *  a pawn for a queen, but you're clearly better" — the queen was coming
   *  straight back). */
  settled: boolean;
}

const VALUE: Record<PieceLetter, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const NOUN: Record<PieceLetter, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const COUNT_WORD = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** One replay of a line, every prefix's ledger available without replaying
 *  again. `settled` (a static exchange read) is computed only when asked —
 *  it is the expensive part, and most prefixes are never cut at. */
interface LedgerWalk {
  /** Number of moves that replayed legally. */
  length: number;
  /** The ledger after the first `k` moves (1 ≤ k ≤ length); null if illegal. */
  at(k: number): ExchangeLedger | null;
}

function walkLedger(fenBefore: string, sans: readonly string[], studentColorWB: 'w' | 'b'): LedgerWalk | null {
  let chess: Chess;
  try { chess = new Chess(fenBefore); } catch { return null; }
  interface Step { studentWon: PieceLetter[]; opponentWon: PieceLetter[]; studentPromoted: PieceLetter[]; opponentPromoted: PieceLetter[]; net: number; lastCaptureSq: string | null; fen: string }
  const steps: Step[] = [];
  const studentWon: PieceLetter[] = [];
  const opponentWon: PieceLetter[] = [];
  let lastCaptureSq: string | null = null;
  // A PROMOTED piece was a pawn when the line began (walk oct3b, 15.dxc6:
  // "… bxa8=Q Rxa8" counted the new queen as a queen lost and never the
  // promotion, and the coach said "win a rook and a piece and a pawn" of a
  // line that wins a rook and a bishop). Captured, it costs a pawn; surviving,
  // it adds what it became minus that pawn.
  const promoted = new Set<string>();
  let illegal = false;
  for (const san of sans) {
    let mv;
    try { mv = chess.move(san); } catch { illegal = true; break; }
    if (!mv) { illegal = true; break; }
    // The last capture square is REMEMBERED across quiet moves: after exd5 Nf6
    // the pawn on d5 can still be taken back, and forgetting the square the
    // moment a quiet move was played is how "exd5 Nf6" read as a won pawn.
    if (mv.captured) lastCaptureSq = mv.to;
    const wasPromoted = promoted.has(mv.to);
    if (promoted.has(mv.from)) { promoted.delete(mv.from); promoted.add(mv.to); } else if (wasPromoted) promoted.delete(mv.to);
    if (mv.promotion) promoted.add(mv.to);
    if (mv.captured && mv.captured !== 'k') {
      const piece: PieceLetter = wasPromoted ? 'p' : mv.captured as PieceLetter;
      if (mv.color === studentColorWB) studentWon.push(piece);
      else opponentWon.push(piece);
    }
    let promotionNet = 0;
    const studentPromoted: PieceLetter[] = [];
    const opponentPromoted: PieceLetter[] = [];
    for (const sq of promoted) {
      const pc = chess.get(sq as Square);
      if (!pc || pc.type === 'k') continue;
      promotionNet += (pc.color === studentColorWB ? 1 : -1) * (VALUE[pc.type as PieceLetter] - 1);
      (pc.color === studentColorWB ? studentPromoted : opponentPromoted).push(pc.type as PieceLetter);
    }
    steps.push({
      studentWon: [...studentWon], opponentWon: [...opponentWon], studentPromoted, opponentPromoted,
      net: sum(studentWon) - sum(opponentWon) + promotionNet, lastCaptureSq, fen: chess.fen(),
    });
  }
  const cache = new Map<number, ExchangeLedger>();
  return {
    length: illegal ? -1 : steps.length,
    at(k: number): ExchangeLedger | null {
      if (k < 1 || k > steps.length) return null;
      const hit = cache.get(k);
      if (hit) return hit;
      const st = steps[k - 1];
      let settledCache: boolean | null = null;
      const ledger: ExchangeLedger = {
        studentWon: st.studentWon,
        opponentWon: st.opponentWon,
        studentPromoted: st.studentPromoted,
        opponentPromoted: st.opponentPromoted,
        netPawns: st.net,
        isExchange: st.studentWon.length > 0 && st.opponentWon.length > 0,
        // Settled = the side that lost that square cannot profitably win it
        // back, WHOEVER is to move (a take-back next move is still a take-back).
        // Pin-aware. Read lazily: it is the expensive part.
        get settled(): boolean {
          if (settledCache !== null) return settledCache;
          let occ: ReturnType<Chess['get']> | null = null;
          try { occ = st.lastCaptureSq ? new Chess(st.fen).get(st.lastCaptureSq as Square) : null; } catch { occ = null; }
          // A KING on the square ends the exchange: it cannot be taken back
          // (walk 900: …Kxg2 Qh2+ read as an unsettled trade on g2).
          settledCache = st.lastCaptureSq === null || !occ || occ.type === 'k'
            || legalSeeGainFor(st.fen, st.lastCaptureSq as Square, occ.color === 'w' ? 'b' : 'w') <= 0;
          return settledCache;
        },
      };
      cache.set(k, ledger);
      return ledger;
    },
  };
}

const sum = (xs: readonly PieceLetter[]): number => xs.reduce((a, p) => a + VALUE[p], 0);

/** Walk a line of SANs from `fenBefore` and record every capture by side. */
export function computeExchangeLedger(
  fenBefore: string,
  sans: readonly string[],
  studentColorWB: 'w' | 'b',
): ExchangeLedger | null {
  const w = walkLedger(fenBefore, sans, studentColorWB);
  if (!w || w.length < 0) return null;
  if (sans.length === 0) {
    return { settled: true, studentWon: [], opponentWon: [], studentPromoted: [], opponentPromoted: [], netPawns: 0, isExchange: false };
  }
  return w.at(sans.length);
}

/** THE WORTH OF CAPTURED UNITS, summed in the one place a capture sum lives
 *  (oneLineReader gate): pawns 1, minors 3, rook 5, queen 9; a king or an
 *  unknown letter counts nothing. A caller that walks a line collects what
 *  was taken and asks here, never adds piece values itself. */
export function capturedWorth(pieces: readonly string[]): number {
  return pieces.reduce((n, p) => n + (VALUE[p as PieceLetter] ?? 0), 0);
}

/** "two knights", "a rook and a pawn" — grouped by piece so the ledger reads
 *  the way a coach says it, never as a point total. */
function nameSide(pieces: readonly PieceLetter[]): string {
  const order: PieceLetter[] = ['q', 'r', 'b', 'n', 'p'];
  const counts = new Map<PieceLetter, number>();
  for (const p of pieces) counts.set(p, (counts.get(p) ?? 0) + 1);
  const parts = order
    .filter((p) => counts.has(p))
    .map((p) => {
      const n = counts.get(p) ?? 0;
      const word = COUNT_WORD[n] ?? String(n);
      return n === 1 ? withArticle(NOUN[p]) : `${word} ${NOUN[p]}s`;
    });
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * THE ONE LEDGER NAMER (narration unification step 4): what changed hands,
 * like-for-like trades cancelled, said in pieces — "a knight", "the exchange",
 * "a bishop for two pawns". Null when nothing is left after the cancelling
 * (an even trade) or only `gave` is left (nothing was won). Board-counted
 * leads use `boardEdgeWords`; a ledger is named here, never by a point total.
 */
export function netPieceWords(took: readonly string[], gave: readonly string[]): string | null {
  const g = [...took] as PieceLetter[]; const l = [...gave] as PieceLetter[];
  for (let i = g.length - 1; i >= 0; i -= 1) { const j = l.indexOf(g[i]); if (j >= 0) { g.splice(i, 1); l.splice(j, 1); } }
  if (g.length === 0) return null;
  if (l.length === 0) return nameSide(g);
  const minor = (x: PieceLetter): boolean => x === 'n' || x === 'b';
  if (g.length === 1 && g[0] === 'r' && l.length === 1 && minor(l[0])) return 'the exchange';
  return `${nameSide(g)} for ${nameSide(l)}`;
}

/** THE LEAD A SIDE HOLDS ON A BOARD, by piece, said to follow "up" ("you are
 *  still ___ up"): like for like and bishop for knight cancel first, then the
 *  extra pieces are named ("three pawns", "a bishop and a pawn"), a rook for a
 *  minor is "the exchange" ("the exchange and three pawns"). A mix that is not
 *  plainly extra (a piece for two pawns) is said in pawns' worth. Never a
 *  point total turned into a piece name: three points may be three pawns
 *  (mirror 1671V8LrEwk, "still a piece up" when three pawns up). */
export function leadUpWords(fen: string, side: 'w' | 'b'): string | null {
  const g: PieceLetter[] = []; const l: PieceLetter[] = [];
  const board = fen.split(' ')[0];
  const mine: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const theirs: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  for (const ch of board) {
    const t = ch.toLowerCase();
    if (!(t in mine)) continue;
    const white = ch !== t;
    ((white === (side === 'w')) ? mine : theirs)[t] += 1;
  }
  for (const t of ['q', 'r', 'b', 'n', 'p'] as PieceLetter[]) {
    const d = mine[t] - theirs[t];
    for (let i = 0; i < Math.abs(d); i += 1) (d > 0 ? g : l).push(t);
  }
  const minor = (x: PieceLetter): boolean => x === 'n' || x === 'b';
  // a bishop for a knight is no material
  for (let i = g.length - 1; i >= 0; i -= 1) {
    if (!minor(g[i])) continue;
    const j = l.findIndex(minor);
    if (j >= 0) { g.splice(i, 1); l.splice(j, 1); }
  }
  if (g.length === 0) return null;
  if (l.length === 0) return nameSide(g);
  const ri = g.indexOf('r');
  if (l.length === 1 && minor(l[0]) && ri >= 0) {
    const rest = g.filter((_, i) => i !== ri);
    return rest.length === 0 ? 'the exchange' : `the exchange and ${nameSide(rest)}`;
  }
  const V: Record<PieceLetter, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 } as Record<PieceLetter, number>;
  const pts = g.reduce((a, x) => a + V[x], 0) - l.reduce((a, x) => a + V[x], 0);
  if (pts <= 0) return null;
  return pts === 1 ? "a pawn's worth" : `${pts} pawns' worth`;
}

/** What a side gains, by piece: its net captures and the pieces it made by
 *  promotion ("a rook, and a new queen" / "a new queen"). Null when there is
 *  nothing to name. */
export function gainWords(took: readonly string[], gave: readonly string[], promoted: readonly PieceLetter[]): string | null {
  const caps = netPieceWords(took, gave);
  if (promoted.length === 0) return caps;
  // A pawn made into a queen is "a new queen"; made into anything else it is
  // said as the promotion it was — "a new rook" read as if a rook were won
  // (learn-mistakes-only bug 10, "That wins a new rook … h8=R").
  const queens = promoted.filter((x) => x === 'q');
  const under = promoted.filter((x) => x !== 'q');
  const parts: string[] = [];
  if (queens.length > 0) parts.push(nameSide(queens).replace(/^(a|an|two|three|four) /, (m) => (m === 'a ' || m === 'an ' ? 'a new ' : `${m}new `)));
  for (const x of under) parts.push(`a pawn promoted to ${nameSide([x])}`);
  const made = parts.join(' and ');
  return caps ? `${caps}, and ${made}` : made;
}

/** WHAT A LINE NETS IN MATERIAL, by piece: a bishop for a knight is no
 *  material, so the minors cancel before naming (Bxf6 …exf6 cxd5 wins "a
 *  pawn", never "a knight and a pawn"). The threat and gambit readers say
 *  what is won or given through this one wording. */
export function materialGainWords(ledger: ExchangeLedger): string | null {
  const took = [...ledger.studentWon];
  const gave = [...ledger.opponentWon];
  for (const [a, b] of [['n', 'b'], ['b', 'n']] as const) {
    while (took.includes(a) && gave.includes(b)) { took.splice(took.indexOf(a), 1); gave.splice(gave.indexOf(b), 1); }
  }
  return gainWords(took, gave, ledger.studentPromoted);
}

/** The pieces made by promotion in these moves (SAN: "a1=Q" makes a queen). */
export function promotedIn(sans: readonly string[]): PieceLetter[] {
  const out: PieceLetter[] = [];
  for (const san of sans) {
    const m = /=([QRBN])/.exec(san);
    if (m) out.push(m[1].toLowerCase() as PieceLetter);
  }
  return out;
}

/**
 * WHAT A LINE WINS, SAID AFTER THE LINE — the gain its spoken moves have not
 * already named. A promotion is SAID "a1, making a queen" (`spokenWords`), so
 * a result after that line naming the new queen again says one gain twice
 * (prod Review 2026-11-06: "they play a2, you answer Kh2 and they play a1,
 * making a queen — they win a new queen"). `said` is the winner's promotions
 * among the moves the sentence says. `left: false` when the line's own words
 * named the whole gain (nothing is left to say after it); otherwise the words,
 * or null when there is nothing to name, exactly as `gainWords`.
 */
export function gainAfterLine(
  took: readonly string[], gave: readonly string[], promoted: readonly PieceLetter[], said: readonly PieceLetter[],
): { left: false } | { left: true; words: string | null } {
  const rest = [...promoted];
  for (const p of said) { const i = rest.indexOf(p); if (i >= 0) rest.splice(i, 1); }
  const words = gainWords(took, gave, rest);
  if (!words && rest.length < promoted.length) return { left: false };
  return { left: true, words };
}

/**
 * The net of the sequence, from the student's seat — or NULL when saying it
 * would only restate what the line already showed (Narration Voice Rule 3):
 *  - nothing was captured;
 *  - only ONE side captured (the line's own "winning the knight" already says
 *    it, and there is nothing to confuse it with);
 *  - the trade is materially even AND piece-for-piece identical (a plain
 *    recapture the student watched happen).
 */
export function describeExchange(ledger: ExchangeLedger | null): string | null {
  if (!ledger || !ledger.isExchange || !ledger.settled) return null;
  if (ledger.studentWon.length === 0 || ledger.opponentWon.length === 0) return null;
  // Like pieces that changed hands both ways cancel: a queen for a queen and a
  // rook for a rook inside a sacrifice are not part of what it won (hard tier
  // 2026-10-10: "a queen, a rook, a knight and a pawn for a queen, a rook and
  // a bishop" is a knight and a pawn for the bishop).
  const g = [...ledger.studentWon] as PieceLetter[]; const l = [...ledger.opponentWon] as PieceLetter[];
  for (let i = g.length - 1; i >= 0; i -= 1) { const j = l.indexOf(g[i]); if (j >= 0) { g.splice(i, 1); l.splice(j, 1); } }
  if (g.length === 0 && l.length === 0) return null; // a plain recapture
  const mine = nameSide(g);
  const theirs = nameSide(l);
  // No embedded dash: the caller joins, and two em-dashes in one sentence read
  // as a stutter when the terminal verdict follows.
  // THE TRADE, NEVER A STANDING (OS-11 g1 21.Rg5: "you come out ahead on
  // material, winning a rook for a knight" with White still a pawn down and
  // lost). The ledger counts what changed hands in the line — what the student
  // stood at before it is not in it — so it says the trade as a verb, never
  // "ahead" or "behind" overall.
  if (!theirs) return `you win ${mine}`;
  if (!mine) return `they win ${theirs}`;
  if (ledger.netPawns === 0) return `that trade is even, ${mine} for ${theirs}`;
  // WHO GETS WHAT, said as a verb (prod walk 2026-10-18: "you come out behind
  // on material, a bishop and a pawn for a queen and a knight" left the
  // student to work out which side lost the queen).
  return ledger.netPawns > 0
    ? `you win ${mine} for ${theirs}`
    : `you give up ${theirs} for ${mine}`;
}

/** Whether the exchange in `sans` is FINISHED after its first `k` moves — the
 *  one rule for "where does a line's trade end". Inside the line the engine's
 *  choice decides: finished when the next move does not take back on the last
 *  capture square. A static count stops one ply early on an EVEN recapture
 *  (Qxd4 Qxd4 Nxd4 read as "you win the pawn" after Qxd4; …Bxc3+ Bxc3 …Qxc3+
 *  cut after …Bxc3+) and runs on where the engine declines a take-back the
 *  count likes (…dxc5 dxc5, then Nf8, not Qxc5). Where the line ENDS, the
 *  count (`settled`) is all there is. */
function finishedAt(sans: readonly string[], k: number, ledger: ExchangeLedger): boolean {
  if (k >= sans.length) return ledger.settled;
  const sq = (san: string): string | undefined => /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(san)?.[1];
  let last: string | undefined;
  for (let i = 0; i < k; i += 1) if (/x/.test(sans[i])) last = sq(sans[i]);
  const next = sans[k];
  return !(last !== undefined && /x/.test(next) && sq(next) === last);
}

/** THE MATERIAL A LINE SETTLES ON, from `seatWB`'s side, in pawns: the ledger
 *  at the LAST point the line's trades are finished. Two lines compared by a
 *  raw count at a fixed ply read a trade as a win whenever that ply landed on
 *  the capture and the take-back came one move later (moveComparison counted
 *  eight plies in and said "it comes out N better on material" — review walk
 *  oct3b). 0 for a line with no capture; null when the line never finishes
 *  one, so no material may be claimed from it. */
export function settledNetForLine(
  fenBefore: string,
  sans: readonly string[],
  seatWB: 'w' | 'b',
): number | null {
  if (sans.length === 0) return 0;
  const w = walkLedger(fenBefore, sans, seatWB);
  if (!w) return null;
  const line = sans.slice(0, w.length);
  for (let k = line.length; k >= 1; k -= 1) {
    const ledger = w.at(k);
    if (ledger && finishedAt(line, k, ledger)) return ledger.netPawns;
  }
  return null;
}

/** How far down the line that follows a capture its gain must still stand:
 *  three moves a side. "bxc4 wins a pawn, and nothing can take back" with
 *  Bxc4 three moves later in the lesson's own line is the gambit pawn on
 *  loan, not a pawn won (task 172). */
export const GAIN_HOLDS_PLIES = 6;

/**
 * DOES WHAT A CAPTURE NETS STILL STAND IN THE LINES THAT FOLLOW IT? `gain` is
 * what the capture nets on its own square (`material.exchangeEnd`); `follow`
 * is every line the surface knows comes next (the engine's line after the
 * move, the taught line), each SAN, the reply first. True when none is known
 * (`[]`) — then the board is all there is. False when a line's own settled
 * count gives the material back: …dxe4 "wins a knight, and nothing can take
 * back" while Nxc6 takes a knight on the very next move; Nxe5 "wins a pawn"
 * while …d6 and …Nxe4 win it straight back (task 172, the reply tree and the
 * move's job).
 */
export type FollowLines = ReadonlyArray<readonly string[]>;
export const NO_FOLLOW: FollowLines = [];
export function gainHoldsInLine(fenBefore: string, san: string, follow: FollowLines, mover: 'w' | 'b', gain: number): boolean {
  return follow.every((line) => {
    if (line.length === 0) return true;
    // A LINE THAT MATES THE MOVER takes every gain with it (fix 1,
    // 2026-11-13: the Stafford's Bxd8 "wins a queen for a bishop" with
    // …Bxf2+ Ke2 Bg4# the engine's own line): material is counted only on a
    // board the game goes on from.
    if (matesMover(fenBefore, [san, ...line], mover)) return false;
    const net = settledNetForLine(fenBefore, [san, ...line.slice(0, GAIN_HOLDS_PLIES)], mover);
    return net !== null && net >= gain;
  });
}

/** Does the line (SAN or UCI, from `fenBefore`) end with `mover` checkmated? */
function matesMover(fenBefore: string, line: readonly string[], mover: 'w' | 'b'): boolean {
  try {
    const c = new Chess(fenBefore);
    for (const mv of line) {
      const m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv) ? c.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] }) : c.move(mv.replace(/^…/, ''));
      if (!m) return false;
      if (c.isCheckmate()) return c.turn() === mover;
    }
  } catch { return false; }
  return false;
}

/** How far `seatWB` is BEHIND in material on `fen`, in pawns (0 when level or
 *  ahead) — the standing a line's result is said against. */
export function materialDeficit(fen: string, seatWB: 'w' | 'b'): number {
  const lead = (seatWB === 'w' ? 1 : -1) * materialBalance(fen);
  return lead < 0 ? -lead : 0;
}

/**
 * The exchange a capture STARTS, read off the engine's line: the ledger at the
 * first point the trade is finished (no profitable take-back on the last
 * capture square). Null when the line never finishes it — then the trade has
 * no result yet and nothing may be claimed. When the line's first move takes
 * back on the square `prior` captured on, the ledger starts before `prior`, so
 * the two halves of one trade are counted together (review walk 2026-10-02,
 * "their queen for your pawn" of Qxd4 Qxd4 Nxd4).
 */
export function settledExchange(
  fenBefore: string,
  sans: readonly string[],
  studentColorWB: 'w' | 'b',
  prior: { fenBefore: string; san: string } | null,
): ExchangeLedger | null {
  const sq = (san: string): string | undefined => /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(san)?.[1];
  const recapture = prior && sans.length > 0 && /x/.test(prior.san) && /x/.test(sans[0]) && sq(sans[0]) === sq(prior.san);
  const start = recapture && prior ? prior.fenBefore : fenBefore;
  const line = recapture && prior ? [prior.san, ...sans] : [...sans];
  const first = recapture ? 2 : 1;
  const w = walkLedger(start, line, studentColorWB);
  if (!w || w.length < 0) return null;
  for (let k = first; k <= line.length; k += 1) {
    const ledger = w.at(k);
    if (!ledger) return null;
    if (finishedAt(line, k, ledger)) return ledger;
  }
  return null;
}

/**
 * THE LINE AS PROOF (WO-LAYERS-01, from 424 narrated moves of Naroditsky: a
 * line is played only to prove ONE claim — "Qxd4, Qxd4, and the knight forks on
 * c2, winning a piece" — two to four plies that END ON THE RESULT, with no
 * adjective per move). Ours spoke all six plies with a description on each
 * ("the bishop trains on their rook on a8 — pressure they have to answer…"),
 * 120–300 words a move.
 *
 * The shortest prefix of a projected line that already reaches the line's
 * FINAL result:
 *  - the whole line mates → the whole line (mate is the point), or
 *  - the whole line ends on a FINISHED trade (no take-back on the last capture
 *    square) with a net gain → the first point that net is reached and settled.
 * Null when the line settles no material point — the line proves no material point,
 * and the caller says the verdict instead of reciting it. The cut is decided by
 * the claim, never by a count (G4.5: a cap stops after N regardless of worth).
 */
export interface LineProof {
  /** Plies of the line that prove the point — counted in `sans`. */
  plies: number;
  /** The line the proof ran on: the given line, plus any forced recapture it
   *  stopped one move short of. Show `sans.slice(0, plies)`. */
  sans: string[];
  mate: boolean;
  ledger: ExchangeLedger | null;
}

export function proofCut(
  fenBefore: string,
  sans: readonly string[],
  studentColorWB: 'w' | 'b',
  /** The move that led to `fenBefore`. When the line opens by taking back on
   *  the square that move captured on, the ledger starts BEFORE it, so a
   *  recapture is the other half of a trade, never a win (review walk
   *  2026-10-02: "Why gxf6 was better — the line runs gxf6 — you win a
   *  knight" after Nxf6+). Optional: a line from a quiet board has none. */
  prior?: { fenBefore: string; san: string } | null,
  /** The line's OWN moves after `sans`, when `sans` is a cut of a longer line
   *  (the heard horizon, a gift). The recapture the cut is played out with is
   *  then the move the line itself plays there, never one it did not (pass-3
   *  false facts: "Qxd4? Then …Nxd4" where the line goes …f6, since …Nxd4
   *  walks into Nf6+ and Bh6 mate). Absent: the line ended there. */
  continuation?: readonly string[],
): LineProof | null {
  if (prior && sans.length > 0 && /x/.test(prior.san)) {
    const sq = (san: string): string | undefined => /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(san)?.[1];
    if (/x/.test(sans[0]) && sq(sans[0]) === sq(prior.san)) {
      const p = proofCut(prior.fenBefore, [prior.san, ...sans], studentColorWB, null, continuation);
      if (!p) return null;
      return { ...p, plies: Math.max(1, p.plies - 1), sans: p.sans.slice(1) };
    }
  }
  // The claim is what the WHOLE line ends on — mate, or its settled net. A
  // pawn grabbed on the way to a mate is not the point, so the cut is the
  // shortest prefix that already reaches the line's FINAL result.
  let chess: Chess;
  try { chess = new Chess(fenBefore); } catch { return null; }
  for (const san of sans) {
    try { if (!chess.move(san)) return null; } catch { return null; }
  }
  // A LINE CUT ONE MOVE SHORT OF A FORCED RECAPTURE is played out: when the
  // side to move can profitably take back on the last capture square, that is
  // what happens next (the cheapest legal capture, the one material computer's
  // exchange). When the side that could take back is NOT on move, nothing is
  // forced and the line proves nothing (3.Nxe5 d6: Nf3 and …Nxe4 later).
  const line = [...sans];
  for (let guard = 0; guard < 8; guard += 1) {
    const last = [...line].reverse().find((x) => /x/.test(x));
    const sq = last ? /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(last)?.[1] : undefined;
    if (!sq) break;
    const occ = chess.get(sq as Square);
    const mover = chess.turn();
    if (!occ || occ.color === mover || legalSeeGainFor(chess.fen(), sq as Square, mover) <= 0) break;
    // A cut of a longer line takes back only the way the line itself does.
    if (continuation) {
      const own = continuation[line.length - sans.length];
      if (!own) break;
      let m;
      try { m = chess.move(own); } catch { break; }
      if (!m.captured || m.to !== sq) { chess.undo(); break; }
      line.push(m.san);
      continue;
    }
    const caps = chess.moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
    if (!caps.length) break;
    caps.sort((x, y) => (VALUE[x.piece as PieceLetter] ?? 100) - (VALUE[y.piece as PieceLetter] ?? 100));
    try { chess.move(caps[0]); } catch { break; }
    line.push(caps[0].san);
  }
  if (chess.isCheckmate()) return { plies: line.length, mate: true, ledger: null, sans: line };
  // The line's result is where it ENDS, and only if it ends finished. A line
  // cut off mid-fight proves nothing: from the board alone the count cannot
  // tell "the attacked piece steps away" (17.Bxd4 … Qe3) from "the material
  // comes back" (3.Nxe5 d6 — then Nf3 Nxe4). Silence beats a wrong guess.
  const end = line.length;
  const walk = walkLedger(fenBefore, line, studentColorWB);
  if (!walk || walk.length < 0) return null;
  const full = walk.at(end);
  if (!full || !full.settled) return null;
  if (full.netPawns === 0) return null;
  // MATERIAL THE LOSER GAVE AWAY IS NOT MATERIAL WON (clean-pass walk
  // 2026-10-03, G1 ply 29: "Ba2 let them win a pawn — …Nge7 Be3 …Qb7 axb4
  // …Qxb4 c4 …dxc4, they come out a pawn up". c4 was White's own pawn sac,
  // followed by Qd6; the engine chose to give it). A unit the losing side
  // walks from an unattacked square onto one where it is taken, by a quiet
  // move later in the line, is a sacrifice — the line proves only what
  // happened BEFORE it. The first move is exempt: it is the move being judged,
  // and stepping into a capture is exactly what that move can cost.
  const loser: 'w' | 'b' = full.netPawns > 0 ? (studentColorWB === 'w' ? 'b' : 'w') : studentColorWB;
  const gift = lineGiftIndex(fenBefore, sans, loser);
  if (gift > 0) return proofCut(fenBefore, sans.slice(0, gift), studentColorWB, null, [...sans.slice(gift), ...(continuation ?? [])]);
  // The PROOF is the shortest prefix that reaches that result where the count
  // ALSO agrees nothing can be taken back — so exd5 is proved through c4, the
  // move that holds the pawn, not stopped at exd5 (the engine merely did not
  // take back yet). Where no such point exists, the engine's own stop.
  let engineCut: { plies: number; ledger: ExchangeLedger } | null = null;
  for (let k = 1; k <= end; k += 1) {
    const ledger = walk.at(k);
    if (!ledger || ledger.netPawns !== full.netPawns || !finishedAt(line, k, ledger)) continue;
    if (ledger.settled) return { plies: k, mate: false, ledger, sans: line };
    engineCut ??= { plies: k, ledger };
  }
  return engineCut ? { ...engineCut, mate: false, sans: line } : { plies: end, mate: false, ledger: full, sans: line };
}

/** The index of the move where `giver` hands material over in this line, or
 *  -1: a quiet move (after the first) from a square where the other side could
 *  not win the unit, onto one where it could, which the other side then takes
 *  at once and the giver does not take back. That is a sacrifice the engine
 *  chose, not material the line forced. A trapped piece was already lost where
 *  it stood; an exchange arrives by capturing; a pawn left behind later was
 *  safe when it moved — none of those is a gift. */
export function lineGiftIndex(fenBefore: string, sans: readonly string[], giver: 'w' | 'b'): number {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return -1; }
  const taker: 'w' | 'b' = giver === 'w' ? 'b' : 'w';
  const moves = [];
  for (const san of sans) {
    try { const m = c.move(san); if (!m) break; moves.push(m); } catch { break; }
  }
  for (let i = 1; i < moves.length; i += 1) {
    const m = moves[i];
    if (m.color !== giver || m.san.startsWith('O-O')) continue;
    // A LOSING CAPTURE is a gift too (clean-pass re-walk 2026-10-04, G1
    // 26.Rac1: "That let them win a piece for two pawns, starting with h6" —
    // the line was …h6 Bxd5 exd5 Qxd5, White's own bishop for two pawns at
    // +6.7). Worth less than the exchange it starts costs the giver.
    // Not when the capture answers a check (…Nxf5 after f5+ — forced), nor
    // when the capturing piece was already lost where it stood (a desperado
    // spends a piece that was gone anyway).
    if (m.captured) {
      const SEE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
      const forced = new Chess(m.before).inCheck() || legalSeeGainFor(m.before, m.from, taker) > 0;
      if (!forced && (SEE_VAL[m.captured] ?? 0) - legalSeeGain(m.after, m.to) < 0) return i;
      continue;
    }
    if (i + 1 >= moves.length) continue;
    const take = moves[i + 1];
    if (!take.captured || take.to !== m.to) continue;
    const back = moves[i + 2];
    if (back && back.captured && back.to === m.to) continue;
    if (legalSeeGainFor(m.before, m.from, taker) > 0) continue;
    if (legalSeeGainFor(m.after, m.to, taker) <= 0) continue;
    return i;
  }
  return -1;
}

/** The result a proof line ends on, from the student's seat, in piece names:
 *  "you win a knight", "they win a rook", or the two-sided trade sentence. */
export function describeProofResult(
  ledger: ExchangeLedger,
  /** REQUIRED: the board the line started from and the student's colour, or
   *  null where the caller has neither. A side that was BEHIND by at least
   *  what the line wins it only gets material back, and that is what is said
   *  (task 172: "After Nxe4, they play …Nxe4 and you answer Qxe4 — you win a
   *  pawn", one move after …dxe4 took that pawn; "…you play Bxc4 — you win a
   *  pawn" of the Queen's Gambit pawn; "…Ngxe5 — you win a pawn" of the
   *  Albin's). The ledger counts what changes hands IN the line; what the side
   *  stood at before it is the board's. */
  start: { fen: string; student: 'w' | 'b' } | null,
): string {
  // A PAWN THAT QUEENS IS THE RESULT (Danya, pawn endgames a practical guide
  // #2: "e4? Then they play g2, you answer exd5 and they play g1=Q — you win a
  // pawn"). The captures said a pawn won; the line ends with their new queen.
  // One side promoting and coming out ahead is that side queening, whatever
  // pawns changed hands on the way.
  const sp = ledger.studentPromoted; const op = ledger.opponentPromoted;
  const promotes = (ps: readonly PieceLetter[]): string => (ps.includes('q') ? 'queen' : 'promote');
  if (op.length > 0 && sp.length === 0 && ledger.netPawns < 0) return `they ${promotes(op)} first`;
  if (sp.length > 0 && op.length === 0 && ledger.netPawns > 0) return `you ${promotes(sp)} first`;
  // A PROMOTED PIECE IS MATERIAL TOO (Danya narration test 2026-11-19, a
  // guide to underpromotion #2: "Rd8? Then they answer Rxd3 and you play f8=B
  // — they win a bishop", when the pawn came back a bishop and the line ends
  // a pawn down). With a promotion in the line, the captures alone miscount:
  // the net is said.
  if ((sp.length > 0 || op.length > 0) && ledger.netPawns !== 0) {
    const n = Math.abs(ledger.netPawns);
    return `${ledger.netPawns > 0 ? 'you' : 'they'} come out ${n === 1 ? 'a pawn' : `${COUNT_WORD[n] ?? n} pawns`} up`;
  }
  const two = describeExchange(ledger);
  // A like-for-like trade that leaves one side a clean gain is that gain.
  const g = [...ledger.studentWon]; const l = [...ledger.opponentWon];
  for (let i = g.length - 1; i >= 0; i -= 1) { const j = l.indexOf(g[i]); if (j >= 0) { g.splice(i, 1); l.splice(j, 1); } }
  const back = (winner: 'w' | 'b', won: readonly PieceLetter[]): boolean => !!start && won.length > 0 && materialDeficit(start.fen, winner) >= sum(won);
  // Said as a count, like every gain after a line ("a pawn back"; "the pawn"
  // would be the capture said again — `captureSaidOnce.gate`).
  if (start && l.length === 0 && g.length > 0 && back(start.student, g)) return `you win ${nameSide(g)} back`;
  if (start && g.length === 0 && l.length > 0 && back(start.student === 'w' ? 'b' : 'w', l)) return `they win ${nameSide(l)} back`;
  if (two) return two;
  if (ledger.studentWon.length > 0 && ledger.opponentWon.length === 0) return `you win ${nameSide(ledger.studentWon)}`;
  if (ledger.opponentWon.length > 0 && ledger.studentWon.length === 0) return `they win ${nameSide(ledger.opponentWon)}`;
  return ledger.netPawns > 0 ? 'you win material' : 'you lose material';
}

/**
 * HOW DEEP A HEARD PROOF MAY RUN. NOT A NARRATION CAP (David 2026-11-15: "I
 * want full depth narration"): a FORCED line runs to its end, however long, and
 * the line itself is named by `lineTrust`, never by this. What this bounds is
 * only the CLAIM a quiet line makes — what it settles by `QUIET_PROOF_PLIES`
 * is said as a true lower bound, never a guess about its quiet tail. A FORCED
 * line proves to a listener: every move a check, a capture
 * or the answer to a check is how a strong player calculates, and it is
 * followable to its end (hard tier 2026-10-10: "what do I get for Bd5+?" — the
 * bishop comes back on ply 9, Bd5+ cxd5 Qxd5+ Ne4 Rxh1 Kxh1 Qxe4+ Qxe4 fxe4,
 * and the 7-ply cut left the sacrifice with no outcome). The horizon is the
 * longer of the two: the quiet window, or the line's forced prefix.
 */
export const QUIET_PROOF_PLIES = 7;

export function heardHorizon(fen: string, sans: readonly string[]): number {
  let forced = 0;
  try {
    const c = new Chess(fen);
    for (const san of sans) {
      const inCheck = c.inCheck();
      const m = c.move(san);
      if (!(inCheck || m.captured || /[+#]/.test(m.san))) break;
      forced += 1;
    }
  } catch { /* the playable prefix is what we have */ }
  return Math.max(QUIET_PROOF_PLIES, forced);
}

/**
 * THE PROOF A LISTENER CAN HEAR. `proofCut` claims what the WHOLE line ends
 * on; when that lies past the heard horizon, the line is counted only as far
 * as a listener can follow, and what is settled there is the claim — a true
 * lower bound, never a guess about the tail (hard tier 2026-10-10: Bd5+ wins
 * its bishop back by ply 9 and the d4 pawn on ply 13; the answer says the
 * first, which a student can see, instead of nothing).
 */
export function heardProofCut(
  fen: string,
  sans: readonly string[],
  studentColorWB: 'w' | 'b',
  prior?: { fenBefore: string; san: string } | null,
): LineProof | null {
  const whole = proofCut(fen, sans, studentColorWB, prior);
  if (!whole) return null;
  const horizon = heardHorizon(fen, whole.sans);
  if (whole.plies <= horizon) return whole;
  if (whole.mate) return null;
  const near = proofCut(fen, sans.slice(0, horizon), studentColorWB, prior, sans.slice(horizon));
  if (!near || near.plies > horizon || near.mate || !near.ledger?.settled) return null;
  return near;
}

/** A loss cut, said: the line to where it proves, and what it costs. */
function lossProofOf(fen: string, cut: LineProof, lossSeat: 'w' | 'b'): Proof {
  const line = { fen, sans: cut.sans.slice(0, cut.plies) };
  return heardProof(line, cut.mate ? "and it's mate" : describeProofResult(cut.ledger as ExchangeLedger, { fen, student: lossSeat }));
}

/** A line cut to the point it PROVES AGAINST the side that starts it — mate
 *  of that side, or a settled material loss for it inside the heard horizon.
 *  Null when the line proves nothing against it (then no reason may be
 *  invented). The moves are kept beside the words, so a surface that SAYS the
 *  line can also play it (WO-CHAT-01: "show me" found nothing when only the
 *  words were kept). */
function moverLossCut(fen: string, uci: readonly string[], moverWB: 'w' | 'b'): LineProof | null {
  const sans: string[] = [];
  try {
    const c = new Chess(fen);
    for (const u of uci) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined }).san);
  } catch { /* the playable prefix is what we have */ }
  if (sans.length === 0) return null;
  const proof = heardProofCut(fen, sans, moverWB);
  if (!proof) return null;
  // A PROOF IS HEARD, SO IT HAS A HORIZON. "Qd2? Then e4, Ne5, Nxe5, dxe5,
  // O-O, Qf4, Ng6, Qg3, h5, Be2, h4, Qe3 and Nxe5" (hand walk 2340, 13 plies)
  // proves nothing to a listener. Past the horizon the line is not a reason,
  // and a move without a reason is not ruled out loud.
  // The line starts with the mover's move, so a mate of the MOVER ends on an
  // even ply; an odd-length mate is the mover mating, which explains nothing.
  if (proof.mate) return proof.plies % 2 === 0 ? proof : null;
  if (!proof.ledger || proof.ledger.netPawns >= 0) return null;
  return proof;
}

/** What a loss cut costs the mover, in pawns (mate: −∞). */
function lossPawns(cut: LineProof): number {
  return cut.mate ? -Infinity : (cut.ledger?.netPawns ?? 0);
}

/**
 * WHY A MOVE FALLS SHORT — its loss, measured AGAINST THE BEST MOVE'S OWN LINE.
 * A line that loses a pawn is a reason only when the move that holds keeps it.
 * Learn audit 2026-10-21 (a Scandinavian, moves 19–21): the coach ruled out
 * …Re4+, …Rf4+ and …Rg4 one after another, each "Then … they play Qxa7 —
 * they win a pawn" — and at move 19 the a7 pawn fell in every line (Stockfish
 * at 18 plies: the best, …Rd6, loses it to Qxa7 as well). A reason no move
 * could avoid, said as if one could. The candidate's proof stands only when
 * it loses STRICTLY more than the best line does inside the heard horizon (a
 * mate loses more than any material); null otherwise — then no reason is
 * invented. An empty `bestUci` compares against nothing. One rule for every
 * "why that move fails" surface: the live weighing and the critical-moment
 * reveal.
 */
export function refutationProof(fen: string, uci: readonly string[], bestUci: readonly string[], moverWB: 'w' | 'b'): Proof | null {
  const cut = moverLossCut(fen, uci, moverWB);
  if (!cut) return null;
  const best = moverLossCut(fen, bestUci, moverWB);
  if (best && lossPawns(cut) >= lossPawns(best)) return null;
  return lossProofOf(fen, cut, moverWB);
}

/** THE VOICE SAYS THE SHAPE, THE BOARD SHOWS THE DETAIL (proof guard 2): a
 *  line of more than three moves is spoken as its first move and its result
 *  (`short`); the whole line stays in `full` and on the board (Learn audit
 *  2026-10-15: four refuted king moves recited eight moves each — 132 words). */
/** Said from the MOVER's seat, like its result: the line's first move is
 *  "you" (OS-8 gap 7 — "Nxe5, Qd4 and Qxe5" named no side). */
function heardProof(line: { fen: string; sans: readonly string[] }, end: string): Proof {
  const full = `${seatedLine(line.sans, 'you')} — ${end}`;
  const short = line.sans.length <= 3 ? full : `${lineShape(line.sans, 'you', line.fen, null)} — ${end}`;
  return { kind: 'line', exact: false, short, full, line };
}

/** THE WINNING LINE, played out (WO-TEACH-GAPS P2 #3 — his "if X, then Y, and
 *  Z"): the line cut to where it PROVES FOR the side that starts it — that side
 *  mates, or settles a material gain — said from the student's seat. Null when
 *  the line proves nothing, or runs past the horizon a listener can follow. */
export function moverLineProof(
  fen: string,
  uci: readonly string[],
  moverWB: 'w' | 'b',
  /** REQUIRED: the move that led to `fen` and the board before it, or null
   *  where the surface has none. A line that opens by taking back on the
   *  square that move captured on is the other half of a trade: counted from
   *  `fen` it wins the piece taken back (Scotch Göring, after …Bxc3: "After
   *  bxc3, they play Nf6, you answer e5 and they play dxe5 — you win a bishop
   *  for a pawn", when bxc3 only takes back for the knight and the pawn is
   *  lost). The ledger starts before it (`proofCut`'s prior). */
  prior: { fenBefore: string; san: string } | null,
): Proof | null {
  const sans: string[] = [];
  try {
    const c = new Chess(fen);
    for (const u of uci) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined }).san);
  } catch { /* the playable prefix is what we have */ }
  if (sans.length === 0) return null;
  const proof = heardProofCut(fen, sans, moverWB, prior);
  if (!proof) return null;
  const line = { fen, sans: proof.sans.slice(0, proof.plies) };
  const said = (end: string): Proof => heardProof(line, end);
  if (proof.mate) return proof.plies % 2 === 1 ? said("and it's mate") : null;
  if (!proof.ledger || proof.ledger.netPawns <= 0) return null;
  // The ledger starts where the trade did: before `prior` when the line takes
  // back on its square, so the material the mover stood at is read there.
  const sq = (x: string): string | undefined => /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(x)?.[1];
  const fromPrior = !!prior && /x/.test(prior.san) && /x/.test(sans[0]) && sq(sans[0]) === sq(prior.san);
  return said(describeProofResult(proof.ledger, { fen: fromPrior && prior ? prior.fenBefore : fen, student: moverWB }));
}
