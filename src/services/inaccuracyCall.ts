// "That was inaccurate — here is what should have been played, and why."
//
// David 2026-08-10: "The coach needs to call out inaccurate play for both sides
// and explain what should have been played and why. Is that part of the PV?"
//
// NO, AND THE DISTINCTION MATTERS. A principal variation is the engine's best
// line FROM a position: it says what should happen. A mistake is by definition a
// move that is NOT in that line, so the line can never name one. What identifies
// a mistake is the COMPARISON — eval before the move against eval after — and
// the PV supplies only the second half: WHY the better move was better.
//
// 🔒 THE BANDS ARE NOT MINE. `classifyMove` in `moveRating` owns them and this
// file defers to it completely. The first draft invented its own thresholds at
// 50/100/200 — which would have made the same move a "mistake" here and an
// "inaccuracy" in review, teaching the student that the words mean nothing.
// David caught it: "We already have a delta built for review with coach."
//
// The bands themselves have since moved to `engineConstants` and are SHARED with
// the review's own classifier (50/100/300, the Stockfish convention), because
// `moveRating` and `classifyCpLoss` had been carrying different numbers all
// along — the same drift, one level up. See that file.
//
// It also costs NO extra search. The eval after the student's move is the eval
// BEFORE the coach's reply, and the eval after the coach's reply is already
// computed to build the plan. The delta sits between two numbers the app has.
//
// G0 throughout: severity is arithmetic, the better move comes from the engine,
// and the reason comes from replaying the engine's own line. Nothing here asks a
// model what it thinks.
import { mustDefendPieces } from './threatOut';
import { classifyMistake, type MistakeCause } from './mistakeCause';
import { readStructuralCause, stalemateCause, type StructuralArgs } from './structuralCause';
import { capturedSquare } from '../utils/capturedSquare';
import { evalBand } from './evalBand';
import { andList, lineShape, lineShapePlies, seatedLine, lineSeatAt } from '../utils/andList';
import { bareCaptureLead, bestMoveReason, moveWhy } from './deliberation';
import { captureLeadsTo } from './captureLeadsTo';
import { captureHasCounterTactic } from './groundedAnswer';
import { toOtherSeat } from '../utils/seatPronouns';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { planFromUci, isCostClause } from './lookaheadPlan';
import { classifyMove, type MoveQuality } from './moveRating';
import type { SameSearchScores } from './moveCost';
import { BLUNDER_CP, DECIDED_EVAL_CP, costWords, GRADE_WORD, costFitsGrade, type SpokenGradeLabel } from './engineConstants';
import { MATERIAL_VALUE } from './pieceValues';
import { mateLine } from './lineCalc';
import { costReason, reasonNeed, reasonSans, reasonWinWords, type CostReason } from './costReason';
import { defenderHit, pawnLetGo, rookActivityLost } from './causeReaders';
import { bishopShutBy } from './theirMoveCost';
import type { CauseDetail } from './mistakeCause';
import { positionalReason } from './positionalReason';
import { landedTacticFor } from './pvPlayback';
import { proofCut, capturedWorth } from './exchangeLedger';
import { openSentence } from '../utils/openSentence';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { replyPunishment } from './moveAllowed';
import { whyItFailed } from './whyItFailed';
import { flipSideToMove, mateThreatsAgainst, sideToMoveAs } from './threatOut';
import { extractMentionedSans } from './arrowEngine';
import type { SpokenLine } from './voicePackage';
import { lineProofFromUci, walkableLine, type Proof } from './proof';
import type { WalkableLine } from '../types';
import { signedLegalSeeFor, legalSeeGain, legalSeeGainFor } from './positionReadingService';
import { positionOf } from '../utils/samePosition';
import { routeOnward } from '../utils/routeWords';
import { captureRunAfterMove } from './captureRun';

interface InaccuracyCall {
  /** Straight from `moveRating.classifyMove` — never re-derived here. */
  quality: MoveQuality;
  /** Who played it. */
  side: 'student' | 'coach';
  /** Centipawns handed over, always positive. */
  cost: number;
  /** The spoken line. Past tense — the move has happened. */
  said: string;
  /** The square to mark: where the better move was going. '' when unknown. */
  square: string;
  /** Every square the why names — the piece left to be taken, then what takes
   *  it — for the board's key-square highlights. */
  squares?: string[];
  /** The student's piece the move left to be taken, when the grade names one
   *  ("it let them take your rook on b2"). Structured so a caller that already
   *  said that loss can tell it is the same claim without reading the prose. */
  lostSquare?: string;
  /** The better move this line NAMES ("Nf3 was the move — …"), when it names
   *  one — so a verdict beside it can leave the move out (one fact once). */
  namesBetter?: string;
  /** The punishing line this call SPEAKS, played from `fen` — so the board
   *  draws exactly the moves the words name, ply by ply. */
  line?: { fen: string; uci: string[] };
  /** The proof the words name, when there is one (see `errorWhy`). */
  proof?: Proof;
  /** The tactic the better move LANDS (`landedTacticFor`), when the call names
   *  that move — the pattern the student missed, so a caller can teach its
   *  rule once (unify-the-coach B3). Structured, never read off the prose. */
  pattern?: string;
  /** Set when the call ends by telling the student their slip left something
   *  to find ("look for it") — so the caller can reveal the
   *  answer after the student moves. Structured, never read off the prose. */
  offersStudent?: true;
  /** The square (or piece) the moved piece stopped guarding, when that is why
   *  the move failed (`errorWhy.guardLeft`) — so the caller can teach the
   *  habit that finds it ("what was it guarding?"). */
  guardLeft?: string;
}

/** Only the three that are worth stopping for. `good` and above stay silent —
 *  a coach that comments on every move teaches nothing. */
const WORTH_SAYING: ReadonlySet<MoveQuality> = new Set(['inaccuracy', 'mistake', 'blunder']);

/** What the better move was FOR, read off the engine's own line from it.
 *
 *  This is the PV doing the half it can do. Not "the engine likes it by 40
 *  centipawns" — a number a student can neither see nor use — but the plan the
 *  move actually produces: the piece it wins, the file it opens, the square it
 *  takes. Null when the line is too short to describe, in which case the call
 *  still names the move and simply stops there. */
/**
 * CHECKS FIRST — the move-order lesson (David 2026-09-25, on 22.gxh5 / Rxf8+:
 * "checks captures threats"). When the better move is a CHECK and the move the
 * student played comes back as their own move later in that check's line, the
 * reason is the ORDER: the check forces a reply, and the capture is still there
 * afterwards — they get both. Proven from the engine line by coordinates (a
 * pawn capture reads "gxh5" or "g4xh5"; the squares do not change). Null when
 * the better move is not a check, or the played move never returns in its line.
 */
export function checksFirst(
  fenBefore: string, playedSan: string, bestSan: string, bestLineUci: readonly string[],
): { best: string; reply: string | null; played: string } | null {
  let played: { from: string; to: string };
  let reply: string | null = null;
  try {
    const p = new Chess(fenBefore).move(playedSan);
    if (!p) return null;
    played = { from: p.from, to: p.to };
    const b = new Chess(fenBefore);
    const best = b.move(bestSan);
    if (!best || !b.isCheck()) return null;
    if (best.from === played.from && best.to === played.to) return null;
    // The line must START with the best move, then walk it.
    const first = bestLineUci[0];
    if (!first || first.slice(0, 2) !== best.from || first.slice(2, 4) !== best.to) return null;
    for (let i = 1; i < bestLineUci.length && i <= 4; i += 1) {
      const u = bestLineUci[i];
      const mv = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4, 5) || undefined });
      if (!mv) return null;
      if (i === 1) reply = mv.san;
      // The mover's own moves sit at even indices; the played move returning
      // there is the proof that it was still available.
      if (i % 2 === 0 && mv.from === played.from && mv.to === played.to) {
        return { best: bestSan, reply, played: playedSan };
      }
    }
  } catch { return null; }
  return null;
}

/** The reason a better move is better, as a FACT — computed once, worded by
 *  each surface in its own register (the two-register rule: share the
 *  computer, never the phrasing). */
type BetterMoveFact =
  | { kind: 'checks-first'; best: string; reply: string | null; played: string }
  /** `own`: the reason is the move's own work (a cost, or a clause on its
   *  squares). Otherwise it is the plan the move serves, and says so. */
  | { kind: 'line-wins'; why: string; own: boolean };

/**
 * WHY THE BETTER MOVE IS BETTER — the one computer every coach surface reads
 * (David 2026-09-25: "this is a unified coach so whatever changes on one coach
 * are made to all of them"). Learn's verdict, the review walk's "the stronger
 * move was X" and review's key moments all take their reason from here: the
 * move order first (checks first — you get both), then what the line wins or
 * threatens. Null when neither can be proved.
 */
export function betterMoveFact(
  fenBefore: string, playedSan: string, bestSan: string, bestLineUci: readonly string[], moverColor: 'white' | 'black',
  priorMove: PriorMove,
): BetterMoveFact | null {
  const order = checksFirst(fenBefore, playedSan, bestSan, bestLineUci);
  if (order) return { kind: 'checks-first', ...order };
  const better = whyBetter(fenBefore, bestLineUci, moverColor, playedSan, priorMove);
  if (!better) return null;
  // A KING MOVE DOES NOT SERVE ANOTHER PIECE'S PLAN (Bowdler walk 2026-09-27:
  // "Kf8 was the move — the idea is to park a piece on d4"). A plan clause that
  // is not the move's own work is only honest when the move is a step in it;
  // a king step is its own reason (the endgame king rule names it) or none.
  if (!better.own && /^K/.test(bestSan)) return null;
  return { kind: 'line-wins', why: better.why, own: better.own };
}

/** The fact, worded. A verdict on a move already PLAYED is retrospective on
 *  every surface — Learn says it the moment after the move, review says it
 *  after the game, and both are about a decision that has been made — so there
 *  is one wording, not a register switch. */
export function phraseBetterMove(f: BetterMoveFact): string {
  switch (f.kind) {
    case 'checks-first':
      // SEAT-FREE: the same fact is said of the student's move and of the
      // opponent's (review walk 2026-10-04, G3 15.bxa5 — their move — heard
      // "you'd have had both").
      return `checks first: ${f.best}, ${f.reply ?? 'the forced answer'}, and ${f.played} would still have been there — both moves, not one`;
    case 'line-wins':
      // A plan clause about another piece is the IDEA the move serves, never
      // something the move itself does (Blumenfeld re-walk: "Rad8 was the move —
      // it would walk the knight round to e5").
      return f.own ? `it would ${f.why}` : `the idea is to ${f.why}`;
  }
}

/** The reason a mating move is better: the mate itself — read off the board,
 *  never a line cut short of it. */
function mateReason(fenBefore: string, bestSan: string, mateIn: number | null): string {
  // The ONE why-best computer words it (deliberation.bestMoveReason).
  const mover: 'w' | 'b' = fenBefore.split(' ')[1] === 'b' ? 'b' : 'w';
  return `it ${bestMoveReason(fenBefore, bestSan, mover, { mateIn: mateIn && mateIn > 1 ? mateIn : 'forced', prevCapture: null }) ?? 'ends the game'}`;
}

/** Convenience: the fact, computed and worded — or null.
 *
 *  `bestMates` is REQUIRED: whether the engine had a forced mate for the mover
 *  that the played move gave up. Then the reason IS the mate (clean-pass walk
 *  2026-10-04, review G1 31.Qxe4+: "the stronger move was Rc7+ — it would swing
 *  pieces toward their king"; 36.Qb5+: "Qe4+ — it would win the queen for a
 *  piece" — both forced mates, which Learn had said). Required so no surface
 *  can read the line and forget the mate. */
export function betterMoveReason(
  fenBefore: string, playedSan: string, bestSan: string, bestLineUci: readonly string[], moverColor: 'white' | 'black',
  priorMove: PriorMove,
  bestMates: boolean,
): string | null {
  if (bestMates) return mateReason(fenBefore, bestSan, null);
  // The LINE half: what the better move's whole line wins, checks first.
  const f = betterMoveFact(fenBefore, playedSan, bestSan, bestLineUci, moverColor, priorMove);
  if (f) return phraseBetterMove(f);
  const board = boardHalfReason(fenBefore, bestSan, moverColor, priorMove);
  // A CAPTURE THE LINE WINS BACK WINS NOTHING (Danya _4xb 4.d4: "Nxe5 was the
  // better move: it would win a pawn" — …Bd4 Nf3 Bxc3 dxc3 Nxe4 takes it back).
  // The board read says what the capture takes; the line says what it keeps.
  if (board && bestLineUci.length >= 4 && isCaptureLead(fenBefore, bestSan)) {
    const sans = lineSans(fenBefore, bestLineUci);
    const mover: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
    // proofCut is null when the whole line settles no gain for the mover.
    if (sans.length >= 4) {
      const proof = proofCut(fenBefore, sans, mover, priorMove);
      if (!proof || (!proof.mate && (!proof.ledger || proof.ledger.netPawns < 1))) return null;
    }
  }
  return board;
}

function isCaptureLead(fen: string, san: string): boolean {
  try { return !!new Chess(fen).move(san)?.captured; } catch { return false; }
}

function lineSans(fen: string, uci: readonly string[]): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci) {
    try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!m) break; out.push(m.san); } catch { break; }
  }
  return out;
}

/** The BOARD half of the better move's reason: what the move does on the board
 *  it is played on, worded as a conditional. */
/** Does the better move win on the board by itself — a capture the exchange
 *  keeps? (The positional reason's gate.) A tactic it only THREATENS is the
 *  engine line's to judge (`missedReason`), never a board guess. */
function bestWinsOnBoard(fen: string, bestSan: string): boolean {
  try {
    const mv = new Chess(fen).move(bestSan);
    return !!mv?.captured && signedLegalSeeFor(fen, mv.to, mv.color) > 0;
  } catch { return false; }
}

/** WHAT A QUIET BETTER MOVE WINS: material its own line keeps (the one reason
 *  walker, said only on the naming rule), or a mate it threatens next move.
 *  Null when it wins neither — then its route or plan is the reason. */
function betterMoveWins(fenBefore: string, bestSan: string, moverColor: 'white' | 'black', missed: CostReason | null): string | null {
  // A CAPTURE IS SAID BY WHAT IT TAKES (hand walk 2026-09-24: "Bxd8 takes the
  // queen", never "wins a rook"; preview 2026-11-18: Qxf4 and Bxf4 both took
  // the knight back, so "Bxf4 wins a knight" would be false). This reader is
  // for the QUIET better move, whose route reading hides what it wins.
  if (isCaptureLead(fenBefore, bestSan)) return null;
  if (missed && !missed.mate && missed.trust.name) return `it would win ${reasonWinWords(missed, [])} ${movesOn(Math.ceil(missed.blowPlies / 2))}`;
  try {
    const c = new Chess(fenBefore);
    if (!c.move(bestSan) || c.isGameOver() || c.inCheck()) return null;
    const mates = mateThreatsAgainst(c.fen(), moverColor === 'white' ? 'b' : 'w').moves;
    if (mates.length > 0) return `it would threaten mate on ${mates[0].to}`;
  } catch { return null; }
  return null;
}

function boardHalfReason(fenBefore: string, bestSan: string, moverColor: 'white' | 'black', priorMove: PriorMove): string | null {
  // The BOARD half is the one why-best computer every surface reads
  // (2026-10-10 unification) — never a private reader.
  const board = bestMoveReason(fenBefore, bestSan, moverColor === 'white' ? 'w' : 'b', { mateIn: null, prevCapture: priorMove ? captureRunAfterMove(null, priorMove.fenBefore, priorMove.san) : null });
  // An even trade is the move's first job, never why it BEATS another move
  // ("Rxf8+ was cleaner — it takes their rook on f8, with check": Kxf8 takes
  // back). A winning capture is worded by the line half above.
  // Read off the board, never back out of the words: the reason IS the
  // capture's own lead and the capture wins nothing (a trade, or a piece
  // given, said after the SAN by `captureWords`). A capture that NETS
  // material keeps its reason — "it would win a pawn" — exactly as before
  // the capture wording moved into one helper.
  if (!board || (board === bareCaptureLead(fenBefore, bestSan) && captureLeadsTo(fenBefore, bestSan)?.kind !== 'nets')) return null;
  // A move NOT played is said as a conditional, like the line half ("it would
  // …"): "the stronger move was Re8 — it attacks your rook on c8" read as a
  // claim about the board after Rxc8 had taken that rook (corpus sweep).
  return `it would ${conditionalJobs(board)}`;
}

const IRREGULAR_BASE: Record<string, string> = { has: 'have', is: 'be', does: 'do', goes: 'go' };
/** "attacks the rook, and it also protects e5" → "attack the rook, and it
 *  would also protect e5" — every clause-leading verb of a why-best reason, in the base
 *  form a conditional takes. Only a word that opens a clause and reads as a
 *  third-person verb changes; nouns ("the king and rook") are left alone. */
export function conditionalJobs(reason: string): string {
  const base = (w: string): string => IRREGULAR_BASE[w]
    ?? (/(?:ch|sh|ss|x|z)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  const VERB = /^(takes|wins|attacks|develops|repositions|grabs|protects|saves|forks|opens|pins|stakes|pushes|brings|marches|eyes|steps|lands|completes|castles|swings|prepares|supports|guards|breaks|checks|fights|puts|owns|goes|gives|promotes|plants|keeps|ends|piles|lines|starts|trades|threatens|covers|defends|adds|blocks|frees|clears|creates|removes|traps|skewers|delivers|hits|stops|has|is|does|makes|seizes|doubles|reroutes|retreats|recaptures|unpins|connects|activates|centralizes|improves|walks|kicks|chases)\b/;
  return reason
    .replace(/, and it also /g, ', and it would also ')
    .split(/(, and it would also |, and | and |, )/)
    .map((seg, i, all) => {
      if (i % 2 === 1) return seg;
      const lead = i === 0 || all[i - 1] === ', and it would also ' || VERB.test(seg);
      const m = VERB.exec(seg);
      return lead && m ? base(m[1]) + seg.slice(m[1].length) : seg;
    })
    .join('');
}

/** The move that PRODUCED the position a reason is read at — the opponent's
 *  last move — or null when there was none (the start position). REQUIRED on
 *  every reason entry point: a line that opens by taking back on the square
 *  that move captured on is finishing a trade, and without it a recapture
 *  read as "win a pawn" (David 2026-10-02). */
export type PriorMove = { fenBefore: string; san: string } | null;

/** The last move on the board, if it really produced `fen` — the surface keeps
 *  a running "last move" and resets happen (a new line, a drill, a takeback),
 *  so the candidate is only trusted when replaying it lands on this exact
 *  position. Anything else is null: an unknown prior move is said honestly as
 *  unknown, never guessed. */
export function priorMoveLeadingTo(
  candidate: { fenBefore: string; san: string } | null | undefined,
  fen: string,
): PriorMove {
  if (!candidate) return null;
  try {
    const c = new Chess(candidate.fenBefore);
    if (!c.move(candidate.san)) return null;
    const key = (f: string): string => positionOf(f);
    return key(c.fen()) === key(fen) ? { fenBefore: candidate.fenBefore, san: candidate.san } : null;
  } catch { return null; }
}

/** What a "win …" clause is worth, in pawns — null when it is not a material
 *  win (a mate, a trap, the shelter). */
function winClauseValue(text: string): number | null {
  const m = /^win (?:a |an |the |two |their |your )?(pawns?|knight|bishop|rook|queen|exchange|piece)\b/.exec(text.trim());
  if (!m) return null;
  if (/^win two/.test(text.trim())) return 2;
  const V: Record<string, number> = { pawn: 1, pawns: 2, knight: 3, bishop: 3, piece: 3, exchange: 2, rook: 5, queen: 9 };
  return V[m[1]] ?? null;
}

/** Material the PLAYED move itself took, in pawns (0 when it took nothing). */
function playedGain(fenBefore: string, playedSan: string | null): number {
  if (!playedSan) return 0;
  try {
    const m = new Chess(fenBefore).move(playedSan);
    return m?.captured ? MATERIAL_VALUE[m.captured] : 0;
  } catch { return 0; }
}

/** A WIN THE DEFENDER COULD HAVE DODGED IS NOT A REASON (Learn walk
 *  2026-10-01, recorded live lines: "d5 was their move, to win a piece" read off
 *  d5 Ne5 f4 Ng6 e5 Bc5? exf6 — the piece falls only because the time-boxed
 *  line has the defender blunder on a quiet move; at depth the knight retreats.
 *  Same shape: "f5 … to land a skewer" after the defender walks the queen in).
 *  A material or tactic reason must already be TRUE on the line cut at the
 *  defender's second free choice (not a check answer, not a recapture) — past that the shallow line is guessing at
 *  their choices. Material is counted directly; a tactic must show in the
 *  plan of the cut line. Any other reason (a route, a file) passes. */
function survivesForcingCut(fenBefore: string, bestUci: readonly string[], moverColor: 'white' | 'black', text: string, priorMove: PriorMove): boolean {
  const material = isCostClause(text) ? (winClauseValue(text) ?? 0) : null;
  const tactic = /\bland an? \w/.test(text);
  if (material === null && !tactic) return true;
  let cut = bestUci.length;
  let quiet = 0;
  const sans: string[] = [];
  try {
    const b = new Chess(fenBefore);
    let prev: { to: string; captured: boolean } | null = null;
    if (priorMove) {
      try {
        const lm = new Chess(priorMove.fenBefore).move(priorMove.san);
        if (lm?.captured && bestUci[0]?.slice(2, 4) === lm.to) prev = { to: lm.to, captured: true };
      } catch { /* unreadable — count from the board as given */ }
    }
    for (let i = 0; i < bestUci.length; i += 1) {
      const u = bestUci[i];
      const inCheck = b.inCheck();
      const m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (!m) break;
      sans.push(m.san);
      // A defender move is FORCED only when it answers a check or takes back
      // on the square just captured on; anything else is their choice, and
      // the time-boxed line may have chosen badly for them.
      const forced = inCheck || (!!m.captured && !!prev?.captured && m.to === prev.to);
      if (cut === bestUci.length && i % 2 === 1 && !forced) {
        quiet += 1;
        if (quiet === 2) cut = i;
      }
      prev = { to: m.to, captured: !!m.captured };
    }
  } catch { return false; }
  // What the line wins, whole and at the cut — the ONE ledger rule
  // (WO-OUTCOME-01), counted from before a trade the line finishes.
  const me: 'w' | 'b' = fenBefore.split(' ')[1] === 'b' ? 'b' : 'w';
  const netOf = (k: number): number => {
    const proof = proofCut(fenBefore, sans.slice(0, k), me, priorMove);
    return proof && !proof.mate && proof.ledger ? proof.ledger.netPawns : 0;
  };
  const net = netOf(sans.length);
  const netAtCut = netOf(cut);
  if (cut >= bestUci.length) return true;
  // Everything the line wins must already be won before the guessing starts.
  if (material !== null) return netAtCut > 0 && netAtCut >= net;
  const plan = planFromUci(fenBefore, bestUci.slice(0, cut), moverColor, priorMove);
  return !!plan?.mine.spokenClauses.some((c) => c.text === text);
}

function whyBetter(
  fenBefore: string,
  bestUci: readonly string[],
  moverColor: 'white' | 'black',
  // The move actually played, when there is one. Required so a new caller
  // decides it: a reason the played move ALSO delivers is not why the other
  // move was better (Alekhine walk 2026-09-27: "Qxa7 was a blunder. Rhc1 was
  // the move — it would win a pawn", one breath after Qxa7 took the a-pawn).
  playedSan: string | null,
  priorMove: PriorMove,
): { why: string; square: string; own: boolean } | null {
  if (bestUci.length < 4) return null;
  const alreadyWon = playedGain(fenBefore, playedSan);
  const sharedWin = (text: string): boolean => {
    const v = winClauseValue(text);
    return v !== null && alreadyWon > 0 && v <= alreadyWon;
  };
  // THE CAPTURE IS THE REASON. When the better move itself takes a real piece,
  // say what it takes — the plan's material read is the NET over the line
  // ("win a rook" for Bxd8, which takes the QUEEN and gives the bishop back;
  // hand walk 2026-09-24).
  try {
    const b = new Chess(fenBefore);
    const u = bestUci[0];
    const first = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    const NAME: Record<string, string> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
    // Only when it takes MORE than the capturer is worth — an even trade is not
    // the reason a move is better.
    // …or when it wins the piece OUTRIGHT: an undefended queen taken by a
    // queen is not an even trade (review walk 2065, 2026-09-26: Qxh5 took a
    // hanging queen and the line's net read called it "win a rook").
    // Both read off the LINE (WO-OUTCOME-01), never a static swap: the line's
    // settled net must be a gain, and the piece is "taken" only when it is
    // worth more than the taker or the line never takes back on that square.
    let lineGains = false;
    let lineTakesBack = false;
    if (first?.captured && NAME[first.captured]) {
      const r = new Chess(fenBefore);
      const sans: string[] = [];
      for (const uci of bestUci) {
        let mv;
        try { mv = r.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
        if (!mv) break;
        sans.push(mv.san);
        if (sans.length > 1 && mv.captured && mv.to === first.to && mv.color !== first.color) lineTakesBack = true;
      }
      const proof = proofCut(fenBefore, sans, first.color, priorMove);
      lineGains = !!proof && (proof.mate || (!!proof.ledger && proof.ledger.netPawns > 0));
    }
    const winsOutright = lineGains && !lineTakesBack;
    if (first?.captured && NAME[first.captured] && lineGains && (MATERIAL_VALUE[first.captured] > MATERIAL_VALUE[first.piece] || winsOutright)) {
      return { why: `take the ${NAME[first.captured]} on ${first.to}`, square: first.to, own: true };
    }
    // A recapture ("cxd4 was the move — it would win a pawn" one move after
    // …cxd4, Colle walk 2026-09-27) is handled at the source now: the plan is
    // read from before the trade (`priorMove`), so it never counts as a win.
  } catch { /* fall through to the plan read */ }
  const plan = planFromUci(fenBefore, bestUci, moverColor, priorMove);
  const text = plan?.mine.text?.trim();
  if (!text) return null;
  // "You want to win a pawn and open the d-file." → "win a pawn and open the
  // d-file". The clause is reused; the frame is not.
  //
  // FIRST SENTENCE ONLY (`[^.]+`, not `.+?` to the end of the string). The plan
  // may append a second, separate observation — "Worth noticing: your pieces on
  // a1, d1 and f1 sit this one out entirely" — and an end-anchored match
  // swallows it, so the callout becomes "Na5 was the move — it would win a pawn.
  // Worth noticing: your pieces on a1…". Grammatically it promotes a noticing
  // into a reason; that is the same defect that took the idle-piece clause out
  // of the want-list in the first place, arriving by a different door.
  // ── ONE REASON, THE BEST ONE — NOT THE WHOLE WANT-LIST ──────────────────
  //
  // Caught on prod 2026-08-11: "Nxe5 was the move — it would walk the bishop
  // round to b3, by way of f7, swing pieces toward their king, pull the pawns
  // away from their king and win a pawn." Five clauses in one breath. Every one
  // true and board-verified; the sentence is still unusable.
  //
  // The plan is UNCAPPED on purpose (David 2026-08-10: "I want to hear
  // everything the PV has to say. Do not limit it.") and that is right FOR THE
  // PLAN — it is the forward-looking read, and the student is listening to it
  // as such. The callout is a different register: it names one move and says
  // why that move, so it wants the single strongest reason.
  //
  // This is not a cap put back. `describePlan` already SORTS its clauses by
  // weight and `spokenClauses` preserves that order, so the leader is the plan's
  // own answer to "the most important thing this move does". Taking it is a
  // selection from ranked data, and it reads the STRUCTURE rather than
  // re-splitting the joined prose — which cannot be split safely anyway, since a
  // clause carries its own commas ("walk the bishop round to b3, by way of f7").
  // THE REASON IS ABOUT THE MOVE (Blumenfeld re-walk: "Rad8 was the move — it
  // would walk the knight round to e5", "f5 was the move — it would walk the
  // rook round to c8"). A cost counts wherever it lands; any other clause must
  // touch the move's own squares, or it describes some other piece's journey.
  const firstFrom = bestUci[0].slice(0, 2);
  const firstTo = bestUci[0].slice(2, 4);
  // ANOTHER PIECE'S WALK IS THIS MOVE'S IDEA ONLY WHEN THE MOVE OPENS IT —
  // the route runs through the square the move vacated (Be3 clearing c1 for
  // the rook). Otherwise it is some other move's work (Learn walk 2026-10-02:
  // "Rh3 was their move, to walk the knight round to b4", "f6 — the idea is
  // to walk the queen round to e6", "Nf3 … walk the rook round to c3"), and it
  // is dropped as a candidate so the next real reason — or none — speaks.
  // A ROUTE belongs to the move only when it starts on the square the move
  // leaves — read off the clause's own data, never parsed out of the sentence
  // (the type alone could not tell two bishops apart: clean-pass walk G1,
  // "Ba4+ … walk the bishop round to c5" was the f4 bishop's route).
  const routeIsOwn = (c: { route?: { from: string } }): boolean | null => (c.route ? c.route.from === firstFrom : null);
  const clauses = (plan?.mine.spokenClauses.filter((c) => !sharedWin(c.text)) ?? [])
    .filter((c) => routeIsOwn(c) !== false || c.squares.includes(firstFrom));
  if (plan && clauses.length === 0) return null;
  // NO FALLBACK TO THE PLAN'S LEADER (Colle replay 2026-11-05: "Neg6 was
  // their move — the idea is to create a passed pawn on d5", and the same
  // clause for …Qxg5 a move later). A clause that wins nothing and touches
  // none of the move's squares is the position's plan, not this move's reason:
  // with none that qualifies, the move is named with no reason.
  // …and a clause that is SEVERAL pieces' work is never one move's reason,
  // even when this move is one of them (Learn walk 2026-11-06: "Knight to b4
  // was the move — it would swing pieces toward their king"): the move is a
  // step in that plan, and the plan is not lent to it.
  const lead0 = clauses.find((c) => !c.drift && !c.several && (isCostClause(c.text) || c.squares.includes(firstFrom) || c.squares.includes(firstTo)));
  if (!lead0 && clauses.length > 0) return null;
  // A ROUTE THAT COLLECTS MATERIAL ON THE WAY: the material is the reason
  // (review walk 2026-10-01, ply 16: "Bf5 was the move — it would walk the
  // bishop round to a4, by way of f5 and c2", where the bishop's stop on c2
  // wins the pawn and the plan's own "win a pawn" clause was passed over).
  const collected = lead0?.route
    ? clauses.find((c) => !c.drift && isCostClause(c.text) && c.squares.length > 0 && c.squares.every((sq) => lead0.squares.includes(sq)))
    : undefined;
  const lead = collected ?? lead0;
  // WHERE THE PIECES END UP IS NOT WHY THE MOVE WAS BETTER (review walks 900 +
  // 2065, 2026-09-26: "the stronger move was c6 — it would bring pieces to a5
  // and c6 over the next few moves"). With nothing but drift, name the move
  // and give no reason — empty beats a reason that says nothing.
  if (lead?.drift) return null;
  if (lead?.text) {
    // A cost is the move's own consequence ("it would win a pawn") — but a
    // NAMED capture on another square is a different move's work: "Bxb4 was
    // the move — it would take the bishop on d7" (Baltic walk 2026-09-27; the
    // bishop falls to …Kxd7 later). That one is the idea, said as such.
    const namedCapture = /\btake (?:the|their|your) \w+ on ([a-h][1-8])/.exec(lead.text);
    const costIsOwn = isCostClause(lead.text) && (!namedCapture || namedCapture[1] === firstTo);
    // A ROUTE is the move's own only when it routes the piece that moved
    // (review walk 2026-10-01, ply 37: "Be3 was the move — it would walk the
    // rook round to c4, by way of c1" — the rook's route passes c1, the square
    // the bishop LEFT, so the square test credited it to Be3).
    const otherPieceRoute = routeIsOwn(lead) === false;
    const own = !otherPieceRoute && (costIsOwn || lead.squares.includes(firstFrom) || lead.squares.includes(firstTo));
    if (!survivesForcingCut(fenBefore, bestUci, moverColor, lead.text, priorMove)) return null;
    // The move is already named ("The stronger move was Qg3 — …"): its own
    // route is said onward from where the move lands — "it would head on to
    // c3" — never "by way of g3", the square the sentence just named, nor the
    // piece "on d1" before it stands there (David 2026-11-05, squares said
    // like a person).
    const spec = lead.route?.spec;
    const why = spec && lead.route?.from === firstFrom && spec.path[1] === firstTo && spec.path.length > 2
      ? routeOnward({ ...spec, path: spec.path.slice(1) })
      : lead.text;
    return { why, square: lead.squares[0] ?? '', own };
  }
  // No clause carried a square (anything square-less that outranked the rest)
  // — fall back to the sentence, which in that case IS one clause.
  const want = /^You want to ([^.]+)\./.exec(text);
  if (!want) return null;
  if (!survivesForcingCut(fenBefore, bestUci, moverColor, want[1], priorMove)) return null;
  const square = plan?.mine.spokenClauses.flatMap((c) => c.squares)[0] ?? '';
  return { why: want[1], square, own: false };
}

/**
 * Call an inaccuracy, on either side.
 *
 * Silent when the move was good enough, silent when it WAS the best move, and
 * silent when the engine offered no alternative — "you should have played
 * something else" is not teaching.
 */
/**
 * The verdict, or the REASON there wasn't one.
 *
 * 🔒 A REFUSAL MUST SAY WHICH GUARD REFUSED. `callInaccuracy` returns a bare
 * null for five different reasons, and its caller in Learn logged one of them
 * as fact: `coach move ${san} cost ${cp}cp — under the floor, nothing to call`.
 * That sentence is printed whether the floor refused or not.
 *
 * It cost a whole diagnosis. A real 22-ply game logged it for a 122cp move and
 * a 184cp move, and the backlog concluded from those two lines that "whatever
 * floor coachVerdict applies is mis-scaled or inverted". It is neither:
 * `MISTAKE_CP` is 100, both moves clear it, and both produce a full verdict
 * when called directly. The floor was never involved — the log named the one
 * guard that had passed, and three sessions would have gone looking at it.
 *
 * So the reason is COMPUTED by the same pass that decides, and there is one
 * implementation: `callInaccuracy` is a view over this. An instrument that
 * asserts its own cause is worse than one that says nothing, because it
 * answers a question nobody re-asks.
 */
export type InaccuracyDecline =
  | 'quality-not-worth-saying'
  | 'under-the-floor'
  | 'no-better-move-supplied'
  | 'played-the-best-move'
  | 'best-move-illegal-here'
  /** Nothing to say beside the grade — no why, no cost that fits it. A bare
   *  "Bd6 was imprecise." teaches nothing (Learn walk 2026-10-10). */
  | 'no-why';

type InaccuracyVerdict =
  | { call: InaccuracyCall; declined?: undefined }
  | { call: null; declined: InaccuracyDecline };

export function callInaccuracyDetailed(args: {
  /** Position before the move in question. */
  fenBefore: string;
  /** What was actually played, SAN. */
  playedSan: string;
  /** The engine's preferred move for the same side, SAN. */
  bestSan: string | null;
  /** The engine's whole line from `fenBefore`, UCI — the "why". */
  bestLineUci?: readonly string[];
  /** Centipawns the played move cost its own side, mover's perspective. */
  cpLoss: number;
  /** REQUIRED — the cost below which this grade speaks only on a mechanism the
   *  board shows: the student's bar (`learnErrorBarCp`) on their own move, a
   *  mistake's cost on the coach's. */
  errorBarCp: number;
  /** Mate the mover missed / walked into — `classifyMove` treats either as a
   *  blunder regardless of the centipawns, and so must this. */
  missedMate?: number | null;
  allowedMate?: number | null;
  /** The best move starts a forced mate for the mover (moves to mate), or
   *  null/absent. Its reason is then the mate. */
  bestMate?: number | null;
  /** The mover's eval after the move (their perspective): a real centipawn
   *  read, a large positive number when the mover now has a forced mate, and
   *  null/absent when unknown or when the mate is against them. */
  moverEvalAfterCp?: number | null;
  /** The best and played moves' scores from the ONE search that priced the
   *  move (`MovePrice.scores`) — what the band is graded from. REQUIRED; null
   *  when unknown (a mate, an unquotable read): the centipawn ladder then. */
  scores: SameSearchScores | null;
  /** Whose move it was. */
  side: 'student' | 'coach';
  /** A coach-side move the STUDENT dictated: said of them, not owned by the
   *  coach ("Their Bb5 is a mistake", never "a mistake from me"). */
  dictated?: boolean;
  moverColor: 'white' | 'black';
  /** The engine's best line for the OTHER side after the played move, UCI —
   *  the punishment, which is what a "blunder" COST. REQUIRED (`[]` when
   *  unknown): Blumenfeld walk F16/F23/F31 heard "Qd7 was a blunder", "Bd6 was
   *  a mistake", "d4 was a mistake" and never what any of them gave away. */
  replyLineUci: readonly string[];
  /** REQUIRED — the other reads of these boards (`errorWhy`), or `NO_SECOND_READ`. */
  secondReads: SecondReads;
  /** Their ACTUAL reply, SAN, or null when not played yet — so a punishment
   *  they did not play is "and they missed it", never a loss that happened. */
  replySan: string | null;
  /** Their actual reply is one of the engine's own replies within a pawn of
   *  the best — they did not miss the punishment, they took another road to
   *  it. Null/absent when unknown (then a different reply is "missed"). */
  replyKeptWin?: boolean | null;
  /** The move that produced `fenBefore` — see `PriorMove`. REQUIRED. */
  priorMove: PriorMove;
  /** May the call NAME the student's better move? REQUIRED, decided by the
   *  surface (David 2026-10-10): Review yes — the game is over; Learn free
   *  play no — the why only, the move when they ask for it. */
  namesBetterMove: boolean;
}): InaccuracyVerdict {
  const bare = (s: string): string => s.replace(/[+#]$/, '');
  const wasBest = Boolean(args.bestSan) && bare(args.playedSan) === bare(args.bestSan ?? '');
  // ONE GRADE ON EVERY SURFACE (unify-the-coach A1, 2026-10-01). The review
  // grades in expected points; this call used to have only the centipawns, so
  // the same move read "a mistake" in Learn and "an inaccuracy" in review
  // whenever the game was already lopsided. The mover's eval after the move
  // plus what it cost IS the eval before it, so the evals are in hand — hand
  // them over and `classifyMove` uses the review's bands. A mate score is not a
  // centipawn read; that case keeps the centipawn ladder.
  // The band reads the two scores the COST came from (#2 root cause 4): never
  // "after + cost", which glued a separate read to the price.
  const evals = args.scores
    ? { evalBefore: args.scores.bestWhiteCp, evalAfter: args.scores.playedWhiteCp, isWhiteMove: args.moverColor === 'white' }
    : {};
  const quality = classifyMove({
    wasBest,
    cpLoss: Math.max(0, args.cpLoss),
    missedMate: args.missedMate ?? null,
    allowedMate: args.allowedMate ?? null,
    ...evals,
  });
  if (!WORTH_SAYING.has(quality)) return { call: null, declined: 'quality-not-worth-saying' };
  // THE BANDS ARE STOCKFISH'S; THE FLOOR IS PEDAGOGY, AND THEY ARE NOT THE SAME
  // DECISION. Sharing `classifyMove`'s thresholds with the review (2026-08-10)
  // moved the start of 'inaccuracy' from 100 centipawns down to 50, which is
  // what the review has always called it — but a coach that stops to comment on
  // every half-pawn wobble teaches the student to stop listening. So the WORD
  // now means the same thing on both surfaces while the coach speaks from
  // exactly the same point it always did. Mate is exempt: walking into one is
  // worth saying whatever the centipawns read.
  const forcedMate = (args.missedMate ?? null) !== null || (args.allowedMate ?? null) !== null;
  // THE FLOOR SKIPS WOBBLES, NOT LESSONS (David's Learn game 2026-10-20,
  // 13.Bc3: 0.9 of a pawn, so the coach said nothing — and the move had taken
  // the bishop off e3, a knight-fork square). Below a mistake's cost the call
  // speaks only when the move failed by a MECHANISM the board shows
  // (`errorWhy.failed`), never on a bare cost or the better move alone.
  const underFloor = !forcedMate && Math.max(0, args.cpLoss) < args.errorBarCp;
  if (underFloor && args.side === 'coach') return { call: null, declined: 'under-the-floor' };
  if (!args.bestSan) return { call: null, declined: 'no-better-move-supplied' };
  // SHADOWED, and kept as a precondition rather than a live path: `classifyMove`
  // already returns 'best' when `wasBest`, so the quality guard above answers
  // first and this never fires (measured — `liveVoiceDefects.test.ts` asserts
  // the observed reason, not this one). It stays because everything below
  // depends on there being a DIFFERENT move to name, and a future change to the
  // quality bands must not silently make that assumption false.
  if (wasBest) return { call: null, declined: 'played-the-best-move' };

  // A "best move" that is not legal from this board means the caller handed in
  // a mismatched pair; say nothing rather than narrate a phantom.
  try {
    const board = new Chess(args.fenBefore);
    if (!board.moves().some((m) => bare(m) === bare(args.bestSan ?? ''))) return { call: null, declined: 'best-move-illegal-here' };
  } catch {
    return { call: null, declined: 'best-move-illegal-here' };
  }

  // ── WHEN THE MOVE WALKED INTO MATE, THAT IS THE WHY ─────────────────────
  //
  // David 2026-08-15: "Stating why a certain move is better than another?"
  // Measured on a Scholar's-mate blunder, the answer was "g6 was the move — it
  // would bring pieces to d6 and d7 over the next few moves." True, and a
  // ludicrous thing to say about the move that stops mate in one. `whyBetter`
  // reads the want-list of the line the better move produces, and a line that
  // simply survives has no want-list worth the name — so the weakest clause on
  // the board wins by default at the single highest-stakes moment in a game.
  //
  // COMPUTED, NOT ASSERTED (G0) — and at WHATEVER DEPTH STOCKFISH SAW.
  //
  // David 2026-08-15: "Can it see mate further out? Stockfish can, the computer
  // should see everything that Stockfish does." He is right, and the first cut
  // of this was scoped to `allowedMate === 1` because I reached for a one-ply
  // chess.js scan to prove it. That was solving a problem the engine had already
  // solved: `allowedMate` IS Stockfish's depth, at any N, and the engine's own
  // line from the better move is right here in `bestLineUci`.
  //
  // So the proof is the PV. Replay the engine's preferred line and ask whether
  // the MOVER ends up checkmated anywhere along it. If they do not, the better
  // move genuinely does avoid the mate the played move walked into — true for
  // mate in one, mate in five, mate in twelve, with no depth ceiling of our own
  // invention bolted under Stockfish's.
  //
  // Still refuses rather than guesses: no line, or a line that runs out before
  // the mate would have landed, produces no claim and the callout falls back to
  // the plan's own reason.
  const stopsMate = betterStopsMate(args.fenBefore, args.bestLineUci ?? null, args.allowedMate ?? null, args.moverColor);

  // THE BETTER MOVE'S REASONS ARE READ ONLY WHERE THEY ARE SAID (OS-18,
  // 14.Rd5 on David's record, 2026-10-20: on Learn, which names no better move
  // unasked, both were computed and dropped — ~0.6 s of main thread in front
  // of the verdict).
  let betterRead: { why: string; square: string; own: boolean } | null | undefined;
  const better = (): { why: string; square: string; own: boolean } | null => {
    if (betterRead === undefined) {
      betterRead = stopsMate
        ? { why: 'stop the mate', square: '', own: true }
        : args.bestLineUci
          ? whyBetter(args.fenBefore, args.bestLineUci, args.moverColor, args.playedSan, args.priorMove)
          : null;
    }
    return betterRead;
  };
  const cost = Math.round(Math.max(0, args.cpLoss));

  // THE COACH OWNS ITS OWN MISTAKES, IN THE FIRST PERSON, AND HANDS THE STUDENT
  // THE PUNISHMENT. Naming the move here is correct and is NOT the honesty
  // contract being bent: that contract withholds the STUDENT's move so they
  // have something to find. A move the coach has already played is on the
  // board — hiding it would be coyness, not teaching.
  // WHAT THEIR SLIP HANDS THE STUDENT, read off where it left the board
  // (Learn walk 2026-10-02, 6.h3: "go and take it" with the student still
  // −0.45). A slip that leaves them worse is a way back, not a prize.
  const theirSlipOffer = (moverAfter: number | null | undefined): string => {
    const studentAfter = typeof moverAfter === 'number' ? -moverAfter : null;
    // A STUDENT WHO WAS CLEARLY BEHIND is handed a way back, whatever side of
    // "level" a time-boxed read puts the result (clean-pass re-walk
    // 2026-10-04, G3 12.b3: "That brings you level" from a 1.2s read; depth 18
    // put it at −0.70 — the slip took them from −2.0 back into the game).
    const studentBefore = studentAfter !== null ? studentAfter - Math.max(0, args.cpLoss) : null;
    // Bands from the one ladder (evalBand, census 2026-10-10).
    const behind = (cp: number): boolean => cp < 0 && evalBand(cp) !== 'level';
    if (studentAfter !== null && studentAfter <= 0 && studentBefore !== null && behind(studentBefore) && evalBand(studentBefore) !== 'slightly') return ' That gives you a way back into the game — look for it.';
    if (studentAfter !== null && behind(studentAfter)) return ' That gives you a way back into the game — look for it.';
    // "That brings you level — look for the move that does it" said it was
    // done and still to do (Colle replay 2026-11-05, 24…Rc7): their slip only
    // OPENS the way back; the student's move takes it.
    if (studentAfter !== null && evalBand(studentAfter) === 'level') return ' That gives you a way back to level — look for the move that gets you there.';
    // A SMALL EDGE IS NOT A PRIZE, and "take" promises a capture the board may
    // not have (Learn walk 2026-10-02: "go and take it" at +0.45 with nothing
    // to take). A clear edge is something to find; a small one is to keep.
    if (studentAfter !== null && studentAfter < 100) return ' That tips the game your way — look for the move that keeps it.';
    return ' There is something here for you now — look for it.';
  };
  // THE OPPONENT IS "THEY", WHOEVER PLAYS IT (RULEBOOK V1/V2, 2026-10-07:
  // "never 'I'", the coach never talks about itself). A dictated move (David
  // 2026-09-30) and the coach's own reply are both said of THEM — the
  // first-person "That was a blunder from me" branch is gone.
  if (args.side === 'coach') {
    // THEIR MISTAKE GETS THE SAME DETAIL AS YOURS (David 2026-10-10: "The
    // opponent's moves MUST be the same level of detail as the users"): the
    // one error computer, read in their voice and said from the student's
    // seat — what their move lets you do, with the line on the board. Their
    // better move follows the surface's rule, like yours.
    const ew = errorWhy({
      secondReads: args.secondReads, costCp: Math.max(0, args.cpLoss),
      fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: args.moverColor,
      bestSan: args.bestSan, bestLineUci: args.bestLineUci ?? null, replyLineUci: args.replyLineUci,
      missedMate: args.missedMate ?? null, allowedMate: args.allowedMate ?? null, bestMate: args.bestMate ?? null,
      quality: quality as SpokenGradeLabel, priorMove: args.priorMove,
      replySan: args.replySan, replyKeptWin: args.replyKeptWin ?? null,
      namesBetterMove: args.namesBetterMove,
    });
    const stillHanging = missedCaptureStillOn(args.fenBefore, args.playedSan, args.bestSan, args.bestLineUci ?? null, args.priorMove);
    // WHAT THEY LET GO IS THE WHY (Learn audit 2026-10-14: "Their gxf6 is
    // imprecise. Your queen on a5 is still hanging, though" — the grade said
    // nothing). Their best was winning your piece, and it still hangs.
    const letGo = stillHanging ? `they could have won your ${stillHanging.piece} on ${stillHanging.square}, and it is still hanging — see to it` : null;
    // THE PUNISHMENT IS THE STUDENT'S NEXT MOVE, SO IT WAITS (David's
    // Smith-Morra replay 2026-10-19, move 25: "Their Kg8 is a mistake … Nhf6+
    // comes with check … After Nhf6+, exf6, Nxf6+, your knight forks …" — his
    // next three moves, before he played one). On this branch the punisher is
    // always the student: what their slip LETS YOU DO is pointed at, never
    // played out — the line is the answer to a question he has not asked
    // (LEARN NAMES NO MOVE UNASKED). Their missed capture (`letGo`) is THEIR
    // move, and their better move is a moment already past; both still speak.
    const why = (args.allowedMate ?? null) !== null ? 'it walks into mate' : letGo;
    const failedSaid = '';
    const costSaid = !why && !failedSaid && costFitsGrade(quality as SpokenGradeLabel, cost) ? ` — it throws away ${costWords(cost)} of advantage` : '';
    // A cost no line explains says the position they gave up — the same
    // reading as yours (`positionalReason`), seated for you.
    const theirPositional = !why && ew.positional ? ` ${toOtherSeat(ew.positional)}` : '';
    const head = `Their ${args.playedSan} is ${GRADE_WORD[quality as SpokenGradeLabel]}${why ? ` — ${why}` : costSaid}.${failedSaid}${theirPositional}`;
    const theirBetter = ew.better ? ` ${toOtherSeat(ew.better).replace(/ was the move\b/, ' was their move')}` : '';
    // With no why to say, the slip is still the student's chance — pointed at,
    // not named.
    const punish = stillHanging && why !== letGo
      ? ` Your ${stillHanging.piece} on ${stillHanging.square} is still hanging, though — see to it.`
      : !why && !failedSaid && quality !== 'inaccuracy' ? theirSlipOffer(args.moverEvalAfterCp) : '';
    if (!why && !failedSaid && !costSaid && !theirPositional && !theirBetter && !punish) return { call: null, declined: 'no-why' };
    const offers = !why && !failedSaid && quality !== 'inaccuracy' && !stillHanging ? { offersStudent: true as const } : {};
    return { call: { quality, side: 'coach', cost, said: `${head}${theirBetter}${punish}`, square: ew.namesBetter ? better()?.square ?? '' : '', ...offers } };
  }

  // THE STUDENT'S OWN MOVE, in the retroactive register the backward look uses:
  // past tense, second person, no scolding. `whatItAllowed` already says what
  // the move LET THEM DO; this is the half that was missing — what should have
  // been played, and what it would have done.
  // A GAMBIT IS TAUGHT FROM BOTH SIDES, NOT GRADED (hand walk 2026-09-24:
  // Naroditsky's b4 against the long-castled king was called "a mistake. a3
  // was the move"; his point — "if Black takes, the b-file opens straight onto
  // the king" — never came up). When the pushed pawn can be taken and taking
  // it opens a file beside their king, name the idea first and the engine's
  // preference second. A blunder is still called a blunder.
  // THE WHY AND ITS PROOF — the ONE computer every surface grades errors
  // through (David 2026-10-10: "Any error … same in review and everywhere
  // else. Unity!"). Read once, when it is needed.
  let ewRead: ErrorWhy | undefined;
  const ewOf = (): ErrorWhy => (ewRead ??= errorWhy({
    secondReads: args.secondReads, costCp: Math.max(0, args.cpLoss),
    fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: args.moverColor,
    bestSan: args.bestSan, bestLineUci: args.bestLineUci ?? null, replyLineUci: args.replyLineUci,
    missedMate: args.missedMate ?? null, allowedMate: args.allowedMate ?? null, bestMate: args.bestMate ?? null,
    quality: quality as SpokenGradeLabel, priorMove: args.priorMove,
    replySan: args.replySan, replyKeptWin: args.replyKeptWin ?? null,
    namesBetterMove: args.namesBetterMove,
  }));
  if (underFloor && !ewOf().failed) return { call: null, declined: 'under-the-floor' };
  const gambit = quality === 'blunder' || underFloor ? null : gambitFile(args.fenBefore, args.playedSan, args.moverColor);
  if (gambit) {
    const b = args.namesBetterMove ? better() : null;
    const said = args.namesBetterMove
      ? `Your move offers a pawn — if they take, the ${gambit}-file opens toward their king. The engine prefers ${args.bestSan}${b ? `, to ${b.why}` : ''}, so it is a practical try, not a free one.`
      : `Your move offers a pawn — if they take, the ${gambit}-file opens toward their king. It is a practical try, not a free one.`;
    return { call: { quality, side: 'student', cost, said, square: b?.square ?? '', ...(args.namesBetterMove ? { namesBetter: args.bestSan } : {}) } };
  }
  // STILL WINNING IS SAID FIRST (hand walk 1380, move 22: "gxh5 was a
  // mistake" — it won two pieces and left White +4). When the mover is still
  // clearly winning after the move, the teaching is the cleaner way, not a
  // grade: "gxh5 still wins, but Rxf8+ was cleaner — it would land a fork."
  // THE REASON — the one computer every surface speaks (`betterMoveReason`):
  // checks first, then what the line wins. A mate stop overrides it.
  const bestSan: string = args.bestSan;
  const reason = (): string | null => (stopsMate
    ? 'it would stop the mate'
    : (args.bestMate ?? null) !== null
      ? mateReason(args.fenBefore, bestSan, args.bestMate ?? null)
      : args.bestLineUci ? betterMoveReason(args.fenBefore, args.playedSan, bestSan, args.bestLineUci, args.moverColor, args.priorMove, false) : null);
  const after = args.moverEvalAfterCp;
  // …and CLEARLY BETTER is not a mistake either (pass-2 walk 2026-09-30: his
  // Bxc5 went +3.1 → +1.9 and was graded "a mistake" where he said "knocking
  // on the door of victory"). Still clearly on top: the teaching is the cleaner
  // way. "Wins" only where the eval says so.
  if (!underFloor && typeof after === 'number' && after >= STILL_BETTER_CP && quality !== 'blunder' && (args.allowedMate ?? null) === null) {
    const stands = after >= BLUNDER_CP ? 'still wins' : 'keeps you clearly on top';
    const named = args.namesBetterMove ? reason() : null;
    // WHERE THE SURFACE WITHHOLDS THE BETTER MOVE (Learn), the comparison is
    // the whole reason, so the bare verdict waits (prod Learn 2026-10-17: "e4
    // keeps you clearly on top." — nothing to learn from). A surface that names
    // moves still says the standing in place of a wrong grade (pass-2 walk).
    if (!args.namesBetterMove) return { call: null, declined: 'no-why' };
    const said = named
      ? `Your move ${stands}, but ${args.bestSan} was cleaner — ${named}.`
      : `Your move ${stands}.`;
    return { call: { quality, side: 'student', cost, said, square: named ? better()?.square ?? '' : '', ...(named ? { namesBetter: args.bestSan } : {}) } };
  }
  if (!underFloor && typeof after === 'number' && after >= BLUNDER_CP && (args.allowedMate ?? null) === null) {
    if (!args.namesBetterMove) return { call: null, declined: 'no-why' };
    const named = reason();
    const said = named
      ? `Your move still wins, but ${args.bestSan} was cleaner — ${named}.`
      : `Your move still wins.`;
    return { call: { quality, side: 'student', cost, said, square: named ? better()?.square ?? '' : '', ...(named ? { namesBetter: args.bestSan } : {}) } };
  }
  // No why → the grade is not said.
  const ew = ewOf();
  const graded = errorGradeSentence(ew, quality as SpokenGradeLabel, cost);
  if (graded === `${GRADE_WORD[quality as SpokenGradeLabel]}.`) return { call: null, declined: 'no-why' };
  // THE STUDENT'S MOVE IS NOT NAMED BACK (David 2026-11-09: "the user knows
  // that, they see it play out"): "Your move was a blunder", never "h3 was".
  const said = `Your move was ${graded}`;
  // The mark follows the sentence: the better move's square where it is
  // named, else the square the why is about.
  const mark = ew.namesBetter ? better()?.square ?? '' : ew.failedSquares[0] ?? ew.lostSquare ?? '';
  const named = ew.failedSquares.length ? ew.failedSquares : ew.lostSquare ? [ew.lostSquare] : [];
  // A cost said with its line draws that line (A-plan P6).
  const costShown = !ew.line && ew.costLine && ew.costTail && said.includes(ew.costTail.trim()) ? ew.costLine : null;
  const costProof = costShown ? lineProofFromUci(costShown.fen, costShown.uci, lineSeatAt(costShown.fen, args.moverColor === 'white' ? 'w' : 'b')) : null;
  return { call: { quality, side: 'student', cost, said, square: mark, ...(named.length ? { squares: named } : {}), ...(ew.proof ? { proof: ew.proof } : costProof ? { proof: costProof } : {}), ...(costShown ? { line: costShown } : {}), ...(ew.lostSquare ? { lostSquare: ew.lostSquare } : {}), ...(ew.namesBetter ? { namesBetter: ew.namesBetter } : {}), ...(ew.line ? { line: ew.line } : {}), ...(ew.pattern ? { pattern: ew.pattern } : {}), ...(ew.guardLeft ? { guardLeft: ew.guardLeft } : {}) } };
}

/**
 * WHAT THE MOVE ALLOWED — the why of a mistake that wins them nothing (David
 * 2026-10-10: every mistake follows with its why and proof). The engine's
 * reply to the played move, with what that reply does (the one why-computer,
 * read from their seat and said from the student's), and the reply line for
 * the board. Null when there is no engine line to prove it.
 */
const ALLOWED_DOES_SOMETHING = /\b(?:attacks?|attacking|checks?|x-ray|forks?|pins?|skewers?|wins?|winning|threatens?|traps?|mates?|checkmate)\b/i;

/** THEIR CHECKS IN THE ENGINE'S LINE — two or more checks on the mover's
 *  king within the line's first twelve plies, said by their moves. A line
 *  that wins material or mates is another reader's; this one names the hunt. */
function kingHunt(
  fenBefore: string, playedSan: string, replyLineUci: readonly string[], moverColor: 'white' | 'black',
): { said: string; line: { fen: string; uci: string[] } } | null {
  if (replyLineUci.length < 3) return null;
  try {
    const c = new Chess(fenBefore);
    c.move(playedSan);
    const them = moverColor === 'white' ? 'b' : 'w';
    const checks: string[] = [];
    // The line drawn starts at their first check: the quiet moves before it
    // are not what the words say, and the mover's would hint a move.
    let start: string | null = null;
    const uci: string[] = [];
    for (const u of replyLineUci.slice(0, 12)) {
      const before = c.fen();
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (!m) break;
      const isCheck = m.color === them && c.inCheck();
      if (isCheck && start === null) start = before;
      if (start !== null) uci.push(u);
      if (isCheck) checks.push(`${them === 'b' ? '…' : ''}${m.san}`);
      if (checks.length >= 3 || c.isGameOver()) break;
    }
    if (checks.length < 2 || start === null) return null;
    return { said: andList(checks), line: { fen: start, uci } };
  } catch { return null; }
}

/** THE MOVE A REPLY'S WHY NAMES NEXT (marks sweep 2026-11-19: "It let you
 *  play Bf6, which threatens Qxg7#" drew Bf6 and nothing for the mate it
 *  threatens). The why's own move after the reply — the threat it makes —
 *  plays on the board after the reply with the same side to move again, so the
 *  words' line is the reply, then that move: two boards, one line said. */
function followUpLines(fenAfter: string, replySan: string, why: string): SpokenLine[] | null {
  try {
    const c = new Chess(fenAfter);
    if (!c.move(replySan)) return null;
    const again = flipSideToMove(c.fen());
    if (!again) return null;
    for (const san of extractMentionedSans(why)) {
      try {
        const m = new Chess(again).move(san.replace(/^…/, ''));
        if (m) return [{ fen: fenAfter, sans: [replySan] }, { fen: again, sans: [m.san] }];
      } catch { /* not this side's move there */ }
    }
  } catch { /* no board */ }
  return null;
}

/** WHAT THEIR REPLY DOES, AS DATA (card errorWhy F8): the reply's action and
 *  its target on the board after it — a capture of the mover's piece, a check
 *  on the mover's king, or the mover's most valuable piece the replying piece
 *  newly attacks. The target is the MOVER's piece, by square, type and colour,
 *  read off the board (never the replying piece's own square). */
export interface ReplyAct {
  kind: 'capture' | 'check' | 'attack';
  target: { square: string; piece: PieceSymbol; color: 'w' | 'b' };
}
export function replyAct(fenAfter: string, replyUci: string | undefined): ReplyAct | null {
  if (!replyUci) return null;
  try {
    const before = new Chess(fenAfter);
    const mover = before.turn() === 'w' ? 'b' : 'w';
    const c = new Chess(fenAfter);
    const r = c.move({ from: replyUci.slice(0, 2), to: replyUci.slice(2, 4), promotion: replyUci[4] });
    if (!r) return null;
    if (r.captured) return { kind: 'capture', target: { square: r.to, piece: r.captured, color: mover } };
    if (c.inCheck()) { const k = c.findPiece({ type: 'k', color: mover })[0]; return k ? { kind: 'check', target: { square: k, piece: 'k', color: mover } } : null; }
    let best: ReplyAct['target'] | null = null;
    for (const p of c.board().flat()) {
      if (!p || p.color !== mover || p.type === 'k') continue;
      if (!c.attackers(p.square, r.color).includes(r.to)) continue;
      if (before.attackers(p.square, r.color).includes(r.from)) continue;
      if (!best || MATERIAL_VALUE[p.type] > MATERIAL_VALUE[best.piece]) best = { square: p.square, piece: p.type, color: mover };
    }
    return best ? { kind: 'attack', target: best } : null;
  } catch { return null; }
}

export function allowedReply(
  fenBefore: string, playedSan: string, replyLineUci: readonly string[], moverColor: 'white' | 'black',
): { said: string; line: { fen: string; uci: string[] }; lines?: SpokenLine[] } | null {
  if (!replyLineUci || replyLineUci.length === 0) return null;
  try {
    const c = new Chess(fenBefore);
    c.move(playedSan);
    const fenAfter = c.fen();
    const u = replyLineUci[0];
    const reply = new Chess(fenAfter).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (!reply) return null;
    const them: 'w' | 'b' = moverColor === 'white' ? 'b' : 'w';
    const noun = `${them === 'b' ? '…' : ''}${reply.san}`;
    // A NAMED MOVE IS NOT A WHY: no clause for what the reply does → no call.
    const why = moveWhy(fenAfter, reply.san, them, captureRunAfterMove(null, fenBefore, playedSan));
    // WHY A MOVE WAS A MISTAKE IS SOMETHING THEIR REPLY DOES TO YOU — an
    // attack, a check, a pin, a win. "…e5, which stakes out the centre" is a
    // description of their move, not why yours failed; empty > generic.
    if (!why || !ALLOWED_DOES_SOMETHING.test(why)) return null;
    // A PLAIN HIT COSTS SOMETHING ONLY IF THE HITTING PIECE STAYS (Coach Build
    // Board: "can be hit" only when the hit costs something): an attack by a
    // piece the mover simply takes off its square is no reason the move
    // failed (…Bd2 "attacks the rook on e1" with Qxd2 winning the bishop).
    if (!reply.captured && !/\b(?:checks?|forks?|pins?|skewers?|wins?|winning|traps?|mates?|checkmate|x-ray)\b/i.test(why)) {
      const afterReply = new Chess(fenAfter);
      afterReply.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const mover: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
      // A piece (never a pawn's lever) the mover wins outright: the whole piece.
      if (reply.piece !== 'p' && signedLegalSeeFor(afterReply.fen(), reply.to, mover) >= MATERIAL_VALUE[reply.piece]) return null;
    }
    // A CAPTURE THEY ARE PAID BACK FOR IS A TRADE, not "takes your rook" (probe
    // 2026-10-10, Rc8: Rxc8 Rxc8). Said only when the mover is behind over
    // the whole line, the played move's own capture included.
    // With only their reply in hand, the exchange count on the square decides
    // (a recapture the line does not show is still a recapture).
    if (reply.captured && replyLineUci.length < 2 && signedLegalSeeFor(fenAfter, reply.to, them) <= 0) return null;
    if (reply.captured) {
      const sans: string[] = [playedSan];
      const r = new Chess(fenAfter);
      for (const uci of replyLineUci) {
        let mv;
        try { mv = r.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
        if (!mv) break;
        sans.push(mv.san);
      }
      const proof = proofCut(fenBefore, sans, moverColor === 'white' ? 'w' : 'b');
      // "Wins the queen" only when they NET the queen over the line — the same
      // rule `punishmentOf` keeps (Learn walk 2026-10-10: Nxe4 Bxa5 Nxa5 is a
      // queen for a knight and a bishop, said as "wins the queen").
      const lost = proof && !proof.mate && proof.ledger ? -proof.ledger.netPawns : 0;
      if (!proof?.mate && lost < MATERIAL_VALUE[reply.captured]) return null;
    }
    return {
      said: `${noun}, which ${toOtherSeat(why)}`,
      // THE LINE DRAWN IS THE LINE SAID — their reply and the one answer it
      // forces (hard-question walk 2026-10-11: four plies were drawn, two
      // more of the mover's own moves under words naming only …e5).
      line: { fen: fenAfter, uci: replyLineUci.slice(0, 2) },
      ...((): { lines?: SpokenLine[] } => { const l = followUpLines(fenAfter, reply.san, why); return l ? { lines: l } : {}; })(),
    };
  } catch { return null; }
}

/** WHY AN ERROR WAS AN ERROR — the ONE computer every surface grades a move
 *  through (David 2026-10-10: "Any error. Same in review and everywhere else.
 *  Unity!"). Said in the MOVER's voice ("it let them …"); a surface speaking
 *  to the other side seats it.
 *
 *  The order is the heart of the app's: what the move ALLOWED first — the
 *  material it lets them win, the mate it let slip, else the reply it let them
 *  play and what that reply does — then, ONLY where the surface allows it, the
 *  better move with its reason (Review: the game is over; Learn free play and
 *  tactics: the why only, the move when the student asks for it).
 *
 *  The proof is the line those words name, drawn on the board, when there is
 *  one. The contract is light (David 2026-10-10: "Not every miss needs the
 *  proof"): with no why at all, the grade says its cost. */
export interface ErrorWhy {
  /** THE CAUSE AS DATA (`mistakeCause`): what every recipe keys on; the
   *  sentences above are this cause said in errorWhy's own words. */
  cause: MistakeCause;
  /** "it let them win a piece …" / "it let a forced mate slip" / "it let them
   *  play …d5, which …" — null when nothing it allowed can be said. */
  consequence: string | null;
  /** The punishing line played out (" The line: …"), or ''. */
  tail: string;
  /** WHY IT FAILED, by its mechanism (`whyItFailed`): "That left your knight
   *  on e5 hanging — the pawn on d4 just takes it." A full sentence in the
   *  mover's voice, said in place of `consequence` when it fires. */
  failed: string | null;
  /** The squares the mechanism is about (target, then what refutes it). */
  failedSquares: string[];
  /** THE POSITIONAL REASON (`positionalReason`) — a costly move that wins
   *  nothing either way, in the mover's voice ("The king is less sheltered
   *  after this than after the better move."), or null. The same reading the
   *  record files for the slip. */
  positional: string | null;
  /** "Bg5 was the move — it would …", or the mate line that slipped; null
   *  when the surface withholds the move or no reason exists. */
  better: string | null;
  /** The better move and its bare reason ("it would …"), for a surface that
   *  words the comparison itself (Review: "the stronger move was …"). Null
   *  exactly when `better` is. */
  bestSan: string | null;
  reason: string | null;
  /** The line the words name, as a proof — absent when nothing is shown. */
  proof?: Proof;
  line?: { fen: string; uci: string[] };
  /** THE LINE THE CONSEQUENCE'S WORDS NAME when it runs past one board — the
   *  reply they were let into, then the move its why names ("Bf6, which
   *  threatens Qxg7#"), each on the board it is played on. */
  allowedLines?: SpokenLine[];
  /** A cost with nothing else to say, proven by the engine's answer — said
   *  after the cost on the STUDENT's own grade only (" The line: …"). */
  costTail?: string;
  costLine?: { fen: string; uci: string[] };
  lostSquare?: string;
  namesBetter?: string;
  pattern?: string;
  /** THE REPLY THE CONSEQUENCE NAMED as their punishment ("it let them win
   *  material, starting with Qg5+"), so a later sentence about the same
   *  punishment names the same move (Review 2026-10-21, 27.Rb3: the verdict
   *  said …Qg5+ and the preventive line said …Qg6+). Absent when the
   *  consequence names no punishing reply. */
  punishFirst?: string;
  /** The square or piece the moved piece stopped guarding, when the mechanism
   *  is a guard it left (`whyItFailed` 'abandoned-square' / 'abandoned-defender'). */
  guardLeft?: string;
  /** The one reason walker's lines (`costReason`), as data for a recipe that
   *  names the piece won: what the move allowed (from the board after it) and
   *  what it missed (from the board before it). Never words. */
  allowedReasonLine?: { fen: string; uci: string[] };
  missedReasonLine?: { fen: string; uci: string[] };
  /** What the reply the move allowed DOES, typed (`replyAct`) — set whenever
   *  a reply reader (single reply, allowed reply) named the cause. */
  allowedAct?: ReplyAct;
}

/** NO LINE KNOWN: the board's own answer to the played move — the capture of
 *  one of the mover's pieces that wins the most by the pin-aware exchange
 *  count, unless taking it walks into a counter-tactic (a fork or a bigger
 *  regain elsewhere — SEE cannot see past its own square). One move, so the
 *  readers below treat it as a single reply and a trade is never a win. */
function boardReplyUci(fenBefore: string, playedSan: string, moverColor: 'white' | 'black'): string[] {
  try {
    const c = new Chess(fenBefore);
    if (!c.move(playedSan)) return [];
    const mc: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
    let worst: { uci: string; san: string; gain: number } | null = null;
    for (const cap of c.moves({ verbose: true })) {
      if (!cap.captured) continue;
      const victim = c.get(cap.to);
      if (!victim || victim.color !== mc) continue;
      const gain = legalSeeGain(c.fen(), cap.to);
      if (gain > 0 && (!worst || gain > worst.gain)) worst = { uci: `${cap.from}${cap.to}${cap.promotion ?? ''}`, san: cap.san, gain };
    }
    if (!worst || captureHasCounterTactic(c.fen(), worst.san, mc, worst.gain)) return [];
    return [worst.uci];
  } catch { return []; }
}

/** NO ENGINE LINE: the board's own answer to a move, said as a line — the
 *  mate in one it allows first (a capture count cannot see it: "…Nf6?" let
 *  Qxf7# through and the capture read called it "hits your knight"), else the
 *  winning capture (`boardReplyUci`). The wrong-try computer reads this when
 *  the engine gives it nothing (`puzzleTeaching.refuteWrongTry`). */
export function boardAnswerUci(fenBefore: string, playedSan: string, moverColor: 'white' | 'black'): string[] {
  try {
    const c = new Chess(fenBefore);
    if (!c.move(playedSan)) return [];
    for (const r of c.moves({ verbose: true })) {
      const probe = new Chess(c.fen());
      probe.move(r.san);
      if (probe.isCheckmate()) return [`${r.from}${r.to}${r.promotion ?? ''}`];
    }
  } catch { return []; }
  return boardReplyUci(fenBefore, playedSan, moverColor);
}

/** THE OTHER READS OF THE SAME BOARDS a line came from — the same search two
 *  depths shallower (`AnalysisLine.earlier`), the record's own read, a deeper
 *  read. A line past two moves is named only when one of them plays it too
 *  (`lineTrust`, WO-DECIDER-02). `reply`: reads of the board after the move;
 *  `best`: reads of the board before it. */
export interface SecondReads {
  reply: ReadonlyArray<readonly string[] | null | undefined>;
  best: ReadonlyArray<readonly string[] | null | undefined>;
}
/** NO ENGINE LINE TO VOUCH FOR — the line is a single move (the game's actual
 *  reply, the board's own one-move answer) or a stored record analysed before
 *  second reads were kept. Every surface with an engine read passes that
 *  read's own shallower pass instead (`secondReadsOf`, `recordSecondReads`). */
export const NO_SECOND_READ: SecondReads = { reply: [], best: [] };

/** The free second reads of two engine reads: each one's own search, two
 *  depths shallower (`AnalysisLine.earlier`). `before` is the read of the
 *  board before the move (the best line), `after` the read after it. */
/** The second reads a STORED record kept beside its lines (`pv.earlierPlayed`
 *  / `pv.earlierBest`, the same search two depths shallower). A record
 *  analysed before they were kept has none — one read, named only near. */
export function recordSecondReads(pv: { earlierPlayed?: readonly string[]; earlierBest?: readonly string[] } | null | undefined): SecondReads {
  return { reply: [pv?.earlierPlayed ?? null], best: [pv?.earlierBest ?? null] };
}

export function secondReadsOf(
  before: { topLines?: ReadonlyArray<{ earlier?: { moves: string[] } | null }> } | null | undefined,
  after: { topLines?: ReadonlyArray<{ earlier?: { moves: string[] } | null }> } | null | undefined,
): SecondReads {
  return { best: [before?.topLines?.[0]?.earlier?.moves ?? null], reply: [after?.topLines?.[0]?.earlier?.moves ?? null] };
}

/** THE MECHANISM READER, from the one error computer (`whyItFailed` is
 *  called from this file only — `oneErrorComputer.gate`): how a move that
 *  drops material loses it, for a computer that words a TRY's loss
 *  (`weighedMoves.tryLossMechanism`) rather than a played error. */
export function moveLossMechanism(args: Parameters<typeof whyItFailed>[0]): ReturnType<typeof whyItFailed> | null {
  try { return whyItFailed(args); } catch { return null; }
}

export function errorWhy(args: {
  /** REQUIRED — the other reads of these boards, or `NO_SECOND_READ`. */
  secondReads: SecondReads;
  /** REQUIRED — what the move cost the mover, centipawns, or null when the
   *  surface has no score (then the grade stands in: a pawn for a mistake,
   *  three for a blunder). The one reason (`costReason`) must cover most of
   *  it — a pawn never explains a lost knight. */
  costCp: number | null;
  fenBefore: string;
  playedSan: string;
  moverColor: 'white' | 'black';
  bestSan: string | null;
  bestLineUci: readonly string[] | null;
  /** The line after the played move (their reply first). `null` = no line is
   *  known (a chat question, a drill try): the board's own answer is read
   *  instead (`boardReplyUci`). `[]` = the surface has a line and it proves
   *  nothing to say. */
  replyLineUci: readonly string[] | null;
  missedMate: number | null;
  allowedMate: number | null;
  /** The better move starts a forced mate: its length, or 'forced' when a
   *  surface knows only that it does (Review reads it off the evals). */
  bestMate: number | 'forced' | null;
  quality: SpokenGradeLabel;
  priorMove: PriorMove;
  replySan?: string | null;
  replyKeptWin?: boolean | null;
  /** REQUIRED — the surface's answer, never a default (see the doc above). */
  namesBetterMove: boolean;
}): ErrorWhy {
  const replyLineUci = args.replyLineUci ?? boardReplyUci(args.fenBefore, args.playedSan, args.moverColor);
  // Required by type at every caller; an untyped caller (a test fixture) that
  // gives none has one read, and is read as one.
  const second: SecondReads = args.secondReads ?? NO_SECOND_READ;
  // THE ONE REASON (WO-DECIDER-02, David 2026-10-28: "Remember we have a
  // unified coach"): what the move allowed and what it missed are read by the
  // same walker Review reads (`costReason`) — the first blow in the line that
  // covers most of the cost and holds — and its line is named on the same
  // rule (`lineTrust`). Every surface that grades a move gets the same reason
  // for it; only the words around it differ.
  const moverWB: 'w' | 'b' = args.moverColor === 'white' ? 'w' : 'b';
  const reasonCost = args.costCp ?? (args.quality === 'blunder' ? 300 : args.quality === 'mistake' ? 100 : 0);
  const playedUci = (() => { try { const m = new Chess(args.fenBefore).move(args.playedSan); return `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; } })();
  const readReason = (after: boolean): CostReason | null => {
    if (args.quality === 'inaccuracy') return null;
    try {
      return costReason({
        fenBefore: args.fenBefore, playedSan: args.playedSan, mover: moverWB, student: moverWB, costCp: reasonCost,
        after: after && replyLineUci.length ? { uci: replyLineUci, source: 'record', seconds: second.reply } : null,
        before: !after && args.bestLineUci?.length ? { uci: args.bestLineUci, source: 'record', seconds: second.best } : null,
        priorMove: args.priorMove,
        // What it allowed is measured against the better move's line; what it
        // missed against the move played and its reply line.
        against: after ? (args.bestLineUci?.length ? args.bestLineUci : null) : (playedUci ? [playedUci, ...replyLineUci] : null),
      });
    } catch { return null; }
  };
  let allowedRead: CostReason | null | undefined;
  let missedRead: CostReason | null | undefined;
  const allowedReason = (): CostReason | null => (allowedRead === undefined ? (allowedRead = readReason(true)) : allowedRead);
  const missedReason = (): CostReason | null => (missedRead === undefined ? (missedRead = readReason(false)) : missedRead);
  const bare = (x: string): string => x.replace(/[+#]$/, '');
  const bestSan = args.bestSan && bare(args.bestSan) !== bare(args.playedSan) ? args.bestSan : null;
  const stopsMate = bestSan ? betterStopsMate(args.fenBefore, args.bestLineUci, args.allowedMate, args.moverColor) : false;
  const reason = !bestSan || !args.namesBetterMove ? null
    : stopsMate
      ? 'it would stop the mate'
      : args.bestMate !== null
        ? mateReason(args.fenBefore, bestSan, args.bestMate === 'forced' ? null : args.bestMate)
        // A MATE ALLOWED IS ANSWERED BY THE MATE STOPPED, OR NOT AT ALL (hard
        // walk 2026-10-11, 21.e6: "Nge2 was the move — it would complete your
        // development"). A reason that is not about the mate tells the student
        // the problem was something else; unproven, the better move is held.
        : args.allowedMate !== null
          ? null
          : (() => {
            // The line half first: what the better move's own line wins.
            const fact = args.bestLineUci?.length ? betterMoveFact(args.fenBefore, args.playedSan, bestSan, args.bestLineUci, args.moverColor, args.priorMove) : null;
            // …unless the better move simply takes the piece their line wins
            // out of reach: that IS its answer to what the mistake allowed,
            // and a route the piece might walk later is not (Learn audit
            // 2026-10-20: "Bf5 was the move — it would walk the bishop on g4
            // round to g6", after Nc6 let them take it on g4). Checks first
            // stays first: it is a different lesson, the move order.
            const escape = fact?.kind === 'checks-first' ? null : betterMovesTheTarget(args.fenBefore, args.playedSan, bestSan, replyLineUci, args.moverColor);
            if (escape) return escape;
            if (fact?.kind === 'checks-first') return phraseBetterMove(fact);
            // A CONCRETE WIN OUTRANKS A ROUTE (David 2026-11-18, the Learn
            // preview: "head on to f6, and take the pawn when it arrives" was
            // said where the same line threatens mate on g7, and "take the
            // knight on f4" where Bxf4 wins it outright). The reasons were
            // picked by a fixed order with the line's route reading first, so
            // the win this computer also had never spoke. What the better move
            // WINS is its reason before any walk of its pieces.
            const win = betterMoveWins(args.fenBefore, bestSan, args.moverColor, missedReason());
            if (win) return win;
            if (fact) return phraseBetterMove(fact);
            return betterGuardsTheLine(args.fenBefore, args.playedSan, bestSan, replyLineUci, args.moverColor)
              ?? (args.bestLineUci?.length ? boardHalfReason(args.fenBefore, bestSan, args.moverColor, args.priorMove) : null);
          })();
  // NAMED WITH ITS REASON, OR NOT NAMED (Learn walk, fresh Nimzo game,
  // 2026-09-26: "exd5 was a mistake. e5 was the move." — nothing said why).
  const should = reason && bestSan ? `${bestSan} was the move — ${reason}.` : '';
  // WHAT THE MOVE ALLOWED IS ONLY WHAT IT CAUSED (Learn walk 2026-10-10:
  // "Nxe4 was imprecise — it let them play Bxa5, which wins the queen" — the
  // queen was hanging before Nxe4 and lost whatever was played). A reply that
  // was already on the board and still there after the better move is not
  // this move's doing; then nothing it allowed is said.
  const caused = causedByTheMove(args.fenBefore, args.playedSan, bestSan, replyLineUci[0] ?? null, args.moverColor);
  // THE MECHANISM FIRST (`whyItFailed`, folded in 2026-10-10 — it was a
  // second why-computer beside this one, called by four surfaces on their
  // own): held by a defender, a piece left hanging, a defender abandoned, an
  // in-between check, a fork walked into. Its outcome is read off the same
  // reply line by the same ledger.
  const failedRaw = caused && args.allowedMate === null
    ? (() => { try { return whyItFailed({ fenBefore: args.fenBefore, playedSan: args.playedSan, studentColor: args.moverColor, playedLineUci: replyLineUci.length ? replyLineUci : null }); } catch { return null; } })()
    : null;
  // A GUESS AT THE MOVE'S AIM IS NEVER THE WHY OF A MOVE THAT MISSED SOMETHING
  // (Danya's speedrun 25.Ne5, 1.6 pawns: "That eyed the pawn on f7, but the
  // king holds it" — nobody took on f7; Rc2's line won a queen for a rook and
  // a pawn). The held-by-defender reading explains an illusory threat; when
  // the better move's own line wins material (named or not), the miss is the
  // cost and the eyed target was never it.
  const failedRead = failedRaw?.kind === 'held-by-defender' && bestSan
    && (missedReason() !== null || betterMoveWins(args.fenBefore, bestSan, args.moverColor, null) !== null || bestWinsOnBoard(args.fenBefore, bestSan))
    ? null : failedRaw;
  // "They missed it" only when their actual reply neither took it nor is the
  // engine line's first move (which takes it a move later — walk 900).
  const failed = failedRead
    ? (() => {
      const reply = args.replySan ?? null;
      if (!failedRead.missed || reply === null) return failedRead.line;
      const tookIt = bare(reply).includes(`x${failedRead.squares[0]}`);
      let onLine = false;
      try {
        const c = new Chess(args.fenBefore);
        c.move(args.playedSan);
        const u = replyLineUci[0];
        onLine = !!u && c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san === reply;
      } catch { onLine = false; }
      return !tookIt && !onLine ? failedRead.missed : failedRead.line;
    })()
    : null;
  const takenOnTheWay = args.quality === 'inaccuracy' || !caused || failed ? null : punishmentOf(args.fenBefore, args.playedSan, replyLineUci, args.moverColor);
  // A PAWN TAKEN ON THE WAY IS NOT THE WHY OF A HUNT (20.Qg3+, a 4.6 cost:
  // the line takes the c2 pawn with …Bxc2 and then checks the king down the
  // c-file). A win the plan reader names that covers under half the cost
  // yields to the king hunt the same line reads; the hunt is the cost.
  const smallWin = takenOnTheWay ? winClauseValue(takenOnTheWay.why) : null;
  const huntOverWin = smallWin !== null && smallWin * 100 * 2 < reasonCost && args.missedMate === null && args.allowedMate === null
    && !!kingHunt(args.fenBefore, args.playedSan, replyLineUci, args.moverColor);
  const punishment = huntOverWin ? null : takenOnTheWay;
  // "AND THEY MISSED IT" ONLY WHEN THEIR REPLY DID NOT KEEP THE WIN (walk
  // oct3a, 28.h5).
  const missed = !!punishment?.first && (args.replySan ?? null) !== null
    && bare(args.replySan ?? '') !== bare(punishment.first) && args.replyKeptWin !== true;
  // ONLY THEIR REPLY, NO LINE (a game's actual answer, a one-move engine
  // read): what that one move wins, by the exchange count on its square, so a
  // trade is never called a win. The line reader above needs four plies.
  const single = caused && !failed && !punishment && args.missedMate === null && replyLineUci.length > 0 && replyLineUci.length < 4
    ? (() => {
      try {
        const c = new Chess(args.fenBefore);
        c.move(args.playedSan);
        const u = replyLineUci[0];
        const san = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
        const p = replyPunishment(args.fenBefore, args.playedSan, san);
        return p ? { said: `${args.moverColor === 'white' ? '…' : ''}${p.replySan}${p.gerund ? `, ${p.gerund}` : ''}`, line: { fen: c.fen(), uci: [u] } } : null;
      } catch { return null; }
    })()
    : null;
  const allowed = caused && !failed && !punishment && !single && args.missedMate === null
    ? allowedReply(args.fenBefore, args.playedSan, replyLineUci, args.moverColor)
    : null;
  // A KING HUNT: no material settles, but the engine's line keeps checking
  // the mover's king (hard-question walk 2026-10-11, 20.Qg3+: "a blunder" with
  // no why — the punishment was …Rc1+, Kxc1, …Qc8+, …Qc2+).
  const hunt = !failed && !punishment && !single && !allowed && args.missedMate === null && args.allowedMate === null && args.quality !== 'inaccuracy'
    ? kingHunt(args.fenBefore, args.playedSan, replyLineUci, args.moverColor)
    : null;
  // THE FAR LOSS (WO-DECIDER-02, David 2026-10-28: "Deeper means more
  // profound … not more spoken"). Every reader above stops at the heard
  // horizon, so a cost that lands four to ten moves on had no reason (30 of
  // 304 costly moves over 34 of his games, 26 more on the better move's side).
  // The one ledger rule over the engine's whole line, said short — what they
  // win and how far on — with the line walked on the board.
  // The one reason walker over the whole line (WO-DECIDER-02): what they win
  // and how far on, named only on the naming rule — held, the cost stands
  // without it.
  const farLoss = caused && !failed && !punishment && !single && !allowed && !hunt
    && args.missedMate === null && args.allowedMate === null && args.quality !== 'inaccuracy' && replyLineUci.length > 0
    ? (() => {
      const r = allowedReason();
      if (!r || r.mate || !r.trust.name) return null;
      return { said: `it let them win ${reasonWinWords(r, [])} ${movesOn(Math.ceil(r.blowPlies / 2))}`, line: { fen: r.fen, uci: r.plies.map((p) => p.uci) } };
    })()
    : null;
  // The square their reply takes on, when the single or allowed reader names
  // it — so a surface can tell it is the same loss a fundamental names
  // ("That left your knight on f6 open to gxf6" + "it let them play gxf6,
  // which wins the knight" were both said, walk 2026-10-11).
  const replyTaken = single || allowed ? (() => {
    try {
      const c = new Chess(args.fenBefore);
      c.move(args.playedSan);
      const u = replyLineUci[0];
      const m = u ? c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) : null;
      return m?.captured ? capturedSquare(m) : undefined;
    } catch { return undefined; }
  })() : undefined;
  // WALKING INTO MATE IS ITS OWN WHY — the mate is the cost, whatever the
  // centipawns read.
  // THE MATE SAYS HOW (Learn audit 2026-10-14: "it let them force mate in 14"
  // — a count the student cannot check and no way in). A short mate is played
  // out; a long one names the move it starts with, and its count only where
  // the student can still follow it (five moves or fewer).
  // ROTATED on the board (prod focus audit 2026-11-09: "Your move was a
  // blunder — it let them force mate" four times in one game's last moves).
  const lets = rotateStem(['it let them force mate', 'it walks into a forced mate', 'it hands them a forced mate'], stemKeyOf(args.fenBefore));
  const allowedMateWords = (n: number): string => {
    try {
      const c = new Chess(args.fenBefore); c.move(args.playedSan);
      const opp = args.moverColor === 'white' ? 'b' : 'w';
      const ml = mateLine(c.fen(), replyLineUci, opp, undefined, { minPlies: 1 });
      if (ml && ml.plies.length <= 3) return `${lets}: ${seatedLine(ml.sans, 'they')}`;
      const u = replyLineUci[0];
      const m = u ? c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) : null;
      const count = n > 0 && n <= 5 ? ` in ${n}` : '';
      return m ? `${lets}${count}, starting with ${m.color === 'b' ? '…' : ''}${m.san}` : `${lets}${count}`;
    } catch { return lets; }
  };
  const consequence = args.allowedMate !== null
    ? allowedMateWords(Math.abs(args.allowedMate))
    : punishment
    ? `it let them ${punishment.why}${missed ? ', and they missed it' : ''}`
    // A LOST MATE is the cost when nothing was taken (Damiano walk, 32.Rxc7).
    : args.missedMate !== null
      ? 'it let a forced mate slip'
      : single ? `it let them play ${single.said}`
        : allowed ? `it let them play ${allowed.said}`
          : hunt ? `it let them go after your king: ${hunt.said}`
            : farLoss ? farLoss.said : null;
  // THE PUNISHING LINE, PLAYED OUT (David 2026-09-30: "teach more line
  // calculations"): to where their material lands, with what it wins.
  let tail = '';
  let line: ErrorWhy['line'];
  // The punishing line is the one reason's line — the first blow that covers
  // the cost — and it is played out only on the naming rule.
  if (punishment && replyLineUci.length >= 2) {
    const r = allowedReason();
    if (r && !r.mate && r.trust.name && r.plies.length >= 2) {
      const sans = reasonSans(r);
      // The voice says the shape; the board walks the line (proof guard 2).
      // What it wins beyond the moves said: a line said to "a1, making a
      // queen" has named its gain (prod Review 2026-11-06).
      // A long line is said by the one shaper, so the capture that wins the
      // material is named, never only the line's first move (David
      // 2026-11-09: "yes!").
      const won = reasonWinWords(r, lineShapePlies(sans, r.fen, 'first'));
      tail = ` The line: ${lineShape(sans, 'they', r.fen, 'first')}${won ? ` — they win ${won}` : ''}.`;
      line = { fen: r.fen, uci: r.plies.map((p) => p.uci) };
    }
  }
  // THE MATE THAT SLIPPED, PLAYED OUT — the line IS the reason. It names the
  // better move, so only where the surface names it.
  let mateSaid = '';
  if (args.namesBetterMove && args.missedMate !== null && !punishment && args.bestLineUci?.length && bestSan) {
    const ml = mateLine(args.fenBefore, args.bestLineUci, args.moverColor === 'white' ? 'w' : 'b', bestSan);
    if (ml) { mateSaid = ml.text; line ??= { fen: args.fenBefore, uci: args.bestLineUci.slice(0, ml.plies.length) }; }
  }
  if (failed && !line && replyLineUci.length) {
    try { const c = new Chess(args.fenBefore); c.move(args.playedSan); line = { fen: c.fen(), uci: replyLineUci.slice(0, 4) }; } catch { /* no line */ }
  }
  if (single && !line) line = single.line;
  if (allowed && !line) line = allowed.line;
  if (hunt && !line) line = hunt.line;
  if (farLoss && !line) line = farLoss.line;
  // THE MATE THEY WERE LET INTO, DRAWN IN FULL (21.e6, the same walk): the
  // reply line to the mate is the why's proof.
  if (args.allowedMate !== null && !line && replyLineUci.length) {
    try {
      const c = new Chess(args.fenBefore); c.move(args.playedSan);
      const at = c.fen(); const uci: string[] = [];
      for (const u of replyLineUci) { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!m) break; uci.push(u); if (c.isCheckmate()) break; }
      if (uci.length) line = { fen: at, uci };
    } catch { /* no line */ }
  }
  if (should && !line && args.bestLineUci?.length) line = { fen: args.fenBefore, uci: args.bestLineUci.slice(0, 4) };
  // A COST WITH NOTHING ELSE TO SAY CARRIES ITS LINE (A-plan P6, prod Learn
  // 2026-10-16: "Bishop to e7 was a mistake — it cost more than a point of
  // advantage", and nothing to check). A positional loss has no material
  // reader; its proof is the engine's answer. The voice says it short, the
  // board walks it (proof guards 2 and 3).
  // Its own fields, read only by the STUDENT's grade (`errorGradeSentence`):
  // on their slip the reply line opens with the student's own find.
  let costTail = '';
  let costLine: ErrorWhy['costLine'];
  if (!consequence && !failed && !should && !mateSaid && !tail && !line && replyLineUci.length >= 2) {
    try {
      const c = new Chess(args.fenBefore); c.move(args.playedSan);
      const at = c.fen(); const sans: string[] = [];
      for (const u of replyLineUci.slice(0, 3)) { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!m) break; sans.push(m.san); }
      if (sans.length >= 2) {
        // WHOSE MOVE IS WHOSE (Alekhine walk 2026-10-19: "The line: e6, O-O and
        // Rd8" — three moves of two sides, said as one list). The line opens on
        // their reply to the student's move, then alternates.
        // The line's second move is the STUDENT's next one: where the surface
        // may not name it (Learn — David's Keres 22.Rxa5: "you play h6", and
        // h6 was his next move), only their answer is said; the board walks
        // the whole line.
        // THE ENGINE'S ANSWER, NEVER A GAME EVENT (prod Learn walk
        // 2026-10-29: "That left your knight on g4 hanging — they missed it
        // this time. … They answer queen takes g4." — they had played Rab1).
        // The line is what punishes the move, said as such; the game's own
        // reply is the board's.
        costTail = !args.namesBetterMove ? ` The answer to it is ${sans[0]}.`
          : ` The answer to it is ${sans[0]}, then you ${sans[1].startsWith('O-O') ? 'castle' : `play ${sans[1]}`}${sans[2] ? `, and they play ${sans[2]}` : ''}.`;
        costLine = { fen: at, uci: replyLineUci.slice(0, sans.length) };
      }
    } catch { /* no line — the cost stands alone */ }
  }
  const proof = line ? lineProofFromUci(line.fen, line.uci, lineSeatAt(line.fen, args.moverColor === 'white' ? 'w' : 'b')) ?? undefined : undefined;
  const pattern = should && !mateSaid && bestSan ? landedTacticFor(args.fenBefore, bestSan) : null;
  // THE POSITIONAL REASON (WO-DECIDER-02): a costly move whose cost no line
  // explains — nothing won or lost either way — is told by the board readings
  // the record files it under, never by its cost alone. It is the reason only
  // when nothing else is: never beside the better move named with its own
  // reason (`should` owns the claim), and never when the better move wins on
  // the board by itself (a capture the exchange keeps) — with no line to
  // walk, that win is still the reason (ship-check 2026-10-28: "It wins the
  // bishop on d4. That frees their pieces").
  const positional = !consequence && !failed && !should && args.allowedMate === null && args.missedMate === null
    && (args.quality === 'mistake' || args.quality === 'blunder') && !allowedReason() && !missedReason()
    && !(bestSan && bestWinsOnBoard(args.fenBefore, bestSan))
    ? (() => { try { return positionalReason({ fen: args.fenBefore, playedSan: args.playedSan, bestSan, namesBetterMove: args.namesBetterMove, student: args.moverColor === 'white' ? 'w' : 'b' })?.note ?? null; } catch { return null; } })()
    : null;
  // THE REPLY THE CONSEQUENCE NAMED, whichever reader named it (prod Review
  // audit 2026-11-08, Carlsen–Caruana 26…Qd4: "it let them play Re4, which
  // attacks the queen" came from the single-reply reader and was not recorded,
  // so their favour read said the same Re4 again). Plain SAN, as the
  // punishment reader gives it.
  const namedReply = punishment?.first
    ?? (() => { const l = (single ?? allowed)?.line; if (!l?.uci[0]) return null; try { const c = new Chess(l.fen); const u = l.uci[0]; return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })?.san ?? null; } catch { return null; } })();
  // The piece a mechanism left to be taken is the lost square too, so a
  // fundamental naming the same hung piece stays quiet (one fact once).
  const failedLost = failedRead?.lost ?? undefined;
  // THE POSITIONAL TAG, kept even when the better move is named (`should`):
  // the sentence goes to the better move, the record still needs the tag
  // (26 of 87 live costly moves dropped it, card errorWhy F5).
  const positionalTag = args.allowedMate === null && args.missedMate === null && (args.quality === 'mistake' || args.quality === 'blunder')
    ? (() => { try { return positionalReason({ fen: args.fenBefore, playedSan: args.playedSan, bestSan, namesBetterMove: false, student: args.moverColor === 'white' ? 'w' : 'b' })?.tag ?? null; } catch { return null; } })()
    : null;
  const playedCaptures = (() => { try { return !!new Chess(args.fenBefore).move(args.playedSan)?.captured; } catch { return false; } })();
  const anyAllowed = allowedReason();
  const allowedR = caused ? anyAllowed : null;
  // A THREAT ALREADY ON THE BOARD that the move did not answer: the reply line
  // wins material, the move did not cause it (card errorWhy E16 / C WF-8).
  // The reason walker cannot see it (the threat is in the better move's line
  // too), so it is read off the board: a piece of the mover's that hung before
  // the move still hangs after it, and their reply takes it.
  const ignoredThreat = args.allowedMate === null && (() => {
    try {
      const mv = moverWB;
      const before = new Set(mustDefendPieces(args.fenBefore, mv).map((p) => p.square));
      if (!before.size) return false;
      const c = new Chess(args.fenBefore); c.move(args.playedSan);
      const still = mustDefendPieces(c.fen(), mv).filter((p) => before.has(p.square));
      const u = replyLineUci[0];
      return !!u && still.some((p) => p.square === u.slice(2, 4));
    } catch { return false; }
  })();
  const missedR = missedReason();
  // THE STRUCTURAL READING (`structuralCause`): what the move changed that is
  // not material. Read only where no reader above has the cause — except the
  // stalemate, which outranks everything but the mate it is the opposite of.
  const structuralArgs: StructuralArgs = {
    fenBefore: args.fenBefore, playedSan: args.playedSan, replyLineUci, bestLineUci: args.bestLineUci,
    bestSan, costCp: args.costCp ?? null, priorMove: args.priorMove,
  };
  const earlierCause = !!failedRead || !!punishment || !!single || !!farLoss || !!allowed || !!hunt
    || args.missedMate !== null || (!!missedR && !missedR.mate);
  const structural = args.allowedMate !== null ? null
    : earlierCause ? (() => { try { return stalemateCause(structuralArgs); } catch { return null; } })()
      : readStructuralCause(structuralArgs);
  // THE CAUSE READERS (`causeReaders`): read only where no reader above has
  // the cause and no structural reading did — the pawn a longer line wins (on
  // a cost a pawn or so explains), the bishop shut in or the rook off its
  // file, and the lone guard the better move hits.
  const noCauseYet = !earlierCause && !structural && args.allowedMate === null;
  const smallCost = args.costCp != null ? reasonNeed(args.costCp) <= 1 : args.quality !== 'blunder';
  const letGo = noCauseYet && smallCost && args.bestLineUci
    ? (() => { try { return pawnLetGo(args.fenBefore, args.playedSan, replyLineUci, args.bestLineUci); } catch { return null; } })()
    : null;
  const positionalDetail: Extract<CauseDetail, { kind: 'positional' }> | null = noCauseYet ? (() => {
    try {
      const shut = bishopShutBy(args.fenBefore, args.playedSan);
      if (shut) return { kind: 'positional', how: 'bishop-shut', tag: 'misplaced-piece', piece: 'b', square: shut.bishop, by: shut.pawn };
      const rook = rookActivityLost(args.fenBefore, args.playedSan, bestSan);
      if (rook) return { kind: 'positional', how: 'rook-activity', tag: 'passive-rook', piece: 'r', square: rook.to, by: rook.file };
    } catch { /* a reader that cannot read says nothing */ }
    return null;
  })() : null;
  const loneGuard = noCauseYet ? (() => { try { return defenderHit(args.fenBefore, args.playedSan, args.bestLineUci); } catch { return null; } })() : null;
  const cause = classifyMistake({
    allowedMate: args.allowedMate !== null,
    missedMate: args.missedMate !== null,
    failedKind: failedRead?.kind ?? null,
    playedCaptures,
    allowedWins: !!punishment || !!single || !!farLoss,
    allowedMotif: (allowedR ?? (ignoredThreat ? anyAllowed : null))?.motif ?? null,
    allowedThreat: !!allowed,
    kingHunt: !!hunt,
    ignoredThreat,
    missedMotif: missedR?.motif ?? null,
    missedWins: !!missedR && !missedR.mate,
    tag: positionalTag,
    causedByMove: caused,
    structural,
    pawnLetGo: letGo ? { kind: 'allowed-capture', pawn: letGo.pawn, plies: letGo.plies } : null,
    positionalDetail,
    defenderHit: loneGuard ? { kind: 'defender-hit', defender: loneGuard.defender, target: loneGuard.target } : null,
  });
  return {
    cause,
    consequence,
    tail,
    failed,
    failedSquares: failedRead?.squares ?? [],
    positional,
    better: mateSaid || should || null,
    bestSan: mateSaid || should ? bestSan : null,
    reason: should ? reason : null,
    ...(proof ? { proof } : {}),
    ...(line ? { line } : {}),
    ...(consequence && allowed?.lines && line === allowed.line ? { allowedLines: allowed.lines } : {}),
    ...(costLine ? { costLine, costTail } : {}),
    ...(punishment?.lostSquare ?? failedLost ?? replyTaken ? { lostSquare: punishment?.lostSquare ?? failedLost ?? replyTaken } : {}),
    ...((should || mateSaid) && bestSan ? { namesBetter: bestSan } : {}),
    ...(pattern ? { pattern } : {}),
    ...(args.allowedMate === null && namedReply ? { punishFirst: namedReply } : {}),
    ...(failed && (failedRead?.kind === 'abandoned-square' || failedRead?.kind === 'abandoned-defender') && failedRead.squares[0] ? { guardLeft: failedRead.squares[0] } : {}),
    ...((single || allowed || ignoredThreat) ? (() => { try { const c = new Chess(args.fenBefore); c.move(args.playedSan); const a = replyAct(c.fen(), replyLineUci[0]); return a ? { allowedAct: a } : {}; } catch { return {}; } })() : {}),
    ...(anyAllowed && !anyAllowed.mate ? { allowedReasonLine: { fen: anyAllowed.fen, uci: anyAllowed.plies.map((x) => x.uci) } } : {}),
    ...(missedR && !missedR.mate ? { missedReasonLine: { fen: missedR.fen, uci: missedR.plies.map((x) => x.uci) } } : {}),
  };
}

/** DID THEIR REPLY KEEP THE WIN — the one test, on two scores from the
 *  REPLYING side's point of view: their best reply's and their actual reply's.
 *  Kept when the actual reply is within a pawn of the best — another road to
 *  the same win (walk oct3a, 28.h5 …Rxc3) — or still leaves the game decided
 *  for them (Review 2026-10-21, 27.Rb3: …Qg6+ at +13.8 where …Qg5+ was +17.3;
 *  "and they missed it" was false, the game ended on the next move). */
export function replyKeptWin(bestCp: number, replyCp: number): boolean {
  return replyCp >= bestCp - 100 || replyCp >= DECIDED_EVAL_CP;
}

/** MAY A LIVE BOARD NAME THE BETTER MOVE? (David 2026-10-20, his 13.Bc3: "You
 *  should hear what Bc3 allowed …, what the better move did, and the habit that
 *  catches it next time".) The move the student should have played is a moment
 *  already past, and naming it with its job is the lesson — unless it is still
 *  THEIRS TO FIND: playable on the board they move on next AND the engine's
 *  best move for them there. Their reply is the one played when known, else
 *  the engine's; a still-playable move is named only when the engine's line
 *  says what they should play next and it is another move. Matched by
 *  COORDINATES (G4.5.2). Every unknown holds the move. */
export function pastBetterNameable(
  fenBefore: string, playedSan: string, bestSan: string | null,
  replyLineUci: readonly string[] | null, replySan: string | null,
): boolean {
  if (!bestSan) return false;
  try {
    const best = new Chess(fenBefore).move(bestSan);
    if (!best) return false;
    const c = new Chess(fenBefore);
    if (!c.move(playedSan)) return false;
    const predicted = replyLineUci?.[0] ?? null;
    const reply = replySan
      ? c.move(replySan.replace(/^…/, ''))
      : predicted ? c.move({ from: predicted.slice(0, 2), to: predicted.slice(2, 4), promotion: predicted[4] }) : null;
    if (!reply) return false;
    if (!c.moves({ verbose: true }).some((m) => m.from === best.from && m.to === best.to)) return true;
    const onLine = !!predicted && `${reply.from}${reply.to}` === predicted.slice(0, 4);
    const next = onLine ? replyLineUci?.[1] ?? null : null;
    return !!next && !(next.slice(0, 2) === best.from && next.slice(2, 4) === best.to);
  } catch { return false; }
}

/** Did the played move CAUSE their reply's point? Their reply, played from
 *  the board before the move as if it were their turn (the one null move,
 *  `sideToMoveAs`), was already there when it lands on the same square and
 *  takes the same piece. Already there AND still there after the better move
 *  → not this move's doing. Unknown better move → the move left the threat
 *  standing, and that is its why. */
export function causedByTheMove(
  fenBefore: string, playedSan: string, bestSan: string | null, replyUci: string | null, moverColor: 'white' | 'black',
): boolean {
  if (!replyUci || replyUci.length < 4) return true;
  const them: 'w' | 'b' = moverColor === 'white' ? 'b' : 'w';
  const from = replyUci.slice(0, 2);
  const to = replyUci.slice(2, 4);
  const sameCapture = (fen: string | null): boolean => {
    if (!fen) return false;
    try {
      const c = new Chess(fen);
      const target = c.get(to as Square);
      if (!target || target.color === them) return false;
      return c.moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.captured === target.type);
    } catch { return false; }
  };
  try {
    const after = new Chess(fenBefore);
    if (!after.move(playedSan)) return true;
    if (!after.get(to as Square)) return true;   // a quiet reply: judged by what it does, below
  } catch { return true; }
  if (!sameCapture(sideToMoveAs(fenBefore, them))) return true;
  // Unknown better move: a threat the move left standing is still its why.
  if (!bestSan) return true;
  try {
    const b = new Chess(fenBefore);
    b.move(bestSan);
    return !sameCapture(b.fen());
  } catch { return false; }
}

/** The graded sentence after the move's name: "a mistake — it let them …. The
 *  line: …. Bg5 was the move — …". With no why at all, the cost — never a
 *  bare grade (run B walk, Nf5). One rendering, every surface. `would` is the
 *  hypothetical a chat answer speaks for a move not yet played ("is Nf3
 *  good?"): "it would let them …", "Bg5 is the move". */
export function errorGradeSentence(ew: ErrorWhy, quality: SpokenGradeLabel, costCp: number | null, tense: 'past' | 'would' = 'past'): string {
  const grade = GRADE_WORD[quality];
  const costSaid = !ew.consequence && !ew.failed && !ew.better && costCp !== null && costFitsGrade(quality, costCp)
    ? ` — it ${tense === 'would' ? 'would cost' : 'cost'} ${costWords(costCp)} of advantage` : '';
  const consequence = ew.consequence ? consequenceIn(ew.consequence, tense) : null;
  const better = ew.better && tense === 'would' ? ew.better.replace(/ was the move — it would /, ' is the move — it would ') : ew.better;
  const failed = ew.failed ? ` ${tense === 'past' ? ew.failed : failedIn(ew.failed)}` : '';
  // The cost carries its line only where the cost is said (proof rule).
  const costTail = !consequence && costSaid && ew.costTail ? ew.costTail : '';
  // A cost no line explains says the position it gave up (the record's reason).
  const positional = !consequence && !ew.failed && ew.positional ? ` ${ew.positional}` : '';
  return `${grade}${consequence ? ` — ${consequence}` : costSaid}.${failed}${positional}${ew.tail}${costTail}${better ? ` ${better}` : ''}`;
}

/** `errorWhy`'s consequence in the tense a surface speaks: past (Learn,
 *  Review — the move is played), present (a puzzle try: "it lets them …"),
 *  or would (a chat hypothetical). */
export function consequenceIn(consequence: string, tense: 'past' | 'present' | 'would'): string {
  if (tense === 'past') return consequence;
  return consequence.replace(/^it let /, tense === 'would' ? 'it would let ' : 'it lets ');
}

/** `whyItFailed`'s past-tense sentence for a move not yet played or a try
 *  (a chat hypothetical, a puzzle try): "That leaves your knight…". */
export function failedIn(sentence: string): string {
  return sentence
    .replace(/^That left /, 'That leaves ').replace(/^That took /, 'That takes ')
    .replace(/ was the only thing guarding /, ' is the only thing guarding ').replace(/ was holding /, ' is holding ')
    .replace(/once it left/, 'once it leaves').replace(/ could (take|win) it from /, ' can $1 it from ');
}

/** The why alone, as sentences, for a surface that words its own grade:
 *  the mechanism ("That left your knight…") or what it allowed ("It let them
 *  take…"), and the line played out. Null when there is no why. */
export function errorWhySentence(ew: ErrorWhy, tense: 'past' | 'present' = 'past'): string | null {
  const failed = ew.failed && tense === 'present' ? failedIn(ew.failed) : ew.failed;
  const head = failed ?? (ew.consequence ? `${openSentence(consequenceIn(ew.consequence, tense))}.` : null) ?? ew.positional;
  return head ? `${head}${ew.tail}` : null;
}

/** The why of a move a surface grades on its own (the mistakes list, move
 *  commentary): the one error computer asked without a better move, read as
 *  sentences, with the squares to mark. */
export function errorWhyFor(args: {
  /** REQUIRED — see `errorWhy`. */
  secondReads: SecondReads;
  /** REQUIRED — see `errorWhy`. */
  costCp: number | null;
  fenBefore: string; playedSan: string; moverColor: 'white' | 'black';
  replyLineUci: readonly string[] | null; quality: string | null; replySan?: string | null;
  /** 'present' for a try not yet answered (a puzzle): "That leaves …". */
  tense?: 'past' | 'present';
}): { line: string; squares: string[]; mechanism: boolean; proofLine: { fen: string; uci: string[] } | null;
  /** The punishing reply the sentence names ("starting with Nxc6"), so a
   *  surface that already said that blow keeps one statement of it. */
  blow: string | null } | null {
  const quality: SpokenGradeLabel = args.quality === 'inaccuracy' || args.quality === 'blunder' ? args.quality : 'mistake';
  const ew = errorWhy({
    secondReads: args.secondReads, costCp: args.costCp,
    fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: args.moverColor,
    bestSan: null, bestLineUci: null, replyLineUci: args.replyLineUci,
    missedMate: null, allowedMate: null, bestMate: null, quality, priorMove: null,
    replySan: args.replySan ?? null, namesBetterMove: false,
  });
  const line = errorWhySentence(ew, args.tense ?? 'past');
  if (!line) return null;
  const firstOfLine = (() => {
    const u = ew.line?.uci[0];
    if (!u || !ew.line) return null;
    try { return new Chess(ew.line.fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return null; }
  })();
  return { line, squares: ew.failedSquares.length ? ew.failedSquares : ew.lostSquare ? [ew.lostSquare] : [], mechanism: !!ew.failed, proofLine: ew.line ?? null, blow: ew.punishFirst ?? firstOfLine };
}

/** THE CHAT ANSWERS' ERROR CALL — "was that a good move?", "why was Ke2 bad?",
 *  "is Nf3 good?" all ask the one computer and get the same sentence and the
 *  same proof line on the board. Null when the grade is not an error. */
export function errorCallFor(args: {
  /** REQUIRED — see `errorWhy`. */
  secondReads: SecondReads;
  fenBefore: string;
  playedSan: string;
  moverColor: 'white' | 'black';
  bestUci: string | null;
  bestLineUci: readonly string[];
  /** The line after the played move, or null when the surface has none — the
   *  board's own answer is read then (`errorWhy`). */
  replyLineUci: readonly string[] | null;
  quality: MoveQuality | null;
  missedMate: number | null;
  allowedMate: number | null;
  cpLoss: number | null;
  namesBetterMove: boolean;
  tense?: 'past' | 'would';
}): { sentence: string; line: WalkableLine | null; allowed: boolean } | null {
  if (args.quality !== 'inaccuracy' && args.quality !== 'mistake' && args.quality !== 'blunder') return null;
  let bestSan: string | null = null;
  if (args.bestUci && args.bestUci.length >= 4) {
    try {
      bestSan = new Chess(args.fenBefore).move({ from: args.bestUci.slice(0, 2), to: args.bestUci.slice(2, 4), promotion: args.bestUci[4] })?.san ?? null;
    } catch { bestSan = null; }
  }
  const ew = errorWhy({
    secondReads: args.secondReads, costCp: args.cpLoss,
    fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: args.moverColor,
    bestSan, bestLineUci: args.bestLineUci.length ? args.bestLineUci : (args.bestUci ? [args.bestUci] : null),
    replyLineUci: args.replyLineUci, missedMate: args.missedMate, allowedMate: args.allowedMate, bestMate: null,
    quality: args.quality, priorMove: null, namesBetterMove: args.namesBetterMove,
  });
  let line: WalkableLine | null = null;
  const sentence = errorGradeSentence(ew, args.quality, args.cpLoss, args.tense ?? 'past');
  const shown = ew.line ?? (ew.costLine && ew.costTail && sentence.includes(ew.costTail.trim()) ? ew.costLine : null);
  if (shown) {
    const sans: string[] = [];
    try {
      const c = new Chess(shown.fen);
      for (const u of shown.uci) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch { /* the playable prefix */ }
    line = sans.length ? walkableLine(shown.fen, sans, sans[0]) : null;
  }
  // Whether the cost was what the move ALLOWED (a reply that wins) — the
  // habit that closes a correction reads it (`correctionHabit`).
  return { sentence, line, allowed: !!ew.consequence || !!ew.failed };
}

/** A material cost clause ("win a piece for a pawn") is only what the move LET
 *  THEM do when the mover comes out behind over the WHOLE exchange — the played
 *  move's own capture included (clean-pass review walk 2026-10-04, G1 41.Qxe5+:
 *  "it let them win a piece for a pawn" — Qxe5+ took their QUEEN, Kxd7 took a
 *  rook back). Mate and non-material clauses pass through. */
function moverLostOverLine(
  fenBefore: string, playedSan: string, fenAfter: string, replyLineUci: readonly string[],
  moverColor: 'white' | 'black', clause: string,
): boolean {
  if (winClauseValue(clause) === null) return true;
  const sans: string[] = [playedSan];
  try {
    const r = new Chess(fenAfter);
    for (const uci of replyLineUci) {
      const mv = r.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (!mv) break;
      sans.push(mv.san);
    }
  } catch { /* the prefix read so far stands */ }
  const proof = proofCut(fenBefore, sans, moverColor === 'white' ? 'w' : 'b');
  if (!proof || proof.mate || !proof.ledger) return false;
  return proof.ledger.netPawns < 0;
}

/** MATERIAL THE MOVER WINS BACK IS NOT A PRICE THEY PAID (hand walk
 *  2026-12-17, R5: 1.e4 d5 2.Nf3 dxe4 3.Ng5 e5 4.d3 Be7 5.a3?? — "Your a3 let
 *  them win a piece for a pawn": the line …Bxg5 Bxg5 …Qxg5 dxe4 retakes the
 *  e4 pawn, which stood en prise to d3 before a3 was played and was won back
 *  whatever White played). The worth of the mover's captures in the line of
 *  units that already stood on that square, winnable by the mover on the board
 *  BEFORE the move — added back to what the move cost them. */
function backAnyway(fenBefore: string, sans: readonly string[], moverColor: 'white' | 'black'): number {
  const mover: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return 0; }
  const c = new Chess(fenBefore);
  const seen = new Set<string>();
  const back: string[] = [];
  for (let i = 0; i < sans.length; i += 1) {
    let m;
    try { m = c.move(sans[i]); } catch { break; }
    if (!m) break;
    if (i === 0 || m.color !== mover || !m.captured || m.isEnPassant()) continue;
    if (seen.has(m.to)) continue;
    seen.add(m.to);
    const was = before.get(m.to as never) as { type?: string; color?: string } | undefined;
    if (!was || was.color === mover || was.type !== m.captured) continue;
    if (legalSeeGainFor(fenBefore, m.to as never, mover) <= 0) continue;
    back.push(m.captured);
  }
  return capturedWorth(back);
}

/** The better move's own engine line avoids the mate the played move walked
 *  into (see the long note in `callInaccuracyDetailed`). */
/** THE BETTER MOVE TAKES THE TARGET AWAY: the first capture their line makes
 *  after the played move lands on the square the better move leaves, taking
 *  the piece that would have left it — "Bf5 was the move — it would move the
 *  bishop off g4 before their pawn takes it". Board-true by construction: the
 *  capture is in the line, and the better move moves that very piece. */
function betterMovesTheTarget(
  fenBefore: string, playedSan: string, bestSan: string, replyLineUci: readonly string[], moverColor: 'white' | 'black',
): string | null {
  if (!replyLineUci.length) return null;
  const mc: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
  try {
    // chess.js throws on an illegal move, so a bad line lands in the catch.
    const bm = new Chess(fenBefore).move(bestSan);
    if (bm.captured) return null;
    const line = new Chess(fenBefore);
    line.move(playedSan);
    for (const uci of replyLineUci.slice(0, 12)) {
      const mv = line.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
      if (mv.color === mc || !mv.captured) continue;
      // Their first capture: it must take the piece the better move moves.
      if (mv.to !== bm.from || mv.captured !== bm.piece) return null;
      // ROTATED, NOT ROLLED (the WHY standard's measure 3: no reason formula
      // more than twice a game — prod Learn 2026-10-28 said this one 3×),
      // keyed on the MOVE NUMBER — one side's moves step it by one, where the
      // ply steps by two and would reach only half the phrasings — so the
      // same board always says the same words.
      const p = PIECE_NAME[bm.piece];
      const a = PIECE_NAME[mv.piece];
      const moveNo = Number(fenBefore.split(' ')[5] ?? 1);
      return rotateStem([
        `it would move the ${p} off ${bm.from} before their ${a} takes it`,
        `it would take the ${p} off ${bm.from}, out of their ${a}'s reach`,
        `it would rescue the ${p} on ${bm.from} — their ${a} was about to take it`,
        `it would move the ${p} out of danger — off ${bm.from}, where their ${a} takes it in that line`,
      ], moveNo);
    }
  } catch { /* an illegal line proves nothing */ }
  return null;
}

/** WHAT THE BETTER MOVE DID ABOUT IT (David 2026-10-20, "what Bc3 allowed
 *  … what the better move did"): the better move guards a square the line
 *  after the played move uses for a check or a capture — "Nge2 was the move —
 *  it would guard c1, where their rook gives check in that line" (hard walk
 *  2026-10-11, 20.Qg3+). Board-true: the moved piece covers the square after
 *  the better move and did not from where it stood. A capture's reason is its
 *  capture, so a capturing better move is left to the other readers. */
function betterGuardsTheLine(
  fenBefore: string, playedSan: string, bestSan: string, replyLineUci: readonly string[], moverColor: 'white' | 'black',
): string | null {
  if (!replyLineUci.length) return null;
  const mc: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
  try {
    const before = new Chess(fenBefore);
    const best = new Chess(fenBefore);
    // chess.js throws on an illegal move, so a bad line lands in the catch.
    const bm = best.move(bestSan);
    if (bm.captured) return null;
    const line = new Chess(fenBefore);
    line.move(playedSan);
    // Six moves each: the 20.Qg3+ hunt reaches its rook check on the ninth ply.
    for (const uci of replyLineUci.slice(0, 12)) {
      const mv = line.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
      if (mv.color === mc || mv.to === bm.to) continue;
      const checks = mv.san.includes('+') || mv.san.includes('#');
      if (!checks && !mv.captured) continue;
      if (!best.attackers(mv.to, mc).includes(bm.to)) continue;
      if (before.attackers(mv.to, mc).includes(bm.from)) continue;
      return `it would guard ${mv.to}, where their ${PIECE_NAME[mv.piece]} ${checks ? 'gives check' : 'takes'} in that line`;
    }
  } catch { /* an illegal line proves nothing */ }
  return null;
}

function betterStopsMate(
  fenBefore: string, bestLineUci: readonly string[] | null, allowedMate: number | null, moverColor: 'white' | 'black',
): boolean {
  if (allowedMate === null) return false;
  if (!bestLineUci || bestLineUci.length < 2) return false;
  const moverChar = moverColor === 'white' ? 'w' : 'b';
  try {
    const b = new Chess(fenBefore);
    for (const uci of bestLineUci) {
      if (!uci || uci.length < 4) break;
      const mv = b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
      if (!mv) return false;
      // The mover being mated anywhere in their own best line means the mate
      // was not the played move's fault and this claim is not ours to make.
      if (b.isCheckmate() && b.turn() === moverChar) return false;
    }
    // The line has to be long enough to have carried the mate if it were
    // coming — a two-ply PV proves nothing about a mate in six. ABSOLUTE
    // VALUE: `allowedMate` arrives SIGNED, and a negative depth would pass
    // every line vacuously.
    return bestLineUci.length >= Math.min(2 * Math.abs(allowedMate), 8);
  } catch { return false; }
}

/** What the played move let the OTHER side do: their best line after it, read
 *  by `whyBetter` (the capture it wins, else the plan's leading clause), plus
 *  that line's first move as SAN so the caller can say whether it was played. */
export function punishmentOf(
  fenBefore: string, playedSan: string, replyLineUci: readonly string[], moverColor: 'white' | 'black',
): { why: string; first: string | null; lostSquare?: string } | null {
  if (!replyLineUci || replyLineUci.length < 4) return null;
  let fenAfter: string;
  let first: string | null = null;
  try {
    const c = new Chess(fenBefore);
    c.move(playedSan);
    fenAfter = c.fen();
    const u = replyLineUci[0];
    first = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })?.san ?? null;
  } catch { return null; }
  // A CAPTURE THAT WINS is the cost, said as what they take — same rule as
  // `whyBetter` (more than the capturer is worth, or outright).
  try {
    const b = new Chess(fenAfter);
    const u = replyLineUci[0];
    const m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    const NAME: Record<string, string> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
    // WHAT THEY KEEP is what the line settles on, read by the one ledger
    // (WO-OUTCOME-01) — never the first capture's static swap. A recapture
    // of what the played move took nets out inside the ledger by itself.
    if (m?.captured && NAME[m.captured]) {
      const sans: string[] = [playedSan];
      const r = new Chess(fenAfter);
      for (const uci of replyLineUci) {
        let mv;
        try { mv = r.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
        if (!mv) break;
        sans.push(mv.san);
      }
      const proof = proofCut(fenBefore, sans, moverColor === 'white' ? 'w' : 'b');
      const lost = proof && !proof.mate && proof.ledger ? -proof.ledger.netPawns + backAnyway(fenBefore, proof.sans.slice(0, proof.plies), moverColor) : 0;
      if (lost >= MATERIAL_VALUE[m.captured]) {
        return { why: `take your ${NAME[m.captured]} on ${capturedSquare(m)}`, first, lostSquare: capturedSquare(m) };
      }
    }
  } catch { /* fall through to the plan read */ }
  // Otherwise THEIR half of the plan, seated from the student's side so its
  // pronouns point the right way ("toward your king", not "their king").
  // Only a clause that IS a cost — material, mate, the king's shelter. "Trade
  // off the knight" was the lead for …Qd7 (Blumenfeld walk), true and not why it
  // cost three pawns; then the punishing move itself is the honest answer.
  const plan = planFromUci(fenAfter, replyLineUci, moverColor, { fenBefore, san: playedSan });
  const lead = plan?.theirs.spokenClauses[0];
  if (lead?.text && !lead.drift && isCostClause(lead.text) && moverLostOverLine(fenBefore, playedSan, fenAfter, replyLineUci, moverColor, lead.text)) {
    // The square their line opens by taking on — so a caller that already
    // said "that left your pawn on b5 hanging" can tell it is the same loss
    // (Learn walk 2026-10-01, Benoni ply 26: the loss told twice in a row).
    let taken: string | undefined;
    try {
      const u = replyLineUci[0];
      const m = new Chess(fenAfter).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (m?.captured) taken = m.to;
    } catch { /* no square, the clause still stands */ }
    return { why: lead.text, first, ...(taken ? { lostSquare: taken } : {}) };
  }
  // A FORCED ANSWER IS NOT AN OPENING (1200 Sicilian walk 2026-09-27: "Nf6+
  // was a mistake — it let them in with Kg7"). When the played move gave check,
  // their first move is the reply the check forced; naming it as what the move
  // "let them" do is a sentence about nothing.
  // …unless the answer is itself a CHECK: then it is not what the check forced
  // but what the check walked into (Bowdler walk 2026-09-27, 29…Rd4+ Kf5+ — the
  // king stepped off the g-file and the rook on g1 checked behind it).
  if (/[+#]$/.test(playedSan) && first && !/x|[+#]$/.test(first)) return null;
  if (first && /[+#]$/.test(first)) {
    const disc = discoveredBy(fenAfter, replyLineUci[0]);
    if (disc) return { why: `in with ${first}, a discovered check from the ${disc}`, first };
  }
  // Nor is a QUIET reply something the move "let them in with": "let them in
  // with Kg6" (Damiano walk), "let them in with Neg6", "…with e5" (Colle walk,
  // 2026-09-27) named a retreat and a pawn push as if they broke in. Only a
  // capture or a check is an entry the mistake opened; anything else is what
  // the cost clause above exists to name, and when it can't, the grade stands
  // alone.
  if (first && !/x|[+#]$/.test(first)) return null;
  // …and TAKING BACK on the square the move captured on is the other half of a
  // trade, not a way in (walk oct3a, 8…Bxc3+: "it let them in with bxc3" —
  // the recapture was forced; the cost was the knight left on d4).
  try {
    const played = new Chess(fenBefore).move(playedSan);
    const u = replyLineUci[0];
    if (played.captured && u && u.slice(2, 4) === played.to) return null;
  } catch { /* unreadable — the checks below still apply */ }
  // …and a capture is an entry only when THEIR LINE WINS something: "it let
  // them in with Bxf3" (Alekhine re-walk ply 49) named a bishop trade that
  // nets nothing over the line. Counted over the whole line, not the first
  // capture — Bxf6 Bxf6 Nxe4 (Blumenfeld F16) opens with an even trade and
  // still wins the pawn.
  if (first && !/[+#]$/.test(first) && lineNetFor(fenAfter, replyLineUci) <= 0) return null;
  // …and only an entry THE MOVE OPENED (walk 2026-09-30: "Raf8 let them in with
  // Nxb6" — Nxb6 was there before Raf8; the cost was missing …Nd4). The same
  // line on the board before the move, them to play, winning as much, is not
  // what it let in.
  if (first && wonBefore(fenBefore, replyLineUci) >= lineNetFor(fenAfter, replyLineUci)) return null;
  // Said as what the entry WINS, never a bare "let them in with Bxd4" (Learn
  // audit 2026-10-14: "it let them in with bishop takes d4, and they missed
  // it" read as nothing) — every capture that reaches here nets them material
  // over the line (the checks above).
  return first ? { why: `win material, starting with ${first}`, first } : null;
}

/** What the same line nets for them on the board BEFORE the student's move
 *  (them to move). -Infinity when the line cannot be played there — then the
 *  move is what made it possible. */
function wonBefore(fenBefore: string, lineUci: readonly string[]): number {
  const parts = fenBefore.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
  return ledgerNet(parts.join(' '), lineUci) ?? -Infinity;
}

/** What a line nets for the side to move at `fen` — the ONE ledger rule
 *  (WO-OUTCOME-01): the settled net where the line ends; a mate it delivers
 *  outweighs any material. Null when the line is not legal there. */
function ledgerNet(fen: string, lineUci: readonly string[]): number | null {
  const sans: string[] = [];
  let me: 'w' | 'b';
  try {
    const c = new Chess(fen);
    me = c.turn();
    for (const u of lineUci) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (!m) return null;
      sans.push(m.san);
    }
  } catch { return null; }
  const proof = proofCut(fen, sans, me);
  if (!proof) return 0;
  if (proof.mate) return sans.length % 2 === 1 ? 100 : -100;
  return proof.ledger ? proof.ledger.netPawns : 0;
}

/** Clearly better after the move (+1.5): a drop that leaves you here is a
 *  cleaner way missed, not a mistake. */
const STILL_BETTER_CP = 150;


/** Material the side to move nets over a line — the ledger's read. */
function lineNetFor(fen: string, lineUci: readonly string[]): number {
  return ledgerNet(fen, lineUci) ?? 0;
}

/** The verdict alone — the shape every existing caller already expects.
 *  One implementation (`callInaccuracyDetailed`), two views, so the reason can
 *  never drift from the decision that produced it. */
export function callInaccuracy(args: Parameters<typeof callInaccuracyDetailed>[0]): InaccuracyCall | null {
  return callInaccuracyDetailed(args).call;
}

const PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** The coach's best move was a capture it did not play, and after the move it
 *  DID play that capture is still on: the student's piece is still hanging. */
function missedCaptureStillOn(
  fenBefore: string,
  playedSan: string,
  bestSan: string | null,
  // REQUIRED (WO-OUTCOME-01): "hanging" is a material outcome, so it is read
  // off the engine's line, never off "is it attacked" (Learn walk oct3c,
  // 2.Bb5+: "your pawn on d5 is still hanging" — exd5 Qxd5 is an even trade).
  bestLineUci: readonly string[] | null,
  priorMove: PriorMove,
): { piece: string; square: string } | null {
  if (!bestSan || !bestLineUci || bestLineUci.length === 0) return null;
  try {
    const probe = new Chess(fenBefore);
    const best = probe.move(bestSan);
    if (!best?.captured) return null;
    if (bestLineUci[0] !== `${best.from}${best.to}${best.promotion ?? ''}`) return null;
    const line = new Chess(fenBefore);
    const sans: string[] = [];
    for (const u of bestLineUci) {
      let mv;
      try { mv = line.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
      if (!mv) break;
      sans.push(mv.san);
    }
    const proof = proofCut(fenBefore, sans, best.color, priorMove);
    if (!proof || !(proof.mate || (!!proof.ledger && proof.ledger.netPawns > 0))) return null;
    const after = new Chess(fenBefore);
    after.move(playedSan);
    const victim = after.get(best.to);
    if (!victim || victim.color === best.color) return null;
    // Student to move now; would the coach still win it next turn?
    const parts = after.fen().split(' ');
    parts[1] = best.color;
    parts[3] = '-';
    const again = new Chess(parts.join(' '));
    const stillOn = again.moves({ verbose: true }).some((m) => m.to === best.to && !!m.captured)
      // The played move may have defended it: still won on the board it left.
      && signedLegalSeeFor(after.fen(), best.to, best.color) > 0;
    return stillOn ? { piece: PIECE_NAME[victim.type] ?? 'piece', square: best.to } : null;
  } catch { return null; }
}

/** The file a pawn push offers to open toward the enemy king: the pushed pawn
 *  can be captured, and after that capture the mover has no pawn left on the
 *  file, which lies within one file of their king. Null otherwise. Computed
 *  from the board — never inferred from the move's name. */
export function gambitFile(fenBefore: string, playedSan: string, moverColor: 'white' | 'black'): string | null {
  try {
    const b = new Chess(fenBefore);
    const mv = b.move(playedSan);
    if (!mv || mv.piece !== 'p' || mv.captured) return null;
    const me = moverColor === 'white' ? 'w' : 'b';
    const them = me === 'w' ? 'b' : 'w';
    const takers = b.moves({ verbose: true }).filter((m) => m.to === mv.to && m.captured === 'p');
    if (takers.length === 0) return null;
    // A DEFENDED pawn is not offered: taking it costs them the taker (hand walk
    // 2026-09-24: 18.h3 against …Bg4 was called "h3 offers a pawn" — g2
    // guards h3, so …Bxh3 gxh3 is a bishop for a pawn).
    if (b.attackers(mv.to, me).length > 0) return null;
    const file = mv.to[0];
    let kingFile: string | null = null;
    for (const row of b.board()) for (const c of row) if (c && c.type === 'k' && c.color === them) kingFile = c.square[0];
    if (!kingFile) return null;
    const kf = kingFile;
    const near = (f: string): boolean => Math.abs(kf.charCodeAt(0) - f.charCodeAt(0)) <= 1;
    // A LEVER ON THEIR KING'S COVER: the pushed pawn now hits one of their
    // pawns on a file beside the king (Naroditsky's a5 against b6, "prying
    // open the king") — the file it pries is that pawn's.
    const dir = me === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const f = String.fromCharCode(file.charCodeAt(0) + df);
      const sq = `${f}${Number(mv.to[1]) + dir}` as Square;
      const hit = b.get(sq);
      if (hit && hit.type === 'p' && hit.color === them && near(f)) return f;
    }
    if (!near(file)) return null;
    const after = new Chess(b.fen());
    after.move({ from: takers[0].from, to: takers[0].to });
    for (let r = 1; r <= 8; r += 1) {
      const p = after.get(`${file}${r}` as Square);
      if (p && p.type === 'p' && p.color === me) return null;
    }
    return file;
  } catch { return null; }
}

/** The piece that gives check when `uci` is played on `fen` — but only when it
 *  is NOT the piece that moved (a discovered check), named "rook on g1". */
function discoveredBy(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!m || !c.inCheck()) return null;
    const kingSq = c.board().flat().find((x) => x && x.type === 'k' && x.color === c.turn())?.square;
    if (!kingSq) return null;
    const checkers = c.attackers(kingSq, m.color).filter((sq) => sq !== m.to);
    if (checkers.length === 0) return null;
    const p = c.get(checkers[0]);
    return p ? `${PIECE_NAME[p.type]} on ${checkers[0]}` : null;
  } catch { return null; }
}


/** How far on a far loss lands, said the way a player says it (prod focus
 *  audit 2026-11-09: "it let them win the exchange — the engine's line gets
 *  there in 2 moves" was a dash chain and the machinery's name). The line is
 *  on the board. */
function movesOn(n: number): string {
  return n <= 1 ? 'on the next move' : `within ${n} moves`;
}
