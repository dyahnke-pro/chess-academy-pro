// moveFundamentals
// ----------------
// The POSITIVE fundamental computer (David 2026-09-06: "the fundamental computer
// needs to be added to all coach surfaces… compute which fundamentals matter
// most. If two are just as important state them both. Fundamental first then the
// rest of teaching.").
//
// For a strong move, it computes WHICH teaching fundamental(s) the move SERVES —
// development, king safety, an outpost, central control, an open file, king
// activity, a passed pawn — ranked by importance on THIS board, and renders them
// WOVEN, fundamental-first. It is the positive counterpart to the mistake-side
// `principleAttribution` (which names the fundamental a bad move BROKE).
//
// G0/G3: it decides nothing — every fundamental has a chess.js board test and
// names only real squares. It is a pure LEAF (chess.js + seeGain + phase only,
// never `groundedAnswer`) so it can be the shared source every coach surface
// pulls from without an import cycle.

import { Chess } from 'chess.js';
import { namedSquares, squaresWithRole } from './squareRole';
import { rotateStem } from '../utils/rotateStem';
import { CENTRAL_SQUARES, CORE_CENTER, keyTargetSquares, kingZoneAmong, kingZoneClause, standingHoles } from './keySquares';
import { andList, orList, withArticle } from '../utils/andList';
import type { Square } from 'chess.js';
import { findXrays, landingIsSafe, legalSeeGainFor, seeReadsStanding, OPEN_FILE_REASON } from './positionReadingService';
import { classifyPhase, isEndgameByMaterial } from './gamePhaseService';
import type { MisconceptionTagId } from '../data/misconceptionTags';
import { homeMinorCount, homeSquaresOf, isOnHomeSquare } from './development';
import { centreDistance } from '../utils/centreDistance';
import { isOutpost, noPawnCanChallenge } from './outpost';
import { MATERIAL_VALUE } from './pieceValues';
import { SPACE_RULE } from './reviewConcepts';
import { findPinPressure } from './pinPressure';
import { findGuardRemovals } from './guardRemoval';
import { isPassedPawnAt } from './boardStructure';
import { pawnHit } from './trappedPiece';
import { findPins } from './pinGeometry';
import { openSentence } from '../utils/openSentence';
import { seatPieceWords } from './pieceRef';

export type MoveFundamentalId =
  | 'king-safety'
  | 'outpost'
  | 'development'
  | 'center'
  | 'open-file'
  | 'king-activity'
  | 'promotion'
  | 'passed-pawn'
  | 'luft'
  | 'space'
  | 'prophylaxis'
  /** A minor goes to its square now, while it can: a developing move of
   *  theirs would cover that square next (his "…Bf5 now, before Bd3 takes it"). */
  | 'square-race'
  /** ONE MOVE, TWO GUARDS (his "Qe7 guards both f7 and c5"): the move
   *  newly guards two units of the mover's that the opponent was winning. */
  | 'guards-two'
  | 'guard-handover'
  /** WHICH ROOK (mirror 1671V8LrEwk #62, …Rfe8 not …Rae8): the other rook
   *  could reach the same square, but sending it would leave this rook shut
   *  in with no move, while the rook left behind now keeps squares. */
  | 'right-rook'
  /** A PAWN BEHIND THE HIT (mirror 1671V8LrEwk #50, …Na5 on a square the b6
   *  pawn guards): the piece hits one worth more, and the squares it can run
   *  to that hit back at the piece cannot take it — a pawn guards it. */
  | 'guarded-landing'
  /** WHICH PIECE TAKES BACK (his "recapture with the knight: the bishop is
   *  pinned"): another piece of the mover's eyes the square but is pinned. */
  | 'recapture-pinned'
  /** THE X-RAY (his "Re1 x-rays the queen on e7"): the moved slider lines
   *  up on their queen or king through one or two pieces. */
  | 'x-ray'
  /** MATE IF IT MOVES (his "Rd1: if the knight moves, mate on d8"): one
   *  piece of theirs now holds the mate the moved piece threatens behind it. */
  | 'mate-if-moves'
  /** CUTS THE GUARD (his "Nf6 blocks the queen-bishop connection"): the
   *  move stands between their piece and the unit it guarded, which is now
   *  there to be won. */
  | 'cuts-guard'
  /** MAKES A SQUARE SAFE TO DEVELOP TO (his "with g4 covered, the dark
   *  bishop can develop to e3"). */
  | 'readies-development'
  /** COVERS THE FORK SQUARE (his "from a6 the knight defends c7"): a square
   *  their knight could land on safely to fork two big pieces is covered now. */
  | 'covers-fork'
  /** TAKE WITH THE PIECE, NOT THE PAWN (his "recapture on b5 with the knight,
   *  not the pawn"): the pawn could take too, and would double its pawns. */
  | 'recapture-structure'
  /** A pawn move that frees a home-square bishop's diagonal (d3 opens c1; g3
   *  prepares the fianchetto). Its own idea, so "develop" taught on move 3 does
   *  not silence it on move 9 (hand walk 2026-09-24). */
  | 'open-diagonal'
  | 'tempo'
  /** A piece that goes after the DEFENDER of something you already attack —
   *  the Ruy's Bb5 hitting the knight that guards e5. */
  | 'attack-defender'
  /** A piece a pawn kicked, stepping out of reach to a square where it still
   *  works (Ba4 keeping the pressure on c6). */
  | 'keep-working'
  /** A quiet pawn move that backs up a central push still to come (c3 before
   *  d4). */
  | 'prepare-break'
  /** The last minor piece off its home square — development is finished. */
  | 'development-complete'
  /** A rook behind its own central pawn on a closed file: it guards the pawn
   *  now and stands on the file that opens when the centre does. */
  | 'rook-behind-pawn'
  /** The queen steps off a file it shares with the enemy queen, only pawns
   *  between — so when that file opens the queens stay on (his 11.Qe1: "not
   *  e5 immediately, which would allow the queen trade"). */
  | 'queen-off-file'
  /** PP on the PP (David 2026-10-05): the move attacks a piece already pinned
   *  — it cannot step away, so the extra attacker wins it. The positive half
   *  of `missed-pin-pressure`; one computer (`pinPressure`) for both. */
  | 'pile-on-pin'
  /** REMOVE THE GUARD (2026-10-13): the move takes or chases the ONLY guard
   *  of a piece of theirs, and the computer proved every answer loses a piece.
   *  The positive half of `missed-guard-removal`; one computer
   *  (`guardRemoval`) for both. */
  | 'remove-guard'
  /** A pawn that takes back toward the centre and can back a centre pawn next (`c4` after `bxc3`). */
  | 'pawn-job';

/** Which review facet family each fundamental RESTATES, when it does — the
 *  join that lets the door see two lanes saying one thing (review walk 2065,
 *  2026-09-26: on g4, "your passed pawn on g4 wants to run — passed pawns are
 *  meant to be pushed" [passer] and "g4 pushes your passed pawn — passed pawns
 *  must be pushed" [rule], one breath apart). A `Record`, so a new fundamental
 *  fails to compile until someone says whether it duplicates a facet. `null`
 *  = no facet makes this claim; the rule speaks alone. */
export const FUNDAMENTAL_CLAIM_FAMILY: Record<MoveFundamentalId, string | null> = {
  'king-safety': null,
  outpost: null,
  development: null,
  center: null,
  'open-file': null,
  'king-activity': null,
  promotion: null,
  'passed-pawn': 'passer',
  luft: null,
  space: null,
  prophylaxis: null,
  'square-race': null,
  'guards-two': null,
  'guard-handover': null,
  'right-rook': null,
  'guarded-landing': null,
  'recapture-pinned': null,
  'x-ray': null,
  'mate-if-moves': null,
  'cuts-guard': null,
  'readies-development': null,
  'covers-fork': null,
  'recapture-structure': null,
  'open-diagonal': null,
  tempo: null,
  'attack-defender': null,
  'keep-working': null,
  'prepare-break': null,
  'development-complete': null,
  'rook-behind-pawn': null,
  'queen-off-file': null,
  'pile-on-pin': null,
  'remove-guard': null,
  'pawn-job': null,
};

export interface MoveFundamental {
  id: MoveFundamentalId;
  /** Importance on THIS board, 0-100 — higher leads. */
  weight: number;
  /** Verb-first clause to APPEND after an already-named move ("develops into
   *  the game, fighting for the center on d4 and e5"). No piece/square restated. */
  led: string;
  /** Self-contained clause that names the piece ("develops the knight into the
   *  game…") — for standalone use where the move was not already spoken. */
  selfContained: string;
  /** Imperative plan clause ("develop into the game and fight for the center…")
   *  — for the ranked briefing ("The plan here: …"). Never names the SAN, so it
   *  teaches the idea without handing over the move on a live board. */
  imperative: string;
  /** The plan in its HELD form (Learn's pointer, before the student moves):
   *  as specific as the imperative — the piece, what attacks it, what it hits
   *  or holds — but never the square the move goes to and never the move
   *  (David 2026-11-07: "I want specificity when we teach. Not a general
   *  statement" — the old one-phrase-per-idea table said "keep your piece
   *  working"). Required, so a new fundamental must answer it. */
  pointer: string;
  /** Board squares the clause references (arrows / highlights). */
  squares: string[];
  /** The opponent must answer it (a developing move that hits their queen or
   *  rook). A consequence, so it teaches even when the principle is known. */
  forcing?: boolean;
  /** The reason this SHAPE of the principle holds, when it differs from the
   *  id's general reason (a flank pawn's is not a center pawn's). `null` = this
   *  shape has NO reason of its own and the id's must not ride with it either
   *  (a knight that only EYES an outpost is not standing on one). Set where the
   *  fact is made, never read back off the prose. */
  reason?: string | null;
  /** The mover's NEXT move the clause names ("fianchetto the bishop to b2"
   *  names Bb2), set where the clause is made, so a Learn caller can hold it
   *  (OS-11 g3: "The rule behind b3: fianchetto the bishop to b2" before 2.Bb2). */
  names?: { from: string; to: string };
}

/**
 * 🔗 THE POSITIVE HALF FILES UNDER THE SAME HOLES AS THE NEGATIVE HALF
 * (2026-09-17, the computer-unification map — docs/plans/2026-09-17-computer-unification.md).
 *
 * The app carried TWO fundamentals vocabularies and they never reconciled:
 *   • NEGATIVE — `FundamentalId` in principleAttribution, 33 members, each
 *     mapped to a `MisconceptionTagId` by `FUNDAMENTAL_TAG`, feeding the
 *     weakness spine, the drills and the need score.
 *   • POSITIVE — `MoveFundamentalId` here, 10 members, mapped to NOTHING. The
 *     type appeared in exactly one file: this one.
 *
 * So the coach could name what a student did WRONG at 33 levels of resolution
 * and what they did RIGHT at one — all ten positives collapse into the single
 * `ClauseKind` 'fundamental'. And playing the thing correctly was never
 * recorded against the matching hole, so a student who had FIXED a weakness got
 * no evidence of it in their own model.
 *
 * This is the rot rule at the top of CLAUDE.md (two vocabularies that mean the
 * same thing and never reconcile — `TacticPatternType discovery` vs
 * `TacticType discovered_attack`), applied to the axis the coach uses most.
 *
 * A `Record` over the union, so a NEW positive fundamental fails to compile
 * until someone decides where it files. `null` is an HONEST answer and not a
 * placeholder: not every strength has a matching hole in the tag set, and
 * inventing one would be fabricated data (G3). Two are null today and that is
 * the correct count, not a backlog.
 */
export const MOVE_FUNDAMENTAL_TAG: Record<MoveFundamentalId, MisconceptionTagId | null> = {
  development: 'neglected-development',
  // A bishop left blocked behind its own pawn is an undeveloped bishop — the
  // same habit, from the other side.
  'open-diagonal': 'neglected-development',
  'king-safety': 'weakened-king-safety',
  space: 'space-conceded',
  // A promotion is a THING DONE, not a habit neglected — there is no
  // misconception to file it under. Honest null (CLAUDE.md: empty > invented).
  promotion: null,
  'passed-pawn': 'passed-pawn-neglected',
  'king-activity': 'passive-king-endgame',
  'open-file': 'passive-rook',
  prophylaxis: 'missed-opponents-threat',
  'square-race': null,
  'guards-two': null,
  'guard-handover': null,
  'right-rook': null,
  'guarded-landing': null,
  'recapture-pinned': null,
  'x-ray': null,
  'mate-if-moves': null,
  'cuts-guard': null,
  'readies-development': null,
  'covers-fork': null,
  'recapture-structure': null,
  outpost: 'misplaced-piece',
  // No tag names "ceded the centre" — `space-conceded` is the space axis, not
  // the centre one, and mapping here would file centre evidence under space.
  center: null,
  // Making luft is not the inverse of any hole we track.
  luft: null,
  // Kicking a piece with a pawn GAINS a tempo — the inverse of handing one over.
  tempo: 'tempo-handed',
  // Pressure on a defender is a plan, and 'no-plan' is the hole it answers.
  'attack-defender': 'no-plan',
  // A kicked piece that keeps working is the inverse of a misplaced one.
  'keep-working': 'misplaced-piece',
  // Preparing the break is the inverse of mistiming it.
  'prepare-break': 'mistimed-pawn-break',
  'development-complete': 'neglected-development',
  // Piling on a pinned piece is the very move whose absence files
  // `missed-pin-pressure` under your pin — held evidence for that hole.
  'pile-on-pin': 'missed-your-pin',
  // Taking or chasing a lone guard is the move whose absence files
  // `missed-guard-removal` under your guard removal.
  'remove-guard': 'missed-your-guard-removal',
  'pawn-job': null,
  'rook-behind-pawn': 'passive-rook',
  // Opening the file with the queens facing hands them the trade — the break
  // came too early.
  'queen-off-file': 'mistimed-pawn-break',
};

const PIECE_NAME: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

/** Their pieces the piece on `sq` attacks (kings left out), the most valuable
 *  first — what a piece is doing from where it stands. */
function targetsOf(board: Chess, sq: string, mover: 'w' | 'b'): { type: string; square: string }[] {
  const them = mover === 'w' ? 'b' : 'w';
  const out: { type: string; square: string }[] = [];
  for (const c of board.board().flat()) {
    if (!c || c.color !== them || c.type === 'k') continue;
    if (board.attackers(c.square, mover).includes(sq as Square)) out.push({ type: c.type, square: c.square });
  }
  return out.sort((a, b) => (MATERIAL_VALUE[b.type] ?? 0) - (MATERIAL_VALUE[a.type] ?? 0));
}

/** The JOB a rescued piece keeps: what it hit before that it still hits after
 *  the move, else what it hits from where it lands, else only that it is safe
 *  — said without the square it lands on. */
function jobTail(before: Chess, after: Chess, from: string, to: string, mover: 'w' | 'b', attacker: string): string {
  const now = targetsOf(after, to, mover);
  const kept = targetsOf(before, from, mover).find((t) => now.some((n) => n.square === t.square));
  if (kept) return `, to a square where it still hits their ${PIECE_NAME[kept.type]} on ${kept.square}`;
  if (now[0]?.square === attacker) return `, to a square where it hits that ${PIECE_NAME[now[0].type]} back`;
  if (now[0]) return `, to a square where it hits their ${PIECE_NAME[now[0].type]} on ${now[0].square}`;
  return ', to a square where it is safe';
}

/** What a piece hits from its new square, said without that square. */
function hitsTail(after: Chess, to: string, mover: 'w' | 'b'): string {
  const t = targetsOf(after, to, mover)[0];
  return t ? ` — from there it hits their ${PIECE_NAME[t.type]} on ${t.square}` : '';
}
/** The squares "fighting for the center" is allowed to name — Q1, occupation.
 *  The Q2 set (what a piece EYES) is `keyTargetSquares`; see keySquares.ts. */
const CENTER: readonly string[] = [...CENTRAL_SQUARES];

function fileOf(sq: string): string { return sq[0]; }
function rankOf(sq: string): number { return Number(sq[1]); }
/** Rank from the mover's own side: 1 = back rank, 8 = far rank. */
function relRank(sq: string, color: 'w' | 'b'): number {
  return color === 'w' ? rankOf(sq) : 9 - rankOf(sq);
}

/** No enemy pawn can ever advance to attack `sq` — the classic outpost test. */
/** Central squares the piece on `to` now attacks (from the after-move board). */
/** The files a minor piece starts on. */
const ORIGINAL_FILES: Record<'n' | 'b', string> = { n: 'bg', b: 'cf' };

function eyesCenter(after: Chess, to: string, mover: 'w' | 'b'): string[] {
  // Q2 — the centre AND the squares beside their king. Filtering the Q1 list
  // here is why `Bc4` could never be said to look at f7.
  return keyTargetSquares(after, mover === 'w' ? 'white' : 'black').filter((s) => {
    try { return after.attackers(s as Square, mover).includes(to as Square); }
    catch { return false; }
  });
}

/** Is the pawn on `to` passed on the after-move board? No enemy pawn on the
 *  same or adjacent file ahead of it. */
function isPassedPawn(after: Chess, to: string, mover: 'w' | 'b'): boolean {
  return isPassedPawnAt(after.fen(), to, mover);
}

/** The file has no FRIENDLY pawns (half-open); open when neither side has one. */
function fileOpenness(after: Chess, file: string, mover: 'w' | 'b'): 'open' | 'half-open' | null {
  let friendly = 0;
  let enemy = 0;
  for (let r = 1; r <= 8; r += 1) {
    const p = after.get(`${file}${r}` as Square);
    if (!p || p.type !== 'p') continue;
    if (p.color === mover) friendly += 1; else enemy += 1;
  }
  if (friendly > 0) return null;
  return enemy === 0 ? 'open' : 'half-open';
}

/** The square the mover's king stands on, or null. */
function kingSquare(board: Chess, mover: 'w' | 'b'): string | null {
  for (const row of board.board()) {
    for (const p of row) { if (p && p.type === 'k' && p.color === mover) return p.square; }
  }
  return null;
}

/** The two diagonal-forward squares a pawn on `sq` attacks, for `mover`. */
function pawnAttackSquares(sq: string, mover: 'w' | 'b'): string[] {
  const file = sq.charCodeAt(0);
  const rank = rankOf(sq);
  const fwd = mover === 'w' ? rank + 1 : rank - 1;
  if (fwd < 1 || fwd > 8) return [];
  const out: string[] = [];
  for (const df of [-1, 1]) {
    const f = file + df;
    if (f >= 97 && f <= 104) out.push(`${String.fromCharCode(f)}${fwd}`);
  }
  return out;
}

/**
 * Is the mover still in the OPENING — by the board, not by the move number?
 * True while a minor piece sits on its home square, or the king is uncastled
 * and still may castle. One test for both surfaces: Learn's rule lane and
 * review's [rule] facet had two hand-typed caps (ply 26 and ply 24) standing
 * in for this, and both silenced 14.Be3 in the 1380 speedrun — "never forget
 * development, you still have a whole side to finish".
 */
export function openingWindowOpen(fenBefore: string, mover: 'white' | 'black'): boolean {
  let board: Chess;
  try { board = new Chess(fenBefore); } catch { return false; }
  const wb: 'w' | 'b' = mover === 'white' ? 'w' : 'b';
  if (homeMinorCount(board, wb) > 0) return true;
  // CASTLING RIGHTS HOLD IT OPEN ONLY IN THE OPENING — an uncastled king kept
  // it open all game, so 16…Bh2+ and 21…Qh2+ "did what the opening asks"
  // (walk 900). The one phase classifier decides.
  const fullmove = Number(fenBefore.split(' ')[5] ?? '1') || 1;
  const ply = (fullmove - 1) * 2 + (board.turn() === 'b' ? 2 : 1);
  if (classifyPhase(fenBefore, { ply }) !== 'opening') return false;
  const rights = board.getCastlingRights(wb);
  return rights.k || rights.q;
}

/**
 * computeMoveFundamentals — every fundamental the move serves, board-verified,
 * sorted most-important first. Empty when the move has no positive point worth
 * naming (a routine shuffle) OR the piece simply hangs on its square (the
 * recapture-safety guard, mirroring the old quietPurposePhrase).
 */
export function computeMoveFundamentals(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): MoveFundamental[] {
  const mover: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
  let after: Chess;
  let mv: ReturnType<Chess['move']>;
  try {
    after = new Chess(fenBefore);
    mv = after.move(moveSan);
  } catch { return []; }
  if (!mv) return [];

  // Recapture-safety: never dress a piece that HANGS on its landing square as a
  // positional gain (a rook that "eyes the center" but drops to a queen is not a
  // merit). Castling / passed-pawn pushes clear this trivially.
  // REMOVE THE GUARD is read BEFORE the landing check: its proof already
  // covers every reply, including taking the piece that removes the guard
  // (8.Nc3 in the Two Knights can be taken — and …dxc3 drops the queen).
  let removalRead: MoveFundamental | null = null;
  // ── REMOVE THE GUARD (2026-10-13, "All computers MUST work both ways"). The
  //    move takes or chases the only guard of a piece of theirs, and the
  //    computer proved every answer loses a piece (`findGuardRemovals`,
  //    matched by COORDINATES). The proven form of `attack-defender`.
  const removal = (() => {
    try {
      return findGuardRemovals(fenBefore, mover).find((r) => r.moves.some((m) => m.from === mv.from && m.to === mv.to)) ?? null;
    } catch { return null; }
  })();
  if (removal) {
    const name = PIECE_NAME[removal.targetPiece] ?? 'piece';
    const guard = PIECE_NAME[removal.guardPiece] ?? 'piece';
    const how = removal.moves.find((m) => m.from === mv.from && m.to === mv.to)?.kind === 'chase' ? 'chases' : 'takes';
    removalRead = {
      id: 'remove-guard',
      weight: 90,
      led: `${how} their ${guard} on ${removal.guard}, the only guard of the ${name} on ${removal.target} — the ${name} falls`,
      selfContained: `${how} the ${guard} on ${removal.guard}, which alone held their ${name} on ${removal.target}`,
      imperative: `remove the guard — the ${guard} on ${removal.guard} is all that holds the ${name} on ${removal.target}`,
      pointer: `take away the only guard of their ${name} on ${removal.target} — their ${guard} is all that holds it`,
      squares: [mv.to, removal.guard, removal.target],
      forcing: true,
    };
  }

  // Recapture-safety (below) never applies to a proven removal.
  if (!landingIsSafe(after.fen(), mv.to)) return removalRead ? [removalRead] : [];

  const phase = classifyPhase(fenBefore, { fullMove: Number(fenBefore.split(' ')[5]) || 1 });
  const out: MoveFundamental[] = removalRead ? [removalRead] : [];

  // ── KING SAFETY — castling. The one move that both tucks the king away and
  //    activates a rook; in the opening/middlegame it is usually the priority.
  if (mv.san === 'O-O' || mv.san === 'O-O-O') {
    const kingTo = mv.san === 'O-O' ? (mover === 'w' ? 'g1' : 'g8') : (mover === 'w' ? 'c1' : 'c8');
    const rookTo = mv.san === 'O-O' ? (mover === 'w' ? 'f1' : 'f8') : (mover === 'w' ? 'd1' : 'd8');
    out.push({
      id: 'king-safety',
      weight: phase === 'endgame' ? 45 : 92,
      led: 'castles your king into safety and swings the rook toward the center',
      selfContained: 'castling gets your king to safety and brings the rook toward the center',
      imperative: 'castle your king to safety and bring the rook toward the center',
      pointer: `get your king off ${mv.from} to safety and bring a rook toward the center`,
      squares: [kingTo, rookTo],
    });
  }

  // ── PILE ON THE PIN — "PP on the PP" (David 2026-10-05). The move adds an
  //    attacker to a piece the mover already pins, and the computer proved the
  //    pile-on wins it (`findPinPressure`, matched by COORDINATES). It leads the
  //    tempo read below: a pinned piece is not "kicked off" its square — it
  //    cannot leave.
  const pile = (() => {
    try {
      return findPinPressure(fenBefore, mover).find((p) => p.moves.some((m) => m.from === mv.from && m.to === mv.to)) ?? null;
    } catch { return null; }
  })();
  if (pile) {
    const name = PIECE_NAME[pile.pinnedPiece] ?? 'piece';
    const behind = PIECE_NAME[after.get(pile.behind)?.type ?? ''] ?? 'piece';
    out.push({
      id: 'pile-on-pin',
      weight: 90,
      led: `piles on their pinned ${name} on ${pile.pinned} — pinned to the ${behind}, it can't run`,
      selfContained: `attacks their ${name} on ${pile.pinned} again while it is pinned to the ${behind}, so it can't step away`,
      imperative: `put pressure on the pinned ${name} on ${pile.pinned} — it can't run`,
      pointer: `pile up on their ${name} on ${pile.pinned} — pinned to the ${behind}, it can't step away`,
      squares: [mv.to, pile.pinned, pile.pinner],
      forcing: true,
    });
  }

  // ── TEMPO — a pawn that kicks an enemy piece (hand walk 2026-09-24: 9.f4
  //    against …Ne5 was read as "stake out the center and grab space"; his
  //    reason was "chasing the knight away"). The kicked piece must be worth
  //    more than the pawn and the pawn must be safe where it lands (checked
  //    above), so the piece really has to move.
  if (mv.piece === 'p') {
    // KICK OR TRAP — the one trapped-piece computer decides (contract
    // 2026-10-10: b4 trapped the knight on a5 and was taught as a tempo gain).
    const hit = pawnHit(after.fen(), mv);
    if (hit && hit.square !== pile?.pinned) {
      const name = PIECE_NAME[hit.type] ?? 'piece';
      out.push(hit.trapped
        ? {
          id: 'tempo',
          weight: 95,
          led: `hits their ${name} on ${hit.square}, and it has no safe square to run to`,
          selfContained: `the pawn hits their ${name} on ${hit.square}, and the ${name} has no safe square to run to`,
          imperative: `hit their ${name} on ${hit.square} with a pawn — it has no safe square to run to`,
          pointer: `hit their ${name} on ${hit.square} with a pawn — it has no safe square to run to`,
          squares: [mv.to, hit.square],
        }
        : {
          id: 'tempo',
          weight: 88,
          led: `kicks their ${name} off ${hit.square}, gaining time${breakWords(fenBefore, after, hit.square, mover, mv.to) || blockedRetreatWords(after, hit.square, mover) || centreKeepWords(after, hit.square, mover, mv.to)}`,
          selfContained: `the pawn kicks their ${name} off ${hit.square}, so they spend a move while you gain one${breakWords(fenBefore, after, hit.square, mover, mv.to) || blockedRetreatWords(after, hit.square, mover) || centreKeepWords(after, hit.square, mover, mv.to)}`,
          imperative: `kick their ${name} off ${hit.square} with a pawn and gain the time`,
          pointer: `kick their ${name} off ${hit.square} with a pawn and gain the time`,
          squares: [mv.to, hit.square],
        });
    }
  }

  // ── OUTPOST — a minor planted where no enemy pawn can ever evict it.
  // Not on a CAPTURE: taking a piece is its own reason, and the hanging-piece
  // and tactic lanes name it (hand walk 2026-09-24: 23.Bxe6+ was "plant the
  // bishop on the e6 outpost" — it takes a knight with check).
  // …and not a square where the piece simply hangs: "Bh6 lands on the h6
  // outpost" was said beside "your bishop on h6 is attacked and nothing's
  // defending it" (Damiano walk 2026-09-27). No pawn can evict it; a rook can
  // still take it for free.
  const them: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
  // …and not a square a minor of theirs takes it on right now: that is a
  // trade offer, not an outpost (hand walk 2026-09-27, Alekhine: "Be5 lands
  // on the e5 outpost" with …Nxe5 the next move — Naroditsky's point was that
  // Be5 OFFERS the trade to shift their rook).
  const hangsThere = (() => {
    try {
      if (after.isAttacked(mv.to as never, them) && after.attackers(mv.to as never, mover).length === 0) return true;
      return after.attackers(mv.to as never, them).some((sq) => ['n', 'b'].includes(after.get(sq as never)?.type ?? ''));
    } catch { return false; }
  })();
  if ((mv.piece === 'n' || mv.piece === 'b') && !mv.captured && relRank(mv.to, mover) >= 5 && !hangsThere && isOutpost(after, mv.to, mover, false)) {
    const name = PIECE_NAME[mv.piece];
    out.push({
      id: 'outpost',
      weight: 84,
      led: `lands on the ${mv.to} outpost, a square none of their pawns can attack`,
      selfContained: `plants the ${name} on the ${mv.to} outpost, where no pawn can challenge it`,
      imperative: `plant the ${name} on the ${mv.to} outpost, where no pawn can challenge it`,
      pointer: `plant your ${name} on a square in their half that no pawn of theirs can attack${hitsTail(after, mv.to, mover)}`,
      squares: [mv.to],
    });
  }

  // UNMASKING A FILE (Danya: "The knight steps to f7, unmasking the rook so it
  // bears straight down the file"): the piece leaves a file where a rook or
  // queen of the mover's stood behind it, and that piece now sees three or
  // more squares further up the file, or an enemy piece.
  if (fileOf(mv.from) !== fileOf(mv.to)) {
    const up = mover === 'w' ? 1 : -1;
    for (const dir of [up, -up]) {
      let y = Number(mv.from[1]) - dir;
      let behind: string | null = null;
      while (y >= 1 && y <= 8) {
        const sq = `${fileOf(mv.from)}${y}`;
        const p = after.get(sq as Square);
        if (p) { if (p.color === mover && (p.type === 'r' || p.type === 'q')) behind = sq; break; }
        y -= dir;
      }
      if (!behind || dir !== up) continue;
      let seen = 0; let target: string | null = null;
      for (let yy = Number(mv.from[1]); yy >= 1 && yy <= 8; yy += dir) {
        const sq = `${fileOf(mv.from)}${yy}`;
        const p = after.get(sq as Square);
        if (p) { if (p.color !== mover) target = sq; break; }
        seen += 1;
      }
      // Worth saying only when the file now reaches something: a piece, or a
      // pawn the file wins or pressures past its guards (bench 2026-11-13:
      // Nb5 "unmasks your queen on d1 … bearing on their d-pawn", a pawn
      // guarded twice). An open run to nothing is the open-file read's.
      if (!target) continue;
      const tp = after.get(target as Square);
      // A rook belongs on a file and bears on whatever is there; a queen
      // unmasked onto a guarded pawn early on is only the board.
      if (after.get(behind as Square)?.type === 'q' && tp?.type === 'p' && after.attackers(target as Square, mover).length <= after.attackers(target as Square, tp.color).length) continue;
      if (seen < 1) continue;
      const slider = after.get(behind as Square);
      const sliderName = slider?.type === 'q' ? 'queen' : 'rook';
      const hits = target ? `, bearing on ${seatPieceWords(after.fen(), target, 'their', `their ${PIECE_NAME[after.get(target as Square)?.type ?? 'p']} on ${target}`)}` : '';
      out.push({
        id: 'open-file',
        weight: 70,
        led: `unmasks your ${sliderName} on ${behind}, which now looks straight down the ${fileOf(mv.from)}-file${hits}`,
        selfContained: `steps off the ${fileOf(mv.from)}-file so the ${sliderName} behind it bears down the file`,
        imperative: `step off the ${fileOf(mv.from)}-file and unmask your ${sliderName}`,
        pointer: `move the piece in front of your ${sliderName} off its file`,
        squares: [behind, ...(target ? [target] : [])],
        // The open-file rule is a ROOK's ("a rook needs an open file"); a
        // queen unmasked carries no borrowed reason.
        ...(sliderName === 'queen' ? { reason: null } : {}),
      });
      break;
    }
  }

  // A ROOK OUTPOST deep in their camp (Danya: "The rook drops onto d3 — a dream
  // outpost deep in White's camp, jamming their pieces"): a rook on their
  // third rank or beyond, on a square no pawn of theirs can ever attack, held
  // there by a pawn of the mover's.
  if (mv.piece === 'r' && !mv.captured && relRank(mv.to, mover) >= 6 && relRank(mv.to, mover) <= 7 && !hangsThere && isOutpost(after, mv.to, mover, false)
    && after.attackers(mv.to, mover).some((sq) => after.get(sq)?.type === 'p')) {
    out.push({
      id: 'outpost',
      weight: 80,
      led: `plants your rook on the ${mv.to} outpost, deep in their camp where no pawn of theirs can attack it`,
      selfContained: `plants the rook on ${mv.to}, deep in their camp, where no pawn can challenge it`,
      imperative: `plant your rook on the ${mv.to} outpost, deep in their camp`,
      pointer: `plant your rook deep in their camp, on a square no pawn of theirs can attack`,
      squares: [mv.to],
    });
  }

  // EYES A HOLE — a knight already in play re-routes to where it hits a
  // square deep in their camp that no pawn of theirs can ever cover: the
  // outpost it is heading for (review walk 2026-10-01: 5.Ne4 against …c5 and
  // …e6, eyeing d6, went silent). Only a square it did not already hit, empty
  // or holding an enemy piece, and only when the knight is safe where it lands.
  if (mv.piece === 'n' && !mv.captured && !isOnHomeSquare('n', mover, mv.from) && !hangsThere && !out.some((f) => f.id === 'outpost')) {
    let beforeBoard: Chess | null = null;
    try { beforeBoard = new Chess(fenBefore); } catch { beforeBoard = null; }
    const f0 = mv.to.charCodeAt(0);
    const r0 = Number(mv.to[1]);
    const jumps = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
      .map(([df, dr]) => [f0 + df, r0 + dr] as const)
      .filter(([f, r]) => f >= 97 && f <= 104 && r >= 1 && r <= 8)
      .map(([f, r]) => `${String.fromCharCode(f)}${r}`);
    const targets = jumps
      .filter((sq) => relRank(sq, mover) >= 5 && relRank(sq, mover) <= 6)
      // Empty or their piece — never their KING: a knight hitting the king is
      // a check, and the check speaks for itself (Nh6+ "eyes their king on g4").
      .filter((sq) => { const p = after.get(sq as Square); return !p || (p.color === them && p.type !== 'k'); })
      .filter((sq) => noPawnCanChallenge(after, sq, mover))
      .filter((sq) => !(beforeBoard && beforeBoard.attackers(sq as Square, mover).includes(mv.from)));
    if (targets.length > 0) {
      // Every hole it now hits, never the first one only (G4.5). A hole with
      // their piece on it is said as the piece it hits (A-plan P3: "aim the
      // knight at c3, a hole" left out what stood on c3).
      const sqs = andList(targets.map((sq) => { const p = after.get(sq as Square); return p && p.color === them ? `their ${PIECE_NAME[p.type] ?? 'piece'} on ${sq}` : sq; }));
      const one = targets.length === 1;
      // A piece of theirs is said as a piece no pawn can guard, never "a square"
      // (Review prod audit 2026-11-16: "eyes their d-pawn, a square no pawn of
      // theirs can cover").
      const onPiece = one && !!after.get(targets[0] as Square);
      const what = onPiece ? 'which no pawn of theirs can guard' : one ? 'a square no pawn of theirs can cover' : 'squares no pawn of theirs can cover';
      out.push({
        id: 'outpost',
        weight: 70,
        led: `eyes ${sqs}, ${what}`,
        // "Stays there for the whole game" is about a piece ON the hole.
        reason: null,
        selfContained: `heads for ${sqs}, ${what}`,
        imperative: `aim the knight at ${sqs}, ${one ? 'a hole' : 'holes'} no pawn of theirs can cover`,
        pointer: `aim your knight at ${sqs}, ${one ? 'a hole' : 'holes'} no pawn of theirs can cover`,
        squares: [mv.to, ...targets],
      });
    }
  }

  // ── DEVELOPMENT — a minor coming off its home rank into the game. Weight
  //    scales with how much is still undeveloped: the more pieces at home, the
  //    more urgent development is.
  const homeRank = mover === 'w' ? 1 : 8;
  // From its OWN starting square, not merely the home rank: Nf1–e3 on move 13
  // is a knight's third move (b1–d2–f1–e3), a re-route, not development (hand
  // walk 2026-09-30, Closed Ruy: "Ne3 develops into the game").
  if ((mv.piece === 'n' || mv.piece === 'b') && rankOf(mv.from) === homeRank && isOnHomeSquare(mv.piece, mover, mv.from) && !out.some((f) => f.id === 'outpost')) {
    const name = PIECE_NAME[mv.piece];
    // NO SLICE (G4.5). This was `.filter(CORE_CENTER).slice(0, 2)` — two
    // truncations stacked: the narrow four-square centre, then a hard cap of
    // two. Between them the f7 a developing bishop stares at could not survive
    // even once it was computed.
    const eyes = eyesCenter(after, mv.to, mover);
    const seat = mover === 'w' ? 'white' as const : 'black' as const;
    const nearKing = kingZoneAmong(eyes, after, seat);
    // "fighting for the center on <list>" may only list CENTRAL squares — a
    // hole or a king-zone square in that list makes the sentence false, which
    // is the same defect the 2026-07-22 wing-pawn fix removed. Each kind of
    // square gets the clause that is true of it.
    // …and a lone flank square is not "the center": Bg4 eyeing f5 alone was
    // "fighting for the center on f5" (hand walk 800). The list speaks only
    // when it reaches the core four.
    const centralAll = eyes.filter((s) => CENTRAL_SQUARES.includes(s));
    const central = centralAll.some((s) => CORE_CENTER.includes(s)) ? centralAll : [];
    // "eyeing e6", not "the hole on e6" — at move three Black's e-pawn is
    // still home, so e6 is an empty square, not yet a hole. Say what is true.
    const holes = eyes.filter((s) => standingHoles(seat).includes(s) && !nearKing.includes(s));
    const homeAfter = homeMinorCount(after, mover);
    const weight = Math.min(82, 55 + 6 * (homeAfter + 1));
    // Each central square is said WITH its role (squareRole), or not at all
    // (David 2026-10-15: "Start replacing descriptions with teachings").
    // WITH TEMPO (hand walk 2026-09-24: 3.Nc3 against the Scandinavian queen on
    // d5 — "you hit the queen with the knight"; the coach said only "develop
    // into the game"). A developing move that newly attacks their queen or a
    // rook, from a square it can hold, gains a move: they must answer it. The
    // piece it hits is said once, in the tempo clause — the centre tail never
    // re-describes it ("…d5, attacking the queen there, and e4, keeping the
    // queen on d5 off it").
    const hit = tempoTarget(fenBefore, after, mv.from, mv.to, mover);
    const hitSaid: ReadonlySet<string> = new Set(hit ? [hit.square] : []);
    const centralNamed = central.length ? namedSquares(after, central, mover, 'the', hitSaid) : null;
    // The squares the sentence says, and only those, are the fact's squares
    // (G8.5: no marks without words) — every eyed square used to ride along, so
    // the composer judged two facts one claim on a square neither said.
    const saidCentral = centralNamed ? squaresWithRole(after, central, mover, 'the', hitSaid) : [];
    const centerTail = (centralNamed ? `, fighting for the center on ${centralNamed}` : '')
      + (holes.length ? `, aiming at ${andList(holes)}` : '')
      // From the mover's seat, like every fundamental (turned for the other seat downstream).
      + kingZoneClause(nearKing, 'their');
    const tempo = hit ? ` with tempo, hitting the ${hit.name} on ${hit.square}` : '';
    out.push({
      id: 'development',
      weight: hit ? weight + 10 : weight,
      led: `develops into the game${tempo}${centerTail}`,
      selfContained: `develops the ${name} into the game${tempo}${centerTail}`,
      imperative: `develop into the game${tempo}${centerTail}`,
      pointer: `develop your ${name} from ${mv.from}${tempo}${centerTail}`,
      squares: [mv.to, ...(hit ? [hit.square] : []), ...saidCentral, ...holes, ...nearKing],
      forcing: !!hit,
    });
  }

  // ── CENTER — a central pawn advance (space), or a piece already in play newly
  //    contesting the core center. (A developing minor already carries the
  //    center in its own clause above, so it does not double-count here.)
  // A PAWN CAPTURE into the center is the "take toward the centre" rule, not
  // a space grab — …fxe5 recapturing was "stake out the center and grab space
  // with the pawn to e5" (hand walk 800).
  const towardCenter = mv.piece === 'p' && !!mv.captured && CENTER.includes(mv.to)
    && Math.abs(mv.to.charCodeAt(0) - 100.5) < Math.abs(mv.from.charCodeAt(0) - 100.5);
  if (towardCenter) {
    out.push({
      id: 'center',
      weight: 66,
      led: `takes toward the center`,
      selfContained: `takes toward the center with the ${mv.from[0]}-pawn`,
      imperative: `take toward the center — the ${mv.from[0]}-pawn capture keeps your pawns near the middle`,
      pointer: `capture toward the center with your ${mv.from[0]}-pawn`,
      squares: [mv.to],
    });
  } else if (mv.piece === 'p' && CENTER.includes(mv.to) && relRank(mv.to, mover) >= 4) {
    // INTO CONTACT — an enemy pawn attacks the square it lands on, so the
    // exchange is coming and the move OPENS the center rather than holding it
    // (his "d4, opening up the center"; re-walk 1380: "stakes out the center"
    // was said of a pawn …exd4 took the next move).
    const contactBy = after.attackers(mv.to, mover === 'w' ? 'b' : 'w')
      .filter((sq) => after.get(sq)?.type === 'p');
    const contact = contactBy.length > 0;
    // A FLANK pawn that touches none of the four core squares makes no central
    // claim at all (review walk 2026-10-01: …c4 in a queenside pawn chain was
    // "stakes out the center and grabs space").
    const flankNoCore = !contact && mv.to[0] !== 'd' && mv.to[0] !== 'e' && coreHitBy(mv.to, mover).length === 0;
    const closes = !contact && !mv.captured ? closesCentre(fenBefore, after, mv.from, mover) : null;
    if (!flankNoCore) out.push(contact ? {
      id: 'center',
      weight: 66,
      led: `opens up the center, challenging their pawn on ${andList(contactBy)}`,
      selfContained: `opens up the center with the pawn to ${mv.to}`,
      // The rule names what the push CHALLENGES, never the push itself: "There's
      // a rule behind c5: open up the center with the pawn to c5" said the move
      // twice and taught nothing (Blumenfeld walk F2).
      imperative: `open up the center — challenge their pawn on ${andList(contactBy)}`,
      pointer: `open up the center — challenge their pawn on ${andList(contactBy)}`,
      // The pawn it challenges is named, so it is lit.
      squares: [mv.to, ...contactBy],
    } : mv.to[0] !== 'd' && mv.to[0] !== 'e' && coreHitBy(mv.to, mover).length > 0 ? {
      // A FLANK PAWN fights for the center from the side — it does not stake
      // it out (hand walk 2026-09-27: "stake out the center … with the pawn
      // to c5" on 1…c5, the Sicilian's whole idea being to contest d4).
      id: 'center',
      weight: 66,
      led: `fights for ${andList(coreHitBy(mv.to, mover))} from the side`,
      selfContained: `fights for ${andList(coreHitBy(mv.to, mover))} from the side with the pawn to ${mv.to}`,
      imperative: `fight for ${andList(coreHitBy(mv.to, mover))} from the side`,
      pointer: `fight for ${andList(coreHitBy(mv.to, mover))} from the side with a pawn`,
      reason: 'a flank pawn that trades itself for a center pawn leaves you two center pawns against their one',
      squares: [mv.to, ...coreHitBy(mv.to, mover)],
    } : closes ? {
      // THE PUSH THAT CLOSES THE CENTRE (mirror -FRuDd_oXz4 #10): the pawn was
      // in contact with their pawn and steps past it; no centre pawn can take
      // another now and a pair stands blocked, so the centre is closed.
      id: 'center',
      weight: 66,
      led: `grabs space and closes the centre: it steps past their pawn on ${andList(closes.past)}, so the tension is gone, and ${closes.pair[0]} and ${closes.pair[1]} block each other`,
      selfContained: `closes the centre with the pawn to ${mv.to}, past their pawn on ${andList(closes.past)}`,
      imperative: `grab space and close the centre with the pawn to ${mv.to}`,
      pointer: `close the centre with your ${mv.from[0]}-pawn`,
      squares: [mv.to, ...closes.past, ...closes.pair],
    } : {
      id: 'center',
      weight: 66,
      led: `stakes out the center and grabs space`,
      selfContained: `stakes out the center with the pawn to ${mv.to}`,
      imperative: `stake out the center and grab space with the pawn to ${mv.to}`,
      pointer: `stake out the center with your ${mv.from[0]}-pawn`,
      squares: [mv.to],
    });
  } else if (mv.piece === 'p' && relRank(mv.to, mover) <= 3) {
    // SUPPORT the center — a quiet pawn move in your own half (c3 / e3 / d3)
    // whose pawn now GUARDS a core central square, preparing the push (2.c3 in
    // the French guards d4). Caught live by the prod hint audit 2026-09-06: the
    // coach had no why for c3 and fell to the bare "that's the strongest move".
    // A wing pawn (a3 guards only b4) never qualifies — b4 is not the center.
    // OPENS A BISHOP (hand walk 2026-09-24: Naroditsky's d3 is "the modest d3,
    // opening the bishop"; the coach said only "d3 guards e4" — true and not
    // the point). A home-square bishop whose squares grow by ≥2 when this pawn
    // steps off its diagonal has just been developed by the pawn move.
    const freed = bishopFreedBy(new Chess(fenBefore), after, mover, mv.from);
    if (freed) {
      // g2/b2 (g7/b7) vacated = the fianchetto square: "g3 — preparing to
      // fianchetto" is how he names it.
      const fianchetto = ['g2', 'b2', 'g7', 'b7'].includes(mv.from) ? mv.from : null;
      out.push({
        id: 'open-diagonal',
        weight: 60,
        led: fianchetto
          ? `prepares to fianchetto the bishop to ${fianchetto}`
          : `opens the diagonal for the bishop on ${freed}`,
        selfContained: fianchetto
          ? `prepares to fianchetto the bishop to ${fianchetto} with the pawn to ${mv.to}`
          : `opens the diagonal for the bishop on ${freed} with the pawn to ${mv.to}`,
        imperative: fianchetto
          ? `fianchetto the bishop to ${fianchetto}`
          : `open the diagonal for the bishop on ${freed}`,
        pointer: fianchetto
          ? `make room for your bishop on ${freed} to come out on the long diagonal`
          : `open the diagonal for your bishop on ${freed}`,
        squares: fianchetto ? [mv.to, fianchetto] : [mv.to, freed],
        ...(fianchetto ? { names: { from: freed, to: fianchetto } } : {}),
      });
    }
    // A square an ENEMY piece stands on is hit, not guarded (Petrov …d6 was
    // "supports the center, guarding e5" with their knight on e5 — the kick
    // read above already says what the pawn does to it).
    const guards = eyesCenter(after, mv.to, mover).filter((s) => CORE_CENTER.includes(s) && after.get(s as Square)?.color !== (mover === 'w' ? 'b' : 'w'));
    if (guards.length > 0) {
      const g = andList(guards); // no slice (G4.5) — CORE_CENTER is four squares
      out.push({
        id: 'center',
        weight: 55,
        led: `supports the center, guarding ${g}`,
        selfContained: `supports the center with the pawn to ${mv.to}, guarding ${g}`,
        imperative: `support the center — the pawn to ${mv.to} guards ${g}`,
        pointer: `support the center with a pawn that guards ${g}`,
        squares: [mv.to, ...guards],
      });
    }
  } else if (mv.piece !== 'p' && mv.piece !== 'k' && rankOf(mv.from) !== homeRank && !out.some((f) => f.id === 'development' || f.id === 'outpost')
    // NOT IN AN ENDING, for every consumer (Learn walk 2026-10-01: "the best
    // move is Rg5 — it takes aim at the center, hitting d5 and e5" in a rook
    // ending; the filter lived in one caller and the question lane missed it).
    && !isEndgameByMaterial(fenBefore)) {
    // A square holding the mover's OWN piece is defended, not "hit" — "Qf5
    // takes aim at the center, hitting d5 and e4 and e5" named three of Black's
    // own pawns (Blumenfeld walk F19).
    const eyes = eyesCenter(after, mv.to, mover).filter((s) => CORE_CENTER.includes(s) && after.get(s as Square)?.color !== mover);
    // Each square WITH its role, or the clause is not said (2026-10-15).
    const named = eyes.length >= 2 ? namedSquares(after, eyes, mover, 'the') : null;
    if (named) { // a THRESHOLD, not a cap — two core squares is the bar
      const hit = named;
      out.push({
        id: 'center',
        weight: 52,
        led: `takes aim at the center, hitting ${hit}`,
        selfContained: `repositions the ${PIECE_NAME[mv.piece]} to take aim at ${hit}`,
        imperative: `take aim at the center, hitting ${hit}`,
        pointer: `bring your ${PIECE_NAME[mv.piece]} round to take aim at ${hit}`,
        squares: [mv.to, ...squaresWithRole(after, eyes, mover, 'the')],
        // The center's REASON is the pawn center's ("pieces behind a strong
        // center reach either wing") — said of Qa4+ and Qg4+ (clean-pass walks
        // 2026-10-03/04) it explained a queen check with a pawn-structure rule.
        // A piece aiming at the center carries no borrowed reason.
        reason: null,
      });
    }
  }

  // ── OPEN FILE — a rook (or queen) onto an open / half-open file: the file
  //    where a rook belongs.
  // A rook already on the file does not "take" it by sliding along it (manual
  // claim check 2026-09-30, item 11: Rd8-d7 "takes the half-open d-file").
  // DOUBLING (Danya: "you swing the back rook down to a3, doubling", "doubling
  // rooks on the b-file"): the rook lands next to another rook of the
  // mover's on its file or rank with nothing between, and they were not
  // doubled there before. Its own home rank is only connecting.
  const doubled = mv.piece === 'r' ? doubledWith(after, mv.to, mover) : null;
  const wasDoubled = mv.piece === 'r' && doubled ? doubledWith(new Chess(fenBefore), mv.from, mover)?.line === doubled.line : false;
  const ordinal = (r: number): string => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][r - 1] ?? `${r}th`;
  const doubledAt = doubled?.with ?? mv.to;
  const doubleWords = doubled && !wasDoubled
    ? (doubled.line === 'file' ? `the ${fileOf(mv.to)}-file` : `the ${ordinal(mover === 'w' ? Number(mv.to[1]) : 9 - Number(mv.to[1]))} rank`)
    : null;
  if (doubleWords && fileOf(mv.from) === fileOf(mv.to)) {
    out.push({
      id: 'open-file',
      weight: phase === 'endgame' ? 60 : 72,
      led: `doubles your rooks on ${doubleWords}`,
      selfContained: `puts the second rook beside the first on ${doubleWords}, so they work together`,
      imperative: `double your rooks on ${doubleWords}`,
      pointer: `double your rooks on ${doubleWords}`,
      squares: [mv.to, doubledAt],
    });
  }
  if ((mv.piece === 'r' || mv.piece === 'q') && fileOf(mv.from) !== fileOf(mv.to)) {
    const openness = fileOpenness(after, fileOf(mv.to), mover);
    if (!openness && doubleWords) {
      out.push({
        id: 'open-file',
        weight: phase === 'endgame' ? 60 : 72,
        led: `doubles your rooks on ${doubleWords}`,
        selfContained: `puts the second rook beside the first on ${doubleWords}, so they work together`,
        imperative: `double your rooks on ${doubleWords}`,
        pointer: `double your rooks on ${doubleWords}`,
        squares: [mv.to, doubledAt],
      });
    }
    if (openness) {
      const name = PIECE_NAME[mv.piece];
      const fileName = `${fileOf(mv.to)}-file`;
      // Said after the move's SAN: a capture's SAN already says "takes"
      // ("Rxf5 — it takes the open f-file" was "rook takes f5, it takes…",
      // David 2026-10-30), so a capture seizes the file.
      const take = mv.captured ? 'seizes' : 'takes';
      out.push({
        id: 'open-file',
        weight: phase === 'endgame' ? 60 : 72,
        // A file is where a ROOK belongs; a queen merely uses it.
        led: mv.piece === 'r'
          ? (doubleWords ? (doubled?.line === 'file' ? `doubles your rooks on the ${openness} ${fileName}` : `${take} the ${openness} ${fileName}, and doubles your rooks on ${doubleWords}`) : `${take} the ${openness} ${fileName}${fileTarget(after, mv.to, mover) ?? (developmentDone(after, mover) ? ' — your minor pieces are out and your king is castled, so the rooks come to the open files next' : ', where the rook belongs')}`)
          : `${take} the ${openness} ${fileName}`,
        selfContained: `brings the ${name} to the ${openness} ${fileName}`,
        imperative: mv.piece === 'r' ? `take the ${openness} ${fileName}, where the rook belongs` : `take the ${openness} ${fileName} with the queen`,
        pointer: `put your ${name} on the ${openness} ${fileName}`,
        squares: [mv.to],
        // The rule's reason is about a ROOK (walk oct3a: "Your Qc8 takes the
        // half-open c-file — a rook needs an open file"); a queen carries none.
        ...(mv.piece === 'q' ? { reason: null } : {}),
      });
    }
  }

  // ── KING ACTIVITY — in the endgame the king is a fighting piece. A king step
  //    toward the center (higher relative rank, or toward the d/e files).
  if (mv.piece === 'k' && phase === 'endgame') {
    // TOWARD THE CENTRE means CLOSER TO IT — king steps to d4/e4/d5/e5
    // (review walk 1500, 2026-09-26: Kf2-g3 "marches your king toward the
    // center"; it moved up a rank and away by a file, no nearer at all).
    if (centreDistance(mv.to) < centreDistance(mv.from)) {
      out.push({
        id: 'king-activity',
        weight: 88,
        led: `marches your king toward the center, where it fights in the endgame`,
        selfContained: `activates the king toward the center, a fighting piece in the endgame`,
        imperative: `march your king toward the center — in the endgame it is a fighting piece`,
        pointer: `march your king from ${mv.from} toward the center — in the endgame it is a fighting piece`,
        squares: [mv.to],
      });
    }
  }

  // ── PROMOTION — the most consequential thing a pawn can do (prod, 2026-09-13).
  //
  // A user pushed to h8 and heard the SAME sentence as the move before it:
  //   "Your pawn to h7 — pushes your passed pawn — passed pawns must be pushed."
  //   "Your pawn to h8 — pushes your passed pawn — passed pawns must be pushed."
  // h8 is a PROMOTION. This file had zero promotion handling, so an 8th-rank
  // arrival fell into the passed-pawn branch below and the coach narrated a new
  // queen as a pawn push.
  //
  // Weight 90 — above every other fundamental here, because nothing a pawn does
  // outranks becoming a queen. Emitted BEFORE passed-pawn so it leads, and the
  // passed-pawn branch is skipped on the same move (both would be about the
  // same pawn, and the promotion is the better statement of it).
  const promotedTo = mv.promotion
    ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[mv.promotion as 'q' | 'r' | 'b' | 'n']
    : null;
  if (promotedTo) {
    out.push({
      id: 'promotion',
      weight: 90,
      led: promotedTo === 'queen'
        ? `promotes — your pawn is a queen now`
        : `promotes to ${withArticle(promotedTo)} — underpromotion, chosen on purpose`,
      selfContained: `promotes on ${mv.to} — the pawn becomes ${withArticle(promotedTo)}`,
      imperative: `push it through and promote`,
      pointer: `push your ${mv.from[0]}-pawn through to promote`,
      squares: [mv.to],
    });
  }

  // ── PASSED PAWN — push a passer; passed pawns must be pushed. Only once the
  //    passer is actually ADVANCED (past its own half) — a first nudge from the
  //    2nd/3rd rank while rooks are still on isn't yet the "push the passer"
  //    moment, and calling it one is noise.
  if (!promotedTo && mv.piece === 'p' && relRank(mv.to, mover) >= 4 && isPassedPawn(after, mv.to, mover)) {
    out.push({
      id: 'passed-pawn',
      weight: phase === 'endgame' ? 84 : 62,
      led: `pushes your passed pawn — passed pawns must be pushed`,
      selfContained: `pushes the passed pawn to ${mv.to} — passed pawns must be pushed`,
      imperative: `push your passed pawn — passed pawns must be pushed`,
      pointer: `push your passed ${mv.from[0]}-pawn — passed pawns must be pushed`,
      squares: [mv.to],
    });
  }

  // ── PROPHYLAXIS — a quiet pawn push that DENIES an enemy minor an active
  //    square (h3 taking g4 from a bishop/knight). Strictly verified: an enemy
  //    minor must actually be able to reach the newly-guarded square (else the
  //    claim is invented — the Italian's h3 is LUFT, not "stops …Bg4", because
  //    no black minor can reach g4). Only a square deep in the mover's half
  //    (relRank ≥ 5 for the enemy) counts as a real incursion square.
  const enemy: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
  if (mv.piece === 'p' && !mv.captured) {
    for (const s of pawnAttackSquares(mv.to, mover)) {
      if (after.get(s as Square)) continue; // occupied — not a denied empty square
      if (relRank(s, enemy) < 5) continue;  // not deep enough in our half to matter
      let deniers: Array<'n' | 'b'> = [];
      try {
        const b = new Chess(fenBefore);
        deniers = b
          .attackers(s as Square, enemy)
          .map((sq) => b.get(sq)?.type)
          .filter((t): t is 'n' | 'b' => t === 'n' || t === 'b');
      } catch { deniers = []; }
      if (deniers.length > 0) {
        const pieceName = PIECE_NAME[deniers[0]];
        out.push({
          id: 'prophylaxis',
          weight: 50,
          led: `takes the ${s} square away from their ${pieceName}`,
          selfContained: `plays ${mv.to}, denying their ${pieceName} the ${s} square`,
          imperative: `deny their ${pieceName} the ${s} square`,
          pointer: `take the ${s} square away from their ${pieceName}`,
          squares: [mv.to, s],
        });
        break; // one denial clause is enough
      }
    }
  }

  // ── THE HEAD-TO-HEAD STOP (mirror PmStO-m1Eu4 #89 …e5, #177 …g5): the
  //    pawn steps right in front of a pawn of theirs, which could have come
  //    to that square a move ago and hit a piece of the mover's from there.
  //    Now it cannot advance, and no pawn of theirs can take the blocker.
  if (mv.piece === 'p' && !mv.captured && !out.some((f) => f.id === 'prophylaxis')) {
    const dir = mover === 'w' ? 1 : -1;
    const ahead = `${mv.to[0]}${Number(mv.to[1]) + dir}` as Square;
    const theirPawn = after.get(ahead);
    // …and no pawn of theirs can take the blocker away.
    const blockerHit = after.attackers(mv.to as Square, enemy).some((sq) => after.get(sq)?.type === 'p');
    if (theirPawn && theirPawn.type === 'p' && theirPawn.color === enemy && !blockerHit) {
      try {
        const pre = new Chess(fenBefore);
        // from mv.to their pawn would hit these squares (it moves toward the mover's side)
        const worth: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
        const hits: Array<{ sq: string; type: string }> = [];
        for (const sq of pawnAttackSquares(mv.to, enemy)) {
          const c = pre.get(sq as Square);
          if (c && c.color === mover && c.type !== 'p' && c.type !== 'k') hits.push({ sq, type: c.type });
        }
        hits.sort((a, b) => (worth[b.type] ?? 0) - (worth[a.type] ?? 0));
        if (hits.length > 0) {
          const h = hits[0];
          const nm = PIECE_NAME[h.type];
          out.push({
            id: 'prophylaxis',
            weight: 50,
            led: `stops their pawn on ${ahead}: it can no longer come to ${mv.to}, where it would hit your ${nm} on ${h.sq}`,
            selfContained: `plays ${mv.to}, so their pawn on ${ahead} can never come to ${mv.to} and hit the ${nm} on ${h.sq}`,
            imperative: `stop their pawn on ${ahead} before it comes to ${mv.to}`,
            pointer: `block their pawn on ${ahead} before it hits your ${nm} on ${h.sq}`,
            squares: [mv.to, ahead, h.sq],
          });
        }
      } catch { /* no read */ }
    }
  }

  // ── PROPHYLAXIS BY A PIECE (Danya gold, 2026-12-07: "Qc2, stopping …Bf5";
  //    "…Qd6 stops Bf4"). The move's piece newly covers a square that a minor
  //    of theirs could develop to safely a move ago, and landing there now
  //    loses material — read on the board as if they were to move, before and
  //    after (the same exchange read the pawn version needs no engine for).
  if (mv.piece !== 'p' && mv.piece !== 'k' && !out.some((f) => f.id === 'prophylaxis')) {
    const flip = (fen: string): string | null => { const p2 = fen.split(' '); if (p2.length < 4) return null; p2[1] = enemy; p2[3] = '-'; return p2.join(' '); };
    const asThemBefore = flip(fenBefore);
    const asThemAfter = flip(after.fen());
    try {
      if (asThemBefore && asThemAfter) {
        const bB = new Chess(asThemBefore);
        const bA = new Chess(asThemAfter);
        const pre = new Chess(fenBefore);
        const hit = (to: string): boolean => after.attackers(to as Square, mover).includes(mv.to as Square) && !pre.attackers(to as Square, mover).includes(mv.from as Square);
        const landLoses = (b: Chess, m: { from: string; to: string }): boolean | null => {
          const c = new Chess(b.fen());
          try { c.move({ from: m.from, to: m.to }); } catch { return null; }
          return legalSeeGainFor(c.fen(), m.to as Square, mover) > 0;
        };
        const homeRank = enemy === 'w' ? '1' : '8';
        for (const em of bA.moves({ verbose: true })) {
          // a minor still at home, or a knight jumping to a central square (his
          // "…Nd7 before …Nf6 so White cannot play Ne5")
          const central = 'cdef'.includes(em.to[0]) && '3456'.includes(em.to[1]);
          if ((em.piece !== 'n' && em.piece !== 'b') || em.captured || (em.from[1] !== homeRank && !(em.piece === 'n' && central))) continue;
          if (!hit(em.to)) continue;
          if (!bB.moves({ verbose: true }).some((x) => x.from === em.from && x.to === em.to)) continue;
          if (landLoses(bB, em) !== false || landLoses(bA, em) !== true) continue;
          const pieceName = em.piece === 'n' ? 'knight' : 'bishop';
          out.push({
            id: 'prophylaxis',
            weight: 50,
            led: `takes the ${em.to} square away from their ${pieceName}`,
            selfContained: `covers ${em.to}, denying their ${pieceName} the ${em.to} square`,
            imperative: `deny their ${pieceName} the ${em.to} square`,
            pointer: `take the ${em.to} square away from their ${pieceName}`,
            squares: [mv.to, em.to],
          });
          break;
        }
      }
    } catch { /* no read */ }
  }

  // ── THE OPEN FILE'S ENTRY SQUARES (mirror PmStO-m1Eu4 #163 …Ke7, #199
  //    …Bc6): with the queens off, a king or minor newly guards empty squares
  //    of an open file on the mover's own first two ranks, and a rook of
  //    theirs stands on that file (nothing but its own pieces between) or can
  //    reach it in one move: the squares a rook would come in by.
  if ((mv.piece === 'k' || mv.piece === 'n' || mv.piece === 'b') && !out.some((f) => f.id === 'prophylaxis')) {
    try {
      const pre = new Chess(fenBefore);
      const queens = after.board().flat().some((c) => c?.type === 'q');
      const p2 = after.fen().split(' '); p2[1] = enemy; p2[3] = '-';
      const asThem = new Chess(p2.join(' '));
      const ownRanks = mover === 'w' ? ['1', '2'] : ['8', '7'];
      const pawnOnFile = (f: string): boolean => after.board().flat().some((c) => c?.type === 'p' && c.square[0] === f);
      // A rook of theirs comes down the file to `target`: it stands on the
      // file, or reaches it in one move, at a square farther from the mover's
      // side than `target`, with nothing of the mover's and no pawn between.
      const rookComes = (f: string, target: string): number => {
        const tr = Number(target[1]);
        const beyond = (r: number): boolean => (mover === 'w' ? r > tr : r < tr);
        const clearTo = (from: string): boolean => {
          const dir = tr > Number(from[1]) ? 1 : -1;
          for (let r = Number(from[1]) + dir; r !== tr; r += dir) {
            const x = after.get(`${f}${r}` as Square);
            if (x && (x.color === mover || x.type === 'p')) return false;
          }
          return true;
        };
        let n = 0;
        for (const c of after.board().flat()) {
          if (!c || c.color !== enemy || c.type !== 'r') continue;
          const arrivals = c.square[0] === f ? [c.square] : asThem.moves({ square: c.square, verbose: true }).filter((m) => m.to[0] === f && !m.captured).map((m) => m.to);
          if (arrivals.some((a) => beyond(Number(a[1])) && clearTo(a))) n += 1;
        }
        return n;
      };
      if (!queens) {
        const byFile = new Map<string, string[]>();
        for (const f of 'abcdefgh') for (const r of ownRanks) {
          const sq = `${f}${r}` as Square;
          if (after.get(sq) || pawnOnFile(f)) continue;
          if (!after.attackers(sq, mover).includes(mv.to as Square)) continue;
          if (sq === mv.from || pre.attackers(sq, mover).includes(mv.from as Square)) continue;
          byFile.set(f, [...(byFile.get(f) ?? []), sq]);
        }
        for (const [f, sqs] of byFile) {
          const rooks = rookComes(f, sqs[0]);
          if (rooks === 0) continue;
          const sorted = [...sqs].sort();
          const list = andList(sorted);
          out.push({
            id: 'prophylaxis',
            weight: 50,
            led: `guards ${list}, the ${sorted.length === 1 ? 'square' : 'squares'} where their ${rooks === 1 ? 'rook' : 'rooks'} would come in down the open ${f}-file`,
            selfContained: `brings the ${PIECE_NAME[mv.piece]} to guard ${list}, the way in for their ${rooks === 1 ? 'rook' : 'rooks'} down the open ${f}-file`,
            imperative: `guard ${list}, where their ${rooks === 1 ? 'rook' : 'rooks'} would come in down the open ${f}-file`,
            pointer: `cover ${list} against their ${rooks === 1 ? 'rook' : 'rooks'} on the open ${f}-file`,
            squares: [mv.to, ...sorted],
          });
          break;
        }
      }
    } catch { /* no read */ }
  }

  // ── ONE MOVE, TWO GUARDS (his "Qe7 guards both f7 and c5: a defensive
  //    fork"). Two units of the mover's that the opponent could win before
  //    the move (read as if they were to move), guarded by the moved piece
  //    now and no longer won.
  if (mv.piece !== 'k' && !after.isCheckmate()) {
    try {
      const flip = (fen: string): string | null => { const p2 = fen.split(' '); if (p2.length < 4) return null; p2[1] = enemy; p2[3] = '-'; return p2.join(' '); };
      const fb = flip(fenBefore);
      const fa = flip(after.fen());
      const pre = new Chess(fenBefore);
      if (fb && fa && !pre.inCheck()) {
        const saved: Array<{ sq: string; type: string }> = [];
        for (const row of after.board()) for (const c of row) {
          if (!c || c.color !== mover || c.type === 'k' || c.square === mv.to) continue;
          if (!after.attackers(c.square, mover).includes(mv.to as Square)) continue;
          if (pre.attackers(c.square, mover).includes(mv.from as Square)) continue;
          if (legalSeeGainFor(fb, c.square, enemy) <= 0) continue;
          if (legalSeeGainFor(fa, c.square, enemy) > 0) continue;
          saved.push({ sq: c.square, type: c.type });
        }
        if (saved.length >= 2) {
          const [a, b] = saved;
          const nm = (t: string): string => PIECE_NAME[t] ?? 'piece';
          out.push({
            id: 'guards-two',
            weight: 52,
            led: `guards two pieces at once: your ${nm(a.type)} on ${a.sq} and your ${nm(b.type)} on ${b.sq}`,
            selfContained: `guards both your ${nm(a.type)} on ${a.sq} and your ${nm(b.type)} on ${b.sq}, which they were winning`,
            imperative: `guard both your ${nm(a.type)} on ${a.sq} and your ${nm(b.type)} on ${b.sq} with one move`,
            pointer: `find the one move that guards your ${nm(a.type)} on ${a.sq} and your ${nm(b.type)} on ${b.sq}`,
            squares: [mv.to, a.sq, b.sq],
          });
        }
      }
    } catch { /* no read */ }
  }

  // ── A PAWN TAKES OVER A GUARD (mirror 1671V8LrEwk #56: …c6 guards d5, the
  //    job the bishop on e6 was tied to): a pawn move newly guards a unit of
  //    the mover's that the other side hits, a unit whose only guard before
  //    was one piece that could not leave it (taking the piece's guard away
  //    loses the unit by the exchange count); now the pawn holds it alone, so
  //    the piece is free.
  if (mv.piece === 'p' && !mv.captured && !after.isCheckmate()) {
    try {
      const flip = (fen: string): string | null => { const p2 = fen.split(' '); if (p2.length < 4) return null; p2[1] = enemy; p2[3] = '-'; return p2.join(' '); };
      const pre = new Chess(fenBefore);
      const without = (b: Chess, sq: string): string | null => { const c2 = new Chess(b.fen()); c2.remove(sq as Square); return flip(c2.fen()); };
      for (const row of after.board()) for (const c of row) {
        if (!c || c.color !== mover || c.type === 'k' || c.square === mv.to) continue;
        if (!after.attackers(c.square, mover).includes(mv.to as Square)) continue;
        if (after.attackers(c.square, enemy).length === 0) continue;
        const was = pre.attackers(c.square, mover);
        if (was.length !== 1) continue;
        const g = pre.get(was[0]);
        if (!g || g.type === 'p' || g.type === 'k') continue;
        const fb = without(pre, was[0]); const fa = without(after, was[0]);
        if (!fb || !fa) continue;
        if (legalSeeGainFor(fb, c.square, enemy) <= 0) continue; // the piece was not needed there
        if (legalSeeGainFor(fa, c.square, enemy) > 0) continue; // the pawn alone does not hold it
        const nm = (t: string): string => PIECE_NAME[t] ?? 'piece';
        out.push({
          id: 'guard-handover',
          weight: 54,
          led: `takes over the guard of your ${nm(c.type)} on ${c.square} from your ${nm(g.type)} on ${was[0]}, so the ${nm(g.type)} is no longer tied to it`,
          selfContained: `lets the pawn on ${mv.to} guard your ${nm(c.type)} on ${c.square}, so your ${nm(g.type)} on ${was[0]} is no longer tied to it`,
          imperative: `let a pawn take over the guard of your ${nm(c.type)} on ${c.square}, freeing your ${nm(g.type)} on ${was[0]}`,
          pointer: `find the pawn move that guards your ${nm(c.type)} on ${c.square} instead of your ${nm(g.type)} on ${was[0]}`,
          squares: [mv.to, c.square, was[0]],
        });
        break;
      }
    } catch { /* no read */ }
  }

  // ── A PAWN BEHIND THE HIT (mirror 1671V8LrEwk #50, …Na5 hits the queen on
  //    b3 from a square the b6 pawn guards): a quiet knight, bishop or rook
  //    move hits a piece of theirs worth more, its landing square guarded by
  //    a pawn of the mover's; two or more of the hit piece's safe moves go
  //    to squares that hit back at it, and none of them can take it.
  if ((mv.piece === 'n' || mv.piece === 'b' || mv.piece === 'r') && !mv.captured && !after.inCheck()) {
    try {
      const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
      const guard = after.attackers(mv.to as Square, mover).find((sq) => after.get(sq)?.type === 'p');
      const asMover = (() => { const p2 = after.fen().split(' '); p2[1] = mover; p2[3] = '-'; try { return new Chess(p2.join(' ')); } catch { return null; } })();
      const hit = guard && asMover ? asMover.moves({ verbose: true }).find((x) => x.from === mv.to && x.captured && x.captured !== 'k' && (V[x.captured] ?? 0) > (V[mv.piece] ?? 0)) : undefined;
      if (guard && hit) {
        const back = after.moves({ verbose: true }).filter((x) => x.from === hit.to && x.to !== mv.to).filter((x) => {
          const c2 = new Chess(after.fen()); c2.move({ from: x.from, to: x.to, promotion: x.promotion });
          return c2.attackers(mv.to as Square, enemy).includes(x.to as Square) && landingIsSafe(c2.fen(), x.to as Square);
        }).map((x) => x.to).sort();
        if (back.length >= 2 && back.length <= 4) {
          const nm = (t: string): string => PIECE_NAME[t] ?? 'piece';
          out.push({
            id: 'guarded-landing',
            weight: 48,
            led: `lands on ${mv.to}, where your pawn on ${guard} guards it: when their ${nm(hit.captured as string)} steps to ${orList(back)} it hits your ${nm(mv.piece)} but cannot take it`,
            selfContained: `puts your ${nm(mv.piece)} on ${mv.to}, guarded by your pawn on ${guard}, so their ${nm(hit.captured as string)} cannot take it from ${orList(back)}`,
            imperative: `hit their ${nm(hit.captured as string)} from a square a pawn guards`,
            pointer: `find the square from which your ${nm(mv.piece)} hits their ${nm(hit.captured as string)} and a pawn guards it`,
            squares: [mv.to, guard, hit.to],
          });
        }
      }
    } catch { /* no read */ }
  }

  // ── WHICH ROOK (mirror 1671V8LrEwk #62, …Rfe8 and not …Rae8): a quiet rook
  //    move to a square the other rook could also reach; had the other rook
  //    gone, this one would have no legal move left (shut in behind its own
  //    pawns and king), while the rook left behind now keeps two or more.
  if (mv.piece === 'r' && !mv.captured && !after.inCheck()) {
    try {
      const pre = new Chess(fenBefore);
      const alt = pre.moves({ verbose: true }).find((x) => x.piece === 'r' && x.to === mv.to && x.from !== mv.from);
      if (alt) {
        const asMover = (fen: string): Chess | null => { const p2 = fen.split(' '); p2[1] = mover; p2[3] = '-'; try { return new Chess(p2.join(' ')); } catch { return null; } };
        const nowB = asMover(after.fen());
        const altC = new Chess(fenBefore); altC.move({ from: alt.from, to: alt.to });
        const altB = asMover(altC.fen());
        const keeps = nowB ? nowB.moves({ verbose: true }).filter((x) => x.from === alt.from).map((x) => x.to) : [];
        const shut = altB ? altB.moves({ verbose: true }).filter((x) => x.from === mv.from).length : 1;
        if (shut === 0 && keeps.length >= 2) {
          const altSan = mover === 'b' ? `…${alt.san}` : alt.san;
          const kept = keeps.length <= 4 ? andList(keeps) : `${keeps.length} squares`;
          out.push({
            id: 'right-rook',
            weight: 50,
            led: `sends the rook from ${mv.from}: after ${altSan} that rook would have no move at all, while the rook on ${alt.from} still has ${kept}`,
            selfContained: `sends the rook from ${mv.from}, not the one on ${alt.from}: after ${altSan} the rook on ${mv.from} would have no move at all, while now the rook on ${alt.from} still has ${kept}`,
            imperative: `take the file with the rook on ${mv.from}, the one that would otherwise be shut in`,
            pointer: `find which rook belongs on ${mv.to}: one of them would be left with no move`,
            squares: [mv.from, mv.to, alt.from],
          });
        }
      }
    } catch { /* no read */ }
  }

  // ── WHICH PIECE TAKES (his "recapture d4 with the knight: the bishop is
  //    pinned"): the move takes on a square another piece of the mover's also
  //    eyes, but that piece is pinned to its king and cannot take there.
  if (mv.captured) {
    try {
      const pre = new Chess(fenBefore);
      if (pre.inCheck()) throw new Error('check');
      const legalFrom = new Set(pre.moves({ verbose: true }).filter((x) => x.to === mv.to && x.captured).map((x) => x.from));
      const stuck = pre.attackers(mv.to as Square, mover).find((f) => f !== mv.from && !legalFrom.has(f) && pre.get(f)?.type !== 'k');
      if (stuck) {
        const t = pre.get(stuck)!.type;
        const nm = PIECE_NAME[t] ?? 'piece';
        const mvn = PIECE_NAME[mv.piece] ?? 'piece';
        out.push({
          id: 'recapture-pinned',
          weight: 44,
          led: `takes with the ${mvn} — your ${nm} on ${stuck} is pinned and cannot take on ${mv.to}`,
          selfContained: `takes on ${mv.to} with the ${mvn}: your ${nm} on ${stuck} is pinned to your king`,
          imperative: `take on ${mv.to} with a piece that is free — your ${nm} on ${stuck} is pinned`,
          pointer: `see which piece can really take on ${mv.to}: your ${nm} on ${stuck} is pinned`,
          squares: [mv.to, stuck],
        });
      }
    } catch { /* no read */ }
  }

  // THE MOVE UNPINS lives in purposeIdeas.unpin (one computer, 2026-12-07 dedupe).

  // ── THE X-RAY (his "Re1 x-rays the black queen on e7"): the moved rook,
  //    bishop or queen lines up on their queen or king through one or two
  //    pieces standing between — when those move, the line is open.
  if (['r', 'b', 'q'].includes(mv.piece) && !after.inCheck()) {
    // read by the board's own x-ray finder (positionReadingService.findXrays, latent:
    // the line through one or two pieces of either colour), never a private ray walk
    const lines: Array<{ between: string[]; sq: string; type: string }> = [];
    for (const x of findXrays(after.fen(), mover as 'w' | 'b', { latent: true })) {
      if (x.slider === mv.to) lines.push({ between: x.between ?? [x.blocker], sq: x.target, type: x.targetPiece });
    }
    const hit = lines[0];
    if (hit) {
      const between = hit.between;
      const tn = hit.type === 'q' ? 'queen' : 'king';
      out.push({
        id: 'x-ray',
        weight: 40,
        led: `lines up on their ${tn} on ${hit.sq} through ${andList(between)}: when ${between.length > 1 ? 'those pieces move' : 'that piece moves'}, the ${tn} is hit`,
        selfContained: `x-rays their ${tn} on ${hit.sq} through ${andList(between)}`,
        imperative: `line up on their ${tn} on ${hit.sq}, even through pieces`,
        pointer: `put a piece on the line of their ${tn} on ${hit.sq}`,
        squares: [mv.to, ...between, hit.sq],
      });
    }
  }

  // ── MATE IF IT MOVES (his "Rd1 switches to the d-file: if the knight
  //    moves, mate on d8"): a piece of theirs that, were it gone from its
  //    square, would let the moved piece mate in one — a mate that is not
  //    there with it in place, and was not there before the move.
  if (mv.piece !== 'k' && mv.piece !== 'p' && !after.inCheck()) {
    try {
      const asMover = (fen: string): string => { const p2 = fen.split(' '); p2[1] = mover; p2[3] = '-'; return p2.join(' '); };
      const mates = (fen: string): string | null => {
        const b = new Chess(fen);
        for (const x of b.moves({ verbose: true })) { if (x.from !== mv.to) continue; b.move(x); const m8 = b.isCheckmate(); b.undo(); if (m8) return x.san; }
        return null;
      };
      if (!mates(asMover(after.fen()))) {
        for (const row of after.board()) {
          let done = false;
          for (const c of row) {
            if (!c || c.color !== enemy || c.type === 'k' || c.type === 'p') continue;
            const b = new Chess(asMover(after.fen()));
            b.remove(c.square);
            let san: string | null = null;
            try { san = mates(b.fen()); } catch { san = null; }
            if (!san) continue;
            // every move it has lets a mate in: none of them still covers it
            const em = new Chess(after.fen());
            const its = em.turn() === enemy ? em.moves({ verbose: true }).filter((x) => x.from === c.square) : [];
            if (its.length === 0 || its.some((x) => { em.move(x); let ok = false; try { ok = !!mates(asMover(em.fen())); } catch { ok = false; } em.undo(); return !ok; })) continue;
            const nm = PIECE_NAME[c.type] ?? 'piece';
            out.push({
              id: 'mate-if-moves',
              weight: 56,
              led: `ties their ${nm} on ${c.square} down: if it moves, ${san.replace('#', '')} is mate`,
              selfContained: `pins their ${nm} on ${c.square} to the mate behind it: if it moves, ${san} mates`,
              imperative: `tie their ${nm} on ${c.square} to a mate behind it`,
              pointer: `find the line where their ${nm} on ${c.square} is all that stops a mate`,
              squares: [mv.to, c.square],
            });
            done = true;
            break;
          }
          if (done) break;
        }
      }
    } catch { /* no read */ }
  }

  // ── CUTS THE GUARD (his "Nf6 blocks the queen-bishop connection", "Na5
  //    breaks its link with the bishop"): the moved piece stands between a
  //    rook, bishop or queen of theirs and a unit of theirs it guarded, and
  //    that unit, now without the guard, is there for the mover to win.
  try {
    const pre = new Chess(fenBefore);
    const p2 = after.fen().split(' '); p2[1] = mover; p2[3] = '-';
    const asMover = p2.join(' ');
    const between = (a: string, b: string, x: string): boolean => {
      const df = Math.sign(b.charCodeAt(0) - a.charCodeAt(0)); const dr = Math.sign(Number(b[1]) - Number(a[1]));
      for (let f = a.charCodeAt(0) + df, r = Number(a[1]) + dr; `${String.fromCharCode(f)}${r}` !== b && f >= 97 && f <= 104 && r >= 1 && r <= 8; f += df, r += dr) if (`${String.fromCharCode(f)}${r}` === x) return true;
      return false;
    };
    let found = false;
    for (const row of pre.board()) {
      if (found) break;
      for (const u of row) {
        if (!u || u.color !== enemy || u.type === 'k' || u.square === mv.to) continue;
        const guardSq = pre.attackers(u.square, enemy).find((g) => ['r', 'b', 'q'].includes(pre.get(g)?.type ?? '') && between(g, u.square, mv.to) && !after.attackers(u.square, enemy).includes(g));
        if (!guardSq || !after.attackers(u.square, mover).length) continue;
        if (legalSeeGainFor(fenBefore.split(' ')[1] === mover ? (() => { const q = fenBefore.split(' '); q[3] = '-'; return q.join(' '); })() : fenBefore, u.square, mover) > 0) continue;
        if (legalSeeGainFor(asMover, u.square, mover) <= 0) continue;
        const gn = PIECE_NAME[pre.get(guardSq)!.type] ?? 'piece';
        const un = PIECE_NAME[u.type] ?? 'piece';
        out.push({
          id: 'cuts-guard',
          weight: 54,
          led: `cuts their ${gn} on ${guardSq} off from their ${un} on ${u.square}, which is loose now`,
          selfContained: `steps between their ${gn} and their ${un} on ${u.square}, leaving the ${un} without that guard`,
          imperative: `cut the line from their ${gn} to their ${un} on ${u.square}`,
          pointer: `find the square between their ${gn} and the ${un} it guards`,
          squares: [mv.to, guardSq, u.square],
        });
        found = true;
        break;
      }
    }
  } catch { /* no read */ }

  // ── READIES A DEVELOPING MOVE (his "with g4 covered, the dark bishop can
  //    develop to e3"): a knight or bishop of the mover's still at home could
  //    not land on a square before the move without losing material, and can
  //    after it. An opening idea: development, not a late-game regroup.
  if (!after.inCheck() && Number(fenBefore.split(' ')[5] ?? '99') <= 20) {
    try {
      const flipM = (fen: string): string => { const p2 = fen.split(' '); p2[1] = mover; p2[3] = '-'; return p2.join(' '); };
      const bA = new Chess(flipM(after.fen()));
      const homeRank = mover === 'w' ? '1' : '8';
      for (const x of bA.moves({ verbose: true })) {
        if ((x.piece !== 'n' && x.piece !== 'b') || x.captured || x.from[1] !== homeRank || x.from === mv.from || x.to === mv.to) continue;
        const pre = new Chess(fenBefore);
        let pm;
        try { pm = pre.move({ from: x.from, to: x.to }); } catch { continue; }
        if (!pm || legalSeeGainFor(pre.fen(), x.to as Square, enemy) <= 0) continue;
        const post = new Chess(bA.fen()); post.move({ from: x.from, to: x.to });
        if (legalSeeGainFor(post.fen(), x.to as Square, enemy) > 0) continue;
        const pn = x.piece === 'n' ? 'knight' : 'bishop';
        out.push({
          id: 'readies-development',
          weight: 42,
          led: `makes ${x.to} safe for your ${pn} on ${x.from}: it can develop there next`,
          selfContained: `prepares to develop your ${pn} to ${x.to}, a square it would have lost material on before`,
          imperative: `make ${x.to} safe, then develop your ${pn} there`,
          pointer: `make a square safe for your ${pn} before you develop it`,
          squares: [mv.to, x.from, x.to],
        });
        break;
      }
    } catch { /* no read */ }
  }

  // ── COVERS THE FORK SQUARE (his "from a6 the knight defends c7", "…Bd6
  //    tries to guard c7"): a square their knight could reach and land on
  //    safely before the move, hitting two of the mover's king, queen and
  //    rooks, is one it lands on and loses after the move.
  try {
    const flip = (fen: string): string => { const p2 = fen.split(' '); p2[1] = enemy; p2[3] = '-'; return p2.join(' '); };
    const forks = (fen: string): Array<{ from: string; to: string; hits: string[] }> => {
      const b = new Chess(flip(fen));
      if (b.inCheck()) return [];
      const res: Array<{ from: string; to: string; hits: string[] }> = [];
      for (const x of b.moves({ verbose: true })) {
        if (x.piece !== 'n') continue;
        const c = new Chess(b.fen()); c.move({ from: x.from, to: x.to });
        const f0 = x.to.charCodeAt(0); const r0 = Number(x.to[1]);
        const hits: string[] = [];
        for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
          const f = f0 + df; const r = r0 + dr;
          if (f < 97 || f > 104 || r < 1 || r > 8) continue;
          const q = c.get(`${String.fromCharCode(f)}${r}` as Square);
          if (q && q.color === mover && ['k', 'q', 'r'].includes(q.type)) hits.push(`${String.fromCharCode(f)}${r}`);
        }
        if (hits.length < 2) continue;
        if (legalSeeGainFor(c.fen(), x.to as Square, mover) > 0) continue;
        res.push({ from: x.from, to: x.to, hits });
      }
      return res;
    };
    const was = forks(fenBefore);
    if (was.length > 0) {
      const now = forks(after.fen());
      const gone = was.find((w) => !now.some((n) => n.to === w.to) && after.attackers(w.to as Square, mover).includes(mv.to as Square));
      if (gone) {
        const nm = (sq: string): string => { const q = after.get(sq as Square) ?? new Chess(fenBefore).get(sq as Square); return q ? (PIECE_NAME[q.type] ?? 'piece') : 'piece'; };
        const what = gone.hits.slice(0, 2).map((h) => `${nm(h)}`).join(' and ');
        out.push({
          id: 'covers-fork',
          weight: 55,
          led: `covers ${gone.to}, where their knight would fork your ${what}`,
          selfContained: `guards ${gone.to}, the square their knight on ${gone.from} wanted for a fork`,
          imperative: `cover ${gone.to} before their knight lands there with a fork`,
          pointer: `find the square where their knight forks, and cover it`,
          squares: [mv.to, gone.to, gone.from],
        });
      }
    }
  } catch { /* no read */ }

  // ── TAKE WITH THE PIECE, NOT THE PAWN (his "recapture on b5 with the
  //    knight, not the pawn"): a piece takes where a pawn of the mover's
  //    could take too, and the pawn's capture would stack two of its pawns on
  //    one file.
  if (mv.captured && mv.piece !== 'p') {
    try {
      const pre = new Chess(fenBefore);
      const pawnTake = pre.moves({ verbose: true }).find((x) => x.piece === 'p' && x.to === mv.to && x.captured);
      if (pawnTake) {
        const file = mv.to[0];
        const stacked = pre.board().flat().some((c) => c && c.type === 'p' && c.color === mover && c.square[0] === file);
        // …or the pawn leaves a central square for good (his "recapturing
        // with the bishop on f4 avoids giving Black d5")
        let hole: string | null = null;
        if (!stacked) {
          const pb = new Chess(fenBefore); pb.move({ from: pawnTake.from, to: pawnTake.to });
          const ahead = Number(pawnTake.from[1]) + (mover === 'w' ? 1 : -1);
          for (const df of [-1, 1]) {
            const f = pawnTake.from.charCodeAt(0) + df;
            if (f < 99 || f > 102) continue;
            for (let r = ahead; r >= 1 && r <= 8; r += mover === 'w' ? 1 : -1) {
              const sq = `${String.fromCharCode(f)}${r}`;
              if (Math.abs(r - Number(pawnTake.from[1])) > 2) break;
              if (!isOutpost(pre, sq, enemy, false) && isOutpost(pb, sq, enemy, false) && !isOutpost(after, sq, enemy, false)) { hole = sq; break; }
            }
            if (hole) break;
          }
        }
        if (stacked || hole) {
          const mn = PIECE_NAME[mv.piece] ?? 'piece';
          out.push({
            id: 'recapture-structure',
            weight: 38,
            led: hole ? `takes with the ${mn}, not the pawn: taking with the pawn on ${pawnTake.from} would give them ${hole} for good` : `takes with the ${mn}, not the pawn: taking with the pawn on ${pawnTake.from} would double your pawns on the ${file}-file`,
            selfContained: hole ? `takes on ${mv.to} with the ${mn}, keeping ${hole} covered — the pawn capture would leave it to them` : `takes on ${mv.to} with the ${mn} and keeps your pawns healthy — the pawn capture would double them on the ${file}-file`,
            imperative: `take on ${mv.to} with a piece, not the pawn that would double your pawns`,
            pointer: `see what a pawn recapture on ${mv.to} does to your pawns`,
            squares: hole ? [mv.to, pawnTake.from, hole] : [mv.to, pawnTake.from],
          });
        }
      }
    } catch { /* no read */ }
  }

  // SHUTS IN THEIRS lives in pieceCage (one computer, 2026-12-07 dedupe).

  // TAKES A SQUARE FROM THEIR KING lives in pawnShutsKing (one computer, 2026-12-07 dedupe).

  // ── THE SQUARE, WHILE IT IS FREE (Danya gold: "…Bf5 now, before Bd3 takes
  //    the square away"). A minor developing to a square it lands on safely
  //    now, where one developing move of theirs (a knight or bishop off its
  //    home square) would cover it and make the same move lose material.
  if ((mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === (mover === 'w' ? '1' : '8') && !mv.captured) {
    try {
      const flipB = ((): string | null => { const p2 = fenBefore.split(' '); p2[1] = enemy; p2[3] = '-'; return p2.join(' '); })();
      const bThem = flipB ? new Chess(flipB) : null;
      const homeRank = enemy === 'w' ? '1' : '8';
      if (bThem && legalSeeGainFor(after.fen(), mv.to as Square, enemy) <= 0) {
        for (const x of bThem.moves({ verbose: true })) {
          if ((x.piece !== 'n' && x.piece !== 'b') || x.captured || x.from[1] !== homeRank || x.to === mv.to) continue;
          const c = new Chess(bThem.fen());
          c.move({ from: x.from, to: x.to });
          if (!c.attackers(mv.to as Square, enemy).includes(x.to as Square)) continue;
          const p2 = c.fen().split(' '); p2[1] = mover; p2[3] = '-';
          const d = new Chess(p2.join(' '));
          try { d.move({ from: mv.from, to: mv.to }); } catch { continue; }
          if (legalSeeGainFor(d.fen(), mv.to as Square, enemy) <= 0) continue;
          const pn = mv.piece === 'n' ? 'knight' : 'bishop';
          const xs = `${enemy === 'b' ? '…' : ''}${x.san}`;
          out.push({
            id: 'square-race',
            weight: 46,
            led: `takes ${mv.to} while it is free — after ${xs}, their ${x.piece === 'n' ? 'knight' : 'bishop'} would cover it`,
            selfContained: `puts your ${pn} on ${mv.to} now, before ${xs} would cover the square`,
            imperative: `put your ${pn} on ${mv.to} before ${xs} covers it`,
            pointer: `get your ${pn} to ${mv.to} before ${xs} covers it`,
            squares: [mv.to, x.to],
          });
          break;
        }
      }
    } catch { /* no read */ }
  }

  // ── LUFT — a pawn step in front of the CASTLED king that opens a flight
  //    square off the back rank (guards against the back-rank mate). Verified:
  //    the king sits on its castled square and this pawn shields it.
  if (mv.piece === 'p' && !mv.captured && !out.some((f) => f.id === 'prophylaxis')) {
    const kSq = kingSquare(after, mover);
    const backRank = mover === 'w' ? 1 : 8;
    const kingside = kSq === (mover === 'w' ? 'g1' : 'g8');
    const queenside = kSq === (mover === 'w' ? 'c1' : 'c8') || kSq === (mover === 'w' ? 'b1' : 'b8');
    const shieldFiles = kingside ? ['g', 'h'] : queenside ? ['a', 'b'] : [];
    if (
      kSq && rankOf(kSq) === backRank && shieldFiles.includes(fileOf(mv.to))
      && relRank(mv.to, mover) === 3 && relRank(mv.from, mover) === 2
      // The square the pawn left is the flight square: it must be one the
      // king can step to (Danya PHAm: "a3 gives your king luft" with the king
      // on c1 — a2 is not next to it).
      && Math.abs(fileOf(mv.from).charCodeAt(0) - fileOf(kSq).charCodeAt(0)) <= 1
    ) {
      out.push({
        id: 'luft',
        weight: 46,
        led: `gives your king luft, a flight square off the back rank`,
        selfContained: `makes luft with ${mv.to}, a flight square for the king off the back rank`,
        imperative: `make luft, a flight square for your king off the back rank`,
        pointer: `give your king on ${kSq} a flight square off the back rank`,
        squares: [mv.to, kSq],
      });
    }
  }

  // ── SPACE — a wing pawn advanced past the middle (b4 / a4 / h4 …), grabbing
  //    space on that flank. Center pawns and passers are already named above;
  //    this catches the flank space-grab that otherwise had no "why".
  if (
    mv.piece === 'p' && !mv.captured && relRank(mv.to, mover) >= 4
    && !CENTER.includes(mv.to)
    && !out.some((f) => f.id === 'passed-pawn' || f.id === 'center' || f.id === 'prophylaxis')
  ) {
    const file = fileOf(mv.to);
    const side = ('ab'.includes(file)) ? 'queenside' : ('gh'.includes(file)) ? 'kingside' : null;
    if (side) {
      out.push({
        id: 'space',
        weight: 48,
        led: `grabs space on the ${side}${spaceTaken(after, mv.to, mover)}`,
        selfContained: `advances ${mv.to}, grabbing space on the ${side}`,
        imperative: `grab space on the ${side} with ${mv.to}`,
        pointer: `grab space on the ${side} with your ${file}-pawn`,
        squares: [mv.to],
      });
    }
  }

  const ideas = openingIdeas(fenBefore, after, mv, mover);
  // "Prepares d4" is the better statement of "supports the center, guarding
  // d4" — the same pawn, the same square — so the support clause steps aside.
  const prepared = ideas.find((f) => f.id === 'prepare-break');
  // "Completes your development" already says the piece develops — one
  // development claim per move (Bowdler walk 2026-09-27, 20…Nc6 spoke both,
  // joined by "and").
  const completes = ideas.some((f) => f.id === 'development-complete');
  const kept = out.filter((f) => !(prepared && f.id === 'center' && f.led.startsWith('supports the center')) && !(completes && f.id === 'development'));
  // A PROVEN removal is the better statement of "goes after the only guard":
  // one claim about one guard, so the pressure read steps aside.
  const removed = kept.find((f) => f.id === 'remove-guard');
  kept.push(...ideas.filter((f) => !(removed && f.id === 'attack-defender' && f.squares[1] === removed.squares[1])));
  return kept.sort((a, b) => b.weight - a.weight);
}

/** THE OPENING IDEAS BEYOND "DEVELOP / CENTER" (review audit 2026-09-25,
 *  Carlsen–Caruana Ruy Lopez). Each principle is taught once a game, so after
 *  e4 and Nf3 the moves that followed — Bb5, Ba4, c3, Nbd2, Bc2, Re1 — had no
 *  NEW principle to name and went silent, six owed plies out of twelve. Every
 *  one of them has its own idea, and each is a board test here, never a guess
 *  from the move's name. */
function openingIdeas(
  fenBefore: string,
  after: Chess,
  mv: ReturnType<Chess['move']>,
  mover: 'w' | 'b',
): MoveFundamental[] {
  const out: MoveFundamental[] = [];
  const them: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return out; }
  const homeRank = mover === 'w' ? 1 : 8;
  const isPiece = mv.piece !== 'p' && mv.piece !== 'k';

  // ATTACK THE DEFENDER — the moved piece newly hits an enemy piece that is
  // the ONLY guard of something another of your pieces already attacks.
  if (isPiece && !mv.captured) {
    for (const row of after.board()) {
      let done = false;
      for (const c of row) {
        if (!c || c.color !== them || c.type === 'k' || c.type === 'p') continue;
        if (!after.attackers(c.square, mover).includes(mv.to)) continue;
        if (before.attackers(c.square, mover).includes(mv.from)) continue;
        for (const r2 of after.board()) {
          for (const y of r2) {
            if (!y || y.color !== them || y.type === 'k') continue;
            const guards = after.attackers(y.square, them);
            if (guards.length !== 1 || guards[0] !== c.square) continue;
            const hitters = after.attackers(y.square, mover).filter((sq) => sq !== mv.to);
            if (hitters.length === 0) continue;
            const xName = PIECE_NAME[c.type];
            const yName = y.type === 'p' ? `pawn on ${y.square}` : `${PIECE_NAME[y.type]} on ${y.square}`;
            out.push({
              id: 'attack-defender',
              weight: 78,
              led: `goes after their ${xName} on ${c.square}, the only piece guarding the ${yName}`,
              selfContained: `puts pressure on their ${xName} on ${c.square}, the only guard of the ${yName}`,
              imperative: `go after their ${xName} on ${c.square}, the only guard of the ${yName}`,
              pointer: `go after their ${xName} on ${c.square}, the only guard of the ${yName}`,
              squares: [mv.to, c.square, y.square],
            });
            done = true;
            break;
          }
          if (done) break;
        }
        if (done) break;
      }
      if (done) break;
    }
  }

  // KEEP IT WORKING — a pawn attacked the piece; it steps out of every pawn's
  // reach, and still hits what it hit before.
  if (isPiece && !mv.captured) {
    const pawnHits = (b: Chess, sq: string): boolean =>
      b.attackers(sq as Square, them).some((a) => b.get(a)?.type === 'p');
    if (pawnHits(before, mv.from) && !pawnHits(after, mv.to)) {
      let kept: { name: string; sq: string } | null = null;
      for (const row of after.board()) {
        for (const c of row) {
          if (!c || c.color !== them || c.type === 'p' || c.type === 'k') continue;
          if (after.attackers(c.square, mover).includes(mv.to)
            && before.attackers(c.square, mover).includes(mv.from)) {
            kept = { name: PIECE_NAME[c.type], sq: c.square };
          }
        }
      }
      const name = PIECE_NAME[mv.piece];
      const tail = kept ? ` and keeps the pressure on the ${kept.name} on ${kept.sq}` : `, keeping the ${name} rather than letting the pawn win it`;
      out.push({
        id: 'keep-working',
        weight: 58,
        led: `steps out of the pawn's reach${tail}`,
        selfContained: `steps the ${name} out of the pawn's reach${tail}`,
        imperative: `when a pawn kicks a piece, move it to a square where it still works`,
        pointer: ((pawnSq: string): string => `get your ${name} on ${mv.from} away from their pawn on ${pawnSq}${jobTail(before, after, mv.from, mv.to, mover, pawnSq)}`)(before.attackers(mv.from, them).find((a) => before.get(a)?.type === 'p') ?? ''),
        squares: kept ? [mv.to, kept.sq] : [mv.to],
      });
    }
  }

  // SAVE THE PIECE — a piece their next capture would win (hanging, or hit by
  // something cheaper) steps to a square where taking it no longer wins
  // anything. The pawn case is `keep-working` above; this is every other
  // attacker (review walk 2026-10-01: 4.Be2, the b5 bishop hit by …Bd7 with
  // nothing guarding it, went silent).
  if (isPiece && !mv.captured && !out.some((f) => f.id === 'keep-working')) {
    const won = legalSeeGainFor(fenBefore, mv.from, them);
    if (won > 0 && legalSeeGainFor(after.fen(), mv.to, them) === 0 && seeReadsStanding(after.fen(), mv.to, them)) {
      const hitters = before.attackers(mv.from, them)
        .flatMap((sq) => { const p = before.get(sq); return p ? [{ sq, p }] : []; })
        .sort((a, b) => (MATERIAL_VALUE[a.p.type] ?? 0) - (MATERIAL_VALUE[b.p.type] ?? 0));
      const h = hitters[0];
      if (h?.p) {
        const name = PIECE_NAME[mv.piece];
        const by = h.p.type === 'p' ? `the pawn on ${h.sq}` : `their ${PIECE_NAME[h.p.type]} on ${h.sq}`;
        // WHERE IT GOES TO WORK (A-plan, Learn audit 2026-10-16: "Your knight to
        // e4 saves it from the pawn on f5" three times — a rescue said as a
        // formula). A saved piece that lands hitting something says what.
        const work = ((): string => {
          try {
            const parts = after.fen().split(' '); parts[1] = mover; parts[3] = '-';
            const hit = new Chess(parts.join(' ')).moves({ square: mv.to, verbose: true })
              .filter((m) => m.captured && m.captured !== 'k' && m.captured !== 'p')
              .sort((a, b) => (MATERIAL_VALUE[b.captured ?? 'p'] ?? 0) - (MATERIAL_VALUE[a.captured ?? 'p'] ?? 0))[0];
            if (!hit) return '';
            // The square is the move's own, already named by it ("You go Qg3, …").
            return hit.to === h.sq ? `, and attacks that ${PIECE_NAME[h.p.type]}` : `, and it hits their ${PIECE_NAME[hit.captured ?? 'p']} on ${hit.to}`;
          } catch { return ''; }
        })();
        out.push({
          id: 'keep-working',
          weight: 58,
          // THE PIECE IS NAMED, NOT "it" (Colle replay 2026-11-05: "Neg6 was
          // their move — it would save it from your rook on e1"): the led
          // form is said after "Your Ng6" and after "it would", and in the
          // second the "it" has nothing to point at.
          led: `saves the ${name} from ${by}${work}`,
          selfContained: `saves the ${name} from ${by}${work}`,
          imperative: `move the ${name} away from ${by} before it is taken for nothing`,
          pointer: `get your ${name} on ${mv.from} away from ${by}${jobTail(before, after, mv.from, mv.to, mover, h.sq)}`,
          squares: [mv.from, mv.to, h.sq],
        });
      }
    }
  }

  // STEP THE QUEEN OFF THE FILE — the queens face each other on a file with
  // only pawns between; one pawn exchange there opens it and trades them off.
  // Leaving the file first keeps them on (his 11.Qe1 before e5). Board-only:
  // the file before, the pawns between, the queen off it after.
  if (mv.piece === 'q' && !mv.captured && mv.from[0] !== mv.to[0]) {
    const file = mv.from[0];
    const theirQueen = before.board().flat().find((c) => c && c.type === 'q' && c.color !== mover && c.square[0] === file);
    if (theirQueen) {
      const [lo, hi] = [Number(mv.from[1]), Number(theirQueen.square[1])].sort((a, b) => a - b);
      const between: string[] = [];
      for (let r = lo + 1; r < hi; r += 1) {
        const p = before.get(`${file}${r}` as Square);
        if (p) between.push(p.type);
      }
      const stillFacing = after.board().flat().some((c) => c && c.type === 'q' && c.color !== mover
        && (c.square[0] === mv.to[0] || c.square[1] === mv.to[1]));
      // The file is about to OPEN: exactly one pawn between, and a pawn of the
      // other colour hits it now or after one push. A queen that was itself
      // attacked is fleeing, not planning (the Scandinavian's Qa5).
      const opens = (): boolean => {
        if (between.length !== 1 || between[0] !== 'p') return false;
        let sq = '';
        for (let r = lo + 1; r < hi; r += 1) if (before.get(`${file}${r}` as Square)) sq = `${file}${r}`;
        const owner = before.get(sq as Square)?.color;
        const hitter: 'w' | 'b' = owner === 'w' ? 'b' : 'w';
        const dir = hitter === 'w' ? 1 : -1;
        const rank = Number(sq[1]);
        for (const df of [-1, 1]) {
          const f = String.fromCharCode(sq.charCodeAt(0) + df);
          if (f < 'a' || f > 'h') continue;
          const now = before.get(`${f}${rank - dir}` as Square);
          if (now && now.type === 'p' && now.color === hitter) return true;
          const pushFrom = before.get(`${f}${rank - 2 * dir}` as Square);
          if (pushFrom && pushFrom.type === 'p' && pushFrom.color === hitter && !before.get(`${f}${rank - dir}` as Square)) return true;
        }
        return false;
      };
      if (!before.isAttacked(mv.from, them) && opens() && !stillFacing) {
        out.push({
          id: 'queen-off-file',
          weight: 60,
          led: `steps the queen off the ${file}-file, out of line with their queen — when that file opens, the queens stay on`,
          selfContained: `takes the queen off the ${file}-file first, so opening it will not trade the queens`,
          imperative: `before the ${file}-file opens with the queens facing, step your queen off it — unless you want the trade`,
          pointer: `step your queen off the ${file}-file before it opens with the queens facing — unless you want the trade`,
          squares: [mv.from, mv.to, theirQueen.square],
        });
      }
    }
  }

  // PREPARE THE BREAK — a quiet pawn move that guards the square in front of
  // your own central pawn, so that pawn can advance supported.
  if (mv.piece === 'p' && !mv.captured && relRank(mv.to, mover) <= 3) {
    const dir = mover === 'w' ? 1 : -1;
    for (const s of pawnAttackSquares(mv.to, mover)) {
      if (!CORE_CENTER.includes(s) || after.get(s as Square)) continue;
      const behind = `${s[0]}${Number(s[1]) - dir}`;
      const b2 = `${s[0]}${Number(s[1]) - 2 * dir}`;
      const own = (sq: string): boolean => { const p = after.get(sq as Square); return !!p && p.type === 'p' && p.color === mover; };
      const pusher = own(behind) ? behind : (!after.get(behind as Square) && own(b2) && relRank(b2, mover) === 2 ? b2 : null);
      if (!pusher) continue;
      out.push({
        id: 'prepare-break',
        weight: 64,
        led: `prepares ${s[0]}${s[1]} — when the ${s[0]}-pawn goes forward, it will be supported`,
        selfContained: `prepares the push to ${s} with the pawn to ${mv.to}, so the ${s[0]}-pawn arrives supported`,
        imperative: `guard ${s} before the push, so the ${s[0]}-pawn arrives supported`,
        pointer: `guard ${s} before the ${s[0]}-pawn goes forward, so it arrives supported`,
        squares: [mv.to, s, pusher],
        // "Your d6 prepares e5" names …e5 (OS-11 g2/g3).
        names: { from: pusher, to: s },
      });
      break;
    }
  }

  // THE RECAPTURING PAWN HAS A JOB (mirror -FRuDd_oXz4 #15: after bxc3 "the
  // c-pawn can go to c4 to support the centre"). A pawn takes and lands in
  // its own half; the square in front of it is empty and no pawn of theirs
  // covers it; and from there it would guard an own pawn that already stands
  // past the middle on the c- to f-files.
  if (mv.piece === 'p' && mv.captured && mv.from[0] !== mv.to[0] && relRank(mv.to, mover) <= 4) {
    const dirB = mover === 'w' ? 1 : -1;
    const push = `${mv.to[0]}${Number(mv.to[1]) + dirB}`;
    const theirs = mover === 'w' ? 'b' : 'w';
    const free = /^[a-h][1-8]$/.test(push) && !after.get(push as Square) && !after.attackers(push as Square, theirs).some((a) => after.get(a)?.type === 'p');
    const backed = free ? pawnAttackSquares(push, mover).find((sq) => { const q = after.get(sq as Square); return !!q && q.type === 'p' && q.color === mover && relRank(sq, mover) >= 5 && sq[0] >= 'c' && sq[0] <= 'f'; }) : undefined;
    if (backed) {
      out.push({
        id: 'pawn-job',
        weight: 52,
        led: `puts a pawn on ${mv.to} with a job of its own: ${push} next would back your pawn on ${backed}`,
        selfContained: `puts a pawn on ${mv.to} with a job of its own: ${push} next would back the pawn on ${backed}`,
        imperative: `take back with the pawn, so ${push} can back your pawn on ${backed}`,
        pointer: `see where the pawn that takes back on ${mv.to} can go next`,
        squares: [mv.to, push, backed],
      });
    }
  }

  // DEVELOPMENT COMPLETE — the last minor off its home square.
  // Only from a starting square: on move 39 a bishop that wandered back to its
  // home rank and out again "completed your development" (review walk 2026-09-27).
  if ((mv.piece === 'n' || mv.piece === 'b') && rankOf(mv.from) === homeRank && ORIGINAL_FILES[mv.piece].includes(mv.from[0]) && homeMinorCount(after, mover) === 0) {
    // "Then the rooks" only while a rook still stands in its corner — with both
    // already out it sends the student to do what they did (walk 2026-10-02,
    // "…then bring the rooks" with rooks on b8 and d8).
    const rookHome = ['a', 'h'].some((f) => { const p = after.get(`${f}${homeRank}` as Square); return p?.type === 'r' && p.color === mover; });
    out.push({
      id: 'development-complete',
      weight: 70,
      led: rookHome ? 'completes your development — every minor piece is out, so the rooks come next' : 'completes your development — every minor piece is out',
      selfContained: rookHome ? `brings out the last minor piece — development is done, and the rooks come next` : `brings out the last minor piece — development is done`,
      imperative: rookHome ? 'get the last minor piece out, then bring the rooks' : 'get the last minor piece out',
      pointer: `get your last minor piece, the ${PIECE_NAME[mv.piece]} on ${mv.from}, into the game${rookHome ? ', then bring the rooks' : ''}`,
      squares: [mv.to],
    });
  }

  // ROOK BEHIND THE PAWN — a rook on a closed central file, directly guarding
  // its own pawn there: it holds the pawn now and owns the file when it opens.
  if (mv.piece === 'r' && !mv.captured && 'cdef'.includes(mv.to[0]) && fileOpenness(after, mv.to[0], mover) === null) {
    const dir = mover === 'w' ? 1 : -1;
    let r = Number(mv.to[1]) + dir;
    let pawnSq: string | null = null;
    while (r >= 1 && r <= 8) {
      const sq = `${mv.to[0]}${r}`;
      const p = after.get(sq as Square);
      if (p) { if (p.type === 'p' && p.color === mover) pawnSq = sq; break; }
      r += dir;
    }
    const enemyPawnOnFile = [1, 2, 3, 4, 5, 6, 7, 8].some((k) => {
      const p = after.get(`${mv.to[0]}${k}` as Square);
      return !!p && p.type === 'p' && p.color === them;
    });
    if (pawnSq && enemyPawnOnFile) {
      out.push({
        id: 'rook-behind-pawn',
        weight: 62,
        led: `puts the rook behind your ${pawnSq} pawn — it guards it now, and owns the ${mv.to[0]}-file when it opens`,
        selfContained: `puts the rook behind the ${pawnSq} pawn, guarding it and waiting for the ${mv.to[0]}-file to open`,
        imperative: `put a rook behind your ${mv.to[0]}-pawn, where it guards the pawn and owns the file once it opens`,
        pointer: `put a rook behind your pawn on ${pawnSq}, where it guards it and owns the ${mv.to[0]}-file once it opens`,
        squares: [mv.to, pawnSq],
      });
    }
  }
  return out;
}

/**
 * pickLeadingFundamentals — the top fundamental, plus a co-leader only when it
 * is nearly as important (within 12 weight AND ≥ 55). David: "if two are just
 * as important state them both."
 */
export function pickLeadingFundamentals(funds: readonly MoveFundamental[]): MoveFundamental[] {
  if (funds.length === 0) return [];
  const top = funds[0];
  const lead = [top];
  const second = funds[1];
  if (second && second.id !== top.id && second.weight >= 55 && top.weight - second.weight <= 12) {
    lead.push(second);
  }
  return lead;
}

/**
 * The LEADING fundamentals as STRUCTURE — ids, weights, squares and all three
 * registers.
 *
 * 🚨 Why this is exported. `renderStrategic` below computes exactly this and
 * then joins it into one string, so every consumer of this module received
 * `string | null` and the `id` never crossed the module boundary. That is how
 * the positive half came to file under nothing: not because the mapping was
 * missing, but because the thing to map was destroyed on the way out.
 *
 * It is the same defect as comparing rendered prose to decide a plan's identity
 * (planMemory, fixed 2026-09-17) and as a plan that computes a square and says
 * "a square". A caller that wants prose still calls `strategicWhy*`; a caller
 * that wants to RECORD what the student got right calls this.
 */
export function leadingFundamentals(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): MoveFundamental[] {
  return pickLeadingFundamentals(computeMoveFundamentals(fenBefore, moveSan, moverColor));
}

/** Woven, fundamental-first render of the leading fundamental(s). `form` picks
 *  the led clause (append after an already-named move) or the self-contained
 *  clause (names the piece). Returns null when nothing fires. */
/**
 * A move the board FORCES — an escape from check, or a capture that only wins
 * back material just lost. Its why is the force ("get out of check", "take
 * back"), never a plan: Blumenfeld walk F36 heard the check-escape …Kg7
 * "marches your king toward the center", and F14 heard the recapture …dxe5
 * called "stake out the center and grab space".
 */
export function isForcedReply(fenBefore: string, san: string): boolean {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return false; }
  if (c.inCheck()) return true;
  const mover = c.turn();
  let diff = 0;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type === 'k') continue;
    diff += (p.color === mover ? 1 : -1) * (MATERIAL_VALUE[p.type] ?? 0);
  }
  let m;
  try { m = c.move(san); } catch { return false; }
  if (!m?.captured) return false;
  return diff < 0 && diff + (MATERIAL_VALUE[m.captured] ?? 0) <= 0;
}

function renderStrategic(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
  form: 'led' | 'selfContained' | 'imperative',
): string | null {
  if (isForcedReply(fenBefore, moveSan)) return null;
  const lead = leadingFundamentals(fenBefore, moveSan, moverColor);
  if (lead.length === 0) return null;
  return lead.map((f) => f[form]).join(', and ');
}

/** The CLAIM KEYS a strategic why makes — computed from the fundamentals
 *  themselves, never read back out of the prose. The keys the positional read
 *  writes for the same ideas, so one idea is one saying across lanes. */
export function strategicClaims(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string[] {
  if (isForcedReply(fenBefore, moveSan)) return [];
  return leadingFundamentals(fenBefore, moveSan, moverColor).flatMap((f) =>
    f.id === 'open-file' && f.squares[0] ? [`file-${f.squares[0][0]}`]
      : f.id === 'king-safety' ? ['castle-now']
        // A pawn push the plan names is the same idea as "g4 is the pawn
        // break" said by another lane (Alekhine re-walk ply 75).
        : f.id === 'space' && f.squares[0] ? [`break-${f.squares[0]}`]
          : []);
}

/** The SQUARES a strategic why names — every leading fundamental's own
 *  squares, so the board lights each one while the plan is said (David
 *  2026-11-05: "If a single square is being named it must also be
 *  highlighted"). Computed from the fundamentals, never read off the prose. */
export function strategicSquares(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string[] {
  if (isForcedReply(fenBefore, moveSan)) return [];
  return [...new Set(leadingFundamentals(fenBefore, moveSan, moverColor).flatMap((f) => f.squares))];
}

/** The LED positional clause (verb-first) — for a surface that has ALREADY named
 *  the move, e.g. the hint ("Your knight to f3 — {this}"). Null when quiet. */
export function strategicWhyLed(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string | null {
  return renderStrategic(fenBefore, moveSan, moverColor, 'led');
}

/** The SELF-CONTAINED positional clause (names the piece) — for standalone use,
 *  e.g. review ("the best move was Nf3 — it {this}"). Null when quiet. */
export function strategicWhySelfContained(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string | null {
  return renderStrategic(fenBefore, moveSan, moverColor, 'selfContained');
}

/** The IMPERATIVE plan clause (never names the SAN) — for the ranked DNA briefing
 *  ("The plan here: {this}"). Teaches the idea without handing over the move on a
 *  live board. Null when the move has no fundamental worth naming. */
export function strategicWhyImperative(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string | null {
  return renderStrategic(fenBefore, moveSan, moverColor, 'imperative');
}

/** WHY the rule holds — one clause, said with the principle the one time it is
 *  taught. The imperative alone ("develop into the game, fighting for the
 *  center on d4 and e5") names what the move does and teaches nothing (David
 *  2026-09-27: "There needs to be a teaching element"); the reason is the
 *  lesson. Null where the imperative already carries its reason ("prepare f5 —
 *  when the f-pawn goes forward, it will be supported"). A `Record` so a new
 *  fundamental fails to compile until someone decides its reason. */
const PRINCIPLE_REASON: Record<MoveFundamental['id'], string | null> = {
  development: 'a piece left at home cannot join the fight, and whoever has more pieces out wins the fights when the center opens',
  'open-diagonal': 'a bishop shut in behind its own pawns is a spectator',
  center: 'pieces behind a strong center reach either wing in a move or two',
  'king-safety': 'a king left in the middle gets caught the moment the center opens',
  // The outpost line already says no pawn can challenge it: the reason adds
  // only what that means (robotic count 2026-11-17: the pawn said twice in 36 words).
  outpost: 'they would have to give up a piece to get rid of it',
  'open-file': OPEN_FILE_REASON,
  tempo: 'every move they spend retreating is a move they do not spend developing',
  'attack-defender': null,
  'keep-working': null,
  'prepare-break': null,
  'development-complete': null,
  'rook-behind-pawn': null,
  'queen-off-file': null,
  'pile-on-pin': 'a pinned piece cannot step away, so a second attacker usually wins it',
  'remove-guard': 'a piece with one guard is only as safe as that guard',
  'pawn-job': 'a pawn that takes back toward the centre can back the centre a move later',
  'king-activity': null,
  promotion: null,
  'passed-pawn': null,
  luft: null,
  space: SPACE_RULE,
  // From the shipped concept:pos-prophylaxis ("prevents the opponent's plan before it starts").
  prophylaxis: 'stop what they want before you chase what you want, because a square their piece never reaches is a plan it never starts',
  'square-race': 'take the square while it is free, because one move later their piece covers it and the chance is gone',
  'guards-two': 'when two of your pieces are in danger, look for the one move that guards both',
  'guard-handover': 'a piece tied to a guard job does only half its work, and a pawn can take that job over',
  'right-rook': 'when either rook can take the file, send the one that would otherwise be shut in, and keep the other one free',
  'guarded-landing': 'hit a big piece from a square a pawn guards, and its retreats that hit back cannot take',
  'recapture-pinned': 'before taking back, check which of your pieces is pinned — a pinned piece cannot take',
  'x-ray': 'a line through pieces is still a line: when they move, it opens',
  'mate-if-moves': 'a piece that blocks a mate is tied to its square: it cannot move',
  'cuts-guard': 'a guard along a line can be cut: step in between, and what it held is loose',
  'readies-development': 'make the square safe first, then develop to it',
  'covers-fork': 'find the squares where their knight forks, and cover them before it gets there',
  'recapture-structure': 'before taking back with a pawn, look at what it does to your pawns',
};


/** The plan line in its held form — the pointer and the reason — or null. */
export function strategicPlanPointer(fenBefore: string, moveSan: string, moverColor: 'white' | 'black'): string | null {
  if (isForcedReply(fenBefore, moveSan)) return null;
  const lead = leadingFundamentals(fenBefore, moveSan, moverColor)[0];
  if (!lead) return null;
  const why = strategicReason(fenBefore, moveSan, moverColor);
  return planHere(lead.pointer, why);
}

/** "The plan here: <idea> — <why>." — ONE DASH A SENTENCE (the voice rule's
 *  dash chain): an idea that carries its own dash ("open up the center —
 *  challenge their pawn on e6") takes its reason as the next sentence. The one
 *  wording of the plan line, for the held pointer and the asked plan alike. */
export function planHere(idea: string, why: string | null): string {
  if (!why) return `The plan here: ${idea}.`;
  return idea.includes(' — ')
    ? `The plan here: ${idea}. ${openSentence(why)}.`
    : `The plan here: ${idea} — ${why}.`;
}

/** WHY THE PLAN — the reason of the plan's leading fundamental, true on this
 *  board, or null (prod Learn audit 2026-10-14: "The plan here: deny their
 *  knight the b5 square." said what to do and never why). */
export function strategicReason(
  fenBefore: string,
  moveSan: string,
  moverColor: 'white' | 'black',
): string | null {
  if (isForcedReply(fenBefore, moveSan)) return null;
  const lead = leadingFundamentals(fenBefore, moveSan, moverColor)[0];
  if (!lead) return null;
  const reason = reasonFor(lead);
  return reason && reasonHolds(lead, fenBefore, moverColor) ? reason : null;
}

/** THE ONE PLACE a fundamental's reason is resolved: its own shape's reason,
 *  `null` when the shape carries none, else the id's general reason. Every
 *  caller reads it here, so the opening and middlegame paths cannot disagree. */
function reasonFor(f: Pick<MoveFundamental, 'id' | 'reason'>): string | null {
  return f.reason !== undefined ? f.reason : PRINCIPLE_REASON[f.id];
}

/** Whether a rule's reason is written from the MOVER's seat ("their camp",
 *  "every move they spend retreating"). Said of the opponent's move, such a
 *  reason points at the wrong side ("Their O-O prepares d5 … every move THEY
 *  spend retreating" — the student's knight retreats; Learn walk 2026-10-01),
 *  so `ruleForPurpose` speaks only seat-neutral reasons for the opponent. A
 *  `Record`, so a new fundamental must say which it is. */
const REASON_NAMES_SIDES: Record<MoveFundamental['id'], boolean> = {
  development: false,
  'open-diagonal': false,
  center: false,
  'king-safety': false,
  outpost: false,
  'open-file': true,
  tempo: true,
  'attack-defender': false,
  'keep-working': false,
  'prepare-break': false,
  'development-complete': false,
  'rook-behind-pawn': false,
  'queen-off-file': false,
  'pile-on-pin': false,
  'remove-guard': false,
  'pawn-job': false,
  'king-activity': false,
  promotion: false,
  'passed-pawn': false,
  luft: false,
  space: true,
  prophylaxis: true,
  'square-race': true,
  'guards-two': true,
  'guard-handover': false,
  'right-rook': false,
  'guarded-landing': false,
  'recapture-pinned': true,
  'x-ray': true,
  'mate-if-moves': true,
  'cuts-guard': true,
  'readies-development': true,
  'covers-fork': true,
  'recapture-structure': true,
};

/** The reason a rule gives is TRUE on this board. The tempo reason talks about
 *  developing, so past the point where the side kicked has any minor left at
 *  home it is false ("h3 kicks their bishop … a move they do not spend
 *  developing" on move 15 with every black minor out) — the move still says
 *  what it does, without the reason. */
function reasonHolds(f: Pick<MoveFundamental, 'id'>, fenBefore: string, mover: 'white' | 'black'): boolean {
  if (f.id !== 'tempo') return true;
  try {
    return homeMinorCount(new Chess(fenBefore), mover === 'white' ? 'b' : 'w') > 0;
  } catch { return false; }
}

/** A principle taught once per game on a quiet student opening ply (S2): the
 *  move, the rule it follows, and WHY the rule holds. The rule is the board's
 *  own imperative clause (`computeMoveFundamentals`), so nothing here is
 *  asserted without proof. */
/** A clause said as its own sentence: its first letter capitalised. */

export function principleOnceLine(
  san: string,
  f: Pick<MoveFundamental, 'imperative' | 'id'> & Pick<MoveFundamental, 'reason'> & Partial<Pick<MoveFundamental, 'led'>>,
  /** Rotation key — required, stable about the moment (`stemKeyOf` of the
   *  board the move was played from). Only the wrapper rotates. */
  stemKey: number,
  /** REQUIRED — may the move just played be named? Learn says "your move"
   *  (David 2026-11-09: "the user knows that, they see it play out"). */
  namesPlayedMove: boolean,
  /** The move was already named earlier in the turn: the rule says "it". */
  named = false,
): string {
  const reason = reasonFor(f);
  const w = movePlayedWords(san, namesPlayedMove);
  // Seated (prod Review audit 2026-10-02: "Be6: get the last minor piece out"
  // named no side). Both callers pass only the STUDENT's own move.
  // Without a reason the move says what it DOES ("Your Bc5 completes your
  // development — every minor piece is out"), never a bare instruction pinned
  // to its name ("Your Bc5: get the last minor piece out" — Learn audit
  // 2026-10-15).
  if (!reason) return f.led ? `${w.your} ${f.led}.` : `${w.your}: ${f.imperative}.`;
  // One idea a sentence (the human register, David 2026-11-08): the rule,
  // then why it holds — never one 40-word sentence on a dash. Said after a
  // line that already named the move, it is "it" (the full name once).
  const subject = named ? 'it' : w.bare;
  return rotateStem([
    `${openSentence(subject)} follows a rule worth keeping: ${f.imperative}. ${openSentence(reason)}.`,
    `The rule behind ${subject}: ${f.imperative}. It matters because ${reason}.`,
  ], stemKey);
}

/** Which repeats still TEACH once their principle has been taught. A stem that
 *  only restates the rule on a new square ("Bg7 develops into the game,
 *  fighting for the center on e5") names what the student can see and teaches
 *  nothing (David 2026-09-27) — silent. One whose clause is a consequence the
 *  student must weigh (a kick that gains time, the lone guard, a break
 *  prepared, a rook behind its pawn) speaks. Development speaks on repeat only
 *  when it is `forcing` (it hits their queen or rook). */
const REPEAT_TEACHES: Record<MoveFundamental['id'], boolean> = {
  development: false,
  'open-diagonal': false,
  center: false,
  'king-safety': false,
  outpost: true,
  'open-file': true,
  tempo: true,
  'attack-defender': true,
  'keep-working': true,
  'prepare-break': true,
  'development-complete': true,
  'rook-behind-pawn': true,
  'queen-off-file': true,
  // A pile-on is a consequence the opponent must answer — it teaches each time.
  'pile-on-pin': true,
  'remove-guard': true,
  'pawn-job': true,
  'king-activity': false,
  promotion: false,
  'passed-pawn': false,
  luft: false,
  space: false,
  prophylaxis: false,
  'square-race': false,
  'guards-two': false,
  'guard-handover': true,
  'right-rook': true,
  'guarded-landing': true,
  'recapture-pinned': false,
  'x-ray': false,
  'mate-if-moves': false,
  'cuts-guard': false,
  'readies-development': false,
  'covers-fork': false,
  'recapture-structure': false,
};

/** Which positive fundamentals are opening PRINCIPLES a beginner is taught.
 *  Space grabs with a flank pawn and prophylaxis are real fundamentals but not
 *  rules to follow on every move — "grab space with h5" is not a principle. A
 *  `Record` so a new fundamental fails to compile until someone answers. */
const IS_OPENING_PRINCIPLE: Record<MoveFundamental['id'], boolean> = {
  development: true,
  'open-diagonal': true,
  center: true,
  'king-safety': true,
  outpost: true,
  'open-file': true,
  'king-activity': false,
  promotion: false,
  'passed-pawn': false,
  luft: false,
  space: false,
  prophylaxis: false,
  'square-race': false,
  'guards-two': false,
  'guard-handover': false,
  'right-rook': false,
  'guarded-landing': false,
  'recapture-pinned': false,
  'x-ray': false,
  'mate-if-moves': false,
  'cuts-guard': false,
  'readies-development': false,
  'covers-fork': false,
  'recapture-structure': false,
  // Kicking a piece with a pawn to gain time is taught as a rule of the
  // opening — his 9.f4 "chasing the knight away".
  tempo: true,
  'attack-defender': true,
  'keep-working': true,
  'prepare-break': true,
  'development-complete': true,
  'rook-behind-pawn': true,
  'queen-off-file': true,
  // PP on the PP is a rule taught by name (the Bg5 pin and e4-e5 is an opening
  // staple), said once a game like the rest.
  'pile-on-pin': true,
  'remove-guard': true,
  'pawn-job': true,
};

/** The first opening principle this move follows that has not been taught
 *  yet this game, or null. */
export function principleToTeach(
  fenBefore: string, san: string, mover: 'white' | 'black', taught: ReadonlySet<string>,
): MoveFundamental | null {
  // The WEIGHTIEST untaught principle, not the first one pushed.
  return computeMoveFundamentals(fenBefore, san, mover)
    .filter((f) => IS_OPENING_PRINCIPLE[f.id] && !taught.has(f.id))
    .sort((a, b) => b.weight - a.weight)[0] ?? null;
}

/** The say-once key of a middlegame fact: the idea as worded, so the same
 *  idea on a new file or a new target is a new fact. */
function middlegameKey(f: MoveFundamental): string {
  return `mg:${f.id}:${f.led}`;
}

/** The fundamental a `principleLine` id is about. The id has two shapes — the
 *  bare id in the opening, `mg:<id>:<wording>` (with `|mg-rule:<id>` when the
 *  rule rides along) past it — and a join that read only the first never
 *  matched a middlegame rule: the passed-pawn rule and its [passer] read stayed
 *  two claims (FUNDAMENTAL_CLAIM_FAMILY), and so did a rescue and its job
 *  (Review tape 2026-10-21, 20.Bd2). Null for anything else. */
export function fundamentalOfLine(id: string): MoveFundamentalId | null {
  const head = id.split('|')[0];
  const fid = head.startsWith('mg:') ? head.slice(3).split(':')[0] : head;
  return Object.prototype.hasOwnProperty.call(FUNDAMENTAL_CLAIM_FAMILY, fid) ? (fid as MoveFundamentalId) : null;
}

/** "Your Nf3 develops …" — but castling spoken as a subject reads "Your
 *  castle kingside castles your king" (review tape 2026-10-14). Castling is
 *  said as itself: "Castling gets your king to safety …". */
function ledClause(san: string, lead: MoveFundamental, namesPlayedMove: boolean): string {
  if (/^O-O/.test(san)) return openSentence(lead.selfContained);
  return `${movePlayedWords(san, namesPlayedMove).your} ${lead.led}`;
}

/** THE MOVE JUST PLAYED, as said: its name where the surface names it (Review,
 *  a lesson), "your move" where it does not (Learn — David 2026-11-09: "the
 *  user knows that, they see it play out"; prod focus audit: "Your rook to c7
 *  takes the half-open c-file"). */
export function movePlayedWords(san: string, namesPlayedMove: boolean): { your: string; bare: string } {
  return namesPlayedMove ? { your: `Your ${san}`, bare: san } : { your: 'Your move', bare: 'your move' };
}

/**
 * THE PRINCIPLE A CLEAN OPENING MOVE FOLLOWS — full the first time, a short
 * stem after (the same shape the NEGATIVE side already has: a neglected
 * fundamental's verdict is full once a game and a stem after). Before this the
 * positive side spoke once per principle and then went silent: "develop" was
 * taught at Nc3 and Bc4, Be3 and every later developing move said nothing
 * (re-walk 1380, 2026-09-25). The stem is the move and what it does —
 * "Bc4 develops into the game, leaning on f7" — board-true, no rule restated.
 * One helper for every surface (Learn's composer and review's [rule] facet).
 */
export function principleLine(
  fenBefore: string, san: string, mover: 'white' | 'black', taughtIds: ReadonlySet<string>, stemKey: number,
  /** REQUIRED — may the move just played be named (`movePlayedWords`)? */
  namesPlayedMove: boolean,
): { id: string; text: string; squares: string[]; first: boolean; names: { from: string; to: string } | null; headsMove: boolean; follow?: string } | null {
  // A line that carries two claims ("mg:…|mg-rule:…") is committed as one id by
  // some callers and split by others — read it the same either way.
  const taught: ReadonlySet<string> = new Set([...taughtIds].flatMap((k) => k.split('|')));
  // PAST THE OPENING a clean move still has a why — its lead fundamental as a
  // stem, every time (Rd1 "takes the open d-file", g4 "kicks their knight off
  // h5"). Before this, the rule lane closed with the opening and every quiet
  // middlegame move in the 1380 speedrun went silent. The window is decided
  // HERE, so Learn and review cannot disagree about it.
  //
  // Said ONCE per idea: the say-once key is the fact itself (`mg:` + its
  // wording), so "takes the open c-file" is heard once a game while each new
  // kick or each new file still speaks — the Scotch ending said "marches your
  // king toward the center" on eight moves running before this. A CAPTURE is
  // never credited, in or out of the opening: its point is the capture (Rxf7
  // "takes the open f-file"; 13.fxe5 "kicks their knight" — a recapture's
  // why is "takes back", which its own lane says).
  if (san.includes('x')) return null;
  if (isForcedReply(fenBefore, san)) return null;
  if (!openingWindowOpen(fenBefore, mover)) {
    // In an ENDGAME "takes aim at the center" and "grabs space" are not the
    // why of anything — kings, passers and rooks are (the Scotch ending's
    // Qd8 "takes aim at the center").
    const endgame = isEndgameByMaterial(fenBefore);
    const lead = computeMoveFundamentals(fenBefore, san, mover)
      .filter((f) => !(endgame && (f.id === 'center' || f.id === 'space')))
      .sort((a, b) => b.weight - a.weight)
      .find((f) => !taught.has(middlegameKey(f)));
    if (!lead) return null;
    // THE RULE RIDES WITH THE PURPOSE, once a game (unify-the-coach B1, David
    // 2026-10-01: "Rules to follow, golden nuggets"). "Ne3 lands on the e3
    // outpost" described the move; the first outpost of the game also says
    // why outposts matter. The id carries both keys ('|'), so the fact and
    // its rule are each said once.
    const ruleKey = `mg-rule:${lead.id}`;
    const reason = reasonFor(lead);
    if (reason && !taught.has(ruleKey) && reasonHolds(lead, fenBefore, mover)) {
      return { id: `${middlegameKey(lead)}|${ruleKey}`, text: `${ledClause(san, lead, namesPlayedMove)} — ${reason}.`, squares: lead.squares, first: true, names: lead.names ?? null, headsMove: true };
    }
    return { id: middlegameKey(lead), text: `${ledClause(san, lead, namesPlayedMove)}.`, squares: lead.squares, first: true, names: lead.names ?? null, headsMove: true };
  }
  const fresh = principleToTeach(fenBefore, san, mover, taught);
  // A rule said with its reason is two sentences, the second about the rule
  // ("It matters because …"), so it does not open the move's turn for a
  // follow-on "It also …"; the move's own sentence does.
  if (fresh) {
    const withReason = !!reasonFor(fresh);
    return { id: fresh.id, text: principleOnceLine(san, fresh, stemKey, namesPlayedMove), squares: fresh.squares, first: true, names: fresh.names ?? null, headsMove: !withReason,
      // Behind a line that already named the move (Review, decision baseline
      // 2026-11-12: "You played g6 — … g6 follows a rule worth keeping").
      ...(withReason ? { follow: principleOnceLine(san, fresh, stemKey, namesPlayedMove, true) } : {}) };
  }
  const lead = computeMoveFundamentals(fenBefore, san, mover)
    .filter((f) => IS_OPENING_PRINCIPLE[f.id])
    .sort((a, b) => b.weight - a.weight)[0];
  if (!lead || !(REPEAT_TEACHES[lead.id] || lead.forcing)) return null;
  return { id: lead.id, text: `${ledClause(san, lead, namesPlayedMove)}.`, squares: lead.squares, first: false, names: lead.names ?? null, headsMove: true };
}

/**
 * THE RULE THE BEST MOVE KEPT, ON A MOVE THAT KEPT NONE (review walk
 * 2026-10-02, game 1: h4, g4 and h5 were owed teaching and went silent — none
 * was graded a mistake, so no fundamental fired, and `principleLine` has
 * nothing to say about a move that follows no opening rule). The board answers
 * it without judging the move played: the engine's move applies an opening
 * principle, and that principle is the lesson. Says nothing about `san` itself
 * (it was not flagged, so no cost may be claimed). Full once per principle —
 * sharing `principleLine`'s say-once ids, so a rule taught either way is not
 * taught twice — then the move and what it does.
 */
export function principleContrastLine(
  fenBefore: string, san: string, bestSan: string | null, mover: 'white' | 'black', taughtIds: ReadonlySet<string>, stemKey: number,
): { id: string; text: string; squares: string[]; first: boolean; names: null } | null {
  if (!bestSan) return null;
  const strip = (x: string): string => x.replace(/[+#!?]+$/, '');
  if (strip(bestSan) === strip(san)) return null;
  if (!openingWindowOpen(fenBefore, mover)) return null;
  if (isForcedReply(fenBefore, san)) return null;
  const played = computeMoveFundamentals(fenBefore, san, mover).filter((f) => IS_OPENING_PRINCIPLE[f.id]);
  if (played.length) return null;
  const lead = computeMoveFundamentals(fenBefore, bestSan, mover)
    .filter((f) => IS_OPENING_PRINCIPLE[f.id])
    .sort((a, b) => b.weight - a.weight)[0];
  if (!lead) return null;
  const taught: ReadonlySet<string> = new Set([...taughtIds].flatMap((k) => k.split('|')));
  const best = strip(bestSan);
  const reason = reasonFor(lead);
  if (!taught.has(lead.id) && reason && reasonHolds(lead, fenBefore, mover)) {
    return {
      id: lead.id,
      text: rotateStem([
        `${best} was the opening move here: ${lead.imperative}. ${openSentence(reason)}.`,
        `The opening rule in this spot is to ${lead.imperative}, with ${best}. ${openSentence(reason)}.`,
      ], stemKey),
      squares: lead.squares, first: true, names: null,
    };
  }
  // The ALTERNATIVE named as the alternative (v5 re-run, 2026-10-29: "Nd7
  // completes your development — … — the opening move here." on a ply where
  // Bc4 was played read as if Nd7 had been).
  return { id: `contrast:${lead.id}`, text: `The opening move here was ${best} — it ${lead.led}.`, squares: lead.squares, first: false, names: null };
}

/** The opening principle a quiet move applies that was ALREADY taught this
 *  game — the reason `principleLine` stays silent on it. Null when the move
 *  applies no opening principle, or one not yet taught. The coverage
 *  instrument reads it so a say-once silence is told apart from a gap. */
export function principleAlreadyTaught(
  fenBefore: string, san: string, mover: 'white' | 'black', taught: ReadonlySet<string>,
): string | null {
  if (san.includes('x') || !openingWindowOpen(fenBefore, mover)) return null;
  const lead = computeMoveFundamentals(fenBefore, san, mover)
    .filter((f) => IS_OPENING_PRINCIPLE[f.id])
    .sort((a, b) => b.weight - a.weight)[0];
  return lead && taught.has(lead.id) ? lead.id : null;
}

/** The home-square bishop (c1/f1 or c8/f8) whose MOVES grew by at least two
 *  because a pawn left `vacated` — counted from the board, never assumed. */
function bishopFreedBy(before: Chess, after: Chess, mover: 'w' | 'b', vacated: string): string | null {
  const homes = homeSquaresOf('b', mover);
  const count = (board: Chess, sq: string): number => {
    try {
      const parts = board.fen().split(' ');
      parts[1] = mover; parts[3] = '-';
      return new Chess(parts.join(' ')).moves({ square: sq as Square, verbose: true }).length;
    } catch { return 0; }
  };
  for (const home of homes) {
    const p = after.get(home);
    if (!p || p.type !== 'b' || p.color !== mover) continue;
    // the vacated square must sit on one of the bishop's diagonals
    const df = Math.abs(home.charCodeAt(0) - vacated.charCodeAt(0));
    const dr = Math.abs(Number(home[1]) - Number(vacated[1]));
    if (df !== dr || df === 0) continue;
    if (count(after, home) - count(before, home) >= 2) return home;
  }
  return null;
}

/** The enemy queen or rook the moved piece NEWLY attacks from a square where it
 *  cannot simply be taken — a developing move that gains a tempo. */
function tempoTarget(
  fenBefore: string, after: Chess, from: string, to: string, mover: 'w' | 'b',
): { name: string; square: string } | null {
  const them: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
  if (!landingIsSafe(after.fen(), to as Square)) return null;
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return null; }
  for (const row of after.board()) {
    for (const c of row) {
      if (!c || c.color !== them || (c.type !== 'q' && c.type !== 'r')) continue;
      if (!after.attackers(c.square, mover).includes(to as Square)) continue;
      if (before.attackers(c.square, mover).includes(from as Square)) continue;
      return { name: c.type === 'q' ? 'queen' : 'rook', square: c.square };
    }
  }
  return null;
}

/** The core center squares (d4 e4 d5 e5) a pawn on `sq` attacks. */
/** Does a pawn push CLOSE the centre? Before it, the pawn on `from` attacked a
 *  pawn of theirs (the tension). After it, no pawn of either side attacks a
 *  pawn where either stands on the d- or e-file, and a d- or e-file pawn of
 *  the mover stands head to head with one of theirs. */
export function closesCentre(fenBefore: string, after: Chess, from: string, mover: 'w' | 'b'): { past: string[]; pair: [string, string] } | null {
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return null; }
  const them = mover === 'w' ? 'b' : 'w';
  const hits = (sq: string, color: 'w' | 'b'): string[] => {
    const f = sq.charCodeAt(0); const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
    return [f - 1, f + 1].filter((x) => x >= 97 && x <= 104 && r >= 1 && r <= 8).map((x) => `${String.fromCharCode(x)}${r}`);
  };
  const pawnAt = (b: Chess, sq: string, color: 'w' | 'b'): boolean => { const p = b.get(sq as Square); return !!p && p.type === 'p' && p.color === color; };
  const past = hits(from, mover).filter((t) => pawnAt(before, t, them));
  if (!past.length) return null;
  let pair: [string, string] | null = null;
  for (const row of after.board()) for (const p of row) {
    if (!p || p.type !== 'p') continue;
    const foe = p.color === 'w' ? 'b' : 'w';
    for (const t of hits(p.square, p.color)) if (pawnAt(after, t, foe) && ('de'.includes(t[0]) || 'de'.includes(p.square[0]))) return null;
    if (p.color === mover && 'de'.includes(p.square[0])) {
      const ahead = `${p.square[0]}${Number(p.square[1]) + (mover === 'w' ? 1 : -1)}`;
      if (pawnAt(after, ahead, them)) pair ??= [p.square, ahead];
    }
  }
  return pair ? { past, pair } : null;
}

function coreHitBy(sq: string, color: 'w' | 'b'): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
  return [f - 1, f + 1].map((x) => `${String.fromCharCode(x)}${r}`).filter((t) => ['d4', 'e4', 'd5', 'e5'].includes(t));
}

/**
 * THE RULE BEHIND A PREPARED MOVE (unify-the-coach B1, 2026-10-01). A purpose
 * line ("Bc4 clears the way to castle", "…Nbd7 prepares …Rad8") described the
 * plan and never said why it is worth having. The prepared move's own lead
 * fundamental, read on the board where it would be played, carries the reason
 * from the one table (`PRINCIPLE_REASON`) — once a game, on the same ledger the
 * principle lines use (`keys` holds both the opening id and the middlegame rule
 * key, so neither surface re-teaches it). Null when the move follows no rule
 * with a reason, or the rule was already taught.
 */
export function ruleForPurpose(
  fenWherePlayed: string,
  preparedSan: string,
  mover: 'white' | 'black',
  taught: ReadonlySet<string>,
  /** Whose move this purpose belongs to — required, so a caller decides. */
  speaker: 'student' | 'opponent',
): { text: string; keys: string[] } | null {
  let fen = fenWherePlayed;
  try {
    // The prepared move is the MOVER's next one; read it with the mover to play.
    const parts = fen.split(' ');
    parts[1] = mover === 'white' ? 'w' : 'b';
    parts[3] = '-';
    fen = parts.join(' ');
    new Chess(fen).move(preparedSan);
  } catch { return null; }
  const lead = computeMoveFundamentals(fen, preparedSan, mover)
    .filter((f) => reasonFor(f) && !taught.has(f.id) && !taught.has(`mg-rule:${f.id}`) && reasonHolds(f, fen, mover) && (speaker === 'student' || !REASON_NAMES_SIDES[f.id]))
    .sort((a, b) => b.weight - a.weight)[0];
  if (!lead) return null;
  return { text: reasonFor(lead) as string, keys: [lead.id, `mg-rule:${lead.id}`] };
}

/** A KICK THAT PREPARES THE PIN BREAK (fix 5, 2026-11-13; the writers'
 *  "drives the bishop back, so as to gain the ability to play …g5 and break
 *  the pin"). The kicked piece pins one of the mover's pieces to a bigger one
 *  behind it; it can keep the pin by stepping back along the same line; and
 *  from there a pawn push of the mover's hits it again, on a square the pawn
 *  that kicked now guards. Read off the board after the kick, chess.js only.
 *  Empty when any part is missing. */
// A kicked KNIGHT whose central retreat is taken by its own side's piece
// (video 4: …b6 against Nc5 with their queen on d3 — the knight cannot use
// d3). Read on the board after the kick: every central square (files c–f)
// behind the knight that it could go to is either held by one of its own
// pieces or covered by a pawn of the mover, and at least one is held by its
// own piece. Names that square and the piece blocking it.
/** THE CENTRE PAWN THAT KEEPS THE SQUARE (v4 26ZXZEiudhA game 1, …d5
 *  against Ne4): the pawn lands in the centre (d4, e4, d5 or e5) and kicks a
 *  piece off a centre square it now covers, so while the pawn stands there
 *  the piece cannot settle back on that square. Only where the pawn really
 *  covers it: its capture there is legal (not pinned). Never "for good" — a
 *  pawn of theirs may still come to challenge it. */
function centreKeepWords(board: Chess, sq: string, mover: 'w' | 'b', from: string): string {
  const CENTRE = ['d4', 'e4', 'd5', 'e5'];
  if (!CENTRE.includes(sq) || !CENTRE.includes(from)) return '';
  const parts = board.fen().split(' ');
  parts[1] = mover; parts[3] = '-';
  let probe: Chess;
  try { probe = new Chess(parts.join(' ')); } catch { return ''; }
  if (probe.inCheck()) return '';
  const can = probe.moves({ verbose: true }).some((m) => m.from === from && m.to === sq && !!m.captured);
  return can ? `, and from ${from} the pawn keeps it from coming back to ${sq}` : '';
}

function blockedRetreatWords(board: Chess, sq: string, mover: 'w' | 'b'): string {
  const p = board.get(sq as Square);
  if (!p || p.type !== 'n' || p.color === mover) return '';
  const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]) - 1;
  const back = p.color === 'w' ? -1 : 1;
  const own: { at: string; type: string }[] = [];
  for (const [dx, dy] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    if (Math.sign(dy) !== back) continue;
    const x = f + dx; const y = r + dy;
    if (x < 2 || x > 5 || y < 0 || y > 7) continue;
    const at = `${String.fromCharCode(97 + x)}${y + 1}`;
    const q = board.get(at as Square);
    if (q && q.color === p.color) { own.push({ at, type: q.type }); continue; }
    // Open, or holding a piece of the mover to take: is a pawn of the mover on it?
    const pawnGuard = board.attackers(at as Square, mover).some((a) => board.get(a as Square)?.type === 'p');
    if (!pawnGuard) return '';
  }
  if (own.length !== 1) return '';
  const blocker = PIECE_NAME[own[0].type] ?? 'piece';
  return `, and its retreat to ${own[0].at} is blocked by their own ${blocker}`;
}

function breakWords(fenBefore: string, board: Chess, pinner: string, mover: 'w' | 'b', guard: string): string {
  // The pin is read on the board BEFORE the kick: …g5 against Bh4 stands on
  // the pin line itself.
  let pre: Chess;
  try { pre = new Chess(fenBefore); } catch { return ''; }
  const p = board.get(pinner as Square);
  if (!p || p.color === mover || (p.type !== 'b' && p.type !== 'q')) return '';
  const f = (sq: string): number => sq.charCodeAt(0) - 97;
  const r = (sq: string): number => Number(sq[1]) - 1;
  const at = (x: number, y: number): string | null => (x >= 0 && x < 8 && y >= 0 && y < 8 ? `${String.fromCharCode(97 + x)}${y + 1}` : null);
  const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    // The pinned piece, then a bigger one of the mover's behind it.
    let x = f(pinner) + dx; let y = r(pinner) + dy;
    let pinned: string | null = null; let behind = false;
    for (let sq = at(x, y); sq; x += dx, y += dy, sq = at(x, y)) {
      const q = pre.get(sq as Square);
      if (!q) continue;
      if (q.color !== mover) break;
      if (!pinned) { if (q.type === 'k' || q.type === 'p') break; pinned = sq; continue; }
      behind = VALUE[q.type] > VALUE[pre.get(pinned as Square)?.type ?? 'p'];
      break;
    }
    if (!pinned || !behind) continue;
    // Where it keeps the pin: one step back along the same line. No such
    // square, and the kick itself breaks the pin (…g5 against Bh4).
    const back = at(f(pinner) - dx, r(pinner) - dy);
    const pinnedName = PIECE_NAME[board.get(pinned as Square)?.type ?? ''] ?? 'piece';
    // The kicking pawn now stands between them, or the bishop has no square
    // left on the line: the kick itself breaks the pin.
    const blocked = (() => { for (let bx = f(pinner) + dx, by = r(pinner) + dy, sq = at(bx, by); sq && sq !== pinned; bx += dx, by += dy, sq = at(bx, by)) if (board.get(sq as Square)) return true; return false; })();
    if (blocked || !back || board.get(back as Square)) return `, and it breaks the pin on your ${pinnedName}`;
    // The push that hits it there, onto a square the kicking pawn guards.
    const ahead = mover === 'w' ? 1 : -1;
    for (const sx of [-1, 1]) {
      const land = at(f(back) + sx, r(back) - ahead);
      // The bishop has left that square by then (it stepped back to keep the pin).
      if (!land || (land !== pinner && board.get(land as Square))) continue;
      const guards = f(guard) - f(land) === 1 || f(land) - f(guard) === 1 ? r(guard) + ahead === r(land) : false;
      if (!guards) continue;
      const one = at(f(land), r(land) - ahead);
      const two = at(f(land), r(land) - 2 * ahead);
      const pawnAt = (sq: string | null): boolean => !!sq && board.get(sq as Square)?.type === 'p' && board.get(sq as Square)?.color === mover;
      const homeRank = mover === 'w' ? 1 : 6;
      const reach = pawnAt(one) || (!!one && !board.get(one as Square) && pawnAt(two) && r(two as string) === homeRank);
      if (!reach) continue;
      const push = `${mover === 'b' ? '…' : ''}${land}`;
      return `. If it keeps the pin from ${back}, ${push} breaks it`;
    }
  }
  return '';
}

/** Another rook of `color`'s next to the rook on `sq` along its file or rank,
 *  nothing between — not on the color's home rank, where two rooks are only
 *  connected. */
function doubledWith(board: Chess, sq: string, color: 'w' | 'b'): { line: 'file' | 'rank'; with: string } | null {
  const home = color === 'w' ? '1' : '8';
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    let x = sq.charCodeAt(0) - 97 + dx; let y = Number(sq[1]) - 1 + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const at = `${String.fromCharCode(97 + x)}${y + 1}`;
      const p = board.get(at as Square);
      if (p) {
        if (p.color === color && p.type === 'r') {
          const line = dx === 0 ? 'file' : 'rank';
          if (line === 'rank' && sq[1] === home) return null;
          return { line, with: at };
        }
        break;
      }
      x += dx; y += dy;
    }
  }
  return null;
}

/** What a rook on a file presses: the first piece of theirs ahead of it on
 *  the file, said as a clause (", pressing their pawn on d6"), or null. The
 *  file said with what it reaches (Danya have-check 2026-11-19: "takes the
 *  open c-file, where the rook belongs" named the file and nothing on it). */
/** Development is done: no minor piece of the mover's on its home square and
 *  the king castled off the e-file (MMELgpZ4CeQ#180). */
function developmentDone(after: Chess, mover: 'w' | 'b'): boolean {
  if (homeMinorCount(after, mover) > 0) return false;
  const king = after.board().flat().find((p) => p?.type === 'k' && p.color === mover);
  const home = mover === 'w' ? '1' : '8';
  return !!king && king.square[1] === home && (king.square[0] === 'g' || king.square[0] === 'c' || king.square[0] === 'b' || king.square[0] === 'h');
}

function fileTarget(after: Chess, at: string, mover: 'w' | 'b'): string | null {
  const step = mover === 'w' ? 1 : -1;
  for (let r = Number(at[1]) + step; r >= 1 && r <= 8; r += step) {
    const p = after.get(`${at[0]}${r}` as Square);
    if (!p) continue;
    if (p.color === mover) return null;
    return `, pressing their ${PIECE_NAME[p.type]} on ${at[0]}${r}`;
  }
  return null;
}

/** The empty squares in their half the advanced pawn now covers — the space
 *  it takes from their pieces (", taking g6 away from their pieces"). Empty
 *  when it covers none. */
function spaceTaken(after: Chess, at: string, mover: 'w' | 'b'): string {
  const r = Number(at[1]) + (mover === 'w' ? 1 : -1);
  if (r < 1 || r > 8) return '';
  const theirHalf = (rank: number): boolean => (mover === 'w' ? rank >= 5 : rank <= 4);
  const sqs = [-1, 1].map((d) => `${String.fromCharCode(at.charCodeAt(0) + d)}${r}`)
    .filter((q) => /^[a-h][1-8]$/.test(q) && theirHalf(r) && !after.get(q as Square));
  return sqs.length ? `, taking ${andList(sqs)} away from their pieces` : '';
}
