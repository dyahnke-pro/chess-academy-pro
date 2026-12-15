/**
 * groundedAnswer — Phase 1 of the coach-chat grounding inversion
 * (docs/plans/2026-06-10-coach-chat-grounding-inversion.md).
 *
 * The contract: the LLM voices computed facts; it never reasons about the
 * board. This assembles the FACTS for a move / eval question entirely in
 * code — the engine's best move, the line, the eval, and the GROUNDED reason
 * it's strong (`explainBestMoveGrounded`, the no-LLM "why" the review path
 * already uses). The chat path hands the resulting `facts` string to the LLM
 * with a voice-only instruction; the model adds nothing.
 *
 * Pure + side-effect-free so it's trivially testable and can't regress the
 * live chat. Wiring it into `getCoachChatResponse` is the next step.
 */
import { renderSacrificeVerdict, renderThreatAnswer, renderAskedLineLeft, type SacrificeVerdict } from './teachingSentence';
import { candidateCct, candidateCctSentence } from './candidateCct';
import { type WeighRead } from './weighedMoves';
import { realMasterMoves } from './realMasterMoves';
import { purposeFromLine } from './movePurpose';
import { costWords, MISTAKE_CP } from './engineConstants';
// The asked-line departure (`askedLineLeft`, below): lives here, beside the
// coach's other computed sentences, NOT in openingDetectionService — the lookup
// module must not import the teaching chain, which reaches back into it (with
// that cycle a test mocking it got the real module under its mock, 2026-11-21).
import { resolveOpeningEntry } from './openingDetectionService';
import { askedLineDeparture, type AskedLineDeparture } from './askedLineDeparture';
import { bookMoveWhy } from './bookMoveWhy';
import { spokenOpeningLabel } from './openingAnnouncement';
import { evalBand, evalBandWords } from './evalBand';
import { openSentence, continueSentence, sentenceEach } from '../utils/openSentence';
import { MATERIAL_VALUE } from './pieceValues';
import { computeMustDefend, mateThreatsAgainst } from './threatOut';
import { whyNotLegal } from './whyNotLegal';
import { readBoardUrgency, urgencyLead, threatsAgainst } from './boardUrgency';
import { kingReadsOn } from './kingSiege';
import { combinationReadOn } from './deepCombination';
import { mechanismContrast, moveMissed, pvSans } from './moveInsight';
import { walkableLine } from './proof';
import { settledLeadFor, type LastMove } from './material';
import { countWords } from '../utils/countWords';
import { isSacrifice } from './factStakes';
import { seatPieceReferences } from '../utils/seatPieces';
import { mobilityMap, worstPieceNote, namedPawnStructure, findWorstPlacedPiece, worstPieceRoute, worstReason } from './nextPlans';
import { theirWantedMoves, theirWantSentence } from './prophylaxis';
import { Chess } from 'chess.js';
import { toOtherSeat } from '../utils/seatPronouns';
import { captureRunOfMoves, takesBack, type PrevCaptureContext } from './captureRun';
import { moverLineProof, netPieceWords } from './exchangeLedger';
import { isRealPin, absolutePinRay } from './pinGeometry';
import { tacticWord } from './tacticVocabulary';
import { MOTIFS, type MotifId } from '../data/tacticMotifs';
import { CENTRAL_SQUARES, keyTargetSquares, kingZoneAmong, kingZoneClause, POSITIONAL_TARGETS } from './keySquares';
import type { Square, PieceSymbol, Move } from 'chess.js';
import {
  legalSeeGain, legalSeeGainOn, seeSequence, movesThatKeep, landingIsSafe, capturesWinMaterial, legalSeeGainFor, takingTheAttackerAnswers, seeReadsStanding, captureRead, signedLegalSeeFor, opponentIntentRead, findPawnBreaks, findOpenFiles,
  strongestPiece, pressuredTargets, findAttackTargets, findPawnGrabs,
  structureTransfer, findXrays, findKnightReroute, findRookLift, findFianchetto,
  findBlockade, kingActivation, oppositionRead, rookBehindPasser, bestMinorToKeep,
  bishopPair, computeTerritory, ownsMoreSpace, findPassedPawns, findForcingCandidates, findHangingBySee, minorRouteToSquare,
} from './positionReadingService';
import type { PressureCount } from './positionReadingService';
import { gradeMove } from './accuracyService';
import { boardPlanFacts } from './boardPlanFacts';
import { structurePlan } from './nextPlans';
import { structureSignature } from './boardStructure';
import { minorMatchupOn, minorMatchupLine } from './minorMatchup';
import { standingTarget, targetLine, targetSquares } from './targetSelector';
import { breakDueNow } from './breakTiming';
import { verdictWithReasons, type ReasonKind } from './verdictWithReasons';

/** The position read says the material count itself (the line beside the
 *  verdict), so its reasons never say it again. */
const SAID_MATERIAL: ReadonlySet<ReasonKind> = new Set<ReasonKind>(['material']);
import { materialEdgeWords } from './reviewPositionalAssessment';
import { strategicWhyLed, strategicWhyImperative } from './moveFundamentals';
import { bestMoveReason, threatMadeWhy } from './deliberation';
import { errorWhy, errorWhySentence, recordSecondReads } from './inaccuracyCall';
import { liveMethodBeatFor } from './methodBeat';
import { countKingAttack } from './kingSafety';
import { extractQuestionFocus, PURE_BOARD_ASPECTS } from './boardQuestionRouter';
import type { QuestionAspect } from '../data/boardQuestionBuckets';
import type { TacticsLiveContext, LivePlayerGamesContext } from '../coach/types';
import type { BadHabit, LessonScript, MoveAnnotation, WalkableLine } from '../types';
import type { MasterPlayResult } from './masterPlayTypes';
import type { ConceptEntry } from './chessConceptService';
import type { TablebaseLookupResult } from './lichessTablebaseService';
import type { FundamentalId } from './principleAttribution';
import { FUNDAMENTAL_LESSON } from '../data/fundamentalLessons';
import { andList, orList, fileList, withArticle } from '../utils/andList';
import { afterCaptureSan, captureInWords } from '../utils/captureWords';
import { captureLeadsTo } from './captureLeadsTo';
import { findLoosePieces, type LoosePiece } from './loosePieces';
import { THINKING_STEPS, THINKING_STEP_ORDER, type ThinkingStep } from './thinkingSteps';
import { pieceIsOn } from './tacticsContextIdentity';
import { clearsVolumeFloor } from './openingVolumeFloor';
import { endgameConceptFor } from './conceptEngine';
import { detectTwoPawnsVsKing } from './endgameTechnique';
import { theoreticalEndingOn, theoreticalEndingLine } from './theoreticalEnding';
import { readOpposition, oppositionLine, oppositionSquares } from './oppositionRead';
import { zugzwangOn, zugzwangSyncLine } from './zugzwangRead';
import { raceCountOn, raceCountLine, raceCountSquares } from './raceCount';
import { promotionChoicesOn, promotionChoiceLine } from './promotionChoice';
import type { EndgameRuleMaterial } from '../coach/questionIntents';
import { writerFor } from './writerRegister';

// Pure board-fact constants — universal chess values, leaf-local so this module
// imports nothing that could loop back. coachFeatureService imports these FROM
// here (one direction), instead of the reverse that created the cycle.
const REVIEW_PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const REVIEW_PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
function cap(s: string): string { return openSentence(s); }

export interface GroundedAnswer {
  /** The plain-language facts the LLM must voice — and ONLY these. */
  facts: string;
  /** SAN of the computed best move (for the arrow + the prompt), or null. */
  bestMoveSan: string | null;
  /** The from/to of the best move, for a `[BOARD: arrow:from-to:green]`. */
  bestMoveFromTo: { from: string; to: string } | null;
  /** Where every fact came from (engine / chess.js) — recorded, never the LLM. */
  sources: string[];
  /** Key squares the answer NAMED, carried structurally so the caller can paint
   *  `[BOARD: highlight:sq:yellow]` — the lead-the-eye rule, coupled from the
   *  computed observation's own `squares`, NEVER scraped from the prose (G0).
   *  Optional: only the on-demand position read populates it. */
  keySquares?: readonly string[];
  /** Lines the answer speaks, drawn as arrows and walked by a button. */
  lines?: import('../types').WalkableLine[];
}

/** Convert a centipawn eval (side-to-move POV) into a grounded phrase. Never
 *  invents a number — rounds the real one. */
/** THE STUDENT'S HANGING PIECE, WITH WHY (prod Learn audit 2026-10-14: "Your
 *  pawn on a7 is hanging." said the word and not the reason). `hanging` is
 *  attacked, unguarded and lost on the exchange (`findHangingPieces`), so the
 *  reason is true by construction. One wording for every surface. */
export function ownHangingLine(pieceName: string, square: string): string {
  return `Your ${pieceName} on ${square} is hanging — they attack it and nothing guards it.`;
}

export function evalPhrase(evalCp: number | null | undefined, mateIn: number | null | undefined, mover: 'white' | 'black', studentColor: 'white' | 'black' | null): string | null {
  // ONE PERSPECTIVE: when the student's seat is known, the better side is
  // "you" or "they" — never a bare colour (Learn walk 2026-09-23: "White is
  // slightly better" to the student playing White).
  const seatWord = (side: 'white' | 'black'): string => (studentColor ? (side === studentColor ? "you're" : "they're") : `${side} is`);
  if (typeof mateIn === 'number' && mateIn !== 0) {
    const who = mateIn > 0 ? mover : (mover === 'white' ? 'black' : 'white');
    return studentColor ? `there is a forced mate in ${Math.abs(mateIn)} ${who === studentColor ? 'for you' : 'against you'}` : `there is a forced mate in ${Math.abs(mateIn)} for ${who}`;
  }
  if (typeof evalCp !== 'number') return null;
  const who = evalCp >= 0 ? mover : (mover === 'white' ? 'black' : 'white');
  // THE ONE LADDER (evalBand, census 2026-10-10) decides the band; this
  // sentence only says it. Eval voiced in WORDS, never engine numbers (hand
  // walk 2026-10-09: "you're up about 1.9 points" to a beginner).
  const band = evalBand(evalCp);
  if (band === 'level') return 'the position is roughly balanced';
  // 🔒 THE SEAT LEADS (hand walk 2026-10-04 #12): with the seat known the
  // sentence is about the STUDENT — "you're clearly worse", never "they're
  // winning", whose referent a drill can leave unclear.
  if (studentColor) return `you're ${evalBandWords(band, who === studentColor ? 'better' : 'worse')}`;
  return `${seatWord(who)} ${evalBandWords(band, 'better')}`;
}

// ── PIECE PURPOSE — "what is my bishop on c4 aiming at?" (David 2026-08-28) ────
//
// The coach had NO lane for "what does this piece do / aim at", so the question
// fell through to the best-move handler and answered about a DIFFERENT piece
// ("the best move is Nc3") — asked about a bishop, told about a knight. This
// reads the ACTUAL board and says what the named piece truly hits: its enemy
// targets, the central squares it controls, and the piece it x-rays through a
// single blocker. Pure chess.js (G0/G3) — every square named is verified.

const FILES = 'abcdefgh';
const RANKS = '12345678';
// ONE Q2 vocabulary (`keySquares.ts`). This was a fourth private copy — the
// centre plus the standing holes, and, like the other three, no f7.
const CENTRAL_SQ = new Set(POSITIONAL_TARGETS);
const PIECE_WORD_TO_SYM: Record<string, PieceSymbol> = {
  pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k',
};
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The piece + optional square a "what is my X aiming at" question is about, or
 *  null when the ask is not a piece-purpose question (so it never hijacks a
 *  best-move / assessment ask). */
export function parsePiecePurpose(
  ask: string | null | undefined,
): { piece: PieceSymbol; square: Square | null } | null {
  if (!ask) return null;
  const t = ask.toLowerCase();
  if (!/\bwhat\b|\bwhere\b|\bwhich\s+squares?\b/.test(t)) return null;
  const pm = /\b(pawn|knight|bishop|rook|queen|king)\b/.exec(t);
  if (!pm) return null;
  // A PURPOSE verb — not "is my bishop good/bad" (that's a positional-quality
  // ask that assemblePositionalAnswer owns).
  const PURPOSE =
    /\b(aim(?:ing|s)?|attack(?:ing|s)?|threaten(?:ing|s)?|threat|doing|does|cover(?:ing|s)?|eye(?:ing|s)?|control(?:ling|s)?|hit(?:ting|s)?|target(?:ing|s)?|point(?:ing|s)?|see(?:ing|s)?|guard(?:ing|s)?|rake(?:s|ing)?|defend(?:ing|s)?|protect(?:ing|s)?)\b/;
  if (!PURPOSE.test(t)) return null;
  const piece = PIECE_WORD_TO_SYM[pm[1]];
  const sqM =
    /\b(?:on|at|from)\s+([a-h][1-8])\b/.exec(t) ??
    new RegExp(`${pm[1]}\\s+(?:is\\s+)?(?:on\\s+|at\\s+)?([a-h][1-8])\\b`).exec(t);
  return { piece, square: sqM ? (sqM[1] as Square) : null };
}

/** Every square a piece on `sq` attacks (occupied or empty) — chess.js honours
 *  blockers, so this is the piece's true reach. */
function squaresAttackedBy(chess: Chess, sq: Square, color: 'w' | 'b'): Square[] {
  const out: Square[] = [];
  for (const f of FILES) {
    for (const r of RANKS) {
      const t = `${f}${r}` as Square;
      if (t === sq) continue;
      try { if (chess.attackers(t, color).includes(sq)) out.push(t); } catch { /* skip */ }
    }
  }
  return out;
}

/** The enemy piece a slider on `sq` x-rays through exactly ONE blocker (the
 *  pin/skewer geometry), or null. */
function xrayThrough(
  chess: Chess,
  sq: Square,
  them: 'w' | 'b',
): { type: PieceSymbol; sq: Square; through: Square } | null {
  const piece = chess.get(sq);
  if (!piece || (piece.type !== 'b' && piece.type !== 'r' && piece.type !== 'q')) return null;
  const dirs = piece.type === 'b' ? BISHOP_DIRS : piece.type === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
  const fi = FILES.indexOf(sq[0]);
  const ri = RANKS.indexOf(sq[1]);
  for (const [df, dr] of dirs) {
    let f = fi + df;
    let r = ri + dr;
    let blocker: { type: PieceSymbol; sq: Square } | null = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const t = `${FILES[f]}${RANKS[r]}` as Square;
      const p = chess.get(t);
      if (p) {
        if (!blocker) {
          if (p.color !== them) break;         // our own piece blocks — no x-ray past it
          blocker = { type: p.type, sq: t };    // first piece is an enemy — look behind it
        } else {
          if (p.color === them) return { type: p.type, sq: t, through: blocker.sq };
          break;                                 // second piece is ours — not an x-ray on the enemy
        }
      }
      f += df; r += dr;
    }
  }
  return null;
}

// ── THE GROUNDED BOARD-QUESTION DISPATCHER (David 2026-08-28) ─────────────────
//
// The router (boardQuestionRouter) sorts an ask by what it POINTS AT; this maps
// each PURE aspect (answerable from chess.js alone) to its computer and returns
// the grounded facts. The engine aspects (best-move / eval / plan / …) keep their
// existing coachApi lanes. Returns null when no pure aspect answered → the caller
// falls through to those lanes. No LLM decides anything (G0).
function dispatchPureAspect(
  aspect: QuestionAspect,
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
  /** The engine's best move for the student, or null (see `readBoardUrgency`). */
  bestUci: string | null,
): GroundedAnswer | null {
  // The aspect already encodes the side (opponent-threats vs my-threats,
  // king-safety-mine vs -theirs), so no separate side arg is needed.
  switch (aspect) {
    case 'piece-purpose': return assemblePiecePurposeAnswer(fen, ask, studentColor);
    case 'piece-activity': return assemblePieceActivityAnswer(fen, ask, studentColor);
    case 'piece-plan': return assemblePiecePlanAnswer(fen, ask, studentColor, null);
    case 'square-control':
    case 'square-safety':
    case 'square-occupant': return assembleSquareControlAnswer(fen, ask, studentColor);
    case 'piece-safety': return assemblePieceSafetyAnswer(fen, ask, studentColor);
    case 'hanging':
    case 'loose': return assembleHangingAnswer(fen, ask, studentColor);
    case 'opponent-threats': return assembleThreatAnswer(fen, ask, studentColor, 'opponent');
    case 'my-threats': return assembleThreatAnswer(fen, ask, studentColor, 'me');
    case 'king-safety-mine':
    case 'king-lines': return assembleKingSafetyAnswer(fen, studentColor, 'me');
    case 'king-safety-theirs': {
      const king = assembleKingSafetyAnswer(fen, studentColor, 'opponent');
      // "HOW do I attack the king?" on a king that is safe is answered with what
      // to do instead — build first — never only "it's safe" (replay 2026-10-08).
      if (king && /\b(?:attack|go\s+after|storm|hunt|break\s+open)\b/i.test(ask ?? '') && /looks safe/.test(king.facts)) {
        const plan = assembleBoardPlanAnswer(fen, studentColor, 'me', bestUci);
        if (plan) return { ...king, facts: `${king.facts} So there is no direct attack yet — build first. ${plan.facts}` };
      }
      return king;
    }
    case 'material': return assembleMaterialAnswer(fen, studentColor);
    case 'my-plan': return assembleBoardPlanAnswer(fen, studentColor, 'me', bestUci);
    case 'opponent-plan': return assembleBoardPlanAnswer(fen, studentColor, 'opponent', bestUci);
    case 'move-purpose': return assembleMovePurposeAnswer(fen, ask, studentColor);
    case 'checks': return assembleCheckStatusAnswer(fen, ask, studentColor);
    default: return null;
  }
}

/** Answer any PURE board question from grounded facts, or null when none of the
 *  ask's aspects are pure (→ the engine lanes handle it). Also returns the aspect
 *  it answered, for the weakness-signal logger (Phase 2). */
export function answerBoardQuestion(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
  /** REQUIRED — the engine's best move for the student, or null. */
  bestUci: string | null,
): { answer: GroundedAnswer; aspect: QuestionAspect } | null {
  const focus = extractQuestionFocus(ask);
  if (!focus) return null;
  for (const aspect of focus.aspects) {
    if (!PURE_BOARD_ASPECTS.has(aspect)) continue;
    const answer = dispatchPureAspect(aspect, fen, ask, studentColor, bestUci);
    if (answer) return { answer, aspect };
  }
  return null;
}

// ── MATERIAL — "am I up material?" ───────────────────────────────────────────
function assembleMaterialAnswer(fen: string, studentColor: 'white' | 'black'): GroundedAnswer | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  let w = 0; let b = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      const v = REVIEW_PIECE_VALUE[cell.type] ?? 0;
      if (cell.color === 'w') w += v; else b += v;
    }
  }
  const me = studentColor === 'white' ? 'w' : 'b';
  const mine = me === 'w' ? w : b;
  const theirs = me === 'w' ? b : w;
  const diff = mine - theirs;
  const facts = diff === 0
    ? `Material is even — ${mine} points each.`
    : diff > 0
      ? `You're up ${diff} point${diff === 1 ? '' : 's'} of material (${mine} to ${theirs}).`
      : `You're down ${-diff} point${-diff === 1 ? '' : 's'} of material (${mine} to ${theirs}).`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── HANGING / LOOSE — "is anything hanging?" / "can I win material?" ──────────
export function assembleHangingAnswer(fen: string, ask: string | null | undefined, studentColor: 'white' | 'black'): GroundedAnswer | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const t = (ask ?? '').toLowerCase();
  const scanTheirs = /\b(their|his|her|opponent|black'?s|white'?s|win\s+material|can\s+i\s+(?:win|take|grab)|free\s+material)\b/.test(t);
  // "What's hanging?" with no owner asks about the WHOLE board (question walk
  // 2026-09-27: after 13.Nxe5 it answered "Nothing of yours is hanging" while
  // their knight stood on e5 waiting to be taken back). Only an ask that names
  // an owner is scoped to one side.
  const scanMine = !scanTheirs;
  const scanBoth = !scanTheirs && !/\b(my|mine|i|me)\b/.test(t);
  let unread = false;
  const looseOf = (victimColor: 'w' | 'b'): Array<{ sq: Square; type: PieceSymbol; g: number }> => {
    const out: Array<{ sq: Square; type: PieceSymbol; g: number }> = [];
    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== victimColor || cell.type === 'k') continue;
        // Pin-aware (2026-09-12): a pinned attacker can't legally take, so it must
        // not read as "hanging"; a pinned defender can't recapture, so a real hang
        // isn't masked. `seeGain` (geometric) got both wrong.
        const capturer: 'w' | 'b' = victimColor === 'w' ? 'b' : 'w';
        let g: number | null = 0;
        try { g = captureRead(fen, cell.square, capturer); } catch { g = 0; }
        // A check on the board decides this one move only — never "defended".
        if (g === null) { if (chess.attackers(cell.square, capturer).length > 0) unread = true; continue; }
        if (g > 0) out.push({ sq: cell.square, type: cell.type, g });
      }
    }
    return out.sort((a, b) => b.g - a.g);
  };
  const say = (list: Array<{ sq: Square; type: PieceSymbol; g: number }>, mine: boolean): string => {
    const named = andList(list.map((l) => `the ${REVIEW_PIECE_NAME[l.type]} on ${l.sq}`));
    const pts = `${list[0].g} point${list[0].g === 1 ? '' : 's'}`;
    return mine
      ? `Careful — ${named} ${list.length > 1 ? 'are' : 'is'} hanging. They can win about ${pts}.`
      : `${cap(named.replace(/^the /, 'their '))} ${list.length > 1 ? 'are' : 'is'} loose — you can win about ${pts}.`;
  };
  const mineLoose = scanMine ? looseOf(me) : [];
  const theirLoose = scanTheirs || scanBoth ? looseOf(them) : [];
  // "LOOSE" IS ITS OWN QUESTION (walk 2026-10-04, defect 13): "which of their
  // pieces are loose?" was answered "Nothing of theirs is hanging" while their
  // queen on b4 had no defender. Loose = no defender, attacked or not; hanging
  // = loses material now. A loose ask is answered from the one loose computer,
  // and what is hanging is still said, separately.
  if (/\b(loose|undefended|unprotected|unguarded|no\s+defenders?)\b/.test(t)) {
    return assembleLooseAnswer(fen, me, scanMine, scanTheirs || scanBoth, mineLoose, theirLoose, say);
  }
  if (mineLoose.length === 0 && theirLoose.length === 0) {
    if (unread) {
      return { facts: `There's a check on the board — what can be won is read once the check is answered.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
    }
    return {
      facts: scanBoth
        ? `Nothing is hanging on either side right now.`
        : scanTheirs
          ? `Nothing of theirs is hanging — there's no free material to grab right now.`
          : `Nothing of yours is hanging — your pieces are all defended.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  const parts: string[] = [];
  if (mineLoose.length > 0) parts.push(say(mineLoose, true));
  else if (scanBoth && !unread) parts.push('Nothing of yours is hanging.');
  if (theirLoose.length > 0) parts.push(scanTheirs && !scanBoth ? `Yes — ${continueSentence(say(theirLoose, false))}` : say(theirLoose, false));
  const facts = parts.join(' ');
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

/** The LOOSE half of the hanging/loose lane: every undefended piece on the
 *  scanned side(s) from `findLoosePieces`, with the SEE-hanging ones said in
 *  their own sentence (a loose piece is a target; a hanging one is material
 *  now). Pawns are named only when they hang — "pieces" in the ask. */
function assembleLooseAnswer(
  fen: string,
  me: 'w' | 'b',
  scanMine: boolean,
  scanTheirs: boolean,
  mineHanging: Array<{ sq: Square; type: PieceSymbol; g: number }>,
  theirHanging: Array<{ sq: Square; type: PieceSymbol; g: number }>,
  sayHanging: (list: Array<{ sq: Square; type: PieceSymbol; g: number }>, mine: boolean) => string,
): GroundedAnswer {
  const loose = findLoosePieces(fen);
  const side = (mine: boolean, hanging: Array<{ sq: Square; type: PieceSymbol; g: number }>): string[] => {
    const owner = mine ? 'your' : 'their';
    const color = mine ? me : (me === 'w' ? 'b' : 'w');
    const hung = new Set(hanging.map((h) => h.sq));
    // Most valuable first, board order within a value (findLoosePieces is board order).
    const rest = loose
      .filter((p) => p.color === color && p.type !== 'p' && !hung.has(p.square))
      .sort((a, b) => b.value - a.value);
    const out: string[] = [];
    if (hanging.length > 0) out.push(sayHanging(hanging, mine));
    if (rest.length > 0) {
      const named = (l: LoosePiece[]): string => andList(l.map((p) => `${REVIEW_PIECE_NAME[p.type]} on ${p.square}`));
      const quiet = rest.filter((p) => !p.attacked);
      const hit = rest.filter((p) => p.attacked);
      if (quiet.length > 0) {
        const many = quiet.length > 1;
        out.push(`${cap(owner)} ${named(quiet)} ${many ? 'are' : 'is'} loose — nothing defends ${many ? 'them' : 'it'}, though nothing attacks ${many ? 'them' : 'it'} yet.`);
      }
      if (hit.length > 0) {
        const many = hit.length > 1;
        out.push(`${cap(owner)} ${named(hit)} ${many ? 'are' : 'is'} loose and attacked — nothing defends ${many ? 'them' : 'it'}.`);
      }
    }
    if (hanging.length === 0 && rest.length === 0) {
      out.push(mine ? 'None of your pieces is loose — each has a defender.' : 'None of their pieces is loose — each has a defender.');
    } else if (hanging.length === 0) {
      out.push(mine ? 'Nothing of yours is hanging right now.' : 'Nothing of theirs is hanging right now.');
    }
    return out;
  };
  const parts: string[] = [];
  if (scanMine) parts.push(...side(true, mineHanging));
  if (scanTheirs) parts.push(...side(false, theirHanging));
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── BOARD PLAN — "what's my plan here?" / "what's their plan?" ────────────────
// The chat had no lane for these: the router recognized `my-plan` / `opponent-
// plan` but dispatchPureAspect had no case, so a paused "what's my plan?"
// deflected to a tactic — even though `structurePlan` (boardPlan) and
// `opponentIntentRead` compute exactly this for the narration path. Same disease
// as key-squares: the computer exists, only the chat wire was missing. Grounded
// (G0/G3): structural plan first, then pawn breaks / open files (student's move
// only — findPawnBreaks reads the side to move), then honest null.
export function assembleBoardPlanAnswer(
  fen: string,
  studentColor: 'white' | 'black',
  side: 'me' | 'opponent',
  /** REQUIRED — the engine's best move for the student, or null: the urgent
   *  step ("First, …") stands only when the engine's best does it. */
  bestUci: string | null,
): GroundedAnswer | null {
  try { new Chess(fen); } catch { return null; }
  const myC: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const src = ['board:chess.js'];

  if (side === 'opponent') {
    // Their most concrete idea first (a threat), then their structural trump.
    const intent = opponentIntentRead(fen, myC);
    if (intent) {
      const gain = intent.gain > 0 ? `, winning ${countWords(intent.gain)}` : '';
      return {
        facts: intent.kind === 'fork'
          ? `They're angling for ${intent.san} — a fork landing on ${intent.target}. Cover it before they get there.`
          // The SAN says the capture; the target is named as what it is, never
          // taken a second time ("Nxe5, taking your bishop on e5" was "knight
          // takes e5, taking your bishop", David 2026-10-30).
          : `Their plan starts with ${intent.san}: your ${intent.targetPiece ? (REVIEW_PIECE_NAME[intent.targetPiece] ?? 'piece') : 'piece'} on ${intent.target} is the target${gain}. Deal with that first.`,
        bestMoveSan: null, bestMoveFromTo: null, sources: src,
      };
    }
    // structurePlan phrases from the STUDENT's POV, so it already names "their
    // passed pawn is the danger" etc. — reuse it for the opponent read.
    const sp = structurePlan(fen, myC);
    if (sp) return { facts: sp, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    // Quiet position: name their concrete levers so "what's their plan?" gets a
    // real board read (never the engine's "Your plan" fallback). Their best
    // piece + their rook files + their pawn breaks (flip the side to move so
    // findPawnBreaks reads THEIR breaks).
    const oppColor: 'w' | 'b' = myC === 'w' ? 'b' : 'w';
    const bits: string[] = [];
    const strongestTheirs = strongestPiece(fen, oppColor);
    if (strongestTheirs) bits.push(`their ${REVIEW_PIECE_NAME[strongestTheirs.piece]} on ${strongestTheirs.square} is their most active piece`);
    const oppFiles = findOpenFiles(fen);
    const theirFiles = [...new Set([...oppFiles.open, ...(oppColor === 'w' ? oppFiles.whiteSemiOpen : oppFiles.blackSemiOpen)])];
    if (theirFiles.length) bits.push(`they'll contest the ${andList(theirFiles)} file${theirFiles.length > 1 ? 's' : ''}`);
    const flipped = fen.split(' ');
    if (flipped.length >= 6 && flipped[1] !== oppColor) { flipped[1] = oppColor; flipped[3] = '-'; }
    let theirBreaks: string[] = [];
    try { theirBreaks = findPawnBreaks(flipped.join(' ')); } catch { theirBreaks = []; }
    if (theirBreaks.length) bits.push(`they can break with ${andList(theirBreaks)}`);
    if (bits.length === 0) return null;
    return { facts: `Their side of it: ${andList(bits)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  // side === 'me' — synthesize a PRIORITIZED plan from the sync board computers
  // (the chat analogue of the narration's ranked briefing; the engine-driven
  // clauses — leans/key-moment — need a live Stockfish snapshot and live only
  // in the async narration path). Order = most→least decisive: structural trump,
  // then the concrete levers (break / open file / outpost / worst piece).
  // ONE PRODUCER (one coach, 2026-10-09): the same plan facts the coach's
  // board read carries — `boardPlanFacts`. This answer only renders them.
  const pf = boardPlanFacts(fen, studentColor);
  if (!pf) return null;
  const trump = pf.trump;
  const withMethod = pf.plans.map((p) => p.text);
  // Every lever the board earned — no ceiling (G4.5). They are already ordered
  // most→least decisive, so a long list reads as a ranked plan, not a dump.
  // THE THREAT COMES BEFORE THE PLAN (question run 2026-09-27: "the plan is to
  // break with a4…" with the student's queen hanging on g4). A piece of yours
  // that can be taken right now is the first move of any plan.
  // …AND WHAT YOU CAN WIN COMES BEFORE BOTH (one board read, 2026-10-08: the
  // plan warned "your queen on d1 can be taken" when White could simply take
  // the new queen on e1). One urgency computer, shared by every board answer.
  const urgency = readBoardUrgency(fen, studentColor, bestUci);
  const lead = urgencyLead(urgency);
  const urgent = lead ? `${lead} ` : '';
  // ONE ANSWER PER SQUARE: when the urgent step takes their piece, a plan line
  // about that same piece ("blockade their passed pawn on d2" after "take their
  // pawn on d2") contradicts it and goes.
  const taken = urgency?.takeAttacker?.square ?? null;
  const keep = (x: string): boolean => !taken || !new RegExp(`\\b${taken}\\b`).test(x);
  // HOW IT WAS FOUND, AND WHY THIS ONE (David 2026-10-15): the three
  // questions and their answers lead, the reason the first plan comes first follows.
  const why = pf.why && withMethod.length ? ` ${pf.ordered ? 'Why that one first?' : 'Why it matters:'} ${openSentence(pf.why)}.` : '';
  const headPlans = [trump, ...withMethod].filter((x): x is string => !!x && keep(x)).join(' ');
  // THE METHOD'S ANSWERS ARE THE PLAN (David 2026-10-15: "That doesn't line
  // up"): the method carries its own plan and order, so the plan computer's
  // separate pick and the levers it already covers (the break, the file, the
  // worst piece, the square to plant on) are not said beside it.
  const headK = pf.method
    ? [pf.method, trump && keep(trump) ? trump : null].filter(Boolean).join(' ')
    : headPlans ? `${headPlans}${why}` : '';
  // A lever is covered when every square it names is one the method's plan
  // already names (by SQUARE, never by kind: the lever's worst piece and the
  // method's can be two different pieces).
  const covered = (l: { kind: string; squares: string[] }): boolean => l.kind !== 'file' && l.squares.length > 0 && l.squares.every((q) => pf.methodSquares.includes(q));
  // A file lever is covered only when it names one file and the method takes that same file.
  const fileCovered = (l: { phrase: string }): boolean => { const f = /^put a rook on the ([a-h]) file\b/.exec(l.phrase)?.[1]; return !!f && !!pf.method?.includes(`open ${f}-file`); };
  const topK = pf.levers.filter((l) => !(pf.method && (covered(l) || (l.kind === 'file' && fileCovered(l))))).map((l) => l.phrase).filter(keep);
  // THEIR TARGET (WO-DANYA-READS-01 #3): the pawn no pawn of theirs can guard
  // that the engine's best move goes after — what the plan works against,
  // said ahead of the plan's own steps. Not beside an urgent step.
  const tgt = lead ? null : standingTarget(fen, myC, null, bestUci);
  const tgtText = tgt ? `${targetLine(tgt, fen, 'your')} ` : '';
  if (headK && topK.length) {
    // The method opens with the forcing scan itself (planChoice step zero), so
    // its answer is the urgency — never said twice.
    return { facts: `${pf.method ? '' : urgent}${tgtText}${headK} Beyond that: ${andList(topK)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }
  if (headK) return { facts: `${pf.method ? '' : urgent}${tgtText}${headK}`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  if (topK.length) return { facts: `${urgent}${tgtText}${urgent ? 'Then' : tgt ? 'So' : 'No single trump yet —'} the plan is to ${andList(topK)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  if (tgt) return { facts: tgtText.trim(), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  return urgent ? { facts: urgent.trim(), bestMoveSan: null, bestMoveFromTo: null, sources: src } : null;
}

// ── PIECE SAFETY — "is my knight on d5 safe?" ────────────────────────────────
export function assemblePieceSafetyAnswer(fen: string, ask: string | null | undefined, studentColor: 'white' | 'black'): GroundedAnswer | null {
  const t = (ask ?? '').toLowerCase();
  const pm = /\b(pawn|knight|bishop|rook|queen|king)\b/.exec(t);
  if (!pm) return null;
  const type = PIECE_WORD_TO_SYM[pm[1]];
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const sqM = /\b(?:on|at)\s+([a-h][1-8])\b/.exec(t);
  let sq: Square | null = null;
  if (sqM) {
    const p = chess.get(sqM[1] as Square);
    if (p && p.type === type && p.color === me) sq = sqM[1] as Square;
  }
  if (!sq) {
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === type && cell.color === me) { sq = cell.square; break; }
      }
      if (sq) break;
    }
  }
  const name = REVIEW_PIECE_NAME[type];
  if (!sq) {
    return { facts: `You don't have ${withArticle(name)}${sqM ? ` on ${sqM[1]}` : ''} here.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  let attackers: Square[] = [];
  try { attackers = chess.attackers(sq, them).filter((s) => chess.get(s)); } catch { attackers = []; }
  if (attackers.length === 0) {
    return { facts: `Your ${name} on ${sq} is safe — nothing of theirs attacks it.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  const named = attackers
    .map((s) => ({ s, type: chess.get(s)?.type ?? 'p' }))
    .sort((a, b) => (REVIEW_PIECE_VALUE[a.type] ?? 0) - (REVIEW_PIECE_VALUE[b.type] ?? 0))
    .map((x) => `the ${REVIEW_PIECE_NAME[x.type]} on ${x.s}`);
  // Pin-aware (2026-09-12): "in trouble" only if THEY have a LEGAL profitable
  // capture — a pinned attacker that can't actually take must not read as a hang.
  let g: number | null = 0;
  try { g = captureRead(fen, sq, them); } catch { g = 0; }
  if (g === null) {
    return { facts: `Your ${name} on ${sq} is hit by ${named.join(' and ')} — there's a check on the board, so whether it can be taken is read once the check is answered.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  if (g > 0) {
    return { facts: `Your ${name} on ${sq} is in trouble — ${named.join(' and ')} ${attackers.length > 1 ? 'hit' : 'hits'} it and it is not defended enough — deal with it now.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  return { facts: `Your ${name} on ${sq} holds — ${named.join(' and ')} ${attackers.length > 1 ? 'eye' : 'eyes'} it, but it's defended enough that taking loses for them.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── OPPONENT / MY THREATS — "what is my opponent threatening?" ───────────────
export function assembleThreatAnswer(fen: string, _ask: string | null | undefined, studentColor: 'white' | 'black', side: 'me' | 'opponent' | 'neutral',
  /** Targets already named by the caller's own sentence — one claim, said once. */
  opts: { except?: readonly string[] } = {}): GroundedAnswer | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  // "my threats" → what I can win off THEM; else → what THEY can win off ME.
  const victimColor: 'w' | 'b' = side === 'me' ? them : me;
  const isOpp = side !== 'me';
  // ONE THREAT READ (one-coach P2, census group 4): the same must-defend
  // computer Learn's warning, the live read and Review's threat lane use —
  // the null-move, pin-aware exchange read — never a second board scan.
  const wins: Array<{ sq: Square; type: PieceSymbol; g: number }> = computeMustDefend(fen, victimColor).pieces
    .filter((p) => !(opts.except ?? []).includes(p.square))
    .map((p) => ({ sq: p.square as Square, type: p.piece as PieceSymbol, g: p.value }));
  const inCheck = chess.inCheck();
  // THEIR IDEAS, NOT ONLY THEIR CAPTURES (hand walk 2026-10-09: "what are they
  // threatening?" missed …Bg4 pinning the f3 knight, the very idea the
  // narration had just warned about with h3). Every move of theirs that would
  // set up a pin or a fork, read on the board handed to them — and only where
  // the piece is not simply lost on arrival.
  const ideas = isOpp && !inCheck ? opponentIdeas(fen, me) : [];
  const ideaPart = ideas.length ? ` Their ideas: ${sentenceEach(ideas)}` : '';
  // A MATE ONE MOVE AWAY LEADS (hard walk 2026-10-10: "what do they
  // threaten?" → "the pawn on g2, which is not defended enough" with …Qxg2#
  // on the board). The same null-move read as the material threats.
  const attacker: 'w' | 'b' = victimColor === 'w' ? 'b' : 'w';
  const mates = inCheck ? [] : mateThreatsAgainst(fen, victimColor).moves.map(({ san }) => `${attacker === 'b' ? '…' : ''}${san}`);
  const matePart = mates.length ? `${isOpp ? 'they threaten' : 'you threaten'} ${orList(mates)} — mate` : '';
  if (wins.length === 0 && !inCheck && !matePart) {
    return {
      facts: isOpp
        ? `Nothing forcing — they have no immediate threat. None of your pieces are hanging.${ideaPart}`
        : `No immediate threat for you — nothing of theirs is hanging right now.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  // ONE COACH (2026-10-07): the same check Learn's warning runs — when taking
  // the cheapest attacker loses nothing, that capture IS the answer, and the
  // chat says so instead of only "cover it".
  const takeBack = ((): string => {
    if (!isOpp || wins.length === 0) return '';
    const cheapest = chess.attackers(wins[0].sq, them)
      .map((sq) => ({ sq, t: chess.get(sq)?.type }))
      .filter((x): x is { sq: Square; t: PieceSymbol } => !!x.t && x.t !== 'k')
      .sort((x, y) => (MATERIAL_VALUE[x.t] ?? 0) - (MATERIAL_VALUE[y.t] ?? 0))[0];
    return cheapest && takingTheAttackerAnswers(fen, cheapest.sq, me)
      ? ` — but you can take their ${REVIEW_PIECE_NAME[cheapest.t]} on ${cheapest.sq}, and that answers it`
      : '';
  })();
  const keepWith = isOpp && wins.length > 0 ? keepItClause(fen, wins[0].sq, me) : '';
  // THE PROOF RIDES WITH THE TARGET (David 2026-11-08, position 2 of the
  // hard-chat audit: "Do the narrations say this?" — "they're eyeing the
  // bishop on d3 … the pawn on g2, which is not defended enough" named no
  // attacker, no guard, and hung the one guard note on the last target). Each
  // target says what hits it and what guards it, counted on the board.
  const said = wins.length > 0 ? targetsSaid(chess, wins.map((w) => ({ sq: w.sq, type: w.type })), attacker, isOpp) : '';
  const winPart = wins.length > 0
    ? (isOpp
        ? `they're eyeing ${said}${takeBack || keepWith}`
        : `you can win ${said}`)
    : '';
  const checkPart = inCheck ? `your king is in check` : '';
  const facts = (matePart ? `${[checkPart, matePart].filter(Boolean).join(', and ')}.${winPart ? ` Beyond that, ${winPart}.` : ''}` : [checkPart, winPart].filter(Boolean).join(', and ') + '.') + ideaPart;
  return { facts: openSentence(facts), bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

/** Who can take on `sq` for `color`: every piece that attacks it, less one
 *  pinned to its own king off the line to `sq` (it cannot leave the pin). The
 *  pinned ones come back with the piece that pins them, for the proof. */
function takersOn(chess: Chess, sq: Square, color: 'w' | 'b'): { free: Square[]; pinned: Array<{ sq: Square; by: Square }> } {
  const free: Square[] = []; const pinned: Array<{ sq: Square; by: Square }> = [];
  const fr = (x: string): [number, number] => [x.charCodeAt(0) - 97, Number(x[1]) - 1];
  for (const a of chess.attackers(sq, color)) {
    const ray = absolutePinRay(chess, a);
    if (!ray) { free.push(a); continue; }
    const [af, ar] = fr(a); const [tf, tr] = fr(sq);
    const df = Math.sign(tf - af); const dr = Math.sign(tr - ar);
    const onLine = (df === ray[0] && dr === ray[1]) || (df === -ray[0] && dr === -ray[1]);
    if (onLine && ((tf - af) * ray[1] === (tr - ar) * ray[0])) { free.push(a); continue; }
    let by: Square | null = null;
    for (let f = af + ray[0], r = ar + ray[1]; f >= 0 && f < 8 && r >= 0 && r < 8; f += ray[0], r += ray[1]) {
      const at = `${String.fromCharCode(97 + f)}${r + 1}` as Square;
      if (chess.get(at)) { by = at; break; }
    }
    if (by) pinned.push({ sq: a, by });
  }
  return { free, pinned };
}

/** The targets with their proof, from the student's seat: what hits each and
 *  what guards it. One target is said once ("the rook on h8: their rook on
 *  h1 hits it, and nothing guards it"); several share one hit line when the
 *  same pieces hit them all ("the bishop on d3, the pawn on h3 and the pawn on
 *  g2. Their knight on f4 and queen on g3 hit all three: nothing guards the
 *  bishop, your pawn on g2 cannot take back on h3 (their queen on g3 pins it
 *  to your king), and only your king guards the pawn on g2"). */
function targetsSaid(chess: Chess, targets: ReadonlyArray<{ sq: Square; type: PieceSymbol }>, attacker: 'w' | 'b', isOpp: boolean): string {
  const victim: 'w' | 'b' = attacker === 'w' ? 'b' : 'w';
  const hitter = isOpp ? 'their' : 'your';
  const owner = isOpp ? 'your' : 'their';
  const name = (sq: Square): string => REVIEW_PIECE_NAME[chess.get(sq)?.type ?? 'p'];
  const pieces = (sqs: readonly Square[]): string => andList(sqs.map((x) => `${name(x)} on ${x}`));
  const full = (t: { sq: Square; type: PieceSymbol }): string => `the ${REVIEW_PIECE_NAME[t.type]} on ${t.sq}`;
  const one = targets.length === 1;
  const ref = (t: { sq: Square; type: PieceSymbol }): string => one ? 'it'
    : targets.filter((x) => x.type === t.type).length === 1 ? `the ${REVIEW_PIECE_NAME[t.type]}` : full(t);
  const read = targets.map((t) => ({ t, hits: takersOn(chess, t.sq, attacker).free, guards: takersOn(chess, t.sq, victim) }));
  const guardLine = ({ t, hits, guards }: typeof read[number]): string => {
    const pinnedNotes = guards.pinned.map((p) => `${owner} ${name(p.sq)} on ${p.sq} cannot take back on ${t.sq} (${hitter} ${name(p.by)} on ${p.by} pins it to ${owner} king)`);
    if (guards.free.length === 0) return pinnedNotes.length ? andList(pinnedNotes) : `nothing guards ${ref(t)}`;
    const guardWords = guards.free.length === 1 && chess.get(guards.free[0])?.type === 'k' ? `${owner} king` : `${owner} ${pieces(guards.free)}`;
    const verb = guards.free.length > 1 ? 'guard' : 'guards';
    const free = guards.free.length < hits.length
      ? `only ${guardWords} ${verb} ${ref(t)}`
      : `${guardWords} ${verb} ${ref(t)}, but taking it still wins material`;
    return andList([free, ...pinnedNotes]);
  };
  if (one) {
    const r = read[0];
    const hit = r.hits.length ? `${hitter} ${pieces(r.hits)} ${r.hits.length > 1 ? 'hit' : 'hits'} it, and ` : '';
    return `${full(r.t)}: ${hit}${guardLine(r)}`;
  }
  const groups = new Map<string, typeof read>();
  for (const r of read) { const k = [...r.hits].sort().join(','); groups.set(k, [...(groups.get(k) ?? []), r]); }
  const hitLines = [...groups.values()].filter((g) => g[0].hits.length > 0).map((g) => {
    const what = g.length === targets.length
      ? (targets.length === 2 ? 'both' : `all ${['', '', 'two', 'three', 'four', 'five', 'six'][targets.length] ?? targets.length}`)
      : andList(g.map((r) => full(r.t)));
    return `${hitter} ${pieces(g[0].hits)} ${g[0].hits.length > 1 ? 'hit' : 'hits'} ${what}`;
  });
  return `${andList(targets.map(full))}. ${openSentence(`${hitLines.length ? `${andList(hitLines)}: ` : ''}${andList(read.map(guardLine))}`)}`;
}

/** HOW, not just "cover it" (escalating walk 2026-10-17): the moves that keep
 *  the unit on `sq`, the most natural tier named in full and the rest counted. */
function keepItClause(fen: string, sq: Square, me: 'w' | 'b'): string {
  const keeps = movesThatKeep(fen, sq, me);
  if (keeps.length === 0) return ' — and nothing keeps it all, so choose what to give up';
  const tier = keeps.filter((k) => k.rank === keeps[0].rank).map((k) => k.san);
  const rest = keeps.length - tier.length;
  return ` — keep it with ${orList(tier)}${rest > 0 ? ` (${rest} other move${rest === 1 ? '' : 's'} hold it too)` : ''}`;
}

/** The opponent's next-move pins and forks against `me`, as "…Bg4 would pin
 *  the knight on f3 to the queen on d1". Board geometry on their move. */
// ONE OWNER (OS-1 root cause 1): their wanted pin, kick or fork is read by
// `theirWantedMoves`, the computer Learn's prevention and the obvious-stop
// verdict read — never a third scan with its own safety rule.
export function opponentIdeas(fen: string, me: 'w' | 'b'): string[] {
  return theirWantedMoves(fen, me).map((w) => theirWantSentence(w, me));
}

// ── KING SAFETY — "is my king safe?" ────────────────────────────────────────
export function assembleKingSafetyAnswer(fen: string, studentColor: 'white' | 'black', side: 'me' | 'opponent' | 'neutral'): GroundedAnswer | null {
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const target: 'w' | 'b' = side === 'opponent' ? them : me;
  const whose = side === 'opponent' ? 'their' : 'your';
  // A MATE ONE MOVE AWAY COMES FIRST (hard walk 2026-10-10: "is my king safe?"
  // → "not under attack right now", with …Qxg2# on the board). The question is
  // what the other side could do if it were their move, not only what attacks
  // the king this instant.
  const mates = mateThreatsAgainst(fen, target).moves.map(({ san }) => `${target === 'w' ? '…' : ''}${san}`);
  if (mates.length) {
    const who = whose === 'your' ? 'they threaten' : 'you threaten';
    const Whose = whose === 'your' ? 'Your' : 'Their';
    return {
      facts: `${Whose} king is not safe: ${who} ${orList(mates)} — mate.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  const exposure = readBoard('kingExposure', { fen, side: target, student: me, owner: writerFor('chat').owner });
  if (!exposure) {
    // Say only what was checked (walk 2026-09-30, game 1: "no open lines" with
    // the g-file in front of the king wide open). Name any file beside the king
    // with none of its own pawns on it.
    let openFiles: string[] = [];
    try {
      const c = new Chess(fen);
      const k = c.board().flat().find((x) => x && x.type === 'k' && x.color === target);
      if (k) {
        const f = k.square.charCodeAt(0);
        for (const df of [-1, 0, 1]) {
          const file = String.fromCharCode(f + df);
          if (file < 'a' || file > 'h') continue;
          const hasPawn = c.board().flat().some((x) => x && x.type === 'p' && x.color === target && x.square[0] === file);
          if (!hasPawn) openFiles.push(`${file}-file`);
        }
      }
    } catch { openFiles = []; }
    const Whose = whose === 'your' ? 'Your' : 'Their';
    // AN OPEN FILE IS A DANGER ONLY TO A ROOK OR A QUEEN (hard-chat audit
    // 2026-11-08: "watch for a rook or queen landing there" in a pawn ending
    // with no rook or queen on the board). With none on the other side, the
    // king is not a target — and with no pieces at all it is a fighter.
    const hunter: 'w' | 'b' = target === 'w' ? 'b' : 'w';
    const hunterPieces = ((): string[] => { try { return new Chess(fen).board().flat().flatMap((x) => (x && x.color === hunter && x.type !== 'k' && x.type !== 'p' ? [x.type] : [])); } catch { return ['q']; } })();
    const heavy = hunterPieces.some((t) => t === 'q' || t === 'r');
    const who = whose === 'your' ? 'they have' : 'you have';
    const facts = !heavy && hunterPieces.length === 0
      ? `${Whose} king is safe — ${who} no pieces left to attack it. In a pawn ending the king is a fighting piece: bring it toward the pawns.`
      : !heavy && openFiles.length
        ? `${Whose} king is safe — ${who} no rook or queen to use the open ${andList(openFiles)} beside it.`
        : openFiles.length
          ? `${Whose} king is not under attack right now, and most of its cover is in place — but the ${andList(openFiles)} beside it ${openFiles.length === 1 ? 'is' : 'are'} open, so watch for a rook or queen landing there.`
          : `${Whose} king looks safe — its pawn cover is in place and nothing is attacking it right now.`;
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  return { facts: exposure.text, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── MOVE PURPOSE — "what does d5 do?" ────────────────────────────────────────
function assembleMovePurposeAnswer(fen: string, ask: string | null | undefined, _studentColor: 'white' | 'black'): GroundedAnswer | null {
  const m = /\b([KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h]x[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O|[a-h][1-8](?:=[QRBN])?[+#]?)\b/.exec(ask ?? '');
  if (!m) return null;
  const san = normalizeBeginnerSan(m[1]);
  let before: Chess;
  let applied: Move | null = null;
  try {
    before = new Chess(fen);
    applied = new Chess(fen).move(san);
  } catch { return null; }
  if (!applied) {
    return { facts: `${san} isn't legal in this position.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  const moverColor: 'white' | 'black' = before.turn() === 'w' ? 'white' : 'black';
  const geom = describeMoveGeometry(fen, applied.san, moverColor);
  const clauses: string[] = [];
  // Said after the SAN ("Nxe5 …"), which already says the capture: what it
  // leads to, never the capture again (David 2026-10-30; `captureWords`).
  const leadsTo = applied.captured ? captureLeadsTo(fen, applied.san) : null;
  if (leadsTo) clauses.push(afterCaptureSan(leadsTo, 'verb'));
  if (geom) clauses.push(geom);
  if (applied.san.includes('#')) clauses.push('delivers checkmate');
  else if (applied.san.includes('+')) clauses.push('gives check');
  if (clauses.length === 0) {
    // Quiet move: describe what it now controls from the landed square.
    const after = new Chess(applied.after ?? fen);
    const me: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';
    const central = squaresAttackedBy(after, applied.to, me).filter((s) => !after.get(s) && CENTRAL_SQ.has(s));
    clauses.push(central.length > 0 ? `develops toward the centre, covering ${andList(central)}` : `is a quiet developing move`);
  }
  const body = clauses.length > 1 ? `${clauses.slice(0, -1).join(', ')} and ${clauses[clauses.length - 1]}` : clauses[0];
  return { facts: `${san} ${body}.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── OPPONENT'S LAST MOVE — "why did they play that?" (P-IV.1) ─────────────────
//
// David: the coach must answer the opponent's move, not just the student's. G0:
// every clause is chess.js geometry on the move actually played + the standing
// threat it created — never the LLM guessing intent. SELF-GATES: returns null
// unless the last move in history was genuinely the OPPONENT's (the student is
// now to move), so the data decides this lane, not a phrasing match.
export function assembleOpponentMoveAnswer(opts: {
  /** Position AFTER the opponent moved (student to move). */
  fen: string;
  /** Full SAN history; the last entry is the move we explain. */
  moveHistory: string[] | undefined;
  studentColor: 'white' | 'black';
  /** Another computer already found the move's point (what it stopped, what
   *  it is for) — then the move is never called "quiet" here (escalating walk
   *  2026-10-17: "a quiet move with no immediate tactical point" one sentence
   *  before "it stops your Qxb7 fork"). */
  pointKnown?: boolean;
}): GroundedAnswer | null {
  const { fen, moveHistory, studentColor } = opts;
  if (!moveHistory || moveHistory.length === 0) return null;

  let after: Chess;
  try { after = new Chess(fen); } catch { return null; }
  // Whoever is to move now did NOT make the last move. It must be the opponent's
  // move for this lane to apply (self-gate).
  const toMove: 'white' | 'black' = after.turn() === 'w' ? 'white' : 'black';
  if (toMove !== studentColor) return null; // student is not to move → not their turn to ask this
  const opponentColor: 'white' | 'black' = studentColor === 'white' ? 'black' : 'white';

  // Reconstruct the position BEFORE the opponent's move by replaying all but the
  // last SAN. chess.js is the truth; a bad history → don't ground.
  const lastSan = moveHistory[moveHistory.length - 1];
  let before: Chess;
  try {
    before = new Chess();
    for (let i = 0; i < moveHistory.length - 1; i++) {
      const mv = before.move(moveHistory[i]);
      if (!mv) return null;
    }
  } catch { return null; }
  // The reconstructed board must match the side-to-move that produced `fen`.
  const beforeMover: 'white' | 'black' = before.turn() === 'w' ? 'white' : 'black';
  if (beforeMover !== opponentColor) return null;

  let played: Move | null = null;
  try { played = new Chess(before.fen()).move(lastSan); } catch { return null; }
  if (!played) return null;

  // What the move DID — geometry on the board, opponent as mover.
  const clauses: string[] = [];
  // Said after their SAN ("They played Nxe5 — it …"), which already says the
  // capture: what it leads to, never the capture again (David 2026-10-30).
  const leadsTo = played.captured ? captureLeadsTo(before.fen(), played.san) : null;
  if (leadsTo) clauses.push(afterCaptureSan(leadsTo, 'verb'));
  // WHAT IT SAVED leads (hand walk 2026-10-09: "why did they play Nc6?" never
  // said it guards e5, which Nf3 was hitting). A piece of theirs your side
  // could have won before the move and cannot win after it — the same
  // must-defend read the narration speaks, run on the board before the move.
  {
    const opp: 'w' | 'b' = opponentColor === 'white' ? 'w' : 'b';
    const me: 'w' | 'b' = opp === 'w' ? 'b' : 'w';
    const saved: string[] = [];
    for (const h of computeMustDefend(before.fen(), opp).pieces) {
      if (h.square === played.from) continue; // the piece itself moved away — that is the move, said below
      let gain: number | null = null;
      try { gain = captureRead(fen, h.square as Square, me); } catch { gain = null; }
      if (gain === 0 && after.get(h.square as Square)?.color === opp) {
        saved.push(`guards their ${REVIEW_PIECE_NAME[h.piece]} on ${h.square}${h.attackerSquare ? `, which your ${REVIEW_PIECE_NAME[h.attacker ?? 'p']} on ${h.attackerSquare} was attacking` : ''}`);
      }
    }
    clauses.push(...saved);
  }
  const geom = describeMoveGeometry(before.fen(), played.san, opponentColor);
  // The capture is already said; a geometry clause about the SAME square, or
  // the material it wins (the one capture wording, `captureWords`), is the
  // same fact twice (pass 1: "captured your pawn on c4 and wins the pawn on
  // c4"; "it wins a pawn, and nothing can take back and wins a pawn").
  const geomIsTheCapture = !!geom && !!played.captured
    && (geom.includes(played.to) || geom === afterCaptureSan({ kind: 'nets', captured: played.captured, free: false, gave: null }, 'verb'));
  if (geomIsTheCapture) { /* said */ }
  else if (geom) clauses.push(geom.replace(/^attacks\b/, 'attacks').replace(/\byour king\b/, 'your king'));
  else {
    const quiet = quietPurposePhrase(before.fen(), played.san, opponentColor, 'observer');
    if (quiet) clauses.push(quiet);
  }

  // What it now THREATENS against you — the standing threat in the live
  // position, minus what the move's own clause already named (contract
  // 2026-10-10: "it attacks the pawn on e4. They're eyeing the pawn on e4" —
  // one fact twice). A named target that is short of guards says so there.
  const named = [...new Set(clauses.join(' ').match(/\b[a-h][1-8]\b/g) ?? [])];
  const threat = assembleThreatAnswer(fen, null, studentColor, 'opponent', { except: named });
  const threatText = threat && !/no immediate threat|nothing forcing/i.test(threat.facts) ? threat.facts : null;
  const shortOfGuards = computeMustDefend(fen, studentColor === 'white' ? 'w' : 'b').pieces.some((p) => named.includes(p.square));

  // A MOVE THAT HITS TWO PIECES OR WALKS TO PROMOTION IS NOT QUIET (live
  // replay 2026-10-08: "…d2 — a quiet move with no immediate tactical point",
  // the pawn attacking a rook and a bishop and one step from queening).
  // Only their move's threats are read here (no priority claim): no engine needed.
  const urgency = readBoardUrgency(fen, studentColor, null);
  const hits = threatsAgainst(urgency, played.to, fen);
  if (hits && !clauses.some((c) => /attacks|threat/.test(c))) clauses.push(hits);
  const didPart = clauses.length > 0
    ? `They played ${played.san} — ${clauses.length > 1 ? `${clauses.slice(0, -1).join(', ')} and ${clauses[clauses.length - 1]}` : clauses[0]}.`.replace(/ — (?!it )/, ' — it ')
    : opts.pointKnown
      ? `They played ${played.san}.`
      : `They played ${played.san} — a quiet move with no immediate tactical point.`;
  const shortSq = computeMustDefend(fen, studentColor === 'white' ? 'w' : 'b').pieces.find((p) => named.includes(p.square))?.square;
  const guardNote = shortOfGuards && shortSq ? ` It is not defended enough${keepItClause(fen, shortSq as Square, studentColor === 'white' ? 'w' : 'b')}.` : '';
  const facts = threatText ? `${didPart}${guardNote} ${threatText}` : `${didPart}${guardNote}`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── CHECK STATUS — "am I in check?" (David 2026-09-09: deflected to hanging) ──
// Only answers the STATUS question (chess.js inCheck); an offensive "what checks
// can I give?" returns null so it falls through to the engine lanes.
function assembleCheckStatusAnswer(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
): GroundedAnswer | null {
  const t = (ask ?? '').toLowerCase();
  if (!/\b(am\s+i|is\s+my\s+king|are\s+we|is\s+the\s+king|in\s+check)\b/.test(t)) return null;
  // "give/deliver/find a check" is offensive, not a status ask.
  if (/\b(give|deliver|find|any|can\s+i\s+(?:give|play)|checks?\s+(?:available|here))\b/.test(t) && !/\bin\s+check\b/.test(t)) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const meToMove = (chess.turn() === 'w' ? 'white' : 'black') === studentColor;
  if (chess.inCheck()) {
    return { facts: meToMove ? 'Yes — your king is in check. You must get out of it this move.' : "Their king is in check.", bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  return { facts: meToMove ? "No — you're not in check." : 'No — no king is in check right now.', bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── LAST MOVE — "what just moved and where is it?" (neutral, factual) ─────────
//
// David 2026-09-08 interrogation: "what piece just moved?" had NO lane and fell
// through to a hanging report. Describes the LAST move actually played (either
// side) from chess.js geometry over moveHistory — piece, destination, capture,
// castle, promotion. G0/G3: pure board truth, never the LLM guessing. Self-gates
// on an empty / unreplayable history.
export function assembleLastMoveAnswer(opts: {
  moveHistory: string[] | undefined;
  studentColor: 'white' | 'black';
}): GroundedAnswer | null {
  const { moveHistory, studentColor } = opts;
  if (!moveHistory || moveHistory.length === 0) return null;
  const lastSan = moveHistory[moveHistory.length - 1];
  let before: Chess;
  try {
    before = new Chess();
    for (let i = 0; i < moveHistory.length - 1; i++) {
      if (!before.move(moveHistory[i])) return null;
    }
  } catch { return null; }
  const moverColor: 'white' | 'black' = before.turn() === 'w' ? 'white' : 'black';
  let played: Move | null = null;
  try { played = new Chess(before.fen()).move(lastSan); } catch { return null; }
  if (!played) return null;

  const who = moverColor === studentColor ? 'You' : 'They';
  const whose = moverColor === studentColor ? 'your' : 'their';
  const theirs = moverColor === studentColor ? 'their' : 'your';
  let facts: string;
  if (played.san.startsWith('O-O')) {
    facts = `${who} castled ${played.san === 'O-O-O' ? 'queenside' : 'kingside'} — ${whose} king is now on ${played.to} (${played.san}).`;
  } else {
    const pieceName = REVIEW_PIECE_NAME[played.piece];
    let base = `${who} moved ${whose} ${pieceName} to ${played.to}`;
    if (played.captured) base += `, capturing ${theirs} ${REVIEW_PIECE_NAME[played.captured]}`;
    if (played.promotion) base += `, promoting to ${withArticle(REVIEW_PIECE_NAME[played.promotion])}`;
    const restPiece = played.promotion ? REVIEW_PIECE_NAME[played.promotion] : pieceName;
    facts = `${base} (${played.san}). The ${restPiece} sits on ${played.to} now.`;
  }
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

// ── SQUARE CONTROL — "who controls e5?" / "is d5 safe for my knight?" ─────────
//
// David 2026-08-28: these fell to the best-move handler because no lane owned
// them. Board-true from chess.js: who attacks the square (both sides), and — for
// a "safe" ask — the static exchange if the student's piece stood there.

/** The square a control/safety ask is about + which mode, or null. */
function parseSquareQuery(
  ask: string | null | undefined,
): { square: Square; mode: 'control' | 'safe'; piece: PieceSymbol | null } | null {
  if (!ask) return null;
  const t = ask.toLowerCase();
  // A bare square token that is NOT part of a SAN (so "Nf3"/"exd5" don't match).
  const sqM = /(?<![a-z0-9])([a-h][1-8])(?![a-z0-9])/i.exec(t.replace(/\b[nbrqk][a-h]?[1-8]?x?[a-h][1-8]\b/gi, ' '));
  if (!sqM) return null;
  const square = sqM[1] as Square;
  const pm = /\b(pawn|knight|bishop|rook|queen|king)\b/.exec(t);
  const piece = pm ? PIECE_WORD_TO_SYM[pm[1]] : null;
  if (/\b(safe|safely|survive|surviving|hang|hangs?|protected|defended|land|sit|park|place|put|jump|outpost)\b/.test(t)
    && /\b(is|would|can|will|could|does)\b/.test(t)) {
    return { square, mode: 'safe', piece };
  }
  if (/\b(who|which\s+side)\b/.test(t) && /\b(control|controls|owns?|contest|contests|has|hold|holds|fight|attack|attacks|cover|covers|dominat)\w*\b/.test(t)) {
    return { square, mode: 'control', piece };
  }
  return null;
}

/** Grounded "who controls e5 / is d5 safe" — chess.js attackers + a static
 *  exchange for the safety verdict. Returns null when not a square query. */
function assembleSquareControlAnswer(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
): GroundedAnswer | null {
  const q = parseSquareQuery(ask);
  if (!q) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const nameList = (sqs: Square[]): string[] =>
    sqs.flatMap((sq) => { const p = chess.get(sq); return p ? [{ sq, type: p.type }] : []; })
      .sort((a, b) => (REVIEW_PIECE_VALUE[a.type] ?? 0) - (REVIEW_PIECE_VALUE[b.type] ?? 0))
      .map((x) => `the ${REVIEW_PIECE_NAME[x.type]} on ${x.sq}`);
  let myAtt: Square[]; let theirAtt: Square[];
  try {
    myAtt = chess.attackers(q.square, me).filter((s) => chess.get(s));
    theirAtt = chess.attackers(q.square, them).filter((s) => chess.get(s));
  } catch { return null; }
  const occupant = chess.get(q.square);
  const occNote = occupant
    ? ` (${occupant.color === me ? 'your' : 'their'} ${REVIEW_PIECE_NAME[occupant.type]} sits there)`
    : '';

  if (q.mode === 'control') {
    const mine = nameList(myAtt);
    const theirs = nameList(theirAtt);
    const minePart = mine.length ? `you cover ${q.square} with ${mine.join(' and ')}` : `you don't cover ${q.square}`;
    const theirPart = theirs.length ? `they hit it with ${theirs.join(' and ')}` : `they don't contest it`;
    let verdict: string;
    if (myAtt.length === 0 && theirAtt.length === 0) verdict = `neither side controls ${q.square} right now`;
    else if (myAtt.length > theirAtt.length) verdict = `so ${q.square} is yours`;
    else if (myAtt.length < theirAtt.length) verdict = `so they control ${q.square}`;
    else verdict = `so ${q.square} is contested`;
    return {
      facts: `On ${q.square}${occNote}: ${minePart}, and ${theirPart} — ${verdict}.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }

  // SAFE mode — would the student's piece survive on the square?
  const placedType: PieceSymbol = (occupant && occupant.color === me ? occupant.type : (q.piece ?? 'n'));
  if (theirAtt.length === 0) {
    return {
      facts: `${q.square} is safe — nothing of theirs attacks it, so your ${REVIEW_PIECE_NAME[placedType]} would sit there untouched.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  // Static exchange with the student's piece on the square.
  let oppGain: number | null = 0;
  try {
    const probe = new Chess(fen);
    if (!occupant) probe.put({ type: placedType, color: me }, q.square);
    else if (occupant.color !== me) { probe.remove(q.square); probe.put({ type: placedType, color: me }, q.square); }
    // Pin-aware (2026-09-12): material THEY win by a LEGAL capture on the square
    // (a pinned attacker no longer makes a safe square read as "NOT safe").
    oppGain = captureRead(probe.fen(), q.square, them);
  } catch { oppGain = 0; }
  const theirs = nameList(theirAtt);
  const mine = nameList(myAtt);
  const defPart = mine.length ? `you defend it with ${mine.join(' and ')}` : `you don't defend it`;
  if (oppGain === null) {
    return {
      facts: `${q.square}: there's a check on the board, so whether ${withArticle(REVIEW_PIECE_NAME[placedType])} there can be taken is read once the check is answered.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  if (oppGain > 0) {
    return {
      facts: `${q.square} is NOT safe — ${theirs.join(' and ')} ${theirAtt.length > 1 ? 'attack' : 'attacks'} it and ${defPart}, so ${withArticle(REVIEW_PIECE_NAME[placedType])} there drops about ${oppGain} point${oppGain === 1 ? '' : 's'}.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }
  return {
    facts: `${q.square} holds up — ${theirs.join(' and ')} ${theirAtt.length > 1 ? 'eye' : 'eyes'} it, but ${defPart}, so your ${REVIEW_PIECE_NAME[placedType]} is safe there.`,
    bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
  };
}

/** Grounded "what does this piece do / aim at" — board-true, no engine, no LLM
 *  deciding. Returns null when the ask is not a piece-purpose question. */
export function assemblePiecePurposeAnswer(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
): GroundedAnswer | null {
  const parsed = parsePiecePurpose(ask);
  if (!parsed) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const pieceName = REVIEW_PIECE_NAME[parsed.piece];

  // Locate the piece — the named square, else the student's piece(s) of that type.
  const candidates: Square[] = [];
  if (parsed.square) {
    const p = chess.get(parsed.square);
    if (p && p.type === parsed.piece && p.color === me) candidates.push(parsed.square);
  } else {
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === parsed.piece && cell.color === me) candidates.push(cell.square);
      }
    }
  }
  if (candidates.length === 0) {
    // The named square may hold the OPPONENT's piece — answer about what THAT
    // piece controls against you, not "you don't have one" (David 2026-09-09
    // critical audit: "what does the knight on f3 control?" as Black got
    // "you don't have a knight on f3"). Board-true from chess.js.
    if (parsed.square) {
      const op = chess.get(parsed.square);
      if (op && op.type === parsed.piece && op.color === them) {
        const attacked = squaresAttackedBy(chess, parsed.square, them);
        const central = attacked.filter((t) => !chess.get(t) && CENTRAL_SQ.has(t));
        const hits = attacked.flatMap((t) => { const q = chess.get(t); return q && q.color === me ? [`your ${REVIEW_PIECE_NAME[q.type]} on ${t}`] : []; });
        const clauses: string[] = [];
        if (hits.length) clauses.push(`eyes ${andList(hits)}`);
        if (central.length) clauses.push(`covers ${andList(central)} in the centre`);
        const body = clauses.length > 0 ? clauses.join(' and ') : `covers ${andList(attacked)}`;
        return {
          facts: `Their ${pieceName} on ${parsed.square} ${body}.`,
          bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
        };
      }
    }
    // Don't invent — say plainly it isn't there (board-true).
    const where = parsed.square ? ` on ${parsed.square}` : '';
    return {
      facts: `You don't have ${withArticle(pieceName)}${where} in this position.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
    };
  }

  // Score each candidate by activity; describe the most active one.
  const scopeOf = (sq: Square) => {
    const attacked = squaresAttackedBy(chess, sq, me);
    const targets = attacked
      .flatMap((t) => { const p = chess.get(t); return p && p.color === them ? [{ sq: t, type: p.type }] : []; })
      .sort((a, b) => (REVIEW_PIECE_VALUE[b.type] ?? 0) - (REVIEW_PIECE_VALUE[a.type] ?? 0));
    const controlledCentral = attacked.filter((t) => !chess.get(t) && CENTRAL_SQ.has(t));
    return { sq, attacked, targets, controlledCentral, xray: xrayThrough(chess, sq, them) };
  };
  const scopes = candidates.map(scopeOf).sort((a, b) =>
    (b.targets.length * 100 + (b.xray ? 50 : 0) + b.controlledCentral.length) -
    (a.targets.length * 100 + (a.xray ? 50 : 0) + a.controlledCentral.length),
  );
  const s = scopes[0];

  const clauses: string[] = [];
  if (s.targets.length > 0) {
    clauses.push(`attacks ${andList(s.targets.map((t) => `the ${REVIEW_PIECE_NAME[t.type]} on ${t.sq}`))}`);
  }
  if (s.xray) {
    clauses.push(`x-rays the ${REVIEW_PIECE_NAME[s.xray.type]} on ${s.xray.sq} behind the piece on ${s.xray.through}`);
  }
  if (s.controlledCentral.length > 0) {
    clauses.push(`controls ${andList(s.controlledCentral)}`);
  }
  if (clauses.length === 0) {
    const quiet = s.attacked.filter((t) => !chess.get(t));
    clauses.push(quiet.length > 0
      ? `isn't hitting anything active — it just covers ${andList(quiet)}`
      : `has no scope here — it's hemmed in`);
  }

  // Join with commas + a trailing "and" before the last clause when there are 2+.
  const body = clauses.length > 1
    ? `${clauses.slice(0, -1).join(', ')} and ${clauses[clauses.length - 1]}`
    : clauses[0];
  return {
    facts: `Your ${pieceName} on ${s.sq} ${body}.`,
    bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'],
  };
}

// ═══ PIECE-SCOPED PLAN — "plan for my bishop on f1", "what should my knight be
// doing", "where does my rook belong" (PLAN §E5, prod 2026-09-22). ═══

/** The piece (+ optional square) a piece-scoped plan ask names, or null. */
function parsePiecePlan(ask: string | null | undefined): { piece: PieceSymbol; square: Square | null } | null {
  if (!ask) return null;
  const t = ask.toLowerCase();
  const pm = /\b(pawn|knight|bishop|rook|queen)\b/.exec(t);
  if (!pm) return null;
  const sqM =
    /\b(?:on|at|from)\s+([a-h][1-8])\b/.exec(t) ??
    new RegExp(`${pm[1]}\\s+(?:is\\s+)?(?:on\\s+|at\\s+)?([a-h][1-8])\\b`).exec(t);
  return { piece: PIECE_WORD_TO_SYM[pm[1]], square: sqM ? (sqM[1] as Square) : null };
}

/** Walk one ray from `sq`: open squares until the first blocker, and what
 *  blocks it. chess.js has no ray API, so this is the geometry by hand. */
function rayFrom(chess: Chess, sq: Square, df: number, dr: number): { open: Square[]; blocker: { sq: Square; type: PieceSymbol; color: 'w' | 'b' } | null } {
  const open: Square[] = [];
  let f = FILES.indexOf(sq[0]) + df;
  let r = RANKS.indexOf(sq[1]) + dr;
  while (f >= 0 && f < 8 && r >= 0 && r < 8) {
    const t = `${FILES[f]}${RANKS[r]}` as Square;
    const p = chess.get(t);
    if (p) return { open, blocker: { sq: t, type: p.type, color: p.color } };
    open.push(t);
    f += df; r += dr;
  }
  return { open, blocker: null };
}

/**
 * assemblePiecePlanAnswer — the plan for ONE NAMED PIECE, board-true (G0/G3):
 * the lines it sits on right now and how far it sees, what BLOCKS them (your
 * own pawn on e2 vs their knight), and the developing square — the engine's
 * move for it when the engine's line moves this piece, else the destination
 * the board ranks best (most scope, not walking into a pawn). Before this the
 * ask fell into the side-wide plan and the bishop was never mentioned.
 *
 * `engineBestUci` is the engine's current best move when the caller has one;
 * it is used ONLY if it moves this piece. Returns null when the ask names no
 * piece (so the generic plan lane keeps it) — never for a piece that isn't
 * there (that is answered honestly).
 */
export function assemblePiecePlanAnswer(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
  engineBestUci: string | null,
): GroundedAnswer | null {
  const parsed = parsePiecePlan(ask);
  if (!parsed) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const name = REVIEW_PIECE_NAME[parsed.piece];
  const src = ['board:chess.js'];

  const candidates: Square[] = [];
  if (parsed.square) {
    const p = chess.get(parsed.square);
    if (p && p.type === parsed.piece && p.color === me) candidates.push(parsed.square);
  } else {
    for (const row of chess.board()) for (const cell of row) if (cell && cell.type === parsed.piece && cell.color === me) candidates.push(cell.square);
  }
  if (candidates.length === 0) {
    const where = parsed.square ? ` on ${parsed.square}` : '';
    return { facts: `You don't have ${withArticle(name)}${where} in this position.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  // The piece to talk about: the named one; else the one the engine's move
  // actually moves (that IS the plan for it); else the least active (the one a
  // "plan for my bishop" is really asking about).
  const scopeCount = (sq: Square): number => squaresAttackedBy(chess, sq, me).length;
  const engineFrom = engineBestUci && engineBestUci.length >= 4 ? (engineBestUci.slice(0, 2) as Square) : null;
  // A piece they are about to win is the one the question is really about
  // (question walk 2026-09-27: "where should my knight go?" answered for the
  // c6 knight while e5 was hitting the one on f6).
  const underFire = candidates.find((c) => { try { return legalSeeGainFor(fen, c, them) > 0; } catch { return false; } }) ?? null;
  const sq = parsed.square
    ?? (engineFrom && candidates.includes(engineFrom) ? engineFrom : null)
    ?? underFire
    ?? [...candidates].sort((a, b) => scopeCount(a) - scopeCount(b))[0];

  // ── THE LINES IT SITS ON, and what blocks them ────────────────────────────
  const lines: string[] = [];
  const blockers: string[] = [];
  const isSlider = parsed.piece === 'b' || parsed.piece === 'r' || parsed.piece === 'q';
  if (isSlider) {
    const dirs = parsed.piece === 'b' ? BISHOP_DIRS : parsed.piece === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
    let openTotal = 0;
    for (const [df, dr] of dirs) {
      const ray = rayFrom(chess, sq, df, dr);
      openTotal += ray.open.length;
      if (ray.blocker && ray.open.length <= 1) {
        const owner = ray.blocker.color === me ? 'your own' : 'their';
        blockers.push(`${owner} ${REVIEW_PIECE_NAME[ray.blocker.type]} on ${ray.blocker.sq}`);
      }
    }
    lines.push(openTotal === 0
      ? `it can't move at all right now`
      : `it sees ${openTotal} square${openTotal === 1 ? '' : 's'} from ${sq}`);
  } else {
    const reach = squaresAttackedBy(chess, sq, me);
    lines.push(reach.length === 0 ? `it has no squares from ${sq}` : `it reaches ${reach.length} square${reach.length === 1 ? '' : 's'} from ${sq}`);
  }
  const blockedClause = blockers.length > 0 ? `. ${openSentence(andList(blockers))} ${blockers.length > 1 ? 'shut' : 'shuts'} its ${isSlider ? 'line' : 'path'}` : '';

  // ── THE DEVELOPING SQUARE ────────────────────────────────────────────────
  // The piece is read on a board where it is ITS side to move (flip the
  // side-to-move field when it is not the student's turn) so both the engine's
  // move and the ranked destinations parse — a piece has a plan whoever is
  // on move.
  const parts = fen.split(' ');
  if (parts.length >= 6 && parts[1] !== me) { parts[1] = me; parts[3] = '-'; }
  const moverFen = parts.join(' ');
  let dest: { to: Square; san: string; why: string; fromEngine: boolean } | null = null;
  // Engine first, only when its move IS this piece's move.
  if (engineBestUci && engineBestUci.length >= 4 && engineBestUci.slice(0, 2) === sq) {
    try {
      const c = new Chess(moverFen);
      const mv = c.move({ from: sq, to: engineBestUci.slice(2, 4), promotion: engineBestUci.length > 4 ? engineBestUci[4] : undefined });
      if (mv) {
        const why = strategicWhyImperative(moverFen, mv.san, studentColor) ?? describeMoveGeometry(moverFen, mv.san, studentColor);
        dest = { to: mv.to, san: mv.san, why: why ?? '', fromEngine: true };
      }
    } catch { dest = null; }
  }
  if (!dest) {
    // Board-ranked: every legal destination, scored by the scope it gains
    // there, minus a pawn walking into it or losing the piece to SEE.
    let mover: Chess;
    try { mover = new Chess(moverFen); } catch { mover = chess; }
    const opts = mover.moves({ square: sq, verbose: true });
    let best: { to: Square; san: string; score: number } | null = null;
    for (const mv of opts) {
      const after = new Chess(moverFen);
      try { after.move(mv.san); } catch { continue; }
      const gained = squaresAttackedBy(after, mv.to, me).length;
      const pawnHit = after.attackers(mv.to, them).some((a) => after.get(a)?.type === 'p');
      const loses = legalSeeGainFor(after.fen(), mv.to, them) > 0 || !seeReadsStanding(after.fen(), mv.to, them);
      const score = gained - (pawnHit ? 6 : 0) - (loses ? 8 : 0) + (mv.captured ? 3 : 0);
      if (!best || score > best.score) best = { to: mv.to, san: mv.san, score };
    }
    if (best && best.score > 0) {
      const why = strategicWhyImperative(moverFen, best.san, studentColor) ?? describeMoveGeometry(moverFen, best.san, studentColor);
      dest = { to: best.to, san: best.san, why: why ?? '', fromEngine: false };
    }
  }

  const head = `Your ${name} on ${sq}: ${lines.join(', ')}${blockedClause}.`;
  if (!dest) {
    const unblock = blockers.length > 0 && blockers.some((b) => b.startsWith('your own'))
      ? ` The plan for it starts with moving what's in its way — clear the line first, then it has squares.`
      : ` There's no square that improves it yet — improve the others and come back to it.`;
    return { facts: head + unblock, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }
  const whyClause = dest.why ? ` — ${dest.why.replace(/[.!?]+$/, '')}` : '';
  const plan = dest.fromEngine
    ? ` The engine's line puts it on ${dest.to} right now${whyClause}.`
    : ` The square that opens it up is ${dest.to}${whyClause}.`;
  return { facts: head + plan, bestMoveSan: dest.san, bestMoveFromTo: { from: sq, to: dest.to }, sources: [...src, ...(dest.fromEngine ? ['engine:stockfish'] : [])] };
}

/**
 * assemblePieceActivityAnswer — "what's my worst-placed piece?", "which piece is
 * doing the least?", "what's my most passive piece?". Before this the question
 * had no computer (boardQuestionBuckets: piece-activity → null) and deflected to
 * the hanging-piece read (loop audit 2026-09-09). Grounded, board-true (G0/G3):
 * rank the student's own minor/major pieces by SCOPE — the number of squares the
 * piece attacks/controls from where it stands (`squaresAttackedBy`, turn-
 * independent) — and name the LEAST active one. Scope is a standard activity
 * proxy: a piece hemmed in by its own pawns or still on its starting square
 * controls few squares. Ties break toward the more valuable piece (a boxed-in
 * rook is a worse problem than a boxed-in knight). Pawns and the king are
 * excluded (a "piece" question means the officers). When the ask names a piece
 * TYPE ("my worst bishop"), scope to that type. Returns null when the side has
 * no officers on the board (so the caller falls through).
 */
export function assemblePieceActivityAnswer(
  fen: string,
  ask: string | null | undefined,
  studentColor: 'white' | 'black',
): GroundedAnswer | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  // Optional piece-type scope from the ask ("my worst bishop").
  const t = (ask ?? '').toLowerCase();
  const typeWord = (['knight', 'bishop', 'rook', 'queen'] as const).find((w) => new RegExp(`\\b${w}s?\\b`).test(t));
  const wantType: PieceSymbol | null = typeWord ? ({ knight: 'n', bishop: 'b', rook: 'r', queen: 'q' } as const)[typeWord] : null;

  interface Officer { sq: Square; type: PieceSymbol; scope: number; }
  const officers: Officer[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== me) continue;
      if (cell.type === 'p' || cell.type === 'k') continue;           // officers only
      if (wantType && cell.type !== wantType) continue;
      officers.push({ sq: cell.square, type: cell.type, scope: squaresAttackedBy(chess, cell.square, me).length });
    }
  }
  if (officers.length === 0) return null;

  // Least active first; tie → more valuable piece is the bigger problem.
  officers.sort((a, b) => (a.scope - b.scope) || ((REVIEW_PIECE_VALUE[b.type] ?? 0) - (REVIEW_PIECE_VALUE[a.type] ?? 0)));
  const worst = officers[0];
  const name = REVIEW_PIECE_NAME[worst.type];
  // ONE PIECE HAS NO "WORST" (question walk 2026-09-27, rook ending: "your
  // least active piece is the rook on d8", then "is it good?" → "Good").
  if (officers.length === 1 && !wantType) {
    return { facts: `Your ${name} on ${worst.sq} is your only piece besides the king, so there's nothing to rank it against — the question is only whether it stands on its best square.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  const homeRank = me === 'w' ? '1' : '8';
  const undeveloped = worst.sq[1] === homeRank && (worst.type === 'n' || worst.type === 'b');
  const tail = worst.scope === 0
    ? undeveloped
      ? `— it hasn't moved yet and controls nothing, so it's the first piece to bring into the game`
      : `— it's completely hemmed in, controlling no squares, so freeing it is your priority`
    : worst.scope <= 2
      ? `— it only covers ${worst.scope} square${worst.scope === 1 ? '' : 's'}, so it wants a more active post`
      : `— it covers just ${worst.scope} squares, the fewest of your pieces`;
  // WHERE IT WANTS TO GO, and why (David 2026-10-15: "replace descriptions
  // with teachings") — the one route reader, not a count of squares alone.
  const go = (sq: Square): string => {
    const r = worstPieceRoute(fen, sq);
    return r ? ` It wants ${r.target}${r.via.length ? `, by way of ${andList(r.via)}` : ''} — ${r.aim}.` : '';
  };
  // THE ONE WORST PIECE (`findWorstPlacedPiece`, WO-DEPTH-01 2026-11-08): when
  // it names a piece the ask covers, that is the answer, with its reason — the
  // plan thread and Learn name the same piece on this board. The least active
  // piece by the squares it covers answers only where it names none.
  const one = findWorstPlacedPiece(chess, me);
  if (one && one.kind !== 'no-file-rook' && (!wantType || one.type === wantType)) {
    return { facts: `Your worst piece is the ${REVIEW_PIECE_NAME[one.type]} on ${one.sq} — it ${worstReason(one)}.${go(one.sq)}`, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
  }
  const facts = `Your least active piece is the ${name} on ${worst.sq} ${tail}.${go(worst.sq)}`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['chess.js'] };
}

/**
 * assemblePositionAssessment — "who's winning?", "how do I stand here?",
 * "what's the eval?", "is this good for me?". The fact source is Stockfish's
 * eval (already threaded from the surface) PLUS the one most-relevant fact from
 * `liveTacticsContext` — voiced from the STUDENT's perspective. This grounds
 * the single biggest slice of the free-reasoning chat fallback (a bare
 * "who's better / assess this" readout the LLM used to free-narrate). Returns
 * null when there's nothing computed to say (no eval AND no tactic) so the
 * caller falls through. Takes WHITE-perspective eval (LiveState convention)
 * and converts to the student's POV internally.
 */
// ── THE POSITION READ, IN THE HOUSE VOICE ────────────────────────────────────
//
// These strings are SPOKEN, on a surface the student hits several times a game,
// and they were one flat sentence each: "The position is roughly balanced."
// Correct, and it read like an instrument panel.
//
// They could not be warmed by the corpus bake, and it is worth saying why: the
// bake rewrites 58,124 STORED notes offline, but these are parameterized — the
// eval, the square, the piece are filled in at run time, so there is no fixed
// string to rewrite. Warming a template means WRITING it warm, which is
// narration voice rule 9 ("code templates should not be the source of
// frequently-spoken text; write 3-5 variants and rotate").
//
// Every variant says exactly what the engine's BAND says — slight, clear,
// winning — in words, never the number (walk 5: "about 0.5 of a point" is a
// stat, not a reason). `{n}` is the mate distance, a concrete count.
const BALANCED = [
  'The position is roughly balanced.',
  'Materially and positionally, this is level.',
  // Was "Neither side has anything concrete here yet." — asked "who stands
  // better?", that read as a dodge (question walk 2026-09-27). It says level.
  "It's level — neither side is better yet.",
  'Dead level — this one gets decided by ideas, not by the count.',
];
const SLIGHT_EDGE = [
  "You're slightly better.",
  'A small edge to you. Worth nursing.',
  'You hold a shade the better of it.',
  'A small edge in your favour — not yet an advantage.',
];
const SLIGHT_DEFICIT = [
  "You're slightly worse.",
  "You're a shade worse here. Nothing fatal.",
  'A little against you — solvable, but do not drift.',
  'Slightly the worse side. Time to be accurate.',
];
const CLEAR_EDGE = [
  "You're clearly better.",
  'A real advantage now. Convert it.',
  'This is the kind of edge that wins games.',
  'Clearly your position. Keep the initiative.',
];
const CLEAR_DEFICIT = [
  "You're clearly worse.",
  'Clearly against you. This needs active defence.',
  'You are clearly the worse side — look for counterplay.',
  'Clearly worse. Complicate before it simplifies.',
];
const TRADE_DOWN = 'Decisive. Trade pieces, not pawns.';
const WINNING = [
  "You're winning.",
  'This is won. Technique from here.',
  'Well ahead — take the simplest road home.',
  TRADE_DOWN,
];
/** The winning stems that are TRUE on this board. "Trade pieces, not pawns"
 *  is advice for the side ahead in material — trading down makes an extra
 *  piece count. Winning on a Greek gift with material level, or a rook down
 *  with a pawn about to queen (Danya article boards 2026-11-18), it tells the
 *  student to do the opposite of what wins, so it is a stem only when the
 *  count is in the student's favour. */
function winningStems(fen: string | null, side: 'w' | 'b'): readonly string[] {
  let lead = 0;
  try {
    if (fen) {
      for (const cell of new Chess(fen).board().flat()) {
        if (!cell || cell.type === 'k') continue;
        const v = REVIEW_PIECE_VALUE[cell.type] ?? 0;
        lead += cell.color === side ? v : -v;
      }
    }
  } catch { lead = 0; }
  return lead > 0 ? WINNING : WINNING.filter((w) => w !== TRADE_DOWN);
}
const LOSING = [
  "You're losing.",
  'Badly behind. Only practical chances left.',
  'Objectively lost — set problems, do not resign the position.',
  'Objectively lost. Make it hard.',
];
const MATE_FOR_YOU = [
  'You have a forced mate in {n}.',
  'Mate in {n} is there — find it.',
  'There is a forced mate in {n} for you.',
];
const MATE_AGAINST_YOU = [
  'There is a forced mate against you in {n}.',
  'You are being mated in {n}. Look for the check that stops it.',
  'Mate against you in {n} — this needs a defence right now.',
];

/** Deterministic variant choice. The same position always reads the same way —
 *  consistency beats novelty, and it keeps the TTS clip cache warm.
 *
 *  Delegates to the ONE helper: this was the third hand-written copy of the
 *  same three lines (`methodBeat`, here, and a fourth nearly added), and a
 *  duplicated idiom drifts exactly like a duplicated constant — one copy
 *  guarding against a negative seed and another not. */
const pick = (variants: readonly string[], seed: number): string => rotateStem(variants, seed);

export function assemblePositionAssessment(opts: {
  evalCp: number | null | undefined;
  mateIn: number | null | undefined;
  tactics?: TacticsLiveContext | null;
  studentColor: 'white' | 'black';
  /** Live FEN — lets the no-engine-eval path still give a board-true material
   *  read instead of degrading to a lone hanging-piece note (David 2026-09-09
   *  loop: "is this winning for me?" answered only "your e5 pawn is hanging"). */
  fen?: string | null;
  /** REQUIRED — the engine's best move for the student on `fen`, or null
   *  (see `readBoardUrgency`: a "First, …" step stands only when it is the
   *  engine's own priority). */
  bestUci: string | null;
  /** REQUIRED — the engine's best line from `fen`, UCI (the side to move
   *  first), or null where there is none: who has the initiative is read off
   *  it (`verdictWithReasons`). */
  line: readonly string[] | null;
  /** REQUIRED — the reads of the moves a player is drawn to on `fen`
   *  (`movePurposeEngine.temptingReads`: the engine's best line and one read
   *  per candidate the eye weighs) and the rating the eye was read at, or null
   *  where the surface has none. The tempting move that fails is said from it
   *  (`weighedMoves.temptingOnBoard`, WO-DANYA-READS-01 group 4). */
  tempting: { rating: number; reads: readonly WeighRead[] } | null;
}): GroundedAnswer | null {
  const { tactics, studentColor } = opts;
  const sc: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const parts: string[] = [];

  // A FINISHED GAME HAS A RESULT, NOT AN ASSESSMENT (question walk 2026-09-27:
  // after …Rxd1# the coach said "The position is roughly balanced. Their king on
  // g1 has no escape square…"). A mated board still has pieces on it, so every
  // reader below finds something to say; the result is the only true sentence.
  if (opts.fen) {
    try {
      const over = new Chess(opts.fen);
      if (over.isGameOver()) {
        const facts = over.isCheckmate()
          ? (over.turn() === sc ? 'Checkmate — you lost this one.' : 'Checkmate — you won.')
          : 'The game is over — it ends in a draw.';
        return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
      }
    } catch { /* unreadable FEN — read what we can below */ }
  }

  // WHITE-perspective eval → student POV (flip sign for Black).
  const studentEvalCp = typeof opts.evalCp === 'number' ? (studentColor === 'white' ? opts.evalCp : -opts.evalCp) : null;
  const studentMateIn = typeof opts.mateIn === 'number' ? (studentColor === 'white' ? opts.mateIn : -opts.mateIn) : null;
  // THE PICTURE'S CONCLUSIONS read off the tempting reads (the student's own
  // turn only: on theirs the tries are the opponent's moves not yet played).
  const picture = ((): BoardContexts['pictureVerdict'] | null => {
    if (!opts.fen || !opts.tempting) return null;
    try { if (new Chess(opts.fen).turn() !== sc) return null; } catch { return null; }
    return { fen: opts.fen, student: sc, rating: opts.tempting.rating, reads: opts.tempting.reads, considered: consideredTries(opts.fen), refuted: null, lines: null };
  })();

  if (typeof studentMateIn === 'number' && studentMateIn !== 0) {
    const n = Math.abs(studentMateIn);
    parts.push(studentMateIn > 0
      ? pick(MATE_FOR_YOU, n).replace('{n}', String(n))
      : pick(MATE_AGAINST_YOU, n).replace('{n}', String(n)));
  } else if (typeof studentEvalCp === 'number') {
    const ahead = studentEvalCp >= 0;
    // Rotation seed: the eval itself. The SAME position always reads the same
    // way — consistency matters more than novelty, and it keeps the TTS clip
    // cache warm — while different positions draw different stems, so a long
    // game never sounds like one recording (narration voice rule 9).
    const seed = Math.abs(Math.round(studentEvalCp));
    // THE ONE LADDER (evalBand). This read kept its own 30/100/250 rungs, so
    // +263 read "Decisive" here and "clearly better" in the move's own facts
    // on the same board (Danya's article boards, 2026-11-18).
    const band = evalBand(studentEvalCp);
    // THE VERDICT READ AFTER THE TRIES (WO-PICTURE-01 P3): where the student's
    // direct tries fail ("better, but hard to finish them off") the picture's
    // word is the standing — the band alone would say half of it.
    const pictureWord = picture ? readBoard('pictureVerdict', picture) : null;
    if (pictureWord) parts.push(pictureWord.text);
    else if (band === 'level') parts.push(pick(BALANCED, seed));
    else if (band === 'slightly') parts.push(pick(ahead ? SLIGHT_EDGE : SLIGHT_DEFICIT, seed));
    else if (band === 'clearly') parts.push(pick(ahead ? CLEAR_EDGE : CLEAR_DEFICIT, seed));
    else parts.push(pick(ahead ? winningStems(opts.fen ?? null, sc) : LOSING, seed));
    // THE MATERIAL BESIDE THE EVAL (question walk 2026-09-27: "Did I get enough
    // for the pawn?" got "+0.3" and two weaknesses, never the pawn). When the
    // count and the eval point different ways, the gap between them IS the
    // answer — compensation, or material that isn't worth what it counts.
    if (opts.fen) {
      try {
        const c = new Chess(opts.fen);
        let w = 0, b = 0;
        for (const row of c.board()) for (const cell of row) {
          if (!cell || cell.type === 'k') continue;
          const v = REVIEW_PIECE_VALUE[cell.type] ?? 0;
          if (cell.color === 'w') w += v; else b += v;
        }
        const mine = sc === 'w' ? w : b; const theirs = sc === 'w' ? b : w;
        const diff = mine - theirs;
        const pts = (n: number): string => `${n} point${n === 1 ? '' : 's'}`;
        // The gap between the count and the verdict, read off the SAME band
        // as the verdict: "holding your own" is the level band only — at
        // +263 it undersold a won ending the sentence before had called
        // decisive (Danya's article boards, 2026-11-18).
        if (diff < 0 && band === 'level') {
          parts.push(`You're ${pts(-diff)} down in material (${mine} to ${theirs}) and still holding your own — the compensation is real.`);
        } else if (diff < 0 && ahead) {
          parts.push(`You're ${pts(-diff)} down in material (${mine} to ${theirs}), but you're the better side — the position counts for more than the material.`);
        } else if (diff > 0 && band === 'level') {
          parts.push(`You're ${pts(diff)} up in material (${mine} to ${theirs}), but the position gives it back — the extra material isn't the whole story.`);
        } else if (diff > 0 && !ahead) {
          parts.push(`You're ${pts(diff)} up in material (${mine} to ${theirs}), but the position is against you — the extra material isn't the whole story.`);
        } else if (diff !== 0) {
          parts.push(`Material: you're ${diff > 0 ? 'up' : 'down'} ${pts(Math.abs(diff))} (${mine} to ${theirs}).`);
        }
      } catch { /* bad fen — the eval stands alone */ }
    }
  } else if (opts.fen) {
    // No engine eval available (e.g. inside a walkthrough with no warm analysis)
    // — give a board-true material read so "is this winning for me?" gets a real
    // assessment instead of only a hanging-piece note (David 2026-09-09 loop).
    try {
      const c = new Chess(opts.fen);
      let w = 0, b = 0;
      for (const row of c.board()) for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        const v = REVIEW_PIECE_VALUE[cell.type] ?? 0;
        if (cell.color === 'w') w += v; else b += v;
      }
      const diff = sc === 'w' ? w - b : b - w;
      // 🔒 THE VOICE NEVER REPORTS ITS OWN PLUMBING (narration voice rule 2,
      // which bans interface references outright). These three lines used to
      // append "(no engine eval on this exact spot)" / "I don't have an engine
      // read on this exact position" — the app explaining its own internals to
      // a student who has no idea it has an engine, let alone that this branch
      // is the one without one. A student heard it on a real 22-ply game.
      //
      // The material count is a COMPLETE fact on its own: it is read straight
      // off the board with chess.js and is exactly as true here as it is on the
      // engine path. Missing the eval changes what else can be said, never the
      // standing of what is said — so the absence is a reason to say LESS, not
      // a reason to narrate the absence.
      // A COUNT, NEVER A VERDICT: with no engine read nothing here knows
      // whether anything is decided. "Material is even — nothing is decided
      // yet" was said on boards the engine scores as clearly won (Danya's
      // article boards, 2026-11-18); the count is the whole truth this
      // branch holds.
      parts.push(diff === 0
        ? `Material is even.`
        : diff > 0
          ? `You're up ${diff} point${diff === 1 ? '' : 's'} of material — materially you're doing well here.`
          : `You're down ${-diff} point${-diff === 1 ? '' : 's'} of material here.`);
    } catch { /* bad fen — skip the material line */ }
  }

  // THE REASONS BEHIND THE VERDICT (WO-DANYA-READS-01 #2, 2026-11-18): the
  // board's own reasons for the engine's number — whose pieces are in play,
  // who is making the threats, the kings, a running passer, the bishop pair,
  // space, knight against bishop — the one or two that fit the verdict, never
  // one against it. Material is said above, so it is not said again here.
  const reasonSquares: string[] = [];
  let reasonKinds: ReadonlySet<string> = new Set();
  if (opts.fen && typeof opts.evalCp === 'number' && studentMateIn == null) {
    try {
      const v = verdictWithReasons({ fen: opts.fen, evalCp: opts.evalCp, mate: null, lines: opts.line && opts.line.length ? [{ moves: opts.line }] : null, student: sc, lastMove: null, said: SAID_MATERIAL });
      if (v) {
        parts.push(v.text);
        reasonSquares.push(...v.squares);
        reasonKinds = new Set(v.reasons.map((r) => r.kind));
      }
    } catch { /* the reasons are a bonus, never a blocker */ }
  }

  // WHAT CANNOT WAIT LEADS THE WHY (one board read, 2026-10-08): with …d2
  // hitting a rook and a bishop, "blockade the passed pawn" was the advice
  // while the pawn could simply be taken. The urgency read speaks first; the
  // tactics package and the positional read follow it.
  const urgent = opts.fen ? urgencyLead(readBoardUrgency(opts.fen, studentColor, opts.bestUci)) : null;
  if (urgent) parts.push(urgent);

  // Add the single most relevant computed fact so the assessment names a WHY.
  // A tactic about OTHER squares still speaks after the urgent step (a pin on
  // g4-f3-d1 is not the d4 pawn the student must take); one about the same
  // squares, or a hanging/threat line, would restate it.
  const urgentSq = new Set(urgent?.match(/\b[a-h][1-8]\b/g) ?? []);
  const separate = (d: string): boolean => !(d.match(/\b[a-h][1-8]\b/g) ?? []).some((q) => urgentSq.has(q));
  if (tactics) {
    if (tactics.boardFacts?.mateInOne) {
      parts.push(`There is checkmate in one on the board: ${tactics.boardFacts.mateInOne}.`);
    } else if (tactics.immediate[0]?.description && separate(tactics.immediate[0].description)) {
      parts.push(`${seatedSentence(tactics.immediate[0].description, tactics.fen, sc)}.`);
    } else if (!urgent) {
      // Verified against the package's OWN fen — unconditional, no parameter to
      // forget (see `TacticsLiveContext.fen`). This catches a claim the
      // package's own board does not bear out; STALENESS (a package about
      // another board) is refused upstream at the grounding gate, because a
      // stale package passes this check by construction.
      const myHang = tactics.hanging.find((h) => h.color === sc && pieceIsOn(tactics.fen, h.square, h.piece, h.color));
      if (myHang) parts.push(ownHangingLine(REVIEW_PIECE_NAME[myHang.piece] ?? myHang.piece, myHang.square));
      else if (tactics.threats[0]?.spoken) parts.push(`Watch out — ${tactics.threats[0].spoken}.`);
    }
  }

  // THEIR TARGET, FIRST (WO-DANYA-READS-01 #3): the pawn of theirs no pawn
  // can guard that the engine's best move goes after — named before any
  // weakness of the student's own, with the count of attackers and guards.
  const keySquaresEarly: string[] = [];
  if (opts.fen && !urgent) {
    try {
      const t = standingTarget(opts.fen, sc, studentEvalCp, opts.bestUci);
      if (t) {
        parts.push(targetLine(t, opts.fen, 'your'));
        keySquaresEarly.push(...targetSquares(t));
      }
      // THE BREAK THAT IS DUE: the engine's best move is a pawn break, said
      // with what it strikes and opens.
      const due = breakDueNow(opts.fen, sc, opts.bestUci);
      if (due) {
        parts.push(due.text);
        keySquaresEarly.push(...due.squares);
      }
    } catch { /* the target read is a bonus, never a blocker */ }
  }

  // WHY THE TEMPTING MOVE FAILS (WO-DANYA-READS-01 group 4; his "Ng5+ is
  // tempting, but after …Kg7 and …Rg3 Black parries the threats"): the move a
  // player at this level is drawn to, measured against the engine's best and
  // refuted by its own line — the one reason walker and the one wording the
  // move ruled out after it is played speaks. Said for the student's own turn
  // only: on theirs it would be a move of the opponent's not yet played.
  if (opts.fen && opts.tempting) {
    try {
      const mine = new Chess(opts.fen).turn() === sc;
      const t = mine ? readBoard('temptingNow', { fen: opts.fen, student: sc, rating: opts.tempting.rating, reads: opts.tempting.reads, priorMove: null }) : null;
      if (t && separate(t.text)) parts.push(t.text);
    } catch { /* the temptation is a bonus, never a blocker */ }
  }
  // THE TRY THAT SURVIVES the failed ones, with what makes it the answer
  // (WO-PICTURE-01 P3: "so the rook lift").
  if (picture) {
    try {
      const p = readBoard('picturePlan', picture);
      if (p && separate(p.text)) parts.push(p.text);
    } catch { /* the plan is a bonus, never a blocker */ }
  }

  // THE PLAN, ON DEMAND (David 2026-09-13: "Play with coach needs to on demand
  // when asked through the text field"). An assessment answers "how do I stand"
  // with the eval + the sharp fact above; a student who asks it on the play
  // board also wants the READ — king safety, a bad piece, an outpost, a lever,
  // both sides' plans. `readPosition` computes exactly that, board-true and
  // ranked, for BOTH sides ("even for the opponent's pieces"). Append the top
  // couple so the on-demand read teaches, not just scores. Never auto-narrated —
  // this assembler only runs when the student asked (isPositionAssessmentQuestion).
  // Key squares the read NAMED, carried out structurally so the caller can
  // lead the eye with `[BOARD: highlight:sq:yellow]` — coupled from each
  // observation's OWN declared `squares`, never scraped from the prose (G0).
  const keySquares: string[] = [...new Set([...keySquaresEarly, ...reasonSquares])];
  // THE KINGS (WO-DANYA-READS-01 group 1): the pieces aimed at each king
  // against its defenders and the ones too far to help, a back rank one
  // piece holds, a loaded discovered check — the student's own king first.
  if (opts.fen) {
    try {
      const cp = typeof studentMateIn === 'number' && studentMateIn !== 0 ? (studentMateIn > 0 ? 10000 : -10000) : studentEvalCp;
      for (const r of kingReadsOn(opts.fen, sc, cp)) {
        parts.push(r.text);
        for (const q of r.squares) if (/^[a-h][1-8]$/.test(q) && !keySquares.includes(q)) keySquares.push(q);
      }
    } catch { /* the king read is a bonus, never a blocker */ }
  }
  // THE HIDDEN SACRIFICE (WO-DANYA-READS-01 group 8): the engine's best line
  // gives material up — by the other king (`kingSacrifice`, what it opens) or
  // anywhere else (`deepCombination`) — and the forced follow-up wins it back
  // with interest, or mates. Either seat: the side to move's line.
  if (opts.fen && opts.line) {
    try {
      const whiteMate = typeof opts.mateIn === 'number' && opts.mateIn !== 0 ? opts.mateIn : null;
      const whiteCp = whiteMate === null && typeof opts.evalCp === 'number' ? opts.evalCp : null;
      const combo = combinationReadOn(opts.fen, sc, opts.line, whiteCp, whiteMate);
      if (combo) {
        parts.push(combo.text);
        for (const q of combo.squares) if (/^[a-h][1-8]$/.test(q) && !keySquares.includes(q)) keySquares.push(q);
      }
    } catch { /* the combination read is a bonus, never a blocker */ }
  }
  // ENDGAME TECHNIQUE, standing (WO-DANYA-READS-01 #5) — the same computers
  // the move thought speaks when a move makes them, read here for the board
  // as it is: the named ending and its steps, the opposition and what it
  // forces, the zugzwang (the bounded count in a pawn ending), the pawn race
  // counted, and the piece a promotion should make. The ending's facts come
  // before the general read: in an ending they are the reason.
  if (opts.fen) {
    const fen = opts.fen;
    const whiteCp = typeof opts.mateIn === 'number' && opts.mateIn !== 0 ? (opts.mateIn > 0 ? 100000 : -100000) : typeof opts.evalCp === 'number' ? opts.evalCp : null;
    const add = (text: string | null, squares: readonly string[]): void => {
      if (!text) return;
      parts.push(text);
      for (const sq of squares) if (/^[a-h][1-8]$/.test(sq) && !keySquares.includes(sq)) keySquares.push(sq);
    };
    try {
      const e = theoreticalEndingOn(fen, whiteCp);
      if (e) add(theoreticalEndingLine(e, sc, true), e.squares);
    } catch { /* a bonus, never a blocker */ }
    try {
      const o = readOpposition(fen);
      if (o) add(oppositionLine(o, sc, 'now', whiteCp), oppositionSquares(o));
    } catch { /* a bonus, never a blocker */ }
    try {
      const z = zugzwangOn(fen, null);
      if (z) add(zugzwangSyncLine(z, sc, false), []);
    } catch { /* a bonus, never a blocker */ }
    try {
      const r = raceCountOn(fen);
      if (r) add(raceCountLine(r, sc), raceCountSquares(r));
    } catch { /* a bonus, never a blocker */ }
    try {
      for (const pc of promotionChoicesOn(fen, opts.bestUci, null)) add(promotionChoiceLine(pc, sc, false), [pc.from, pc.to]);
    } catch { /* a bonus, never a blocker */ }
    // THE KEY DEFENDER, standing (WO-DANYA-READS-01 #6): the piece of theirs
    // doing a job alone, when the engine's best line trades it off — the same
    // computer the move thought speaks when a move does it.
    try {
      if (opts.line && opts.line.length > 0 && whiteCp !== null) {
        const plan = readBoard('keyDefenderNow', { fen, student: sc, line: { rank: 1, evaluation: whiteCp, mate: typeof opts.mateIn === 'number' && opts.mateIn !== 0 ? opts.mateIn : null, moves: [...opts.line] } });
        if (plan) add(plan.text, plan.squares);
      }
    } catch { /* a bonus, never a blocker */ }
  }
  // The passers the read already spoke — its sentence says a passer's blockade
  // itself (`passerTrumpSentence`), so the blockade read below skips them.
  const passersRead = new Set<string>();
  if (opts.fen) {
    try {
      const already = parts.join(' ').toLowerCase();
      const reads: string[] = [];
      for (const o of readBoardAll('positionRead', { fen: opts.fen, student: sc })) {
        // Skip an observation the eval/tactic line already covered (a shared
        // square token or subject) — a light guard, this is not the voice
        // package's cross-lane dedupe, just "don't say the same thing twice".
        const naming = o.text.toLowerCase().match(/[a-h][1-8]/)?.[0];
        if (naming && already.includes(naming)) continue;
        reads.push(o.text);
        if (positionReadKind(o) === 'passer') for (const sq of o.squares) passersRead.add(sq);
        for (const sq of o.squares) {
          if (/^[a-h][1-8]$/.test(sq) && !keySquares.includes(sq)) keySquares.push(sq);
        }
        if (reads.length >= 2) break;
      }
      if (reads.length > 0) parts.push(...reads);
    } catch { /* the read is a bonus, never a blocker */ }
  }
  // THE STRUCTURE JUDGEMENTS (batch 6), on demand — the key pawn, the second
  // weakness, the masked hole, the wall in front of their bishop: the same
  // computers Learn and Review speak, read from the student's seat.
  if (opts.fen) {
    try {
      for (const r of readBoardAll('structureBoard', { fen: opts.fen, student: sc })) {
        parts.push(r.text);
        for (const sq of r.squares) if (/^[a-h][1-8]$/.test(sq) && !keySquares.includes(sq)) keySquares.push(sq);
      }
    } catch { /* the structure read is a bonus, never a blocker */ }
  }
  // KNIGHT AGAINST BISHOP, standing — the same computer the move thought
  // speaks when a move makes the matchup, read here for the board as it is.
  if (opts.fen) {
    try {
      const mm = minorMatchupOn(opts.fen);
      // Said once: the verdict's reasons already named the matchup.
      if (mm && !reasonKinds.has('minor')) {
        parts.push(minorMatchupLine(mm, sc, opts.fen));
        for (const sq of [mm.knight.square, mm.bishop.square]) if (!keySquares.includes(sq)) keySquares.push(sq);
      }
    } catch { /* the matchup read is a bonus, never a blocker */ }
  }
  // BLOCKADES, standing — the one blockade read (`findBlockades`) the move
  // thought speaks when a move sets one, read here for the board as it is:
  // a piece parked in front of a passed or isolated pawn, both seats.
  if (opts.fen) {
    try {
      for (const holder of [sc, sc === 'w' ? 'b' : 'w'] as const) {
        const mine = holder === sc;
        for (const b of findBlockades(opts.fen, holder)) {
          if (b.passed && passersRead.has(b.pawn)) continue;
          const kind = b.passed ? 'passed pawn' : 'isolated pawn';
          parts.push(`${mine ? 'Your' : 'Their'} ${MOVER_WORD[b.piece]} on ${b.blocker} blockades ${mine ? 'their' : 'your'} ${kind} on ${b.pawn}: the pawn cannot move forward while the ${MOVER_WORD[b.piece]} sits there.`);
          for (const sq of [b.blocker, b.pawn]) if (!keySquares.includes(sq)) keySquares.push(sq);
        }
      }
    } catch { /* the blockade read is a bonus, never a blocker */ }
  }

  if (parts.length === 0) return null;
  const sources = tactics ? ['engine:stockfish', 'board:chess.js'] : ['engine:stockfish'];
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources,
    ...(keySquares.length > 0 ? { keySquares } : {}) };
}

/**
 * assembleAttackAssessment — the GROUNDED answer to "do I have an attack lined
 * up?" / "is my kingside attack good?" (David 2026-09-06: "if an attack on the
 * king side is good. Or if I have a valid attack lined up"). Counts the
 * student's pieces bearing on the ENEMY king zone against the pieces defending
 * it — the literal "count attackers against defenders" device (principles.ts) —
 * plus the enemy king's shelter/centre exposure. Everything chess.js-computed
 * (G0); the LLM only phrases the counts. Pinned pieces are only counted toward
 * squares on their pin ray (a piece pinned to its own king can't join the attack
 * elsewhere). Returns null on an unparseable FEN.
 */
export function assembleAttackAssessment(fen: string, studentColor: 'white' | 'black'): GroundedAnswer | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';

  const count = countKingAttack(c, me);
  if (!count) return null;
  const ek = count.king as Square;
  const attackers = count.attackers.size;
  const defenders = count.defenders.size;
  const defWord = `${defenders} defender${defenders === 1 ? '' : 's'}`;
  const atkWord = `${attackers} piece${attackers === 1 ? '' : 's'}`;

  let verdict: string;
  if (attackers === 0) {
    verdict = `No attack lined up right now — none of your pieces bear on their king yet. Build one up before you go for it.`;
  } else if (attackers >= 3 && attackers > defenders) {
    verdict = `You have a real attack: ${atkWord} bearing on their king against ${defWord}. The attackers outnumber the defenders — press it.`;
  } else if (attackers >= 2 && attackers >= defenders) {
    verdict = `The makings of an attack — ${atkWord} aimed at their king, ${defWord} back. It's close. Bring one more attacker over before you commit material.`;
  } else {
    verdict = `Not a real attack yet — ${atkWord} against ${defWord}. Their king has enough cover, so improve your pieces first rather than throwing them forward.`;
  }

  const parts = [verdict];
  // The enemy king's own exposure — a broken castled shelter, or still uncastled
  // in the centre — is the other half of "is the attack worth it".
  const cracked = readBoard('shelterCracked', { fen, student: me });
  const ekFile = ek.charCodeAt(0) - 97;
  const ekRank = Number(ek[1]);
  const uncastledCentre = ekFile >= 2 && ekFile <= 5 && (ekRank === (them === 'w' ? 1 : 8) || ekRank === (them === 'w' ? 2 : 7));
  if (cracked) {
    parts.push(cracked.text);
  } else if (uncastledCentre) {
    parts.push(`Their king is still in the centre on ${ek} — a real target if you can open lines.`);
  }

  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
}

/**
 * assembleSettingsAnswer — the DATA half of settings (F17): "is voice on?",
 * "what's my narration level?", "what are my settings?". Reads the user's
 * CURRENT preferences (passed in by the caller so this stays a pure leaf) and
 * voices them. The mutate half ("turn voice on") is a separate action. Returns
 * null when there's nothing to report.
 */
export function assembleSettingsAnswer(opts: {
  voiceOn?: boolean | null;
  narration?: 'silent' | 'brief' | 'full' | null;
  showHints?: boolean | null;
  cloudEnabled?: boolean | null;
  personality?: string | null;
}): GroundedAnswer | null {
  const parts: string[] = [];
  if (typeof opts.voiceOn === 'boolean') parts.push(`Voice narration is ${opts.voiceOn ? 'on' : 'off'}.`);
  if (opts.narration) {
    const desc =
      opts.narration === 'silent' ? 'silent — no spoken narration'
      : opts.narration === 'brief' ? 'brief — short, capped narration'
      : 'full — complete narration';
    parts.push(`Your narration level is ${desc}.`);
  }
  if (typeof opts.showHints === 'boolean') parts.push(`Hints are ${opts.showHints ? 'on' : 'off'}.`);
  if (typeof opts.cloudEnabled === 'boolean' && !opts.cloudEnabled) {
    parts.push('The premium voice is off, so narration uses the device voice.');
  }
  if (opts.personality && opts.personality !== 'default') parts.push(`Coach personality is set to ${opts.personality}.`);
  if (parts.length === 0) return null;
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['app:settings'] };
}

/**
 * assembleAppHelpAnswer — "what does the Tactics tab do?", "how does the
 * Calculation trainer work?", "what's the Training Plan for?" (F15 app-help).
 * The fact source is `APP_ROUTES_MANIFEST` (hand-maintained truth about every
 * navigable surface — title + editorial description). The caller resolves WHICH
 * route the question names (matchRouteByTopic) and hands the entry in, so this
 * stays a pure leaf. The LLM decides nothing — it voices the app's own copy.
 * Returns null when the entry has no description to voice.
 */
export function assembleAppHelpAnswer(opts: {
  title: string;
  description: string;
}): GroundedAnswer | null {
  const title = opts.title?.trim();
  const description = opts.description?.trim();
  if (!title || !description) return null;
  return { facts: `${title}: ${description}`, bestMoveSan: null, bestMoveFromTo: null, sources: ['app:routes'] };
}

/**
 * assembleCapabilitiesOverview — the grounded answer to a GENERAL "what can you
 * help with / what do you do?" (David 2026-09-01). The caller hands in the
 * headline capabilities (a curated subset of APP_ROUTES_MANIFEST), so this is a
 * pure leaf that invents nothing — the coach names the app's REAL features, not
 * a free-LLM guess about what it might do. Returns null with no entries. G0.
 */
export function assembleCapabilitiesOverview(
  entries: ReadonlyArray<{ title: string; blurb: string }>,
): GroundedAnswer | null {
  // No ceiling (G4.5): the CALLER curates the headline set. A second silent
  // slice here would drop a capability the moment a seventh one is added.
  const clean = entries.filter((e) => e.title?.trim() && e.blurb?.trim());
  if (clean.length === 0) return null;
  const lines = clean.map((e) => `${e.title} — ${e.blurb.trim()}`);
  const facts =
    `Here's what the coach does with you. ${sentenceEach(lines)} ` +
    `Ask anything — where you're going wrong, what to work on, whether a move is sound, how to play an opening or an endgame — and the answer comes from your games and the engine.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['app:routes'] };
}

/**
 * assembleTeachingAnswer — "how do you teach the X?", "how does the app teach
 * this opening?", "how do the lessons work?" (F11 pedagogy). The fact source is
 * the app's OWN teaching structure: the WLPP grammar (Watch/Learn/Practice/Play)
 * plus, when a curated `LessonScript` exists for the opening, its real shape
 * (minutes, beat count, the authored short-register idea cues) and any supporting
 * plans/traps/quiz. The LLM decides nothing — this describes how we actually
 * teach, grounded in the lesson data. When no specific lesson resolves, it still
 * describes the general WLPP method (a true description of the app). Returns null
 * only when there is nothing to say. `lesson` is passed in by the caller so this
 * module stays a pure leaf (no data-layer import).
 */
export function assembleTeachingAnswer(opts: {
  openingName?: string | null;
  lesson: LessonScript | null;
  extras?: { plans?: number; traps?: number; quiz?: boolean };
}): GroundedAnswer | null {
  const { lesson } = opts;
  const name = opts.openingName?.trim() || null;
  const parts: string[] = [];

  // The WLPP method is how EVERY opening is taught — always true, always safe.
  const wlpp =
    'It runs through four rungs — Watch, Learn, Practice, Play. You watch the ' +
    'line played move by move with narration, then play each move yourself as the voice ' +
    'cues it, then play it again silently with a hint if you need one, then a full ' +
    'game locked to the line so you own it.';

  if (lesson && lesson.beats.length > 0) {
    parts.push(name ? `Here's how we teach the ${name}.` : "Here's how the opening lessons work.");
    parts.push(wlpp);
    parts.push(
      `The ${name ?? 'lesson'} lesson runs about ${lesson.minutes} minute${lesson.minutes === 1 ? '' : 's'} ` +
      `across ${lesson.beats.length} key position${lesson.beats.length === 1 ? '' : 's'}.`,
    );
    const cues = lesson.beats
      .map((b) => b.sayShort)
      .filter((s): s is string => !!s && s.trim().length > 0);
    if (cues.length > 0) parts.push(`The ideas you'll drill: ${sentenceEach(cues)}`);
    const extras: string[] = [];
    if (opts.extras?.plans) extras.push(`${opts.extras.plans} middlegame plan${opts.extras.plans === 1 ? '' : 's'}`);
    if (opts.extras?.traps) extras.push(`${opts.extras.traps} trap${opts.extras.traps === 1 ? '' : 's'} to spring or sidestep`);
    if (opts.extras?.quiz) extras.push('checkpoint quizzes');
    if (extras.length > 0) parts.push(`It also carries ${extras.join(', ')}.`);
    const sources = lesson.sources && lesson.sources.length > 0 ? lesson.sources : ['app:lesson'];
    return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources };
  }

  // No curated lesson for this opening — describe the general method (true for
  // every opening), naming the opening if we have it.
  parts.push(
    name
      ? `We teach the ${name} the same way we teach every opening.`
      : 'Here\'s how the opening lessons work.',
  );
  parts.push(wlpp);
  parts.push('Every move is led by arrows and highlights so your eye lands where the idea is, and the coach can lock a real game to the exact line so you practice it, not a lookalike.');
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['app:lesson-method'] };
}

/** chess.js piece letter → the singular word a student says. Deliberately NOT
 *  the plural `PIECE_WORD` further down this file: that one counts material
 *  ("2 knights"), this one names one move's mover. */
const MOVER_WORD: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

/**
 * Assemble the grounded facts for a move / best-move / eval question.
 * Returns null when there's no engine move to ground on (caller falls back
 * to the existing path — this never fabricates).
 */
export function assembleMoveEvalAnswer(opts: {
  fen: string;
  /** Engine best move in UCI (e.g. `g1f3`) — from Stockfish PV[0]. */
  bestMoveUci: string | null;
  /** The previous move's capture, when the caller has the game. */
  prevCapture?: PrevCaptureContext | null;
  evalCp?: number | null;
  mateIn?: number | null;
  /** Whose game this is. When the position is NOT the student's to move, the
   *  engine's best move belongs to the OPPONENT and must be named as theirs.
   *
   *  Without this the phase report told David, playing White, "The best move
   *  is Qb6" on a Black-to-move board — and the coach played exactly that
   *  twenty-one seconds later. Every "best move" in that report was advice for
   *  his opponent, read to him as his own. He described it as the hints being
   *  bad moves; they were good moves for the wrong player. */
  studentColor: 'white' | 'black' | null;
  /** THE PIECE THE STUDENT ASKED ABOUT, when they restricted the question.
   *
   *  🔒 ANSWER THE QUESTION THAT WAS ASKED (David 2026-08-11: "the coach could
   *  not answer my questions when asked"). From his game, via PostHog: he asked
   *  "Which pawn should I push?" and was told "The best move is O-O. White is
   *  clearly better." Castling is not a pawn. The classifier matched
   *  "should i … push", routed it to the best-move lane, and the lane — which
   *  never sees the question, only the engine — answered a different question
   *  confidently.
   *
   *  The honest repair is not to suppress the best move: it is still the true
   *  answer to "what should I play". It is to SAY that it isn't the thing they
   *  asked about, so the student can tell an answer from a non-answer. */
  askedPiece?: 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king' | null;
  /** The engine's line from `fen` (SAN, starting with the best move). When it
   *  PROVES a mate or a gain within the horizon a listener can follow, the
   *  answer says it and hands the same moves to the board (hard walk
   *  2026-10-10: "calculate the main line" got the move and no line). */
  pvSan?: readonly string[] | null;
  /** THE reason for the best move (`decisiveReason`, kind 'the'), said in
   *  place of a re-derived one. */
  theReason?: string | null;
  /** A move the reason computer finds about as good (a close call): the
   *  answer names both rather than crowning one (escalating walk 2026-10-17:
   *  "the best move is Qd3", then "exf5 is about as good"). */
  closeAlt?: string | null;
  /** REQUIRED: the move that led to `fen` and the board before it, or null
   *  where the caller has none — a line that opens by taking back on its
   *  square is counted as the trade it finishes (`moverLineProof`). */
  priorMove: { fenBefore: string; san: string } | null;
}): GroundedAnswer | null {
  const { fen, bestMoveUci } = opts;
  if (!bestMoveUci || bestMoveUci.length < 4) return null;

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const mover: 'white' | 'black' = chess.turn() === 'w' ? 'white' : 'black';

  // SAN + from/to from the UCI — chess.js is the truth, not the LLM.
  let bestMoveSan: string | null = null;
  let fromTo: { from: string; to: string } | null = null;
  let bestMovePiece: string | null = null;
  try {
    const probe = new Chess(fen);
    const from = bestMoveUci.slice(0, 2);
    const to = bestMoveUci.slice(2, 4);
    const promotion = bestMoveUci.length > 4 ? bestMoveUci[4] : undefined;
    const mv = probe.move({ from, to, promotion });
    if (mv) {
      bestMoveSan = mv.san;
      fromTo = { from, to };
      bestMovePiece = MOVER_WORD[mv.piece] ?? null;
    }
  } catch {
    return null; // illegal best move → don't ground (never fabricate)
  }
  if (!bestMoveSan) return null;

  // The GROUNDED reason it's strong — no LLM. (playedSan null: we're not
  // contrasting a played move here, just stating what the best move achieves.)
  const why = explainBestMoveGrounded(fen, null, bestMoveUci, mover, opts.prevCapture ?? null, null,
    opts.studentColor && opts.studentColor !== mover ? 'other-side' : 'mover');
  const evalText = evalPhrase(opts.evalCp, opts.mateIn, mover, opts.studentColor ?? null);

  const theirMove = Boolean(opts.studentColor) && opts.studentColor !== mover;
  // The student named a piece and the engine's answer is a different one. Say
  // so BEFORE naming the move — chess.js supplied the piece, so this is a fact
  // about the board, not a hedge.
  const wrongPiece = Boolean(opts.askedPiece) && Boolean(bestMovePiece)
    && opts.askedPiece !== bestMovePiece;
  const parts: string[] = [
    theirMove
      ? `Their strongest reply is ${bestMoveSan}.`
      : wrongPiece
        ? `No ${opts.askedPiece} move is the answer here — the strongest is ${bestMoveSan}.`
        : opts.closeAlt && opts.closeAlt !== bestMoveSan
          ? `${bestMoveSan} and ${opts.closeAlt} are about equally good here.`
          : `The best move is ${bestMoveSan}.`,
  ];
  // A MOVE THAT STARTS A FORCED MATE IS BEST FOR THAT REASON (hard walk
  // 2026-10-10: "Ng5 lands on the g5 outpost … there is a forced mate in 3").
  // The mate is the why; a square beside it teaches nothing. One-move mates
  // keep their own reason (the SAN already says mate).
  const startsMate = typeof opts.mateIn === 'number' && opts.mateIn > 1;
  // THE STUDENT'S OWN BEST MOVE reads the one why-best computer, so this
  // answer, Learn's weighing and the Why button give the same reason.
  const ownReason = theirMove || opts.theReason ? null : bestMoveReason(fen, bestMoveSan, mover === 'white' ? 'w' : 'b', {
    mateIn: typeof opts.mateIn === 'number' ? opts.mateIn : null,
    prevCapture: opts.prevCapture ?? null,
  });
  // THE reason (the one reason computer), when one accounts for the move's
  // edge over the rest — said as computed, never re-derived here.
  if (opts.theReason) parts.push(opts.theReason);
  else if (ownReason) parts.push(`It ${ownReason}.`);
  else if (why) parts.push(why);
  else {
    // WHAT IT IS FOR, from the engine's own line — the one purpose computer
    // every surface speaks (`movePurpose`) — before the geometry floor.
    const pvLine = (() => {
      if (!opts.pvSan?.length || opts.pvSan[0] !== bestMoveSan) return null;
      const moves: string[] = [];
      try { const c = new Chess(fen); for (const x of opts.pvSan) { const m = c.move(x); moves.push(`${m.from}${m.to}${m.promotion ?? ''}`); } } catch { /* the playable prefix */ }
      return moves.length >= 2 ? { rank: 1, evaluation: opts.evalCp ?? 0, moves, mate: null } : null;
    })();
    const purpose = pvLine ? purposeFromLine(fen, bestMoveSan, [pvLine], theirMove ? 'opponent' : 'student') : null;
    const fallback = purpose?.text ?? bestMoveFallbackReason(fen, bestMoveSan, mover);
    if (fallback) parts.push(fallback);
  }
  if (evalText && !startsMate) parts.push(`${openSentence(evalText)}.`);

  // THE LINE, PLAYED OUT — only where it proves something (the proof rule: an
  // engine line is said when it ends in mate or a counted gain, never as a
  // bare move list), and only for the student's own move.
  let lines: GroundedAnswer['lines'];
  if (!theirMove && opts.pvSan?.length && opts.pvSan[0] === bestMoveSan) {
    const uci: string[] = [];
    try {
      const c = new Chess(fen);
      for (const san of opts.pvSan) { const m = c.move(san); uci.push(`${m.from}${m.to}${m.promotion ?? ''}`); }
    } catch { /* the playable prefix is what we have */ }
    const proof = moverLineProof(fen, uci, mover === 'white' ? 'w' : 'b', opts.priorMove);
    const sans = proof?.line?.sans ?? [];
    if (proof && sans.length >= 3) {
      if (!opts.theReason) parts.push(`${openSentence(proof.full)}.`);
      const w = walkableLine(fen, sans, sans[0]);
      if (w) lines = [w];
    } else if (opts.pvSan.length >= 3) {
      // A QUIET MAIN LINE GOES ON THE BOARD, NOT INTO THE VOICE (hard walk
      // 2026-10-10, Kd3: "calculate the main line" got no line, so "show me"
      // and "explain that" had nothing). An engine line that proves nothing is
      // never recited as fact (the proof rule's truth guard); it is still the
      // line the student asked for, so the board carries it.
      const w = walkableLine(fen, opts.pvSan, opts.pvSan[0]);
      if (w) {
        lines = [w];
        parts.push("The engine's main line is on the board — play it out.");
      }
    }
  }

  const sources = ['engine:stockfish', 'board:chess.js'];

  return {
    facts: parts.join(' '),
    bestMoveSan,
    bestMoveFromTo: fromTo,
    sources,
    ...(lines ? { lines } : {}),
  };
}

/** The material a move OFFERS on its landing square — SEE says the enemy can win
 *  the moved piece there for ≥2 points, i.e. it's a sacrifice. Returns the point
 *  value offered, or null when the move loses nothing (not a sac). Pure chess.js
 *  + SEE (`seeGain` > 0 = the enemy wins material by capturing on that square). */
interface SacrificeOffer {
  /** The points the opponent nets on the landing square, after what the move took. */
  net: number;
  /** The pieces that change hands, said from the mover's seat ("a bishop for a
   *  pawn"), read off the capture sequence — never a point total said as pawns
   *  (hard-chat audit 2026-11-08: "Bd5+ is sound — you give up two pawns" for a
   *  bishop given and a pawn taken back). */
  give: string;
}

function sacrificeOffer(fen: string, candSan: string, minGain = 2): SacrificeOffer | null {
  try {
    const c = new Chess(fen);
    const mv = c.move(candSan);
    if (!mv) return null;
    const gain = legalSeeGain(c.fen(), mv.to); // opponent to move — their legal winning capture
    // NET of what the move took (escalating walk 2026-10-17: Qxg4 taking a
    // queen, Nxg4 taking one back, was called "sound — you give up 9 points").
    // A capture recaptured is a trade, not an offer.
    const taken = mv.captured ? PIECE_POINTS[mv.captured] : 0;
    const net = gain - taken;
    if (net < minGain) return null;
    return { net, give: offerWords(c.fen(), mv.to, gain, mv.captured ?? null) ?? countWords(net) };
  } catch {
    return null;
  }
}

const PIECE_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const;

/** The pieces the offer gives and takes back, from the mover's seat: the
 *  shortest run of the capture sequence on `square` that nets the opponent the
 *  exchange's `gain` (where the exchange stops), plus what the move itself
 *  took. Null when no run lands on that gain (the count is said instead). */
function offerWords(fenAfter: string, square: Square, gain: number, movedTook: PieceSymbol | null): string | null {
  const seq = seeSequence(fenAfter, square);
  const board = new Chess(fenAfter);
  const gave: PieceSymbol[] = []; const took: PieceSymbol[] = movedTook ? [movedTook] : [];
  let theirNet = 0;
  for (let i = 0; i < seq.length; i += 1) {
    const m = board.move(seq[i]);
    if (!m?.captured) return null;
    const v = PIECE_POINTS[m.captured];
    if (i % 2 === 0) { gave.push(m.captured); theirNet += v; } else { took.push(m.captured); theirNet -= v; }
    if (theirNet === gain) return netPieceWords(gave, took);
  }
  return null;
}

/**
 * assembleCandidateMoveAnswer — the GROUNDED answer to "is <move> ok / can I
 * play <move> / what about <move>" (David 2026-07-10: "Coach needs to evaluate
 * the OTHER moves against database and stockfish" — not deflect to "the best
 * move is X"). Everything is computed (chess.js legality + Stockfish eval + DB
 * frequency); the LLM only phrases it via voiceFacts. Returns null only when
 * the candidate SAN is unparseable AND we have nothing honest to say.
 *
 * Sign convention: `bestEvalCp` and `candidateEvalCp` are BOTH from the MOVER's
 * point of view (positive = good for the side to move). The runtime negates the
 * post-candidate opponent-POV eval before passing it in, so `cpLoss =
 * bestEvalCp - candidateEvalCp` is a non-negative "how much worse than best".
 */
export function assembleCandidateMoveAnswer(opts: {
  fen: string;
  /** The move the student named, in SAN (e.g. "Qf3"). */
  candidateSan: string;
  /** THE reason the engine's move beats the rest (`decisiveReason`, from the
   *  student's seat), when one accounts for the gap. Said in place of a
   *  guessed "it would …" for the better move. */
  betterReason?: string | null;
  /** Engine best move in UCI — from Stockfish PV[0]. */
  bestMoveUci: string | null;
  /** Mover-POV eval of the position (value of best play). */
  bestEvalCp?: number | null;
  /** Mover-POV value of the candidate (post-move eval, already negated to
   *  mover POV by the runtime). */
  candidateEvalCp?: number | null;
  /** Mover-POV mate distance after the candidate (negative = candidate gets
   *  mated). */
  candidateMateIn?: number | null;
  /** % of master games that play the candidate here, when the explorer has it. */
  masterFreqPct?: number | null;
  /** Best play AFTER the candidate (UCI, from the position after it). REQUIRED:
   *  "what happens if I play X" is a question about the line, and an answer
   *  without it said "d1=Q+ is the best move. It gives check." about a queen
   *  sacrifice that mates next move (question walk 2026-09-27). Pass [] when
   *  no engine line exists. */
  candidateLineUci: readonly string[];
  /** Did the search behind `candidateEvalCp` SETTLE (`searchUntilStable`)?
   *  REQUIRED: a verdict off a search that was still changing its mind is said
   *  as a first read, never as fact — above all on a sacrifice, where the
   *  truth hides deepest. `null` = no search ran (no eval to hedge). */
  candidateSettled: boolean | null;
  /** The student's seat — REQUIRED so the eval is said as "you"/"they", never a
   *  colour to the player of that colour (question walk 2026-09-27). */
  studentColor: 'white' | 'black' | null;
  /** The ONE error computer (`errorCallFor`), bound by the caller to this
   *  board, asked with the grade this answer computes — so "is Nf3 good?"
   *  says why it fails the way every surface does. */
  errorCall?: (band: 'inaccuracy' | 'mistake' | 'blunder', cpLoss: number) => { sentence: string; line: WalkableLine | null } | null;
}): GroundedAnswer | null {
  const { fen, candidateSan } = opts;
  const hedge = opts.candidateSettled === false
    ? "Take that line as a first read, not a final word."
    : null;
  const raw = (candidateSan ?? '').trim();
  if (!raw) return null;

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const mover: 'white' | 'black' = chess.turn() === 'w' ? 'white' : 'black';

  // Legality is chess.js truth. An illegal proposal gets an honest answer, not
  // a fabricated evaluation (empty > invented).
  let candNorm: string | null = null;
  try {
    const probe = new Chess(fen);
    const mv = probe.move(raw);
    candNorm = mv ? mv.san : null;
  } catch {
    candNorm = null;
  }
  if (!candNorm) {
    return {
      facts: (() => {
        const dest = raw.match(/([a-h][1-8])(?=[^a-h1-8]*$)/)?.[1];
        const letter = /^[KQRBN]/.test(raw) ? raw[0].toLowerCase() as 'k' | 'q' | 'r' | 'b' | 'n' : 'p';
        const why = dest ? whyNotLegal(fen, dest, mover, letter) : null;
        return why ? `${raw} isn't legal here. ${why}` : `${raw} isn't a legal move in this position.`;
      })(),
      bestMoveSan: null,
      bestMoveFromTo: null,
      sources: ['board:chess.js'],
    };
  }

  // Best move SAN + from/to from the UCI (chess.js is the truth).
  let bestSan: string | null = null;
  let bestFromTo: { from: string; to: string } | null = null;
  if (opts.bestMoveUci && opts.bestMoveUci.length >= 4) {
    try {
      const probe = new Chess(fen);
      const from = opts.bestMoveUci.slice(0, 2);
      const to = opts.bestMoveUci.slice(2, 4);
      const promotion = opts.bestMoveUci.length > 4 ? opts.bestMoveUci[4] : undefined;
      const mv = probe.move({ from, to, promotion });
      if (mv) {
        bestSan = mv.san;
        bestFromTo = { from, to };
      }
    } catch {
      bestSan = null;
    }
  }

  const sources = ['engine:stockfish', 'board:chess.js'];
  const geo = describeMoveGeometry(fen, candNorm, mover); // what the candidate DOES
  const freqText =
    typeof opts.masterFreqPct === 'number' && opts.masterFreqPct >= 1
      ? `Masters play it about ${Math.round(opts.masterFreqPct)}% of the time here.`
      : null;

  // THE LINE the candidate leads to — engine best play after it, in SAN, to
  // mate or six plies (a projected line's length, not a cap on facts).
  const lineSan: string[] = [];
  try {
    const c = new Chess(fen);
    c.move(candNorm);
    for (const u of opts.candidateLineUci.slice(0, 6)) {
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!mv) break;
      lineSan.push(mv.san);
      if (c.isCheckmate()) break;
    }
  } catch { /* an unreadable line is no line */ }
  const lineText = lineSan.length > 0 ? `The line: ${andList([candNorm, ...lineSan])}.` : null;
  const sacOfferEarly = sacrificeOffer(fen, candNorm);

  // Candidate IS the engine's best move → affirm it (with the grounded why) —
  // unless it GIVES material: then "is it sound" is the question, and the
  // sacrifice verdict below answers it.
  if (bestSan && candNorm === bestSan && sacOfferEarly === null) {
    const why = explainBestMoveGrounded(fen, null, opts.bestMoveUci, mover, null, null, 'mover');
    const parts = [`Yes — ${candNorm} is the best move here.`];
    if (why) parts.push(why);
    if (lineText) parts.push(lineText);
    if (freqText) parts.push(freqText);
    if (hedge) parts.push(hedge);
    return { facts: parts.join(' '), bestMoveSan: bestSan, bestMoveFromTo: bestFromTo, sources };
  }

  // Candidate mated / gets mated after it.
  if (typeof opts.candidateMateIn === 'number' && opts.candidateMateIn < 0) {
    const parts = [`${candNorm} loses — it walks into mate in ${Math.abs(opts.candidateMateIn)}.`];
    if (bestSan) parts.push(`Play ${bestSan} instead.`);
    return { facts: parts.join(' '), bestMoveSan: bestSan, bestMoveFromTo: bestFromTo, sources };
  }

  // ── IS THE SACRIFICE SOUND? (David 2026-09-06: "The coach has not been able to
  // answer if a sac has been sound.") When the named move OFFERS material — the
  // moved piece can be won on its landing square (SEE) — the honest answer is
  // sound / speculative / unsound, judged by the engine eval of best play AFTER
  // the sac (mover POV), not a bare cp-loss grade. All computed (G0).
  const sacOffer = sacOfferEarly;
  if (sacOffer !== null) {
    const stmEval = typeof opts.candidateEvalCp === 'number' ? opts.candidateEvalCp : null;
    const give = sacOffer.give;
    const after = evalPhrase(opts.candidateEvalCp, opts.candidateMateIn, mover, opts.studentColor);
    const judged: SacrificeVerdict['judged'] | null = typeof opts.candidateMateIn === 'number' && opts.candidateMateIn > 0 ? 'mates'
      : stmEval === null ? null : stmEval >= -30 ? 'sound' : stmEval >= -150 ? 'speculative' : 'unsound';
    const verdict = judged ? renderSacrificeVerdict({ cand: candNorm, give, mateIn: opts.candidateMateIn ?? null, judged, after, bestSan: bestSan ?? null }) : null;
    if (verdict) {
      const parts = [verdict];
      // Named, not "It": after "Play Bd7 instead" a bare "It gives check" was
      // heard as Bd7 giving check (question walk 2026-09-27).
      if (geo && !geo.startsWith('attacks')) parts.push(`${candNorm} ${geo}.`);
      if (lineText) parts.push(lineText);
      if (freqText) parts.push(freqText);
      if (hedge) parts.push(hedge);
      return { facts: parts.join(' '), bestMoveSan: bestSan, bestMoveFromTo: bestFromTo, sources };
    }
  }

  // Compute the cp-loss vs best (both mover-POV). Absent evals → a bounded,
  // honest verdict that still names the best alternative rather than guessing.
  const haveEvals =
    typeof opts.bestEvalCp === 'number' && typeof opts.candidateEvalCp === 'number';
  const cpLoss = haveEvals ? Math.max(0, (opts.bestEvalCp as number) - (opts.candidateEvalCp as number)) : null;

  let verdict: string;
  let errorCall: { sentence: string; line: WalkableLine | null } | null = null;
  if (cpLoss === null) {
    verdict = bestSan
      ? `${candNorm} is playable, but ${bestSan} is the engine's top choice here.`
      : `${candNorm} is a legal move here.`;
  } else if (cpLoss <= 30) {
    verdict = `${candNorm} is perfectly fine — essentially equal to the best move${bestSan ? ` ${bestSan}` : ''}.`;
  } else {
    // The ONE grader names it (accuracyService.gradeMove): the word a chat
    // answer uses is the word review and Learn use for the same cost.
    const band = gradeMove({ beforeCp: opts.bestEvalCp as number, afterCp: opts.candidateEvalCp as number, cpLoss });
    // WHY IT WOULD FAIL, FROM THE ONE ERROR COMPUTER (David 2026-10-10: "Unity!").
    errorCall = band !== null && opts.errorCall ? opts.errorCall(band, cpLoss) : null;
    verdict = errorCall
      ? `${candNorm} is ${errorCall.sentence}`
      : band === null
      // No grade means the result does not change (a decided position): say
      // that, never "slightly worse" beside a five-point gap (escalating walk
      // 2026-10-17, Rd7 next to a mate in 4).
      ? (opts.candidateEvalCp as number) >= 300
        ? `${candNorm} still wins, but ${bestSan ?? 'the engine move'} is stronger.`
        : `${candNorm} is playable, just slightly worse than ${bestSan ?? 'the best move'} — it gives up ${costWords(cpLoss)}.`
      : band === 'inaccuracy'
        ? `${candNorm} is an inaccuracy — it gives up ${costWords(cpLoss)} versus ${bestSan ?? 'the best move'}.`
        : `${candNorm} is ${withArticle(band)} — it loses ${costWords(cpLoss)}. ${openSentence(bestSan ?? 'the engine move')} is much better.`;
  }

  const parts = [verdict];
  // Name WHAT the candidate does when the geometry is concrete (not a bare
  // "attacks"), so the student hears the reason, not just the grade.
  if (geo && !geo.startsWith('attacks')) parts.push(`It ${geo}.`);
  // THE BLUNDER CHECK ON THE CANDIDATE (WO-DANYA-READS-01 group 10): their
  // checks, winning captures and double attacks once it lands — or that it
  // passes. Not beside the error computer's own account of what it allows.
  if (!errorCall) {
    const cct = candidateCct(fen, candNorm);
    if (cct) parts.push(candidateCctSentence(cct));
  }
  const evalText = evalPhrase(opts.candidateEvalCp, opts.candidateMateIn, mover, opts.studentColor);
  if (evalText && !/ still wins, /.test(verdict)) parts.push(`After it, ${evalText}.`);
  if (lineText && !errorCall) parts.push(lineText);
  // THE BETTER MOVE COMES WITH ITS REASON (2026-10-08, David: "if they ask
  // why it's best, they get the proof"). A named move that is not the best
  // used to end at "versus Na3" — the student heard the alternative and never
  // why. The same grounded reason the best-move answer gives, said once.
  if (bestSan && cpLoss !== null && cpLoss > 30 && opts.betterReason) {
    // THE reason the better move is better, from the one reason computer.
    parts.push(opts.betterReason);
  } else if (bestSan && cpLoss !== null && cpLoss > 30 && !errorCall) {
    const why = explainBestMoveGrounded(fen, null, opts.bestMoveUci, mover, null, null, opts.studentColor && opts.studentColor !== mover ? 'other-side' : 'mover');
    // "It wins the knight on f6." → "exf6 wins the knight on f6." — the
    // verdict already said it is better; this says why, once.
    if (why) parts.push(/^It\s/.test(why) ? why.replace(/^It\s/, `${bestSan} `) : `${bestSan}: ${why}`);
  }
  if (freqText) parts.push(freqText);
  if (hedge) parts.push(hedge);

  return {
    facts: parts.join(' '),
    bestMoveSan: bestSan,
    bestMoveFromTo: bestFromTo,
    sources,
    ...(errorCall?.line ? { lines: [errorCall.line] } : {}),
  };
}

/** "What if THEY play d5?" — the opponent's named move, answered from the
 *  student's seat (question walk 2026-09-27: routed as a student candidate, the
 *  coach graded the STUDENT playing d5). Played on `opponentMoveBoard` — the
 *  live board, or the tempo-flipped one when it is the student's turn — and
 *  judged by what it changes: the eval now versus the eval once they have it
 *  in, both from the student's side. The student's best answer comes from the
 *  engine line after it. Every fact computed (G0); the model only phrases. */
export function assembleOpponentHypotheticalAnswer(opts: {
  /** The board the move is played on (their turn), from `opponentMoveBoard`.
   *  null = they cannot get a move in (the student is in check). */
  board: string | null;
  theirSan: string;
  studentColor: 'white' | 'black';
  /** Student-POV eval of the live position before their move. */
  nowEvalCp: number | null;
  /** Student-POV eval once their move is on the board. */
  afterEvalCp: number | null;
  afterMateIn: number | null;
  /** Best play after their move — the student's answer first (UCI). */
  lineUci: readonly string[];
  settled: boolean | null;
}): GroundedAnswer | null {
  const raw = (opts.theirSan ?? '').trim();
  if (!raw) return null;
  const sources = ['engine:stockfish', 'board:chess.js'];
  if (!opts.board) {
    return { facts: "You're in check, so they don't get a free move — deal with the check first.", bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  const them: 'white' | 'black' = opts.studentColor === 'white' ? 'black' : 'white';
  let theirNorm: string | null = null;
  try { theirNorm = new Chess(opts.board).move(raw)?.san ?? null; } catch { theirNorm = null; }
  if (!theirNorm) {
    return { facts: `${raw} isn't a move they can play here.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  const geo = describeMoveGeometry(opts.board, theirNorm, them);
  const after = evalPhrase(opts.afterEvalCp, opts.afterMateIn, opts.studentColor, opts.studentColor);
  const parts: string[] = [];
  if (geo) {
    parts.push(`If they get ${theirNorm} in, it ${geo}.`);
    if (after) parts.push(`After it, ${after}.`);
  } else {
    parts.push(after ? `If they get ${theirNorm} in, ${after}.` : `If they get ${theirNorm} in`);
  }
  if (typeof opts.nowEvalCp === 'number' && typeof opts.afterEvalCp === 'number') {
    const swing = (opts.nowEvalCp - opts.afterEvalCp) / 100;
    // Words, not engine decimals (pass 3: "about 0.9 of a point off").
    if (swing >= 1) parts.push(`That would hurt you — it's the move to watch for.`);
    else if (swing >= 0.3) parts.push(`It makes your position a little worse.`);
    else if (swing <= -0.3) parts.push(`It would only help you.`);
    else parts.push("It doesn't change much.");
  }
  // The student's best answer and the line it starts.
  let bestSan: string | null = null;
  let bestFromTo: { from: string; to: string } | null = null;
  const lineSan: string[] = [];
  try {
    const c = new Chess(opts.board);
    c.move(theirNorm);
    for (const u of opts.lineUci.slice(0, 6)) {
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!mv) break;
      if (!bestSan) { bestSan = mv.san; bestFromTo = { from: mv.from, to: mv.to }; }
      lineSan.push(mv.san);
      if (c.isCheckmate()) break;
    }
  } catch { /* an unreadable line is no line */ }
  if (bestSan) parts.push(`Your best answer is ${bestSan}${lineSan.length > 1 ? `: ${andList(lineSan)}` : ''}.`);
  // NO ENGINE READ, NO DANGLING HEAD (question walk 2026-09-27: "If they get d5
  // in:" and nothing after it). Say what is missing instead.
  if (parts.length === 1 && !/[.!?]$/.test(parts[0])) {
    return { facts: `There's no engine read on ${theirNorm} for them yet — ask again in a moment.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  if (opts.settled === false) parts.push("Take that line as a first read, not a final word.");
  return { facts: parts.join(' '), bestMoveSan: bestSan, bestMoveFromTo: bestFromTo, sources };
}

// ── "SHOULD I TRADE QUEENS?" (question walk 2026-09-27) ──────────────────────
//
// The ask fell through to the best-move lane and the trade was never addressed.
// Two computed halves: WHICH move trades (chess.js — a capture of their piece
// by ours of the same kind, else a move that offers it on a defended square),
// and WHAT IT COSTS against the best move (the engine, searched until it
// settles). The material count adds the one principle that is always true:
// trades favour the side that is ahead.

type TradePiece = 'q' | 'r' | 'b' | 'n' | 'any';
const TRADE_WORD: Record<Exclude<TradePiece, 'any'>, [string, string]> = {
  q: ['queen', 'queens'], r: ['rook', 'rooks'], b: ['bishop', 'bishops'], n: ['knight', 'knights'],
};

/** The move that trades `piece` now — a same-kind capture first, else a move
 *  that offers it (lands where their same-kind piece hits it, defended). SAN,
 *  or null when no such trade is on the board. Deterministic: first by SAN. */
export function findTradeMove(fen: string, piece: TradePiece): { san: string; kind: 'capture' | 'offer' } | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me = c.turn();
  const kinds: Array<'q' | 'r' | 'b' | 'n'> = piece === 'any' ? ['q', 'r', 'b', 'n'] : [piece];
  const moves = c.moves({ verbose: true });
  const same = (a: string, b: string | undefined): boolean => a === b || (piece === 'any' && (a === 'b' || a === 'n') && (b === 'b' || b === 'n'));
  const captures = moves.filter((m) => kinds.includes(m.piece as 'q') && m.captured && same(m.piece, m.captured))
    .map((m) => m.san).sort();
  if (captures.length > 0) return { san: captures[0], kind: 'capture' };
  const offers = moves.filter((m) => {
    if (!kinds.includes(m.piece as 'q') || m.captured) return false;
    const b = new Chess(fen);
    const mv = b.move(m.san);
    if (!mv || b.isCheckmate()) return false;
    const foe = b.turn();
    const hitBySame = b.attackers(mv.to, foe).some((sq) => same(mv.piece, b.get(sq)?.type));
    const defended = b.attackers(mv.to, me).some((sq) => sq !== mv.to);
    const otherAttackers = b.attackers(mv.to, foe).some((sq) => !same(mv.piece, b.get(sq)?.type));
    return hitBySame && defended && !otherAttackers;
  }).map((m) => m.san).sort();
  return offers.length > 0 ? { san: offers[0], kind: 'offer' } : null;
}

export function assembleTradeAnswer(opts: {
  fen: string;
  piece: TradePiece;
  studentColor: 'white' | 'black';
  trade: { san: string; kind: 'capture' | 'offer' } | null;
  /** Student-POV eval of the best move now, and of the position after the trade move. */
  bestEvalCp: number | null;
  tradeEvalCp: number | null;
  tradeMateIn: number | null;
  bestSan: string | null;
  settled: boolean | null;
  /** The move that produced `fen` (null when unknown) — so a board read
   *  mid-recapture is never called "ahead" or "behind" (WO-MATERIAL-01). */
  lastMove: LastMove | null;
}): GroundedAnswer | null {
  let c: Chess;
  try { c = new Chess(opts.fen); } catch { return null; }
  const [one, many] = opts.piece === 'any' ? ['piece', 'pieces'] : TRADE_WORD[opts.piece];
  const me = opts.studentColor === 'white' ? 'w' : 'b';
  const edge = settledLeadFor(opts.fen, me, opts.lastMove);
  const principle = edge >= 2
    ? "You're ahead in material, so trades are on your side — every trade makes the extra material count for more."
    : edge <= -2
      ? "You're behind in material — trades help the side that's ahead, so keep pieces on unless the trade wins something."
      : null;
  const parts: string[] = [];
  if (!opts.trade) {
    parts.push(`There's no ${one} trade on the board this move — nothing of yours can take or offer to take their ${opts.piece === 'any' ? 'pieces' : one}.`);
    if (principle) parts.push(principle);
    return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  const t = opts.trade;
  parts.push(t.kind === 'capture' ? `${t.san} trades the ${many}.` : `${t.san} offers the ${one} trade.`);
  if (typeof opts.bestEvalCp === 'number' && typeof opts.tradeEvalCp === 'number') {
    const loss = Math.max(0, opts.bestEvalCp - opts.tradeEvalCp) / 100;
    if (opts.bestSan && opts.bestSan === t.san) parts.push("It's also the engine's first choice.");
    else if (loss <= 0.3) parts.push(`It keeps you level with the best move${opts.bestSan ? `, ${opts.bestSan}` : ''} — a fine choice.`);
    else if (loss < 1) parts.push(`It gives up ${costWords(loss * 100)} next to ${opts.bestSan ?? 'the best move'}.`);
    else parts.push(`It costs ${costWords(loss * 100)} next to ${opts.bestSan ?? 'the best move'} — not now.`);
  }
  const mover = c.turn() === 'w' ? 'white' : 'black';
  const after = evalPhrase(opts.tradeEvalCp, opts.tradeMateIn, mover, opts.studentColor);
  if (after) parts.push(`After it, ${after}.`);
  if (principle) parts.push(principle);
  if (opts.settled === false) parts.push("Take that line as a first read, not a final word.");
  return { facts: parts.join(' '), bestMoveSan: opts.bestSan, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'] };
}

/** "WHAT SHOULD I AIM FOR IN THE ENDGAME?" asked before there is one (question
 *  run 2026-09-27: answered with the middlegame plan, twice in one run). What
 *  the structure will be worth once the pieces come off: the material edge, the
 *  passed pawns, a queenside majority, the bishop pair — each computed, and the
 *  honest "nothing decides it yet" when none of them is there. */
export function assembleEndgameOutlookAnswer(fen: string, studentColor: 'white' | 'black', lastMove: LastMove | null): GroundedAnswer | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  const all = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x);
  const edge = settledLeadFor(fen, me, lastMove);
  const parts: string[] = [];
  if (edge >= 1) parts.push(`You're up ${materialEdgeWords(all, me, them)} — an endgame is where that counts, so every trade brings it closer.`);
  else if (edge <= -1) parts.push(`You're down ${materialEdgeWords(all, them, me)} — an endgame is where that tells, so keep the pieces on for now.`);
  const myP = findPassedPawns(fen, me);
  const theirP = findPassedPawns(fen, them);
  if (myP.length > 0) parts.push(`Your passed pawn${myP.length > 1 ? 's' : ''} on ${andList(myP)} ${myP.length > 1 ? 'are' : 'is'} the endgame's trump — ${myP.length > 1 ? 'they run' : 'it runs'} once the pieces come off.`);
  if (theirP.length > 0) parts.push(`Their passed pawn${theirP.length > 1 ? 's' : ''} on ${andList(theirP)} ${theirP.length > 1 ? 'are' : 'is'} the one to stop before it gets going.`);
  const sig = structureSignature(fen);
  if (sig?.queensideMajority === me) parts.push('You hold the queenside pawn majority — in an endgame it makes a passed pawn far from both kings.');
  else if (sig?.queensideMajority === them) parts.push('They hold the queenside pawn majority — in an endgame it makes a passed pawn far from both kings, so keep it in check.');
  if (bishopPair(fen, me)) parts.push('Your bishop pair grows stronger as pawns come off.');
  else if (bishopPair(fen, them)) parts.push('Their bishop pair grows stronger as pawns come off.');
  const men = all.length;
  const head = `You're not in an endgame yet — ${men} pieces are still on the board.`;
  if (parts.length === 0) {
    return { facts: `${head} Nothing in the structure decides an endgame yet — material and pawns are balanced, so the middlegame will decide what the ending looks like.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  return { facts: `${head} If it comes to one: ${continueSentence(parts[0])}${parts.length > 1 ? ` ${parts.slice(1).join(' ')}` : ''}`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
}

/** THE WEAKNESS ON THIS BOARD, for "what's my biggest weakness?" asked over a
 *  live game with no imported games to read (question run 2026-09-27: the
 *  answer was only "import your games" while the student's queen hung on g4).
 *  A loose piece first — the one that costs most — then a structural pawn
 *  weakness. Null when the board shows neither. */
export function boardWeaknessNow(fen: string, studentColor: 'white' | 'black'): string | null {
  const me: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const loose = findHangingBySee(fen).filter((h) => h.color === me).sort((a, b) => b.gain - a.gain)[0];
  if (loose) return `On this board, your biggest weakness is your ${REVIEW_PIECE_NAME[loose.piece]} on ${loose.square} — it can be taken right now.`;
  const w = findWeakPawns(fen, me);
  const WHY: Record<string, string> = {
    isolated: 'no pawn can ever defend it, so it is the target',
    backward: 'it cannot be supported by a pawn, and the square in front of it is theirs',
    doubled: 'two pawns on one file cover less than two side by side',
  };
  const kind = w.isolated.length ? ['isolated', w.isolated[0]] : w.backward.length ? ['backward', w.backward[0]] : w.doubled.length ? ['doubled', w.doubled[0]] : null;
  if (kind) return `On this board, your biggest weakness is your ${kind[0]} pawn on ${kind[1]} — ${WHY[kind[0]]}.`;
  return null;
}

/** One engine line for the alternatives comparison: the first move (SAN),
 *  the engine's reply to it (SAN, when the PV carries one), and the
 *  WHITE-perspective eval of the line. Built by `buildAlternativesContext`
 *  from the MultiPV analysis — everything chess.js-validated. */
interface AlternativeLineFact {
  san: string;
  replySan: string | null;
  evalCp: number | null;
  mateIn: number | null;
}

/** NAMED WITH ITS REASON (question walk 2026-09-27: "The best move is g3."
 *  and nothing else). When neither why-computer has a reason: what the move
 *  does on the board, else the fact that makes a quiet best move best —
 *  nothing forcing does better. One fallback for every best-move answer
 *  (Learn audit 2026-10-15: "The best move is Qd7. You're losing."). */
function bestMoveFallbackReason(fen: string, san: string, mover: 'white' | 'black'): string | null {
  const geo = describeMoveGeometry(fen, san, mover);
  // A move that attacks something is never "a quiet move" (pass 2: Qb3,
  // hitting b7 and d5, was called quiet because a bare attack was skipped).
  if (geo) return `It ${geo}.`;
  if (!/[x+#]/.test(san)) return "It's a quiet move — nothing forcing does better here, so the engine improves the position instead.";
  return null;
}

/**
 * assembleAlternativesAnswer — the GROUNDED answer to "why is the best move
 * better than the alternatives / what else could I play / why are the natural
 * alternatives worse" (David 2026-07-11: the thrice-repeated live-prod ask
 * "explain the key idea and why the natural alternatives are worse" got the
 * same generic PV recitation each time — NOTHING computed the comparison).
 *
 * The fact source is Stockfish's MultiPV top lines: the best line plus the
 * next alternatives, each with its eval and the engine's REPLY that punishes
 * it. cp-gaps grade each alternative honestly (nearly-as-good / slightly
 * worse / a real concession / loses outright); the reply names the concrete
 * consequence. Everything computed (G0) — the LLM only phrases via voiceFacts.
 *
 * `lines` evals are WHITE-perspective (StockfishAnalysis convention); this
 * assembler flips to mover POV itself. Returns null when fewer than 2 lines
 * are available (nothing to compare — fall through to the best-move branch).
 */
export function assembleAlternativesAnswer(opts: {
  fen: string;
  lines: ReadonlyArray<AlternativeLineFact>;
  /** The student's seat — REQUIRED, see `evalPhrase`. */
  studentColor: 'white' | 'black' | null;
}): GroundedAnswer | null {
  const { fen, lines } = opts;
  if (!lines || lines.length < 2) return null;

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const mover: 'white' | 'black' = chess.turn() === 'w' ? 'white' : 'black';
  const flip = mover === 'black' ? -1 : 1;

  // Validate + normalize the best line's first move (chess.js is the truth).
  const best = lines[0];
  let bestSan: string | null = null;
  let bestFromTo: { from: string; to: string } | null = null;
  let bestUci: string | null = null;
  try {
    const probe = new Chess(fen);
    const mv = probe.move(best.san);
    if (mv) {
      bestSan = mv.san;
      bestFromTo = { from: mv.from, to: mv.to };
      bestUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
    }
  } catch {
    return null;
  }
  if (!bestSan || !bestUci) return null;

  const bestEvalStm = typeof best.evalCp === 'number' ? best.evalCp * flip : null;
  const bestMateStm = typeof best.mateIn === 'number' && best.mateIn !== null ? best.mateIn * flip : null;

  const parts: string[] = [];
  // 1. The best move + the grounded WHY (fork/pin/mate/material/positional).
  const why = explainBestMoveGrounded(fen, null, bestUci, mover, null, null, opts.studentColor && opts.studentColor !== mover ? 'other-side' : 'mover');
  parts.push(`The best move is ${bestSan}.`);
  const moverWB = mover === 'white' ? 'w' : 'b';
  const reason = why ?? (() => { const r = bestMoveReason(fen, bestSan, moverWB, { mateIn: null, prevCapture: null }); return r ? `It ${r}.` : null; })()
    ?? bestMoveFallbackReason(fen, bestSan, mover);
  if (reason) parts.push(reason);

  // 2. Each alternative, graded by its cp-gap to best, with the engine's
  //    punishing reply as the concrete consequence.
  const closeOnes: string[] = [];
  for (const alt of lines.slice(1, 4)) {
    // Validate the alternative's first move on THIS board.
    let altSan: string | null = null;
    let altAfter: Chess | null = null;
    try {
      const probe = new Chess(fen);
      const mv = probe.move(alt.san);
      if (mv) {
        altSan = mv.san;
        altAfter = probe;
      }
    } catch {
      continue;
    }
    if (!altSan || altSan === bestSan) continue;

    const altEvalStm = typeof alt.evalCp === 'number' ? alt.evalCp * flip : null;
    const altMateStm = typeof alt.mateIn === 'number' && alt.mateIn !== null ? alt.mateIn * flip : null;

    // The engine's reply to the alternative — validated on the post-alt board.
    let replyClause: string | null = null;
    if (alt.replySan && altAfter) {
      try {
        const replyProbe = new Chess(altAfter.fen());
        const replyMv = replyProbe.move(alt.replySan);
        if (replyMv) {
          const opp: 'white' | 'black' = mover === 'white' ? 'black' : 'white';
          const replyGeo = describeMoveGeometry(altAfter.fen(), replyMv.san, opp);
          replyClause = replyGeo
            ? `the reply ${replyMv.san} ${replyGeo}`
            : `the engine answers ${replyMv.san}`;
        }
      } catch { /* reply illegal on this board — skip the clause */ }
    }

    // Alternative walks into mate → say that, nothing else matters.
    if (typeof altMateStm === 'number' && altMateStm < 0) {
      parts.push(`${altSan} loses outright — it walks into a mate in ${Math.abs(altMateStm)}.`);
      continue;
    }

    const cpLoss =
      bestEvalStm !== null && altEvalStm !== null ? Math.max(0, bestEvalStm - altEvalStm) : null;
    if (cpLoss === null) {
      // No eval to compare — name the reply consequence if we have one, else skip.
      if (replyClause) parts.push(`Against ${altSan}, ${replyClause}.`);
      continue;
    }
    const altBand = gradeMove({ beforeCp: bestEvalStm as number, afterCp: altEvalStm as number, cpLoss });
    if (cpLoss <= 30) {
      closeOnes.push(altSan);
    } else if (altBand === null) {
      parts.push(`${altSan} is playable but slightly worse — it gives up ${costWords(cpLoss)}${replyClause ? `. ${openSentence(replyClause)}` : ''}.`);
    } else if (altBand !== 'blunder') {
      parts.push(`${altSan} concedes ${costWords(cpLoss)}${replyClause ? ` — ${replyClause}` : ''}.`);
    } else {
      parts.push(`${altSan} is much worse — it gives up ${costWords(cpLoss)}${replyClause ? `. ${openSentence(replyClause)}` : ''}.`);
    }
  }
  // Honest when the engine says several moves are fine: don't invent a gap.
  if (closeOnes.length > 0) {
    parts.push(
      closeOnes.length === 1
        ? `${closeOnes[0]} is essentially as good — a real alternative.`
        : `${closeOnes.join(' and ')} are essentially as good — this position offers more than one route.`,
    );
  }

  // 3. The verdict eval of best play.
  const evalText = evalPhrase(bestEvalStm, bestMateStm, mover, opts.studentColor);
  if (evalText) parts.push(`With ${bestSan}, ${evalText}.`);

  return {
    facts: parts.join(' '),
    bestMoveSan: bestSan,
    bestMoveFromTo: bestFromTo,
    sources: ['engine:stockfish', 'board:chess.js'],
  };
}

/** The engine's stored lines a grounded answer may read, with each line's
 *  free second read (the same search two depths shallower) when the record
 *  kept one. */
export interface GroundedLines {
  afterPlayed: readonly string[] | null;
  afterBest: readonly string[] | null;
  earlierPlayed?: readonly string[];
  earlierBest?: readonly string[];
}

/**
 * explainBestMoveGrounded — the GROUNDED, LLM-FREE "why" (moved here from
 * coachFeatureService 2026-06-10 to break the import cycle: pure board-fact
 * computers belong in the leaf, not in a service tangled with coachApi). It
 * reports ONLY what chess.js can prove about the board — what the best move
 * concretely wins, whether it gives check, what the played move left hanging —
 * never the engine's deep reasoning it can't see.
 */
export function explainBestMoveGrounded(
  fenBefore: string,
  playedSan: string | null,
  bestMoveUci: string | null,
  moverColor: 'white' | 'black',
  /** The capture the previous move made, when the caller has the history —
   *  so taking back is said as taking back, not as winning (question walk
   *  2026-09-27: "dxe5 … wins the knight on e5" after Nxe5). */
  prevCapture: PrevCaptureContext | null,
  /** The engine's lines, UCI — `afterPlayed` from the board after the played
   *  move, `afterBest` from the board after the best move (as the review stores
   *  them). REQUIRED, `null` where the caller has none (WO-OUTCOME-01 B): with a
   *  line, "it wins the X" and "let them play X, winning the Y" are what the
   *  ledger settles over it; without one they fall back to the board count. */
  lines: GroundedLines | null,
  /** WHO IS LISTENING — REQUIRED (2026-10-28). The reason is computed from the
   *  mover's seat ("it let them play …exf6, winning your bishop"); said about
   *  the OTHER side's move it is flipped once, here. Review appended it to the
   *  opponent's slips unseated: 92 of 99 false claims over 34 of David's games
   *  ("That left your knight on d4 hanging" about their knight). */
  listener: 'mover' | 'other-side',
): string | null {
  const said = explainFromMoverSeat(fenBefore, playedSan, bestMoveUci, moverColor, prevCapture, lines);
  return said && listener === 'other-side' ? toOtherSeat(said) : said;
}

function explainFromMoverSeat(
  fenBefore: string,
  playedSan: string | null,
  bestMoveUci: string | null,
  moverColor: 'white' | 'black',
  prevCapture: PrevCaptureContext | null,
  lines: GroundedLines | null,
): string | null {
  if (!bestMoveUci || bestMoveUci.length < 4) return null;
  const mc: 'w' | 'b' = moverColor === 'white' ? 'w' : 'b';

  // ONE WHY-BEST, ONE WHY-IT-FAILED (2026-10-10 unification). This function
  // decided both on its own — a third why-best reader and a fourth "what your
  // move let them do" reader. It now reads the one of each: `bestMoveReason`
  // for the move, `errorWhy` for the move played. Taking back is still said as
  // taking back (the one read of the capture run, `takesBack`).
  let bestSan: string | null = null;
  let bestClause: string | null = null;
  try {
    const c = new Chess(fenBefore);
    const to = bestMoveUci.slice(2, 4);
    const mv = c.move({ from: bestMoveUci.slice(0, 2), to, promotion: bestMoveUci.length > 4 ? bestMoveUci[4] : undefined });
    if (mv) {
      bestSan = mv.san;
      // Against the RUN on the square (`net`): after cxb4 axb4, …Nxb4 wins the
      // pawn rather than taking it back.
      if (takesBack(prevCapture, mv)) bestClause = `it ${afterCaptureSan({ kind: 'take-back', next: null }, 'verb')}`;
      else {
        const why = bestMoveReason(fenBefore, mv.san, mc, { mateIn: null, prevCapture });
        if (why) bestClause = `it ${why}`;
      }
    }
  } catch { /* board fact unavailable — stay silent */ }
  let costSentence: string | null = null;
  const plain = (x: string): string => x.replace(/[+#!?]+$/, '');
  if (playedSan && bestSan && plain(playedSan) !== plain(bestSan)) {
    try {
      const ew = errorWhy({
        // The record's own second reads ride with its lines (`lineTrust`).
        secondReads: recordSecondReads(lines), costCp: null,
        fenBefore, playedSan, moverColor, bestSan, bestLineUci: lines?.afterBest ? [bestMoveUci, ...lines.afterBest] : null,
        replyLineUci: lines?.afterPlayed ?? null, missedMate: null, allowedMate: null, bestMate: null,
        quality: 'mistake', priorMove: null, namesBetterMove: false,
      });
      // This answer says the better move's reason itself (`bestClause`), so it
      // owns the claim, as `should` does inside the error computer: the
      // positional reason never speaks beside it.
      costSentence = errorWhySentence(bestClause ? { ...ew, positional: null } : ew);
    } catch { costSentence = null; }
  }

  if (bestClause && costSentence) return `${cap(bestClause)}. ${costSentence}`;
  if (bestClause) return `${cap(bestClause)}.`;
  return costSentence;
}

/**
 * captureHasCounterTactic — does the side that just "lost" material to the
 * given capture have an immediate tactical reply that refutes the win? Checks
 * two board-provable resources after simulating the capture:
 *   • a SAFE FORK: a reply attacking the enemy king plus a rook/queen (or any
 *     two pieces worth ≥5) from a square the opponent cannot favorably take;
 *   • a REGAIN: a reply capturing material whose static exchange nets at
 *     least what was lost.
 * Used to keep SEE-based "wins the pawn" claims honest — SEE cannot see a
 * fork that lands on a DIFFERENT square one move later.
 */
export function captureHasCounterTactic(
  fenAfterPlayed: string,
  captureSan: string,
  moverColor: 'w' | 'b',
  lostValue: number,
): boolean {
  try {
    const c = new Chess(fenAfterPlayed);
    if (!c.move(captureSan)) return false;
    // It's now the original mover's turn — scan their replies.
    const enemy: 'w' | 'b' = moverColor === 'w' ? 'b' : 'w';
    for (const reply of c.moves({ verbose: true })) {
      // REGAIN: a capture that nets back at least what was lost.
      if (reply.captured) {
        const net = legalSeeGain(c.fen(), reply.to); // mover to move — their legal recapture (pin-aware)
        if (net >= lostValue) return true;
      }
      // SAFE FORK: after the reply, the moved piece attacks the enemy king
      // AND a rook or queen (or two pieces worth ≥5), and cannot be taken
      // with profit on its new square.
      const sim = new Chess(c.fen());
      let mv: ReturnType<Chess['move']> | null = null;
      try { mv = sim.move(reply.san); } catch { continue; }
      if (!mv) continue;
      let majors = 0;
      let hitsKing = false;
      for (const row of sim.board()) {
        for (const cell of row) {
          if (!cell || cell.color !== enemy) continue;
          if (cell.type !== 'k' && cell.type !== 'q' && cell.type !== 'r') continue;
          const attackedByMoved = sim.attackers(cell.square, moverColor).includes(mv.to);
          if (!attackedByMoved) continue;
          if (cell.type === 'k') hitsKing = true;
          else majors += 1;
        }
      }
      if ((hitsKing && majors >= 1) || majors >= 2) {
        // The forker must land safely — pin-aware (a pinned enemy recapturer
        // can't take it back), else it's no fork (2026-09-13 sweep).
        if (landingIsSafe(sim.fen(), mv.to)) return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/** Ray-walk from a slider's square to find a PIN it creates: the first enemy
 *  piece on a ray, with a HIGHER-value enemy piece directly behind it on the
 *  same ray (a relative pin; absolute when the rear piece is the king). Pure
 *  board geometry — this is the "bishop pins the knight to the queen" fact
 *  David asked for (2026-06-27). Returns null when no pin exists. */
function findPinFrom(
  c: Chess,
  from: Square,
  pieceType: PieceSymbol,
  moverColor: 'white' | 'black',
): { pinned: Square; pinnedPiece: PieceSymbol; rear: Square; rearPiece: PieceSymbol } | null {
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const dirs = pieceType === 'b' ? DIAG : pieceType === 'r' ? ORTHO : pieceType === 'q' ? [...DIAG, ...ORTHO] : [];
  if (dirs.length === 0) return null;
  const enemy = moverColor === 'white' ? 'b' : 'w';
  const f0 = from.charCodeAt(0) - 97;
  const r0 = Number(from[1]) - 1;

  for (const [df, dr] of dirs) {
    let f = f0 + df;
    let r = r0 + dr;
    let first: { sq: Square; piece: PieceSymbol } | null = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const sq = (String.fromCharCode(97 + f) + String(r + 1)) as Square;
      const pc = c.get(sq);
      if (pc) {
        if (pc.color !== enemy) break; // friendly blocker — no pin on this ray
        if (!first) {
          first = { sq, piece: pc.type };
        } else {
          // Second enemy piece behind the first — a pin only by the ONE shared
          // test (escape + value + bite, `pinGeometry`). This was the fourth
          // copy of geometry-and-value alone (D-2 sweep, 2026-09-22).
          if (isRealPin({
            chess: c,
            dir: [df, dr],
            attacker: from,
            pinned: first.sq,
            behind: sq,
            frontValue: REVIEW_PIECE_VALUE[first.piece] ?? 0,
            behindValue: REVIEW_PIECE_VALUE[pc.type] ?? 0,
          })) {
            return { pinned: first.sq, pinnedPiece: first.piece, rear: sq, rearPiece: pc.type };
          }
          break;
        }
      }
      f += df;
      r += dr;
    }
  }
  return null;
}

/** The highest-value enemy piece the piece on `from` now attacks (a developing
 *  TEMPO — the move makes a threat the opponent must answer). Pure board fact. */
function bestAttackFrom(
  c: Chess,
  from: Square,
  moverColor: 'white' | 'black',
): { square: Square; piece: PieceSymbol } | null {
  const mc = moverColor === 'white' ? 'w' : 'b';
  let best: { square: Square; piece: PieceSymbol } | null = null;
  for (const sq of c.board().flat()) {
    if (!sq || sq.color === mc) continue;
    if (sq.type === 'k') continue; // a check is reported separately
    if (c.attackers(sq.square, mc).includes(from)) {
      if (!best || (REVIEW_PIECE_VALUE[sq.type] ?? 0) > (REVIEW_PIECE_VALUE[best.piece] ?? 0)) {
        best = { square: sq.square, piece: sq.type };
      }
    }
  }
  return best;
}

/**
 * describeMoveGeometry — a grounded one-phrase description of what a SINGLE
 * move DOES on the board (David 2026-06-28: "ground the tactics trainers with
 * the new tools"). Detects, in salience order: FORK (hits 2+ enemy pieces),
 * PIN (slider pins a piece to a bigger one), CHECK, MATERIAL win (a capture
 * that holds by SEE), or a single ATTACK (tempo). Pure board geometry — the
 * tactics trainers speak THIS instead of generic "the setup's in" templates.
 * Returns null when the move makes no concrete threat (stay silent, G3).
 */
export function describeMoveGeometry(
  fenBefore: string,
  san: string,
  moverColor: 'white' | 'black',
): string | null {
  let c: Chess;
  let mv;
  try {
    c = new Chess(fenBefore);
    mv = c.move(san);
  } catch {
    return null;
  }
  if (!mv) return null;
  const to = mv.to;
  const mc = moverColor === 'white' ? 'w' : 'b';

  // CHECKMATE outranks everything — a coach must say mate, not "gives check"
  // (hand-audit 2026-07-10: Ra8# was reported as "gives check"). Board truth.
  if (c.isCheckmate()) return 'delivers checkmate';

  // Every enemy piece the moved piece now attacks (king included).
  const targets: { square: Square; piece: PieceSymbol }[] = [];
  for (const sq of c.board().flat()) {
    if (!sq || sq.color === mc) continue;
    if (c.attackers(sq.square, mc).includes(to)) targets.push({ square: sq.square, piece: sq.type });
  }

  // LANDING SAFETY — a fork or a pin only "counts" if the opponent can't just
  // CAPTURE the piece that made it (David 2026-07-20: "Qxd8+ … not technically a
  // fork, the bishop was defended" — the queen simply gets recaptured, so it
  // neither forks nor pins). PIN/LEGALITY-AWARE static exchange: `seeGain`
  // counts a PINNED defender as a real recapturer, so it declared a piece "safe"
  // that in fact hangs (the fork/pin/wins claim then fired on a piece the
  // opponent simply wins — 2026-09-12 deep-dive #2). `landingIsSafe` drives off
  // LEGAL captures, so a pinned defender no longer masks the hang. Board truth.
  const landingSafe = landingIsSafe(c.fen(), to);
  const mcb: 'w' | 'b' = mc === 'w' ? 'b' : 'w';

  // A fork/attack target only "counts" as winnable when the mover could
  // actually take it for material (king excluded — it must move). Pin-aware:
  // a defender that is itself pinned no longer makes the target look guarded,
  // and a defended equal piece is not "winnable" (2026-09-12 deep-dive #3).
  const cfen = c.fen();
  const targetWinnable = (t: { square: Square; piece: PieceSymbol }): boolean =>
    t.piece === 'k' || capturesWinMaterial(cfen, t.square, mc);

  // FORK — the moved piece hits two enemy pieces at once (royal fork when the
  // king is one of them), AND survives on its square, AND actually wins one.
  if (targets.length >= 2 && landingSafe) {
    const winnable = targets.filter(targetWinnable);
    // A real fork needs a genuine concession: the king (must move) or a piece
    // the mover truly wins. Name the WINNABLE targets — leading with a defended
    // high piece the mover can't take is the "forks the king and the pawn on b7"
    // mislead (deep-dive #3). Prefer the two most valuable winnable targets;
    // pair a lone winnable target with the king / the next real target.
    if (winnable.length >= 1 && (winnable.length >= 2 || winnable.some((t) => t.piece === 'k'))) {
      const byVal = (arr: typeof targets): typeof targets =>
        [...arr].sort((a, b) => (REVIEW_PIECE_VALUE[b.piece] ?? 0) - (REVIEW_PIECE_VALUE[a.piece] ?? 0));
      const named = byVal(winnable);
      const second = named[1]
        ?? byVal(targets.filter((t) => t.square !== named[0].square))[0];
      if (second) {
        return `forks the ${REVIEW_PIECE_NAME[named[0].piece]} on ${named[0].square} and the ${REVIEW_PIECE_NAME[second.piece]} on ${second.square}`;
      }
    }
  }

  // PIN — a real pin held by a piece that isn't itself hanging.
  if (landingSafe && (mv.piece === 'b' || mv.piece === 'r' || mv.piece === 'q')) {
    const pin = findPinFrom(c, to, mv.piece, moverColor);
    if (pin) return `pins the ${REVIEW_PIECE_NAME[pin.pinnedPiece]} on ${pin.pinned} to the ${REVIEW_PIECE_NAME[pin.rearPiece]} on ${pin.rear}`;
  }

  // CHECK.
  if (c.inCheck()) return 'gives check';

  // MATERIAL — a capture the opponent can't profitably recapture (pin-aware —
  // `landingIsSafe`, was the pin-blind `seeGain(c,to)<=0`) AND can't refute with
  // an immediate counter-tactic elsewhere (the Berlin "wins the pawn while the
  // recapture forks" class — the same guard its sibling clauses at :677/:3336
  // already carry).
  if (mv.captured && landingSafe
    && !captureHasCounterTactic(fenBefore, mv.san, mcb, REVIEW_PIECE_VALUE[mv.captured] ?? 0)) {
    // Read after the move's SAN, which already says the capture: the count of
    // what it wins, never the capture again (David 2026-10-30).
    return afterCaptureSan({ kind: 'nets', captured: mv.captured, free: false, gave: null }, 'verb');
  }

  // Single ATTACK (tempo) on a non-king piece — ONLY when the attacking piece is
  // itself safe on its square AND the target is worth it (a piece the mover can
  // win, or a higher-value piece it puts to flight). A bare "attacks the X" from
  // a piece that itself hangs is the most common false claim the deep dive found
  // (2026-09-12 #5 / #1): 12/12 real hits were "attacks …" from an en-prise
  // piece. Guarding at the source also means the PV walk (assembleEngineReasoning)
  // never speaks an en-prise attack — no consumer-side filter needed.
  if (targets.length === 1 && targets[0].piece !== 'k' && landingSafe) {
    const t = targets[0];
    const worthIt = capturesWinMaterial(cfen, t.square, mc)
      || (REVIEW_PIECE_VALUE[t.piece] ?? 0) > (REVIEW_PIECE_VALUE[mv.piece] ?? 0);
    if (worthIt) return `attacks the ${REVIEW_PIECE_NAME[t.piece]} on ${t.square}`;
  }

  return null;
}

// CENTRAL_SQUARES / keyTargetSquares / kingZoneAmong live in `keySquares.ts` —
// TWO vocabularies for TWO questions, shared by all four sites that had the bug.

/**
 * quietPurposePhrase — the POSITIONAL merit of a NON-forcing move, as a
 * sub-clause ("develops the bishop to c4, eyeing d5 and e6", "plants a knight
 * on the d5 outpost…", "stakes out the centre with the pawn to e4"). Pure
 * chess.js board truth (G3): an outpost the piece can't be chased off, the
 * central squares a developed piece now eyes, a central pawn advance. Returns
 * null when the move has no concrete positional point worth naming — silence >
 * generic filler ("brings the knight to e2" says nothing). Used to explain WHY
 * a quiet best move is best, and to voice a strong/brilliant move the engine
 * liked, without ever inventing a reason.
 */
export function quietPurposePhrase(
  fenBefore: string,
  san: string,
  moverColor: 'white' | 'black',
  // WHO HEARS IT (hand walk 2026-10-09: "why did they play Bc5?" → "f2 sits
  // right beside their king" — f2 is beside the STUDENT's king). The phrases
  // are written from the mover's seat; 'observer' is the student hearing about
  // the OPPONENT's move, so every you/your flips to they/their. Required, so a
  // new caller has to say whose move it is.
  seat: 'mover' | 'observer',
): string | null {
  const text = quietPurposeFromMoverSeat(fenBefore, san, moverColor);
  return text && seat === 'observer' ? toOtherSeat(text) : text;
}

function quietPurposeFromMoverSeat(
  fenBefore: string,
  san: string,
  moverColor: 'white' | 'black',
): string | null {
  // FUNDAMENTAL-FIRST (David 2026-09-06: "the fundamental computer needs to be
  // added to all coach surfaces… fundamental first then the rest of teaching").
  // The positive fundamental the move serves — development / king-safety /
  // outpost / center / open-file / king-activity / passed-pawn — ranked, woven,
  // and stated two-deep when two are equally important. This is the shared leaf
  // EVERY coach surface reaches through (explainBestMoveGrounded + the hint +
  // the Why? button + review + play commentary), so upgrading it here lifts them
  // all at once. Falls through to the original per-case reads below only for the
  // handful of quiet purposes the computer doesn't model.
  // The LED (verb-led) fundamental — reads correctly after "it"/"It" and as a
  // comma-clause, which is how all three consumers wrap it. The selfContained
  // form ("castling gets…") produced "It castling gets…" through the "it ${q}"
  // path (coach audit 2026-09-11); the led form ("castles your king into
  // safety…") reads right everywhere.
  const fundamental = strategicWhyLed(fenBefore, san, moverColor);
  if (fundamental) return fundamental;
  try {
    const b = new Chess(fenBefore);
    const mv = b.move(san);
    if (!mv) return null;
    const mc = moverColor === 'white' ? 'w' : 'b';
    // SAFETY (recapture-safety, mirrors explainBestMoveGrounded): never praise a
    // piece that HANGS on its landing square. Pin-aware (2026-09-12,
    // `landingIsSafe` — was pin-blind `seeGain(b,mv.to)>0`): a rook that
    // "develops eyeing the centre" but drops to a legal capture is not a merit,
    // and a landing defended only by a pinned piece is NOT safe.
    if (!landingIsSafe(b.fen(), mv.to)) return null;
    // Outpost — a minor piece planted where no enemy pawn can ever attack it.
    if ((mv.piece === 'n' || mv.piece === 'b') && isOutpost(b, mv.to, moverColor === 'white' ? 'w' : 'b', false)) {
      const rank = parseInt(mv.to[1], 10);
      const advanced = moverColor === 'white' ? rank >= 5 : rank <= 4;
      if (advanced) {
        return `plants ${withArticle(REVIEW_PIECE_NAME[mv.piece])} on the ${mv.to} outpost, where no enemy pawn covers it`;
      }
    }
    // Central pawn advance — real space; a wing pawn shuffle is not worth naming.
    if (mv.piece === 'p') {
      return CENTRAL_SQUARES.includes(mv.to)
        ? `stakes out the centre with the pawn to ${mv.to}`
        : null;
    }
    // A developed piece that now eyes a square worth naming — the centre AND
    // the squares beside their king. See `keyTargetSquares`.
    // A square held by the mover's OWN piece is DEFENDED, not "eyed" — Ng5
    // read as "eyeing e4" where e4 is White's own pawn. `reviewMoveTeaching`
    // already excluded those (`controlsCentral`); this lane did not.
    const eyes = keyTargetSquares(b, moverColor).filter((s) => {
      try {
        const occ = b.get(s as Square);
        if (occ && occ.color === mc) return false;
        return b.attackers(s as Square, mc).includes(mv.to);
      } catch { return false; }
    });
    if (eyes.length > 0) {
      // A KING never "develops" — development is about bringing pieces off the
      // back rank into the game, which is the one thing a king is not doing.
      // Marching it toward the centre is ACTIVATION, and it is an endgame idea
      // (narration rule #1: say the thing that is actually true of the board).
      // Without this the mistake narration produced "It develops the king to
      // g5" on a bare K+N endgame — David's logged Kg3 puzzle.
      if (mv.piece === 'k') {
        return `brings the king to ${mv.to}, where it covers ${andList(eyes)}`;
      }
      // DEVELOPMENT means coming off the back rank. A piece already in play
      // that merely improves is being REPOSITIONED, and calling that
      // "developing" is false on the board — the queen on a4 swinging to b5 was
      // narrated as "develops the queen to b5". Same class as the king fix
      // above: say what the move actually is.
      const homeRank = mc === 'w' ? '1' : '8';
      const verb = mv.from[1] === homeRank ? 'develops' : 'repositions';
      // Pressure on the king's own squares is a different kind of fact from
      // central influence, and saying so is the teaching — "eyeing e4 and f7"
      // buries the point of Ng5 in a list.
      // SAID LIKE A PERSON (prod Learn audit 2026-11-11: "it would reposition
      // the queen to d2, aiming at d4, d5, f4, d3, e3 and f2"; David
      // 2026-11-05: "naming a bunch of squares … sounds too robotic"): at most
      // two squares out loud. Past two, the squares beside their king lead —
      // that is the point of the move — else two are named "among others".
      // Every square stays the fact's, lit on the board.
      const nearKing = kingZoneAmong(eyes, b, moverColor);
      const aimed = eyes.length <= 2 ? eyes
        : nearKing.length > 0 && nearKing.length <= 2 ? nearKing
        : null;
      const target = aimed
        ? andList(aimed)
        : `${eyes[0]} and ${eyes[1]}, among others`;
      return `${verb} the ${REVIEW_PIECE_NAME[mv.piece]} to ${mv.to}, aiming at ${target}`
        // The mover's seat; `quietPurposePhrase` turns it for an observer.
        + kingZoneClause(aimed ? nearKing.filter((sq) => aimed.includes(sq)) : nearKing.filter((sq) => sq === eyes[0] || sq === eyes[1]), 'their');
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * describeMoveMerit — the strongest grounded reason a move the student ACTUALLY
 * PLAYED was good, as a sub-clause: the concrete geometry it created
 * (fork/pin/check/material/attack) or, failing that, its quiet positional
 * purpose (outpost / central development). Pure board truth (G3) — returns null
 * when nothing concrete is provable so the caller stays silent instead of
 * praising with filler ("Strong, accurate move"). This is the WHY behind a
 * great/brilliant move in post-game review (David 2026-07-10: "WHY WHY WHY").
 */
export function describeMoveMerit(
  fenBefore: string,
  san: string,
  moverColor: 'white' | 'black',
  /** The capture the PREVIOUS move made (square + points), or null. REQUIRED:
   *  "wins the X" reads the board BEFORE the move only, so the recapture that
   *  closes an even trade looked like a free queen ("It won their queen on
   *  f6" — prod audit 2026-09-23, Qxf6 Qxf6 gxf6). A merit caller has the
   *  previous move in hand; it must say so rather than inherit a default. */
  prevCapture: PrevCaptureContext | null,
): string | null {
  let geo = describeMoveGeometry(fenBefore, san, moverColor);
  // Is the geometry the material win? Asked of the board and the one capture
  // wording (`captureWords`), never by reading "wins the" back out of the
  // words (they say "wins a queen" now — the SAN already says the capture).
  const mv = ((): Move | null => { try { return new Chess(fenBefore).move(san); } catch { return null; } })();
  const winsMaterial = !!geo && !!mv?.captured && geo === afterCaptureSan({ kind: 'nets', captured: mv.captured, free: false, gave: null }, 'verb');
  if (winsMaterial && mv?.captured && prevCapture?.square) {
    const got = REVIEW_PIECE_VALUE[mv.captured] ?? 0;
    // Taking back on the square the opponent just captured on, for no more
    // than they took: that is the second half of a trade, not a win.
    if (mv.to === prevCapture.square && got <= prevCapture.net) geo = null;
  }
  // STRONG, unambiguous geometry is the point — fork / real pin / check / mate /
  // a winning capture. Say it. A capture is a count ("wins a pawn"), which
  // names no owner a later pass could seat on the wrong side (walk 6 sweep:
  // "Your opponent won their pawn on c5" about the student's own pawn).
  if (geo && !geo.startsWith('attacks') && !geo.startsWith('pins the pawn')) return geo;
  // A bare tempo-attack ("attacks the pawn on e5" for a developing knight, where
  // the pawn is defended) or a pawn-to-piece x-ray "pin" is technically true but
  // shallow — for a quiet developing move the real teaching point is the
  // development + the centre. Prefer that when there is one; fall back to the
  // weak read only if there's no positional point to name.
  return quietPurposePhrase(fenBefore, san, moverColor, 'mover') ?? geo;
}

/**
 * describeSacrifice — names a move that gives NET material as a sacrifice
 * ("sacrifices the knight on d5"). Pure board truth (G3): the mover captures
 * `capturedVal`, the opponent wins back `seeGain` on the landing square, and the
 * move is a sacrifice only when the opponent's take exceeds what was captured
 * (net material handed over) — so an even recapture/trade is NEVER called a sac.
 *
 * Soundness is NOT decided here — a hang and a brilliant decoy sac look
 * identical on this one ply; the DIFFERENCE is the follow-up, which lives in the
 * classification (brilliant/great = the engine sees the compensation) or the
 * eval. Callers gate on that: the review names a sacrifice only on a move the
 * engine already judged strong (David 2026-07-10: a deflection sac hangs a piece
 * ON PURPOSE — don't silence its WHY, and don't lie and call it development).
 */
export function describeSacrifice(
  fenBefore: string,
  san: string,
): string | null {
  try {
    const b = new Chess(fenBefore);
    const mv = b.move(san);
    if (!mv) return null;
    // ONE RULE (`factStakes.isSacrifice`) — with no engine reply in hand it
    // asks for a piece's worth handed over, as this always did.
    if (isSacrifice(fenBefore, san, null, null)) {
      return `sacrifices the ${REVIEW_PIECE_NAME[mv.piece]} on ${mv.to}`;
    }
    return null;
  } catch {
    return null;
  }
}

const ESCAPE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/**
 * A move whose point is that the piece was LOST where it stood: attacked by a
 * cheaper piece, or attacked and undefended — and it lands safe. Walk 5 (S3b):
 * on the student's own mistake the engine's Nd5 rescued the knight the e5 pawn
 * was hitting, and "Explain why" said only "The engine plays Nd5", because
 * neither the geometry nor the quiet-purpose computer has a word for getting
 * out of an attack. Board-computed (chess.js attackers + the pin-aware
 * `landingIsSafe`); null for a capture, which the geometry already names.
 */
export function describeEscape(fenBefore: string, san: string): string | null {
  try {
    const before = new Chess(fenBefore);
    const mv = before.move(san);
    if (!mv || mv.captured || mv.piece === 'k' || mv.piece === 'p') return null;
    const board = new Chess(fenBefore);
    const enemy: 'w' | 'b' = mv.color === 'w' ? 'b' : 'w';
    const attackers = board.attackers(mv.from, enemy);
    if (attackers.length === 0) return null;
    const own = ESCAPE_VALUE[mv.piece] ?? 0;
    const cheapest = attackers
      .map((sq) => board.get(sq))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .sort((a, b) => (ESCAPE_VALUE[a.type] ?? 0) - (ESCAPE_VALUE[b.type] ?? 0))[0];
    if (!cheapest) return null;
    const defended = board.attackers(mv.from, mv.color).length > 0;
    const lost = (ESCAPE_VALUE[cheapest.type] ?? 0) < own || !defended;
    if (!lost) return null;
    // "Safe" only when the landing really is — on the walk's own position
    // White can still trade on d5, so there the escape is stated plain.
    const safe = landingIsSafe(before.fen(), mv.to) ? ` to a safe square on ${mv.to}` : '';
    return `takes the ${REVIEW_PIECE_NAME[mv.piece]} on ${mv.from} out of the ${REVIEW_PIECE_NAME[cheapest.type]}'s attack${safe}`;
  } catch {
    return null;
  }
}

/**
 * assembleEngineReasoning — "why does the engine like this move?" / "walk me
 * through Stockfish's line" (David 2026-07-10: "get the coach deciphering why
 * Stockfish likes a move… coach is master of all now"). The engine's REASONING
 * IS its principal variation: we WALK the PV and name what each of the engine's
 * moves achieves, ending on the eval verdict. Every clause is computed from the
 * board (`describeMoveGeometry`) + the engine (PV + eval) — the LLM decides
 * nothing (G0). Unlike `assembleMoveEvalAnswer` (names the move + eval only)
 * this explains the WHY: it walks the forced line move-by-move so the student
 * sees the engine's proof, not just its verdict.
 *
 * `pvSan` is the PV from the CURRENT position: index 0 = the engine's move,
 * 1 = the opponent's reply, 2 = the engine's follow-up, 3 = reply, … Returns
 * null on an illegal/empty PV (empty > generic > invented); degrades to just the
 * best move's geometry + eval when the PV is a single move.
 */
export function assembleEngineReasoning(opts: {
  fenBefore: string;
  pvSan: ReadonlyArray<string>;
  /** Side to move in `fenBefore` — whose move the engine's line begins with. */
  moverColor: 'white' | 'black';
  /** White-perspective eval at the end of the line (LiveState convention). */
  evalCp?: number | null;
  mateIn?: number | null;
  studentSide?: 'white' | 'black';
  /** How many of the ENGINE's follow-up moves to narrate past the first (default
   *  2 — a real walk without a wall of text). */
  maxFollowUps?: number;
}): GroundedAnswer | null {
  if (!opts.pvSan || opts.pvSan.length === 0) return null;
  const mc: 'w' | 'b' = opts.moverColor === 'white' ? 'w' : 'b';

  // Advance a board through the PV, snapshotting the FEN BEFORE each ply so the
  // geometry of each move is computed from the right position.
  let board: Chess;
  try {
    board = new Chess(opts.fenBefore);
  } catch {
    return null;
  }
  interface Ply { san: string; fenBefore: string; isMover: boolean; }
  const plies: Ply[] = [];
  for (let i = 0; i < opts.pvSan.length; i += 1) {
    const fenBeforePly = board.fen();
    let mv;
    try {
      mv = board.move(opts.pvSan[i]);
    } catch {
      break; // PV move illegal from here — stop the line cleanly.
    }
    if (!mv) break;
    plies.push({ san: mv.san, fenBefore: fenBeforePly, isMover: mv.color === mc });
  }
  if (plies.length === 0 || !plies[0].isMover) return null;

  const clauses: string[] = [];

  // 1) THE ENGINE'S MOVE — what it does on the board. Concrete geometry first
  //    (fork/pin/mate/capture); for a QUIET move (h3, b4, O-O) describeMoveGeometry
  //    is null, so fall back to the positional fundamental (luft / space /
  //    prophylaxis / development / center) — the same shared leaf the "Why?"
  //    button uses — so a quiet best move gets a real idea, not a bare "the
  //    engine plays h3" (coach audit 2026-09-11, chat-why depth).
  // The student's own move reads the ONE why-best computer first.
  const moverMate = typeof opts.mateIn === 'number' ? opts.mateIn * (mc === 'w' ? 1 : -1) : null;
  const firstReason =
    ((opts.studentSide ?? opts.moverColor) === opts.moverColor
      ? bestMoveReason(plies[0].fenBefore, plies[0].san, mc, { mateIn: moverMate != null && moverMate > 0 ? moverMate : null, prevCapture: null })
      : null)
    ?? describeMoveGeometry(plies[0].fenBefore, plies[0].san, opts.moverColor)
    ?? describeEscape(plies[0].fenBefore, plies[0].san)
    ?? quietPurposePhrase(plies[0].fenBefore, plies[0].san, opts.moverColor, 'mover');
  clauses.push(
    firstReason
      ? `The engine plays ${plies[0].san} — it ${firstReason}.`
      : `The engine plays ${plies[0].san}.`,
  );

  // 2..N) WALK THE LINE — each subsequent ENGINE move, framed by the opponent's
  //   reply that precedes it ("if <reply>, then <engine move> <geometry>").
  const maxFollow = Math.max(0, opts.maxFollowUps ?? 2);
  let narrated = 0;
  let lastSaid = 0;
  for (let i = 1; i < plies.length && narrated < maxFollow; i += 1) {
    if (!plies[i].isMover) continue; // opponent ply — used only as setup below
    lastSaid = i;
    const reply = plies[i - 1]; // the opponent's move immediately before
    const geo = describeMoveGeometry(plies[i].fenBefore, plies[i].san, opts.moverColor);
    if (reply && !reply.isMover) {
      clauses.push(
        geo
          ? `If ${reply.san}, then ${plies[i].san} — it ${geo}.`
          : `If ${reply.san}, then ${plies[i].san}.`,
      );
    } else if (geo) {
      clauses.push(`Then ${plies[i].san} — it ${geo}.`);
    }
    narrated += 1;
  }

  // Final) THE VERDICT — the eval from the student's POV.
  const ss = opts.studentSide ?? opts.moverColor;
  const studentEvalCp = opts.evalCp == null ? null : (ss === 'white' ? opts.evalCp : -opts.evalCp);
  const studentMate = opts.mateIn == null ? null : (ss === 'white' ? opts.mateIn : -opts.mateIn);
  const ev = evalPhrase(studentEvalCp, studentMate, ss, opts.studentSide ?? null);
  if (ev) clauses.push(`${cap(ev)}.`);

  const first = plies[0];
  let fromTo: { from: string; to: string } | null = null;
  try {
    const probe = new Chess(opts.fenBefore);
    const mv = probe.move(first.san);
    if (mv) fromTo = { from: mv.from, to: mv.to };
  } catch { /* arrow optional */ }

  return {
    facts: clauses.join(' '),
    bestMoveSan: first.san,
    bestMoveFromTo: fromTo,
    sources: ['board:chess.js', 'engine:stockfish'],
    // The moves the words just walked ("Kf2 … If Rxg5, then Nb5+"), so "show
    // me" plays exactly what was said (hard walk 2026-10-10, Setup trainer).
    ...(lastSaid >= 2 ? (() => {
      const w = walkableLine(opts.fenBefore, plies.slice(0, lastSaid + 1).map((p) => p.san), first.san);
      return w ? { lines: [w] } : {};
    })() : {}),
  };
}

interface MoveOrderExplanation {
  /** Grounded prose: why the better order is stronger (+ the cost of the wrong
   *  order when a refutation is supplied). */
  text: string;
  /** Mechanism behind the better move, for telemetry / board-demo selection. */
  mechanism: 'check' | 'pin' | 'tempo' | 'material';
}

/**
 * explainMoveOrder — the grounded "why THIS move first" comparator (David
 * 2026-06-27: "WHY moving my bishop out before bringing the queen to the
 * attack was best — do we have the geometry?"). Same pieces, different order;
 * one order is stronger because the better move makes a threat the wrong order
 * squanders. Names the MECHANISM purely from the board: it comes with CHECK,
 * it PINS an enemy piece to a bigger one, it develops with a TEMPO (attacks an
 * enemy piece), or it wins MATERIAL (SEE). The engine's eval delta (computed
 * by the caller) is what decides the order is better; this names WHY. When a
 * refutation to the worse move is supplied, the cost of the wrong order is
 * spelled out too. Returns null when a move is illegal or no concrete
 * mechanism is found — empty > generic > invented (G3).
 */
export function explainMoveOrder(opts: {
  fenBefore: string;
  betterSan: string;
  worseSan: string;
  moverColor: 'white' | 'black';
  /** Opponent's best reply to the WORSE move (engine PV ply 1), if known. */
  worseRefutationSan?: string | null;
}): MoveOrderExplanation | null {
  const { fenBefore, betterSan, worseSan, moverColor, worseRefutationSan } = opts;

  let mv;
  const c = new Chess(fenBefore);
  try {
    mv = c.move(betterSan);
  } catch {
    return null;
  }
  if (!mv) return null;
  // The worse move must also be legal from the SAME position (it's an
  // alternative order, not a fantasy) — verify on a fresh board.
  try {
    const probe = new Chess(fenBefore);
    if (!probe.move(worseSan)) return null;
  } catch {
    return null;
  }

  const to = mv.to;
  let mechanism: MoveOrderExplanation['mechanism'];
  let whyBetter: string;

  if (c.inCheck()) {
    mechanism = 'check';
    whyBetter = `playing ${betterSan} first comes with check, forcing the reply`;
  } else {
    const pin = (mv.piece === 'b' || mv.piece === 'r' || mv.piece === 'q')
      ? findPinFrom(c, to, mv.piece, moverColor)
      : null;
    if (pin) {
      mechanism = 'pin';
      whyBetter = `playing ${betterSan} first pins the ${REVIEW_PIECE_NAME[pin.pinnedPiece]} on ${pin.pinned} to the ${REVIEW_PIECE_NAME[pin.rearPiece]} on ${pin.rear}`;
    } else {
      const captured = mv.captured;
      // seeGain(c, to) = what the OPPONENT wins back by recapturing on `to`.
      // A genuine material win means they can't recapture profitably (≤ 0).
      const oppRecapGain = captured ? legalSeeGain(c.fen(), to) : 1; // opponent to move (pin-aware)
      const attack = bestAttackFrom(c, to, moverColor);
      if (captured && oppRecapGain <= 0) {
        mechanism = 'material';
        whyBetter = `playing ${betterSan} first ${afterCaptureSan({ kind: 'nets', captured, free: false, gave: null }, 'verb')}`;
      } else if (attack) {
        mechanism = 'tempo';
        whyBetter = `playing ${betterSan} first develops with a threat — it attacks the ${REVIEW_PIECE_NAME[attack.piece]} on ${attack.square}, so the opponent must respond instead of freeing their game`;
      } else {
        return null; // no concrete geometry — stay silent
      }
    }
  }

  // Cost of the wrong order, when the engine gave us the refutation.
  let cost: string | null = null;
  if (worseRefutationSan) {
    try {
      const w = new Chess(fenBefore);
      if (w.move(worseSan)) {
        const reply = w.move(worseRefutationSan);
        if (reply) {
          // Seated: the opponent is "they", never a colour (the one
          // perspective — a colour as the subject is the kind-A defect).
          if (w.inCheck()) {
            cost = `play ${worseSan} first and they hit back with ${worseRefutationSan}, check`;
          } else if (reply.captured) {
            // Their capture is said once, by its SAN; what it costs follows.
            cost = `play ${worseSan} first and they get ${worseRefutationSan}, costing you the ${REVIEW_PIECE_NAME[reply.captured]}`;
          } else {
            cost = `play ${worseSan} first and they equalize with ${worseRefutationSan}`;
          }
        }
      }
    } catch { /* refutation didn't replay — drop the cost clause */ }
  }

  return { text: cost ? `${cap(whyBetter)}. ${openSentence(cost)}.` : `${cap(whyBetter)}.`, mechanism };
}

/**
 * assemblePlanAnswer — Phase 3 of the grounding inversion: plan / strategy
 * questions ("what's my plan?", "next three moves?"). The fact source is the
 * ENGINE's principal variation (`enginePlan.pvSan`, computed by Stockfish) —
 * real, legal, verified moves, NOT the LLM free-synthesizing a plan. This
 * replays the PV on the board (chess.js is the truth), extracts the student's
 * moves (the plan) + the opponent's expected replies, and packages them for
 * the voiceFacts chokepoint. The plan is built only when the student is to
 * move, so PV[0] is the student's move (even plies = student). Returns null
 * when the PV is empty or doesn't replay legally (never voices a bad line).
 */
export function assemblePlanAnswer(opts: {
  fen: string;
  pvSan: ReadonlyArray<string>;
  /** White-perspective centipawn eval of the line; null when forced mate. */
  evalCp: number | null;
  /** Mate distance in plies (signed, white-positive); null when not forced. */
  mateIn: number | null;
  studentSide: 'white' | 'black';
}): GroundedAnswer | null {
  if (!opts.pvSan || opts.pvSan.length === 0) return null;
  let chess: Chess;
  try {
    chess = new Chess(opts.fen);
  } catch {
    return null;
  }
  const moves: Array<{ san: string; from: string; to: string; isStudent: boolean }> = [];
  for (let i = 0; i < opts.pvSan.length; i += 1) {
    let mv;
    try {
      mv = chess.move(opts.pvSan[i]);
    } catch {
      break; // PV diverged from legality — stop at the last legal ply.
    }
    if (!mv) break;
    moves.push({ san: mv.san, from: mv.from, to: mv.to, isStudent: i % 2 === 0 });
  }
  if (moves.length === 0) return null;

  const studentMoves = moves.filter((m) => m.isStudent).map((m) => m.san);
  const firstReply = moves.find((m) => !m.isStudent)?.san ?? null;

  const parts: string[] = [];
  if (studentMoves.length === 1) {
    parts.push(`Your plan starts with ${studentMoves[0]}.`);
  } else {
    parts.push(`Your plan: ${studentMoves[0]}`);
    const rest = studentMoves.slice(1);
    parts[parts.length - 1] += `, then ${rest.join(', then ')}.`;
  }
  if (firstReply) parts.push(`The opponent's most likely reply is ${firstReply}.`);

  // PV eval is white-perspective; convert to the student's POV for the phrase.
  const studentEvalCp = opts.evalCp == null ? null : (opts.studentSide === 'white' ? opts.evalCp : -opts.evalCp);
  const studentMateIn = opts.mateIn == null ? null : (opts.studentSide === 'white' ? opts.mateIn : -opts.mateIn);
  const evalText = evalPhrase(studentEvalCp, studentMateIn, opts.studentSide, opts.studentSide);
  if (evalText) parts.push(`${openSentence(evalText)}.`);

  const first = moves[0];
  return {
    facts: parts.join(' '),
    bestMoveSan: first.san,
    bestMoveFromTo: { from: first.from, to: first.to },
    sources: ['engine:stockfish', 'board:chess.js'],
  };
}

// ═══ METHOD — "what should I be thinking about?", "how do I approach this?",
// "what's the process here?" (PLAN §E1b, prod 2026-09-22). ═══

/**
 * assembleMethodAnswer — HOW TO THINK in this position, computed, and NEVER the
 * best move. The student asked for the routine, so the answer is the routine
 * run on THIS board, every clause a computed fact (G0/G3):
 *   1. AM I SAFE? — is anything of yours hanging right now (`findHangingBySee`)?
 *   2. MY FORCING MOVES — the checks and captures that actually exist here
 *      (`findForcingCandidates`), listed in CCT order as a scan, not an answer;
 *   3. CANDIDATES — the levers to compare (a pawn break, the worst piece);
 *   (which steps, their order and their names come from `THINKING_STEPS`)
 *   4. THE HABIT — the one `methodBeat` earns for this moment, closing the
 *      answer the way it closes a review beat (G4.5.16).
 * `engineBestSan` steers ONLY the habit choice (is the move that is there a
 * forcing one?) — it is never spoken. The student asked how to find the move;
 * handing it over would answer a different question.
 *
 * `tier: 'critical'` is DECLARED, not measured: the student asked for the
 * routine, so the candidate-discipline habit is owed here whatever the
 * importance computer would say about the moment. That is the one place a
 * caller may assert the tier — it is the student's own request, not a bar.
 */
/** HOW TO FIND A PLAN (David 2026-10-15: "Make sure coach can answer in chat
 *  how to find a plan"). On a board: the three questions answered there, then
 *  the plan and why it comes first (the plan computer's own answer). With no
 *  board: the method itself, as a habit to carry to any position. */
export const PLAN_METHOD_GENERAL = 'To find a plan, ask three things, in order. Where is their weakness — a pawn no pawn of theirs can protect, a hole they can never cover, a king left in the centre? Which of your pieces is worst — the one doing the least? Where is your pawn break — the pawn move that opens lines for your pieces? The plan is the one that hits the biggest target: a king before a pawn, a pawn that queens before a pawn that is merely weak. Then ask how many moves it takes, and whether they can stop it.';
export function assemblePlanMethodAnswer(fen: string | null | undefined, studentColor: 'white' | 'black', bestUci: string | null): GroundedAnswer {
  const general: GroundedAnswer = { facts: PLAN_METHOD_GENERAL, bestMoveSan: null, bestMoveFromTo: null, sources: ['method:plan'] };
  if (!fen) return general;
  const plan = assembleBoardPlanAnswer(fen, studentColor, 'me', bestUci);
  if (plan && /How do you find a plan\?/.test(plan.facts)) return plan;
  const read = methodRead(fen, studentColor === 'white' ? 'w' : 'b');
  if (!read) return plan ?? general;
  const answers = stripThink(methodLine(read, fen));
  return { facts: `${answers} ${plan ? plan.facts : 'None of those gives a target yet, so the plan is to improve your worst piece and wait for one.'}`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
}

export function assembleMethodAnswer(opts: {
  fen: string;
  studentColor: 'white' | 'black';
  engineBestSan: string | null;
  plyForVariety?: number;
}): GroundedAnswer | null {
  let chess: Chess;
  try { chess = new Chess(opts.fen); } catch { return null; }
  const me: 'w' | 'b' = opts.studentColor === 'white' ? 'w' : 'b';
  const studentToMove = chess.turn() === me;
  // THE ROUTINE IS THE ONE STEP VOCABULARY (2026-10-04): which steps this
  // answer runs, in what order and under what name, comes from
  // `THINKING_STEPS` — never a private list of section headings.
  const hanging = findHangingBySee(opts.fen).filter((h) => h.color === me);
  const RUN: Partial<Record<ThinkingStep, () => string>> = {
    // Am I safe? — what of mine can be won right now (SEE).
    'am-i-safe': () => (hanging.length > 0
      ? `${andList(hanging.map((h) => `your ${REVIEW_PIECE_NAME[h.piece]} on ${h.square}${h.defended ? ' (guarded, but it loses the exchange)' : ''}`))} ${hanging.length > 1 ? 'are' : 'is'} ${hanging.every((h) => h.defended) ? 'losing material' : 'hanging'} right now — that has to be answered before anything else.`
      : `nothing of yours can be won right now, so their last move was about position, not material — ask what it prepares.`),
    // My forcing moves (only meaningful on the student's move).
    'forcing-moves': () => {
      if (!studentToMove) return `it's their move — while they think, list the checks and captures they'll have next, so nothing lands as a surprise.`;
      const forcing = findForcingCandidates(opts.fen);
      const checks = forcing.filter((f) => f.kind === 'check').map((f) => f.san);
      const caps = forcing.filter((f) => f.kind === 'capture').map((f) => f.san);
      if (checks.length === 0 && caps.length === 0) return `there are no checks or captures on the board, so this is a quiet decision — nothing forces, so the plan decides.`;
      const bits: string[] = [];
      if (checks.length) bits.push(`checks ${andList(checks)}`);
      if (caps.length) bits.push(`captures ${andList(caps)}`);
      return `${sentenceEach(bits)} Look at each of those, in that order, before any quiet move.`;
    },
    // Candidates: the levers to compare.
    candidates: () => {
      const levers: string[] = [];
      if (studentToMove) {
        let breaks: string[] = [];
        try { breaks = findPawnBreaks(opts.fen); } catch { breaks = []; }
        if (breaks.length) levers.push(`the pawn break${breaks.length > 1 ? 's' : ''} ${orList(breaks)}`);
      }
      const worst = worstPieceNote(opts.fen, me);
      if (worst) levers.push(`improving your ${REVIEW_PIECE_NAME[worst.piece]} on ${worst.square}`);
      return levers.length > 0
        ? `name two or three and compare them — ${andList(levers)} ${levers.length > 1 ? 'are' : 'is'} where to start.`
        : `name two or three before you calculate any one of them.`;
    },
  };
  const steps: string[] = [];
  for (const step of THINKING_STEP_ORDER) {
    const run = RUN[step];
    if (!run) continue;
    const name = THINKING_STEPS[step].name;
    const body = run();
    // "Am I safe? Nothing of yours…" — a question name is answered; a label
    // name is followed by a colon ("My forcing moves: in order…").
    steps.push(name.endsWith('?') ? `${name} ${openSentence(body)}` : `${name}: ${body}`);
  }

  // 4 — THE HABIT this moment earns (the same computer the live briefing uses).
  // `realChoice: false` — step 3 above IS the candidate-discipline beat, so the
  // habit computer may add only the threat-first / forcing-scan habits (walk
  // 2026-09-23: the routine said "name two or three" twice in one answer).
  const habit = liveMethodBeatFor({
    bestSan: opts.engineBestSan,
    threatStanding: hanging.length > 0,
    isStudentMove: true,
    realChoice: false,
    tier: 'critical',
  }, opts.plyForVariety ?? (Number.parseInt(opts.fen.split(' ')[5] ?? '0', 10) || 0));
  if (habit) steps.push(habit);

  return {
    facts: `Here's the routine for this position. ${steps.join(' ')}`,
    bestMoveSan: null, bestMoveFromTo: null,
    sources: ['board:chess.js'],
  };
}

// ═══ HINT — "give me a hint" (PLAN §E4). ═══

/**
 * assembleHintAnswer — the piece + the goal, the SQUARE WITHHELD (the honesty
 * contract, 2026-08-13), plus the computed WHY in its imperative form
 * (`strategicWhyImperative` never names the SAN, so it teaches the idea without
 * handing over the move). Null only when the engine move does not parse on
 * this board — the caller then speaks `hintUnavailableReason`, never the stock
 * refusal (PostHog 30d: 47% of hint asks were answered "I can't verify that
 * precisely").
 */
export function assembleHintAnswer(opts: { fen: string; bestMoveUci: string; moverColor: 'white' | 'black' }): GroundedAnswer | null {
  let board: Chess;
  try { board = new Chess(opts.fen); } catch { return null; }
  const from = opts.bestMoveUci.slice(0, 2) as Square;
  const piece = board.get(from);
  if (!piece) return null;
  let mv;
  try { mv = board.move({ from, to: opts.bestMoveUci.slice(2, 4), promotion: 'q' }); } catch { mv = null; }
  if (!mv) return null;
  const castles = mv.san === 'O-O' || mv.san === 'O-O-O';
  const flavor = mv.captured
    ? 'there is something it can win'
    : castles ? 'think about king safety' : 'it has a better square waiting';
  // The WHY is spoken only when it keeps the secret: a fundamental that names
  // the destination square ("push to e4") would hand over the move.
  const to = opts.bestMoveUci.slice(2, 4);
  const whyRaw = strategicWhyImperative(opts.fen, mv.san, opts.moverColor);
  const why = whyRaw && !new RegExp(`\\b${to}\\b`, 'i').test(whyRaw) ? whyRaw : null;
  const whyClause = why ? ` The idea: ${why.replace(/[.!?]+$/, '')}.` : '';
  const facts = `Here's your hint: look at your ${REVIEW_PIECE_NAME[piece.type] ?? 'piece'}${castles ? '' : ` on ${from}`} — ${flavor}.${whyClause} Where does it want to go?`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'] };
}

/** The CONCRETE reason a hint cannot be given — computed from what is missing,
 *  never the generic refusal. */
export function hintUnavailableReason(opts: { hasFen: boolean; hasEngineMove: boolean }): string {
  if (!opts.hasFen) return "There's no position on the board for me to hint at — start a game or set one up and ask again.";
  if (!opts.hasEngineMove) return "There's no engine read on this position yet — ask again in a moment, or ask for the plan, which is computed from the board.";
  return "The engine's move doesn't match this board — make a move or ask again to re-read it.";
}

/**
 * assembleTacticsAnswer — Phase 2 of the grounding inversion: tactics / danger
 * questions ("is anything hanging?", "what's the threat?", "is there a fork?").
 * The `liveTacticsContext` engine has ALREADY computed everything — the fork
 * descriptions, the hanging pieces, the mate-in-one — deterministically from
 * the FEN. So this just SELECTS the relevant facts and packages them for the
 * voiceFacts chokepoint. The LLM decides nothing; it voices these descriptions.
 * Returns null when there's no concrete tactic (caller takes the one fallback).
 */
export function assembleTacticsAnswer(
  tactics: TacticsLiveContext,
  studentColor: 'white' | 'black',
  ask?: string | null,
): GroundedAnswer | null {
  const sc: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
  const parts: string[] = [];

  // QUESTION-AWARE (David 2026-09-09 critical audit): "is there a fork?" / "can
  // I win material?" ask about an OPPORTUNITY for the student — the old code
  // voiced whatever tactic existed (e.g. the student's OWN hanging pawn, a
  // DANGER), which read as a non-answer. When the ask is an opportunity/motif
  // question, lead with the student's shots and, if there are none, say so
  // honestly rather than deflecting.
  const t = (ask ?? '').toLowerCase();
  const motifM = /\b(fork|pin|skewer|discovered|double\s+attack|combination|sacrifice|windmill|deflection|overload)\b/.exec(t);
  const opportunityAsk =
    /\b(can\s+i\s+win|winning\s+(?:move|shot|tactic)|free\s+material|win\s+material|do\s+i\s+have\s+(?:a\s+)?(?:tactic|fork|shot|combination))\b/.test(t) ||
    /\b(?:is\s+there|any|do\s+i\s+have)\b[\s\S]{0,24}\b(?:fork|pin|skewer|tactic|combination|shot|winning\s+move)\b/.test(t) ||
    (!!motifM && /\b(is\s+there|any|do\s+i\s+have|can\s+i|available)\b/.test(t));
  if (opportunityAsk) {
    if (tactics.boardFacts?.mateInOne) parts.push(`Yes — checkmate in one: ${tactics.boardFacts.mateInOne}.`);
    // EVERY computed shot, not the first two (G4.5). Duplicate sentences are
    // collapsed — that is subsumption (one claim, said once), not a cap.
    const said = new Set(parts);
    const push = (d: string | undefined) => { if (!d) return; const line = `${d}.`; if (!said.has(line)) { said.add(line); parts.push(line); } };
    for (const o of tactics.opportunities) push(o.spoken ?? undefined);
    for (const im of tactics.immediate) push(im.description);
    if (parts.length > 0) {
      return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'] };
    }
    // Honest no — name the motif asked, and flag a standing danger if one
    // exists so "no shot" is never mistaken for "all clear".
    const motif = motifM ? motifM[1] : 'winning tactic';
    // Board-verified against the package's own fen (see the note in
    // assemblePositionAssessment) — a danger we cannot see is not named.
    const danger = tactics.hanging.find((h) => h.color === sc && pieceIsOn(tactics.fen, h.square, h.piece, h.color));
    const dangerNote = danger ? ` And watch your ${REVIEW_PIECE_NAME[danger.piece] ?? danger.piece} on ${danger.square} — it's loose.` : '';
    return {
      facts: `No ${motif} for you here right now — nothing of theirs is loose to win.${dangerNote}`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'],
    };
  }

  // Most urgent: a forced mate-in-one for the side to move.
  if (tactics.boardFacts?.mateInOne) {
    parts.push(`There is checkmate in one: ${tactics.boardFacts.mateInOne}.`);
  }
  // THE COMPUTED CONCEPT first (David 2026-09-14): the ranked lead concept from
  // the same analysis carries the instance AND the invariant ("Knight on d5
  // forks … — a fork hits two targets at once …"), already gate-clean. It
  // supersedes the bare description of the same tactic below (no double-speak).
  const leadConcept = tactics.concepts?.[0];
  const spokenConceptId = leadConcept?.source === 'tactic' ? leadConcept.id : null;
  if (leadConcept && leadConcept.source !== 'positional') parts.push(seatedSentence(leadConcept.full, leadConcept.boardFen ?? tactics.fen, sc));
  // Immediate tactics on the board now — voice the engine's own descriptions
  // (skipping the one the concept sentence already taught).
  for (const t of tactics.immediate) {
    if (t.description && t.type !== spokenConceptId) parts.push(`${seatedSentence(t.description, tactics.fen, sc)}.`);
  }
  // The STUDENT's pieces left hanging — warn concretely. Every claim is
  // verified against the package's own fen before it is made: a hanging entry
  // whose square does not hold that piece is not spoken (David 2026-09-19).
  for (const h of tactics.hanging.filter((p) => p.color === sc && pieceIsOn(tactics.fen, p.square, p.piece, p.color))) {
    parts.push(ownHangingLine(REVIEW_PIECE_NAME[h.piece] ?? h.piece, h.square));
  }
  // Nothing concrete yet → surface the top threat, then the top opportunity.
  // Future tactics speak their `spoken` form — the moves that build them —
  // never the bare description re-seated on the CURRENT board (F9).
  if (parts.length === 0 && tactics.threats[0]?.spoken) {
    parts.push(`Watch out — ${tactics.threats[0].spoken}.`);
  }
  if (parts.length === 0 && tactics.opportunities[0]?.spoken) {
    parts.push(`You have a shot: ${tactics.opportunities[0].spoken}.`);
  }

  if (parts.length === 0) return null;
  return {
    facts: parts.join(' '),
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: ['engine:stockfish', 'board:chess.js'],
  };
}

/**
 * assembleMasterPlayAnswer — Phase 4 of the grounding inversion: "how do
 * masters play this?" / "what's the most popular move?". The master-play
 * lookup (`masterPlayLookup`, the Lichess explorer / local DB) has ALREADY
 * computed the top moves with their game counts + White/draw/Black splits.
 * This SELECTS the top few and packages them for the voiceFacts chokepoint —
 * the LLM voices the real frequencies, it never invents "masters play X 55%".
 * Returns null when there's no master data (caller falls through).
 */
export function assembleMasterPlayAnswer(current: MasterPlayResult): GroundedAnswer | null {
  if (current.source === 'none' || current.moves.length === 0) return null;
  const fmt = (n: number): string => n.toLocaleString('en-US');
  // A BAR, NOT A CAP (G4.5/G4.5.1): every move masters actually play here is
  // named — the one rule, `realMasterMoves` (2% of the games, the leader always).
  const top = realMasterMoves(current.moves, current.totalGames);
  const lead = top[0];
  const leadWhite = Math.round(lead.whitePct * 100);
  const leadDraw = Math.round(lead.drawPct * 100);
  const leadBlack = Math.round(lead.blackPct * 100);
  // The LOCAL masters DB carries no per-move W/D/L splits — every pct is 0
  // and the old phrasing spoke "White wins 0%, draws 0%, Black wins 0%" on
  // 1.3M games (proof run proof-msrqv0s8). Unknown splits are OMITTED, never
  // manufactured (G0: only computed facts get voiced).
  const hasSplits = leadWhite + leadDraw + leadBlack > 0;
  const parts: string[] = [
    `The most popular master move here is ${lead.san}, played in ${fmt(lead.games)} game${lead.games === 1 ? '' : 's'}` +
      (hasSplits ? ` (White wins ${leadWhite}%, draws ${leadDraw}%, Black wins ${leadBlack}%).` : `.`),
  ];
  const others = top.slice(1);
  if (others.length > 0) {
    parts.push(`Masters also play ${andList(others.map((m) => `${m.san} (${fmt(m.games)} games)`))}.`);
  }

  let fromTo: { from: string; to: string } | null = null;
  if (lead.uci && lead.uci.length >= 4) {
    fromTo = { from: lead.uci.slice(0, 2), to: lead.uci.slice(2, 4) };
  }

  return {
    facts: parts.join(' '),
    bestMoveSan: lead.san,
    bestMoveFromTo: fromTo,
    sources: ['master-games:lichess'],
  };
}

/** Did the pro (playing `studentSide`) WIN this game? Lenient on the result
 *  string shape ("1-0" / "0-1" / "win" / "1/2-1/2"). */
function proWonGame(result: string, studentSide: 'white' | 'black'): boolean {
  const r = result.trim().toLowerCase();
  if (r.includes('1/2') || r === 'draw' || r === '=') return false;
  if (studentSide === 'white') return r.startsWith('1-0') || r === 'win' || r === '1';
  return r.startsWith('0-1') || r === 'win' || r === '0';
}

/**
 * assemblePlayerGamesAnswer — Phase 4 (pro-game references): "how does <pro>
 * play this?" / "show me <pro>'s games here". The fact source is the player's
 * REAL game corpus (`pro-game-references.json` → `LivePlayerGamesContext`,
 * already loaded into liveState by coachService), NOT the LLM. This voices the
 * real count + a standout game (highest-rated-opponent win, else the
 * highest-rated game) — opponent, rating, result, the named variation — all
 * board-true from the reference. Returns null when there are no games (caller
 * falls through). The LLM never invents a "<pro> plays X" game.
 */
export function assemblePlayerGamesAnswer(ctx: LivePlayerGamesContext): GroundedAnswer | null {
  if (!ctx.games || ctx.games.length === 0) {
    // Honest empty for a NAMED player we simply don't have games for in this
    // line — never invent, never show a different pro's games (David 2026-07-10:
    // "how does GothamChess play this line" couldn't be answered).
    if (ctx.requestedPlayerName) {
      return {
        facts: `None of ${ctx.requestedPlayerName}'s games in the ${ctx.openingName} are in the data.`,
        bestMoveSan: null,
        bestMoveFromTo: null,
        sources: [`player-games:${ctx.playerId ?? 'pro'}`],
      };
    }
    return null;
  }
  const player = ctx.games[0].player;
  // Prefer a win over the strongest opponent; else just the strongest opponent.
  const ranked = [...ctx.games].sort((a, b) => (b.opponentRating ?? 0) - (a.opponentRating ?? 0));
  const standout = ranked.find((g) => proWonGame(g.result, g.studentSide)) ?? ranked[0];

  const total = ctx.totalAvailable || ctx.games.length;
  const parts: string[] = [
    `${player} has ${total} reference game${total === 1 ? '' : 's'} in the ${ctx.openingName}.`,
  ];
  const won = proWonGame(standout.result, standout.studentSide);
  const oppRating = standout.opponentRating ? ` (${standout.opponentRating})` : '';
  const variation = standout.variationLabel ? ` in the ${standout.variationLabel}` : '';
  if (won) {
    parts.push(`In a standout, ${player} beat ${standout.opponent}${oppRating}${variation}.`);
  } else {
    parts.push(`One notable game was against ${standout.opponent}${oppRating}${variation}.`);
  }

  return {
    facts: parts.join(' '),
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: [`player-games:${ctx.playerId ?? 'pro'}`],
  };
}

/**
 * assembleEndgameAnswer — Phase 5 (endgame): "can I win this?" / "is this a
 * draw?" / "how do I hold this ending?". The fact source is the SYZYGY
 * TABLEBASE (`lookupTablebase` via the `/api/lichess-tablebase` proxy) — literal
 * mathematical truth for ≤7-piece endings, the strongest grounding there is.
 * The caller does the (async) lookup; this packages the verdict from the
 * STUDENT's perspective for the voiceFacts chokepoint. Returns null on an
 * uncertain category (`maybe-*` / `unknown`) so the coach never voices a guess.
 */
export function assembleEndgameAnswer(opts: {
  result: TablebaseLookupResult;
  studentColor: 'white' | 'black';
}): GroundedAnswer | null {
  const { result, studentColor } = opts;
  if (result.checkmate) {
    return { facts: 'This position is already checkmate.', bestMoveSan: null, bestMoveFromTo: null, sources: ['tablebase:syzygy'] };
  }
  if (result.stalemate || result.insufficientMaterial || result.whiteRelativeResult === 'draw' ||
      result.category === 'cursed-win' || result.category === 'blessed-loss') {
    const why =
      result.stalemate ? ' (stalemate)' :
      result.insufficientMaterial ? ' (insufficient material)' :
      (result.category === 'cursed-win' || result.category === 'blessed-loss') ? ' under the fifty-move rule' : '';
    return { facts: `By the tablebase, this endgame is a theoretical draw${why} with best play.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['tablebase:syzygy'] };
  }
  if (result.whiteRelativeResult === 'white-wins' || result.whiteRelativeResult === 'black-wins') {
    const studentWins =
      (result.whiteRelativeResult === 'white-wins' && studentColor === 'white') ||
      (result.whiteRelativeResult === 'black-wins' && studentColor === 'black');
    const mate = typeof result.dtm === 'number' ? ` — mate in ${Math.abs(result.dtm)}` : '';
    const facts = studentWins
      ? `By the tablebase, this endgame is a win for you with best play${mate}.`
      : `By the tablebase, this endgame is lost for you with best play${mate} — your goal is to make it as hard as possible.`;
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['tablebase:syzygy'] };
  }
  return null; // maybe-win / maybe-loss / unknown → don't voice a guess.
}

/**
 * assembleConceptAnswer — Phase 5 (concepts): "what's a fork?", "explain
 * zwischenzug", "what does zugzwang mean?". The fact source is the injected
 * book corpus (`chess-concepts.json` — Capablanca / Lasker / Staunton / …),
 * NEVER the LLM's training memory. The caller detects the concept + looks it
 * up (chessConceptService); this packages the real book passage (or the
 * curated fallback definition) for the voiceFacts chokepoint, with the source
 * recorded. Returns null when the concept carries neither a passage nor a
 * fallback (caller falls through). Takes the first 2 sentences of the passage
 * so the voiced answer stays concise + grounded in the actual text.
 */
// ── ENDGAME TECHNIQUE (P-V.1) — teach a named endgame technique from the
// hand-authored lesson catalog. The rule + why + history are curator-authored,
// FEN-verified content (G0/G3 — the model only phrases them). Distinct from the
// tablebase verdict (a LIVE ≤7-piece board): this answers a general "how do I
// win/hold X" with no board, or where the tablebase missed. The canonical FEN is
// carried through so a later step can walk the line (P-V.2).
/** The position each rule question is answered on: that material against a
 *  bare king. The answer is whatever `endgameConceptFor` says about it — the
 *  same sentence a live board with that material speaks, never a second copy. */
const RULE_POSITION: Record<Exclude<EndgameRuleMaterial, 'two-pawns'>, string> = {
  queen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1',
  rook: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
  'two-bishops': '4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1',
  'bishop-knight': '4k3/8/8/8/8/8/8/2B1K1N1 w - - 0 1',
  'two-knights': '4k3/8/8/8/8/8/8/1N2K1N1 w - - 0 1',
  bishop: '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',
  knight: '4k3/8/8/8/8/8/8/1N2K3 w - - 0 1',
};

/**
 * A board-free ENDGAME RULE ("can two knights checkmate?", "can a king stop two
 * pawns?") — computed, never recalled (G0). Mating material is answered on that
 * material against a bare king; two pawns get the rule `detectTwoPawnsVsKing`
 * computes, because whether the king can take one depends on where they stand
 * (d5 and e5 with the king on d7 fall; other set-ups do not).
 */
export function assembleEndgameRuleAnswer(material: EndgameRuleMaterial): GroundedAnswer | null {
  if (material === 'two-pawns') {
    const facts = twoPawnsPlacementRule();
    return facts ? { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['endgame:two-pawns-vs-king'] } : null;
  }
  // The question is how the material mates: the student holds it (White).
  const concept = endgameConceptFor(RULE_POSITION[material], 'w');
  if (!concept) return null;
  return { facts: concept.full, bestMoveSan: null, bestMoveFromTo: null, sources: [`concept:${concept.id}`] };
}

/** Two pawns against a lone king: WHERE the pawns must stand (David
 *  2026-10-01: "say it depends on pawn placement and then describe what that
 *  means — where the pawn needs to be"). Each placement is said only when
 *  `detectTwoPawnsVsKing` agrees on that exact board, so the examples cannot
 *  drift from the computer that judges live positions. */
function twoPawnsPlacementRule(): string | null {
  const board = (a: string, b: string): string => {
    const g: string[][] = Array.from({ length: 8 }, () => Array<string>(8).fill(''));
    const put = (sq: string, p: string): void => { g[8 - Number(sq[1])][sq.charCodeAt(0) - 97] = p; };
    put(a, 'P'); put(b, 'P'); put('h1', 'K'); put('a8', 'k');
    const rows = g.map((r) => { let out = ''; let e = 0; for (const x of r) { if (!x) e += 1; else { if (e) out += String(e); e = 0; out += x; } } if (e) out += String(e); return out; });
    return `${rows.join('/')} b - - 0 1`;
  };
  const holds = (a: string, b: string): boolean | null => {
    const r = detectTwoPawnsVsKing(board(a, b));
    return r ? r.selfDefending : null;
  };
  const parts: string[] = ['It depends on where the pawns stand.'];
  if (holds('d4', 'e5') && holds('d5', 'e6')) {
    parts.push('If one pawn protects the other — like d4 and e5 — the king cannot take the front one, and if it takes the back one, the front pawn runs out of its reach and queens.');
  }
  if (holds('b5', 'f5') && holds('b6', 'f6')) {
    parts.push('If they are far apart on the same rank — like b5 and f5 — the king can take one, but from that square it is outside the square of the other, which runs through.');
  }
  if (holds('d5', 'e5') === false) {
    parts.push('Side by side on the same rank — like d5 and e5 — neither protects the other, so the king can attack them; there your own king has to come and guard them.');
  }
  parts.push('The test every time: from the square where the king captures, is it still inside the square of the other pawn?');
  return parts.length > 2 ? parts.join(' ') : null;
}

/** A board the coach sets up to DEMONSTRATE the rule (David 2026-10-01: "set
 *  up the board a couple moves out and show how to do it") — the trainer plays
 *  it out from the tablebase, then the student tries. Only for material that
 *  WINS (a draw has nothing to show how to do); each was checked against the
 *  tablebase: queen mate in 15, rook 23, two bishops 29, bishop + knight 57,
 *  the protected pawn pair 33. */
const RULE_DEMO: Partial<Record<EndgameRuleMaterial, string>> = {
  queen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1',
  rook: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
  'two-bishops': '4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1',
  'bishop-knight': '4k3/8/8/8/8/8/8/2B1K1N1 w - - 0 1',
  'two-pawns': '8/8/2k5/4P3/3P4/8/8/7K w - - 0 1',
};
export function endgameRuleDemoFen(material: EndgameRuleMaterial): string | null {
  return RULE_DEMO[material] ?? null;
}

export function assembleEndgameTechniqueAnswer(opts: {
  name: string;
  rule: string;
  why: string;
  history?: string | null;
  tip?: string | null;
  fen?: string | null;
}): GroundedAnswer | null {
  const rule = opts.rule?.trim();
  const why = opts.why?.trim();
  if (!rule) return null;
  // The WHOLE mechanism (G4.5) — the old "keep it tight, first 2 sentences"
  // silently dropped the tail of an authored endgame explanation, which is
  // where the technique usually finishes. Brevity is the student's `brief`
  // verbosity setting, never a truncation here.
  const whyShort = why;
  const parts = [`${cap(opts.name)}: ${rule}`];
  if (whyShort) parts.push(whyShort);
  if (opts.history?.trim()) parts.push(opts.history.trim());
  if (opts.tip?.trim()) parts.push(opts.tip.trim());
  return {
    facts: parts.join(' '),
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: ['endgame:lesson'],
  };
}

/** THE ENDGAME AS A TOPIC ("tell me about the endgame", 2026-10-28): the
 *  app's own endgame principles, each rule as its lesson states it. With no
 *  board the chat asked "which position?"; with a board in the opening it said
 *  "you're not in an endgame yet" — the topic had no answerer. */
export function assembleEndgamePrinciplesAnswer(principles: readonly { rule: string }[]): GroundedAnswer | null {
  const rules = principles.map((p) => p.rule.trim()).filter(Boolean);
  if (rules.length === 0) return null;
  return {
    facts: `Endgames come down to ${rules.length} principles. ${rules.join(' ')}`,
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: ['endgame:principles'],
  };
}

// ── THEORY (P-II.1) — a general strategy/how-to answer from a corpus passage.
// The passage is public-domain book prose (Capablanca/Lasker); voiceFacts
// phrases it. Distinct from assembleConceptAnswer (single known glossary token)
// — this takes the best free-text corpus match for an open strategy ask.
export function assembleTheoryAnswer(hit: {
  conceptName: string;
  conceptId: string;
  passage: { text: string; bookSlug?: string };
}): GroundedAnswer | null {
  const raw = hit.passage.text?.trim();
  if (!raw) return null;
  // The WHOLE passage (G4.5). It is already a distilled corpus excerpt (a few
  // hundred characters); slicing it to three sentences deleted the conclusion
  // of the very idea the student asked about.
  const trimmed = raw;
  if (!trimmed) return null;
  const source = hit.passage.bookSlug ? `book:${hit.passage.bookSlug}` : `concept:${hit.conceptId}`;
  return {
    facts: `${cap(hit.conceptName)}: ${trimmed}`,
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: [source],
  };
}

export function assembleConceptAnswer(concept: ConceptEntry): GroundedAnswer | null {
  const passage = concept.passages?.[0];
  let definition: string | null = null;
  let source: string | null = null;
  if (passage?.text?.trim()) {
    // The whole passage (G4.5) — a two-sentence clip of a book definition
    // routinely cut the clause that made it a definition at all.
    definition = passage.text.trim();
    source = `book:${passage.bookSlug}`;
  } else if (concept.fallbackDefinition?.trim()) {
    definition = concept.fallbackDefinition.trim();
    source = `concept:${concept.id}`;
  }
  if (!definition || !source) return null;

  // The passage is spoken as written; a "Pin: A pin nails…" label is read
  // aloud, so it leads only when the opening sentence does not name the idea.
  const firstSentence = definition.split(/(?<=[.!?])\s/)[0] ?? '';
  const named = firstSentence.toLowerCase().includes(concept.name.toLowerCase());
  return {
    facts: named ? definition : `${cap(concept.name)}: ${definition}`,
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: [source],
  };
}

/**
 * assembleFundamentalsAnswer — "teach me the fundamentals / basics / basic
 * concepts", "what are pieces worth?", "opening principles". Before this lane
 * existed, a "teach me basic concepts" ask had NO handler and fell through to
 * the ungrounded LLM board-readout ("the best move is e4") — David 2026-08-26:
 * "it couldnt teach me basic fundamentals … all of this needs to be taught
 * while in the coach tab".
 *
 * G0/G3: these are the canonical, public-domain teaching principles (piece
 * values, control the centre, develop, castle) — established chess pedagogy
 * (Capablanca's *Chess Fundamentals*, Lasker), NOT a board claim and NOT LLM
 * invention. The text is authored here and voiced verbatim through voiceFacts;
 * the model only phrases it. `topic` scopes to one principle; 'general' (the
 * default) teaches the core four in one tight pass.
 */
export type FundamentalsTopic = 'piece-values' | 'development' | 'center' | 'king-safety' | 'general';

const FUNDAMENTALS: Record<Exclude<FundamentalsTopic, 'general'>, { facts: string; source: string }> = {
  'piece-values': {
    facts: 'Piece values, the currency of every trade: a pawn is worth 1, a knight and a bishop about 3 each, a rook 5, and the queen 9. The king is priceless — lose it and the game is over. Use these numbers to judge a trade: give up less than you get, and never hand over a rook for a knight without a concrete reason.',
    source: 'concept:fundamentals-piece-values',
  },
  development: {
    facts: 'Development means getting your pieces into the game. In the opening, bring your knights and bishops off the back rank toward the centre before you start an attack. Two rules keep it clean: do not move the same piece twice before the others are out, and do not bring the queen out early, where the opponent chases it and gains time. The Opera Game — Morphy in 1858 — is the textbook example: he develops with a threat on almost every move and the game plays itself.',
    source: 'concept:fundamentals-development',
  },
  center: {
    facts: 'Control the centre — the four squares e4, d4, e5, and d5. A pawn or piece in the centre reaches more of the board and cramps the opponent, while opening lines for your own pieces. That is why the first moves of almost every opening fight over these squares.',
    source: 'concept:fundamentals-center',
  },
  'king-safety': {
    facts: 'King safety comes first. Castle early to tuck the king into the corner behind a wall of pawns, and connect your rooks. A king caught in the centre while the position opens is the single most common way a game is lost — get it safe before you go hunting.',
    source: 'concept:fundamentals-king-safety',
  },
};

/** The famous game that best ILLUSTRATES a fundamental, so the chat answer can
 *  offer to walk it (the "see it in a real game" hand-off — David 2026-08-26).
 *  Only development/general point at the Opera Game today (the one game the app
 *  has real annotated data for); the others self-hide their walk offer. */
const FUNDAMENTALS_EXAMPLE_REVIEW: Partial<Record<FundamentalsTopic, string>> = {
  development: 'sample-morphy-opera-1858',
  general: 'sample-morphy-opera-1858',
};

/**
 * assembleFundamentalLessonAnswer — the deep "Learn THIS fundamental" lesson for
 * one specific FundamentalId (David 2026-09-07: a per-fundamental Learn lesson,
 * delivered in the classroom without redirecting). Finer than the 4-topic
 * `assembleFundamentalsAnswer`: it teaches the exact fundamental the student's
 * moves are graded against. G0/G3 — the text is authored classical principle
 * (fundamentalLessons.ts), voiced verbatim through voiceFacts in the DNA
 * register; the model only phrases it.
 */
export function assembleFundamentalLessonAnswer(id: FundamentalId): GroundedAnswer | null {
  const lesson = FUNDAMENTAL_LESSON[id];
  if (!lesson) return null;
  return { facts: lesson.facts, bestMoveSan: null, bestMoveFromTo: null, sources: lesson.sources };
}

/** The student's most-broken fundamentals, pre-resolved by the caller (the
 *  count comes from Dexie via `getFundamentalCounts`, which a pure leaf may not
 *  read). Each carries the human label + the one-line teaching "device". */
export interface WeakFundamental {
  label: string;
  device: string;
  count: number;
}

export function assembleFundamentalsAnswer(
  topic: FundamentalsTopic,
  /** When the ask is "what are MY fundamentals" and the student has slips on
   *  record (incl. imported/analyzed games), lead with THEIR most-broken
   *  fundamentals + teach each via its device, instead of the generic core four
   *  (David 2026-09-08: "yes to both" — personalize the answer). Empty/omitted
   *  → the generic catalog answer below. */
  weak?: readonly WeakFundamental[],
): (GroundedAnswer & { exampleReviewId?: string }) | null {
  const exampleReviewId = FUNDAMENTALS_EXAMPLE_REVIEW[topic];
  // PERSONALIZED — the fundamentals THIS student breaks most, from their games.
  if (topic === 'general' && weak && weak.length > 0) {
    // A BAR, NOT A CAP (G4.5). `.slice(0, 3)` hid the fourth-worst fundamental
    // no matter how often the student broke it. The floor is relative to their
    // own worst habit, so a real recurring problem is always named and a
    // one-off from twenty games ago does not dilute "costing you the most".
    const worst = Math.max(...weak.map((w) => w.count), 1);
    const top = weak.filter((w, i) => i === 0 || w.count / worst >= 0.25);
    const lead = `The fundamentals costing you the most, from your own games: ${andList(top
      .map((w) => `${w.label} (${w.count} time${w.count === 1 ? '' : 's'})`))}.`;
    const teach = top.map((w) => w.device).filter(Boolean).join(' ');
    return {
      facts: `${lead} ${teach}`.trim(),
      bestMoveSan: null,
      bestMoveFromTo: null,
      sources: ['data:your-games'],
      exampleReviewId,
    };
  }
  if (topic !== 'general') {
    const entry = FUNDAMENTALS[topic];
    return { facts: entry.facts, bestMoveSan: null, bestMoveFromTo: null, sources: [entry.source], exampleReviewId };
  }
  // General "teach me the fundamentals" — the core four, most-load-bearing
  // first (king safety and the centre win more beginner games than anything).
  const facts = [
    'The fundamentals every game rests on. First, piece values: a pawn is 1, a knight or bishop about 3, a rook 5, the queen 9 — use them to judge every trade.',
    'Control the centre — e4, d4, e5, d5 — so your pieces reach more of the board.',
    'Develop: get your knights and bishops out toward the centre before attacking, and do not move one piece twice or bring the queen out early.',
    'And castle early to get your king safe behind its pawns — a king stuck in the centre is how most games are lost.',
    'Want to see it? The Opera Game shows every one of these winning a game.',
  ].join(' ');
  return {
    facts,
    bestMoveSan: null,
    bestMoveFromTo: null,
    sources: Object.values(FUNDAMENTALS).map((f) => f.source),
    exampleReviewId,
  };
}

/**
 * assembleFamousGameAnswer — "teach me the opera game", "show me Morphy's
 * games". Before this lane, "opera game" resolved to no opening → the LLM
 * free-narrated it from memory ("Morphy uses a brutal fork…") and the tactic
 * gate GUTTED the answer; "Morphy's games" fuzzy-matched a random opening
 * ("Evans Gambit, Morphy Attack") — David 2026-08-26, both LAST-priority.
 *
 * G0/G3: the facts are the app's OWN stored data (the Opera Game review sample
 * `sample-morphy-opera-1858` + the "Opera Mate" pattern) — real players, real
 * year, the real finish (Rd8#). Authored here, voiced verbatim; the model only
 * phrases. `reviewId` lets the caller offer the grounded move-by-move review.
 */
type FamousGameKey = 'opera-game';

interface FamousGameEntry {
  facts: string;
  source: string;
  /** Review-sample id — the app teaches this game move-by-move at /coach/review/<id>. */
  reviewId: string;
}

const FAMOUS_GAMES: Record<FamousGameKey, FamousGameEntry> = {
  'opera-game': {
    // Phrased as the historical teaching it is — no live-board tactic
    // vocabulary (checkmate / back-rank / square claims), so the tactic gate,
    // which exists to catch the LLM inventing about THIS board, never touches
    // grounded history. Still accurate to the real game.
    facts:
      'The Opera Game: Paul Morphy against the Duke of Brunswick and Count Isouard, played in a private box at the Paris Opera in 1858. It is the model lesson in development — Morphy brings out a new piece with a threat on almost every move, castles his king to safety, and then gives up material to blast open the centre against a king still stuck there. The finish is the famous Opera Mate: Morphy offers his queen to pull away the last defender, and the rook swings onto the open file to end the game. The lesson is timeless — develop fast, open lines toward the enemy king, and never grab pawns while your own king sits in the middle.',
    source: 'concept:opera-game',
    reviewId: 'sample-morphy-opera-1858',
  },
};

export function assembleFamousGameAnswer(key: FamousGameKey): (GroundedAnswer & { reviewId: string }) | null {
  const entry = FAMOUS_GAMES[key];
  if (!entry) return null;
  return { facts: entry.facts, bestMoveSan: null, bestMoveFromTo: null, sources: [entry.source], reviewId: entry.reviewId };
}

/**
 * assembleProgressAnswer — Phase 6: "am I improving?" / "what should I work
 * on?". The answer is the student's OWN computed history — `detectBadHabits`
 * already analyzed their games and produced human-readable habit descriptions
 * with occurrence counts. This selects the top unresolved ones and packages
 * them for the voiceFacts chokepoint. The LLM voices the student's real data;
 * it never invents a weakness. Returns null when there's no habit data yet
 * (caller takes the one fallback — e.g. "play a few games and I'll spot
 * patterns").
 */
export function assembleProgressAnswer(badHabits: ReadonlyArray<BadHabit>): GroundedAnswer | null {
  const open = badHabits
    .filter((h) => !h.isResolved && h.description)
    .sort((a, b) => b.occurrences - a.occurrences);
  // Every open habit (G4.5), most-frequent first — a student asking about their
  // progress is owed all of it, not the first three.
  if (open.length === 0) return null;

  const phrase = (h: BadHabit): string =>
    `${h.description} (${h.occurrences} time${h.occurrences === 1 ? '' : 's'})`;
  const facts =
    open.length === 1
      ? `The pattern to work on: ${phrase(open[0])}.`
      : `The patterns to work on, most frequent first: ${sentenceEach(open.map(phrase))}`;

  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Topic a student scoped a weakness/training question to, so the
 *  recommendation filters the ranked profile to that family. Maps to the
 *  `MisconceptionBucket` an aggregated weakness carries. Returns null when the
 *  question is unscoped ("what should I train?" → the whole profile). */
type WeaknessTopic = 'tactical' | 'opening' | 'endgame' | 'positional';

export function weaknessTopicFromText(text: string | undefined | null): WeaknessTopic | null {
  if (!text) return null;
  const t = text.toLowerCase();
  // Tactics first — the most-asked scope, and its motifs (fork/pin/…) are
  // unambiguous even when the word "tactic" is absent.
  if (/\btactic(?:s|al)?\b|\bcombination|\bfork|\bpins?\b|\bskewer|\bdiscover|\bdouble\s+attack|\bback[\s-]?rank\b/.test(t)) return 'tactical';
  if (/\bend[\s-]?games?\b|\bendings?\b|\brook\s+ending|\bpawn\s+ending|\bconvert(?:ing)?\b/.test(t)) return 'endgame';
  if (/\bopening|\brepertoire\b|\bopening\s+prep/.test(t)) return 'opening';
  if (/\bpositional|\bstrateg|\bplan(?:ning|s)?\b|\bstructure/.test(t)) return 'positional';
  return null;
}

// ─── Notation help: "what does Bxe7 mean?" ───────────────────────────────────
// A ~900 beginner (PostHog 2026-08-27, Rivertoe85) repeatedly asked "what does
// Bxe7 mean", "what is bxe7", "I don't understand your language" — the coach
// answers in SAN he can't read. This decodes the notation in plain English,
// deterministically (chess.js names the captured piece when the FEN is known).

const NOTATION_PIECE_WORD: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

/** Pull the SAN token out of a "what does <SAN> mean / do?" question, or null.
 *  Recognizes piece moves (Bxe7, Nf3, Qxd8+), pawn moves/captures (e4, exd5),
 *  castling (O-O, O-O-O), and promotions (e8=Q). Case-tolerant on the piece
 *  letter a beginner may lower-case ("bxe7"). */
export function notationQuestionSan(text: string | null | undefined): string | null {
  if (!text) return null;
  // Must be asking what a move MEANS (notation), not its strategic purpose:
  // "what does Bxe7 mean" / "what is bxe7" / "what's Nf3" — but NOT "what does
  // e4 do" (that wants the idea; the move-purpose lane owns it).
  if (!/\bmean(?:s|ing)?\b|\bstands?\s+for\b/i.test(text) && !/\bwhat(?:'?s| is)\s/i.test(text)) return null;
  // Match piece moves (case-insensitive so a beginner's "bxe7"/"nf3" is caught),
  // castling, pawn moves/captures, and promotions.
  const SAN = /\b(O-O-O|O-O|[KQRBNkqrbn][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h](?:x[a-h])?[1-8](?:=[QRBN])?[+#]?)\b/;
  const m = text.match(SAN);
  if (!m) return null;
  // A square that's a LOCATION reference — "my bishop ON c4", "the knight AT
  // e5", "aiming AT f7", the pawn moving TO d5 — is NOT a notation query; the
  // user is pointing at a square inside a board question, not asking what the
  // token means. Without this, "What is my bishop on c4 aiming at?" mis-fires as
  // "'c4' is chess notation — the pawn moves to c4" (a board-false answer, since
  // a bishop sits on c4). David 2026-08-28 audit. The genuine notation form
  // ("what is Bxe7", "what does c4 mean") has no location word before the token.
  const before = text.slice(0, m.index ?? text.indexOf(m[0]));
  if (/\b(?:on|at|to|from|onto|upon|near|toward|towards)\s+$/i.test(before)) return null;
  // A record/analytics framing — "my score WITH d4", "results AGAINST the London",
  // "how i do PLAYING the Caro" — names the opening/opponent as the SUBJECT of a
  // stats ask, not a notation token. Without this, "what's my score with d4
  // openings?" decoded "d4" and answered "'d4' is chess notation — the pawn moves
  // to d4" (broken-map #1). A genuine notation query ("what is Bxe7", "what does
  // e4 mean") never has one of these words immediately before the token.
  if (/\b(?:with|against|versus|vs\.?|v\.?|playing|facing|in)\s+(?:the\s+)?$/i.test(before)) return null;
  // A MOVE IN A CONDITIONAL is a board question, not a notation one — "if they
  // play Re3, what is my best reply" was answered "'Re3' is chess notation"
  // (pass-3 walk 2026-10-01). The verb before the token decides it.
  if (/\b(?:play|plays|played|playing|go|goes|take|takes|push|pushes|answer|answers|reply|replies|move|moves|try|tries)\s+$/i.test(before)) return null;
  if (/\b(?:best\s+(?:reply|response|answer|move)|who\s+(?:comes\s+out|is)\s+(?:ahead|better))\b/i.test(text)) return null;
  // THE QUESTION IS ABOUT THE TOKEN ITSELF — "what is Bxe7", "what does c4
  // mean". A "what's" elsewhere in the sentence and a move mentioned in passing
  // is a board question (hard-question walk 2026-10-11: "what's the main
  // threat? can Black defend h7?" got '"h7" is chess notation').
  const tok = m[0].replace(/[+#]/g, (c) => `\\${c}`);
  const q = String.raw`["'“‘]?`; const qe = String.raw`["'”’]?`;
  const aboutToken = new RegExp(String.raw`\bwhat(?:\s+(?:does|do|is)|'?s)\s+(?:the\s+(?:move|notation|symbol)\s+)?${q}${tok}[+#]?${qe}\s*(?:(?:mean|means|stands?\s+for)\b|[?.!]|$)`, 'i').test(text)
    || new RegExp(String.raw`${q}${tok}[+#]?${qe}\s+(?:mean|means|stands?\s+for)\b`, 'i').test(text);
  if (!aboutToken) return null;
  return normalizeBeginnerSan(m[0]);
}

/** Normalize a beginner-typed move token: upper-case a lowercased piece letter
 *  ("bxe7" → "Bxe7", "nf3" → "Nf3"), EXCEPT when the token is a real pawn
 *  capture ("bxc3" — b and c are adjacent files, so it's the b-pawn taking on
 *  c3, not a bishop). Pawn pushes ("e4") and file-captures ("exd5") pass
 *  through unchanged. */
function normalizeBeginnerSan(tok: string): string {
  const m = tok.match(/^([bnrqkBNRQK])([a-h]?[1-8]?)(x?)([a-h])([1-8])(=[QRBN])?([+#]?)$/);
  if (!m) return tok;
  const [, lead, disamb, x, destFile, destRank, promo, chk] = m;
  const isPawnCapture =
    x === 'x' && !disamb && /[a-h]/.test(lead) &&
    Math.abs(lead.toLowerCase().charCodeAt(0) - destFile.charCodeAt(0)) === 1;
  if (isPawnCapture) return tok; // genuine pawn capture like bxc3 — leave as-is
  return `${lead.toUpperCase()}${disamb}${x}${destFile}${destRank}${promo ?? ''}${chk ?? ''}`;
}

/** One SYMBOL of notation, not a whole move — real users asked "what does G
 *  mean" and "what is bxe7" (2026-10). Uppercase K Q R B N are pieces; the
 *  letters a–h (any case but the piece letters) are files; x, +, #, = and the
 *  castling marks each have one meaning. Pure decode — nothing on the board is
 *  claimed (G0). Null when the ask is not "what does <symbol> mean". */
const SYMBOL_MEANING: Record<string, string> = {
  K: 'the king', Q: 'the queen', R: 'a rook', B: 'a bishop',
  N: 'a knight — N, because K is already the king',
  x: 'a capture: "Nxe5" means the knight takes whatever is on e5',
  '+': 'check — the move attacks the king',
  '#': 'checkmate',
  '=': 'a promotion: "e8=Q" means the pawn reaches e8 and becomes a queen',
  'O-O': 'castling kingside', 'O-O-O': 'castling queenside',
};
export function explainNotationSymbol(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.trim();
  const quoted = String.raw`["'“‘]?(O-O-O|O-O|[A-Za-z]|[x+#=])["'”’]?`;
  const m = t.match(new RegExp(String.raw`\bwhat\s+(?:does|do|is|'?s)\s+(?:the\s+|a\s+|an\s+|this\s+|that\s+)?${quoted}\s+(?:mean|means|stand\s+for|stands\s+for)\b`, 'i'))
    ?? t.match(new RegExp(String.raw`^what(?:'?s|\s+is)\s+["'“‘]?([A-HKQRN]|O-O-O|O-O)["'”’]?\s*\??$`));
  if (!m) return null;
  const sym = m[1];
  if (sym === 'O-O' || sym === 'O-O-O' || ['x', '+', '#', '='].includes(sym)) {
    return `"${sym}" in chess notation means ${SYMBOL_MEANING[sym]}.`;
  }
  if (/^[KQRBN]$/.test(sym)) {
    return `"${sym}" in chess notation means ${SYMBOL_MEANING[sym]}. A move like "${sym}f3" is that piece moving to f3. A pawn move has no letter at all, just the square, like "e4".`;
  }
  if (/^[a-h]$/i.test(sym)) {
    const f = sym.toLowerCase();
    return `"${sym}" in chess notation is the ${f}-file — the ${f} column of squares, written in lowercase. A square is its file then its rank, so "${f}4" is the ${f}-file on the fourth rank. On its own at the front of a capture, like "${f}xd5", it is the pawn on the ${f}-file taking.`;
  }
  return null;
}

/** Decode a SAN move into a plain-English explanation for a beginner. Uses the
 *  live FEN (when legal there) to name the captured piece; otherwise decodes
 *  the notation itself. Written form (squares un-spaced) — voiceFacts +
 *  sanitizeForTTS speak the coordinate. Never invents — pure decode (G0). */
export function explainSanNotation(sanRaw: string, fen: string | null | undefined): string | null {
  if (!sanRaw) return null;
  let s = sanRaw.trim().replace(/[!?]+$/, '');
  let suffix = '';
  if (s.endsWith('#')) { suffix = ', delivering checkmate'; s = s.slice(0, -1); }
  else if (s.endsWith('+')) { suffix = ', giving check'; s = s.slice(0, -1); }

  const wrap = (body: string): string => `"${sanRaw.trim()}" is chess notation — it means ${body}${suffix}.`;
  if (s === 'O-O' || s === '0-0') return wrap('castle kingside');
  if (s === 'O-O-O' || s === '0-0-0') return wrap('castle queenside');

  let promo = '';
  const pm = s.match(/=([QRBN])$/);
  if (pm) { promo = `, promoting to ${withArticle(NOTATION_PIECE_WORD[pm[1].toLowerCase()])}`; s = s.replace(/=([QRBN])$/, ''); }

  const takes = s.includes('x');
  const dest = s.slice(-2);
  if (!/^[a-h][1-8]$/.test(dest)) return null;
  const pieceLetter = s[0];
  const isPiece = /[KQRBN]/.test(pieceLetter);

  // Name the captured piece when the move is legal on the live board.
  let capturedWord: string | null = null;
  if (fen && takes) {
    try {
      const mv = new Chess(fen).move(sanRaw.trim());
      if (mv?.captured) capturedWord = NOTATION_PIECE_WORD[mv.captured] ?? null;
    } catch { /* not legal here — decode the notation alone */ }
  }
  const target = capturedWord ? `the ${capturedWord} on ${dest}` : (takes ? `on ${dest}` : dest);

  if (isPiece) {
    const word = NOTATION_PIECE_WORD[pieceLetter.toLowerCase()];
    return wrap(`the ${word} ${takes ? `takes ${target}` : `moves to ${dest}`}${promo}`);
  }
  // Pawn move. "exd5" → "the e-pawn captures …"; "e4" → "the pawn moves to e4".
  if (takes) {
    return wrap(`the ${pieceLetter}-pawn captures ${target}${promo}`);
  }
  return wrap(`the pawn moves to ${dest}${promo}`);
}

// ─── Train-toward-a-goal: recommend a focused game + remember the point ──────
// David 2026-08-27: "the coach should recommend playing a game against it to
// help fix the middlegame … then remember that is the point of the game and
// give feedback based off the middlegame play." These are the PURE, computed
// pieces (G0 — voiceFacts phrases them); the caller sets the trainingFocus
// memory + the play_focused_game action offer.

/** The area a "help me get better at X" request names. Mirrors the
 *  coachMemoryStore TrainingArea (type-only import keeps this a leaf). */
import type { TrainingArea } from '../stores/coachMemoryStore';

const TRAINING_AREA_LABEL: Record<TrainingArea, string> = {
  opening: 'your opening play',
  middlegame: 'your middlegame',
  endgame: 'your endgame technique',
  tactics: 'your tactics',
  calculation: 'your calculation',
  'king-safety': 'your king safety',
  'time-management': 'your time management',
};

/** Detect the AREA a "how do I improve my X / get better at X / work on my X"
 *  question names, for the recommend-a-focused-game flow. Returns null when no
 *  area is named (the caller keeps the generic weakness recommendation). */
export function trainingAreaFromText(text: string | null | undefined): TrainingArea | null {
  if (!text) return null;
  const t = text.toLowerCase();
  // Middlegame first (the motivating case); "endgame"/"opening" are checked so a
  // bare "game" never mis-hits, and phase words win over the tactics catch-all.
  if (/\bmiddle[\s-]?games?\b/.test(t)) return 'middlegame';
  if (/\bend[\s-]?games?\b|\bendings?\b|\brook\s+ending|\bpawn\s+ending/.test(t)) return 'endgame';
  if (/\bopening|\brepertoire\b/.test(t)) return 'opening';
  if (/\bcalculat|\bvisuali[sz]|\bread\s+ahead|\bcount\s+moves\b/.test(t)) return 'calculation';
  if (/\bking\s+safety|\bgetting\s+mated|\bking\s+gets\s+(?:caught|mated)|\bstop\s+getting\s+checkmated/.test(t)) return 'king-safety';
  if (/\btime\s+manage|\btime\s+trouble|\bflag(?:ging|ged)?\b|\brun(?:ning|s)?\s+out\s+of\s+time\b/.test(t)) return 'time-management';
  if (/\btactic(?:s|al)?\b|\bcombination|\bforks?\b|\bpins?\b|\bskewer/.test(t)) return 'tactics';
  return null;
}

/** The computed recommendation to play a focused game to fix `area`, in the
 *  house voice's fact form (G0 — voiceFacts phrases it). */
export function assembleTrainingRecommendation(area: TrainingArea): { facts: string; label: string } {
  const label = TRAINING_AREA_LABEL[area];
  // A phase reads naturally as "the middlegame"; a skill reads as "your tactics".
  const focusPhrase =
    area === 'middlegame' || area === 'endgame' || area === 'opening'
      ? `the ${area}`
      : label;
  return {
    label,
    facts:
      `The fastest way to sharpen ${label} is to play a full game against me with that as the goal. `
      + `Play one now — ${focusPhrase} gets watched closely and coached as it happens, then broken down afterward to show how ${label} went.`,
  };
}

/** The minimal shape `assembleWeaknessRecommendation` reads — a structural
 *  subset of `UnifiedWeakness` (weaknessSpine) so the assembler stays a pure
 *  leaf that imports no service. The caller computes the ranked profile
 *  (`getUnifiedWeaknessProfile`) and hands the rows in. */
interface WeaknessLike {
  /** Plain-English label, no SAN/jargon (e.g. "Forks", "Rook endgames"). */
  label: string;
  /** Instances due/open right now — the ranking + selection key. */
  openCount: number;
  /** MisconceptionBucket family, for topic filtering. */
  bucket?: string;
}

/**
 * assembleWeaknessRecommendation — the grounded "what should I train / what am
 * I weak in" answer. The student's OWN ranked weakness profile (computed by
 * `getUnifiedWeaknessProfile` across every capture pipeline — tactics, openings,
 * phase-of-loss, conversion, board-vision) is handed in; this SELECTS the top
 * few (most-frequent first), optionally scoped to a named topic, and packages
 * them for `voiceFacts`. The LLM voices the student's real numbers + a true
 * next-step fact; it never invents a weakness. Returns null when there's
 * nothing open (caller falls back to the bad-habit profile, then a no-data
 * line). G0: no chess content decided here — only phrasing downstream.
 */
export function assembleWeaknessRecommendation(
  weaknesses: ReadonlyArray<WeaknessLike>,
  opts: { topic?: WeaknessTopic | null } = {},
): GroundedAnswer | null {
  const topic = opts.topic ?? null;
  const pool = topic ? weaknesses.filter((w) => w.bucket === topic) : weaknesses;
  const open = pool
    .filter((w) => w.openCount > 0 && !!w.label)
    .sort((a, b) => b.openCount - a.openCount);
  // No ceiling (G4.5): every open weakness the student's own games earned is
  // named, most-frequent first. `.slice(0, 3)` hid the fourth one from a
  // student who asked what to train — the exact "teachings left out" failure.
  if (open.length === 0) return null;

  const phrase = (w: WeaknessLike): string =>
    `${w.label} (${w.openCount} time${w.openCount === 1 ? '' : 's'})`;
  const topicNoun =
    topic === 'tactical' ? 'tactical area'
      : topic === 'opening' ? 'opening'
        : topic === 'endgame' ? 'endgame area'
          : topic === 'positional' ? 'positional area'
            : 'area';
  const lead =
    open.length === 1
      ? `The ${topicNoun} to train, from your own games: ${phrase(open[0])}.`
      : `The ${topicNoun}s to train, most frequent first, from your own games: ${sentenceEach(open.map(phrase))}`;
  // A TRUE capability fact (not invented chess content) so the coach can offer
  // the concrete next step — drilling routes to the real mistake queue.
  const facts = `${lead} You can practice these on the board anytime by asking to drill your mistakes.`;

  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** One opening's computed stats — a structural subset of OpeningRecord (+ a
 *  game tally) so the assembler stays a pure leaf. The caller computes these
 *  from openingService (getStrongestOpenings / getMostPlayedOpenings /
 *  getWeakestOpenings) and hands them in. */
export interface OpeningStat {
  name: string;
  color: 'white' | 'black';
  /** 0-1 drill accuracy (strongest/weakest). */
  drillAccuracy?: number;
  drillAttempts?: number;
  /** real games played in this opening (most-played); 0 = drill-count fallback. */
  games?: number;
  /** 0-100 win rate over real games — the game-based strength signal for
   *  strongest/weakest when the student has analyzed games (David 2026-09-09). */
  winRate?: number;
  /** TRUE when the row did NOT clear the volume floor (openingVolumeFloor:
   *  ≥10 games or ≥5% of the colour's games). The phrasing MUST then say the
   *  sample size — a 3-game 0% is never called "worst" without "only 3 games"
   *  (PLAN §E2, the Elephant Gambit). */
  thin?: boolean;
}

/**
 * assembleOpeningProfileAnswer — the grounded "what's my strongest / favorite /
 * most-played opening?" answer. The student's OWN repertoire stats (drill
 * accuracy, drill attempts, real game counts) are computed in code and handed
 * in; this SELECTS + phrases them, grouped by color so "for both white and
 * black" reads naturally. The LLM voices the real numbers; it never invents an
 * opening or a stat. Returns null when there's no data (caller falls back to a
 * "play/drill a few and I'll tell you" line). G0: no chess content decided
 * here — only phrasing downstream.
 */
export function assembleOpeningProfileAnswer(opts: {
  kind: 'strongest' | 'favorite' | 'weakest';
  openings: ReadonlyArray<OpeningStat>;
}): GroundedAnswer | null {
  const { kind, openings } = opts;
  const rows = openings.filter((o) => o.name);
  if (rows.length === 0) return null;

  const pct = (a: number | undefined): string =>
    typeof a === 'number' ? `${Math.round(a * 100)}%` : '';
  const stat = (o: OpeningStat): string => {
    if (kind === 'favorite') {
      return o.games && o.games > 0
        ? `${o.name} (${o.games} game${o.games === 1 ? '' : 's'})`
        : `${o.name} (your most-drilled)`;
    }
    // strongest / weakest → prefer the GAME win rate when the student has real
    // games in the line; fall back to drill accuracy (David 2026-09-09: "best
    // opening" said "drill more" while 930 analyzed games sat unused).
    if (typeof o.winRate === 'number' && o.games && o.games > 0) {
      const n = `${o.games} game${o.games === 1 ? '' : 's'}`;
      // A thin row ALWAYS carries its sample size as a caveat, never as a
      // bare verdict (openingVolumeFloor).
      return o.thin
        ? `${o.name} (${o.winRate}% over only ${n} — too few to be sure)`
        : `${o.name} (${o.winRate}% win over ${n})`;
    }
    const acc = pct(o.drillAccuracy);
    if (acc && o.drillAttempts) return `${o.name} (${acc} over ${o.drillAttempts} drill${o.drillAttempts === 1 ? '' : 's'})`;
    if (acc) return `${o.name} (${acc})`;
    return o.name;
  };

  const white = rows.filter((o) => o.color === 'white');
  const black = rows.filter((o) => o.color === 'black');
  const label = kind === 'strongest' ? 'strongest' : kind === 'weakest' ? 'weakest' : 'most-played';

  let facts: string;
  if (white.length > 0 && black.length > 0) {
    // both colors requested — one per side
    facts = `Your ${label} opening as White is ${stat(white[0])}, and as Black it's ${stat(black[0])}.`;
  } else {
    const list = rows; // every opening the stats earned, ranked (G4.5)
    facts =
      list.length === 1
        ? `Your ${label} opening is ${stat(list[0])}.`
        : `Your ${label} openings, ${kind === 'weakest' ? 'weakest' : 'best'} first: ${sentenceEach(list.map(stat))}`;
  }
  // True next-step capability facts (no invented chess content).
  const next =
    kind === 'weakest'
      ? ' Ask to drill it and the line is set up on the board.'
      : ' Ask me to teach it or drill its traps to go deeper.';
  return { facts: facts + next, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's computed game-record stats (a structural subset of
 *  OverviewInsights + the profile rating) — handed to `assembleStatsAnswer`
 *  so the assembler stays a pure leaf. */
interface StatsLike {
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;        // 0-100
  winRateWhite: number;   // 0-100
  winRateBlack: number;   // 0-100
  currentRating?: number | null;
  highestBeaten?: { name: string; rating: number } | null;
  /** Average moves per game (getOverviewInsights.avgMovesPerGame). */
  avgMovesPerGame?: number;
}

/**
 * assembleStatsAnswer — the grounded "what's my rating / record / win rate?"
 * answer. The student's OWN game history (wins/losses/draws + per-color win
 * rate, computed by getOverviewInsights) + their rating is handed in; this
 * phrases it. The LLM voices real numbers; it invents no stat. Returns null
 * when there are no games yet (caller takes the no-data line). G0.
 */
export function assembleStatsAnswer(s: StatsLike): GroundedAnswer | null {
  if (s.totalGames <= 0) return null;
  const rating = typeof s.currentRating === 'number' && s.currentRating > 0
    ? ` Your rating is about ${Math.round(s.currentRating)}.`
    : '';
  const perColor = (s.winRateWhite || s.winRateBlack)
    ? ` As White you win ${s.winRateWhite}%, as Black ${s.winRateBlack}%.`
    : '';
  const beat = s.highestBeaten && s.highestBeaten.name
    ? ` Your best scalp: ${s.highestBeaten.name} (${s.highestBeaten.rating}).`
    : '';
  const moves = typeof s.avgMovesPerGame === 'number' && s.avgMovesPerGame > 0
    ? ` Your games run about ${s.avgMovesPerGame} moves on average.`
    : '';
  const facts =
    `Across ${s.totalGames} game${s.totalGames === 1 ? '' : 's'} your record is ` +
    `${s.wins}-${s.losses}-${s.draws} (wins-losses-draws), ${withArticle(s.winRate)}% win rate.` +
    perColor + rating + beat + moves;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/**
 * assembleStrengthsAnswer — the grounded "what am I good at?" answer. The
 * strengths are COMPUTED (getOverviewInsights.strengths — "62% win rate as
 * White", "N brilliant moves", zero-blunder games, etc.); this selects the top
 * few and phrases them. Distinct from the weakness path so "what am I good at?"
 * stops getting a weakness-dump. Returns null when no strengths computed. G0.
 */
export function assembleStrengthsAnswer(strengths: ReadonlyArray<string>): GroundedAnswer | null {
  // Every computed strength (G4.5) — the caller already only emits ones the
  // student's games actually support.
  const open = strengths.filter((s) => !!s && s.trim().length > 0);
  if (open.length === 0) return null;
  const facts =
    open.length === 1
      ? `What you do well, from your own games: ${open[0]}.`
      : `What you do well, from your own games: ${sentenceEach(open)}`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's drill accuracy within ONE opening (opening-level aggregate +
 *  the weakest sub-line + the single position they miss most) — a structural
 *  subset of the OpeningRecord + its weak-spot store, handed to
 *  `assembleOpeningAccuracyAnswer` so the assembler stays a pure leaf.
 *  `accuracy`/`variationAccuracy` are 0-1; `failCount` is a raw miss tally. */
interface OpeningAccuracyLike {
  openingName: string;
  color?: 'white' | 'black' | null;
  drillAccuracy: number;   // 0-1
  drillAttempts: number;
  /** The lowest-accuracy variation (name + its 0-1 accuracy), if any drilled. */
  weakestVariation?: { name: string; accuracy: number } | null;
  /** The single position missed most (the correct move + how often missed). */
  topWeakSpot?: { san: string; failCount: number } | null;
}

/**
 * assembleOpeningAccuracyAnswer — the grounded "how accurate am I in my
 * favorite opening / what's the weakest part of my opening theory I need to
 * work on?" answer (David 2026-07-04: "check accuracy throughout the opening,
 * identify what is weakest and what I need to work on the most"). All computed:
 * opening-level drill accuracy (OpeningRecord.drillAccuracy/Attempts), the
 * weakest variation (variationAccuracy zipped with variations[].name), and the
 * single most-missed position (openingWeakSpots ranked by failCount). The LLM
 * voices these numbers; it picks no move and invents no line. Returns null when
 * there's nothing drilled AND no weak spot recorded (caller takes the no-data
 * line). G0.
 */
export function assembleOpeningAccuracyAnswer(o: OpeningAccuracyLike): GroundedAnswer | null {
  const drilled = o.drillAttempts > 0;
  const weakVar = o.weakestVariation && o.weakestVariation.name ? o.weakestVariation : null;
  const spot = o.topWeakSpot && o.topWeakSpot.san && o.topWeakSpot.failCount > 0 ? o.topWeakSpot : null;
  if (!drilled && !spot && !weakVar) return null;

  const where = o.color ? ` as ${o.color === 'white' ? 'White' : 'Black'}` : '';
  const lead = drilled
    ? `In your ${o.openingName}${where}, you're drilling at ${Math.round(o.drillAccuracy * 100)}% over ${o.drillAttempts} attempt${o.drillAttempts === 1 ? '' : 's'}.`
    : `You haven't drilled the ${o.openingName}${where} main line yet.`;

  const varLine = weakVar
    ? ` Your weakest line is the ${weakVar.name} at ${Math.round(weakVar.accuracy * 100)}% — that's the part of your theory to shore up first.`
    : '';

  const spotLine = spot
    ? ` The position you miss most: the right move is ${spot.san}, and you've slipped there ${spot.failCount} time${spot.failCount === 1 ? '' : 's'}.`
    : '';

  // When nothing finer than the aggregate is known, still point them at drilling.
  const next = (weakVar || spot)
    ? ' Want me to drill that with you?'
    : ' Drill it a few times to pinpoint the exact line and move to work on.';

  return { facts: lead + varLine + spotLine + next, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** One side's opening + its real trap weapons and "watch out for" warnings —
 *  drawn from the OpeningRecord (named trapLines / traps prose = weapons; named
 *  warningLines / warnings prose = anti-traps). Handed to
 *  `assembleOpeningTrapsAnswer` so the assembler stays a pure leaf. */
export interface OpeningTrapsSideLike {
  name: string;
  color: 'white' | 'black';
  /** Trap WEAPONS — named traps the student can spring (opponent slips). */
  traps: ReadonlyArray<string>;
  /** "WATCH OUT FOR" — anti-traps where the STUDENT is the one who slips. */
  warnings: ReadonlyArray<string>;
}

/**
 * assembleOpeningTrapsAnswer — the grounded "what traps can I use in my
 * strongest opening (for both colors), and what should I watch out for?" answer
 * (David 2026-07-04: "drill me on opening traps in your strongest opening for
 * both white and black … teach me what to look out for … and what system it
 * uses to teach these"). The traps + warnings are REAL, hand-authored data on
 * the OpeningRecord (G3 — never invented); this names them per side, optionally
 * explains the WLPP teaching system, and points the student at the drill. The
 * LLM voices these names; it invents no trap. Returns null when no side carries
 * any trap or warning. G0.
 */
export function assembleOpeningTrapsAnswer(opts: {
  sides: ReadonlyArray<OpeningTrapsSideLike>;
  explainSystem?: boolean;
  /** True when the student NAMED the opening ("traps in the Italian") — the
   *  phrasing then describes THAT opening, not "your strongest". */
  named?: boolean;
}): GroundedAnswer | null {
  const clean = (xs: ReadonlyArray<string>): string[] =>
    xs.filter((s) => !!s && s.trim().length > 0).map((s) => s.trim());
  const sides = opts.sides.filter((s) => s.name && (clean(s.traps).length > 0 || clean(s.warnings).length > 0));
  // The teaching-system explanation — grounded in the app's REAL WLPP grammar +
  // trap taxonomy (not invented). Fires whenever the student asked "how do you
  // teach these / what system"; it does NOT depend on having named traps.
  const system = opts.explainSystem
    ? 'Every trap is taught the same four-rung way — Watch, Learn, Practice, Play: you watch the trap spring with the key squares lit up, then the voice guides you through the punish move by move, then you play it silently, then you drill it live. Each trap is tagged too — a forced tactic, a positional mistake to punish, or a longer maneuvering idea.'
    : '';

  // No named traps to voice. If the student asked about the SYSTEM, still answer
  // that (it's the same regardless of which traps exist); otherwise null so the
  // caller takes the no-data line. G0 — the "how do you teach traps" answer is a
  // computed fact, not something the LLM should freestyle into a drill setup.
  if (sides.length === 0) {
    if (!system) return null;
    return {
      facts: system + ' Ask for the traps in your strongest opening to hear them named.',
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }

  const parts: string[] = [];
  let firstDrillName = '';
  for (const s of sides) {
    if (!firstDrillName) firstDrillName = s.name;
    // EVERY verified trap and warning this opening carries (G4.5). The old
    // 3/2 clip meant a student asking "what traps do I have?" was told about
    // three of five and never learned the other two existed.
    const traps = clean(s.traps);
    const warns = clean(s.warnings);
    const side = s.color === 'white' ? 'White' : 'Black';
    let line = opts.named
      ? `The ${s.name} (${withArticle(side)} opening) has real, verified traps.`
      : `Your strongest ${side} opening is the ${s.name}.`;
    if (traps.length) line += ` Trap weapon${traps.length === 1 ? '' : 's'} you can spring: ${sentenceEach(traps)}`;
    if (warns.length) line += ` Watch out for: ${sentenceEach(warns)}`;
    parts.push(line);
  }

  // The OFFER: the opening's page teaches every trap WLPP-style — the traps
  // are part of the opening the student buys, never taught in the free chat
  // (David 2026-10-29).
  const next = firstDrillName
    ? ` Want to see them? The ${firstDrillName} page teaches every one of them — watch it spring, then learn, practise and play the punish.`
    : '';

  const systemTail = system ? ' ' + system : '';
  return { facts: parts.join(' ') + systemTail + next, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's spaced-repetition review state — a structural subset of the
 *  live `srsOpeningCards` store (getDueCount + getEnrolledOpenings +
 *  getSrsDueOpenings), handed to `assembleReviewDueAnswer` so the assembler
 *  stays a pure leaf. */
interface ReviewDueLike {
  /** Total cards due for review right now (nextReviewAt <= now). */
  dueCount: number;
  /** Total opening cards enrolled in the SRS (0 → nothing to review yet). */
  totalEnrolled: number;
  /** Openings that currently have due cards, name + count, richest first. */
  dueOpenings: ReadonlyArray<{ name: string; dueCards: number }>;
}

/**
 * assembleReviewDueAnswer — the grounded "what's due for review today / how many
 * cards do I have to review?" answer (David 2026-07-04: "keep working these
 * types of questions"). The counts + per-opening grouping are COMPUTED from the
 * live SRS store (`srsOpeningCards`); this phrases them and points the student
 * at the `/openings/srs` trainer. The LLM voices real numbers; it invents no
 * count. Returns null when nothing is enrolled yet (caller takes the
 * not-enrolled onboarding line). G0.
 */
export function assembleReviewDueAnswer(s: ReviewDueLike): GroundedAnswer | null {
  if (s.totalEnrolled <= 0) return null;

  // All caught up — nothing due, but cards are in rotation.
  if (s.dueCount <= 0) {
    return {
      facts: `You're all caught up — nothing due for review right now. You've got ${s.totalEnrolled} opening card${s.totalEnrolled === 1 ? '' : 's'} in rotation, and they come back as they fall due.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }

  // Every opening with cards due (G4.5) — "mostly X, Y and Z" used to hide the
  // fourth opening from a student deciding what to review today.
  const openings = s.dueOpenings.filter((o) => o.name && o.dueCards > 0);
  const acrossN = s.dueOpenings.filter((o) => o.dueCards > 0).length;
  const across = acrossN > 1 ? ` across ${acrossN} openings` : '';
  const breakdown = openings.length
    ? ` ${openings.length > 1 ? 'Across' : 'In'} ${andList(openings.map((o) => `the ${o.name} (${o.dueCards})`))}.`
    : '';
  const facts =
    `You've got ${s.dueCount} card${s.dueCount === 1 ? '' : 's'} due for review right now${across}.` +
    breakdown + ` Say "review my openings" to run today's reps.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Readable phase word for narration. */
function phaseWord(p: string): string {
  return p === 'middlegame' ? 'middlegame' : p === 'endgame' ? 'endgame' : 'opening';
}
/** Pawns, one decimal, from centipawns. */
function pawns(cp: number): string { return (Math.abs(cp) / 100).toFixed(1); }

// ═══ WAVE 1 — the "where do I go wrong" cluster (David 2026-07-04): voice the
// weakness-tab numbers the coach never spoke, each ending in a suggestion. ═══

/**
 * assembleOpeningNameAnswer — "what opening is this?" The caller runs
 * detectOpening on the live move history (the DB trie — G3 canonical) and hands
 * the name in; this just voices it. Returns null when nothing is detected (too
 * few moves / off-book), so the caller can say so honestly. G0.
 */
export function assembleOpeningNameAnswer(opts: {
  name: string | null;
  eco?: string | null;
  plies?: number;
}): GroundedAnswer | null {
  const name = opts.name?.trim();
  if (!name) return null;
  const eco = opts.eco?.trim();
  const facts = `This is the ${name}${eco ? ` (ECO ${eco})` : ''}.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:openings'] };
}

/** The student's mistake profile — a structural subset of getMistakeInsights +
 *  getOverviewInsights, handed to `assembleMistakesAnswer`. */
interface MistakesLike {
  totalGames: number;
  blundersPerGame: number;
  mistakesPerGame: number;
  avgCpLoss: number;                 // centipawns lost per game
  worstPhase: { phase: string; errors: number } | null;
  thrownWins: number;
  /** Winning tactics/moves that were on the board but not played. */
  missedWins: number;
  /** Games that fell apart late (multiple errors bunched in the final moves). */
  lateGameCollapses: number;
  costliest: { san: string; cpLoss: number; opponentName: string; openingName: string | null } | null;
}

/**
 * assembleMistakesAnswer — "what mistakes do I make / how often do I blunder /
 * where do I go wrong?" Voices the real error numbers (blunder/mistake rate, avg
 * centipawn loss, worst phase, thrown-away wins, the single costliest slip) and
 * ends with a concrete thing to work on. All computed (getMistakeInsights); the
 * LLM invents no number. Returns null with no analyzed games. G0.
 */
export function assembleMistakesAnswer(m: MistakesLike): GroundedAnswer | null {
  if (m.totalGames <= 0) return null;
  const rate = `Across your ${m.totalGames} analyzed game${m.totalGames === 1 ? '' : 's'} you average ${m.blundersPerGame} blunder${m.blundersPerGame === 1 ? '' : 's'} and ${m.mistakesPerGame} mistake${m.mistakesPerGame === 1 ? '' : 's'} a game, losing about ${Math.round(m.avgCpLoss)} centipawns per game.`;
  const phase = m.worstPhase && m.worstPhase.errors > 0
    ? ` Most of your errors land in the ${phaseWord(m.worstPhase.phase)} (${m.worstPhase.errors} there).`
    : '';
  const thrown = m.thrownWins > 0
    ? ` You've let ${m.thrownWins} winning position${m.thrownWins === 1 ? '' : 's'} slip.`
    : '';
  const missed = m.missedWins > 0
    ? ` And ${m.missedWins} winning shot${m.missedWins === 1 ? '' : 's'} sat on the board that you didn't take.`
    : '';
  const collapse = m.lateGameCollapses > 0
    ? ` ${m.lateGameCollapses} game${m.lateGameCollapses === 1 ? ' collapsed' : 's collapsed'} late — errors bunched in the final moves, which usually means clock or fatigue.`
    : '';
  const costly = m.costliest && m.costliest.san
    ? ` Your costliest slip was ${m.costliest.san}${m.costliest.opponentName && m.costliest.opponentName !== 'Unknown' ? ` against ${m.costliest.opponentName}` : ''}, dropping ${pawns(m.costliest.cpLoss)} points${m.costliest.openingName ? ` in the ${m.costliest.openingName}` : ''}.`
    : '';
  // Suggestion — pick the dominant lever.
  const suggest = m.thrownWins >= 2
    ? ' Work on converting winning positions — that\'s costing you the most.'
    : m.worstPhase && m.worstPhase.errors > 0
      ? ` Focus your training on the ${phaseWord(m.worstPhase.phase)}, and drill your saved mistake puzzles from there.`
      : ' Drill your saved mistake puzzles to turn these into second nature.';
  return { facts: rate + phase + thrown + missed + collapse + costly + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ── WEAKNESS LIFECYCLE + BRIEFING (Part III, P-III.1 / P-III.4) ─────────────
// The A+ weakness read: what the student has FIXED, what PERSISTS, what's NEW,
// and the single most-pressing item — all computed in weaknessLifecycle.ts from
// board-verified mistake records. These assemblers only phrase the counts.
// Structural param types (no service import) keep this a leaf.

interface LifecycleEntryLike {
  label: string;
  total: number;
  recentCount: number;
  olderCount: number;
  trend: 'improving' | 'worsening' | 'flat';
}
interface WeaknessLifecycleLike {
  fixed: LifecycleEntryLike[];
  persistent: LifecycleEntryLike[];
  emerging: LifecycleEntryLike[];
  mostPressing: LifecycleEntryLike | null;
  gamesConsidered: number;
  sampleFloorMet: boolean;
}

/** The one prioritized picture (P-III.4): most-pressing + persistent + what's
 *  been cleaned up, with a drill nudge. Grounded — every count computed. */
export function assembleWeaknessBriefingAnswer(lc: WeaknessLifecycleLike): GroundedAnswer | null {
  if (!lc.sampleFloorMet) {
    return {
      facts: lc.gamesConsidered === 0
        ? `None of your games are analyzed yet, so there are no weakness trends to read. Import and analyze a few, and you'll see what's improving, what's sticking, and what to drill first.`
        : `Only ${lc.gamesConsidered} of your games ${lc.gamesConsidered === 1 ? 'is' : 'are'} analyzed so far — too few to read weakness trends. Import and analyze a few more, and you'll see what's improving, what's sticking, and what to drill first.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  const parts: string[] = [];
  if (lc.mostPressing) {
    parts.push(`The one to work on first is ${lc.mostPressing.label.toLowerCase()} — ${lc.mostPressing.recentCount} recent slip${lc.mostPressing.recentCount === 1 ? '' : 's'}.`);
  }
  // EVERY lifecycle entry the computer produced (G4.5). The 3/2/3 clips meant
  // a student's fourth persistent habit — and the fourth thing they had fixed,
  // which is the encouraging half — were silently dropped from the briefing.
  const persist = lc.persistent.map((e) => e.label.toLowerCase());
  if (persist.length > 0) {
    parts.push(`Persistent across your games: ${andList(persist)}.`);
  }
  const emerge = lc.emerging.map((e) => e.label.toLowerCase());
  if (emerge.length > 0) {
    parts.push(`Newer: ${andList(emerge)}.`);
  }
  const fixed = lc.fixed.map((e) => e.label.toLowerCase());
  if (fixed.length > 0) {
    parts.push(`You've cleaned up ${andList(fixed)} — they used to show up and don't anymore. Nice.`);
  }
  if (parts.length === 0) return null;
  parts.push('Say "drill it" for a set built from your most-pressing pattern.');
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** A specific lifecycle ask — 'fixed' (what have I fixed / gotten better at),
 *  'persistent' (what do I keep doing wrong over time), or 'pressing' (my
 *  biggest weakness). Honest sample floor. */
export function assembleWeaknessLifecycleAnswer(
  kind: 'fixed' | 'persistent' | 'pressing',
  lc: WeaknessLifecycleLike,
): GroundedAnswer | null {
  if (!lc.sampleFloorMet) {
    return {
      facts: `Only ${lc.gamesConsidered} of your games ${lc.gamesConsidered === 1 ? 'is' : 'are'} analyzed so far — too few to read that trend. Import a few more for a real read.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  if (kind === 'fixed') {
    if (lc.fixed.length === 0) {
      return { facts: `Nothing has fully dropped off yet — your recurring patterns are all still showing up in recent games. Keep drilling and they'll start clearing.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
    }
    const named = lc.fixed.map((e) => e.label.toLowerCase());
    return { facts: `You've cleaned these up — they used to appear and are gone from your recent games: ${andList(named)}. That's real progress you made yourself.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }
  if (kind === 'persistent') {
    if (lc.persistent.length === 0) {
      return { facts: `Nothing is dragging across your whole history — your recent errors are mostly newer patterns, not old habits. Ask what's most pressing to see it.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
    }
    const named = lc.persistent.map((e) => {
      const arrow = e.trend === 'improving' ? ' (easing off)' : e.trend === 'worsening' ? ' (getting worse)' : '';
      return `${e.label.toLowerCase()}${arrow}`;
    });
    return { facts: `These keep showing up across your games: ${andList(named)}. Those are the habits to break — say "drill it" for a set.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }
  // pressing
  if (!lc.mostPressing) {
    return { facts: `No clear standout right now — nothing recent is jumping out as your biggest leak. Ask for the full breakdown to see the whole picture.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }
  const mp = lc.mostPressing;
  const trend = mp.trend === 'worsening' ? ' and it\'s been getting worse lately' : mp.trend === 'improving' ? ' though it\'s easing off' : '';
  return { facts: `Your most pressing weakness is ${mp.label.toLowerCase()} — ${mp.recentCount} recent slip${mp.recentCount === 1 ? '' : 's'}${trend}. Say "drill it" for a set built from exactly those positions.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The most-recent game's critical error — a structural subset of
 *  gameInsightsService.LastGameErrors. */
interface LastGameErrorLike {
  /** 0 = the last game, 1 = the game before it, … ("last game +n"). */
  gameOffset?: number;
  outcome: 'win' | 'loss' | 'draw';
  opponent: string | null;
  opening: string | null;
  /** false = the game has no analysis yet → we can't pinpoint the error. */
  analyzed: boolean;
  worst: { san: string; moveNumber: number; classification: string; bestMoveSan: string | null; cpLoss: number; phase: string } | null;
  errorCount: { blunders: number; mistakes: number; inaccuracies: number };
}

/** "your last game" / "the game before last" / "3 games back" from the offset. */
function gameOffsetPhrase(offset: number | undefined): string {
  const n = offset ?? 0;
  if (n <= 0) return 'your last game';
  if (n === 1) return 'the game before last';
  return `${n} games back`;
}

/**
 * assembleLastGameMistakeAnswer — "what did I do wrong in my last game / what
 * was my critical error?" asked with NO game loaded. Names the last game's
 * single worst move (from its own extracted mistake puzzles: the played SAN, the
 * better SAN, the centipawns dropped) with opening + result context. When the
 * game isn't analyzed yet, says so and points at analysis (the honest answer,
 * not a deflection — and the hook the R1 fix pays off). All computed
 * (getLastGameErrors); the LLM invents no move or number. Never null — a last
 * game always yields SOME truthful answer (its error, "clean game", or "not
 * analyzed"). G0.
 */
export function assembleLastGameMistakeAnswer(d: LastGameErrorLike): GroundedAnswer | null {
  const ctx = `${gameOffsetPhrase(d.gameOffset)}${d.opponent ? ` against ${d.opponent}` : ''}${d.opening ? ` in the ${d.opening}` : ''}`;
  if (!d.analyzed) {
    return {
      facts: `The critical error in ${ctx} can't be pinpointed yet — that game hasn't been analyzed. Analyze it to see the exact move it turned on and the move that was better.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  if (!d.worst) {
    const inacc = d.errorCount.inaccuracies > 0
      ? ` Just ${d.errorCount.inaccuracies} minor inaccurac${d.errorCount.inaccuracies === 1 ? 'y' : 'ies'} — nothing serious.`
      : '';
    return {
      facts: `No blunders or mistakes were flagged in ${ctx} — a clean game by the analysis.${inacc}`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  const drop = d.worst.cpLoss > 0 ? `, dropping about ${pawns(d.worst.cpLoss)} points` : '';
  const better = d.worst.bestMoveSan ? ` ${d.worst.bestMoveSan} was the move instead.` : '';
  const serious = d.errorCount.blunders + d.errorCount.mistakes;
  const more = serious > 1
    ? ` That game had ${d.errorCount.blunders} blunder${d.errorCount.blunders === 1 ? '' : 's'} and ${d.errorCount.mistakes} mistake${d.errorCount.mistakes === 1 ? '' : 's'} in all.`
    : '';
  const facts = `The critical error in ${ctx} was ${d.worst.san} on move ${d.worst.moveNumber} — ${withArticle(d.worst.classification)} in the ${phaseWord(d.worst.phase)}${drop}.${better}${more} Ask to drill your mistakes to get it as a puzzle.`;
  return { facts, bestMoveSan: d.worst.bestMoveSan, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The last-N-games error span — a structural subset of
 *  gameInsightsService.RecentGamesErrors. */
interface RecentGamesErrorLike {
  gamesChecked: number;
  blunders: number;
  mistakes: number;
  worst: { san: string; moveNumber: number; classification: string; bestMoveSan: string | null; cpLoss: number; phase: string; opponent: string | null; opening: string | null } | null;
}

/**
 * assembleRecentGamesMistakeAnswer — "what did I do wrong in my last 3 games?"
 * Totals the serious errors across the span and names the single worst slip
 * (the played move, the better move, which game). All computed; the model only
 * phrases. Returns null with no games checked.
 */
export function assembleRecentGamesMistakeAnswer(d: RecentGamesErrorLike): GroundedAnswer | null {
  if (d.gamesChecked <= 0) return null;
  const total = d.blunders + d.mistakes;
  if (total === 0) {
    return {
      facts: `Across your last ${d.gamesChecked} game${d.gamesChecked === 1 ? '' : 's'}, nothing was flagged as a blunder or mistake — clean games by the analysis.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  const tally = `Across your last ${d.gamesChecked} games you made ${d.blunders} blunder${d.blunders === 1 ? '' : 's'} and ${d.mistakes} mistake${d.mistakes === 1 ? '' : 's'}.`;
  let worstLine = '';
  if (d.worst) {
    const where = `${d.worst.opponent ? ` against ${d.worst.opponent}` : ''}${d.worst.opening ? ` in the ${d.worst.opening}` : ''}`;
    const better = d.worst.bestMoveSan ? ` ${d.worst.bestMoveSan} was the move.` : '';
    const drop = d.worst.cpLoss > 0 ? `, dropping about ${pawns(d.worst.cpLoss)} points` : '';
    worstLine = ` The worst was ${d.worst.san} on move ${d.worst.moveNumber} — ${withArticle(d.worst.classification)} in the ${phaseWord(d.worst.phase)}${where}${drop}.${better}`;
  }
  return { facts: `${tally}${worstLine} Ask to drill your mistakes to queue them up.`, bestMoveSan: d.worst?.bestMoveSan ?? null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Errors split by how the game stood when they happened. */
interface ErrorsBySituationLike {
  winning: number;
  equal: number;
  losing: number;
}

/**
 * assembleErrorsBySituationAnswer — "do I blunder more when I'm winning /
 * losing?" Voices where the student's serious errors concentrate (winning vs
 * equal vs losing) and coaches to the dominant leak. Computed
 * (getMistakeInsights.errorsBySituation). Returns null with no errors. G0.
 */
export function assembleErrorsBySituationAnswer(e: ErrorsBySituationLike): GroundedAnswer | null {
  const total = e.winning + e.equal + e.losing;
  if (total <= 0) return null;
  const buckets: Array<{ key: 'winning' | 'equal' | 'losing'; n: number }> = [
    { key: 'winning', n: e.winning },
    { key: 'equal', n: e.equal },
    { key: 'losing', n: e.losing },
  ];
  buckets.sort((a, b) => b.n - a.n);
  const top = buckets[0];
  const pct = Math.round((top.n / total) * 100);
  const where = top.key === 'winning'
    ? "when you're already winning"
    : top.key === 'equal'
      ? 'in equal, balanced positions'
      : "when you're already worse";
  const lead = `Of your ${total} serious error${total === 1 ? '' : 's'}, ${pct}% (${top.n}) come ${where}.`;
  const coaching = top.key === 'winning'
    ? " The pattern is relaxing once you're ahead — keep calculating your opponent's tricks when you're winning, because that's where you leak the most points."
    : top.key === 'equal'
      ? " The errors cluster in tense, level positions — slow down at the critical moment and check every opponent threat before you commit."
      : " You crack most when already under pressure — practice defending worse positions patiently instead of lashing out.";
  return { facts: lead + coaching, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's most persistent misconception, from the tagged bucket. */
interface MisconceptionsLike {
  top: {
    label: string;
    bucket: string;
    total: number;
    openCount: number;
    /** Whole days since the last instance; null if unknown. */
    lastSeenDaysAgo: number | null;
  } | null;
  distinctTags: number;
}

/**
 * assembleMisconceptionsAnswer — "what thinking errors / misconceptions do I
 * make — am I still making them?" Voices the most-logged misconception, its
 * bucket, how recently it last surfaced, and whether it's still an active
 * pattern (due to resurface) or resting (spaced out) — David's "old error vs
 * still making it" (2026-06-19). Computed (getMisconceptionProfile). Returns
 * null with no logged misconceptions. G0.
 */
export function assembleMisconceptionsAnswer(m: MisconceptionsLike): GroundedAnswer | null {
  if (!m.top || m.top.total <= 0) return null;
  const t = m.top;
  const recency = t.lastSeenDaysAgo === null
    ? ''
    : t.lastSeenDaysAgo <= 1
      ? 'You made it as recently as today'
      : t.lastSeenDaysAgo <= 7
        ? `You last made it ${t.lastSeenDaysAgo} day${t.lastSeenDaysAgo === 1 ? '' : 's'} ago`
        : t.lastSeenDaysAgo <= 45
          ? `You last made it about ${Math.max(1, Math.round(t.lastSeenDaysAgo / 7))} week${Math.round(t.lastSeenDaysAgo / 7) === 1 ? '' : 's'} ago`
          : `You last made it about ${Math.round(t.lastSeenDaysAgo / 30)} month${Math.round(t.lastSeenDaysAgo / 30) === 1 ? '' : 's'} ago`;
  const active = t.openCount > 0
    ? `${recency ? recency + ', and it is' : 'It is'} still an active pattern — due to resurface in your training now.`
    : `${recency ? recency + '. ' : ''}It is resting for now — you have been spacing it out well.`;
  const bucket = t.bucket && t.bucket !== 'uncategorized' ? ` It is ${withArticle(t.bucket)} misconception.` : '';
  const lead = `Your most persistent thinking error is "${t.label}" — logged ${t.total} time${t.total === 1 ? '' : 's'}.`;
  const more = m.distinctTags > 1
    ? ` You have ${m.distinctTags} distinct misconception patterns tracked. This is the one to fix first.`
    : '';
  return { facts: `${lead}${bucket} ${active}${more}`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's tactical profile — a subset of getTacticInsights. */
interface TacticsProfileLike {
  totalGames: number;
  awarenessRate: number;               // %
  found: number;
  missed: number;
  /** Misses per motif row of the master list (`tacticMotifs`), desc by count —
   *  the same names the Weaknesses and Insights tabs read; `null` = a shot no
   *  reader names. */
  missedByMotif: ReadonlyArray<{ motif: MotifId | null; count: number }>;
  worstPhase: { phase: string; count: number } | null;
  /** Avg centipawn cost of the most-missed motif (missedByMotif[0].avgCost). */
  topMissAvgCost?: number;
  /** The single costliest missed tactic (worstMisses[0]). */
  worstMiss?: { san: string; opponentName: string } | null;
  /** The student's sharpest found combination on record (bestSequences[0]). */
  bestSequence?: { san: string; opponentName: string } | null;
  /** Distinct tactic types found across games (tacticTypeBreadth). */
  breadthDistinct?: number;
  /** Whether brilliancies spread across games or cluster (brilliantConcentration). */
  brillianceShape?: 'spread' | 'clustered' | 'insufficient';
}

/**
 * assembleTacticsProfileAnswer — "how are my tactics / what tactics do I miss?"
 * Voices tactical awareness rate, found-vs-missed, the motif missed most, and
 * the phase where misses cluster, then suggests drilling that motif. Computed
 * (getTacticInsights). Distinct from the live-board "is there a tactic here"
 * (isTacticsQuestion). Returns null with no tactic data. G0.
 */
export function assembleTacticsProfileAnswer(t: TacticsProfileLike): GroundedAnswer | null {
  if (t.totalGames <= 0 || (t.found + t.missed) <= 0) return null;
  const topRow = t.missedByMotif.find((x) => x.motif && x.count > 0) ?? null;
  const top = topRow?.motif ? { word: MOTIFS[topRow.motif].word, count: topRow.count } : null;

  // No missed tactics in the analyzed games. The awareness-RATE framing is
  // degenerate here: missed === 0 ⟹ rate is a vacuous 100%, and "lift your
  // awareness rate" contradicts itself (there is no gap to lift). "found" also
  // counts every brilliant/great move, so trumpeting "100% tactical awareness"
  // for a club player reads as a fake stat (David's screenshot, 2026-07-13).
  // Report the clean sheet honestly WITHOUT the 100% claim, and point forward.
  const best = t.bestSequence && t.bestSequence.san
    ? ` Your sharpest shot on record: ${t.bestSequence.san}${t.bestSequence.opponentName ? ` against ${t.bestSequence.opponentName}` : ''}.`
    : '';
  const breadth = typeof t.breadthDistinct === 'number' && t.breadthDistinct > 0
    ? ` You've found ${t.breadthDistinct} distinct tactic type${t.breadthDistinct === 1 ? '' : 's'} — ${t.breadthDistinct >= 8 ? 'a broad tactical vocabulary' : 'room to widen your pattern range'}.`
    : '';
  const brill = t.brillianceShape === 'clustered'
    ? ' Your brilliancies bunch into a few games rather than spreading across many.'
    : '';

  if (t.missed === 0) {
    const lead = `Your analyzed games show no missed tactical shot — and ${t.found} sharp tactical move${t.found === 1 ? '' : 's'} you did find.`;
    const suggest = ' Keep drilling mixed tactics — step up the difficulty to keep finding them under pressure.';
    return { facts: lead + best + breadth + brill + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }

  const lead = `Your tactical awareness is ${t.awarenessRate}% — you spot ${t.found} tactic${t.found === 1 ? '' : 's'} and miss ${t.missed}.`;
  const byType = top
    ? ` The motif you miss most is the ${top.word} (${top.count} time${top.count === 1 ? '' : 's'}).`
    : '';
  const cost = top && typeof t.topMissAvgCost === 'number' && t.topMissAvgCost > 0
    ? ` Those cost about ${pawns(t.topMissAvgCost)} points each.`
    : '';
  const phase = t.worstPhase && t.worstPhase.count > 0
    ? ` Most of those misses come in the ${phaseWord(t.worstPhase.phase)}.`
    : '';
  const worst = t.worstMiss && t.worstMiss.san
    ? ` Your costliest miss was ${t.worstMiss.san}${t.worstMiss.opponentName ? ` against ${t.worstMiss.opponentName}` : ''}.`
    : '';
  const suggest = top
    ? ` Drill ${top.word} puzzles to close that gap.`
    : ' Keep drilling mixed tactics to lift your awareness rate.';
  return { facts: lead + byType + cost + phase + worst + best + breadth + brill + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** The student's per-phase profile — phaseAccuracy + critical-moment accuracy. */
interface PhaseProfileLike {
  phaseAccuracy: ReadonlyArray<{ phase: string; accuracy: number; mistakes: number; moveCount: number }>;
  criticalByPhase: ReadonlyArray<{ phase: string; accuracyPct: number; total: number }>;
  /** Per-phase average centipawn loss (getMistakeInsights.errorsByPhase). */
  cpLossByPhase?: ReadonlyArray<{ phase: string; avgCpLoss: number }>;
}

/**
 * assemblePhaseProfileAnswer — "which phase am I weakest in / where do I lose?"
 * Voices accuracy per phase (opening/middlegame/endgame), names the weakest, and
 * folds in critical-moment decision quality, then suggests focusing there.
 * Computed (getOverviewInsights.phaseAccuracy + criticalMomentsAccuracy).
 * Returns null with no analyzed moves. G0.
 */
export function assemblePhaseProfileAnswer(p: PhaseProfileLike): GroundedAnswer | null {
  const played = p.phaseAccuracy.filter((x) => x.moveCount > 0 && x.accuracy > 0);
  if (played.length === 0) return null;
  const order: Record<string, number> = { opening: 0, middlegame: 1, endgame: 2 };
  const sorted = [...played].sort((a, b) => (order[a.phase] ?? 9) - (order[b.phase] ?? 9));
  const readout = sorted.map((x) => `${phaseWord(x.phase)} ${x.accuracy}%`).join(', ');
  const worst = [...played].sort((a, b) => a.accuracy - b.accuracy)[0];
  const worstLine = ` Your weakest is the ${phaseWord(worst.phase)} at ${worst.accuracy}%${worst.mistakes > 0 ? `, where you also make the most mistakes` : ''}.`;
  const worstCp = p.cpLossByPhase?.find((x) => x.phase === worst.phase);
  const cpLine = worstCp && worstCp.avgCpLoss > 0
    ? ` You bleed about ${worstCp.avgCpLoss} centipawns a game there.`
    : '';
  const crit = p.criticalByPhase.filter((x) => x.total > 0);
  const critWorst = crit.length ? [...crit].sort((a, b) => a.accuracyPct - b.accuracyPct)[0] : null;
  const critLine = critWorst
    ? ` On the game's critical moments, the ${phaseWord(critWorst.phase)} is softest — you find the best move ${critWorst.accuracyPct}% of the time there.`
    : '';
  const suggest = ` Put your training into the ${phaseWord(worst.phase)}.`;
  return { facts: `Your accuracy by phase: ${readout}.` + worstLine + cpLine + critLine + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ═══ IMPROVEMENT TREND (David 2026-07-04 misroute fix) — "am I improving?" ═══
// The temporal answer a trend question actually wants: is the student's play
// getting BETTER OVER TIME, not a dump of current weaknesses (that's the
// progress vertical). Grounded in phaseStrengthOverTime (per-phase monthly
// accuracy from the student's OWN analyzed games).

/** The subset of `PhaseStrengthMatrix` the trend answer needs. */
interface TrendMatrixLike {
  monthLabels: string[];
  monthsAsc: string[];
  rows: ReadonlyArray<{
    phase: 'opening' | 'middlegame' | 'endgame';
    cells: ReadonlyArray<{ accuracyPct: number | null; samples: number }>;
  }>;
}

/**
 * assembleTrendAnswer — "am I improving / getting better / trending up?". Voiced
 * from phaseStrengthOverTime: computes a samples-weighted OVERALL accuracy per
 * month, then reports the DIRECTION + magnitude from the earliest month with
 * data to the latest, plus the standout phase. Returns null with fewer than two
 * months of analyzed data (you can't call a trend from one point) so the caller
 * falls through to a computed "not enough history yet" line. Every number is
 * read from the matrix — nothing invented. G0.
 */
export function assembleTrendAnswer(matrix: TrendMatrixLike): GroundedAnswer | null {
  const n = matrix.monthsAsc.length;
  const monthly: Array<{ label: string; acc: number | null }> = [];
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let samples = 0;
    for (const row of matrix.rows) {
      const cell = row.cells[i];
      if (cell && cell.accuracyPct !== null && cell.samples > 0) {
        sum += cell.accuracyPct * cell.samples;
        samples += cell.samples;
      }
    }
    monthly.push({ label: matrix.monthLabels[i] ?? matrix.monthsAsc[i], acc: samples > 0 ? Math.round(sum / samples) : null });
  }
  const withData = monthly.filter((m): m is { label: string; acc: number } => m.acc !== null);
  if (withData.length < 2) return null;
  const first = withData[0];
  const last = withData[withData.length - 1];
  const delta = last.acc - first.acc;
  const parts: string[] = [];
  if (delta >= 4) {
    parts.push(`Over the last few months your overall accuracy has climbed from ${first.acc}% in ${first.label} to ${last.acc}% in ${last.label} — you're improving.`);
  } else if (delta <= -4) {
    parts.push(`Over the last few months your overall accuracy has slipped from ${first.acc}% in ${first.label} to ${last.acc}% in ${last.label}.`);
  } else {
    parts.push(`Over the last few months your overall accuracy has held roughly steady, around ${last.acc}% (${first.label}: ${first.acc}%, ${last.label}: ${last.acc}%).`);
  }
  // Standout phase — biggest first→last accuracy swing among phases with ≥2 data points.
  let standout: { phase: string; delta: number; from: number; to: number } | null = null;
  for (const row of matrix.rows) {
    const pts = row.cells.filter((c): c is { accuracyPct: number; samples: number } => c.accuracyPct !== null && c.samples > 0);
    if (pts.length < 2) continue;
    const d = pts[pts.length - 1].accuracyPct - pts[0].accuracyPct;
    if (!standout || Math.abs(d) > Math.abs(standout.delta)) {
      standout = { phase: row.phase, delta: d, from: pts[0].accuracyPct, to: pts[pts.length - 1].accuracyPct };
    }
  }
  if (standout && Math.abs(standout.delta) >= 5) {
    const verb = standout.delta > 0 ? 'improved the most' : 'slipped the most';
    parts.push(`Your ${phaseWord(standout.phase)} ${verb}, from ${standout.from}% to ${standout.to}%.`);
  }
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ═══ WAVE 2 — the REPERTOIRE-GAP cluster (David 2026-07-04: "I LOVE THIS STYLE
// OF QUESTION!"): where you leave book, the holes you're least prepared for, and
// what to learn next. Grounded in getOpeningInsights (repertoireCoverage +
// worstResults). ═══

/** The student's repertoire-gap picture — off-book rate + the openings they
 *  score worst against (their softest matchups) — a subset of getOpeningInsights,
 *  handed to `assembleRepertoireGapAnswer`. */
interface RepertoireGapLike {
  kind: 'out-of-book' | 'hole' | 'learn-next';
  offBookPct: number | null;         // 0-100, % of games leaving prep (or null)
  totalGames: number;
  /** Openings the student scores worst against, richest signal first. */
  worstAgainst: ReadonlyArray<{ name: string; winRate: number; games: number }>;
  /** Openings the student scores BEST against (getOpeningInsights.bestResults). */
  bestAgainst?: ReadonlyArray<{ name: string; winRate: number; games: number }>;
  /** THE HOME-OPENING READ for 'learn-next' (PLAN §E3 / §A3): the student's
   *  own openings ranked by VOLUME × SCORE DEFICIT through the volume floor
   *  (`rankOpeningsByVolume`, weakest first, per colour). "What should I learn
   *  next" is answered from what they PLAY MOST — the worst line inside it —
   *  never from a 3-game 0% matchup. Absent when the caller has no per-colour
   *  game data (then the matchup read below still speaks, floor-checked). */
  homeCandidates?: ReadonlyArray<{ name: string; color: 'white' | 'black'; games: number; winRate: number; thin: boolean }>;
  /** Games per colour — the floor's denominator for `worstAgainst`. */
  gamesByColor?: { white: number; black: number };
}

/**
 * assembleRepertoireGapAnswer — the grounded "where do I leave theory / what's a
 * hole in my repertoire / what should I learn next?" answer (David 2026-07-04).
 * Voiced from the off-book rate + the openings the student scores worst against
 * (getOpeningInsights). Honest: it names the softest matchup by the real score,
 * never claims a coverage number it didn't compute. Ends by pointing at the fix.
 * Returns null with no opening/game data. G0.
 */
export function assembleRepertoireGapAnswer(g: RepertoireGapLike): GroundedAnswer | null {
  const worst = g.worstAgainst.filter((w) => w.name && w.games > 0);
  const top = worst[0] ?? null;
  const offBook = typeof g.offBookPct === 'number' && g.offBookPct >= 0;
  if (g.totalGames <= 0 || (!top && !offBook)) return null;

  if (g.kind === 'out-of-book') {
    const lead = offBook
      ? `About ${Math.round(g.offBookPct as number)}% of your games leave your prepared repertoire.`
      : `You drift out of your prep more than you'd like.`;
    const where = top
      ? ` Where it costs you most: you score only ${top.winRate}% against ${top.name} over ${top.games} games.`
      : '';
    const bestTop = g.bestAgainst?.find((b) => b.name && b.games > 0) ?? null;
    const flip = bestTop && (!top || bestTop.name !== top.name)
      ? ` On the flip side, you're strongest against ${bestTop.name} (${bestTop.winRate}% over ${bestTop.games} games).`
      : '';
    const suggest = top
      ? ` Extend your prep against ${top.name} first — that's where leaving book hurts most.`
      : ` Pin down your lines a few moves deeper so you're not improvising early.`;
    return { facts: lead + where + flip + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }

  if (g.kind === 'learn-next') {
    // HOME-OPENING FIRST (PLAN §E3): the line to learn next is the weakest
    // line INSIDE what the student plays most — the ranking already applied
    // the volume floor, so a floor-clearing row is a real verdict and a thin
    // row speaks only with its sample size.
    const home = (g.homeCandidates ?? []).filter((h) => h.name && h.games > 0);
    const solid = home.filter((h) => !h.thin);
    if (solid.length > 0) {
      const lead = solid[0];
      const second = solid.find((h) => h.color !== lead.color);
      const facts =
        `The thing to learn next is inside what you already play: your ${lead.name} as ${lead.color} scores ${lead.winRate}% over ${lead.games} games — ` +
        `that's the biggest hole in your own repertoire, so deepen that line before adding a new opening` +
        (second ? `. As ${second.color} the same read is your ${second.name} (${second.winRate}% over ${second.games} games)` : '') +
        `. Want me to teach you the line, or drill the positions you keep going wrong in?`;
      return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
    }
    // Nothing clears the floor — say the thin read WITH its size, and the
    // matchup read only if IT clears the floor. Never a bare 3-game 0%.
    const thinHome = home[0] ?? null;
    const floorTop = worst.find((w) => {
      const colourGames = g.gamesByColor ? Math.max(g.gamesByColor.white, g.gamesByColor.black) : 0;
      return clearsVolumeFloor(w.games, colourGames);
    }) ?? null;
    if (floorTop) {
      const facts =
        `The opening to learn next is a real answer to ${floorTop.name} — it's your worst matchup at ${floorTop.winRate}% over ${floorTop.games} games. Want me to teach you a line against it?`;
      return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
    }
    if (thinHome) {
      const facts =
        `There aren't enough games in any one opening to call a weakest line yet — your most-played so far is the ${thinHome.name} as ${thinHome.color}, ` +
        `${thinHome.winRate}% over only ${thinHome.games} game${thinHome.games === 1 ? '' : 's'}. Play or import more games in it to find the exact hole. ` +
        `Want to learn that line now?`;
      return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
    }
    if (!top) return null;
    const facts =
      `Your worst matchup so far is ${top.name} at ${top.winRate}% — but that's only ${top.games} game${top.games === 1 ? '' : 's'}, too few to build a repertoire decision on. ` +
      `Play or import a few more to see what to learn next from real numbers.`;
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
  }

  // 'hole'
  if (!top) {
    // No worst-matchup signal but we know the off-book rate.
    return {
      facts: `The clearest gap is your prep depth — about ${Math.round(g.offBookPct as number)}% of your games leave book. Drill your repertoire lines deeper so you're not improvising.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
    };
  }
  const runnerUp = worst[1] ? `, then ${worst[1].name} (${worst[1].winRate}%)` : '';
  const facts =
    `Your softest spot is ${top.name} — you score just ${top.winRate}% against it over ${top.games} games, your worst matchup${runnerUp}. That's the gap to plug. Want a solid line against ${top.name}?`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ═══ WAVE 3 — accuracy/move-quality, consistency/activity, converting/winning.
// The rest of the weakness-tab numbers, each ending in a suggestion. ═══

/** Accuracy + move-quality profile — a subset of getOverviewInsights. */
interface AccuracyLike {
  totalGames: number;
  avgAccuracy: number;
  accuracyWhite: number;
  accuracyBlack: number;
  bestMoveAgreement: number;      // % of moves matching the engine's top choice
  brilliant: number;
  great: number;
  blunders: number;
  /** Full move-quality distribution (classificationCounts) — optional. */
  good?: number;
  book?: number;
  inaccuracies?: number;
  mistakes?: number;
}

/**
 * assembleAccuracyAnswer — "how accurate am I / how engine-like is my play?"
 * Voices average accuracy, per-colour accuracy, best-move agreement, and the
 * move-quality highlights, then suggests where to tighten up. Computed
 * (getOverviewInsights). Returns null with no analyzed games. G0.
 */
export function assembleAccuracyAnswer(a: AccuracyLike): GroundedAnswer | null {
  if (a.totalGames <= 0 || a.avgAccuracy <= 0) return null;
  const perColor = (a.accuracyWhite > 0 || a.accuracyBlack > 0)
    ? ` As White you play at ${a.accuracyWhite}%, as Black ${a.accuracyBlack}%.`
    : '';
  const agree = a.bestMoveAgreement > 0
    ? ` You match the engine's top move ${a.bestMoveAgreement}% of the time.`
    : '';
  // Full move-quality distribution when the counts are supplied (Overview →
  // Move Quality); falls back to the brilliant/great/blunder highlights.
  const dist: string[] = [];
  if (a.brilliant > 0) dist.push(`${a.brilliant} brilliant`);
  if (a.great > 0) dist.push(`${a.great} great`);
  const solid = (a.good ?? 0) + (a.book ?? 0);
  if (solid > 0) dist.push(`${solid} solid`);
  if ((a.inaccuracies ?? 0) > 0) dist.push(`${a.inaccuracies} inaccuracies`);
  if ((a.mistakes ?? 0) > 0) dist.push(`${a.mistakes} mistakes`);
  if (a.blunders > 0) dist.push(`${a.blunders} blunders`);
  const quality = dist.length ? ` Your move mix: ${dist.join(', ')}.` : '';
  // Suggestion — the biggest lever.
  const colorGap = Math.abs(a.accuracyWhite - a.accuracyBlack);
  const suggest = colorGap >= 8 && (a.accuracyWhite > 0 && a.accuracyBlack > 0)
    ? ` Your ${a.accuracyWhite < a.accuracyBlack ? 'White' : 'Black'} games are the weaker side — put your reps there.`
    : a.bestMoveAgreement > 0 && a.bestMoveAgreement < 45
      ? ' Work on calculation — you\'re leaving the best move on the table too often.'
      : ' Cutting blunders is the fastest way to lift this — drill your saved mistake puzzles.';
  return { facts: `Your average accuracy is ${a.avgAccuracy}%.` + perColor + agree + quality + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Consistency + activity + time-control profile. */
interface ConsistencyLike {
  currentWinStreak: number;
  longestWinStreak: number;
  timeControls: ReadonlyArray<{ bucket: string; winRatePct: number; games: number; avgAccuracyPct: number | null }>;
  /** Best run of first-try puzzle solves (StreakStats.longestSolveStreak). */
  longestSolveStreak?: number;
  /** Activity in the last year (activityHeatmap): games + distinct active days. */
  activity?: { totalGames: number; activeDays: number };
}

/**
 * assembleConsistencyAnswer — "how consistent am I / what time control am I best
 * at / am I on a streak?" Voices the win streak + the best/worst time control,
 * then suggests where to focus. Computed (streaks + timeControlPerformance).
 * Returns null with no games. G0.
 */
export function assembleConsistencyAnswer(c: ConsistencyLike): GroundedAnswer | null {
  const tc = c.timeControls.filter((t) => t.games > 0).sort((a, b) => b.winRatePct - a.winRatePct);
  if (tc.length === 0 && c.longestWinStreak <= 0) return null;
  const streak = c.longestWinStreak > 0
    ? c.currentWinStreak > 0
      ? `You're on ${withArticle(c.currentWinStreak)}-game win streak (your best is ${c.longestWinStreak}).`
      : `Your longest win streak is ${c.longestWinStreak} games.`
    : `You're building your first win streak.`;
  const solve = c.longestSolveStreak && c.longestSolveStreak > 0
    ? ` Your best puzzle run is ${c.longestSolveStreak} solved first-try in a row.`
    : '';
  const act = c.activity && c.activity.totalGames > 0
    ? ` Over the last year you've played ${c.activity.totalGames} game${c.activity.totalGames === 1 ? '' : 's'} across ${c.activity.activeDays} active day${c.activity.activeDays === 1 ? '' : 's'}.`
    : '';
  const best = tc[0] ?? null;
  const worst = tc.length > 1 ? tc[tc.length - 1] : null;
  const tcLine = best
    ? ` You play best at ${best.bucket} (${best.winRatePct}% over ${best.games} games)${worst ? `, and weakest at ${worst.bucket} (${worst.winRatePct}%)` : ''}.`
    : '';
  const suggest = worst
    ? ` If you want a steadier rating, slow down in your ${worst.bucket} games — that's where results dip.`
    : ' Keep a regular cadence and your consistency is tracked over time.';
  return { facts: streak + solve + act + tcLine + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Converting / winning-shape profile. */
interface ConvertingLike {
  totalWins: number;
  thrownWins: number;
  comebackWins: number;
  quickWins: number;
  grindWins: number;
  midLengthWins: number;
}

/**
 * assembleConvertingAnswer — "do I convert winning positions / do I throw away
 * wins / how do I win?" Voices thrown wins vs comebacks + the win-shape mix, then
 * suggests the lever. Computed (getMistakeInsights.thrownWins + comebackWins +
 * winShapeStats). Returns null with no wins/data. G0.
 */
export function assembleConvertingAnswer(c: ConvertingLike): GroundedAnswer | null {
  if (c.totalWins <= 0 && c.thrownWins <= 0) return null;
  const thrown = c.thrownWins > 0
    ? `You've thrown away ${c.thrownWins} winning position${c.thrownWins === 1 ? '' : 's'}.`
    : `You rarely let a winning position slip — nice.`;
  const comeback = c.comebackWins > 0
    ? ` On the flip side, you've pulled off ${c.comebackWins} comeback win${c.comebackWins === 1 ? '' : 's'} from a losing spot.`
    : '';
  const shapeParts: string[] = [];
  if (c.quickWins > 0) shapeParts.push(`${c.quickWins} quick`);
  if (c.midLengthWins > 0) shapeParts.push(`${c.midLengthWins} mid-length`);
  if (c.grindWins > 0) shapeParts.push(`${c.grindWins} grind`);
  const shape = shapeParts.length && c.totalWins > 0
    ? ` Of your ${c.totalWins} wins: ${shapeParts.join(', ')}.`
    : '';
  const suggest = c.thrownWins >= 2
    ? ' Converting winning positions is your biggest leak — practice technique from a winning position, not just tactics.'
    : c.grindWins > c.quickWins
      ? ' You win by grinding — sharpening your attacking play could turn some of those long games into quick ones.'
      : ' Keep converting cleanly; add endgame technique to close out the tight ones.';
  return { facts: thrown + comeback + shape + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ═══ WAVE 4 — colour, records/bests, puzzle stats, tactic transfer gap. ═══

/** Better-as-White-or-Black profile. */
interface ColorLike {
  totalGames: number;
  winRateWhite: number; winRateBlack: number;
  accuracyWhite: number; accuracyBlack: number;
  /** From colorProficiencyMismatch — the inversion (better at the colour you
   *  play less), when it exists; null otherwise. */
  inversion: { preferredColor: string; otherColor: string; inversionPoints: number } | null;
}
/** assembleColorAnswer — "am I better as White or Black?" G0. */
export function assembleColorAnswer(c: ColorLike): GroundedAnswer | null {
  if (c.totalGames <= 0 || (c.winRateWhite <= 0 && c.winRateBlack <= 0)) return null;
  const better = c.winRateWhite >= c.winRateBlack ? 'White' : 'Black';
  const acc = (c.accuracyWhite > 0 || c.accuracyBlack > 0)
    ? ` Your accuracy is ${c.accuracyWhite}% as White, ${c.accuracyBlack}% as Black.`
    : '';
  const inversion = c.inversion && c.inversion.inversionPoints >= 5 ? c.inversion : null;
  const inv = inversion
    ? ` Interesting — you play ${inversion.preferredColor} more, but you actually score better as ${inversion.otherColor}.`
    : '';
  const suggest = inversion
    ? ` Lean into your ${inversion.otherColor} games — that's your stronger side.`
    : ` You're stronger as ${better} — your ${better === 'White' ? 'Black' : 'White'} games are where the points are hiding.`;
  return { facts: `As White you win ${c.winRateWhite}%, as Black ${c.winRateBlack}%.` + acc + inv + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Personal records / bests. */
interface RecordsLike {
  totalGames: number;
  highestBeaten: { name: string; elo: number } | null;
  fastestWin: { moves: number } | null;
  longestGame: { moves: number } | null;
  bestAccuracyGame: { accuracyPct: number } | null;
  /** The strongest player who has BEATEN the student — answers "who beats me"
   *  (overview.lowestLostTo). Added 2026-07-10 so "who beats me" gets real data
   *  instead of a best-scalp mismatch (David: "answers must make sense"). */
  nemesis?: { name: string; elo: number } | null;
}
/** assembleRecordsAnswer — "my best game / fastest win / records". G0. */
export function assembleRecordsAnswer(r: RecordsLike): GroundedAnswer | null {
  if (r.totalGames <= 0) return null;
  const parts: string[] = [];
  if (r.highestBeaten) parts.push(`your best scalp is ${r.highestBeaten.name} (${r.highestBeaten.elo})`);
  if (r.nemesis) parts.push(`the strongest player to beat you was ${r.nemesis.name} (${r.nemesis.elo})`);
  if (r.bestAccuracyGame) parts.push(`your most accurate game hit ${r.bestAccuracyGame.accuracyPct}%`);
  if (r.fastestWin) parts.push(`your fastest win took ${r.fastestWin.moves} moves`);
  if (r.longestGame) parts.push(`your longest game ran ${r.longestGame.moves} moves`);
  if (parts.length === 0) return null;
  return { facts: `Your records: ${andList(parts)}. Want to replay your best game?`, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Record vs a specific opening family. */
interface OpeningRecordLike {
  openingName: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  asWhite: number;
  asBlack: number;
  winRatePct: number;
}
/** assembleOpeningRecordAnswer — "how do I do against the Sicilian?" G0. */
export function assembleOpeningRecordAnswer(r: OpeningRecordLike): GroundedAnswer | null {
  if (r.games <= 0) return null;
  const side = r.asWhite > 0 && r.asBlack > 0
    ? ` (${r.asWhite} as White, ${r.asBlack} as Black)`
    : r.asWhite > 0
      ? ` (${r.asWhite} as White)`
      : r.asBlack > 0
        ? ` (${r.asBlack} as Black)`
        : '';
  const wdl = `${r.wins}W-${r.draws}D-${r.losses}L`;
  // Suggestion keys off the win rate: below 45% is a real weak spot to drill.
  const suggest = r.winRatePct < 45
    ? ` That's below your average — the ${r.openingName} is a weak spot worth drilling.`
    : r.winRatePct >= 60
      ? ` The ${r.openingName} is a strength — keep leaning on it.`
      : ` Solid but not dominant — a few drilled lines would tip more of these your way.`;
  return {
    facts: `In the ${r.openingName} you're ${wdl} across ${r.games} game${r.games === 1 ? '' : 's'}${side} — ${withArticle(r.winRatePct)}% win rate.` + suggest,
    bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
  };
}

/** Record vs a specific opponent. */
interface OpponentRecordLike {
  opponentName: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  avgOpponentElo: number | null;
}
/** assembleOpponentRecordAnswer — "what's my record vs <name>?" G0. */
export function assembleOpponentRecordAnswer(r: OpponentRecordLike): GroundedAnswer | null {
  if (r.games <= 0) return null;
  const wdl = `${r.wins}W-${r.draws}D-${r.losses}L`;
  const elo = r.avgOpponentElo ? ` (averaging ${r.avgOpponentElo})` : '';
  const winRate = Math.round((r.wins / r.games) * 100);
  const suggest = r.wins > r.losses
    ? ` You have their number — keep doing what works.`
    : r.losses > r.wins
      ? ` They've had the better of it — worth reviewing those losses to find the pattern.`
      : ` Dead even — the next few games decide it.`;
  return {
    facts: `Against ${r.opponentName}${elo} you're ${wdl} across ${r.games} game${r.games === 1 ? '' : 's'} — ${winRate}%.` + suggest,
    bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
  };
}

/** Rating of the student's last move (computed by moveRating.ts). */
interface MoveRatingLike {
  playedSan: string;
  wasBest: boolean;
  cpLoss: number;
  quality: 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
  betterSan: string | null;
  betterFromTo: { from: string; to: string } | null;
  missedMate: number | null;
  allowedMate: number | null;
  /** Pre-rendered grounded "why it's brilliant" line (describeBrilliancy), when
   *  the move is a true brilliancy — sacrifice / only-move / mate. Null/absent
   *  otherwise. Rendered in moveRating.ts so this module needs no runtime import
   *  of the brilliancy detector (which itself depends on describeSacrifice here,
   *  a would-be cycle). */
  brilliancyWhy?: string | null;
  /** The ONE error computer's sentence and proof line (`errorCallFor`),
   *  computed by the caller so this module needs no runtime import of it. */
  errorCall?: { sentence: string; line: WalkableLine | null } | null;
}
/** assembleMoveRatingAnswer — "was that a good move?" G0. States the computed
 *  verdict, the eval swing, and the better move (with a green arrow) when the
 *  student missed it. No praise-for-praise — the verdict IS the content. A true
 *  brilliancy leads with the computed WHY (why the sacrifice/only-move is sound),
 *  which directly answers "was that brilliant, and why?". */
export function assembleMoveRatingAnswer(r: MoveRatingLike): GroundedAnswer | null {
  const better = r.betterSan ? ` The engine preferred ${r.betterSan}.` : '';
  const arrow = r.betterSan && r.betterFromTo
    ? { bestMoveSan: r.betterSan, bestMoveFromTo: r.betterFromTo }
    : { bestMoveSan: null, bestMoveFromTo: null };

  let verdict: string;
  if (r.brilliancyWhy) {
    // A true brilliancy — lead with the grounded reason. It was the best move,
    // so there is no "better" to offer and no eval given up.
    verdict = r.brilliancyWhy;
  } else if (r.allowedMate !== null) {
    verdict = `${r.playedSan} walks into a forced mate in ${r.allowedMate}.${better}`;
  } else if (r.missedMate !== null) {
    verdict = `${r.playedSan} misses a forced mate in ${r.missedMate}.${better}`;
  } else if (r.wasBest || r.quality === 'best') {
    verdict = `${r.playedSan} was the engine's top move — you gave up nothing.`;
  } else if (r.quality === 'excellent') {
    verdict = `${r.playedSan} is within a whisker of best.${better}`;
  } else if (r.quality === 'good') {
    verdict = `${r.playedSan} is fine. It gave up very little.${better}`;
  } else if (r.errorCall) {
    // WHY IT FAILED, FROM THE ONE ERROR COMPUTER (David 2026-10-10: "Unity!").
    verdict = `${r.playedSan} was ${r.errorCall.sentence}`;
  } else if (r.quality === 'inaccuracy') {
    verdict = `${r.playedSan} is a slight inaccuracy.${better}`;
  } else if (r.quality === 'mistake') {
    verdict = `${r.playedSan} is a mistake.${better}`;
  } else {
    verdict = `${r.playedSan} is a blunder.${better}`;
  }

  return { facts: verdict, ...arrow, sources: ['engine:stockfish'], ...(r.errorCall?.line && !r.brilliancyWhy ? { lines: [r.errorCall.line] } : {}) };
}

// ═══ RETROSPECTIVE MOVE — "why was Ke2 bad?", "what did you have in mind with
// Bc5?", "why was taking on e5 good?" (PLAN §E1, 2026-09-22). ═══

/** Everything the retrospective verdict needs, resolved by the lane: the ply
 *  it found BY COORDINATES, whose move it was, and the engine's read of that
 *  position (stored annotation or a fresh search — the assembler cannot tell
 *  and does not care). `cpLoss`/`quality` null = no engine read in hand. */
interface RetrospectiveMoveLike {
  playedSan: string;
  fenBefore: string;
  /** 1-based move number of the ply ("move 7"). */
  moveNumber: number;
  moverColor: 'white' | 'black';
  /** Whose move it was — the STUDENT's, the COACH's own reply (Learn/Play), or
   *  a human OPPONENT's (an imported game in review). The coach owns only the
   *  moves it played: "my skill-level move" is never said about an opponent. */
  mover: 'student' | 'coach' | 'opponent';
  bestMoveUci: string | null;
  cpLoss: number | null;
  quality: MoveRatingLike['quality'] | null;
  missedMate: number | null;
  allowedMate: number | null;
  /** The ONE error computer's sentence and proof line (`errorCallFor`), in
   *  the MOVER's voice — re-seated here for a move the student did not make. */
  errorCall?: { sentence: string; line: WalkableLine | null } | null;
}

/**
 * assembleRetrospectiveAnswer — the grounded verdict on a move ALREADY ON THE
 * TAPE. G0/G3: what the move did is chess.js geometry (`describeMoveGeometry`
 * / the fundamental it served), the verdict is the engine's cp swing at THAT
 * ply, and the better move + its reason are `explainBestMoveGrounded` — the
 * same computers the move-rating and slip lanes speak from, aimed at the ply
 * the student named instead of whatever was played last.
 *
 * THE SEAT IS PART OF THE ANSWER. A coach's own move is answered as such —
 * "that was my move; the engine preferred X" — never graded as if the student
 * had played it (prod 2026-09-22: "why was Ke2 bad?" graded the OPPONENT's
 * Nxe4 as "within a whisker of best"). Never null: with no engine read it
 * still names the move, its ply and what it did, and says the grade is missing.
 */
export function assembleRetrospectiveAnswer(r: RetrospectiveMoveLike): GroundedAnswer {
  // ONE PERSPECTIVE (CLAUDE.md): the student is "your", the coach's own reply
  // is "my", a human opponent is "their" — never "we", never a bare colour.
  // The coach never speaks as a player (RULEBOOK V1/V2, 2026-10-07): the
  // moves it plays are the opponent's — "their", like a human opponent's
  // (live walk B7: "My h6 … I play at your strength on purpose").
  const lead = `${r.mover === 'student' ? 'Your' : 'Their'} ${r.playedSan} on move ${r.moveNumber}`;
  // What the move itself DID — the concrete geometry first, else the
  // fundamental it served. Board-computed, never invented.
  // The VERB-LED form: this clause follows "— it", and the self-contained form
  // read "it castling gets your king to safety" (walk 5, 2026-09-23). The led
  // form is written from the mover's chair, so its possessives are re-seated
  // for a move the student did not make ("my king" for the coach's castle).
  const ledRaw = describeMoveGeometry(r.fenBefore, r.playedSan, r.moverColor)
    ?? threatMadeWhy(r.fenBefore, r.playedSan, r.moverColor === 'white' ? 'w' : 'b')
    ?? strategicWhyLed(r.fenBefore, r.playedSan, r.moverColor);
  // The mover's chair re-seated for a move the student did not make — applied
  // to EVERY clause written from the mover's side ("your move let them play
  // Nxe5" said of the coach's own e5, question walk 2026-09-27). The coach's
  // own moves are "they / their" like any opponent's — never "my" (V1/V2).
  const listener: 'mover' | 'other-side' = r.mover === 'student' ? 'mover' : 'other-side';
  const did = ledRaw ? (listener === 'other-side' ? toOtherSeat(ledRaw) : ledRaw) : null;
  const didClause = did ? ` — it ${did.replace(/[.!?]+$/, '')}` : '';

  // The engine's better move, by COORDINATES — the same move renders Nxd4 or
  // Nexd4 depending on the position, so a string compare fails open exactly
  // when it matters (G4.5.2).
  let bestSan: string | null = null;
  let wasBest = false;
  if (r.bestMoveUci && r.bestMoveUci.length >= 4) {
    try {
      const c = new Chess(r.fenBefore);
      const played = c.move(r.playedSan);
      const c2 = new Chess(r.fenBefore);
      const best = c2.move({ from: r.bestMoveUci.slice(0, 2), to: r.bestMoveUci.slice(2, 4), promotion: r.bestMoveUci.length > 4 ? r.bestMoveUci[4] : undefined });
      bestSan = best?.san ?? null;
      wasBest = !!played && !!best && played.from === best.from && played.to === best.to && (played.promotion ?? '') === (best.promotion ?? '');
    } catch { bestSan = null; }
  }

  if (wasBest) {
    return {
      facts: `${lead} was the engine's top move${didClause}.`,
      bestMoveSan: null, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'],
    };
  }

  const noRead = r.quality === null;
  const why = r.bestMoveUci ? explainBestMoveGrounded(r.fenBefore, r.playedSan, r.bestMoveUci, r.moverColor, null, null, listener) : null;
  const better = bestSan
    ? ` The engine preferred ${bestSan}${why ? `: ${(/^[A-Z][a-z]+(?=[\s,])/.test(why) && !/^I\b/.test(why) ? continueSentence(why) : why).replace(/[.!?]+$/, '')}` : ''}.`
    : '';

  if (noRead) {
    // No cp swing on this ply → no verdict. "Wasn't the engine's choice. The
    // engine preferred Kd7." (walk 2026-09-23, on a forced recapture) graded a
    // move it had never measured. The engine's line may be named as a line,
    // never as a judgement on the move played.
    const lineBit = bestSan ? ` The engine's line there ran ${bestSan}${why ? `: ${why.replace(/[.!?]+$/, '')}` : ''}.` : '';
    return {
      facts: `${lead}${didClause}. There's no engine read on that ply yet, so it can't be graded — ask again in a moment for the number.${lineBit}`,
      bestMoveSan: bestSan, bestMoveFromTo: r.bestMoveUci && bestSan ? { from: r.bestMoveUci.slice(0, 2), to: r.bestMoveUci.slice(2, 4) } : null, sources: ['board:chess.js'],
    };
  }

  // The verdict ladder — the SAME bands the move-rating lane speaks. The
  // centipawn figure is spoken ONLY when it was computed (a stored review
  // annotation carries the class, not the number — G0, never invent one).
  const pawns = r.cpLoss === null ? null : (r.cpLoss / 100).toFixed(1);
  const cost = (phrase: string): string => (pawns === null ? '' : phrase);
  let verdict: string;
  if (r.allowedMate !== null) verdict = `walked into a forced mate in ${r.allowedMate}`;
  else if (r.missedMate !== null) verdict = `missed a forced mate in ${r.missedMate}`;
  else if (r.quality === 'excellent') verdict = `was within a whisker of best`;
  else if (r.quality === 'good') verdict = `was fine${cost(', and it gave up very little')}`;
  else if (r.quality === 'inaccuracy') verdict = `was a slight inaccuracy`;
  else if (r.quality === 'mistake') verdict = `was a mistake`;
  else if (r.quality === 'blunder') verdict = `was a blunder`;
  else verdict = `wasn't the engine's choice`;

  const seat = r.mover === 'coach'
    ? ' The opponent plays at your strength, so it will not always pick the engine\'s move.'
    : '';
  // WHY IT FAILED, FROM THE ONE ERROR COMPUTER (David 2026-10-10: "Unity!")
  // — what it allowed, then the better move with its reason, as every surface
  // says it. The mate verdicts keep their own words; they are the why.
  if (r.errorCall && r.allowedMate === null && r.missedMate === null) {
    return {
      facts: `${lead}${didClause}${didClause ? '. It' : ''} was ${listener === 'other-side' ? toOtherSeat(r.errorCall.sentence) : r.errorCall.sentence}${seat}`,
      bestMoveSan: bestSan,
      bestMoveFromTo: r.bestMoveUci && bestSan ? { from: r.bestMoveUci.slice(0, 2), to: r.bestMoveUci.slice(2, 4) } : null,
      sources: ['engine:stockfish', 'board:chess.js'],
      ...(r.errorCall.line ? { lines: [r.errorCall.line] } : {}),
    };
  }
  return {
    facts: `${lead}${didClause}${didClause ? ', and it' : ''} ${verdict}.${better}${seat}`,
    bestMoveSan: bestSan,
    bestMoveFromTo: r.bestMoveUci && bestSan ? { from: r.bestMoveUci.slice(0, 2), to: r.bestMoveUci.slice(2, 4) } : null,
    sources: ['engine:stockfish', 'board:chess.js'],
  };
}

/** Puzzle rating + solve stats. */
interface PuzzleStatsLike {
  puzzleRating: number | null;
  totalAttempted: number;
  totalCorrect: number;
  overallAccuracy: number;
  duePuzzles: number;
  /** Mistake-puzzle progress from the student's own games (MistakeInsights). */
  mistakePuzzles?: { mastered: number; solved: number; unsolved: number };
}
/** assemblePuzzleStatsAnswer — "my puzzle rating / how many solved". G0. */
export function assemblePuzzleStatsAnswer(p: PuzzleStatsLike): GroundedAnswer | null {
  const mp = p.mistakePuzzles;
  const mpTotal = mp ? mp.mastered + mp.solved + mp.unsolved : 0;
  // A rating with no puzzle attempted is the profile's STARTING value, not a
  // measurement (contract 2026-10-10: "Your puzzle rating is 1400" on a device
  // that had never solved one).
  const rated = p.totalAttempted > 0 && !!p.puzzleRating && p.puzzleRating > 0;
  if (p.totalAttempted <= 0 && mpTotal <= 0) return null;
  const rating = rated ? `Your puzzle rating is ${Math.round(p.puzzleRating as number)}.` : '';
  const solved = p.totalAttempted > 0 ? ` You've solved ${p.totalCorrect} of ${p.totalAttempted} (${p.overallAccuracy}%).` : '';
  const due = p.duePuzzles > 0 ? ` ${p.duePuzzles} are due to retry.` : '';
  const mistakeLine = mp && mpTotal > 0
    ? ` From your own games: ${mp.mastered} mistake puzzle${mp.mastered === 1 ? '' : 's'} mastered${mp.unsolved > 0 ? `, ${mp.unsolved} still to crack` : ''}.`
    : '';
  const suggest = p.duePuzzles > 0 || (mp?.unsolved ?? 0) > 0
    ? ' Clear your due and unsolved puzzles to lock the patterns in.'
    : ' Keep the daily streak going to push your rating up.';
  return { facts: (rating + solved + due + mistakeLine).trim() + suggest, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/** Tactic transfer gap (puzzle-strong / game-weak per motif). */
interface TransferGapLike {
  /** The motif with the biggest positive transfer gap (good at puzzles, weak
   *  in games), or null if none is clearly worse in games. */
  worst: { tacticType: string; puzzleAccuracyPct: number; gameRecognitionPct: number; gapPoints: number } | null;
}
/** assembleTransferGapAnswer — "do I spot tactics in games as well as puzzles?". G0. */
export function assembleTransferGapAnswer(t: TransferGapLike): GroundedAnswer | null {
  const w = t.worst;
  if (!w || w.gapPoints < 10) return null;
  return {
    facts: `Your pattern knowledge is ahead of your board vision: you solve ${tacticWord(w.tacticType)} puzzles at ${w.puzzleAccuracyPct}% but only spot them in your own games ${w.gameRecognitionPct}% of the time — ${withArticle(w.gapPoints)}-point gap. Slow down and scan for ${tacticWord(w.tacticType)}s in real games. The knowledge is there, the recognition isn't yet.`,
    bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'],
  };
}

/** The student's 5-axis skill radar (0-100 each) — from profile.skillRadar. */
interface SkillRadarLike {
  opening: number; tactics: number; endgame: number; memory: number; calculation: number;
}
/**
 * assembleSkillRadarAnswer — "what's my skill breakdown / assess my chess?"
 * Voices the 5-axis skill radar, names the strongest + weakest axis, and points
 * the student at the weakest. Computed (weaknessAnalyzer.computeSkillRadar,
 * persisted on profile.skillRadar). Returns null when nothing's computed. G0.
 */
export function assembleSkillRadarAnswer(s: SkillRadarLike): GroundedAnswer | null {
  const axes: Array<{ name: string; v: number }> = [
    { name: 'opening', v: s.opening }, { name: 'tactics', v: s.tactics },
    { name: 'endgame', v: s.endgame }, { name: 'memory', v: s.memory },
    { name: 'calculation', v: s.calculation },
  ];
  if (axes.every((a) => !a.v || a.v <= 0)) return null;
  const readout = axes.map((a) => `${a.name} ${Math.round(a.v)}`).join(', ');
  const rated = axes.filter((a) => a.v > 0);
  const best = [...rated].sort((a, b) => b.v - a.v)[0];
  const worst = [...rated].sort((a, b) => a.v - b.v)[0];
  const facts =
    `Your skill breakdown (out of 100): ${readout}.` +
    (best && worst && best.name !== worst.name
      ? ` Your strongest is ${best.name} (${Math.round(best.v)}) and your weakest is ${worst.name} (${Math.round(worst.v)}) — that's where the fastest gains are.`
      : '') +
    (worst ? ` Put your training into ${worst.name}.` : '');
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

/**
 * assembleGameReviewAnswer — GROUNDED whole-game review from the COMPUTED engine
 * annotations (David 2026-07-09: "rip out the hallucinations"). The old review
 * free-LLM'd a narrative over the PGN ("explain WHY it was bad") — invented
 * reasoning. Here every fact is the engine's: the result, the error counts, and
 * each critical moment's move + eval + the engine's preferred move. The LLM only
 * phrases these; it never reasons about the game. Returns null when there are no
 * annotations to ground on.
 */
export function assembleGameReviewAnswer(opts: {
  white: string;
  black: string;
  /** The STUDENT's colour, when known. The verdict grades the STUDENT — an
   *  opponent's blunders must not inflate "significant issues to address" or an
   *  opponent's clean play credit the student (board-awareness sweep,
   *  2026-07-22). When absent, the verdict describes the GAME (both players),
   *  never a misattributed personal grade. */
  studentColor?: 'white' | 'black';
  result: string;
  moveCount: number;
  annotations: MoveAnnotation[] | null;
  /** The game PGN. When present, each critical moment is ROOTED in the engine-
   *  reasoning walk (David 2026-07-10: "root of review with coach's narration"):
   *  we reconstruct the position, convert the engine's best move to SAN, and name
   *  WHY the engine preferred it (fork/pin/wins/… via `describeMoveGeometry`)
   *  instead of dumping a raw UCI. Optional — without it the review still lists
   *  the moves + evals, just without the per-move geometry. */
  pgn?: string;
}): GroundedAnswer | null {
  const anns = opts.annotations;
  if (!anns || anns.length === 0) return null;

  // Reconstruct the position BEFORE each ply so a critical move's engine reason
  // (and its best-move SAN) can be computed from the board. Keyed moveNumber+color.
  const fenBeforeByKey = new Map<string, string>();
  if (opts.pgn) {
    try {
      const walk = new Chess();
      walk.loadPgn(opts.pgn);
      const history = walk.history({ verbose: true });
      const replay = new Chess();
      for (const h of history) {
        const moveNo = Number(h.before.split(' ')[5]) || 0;
        fenBeforeByKey.set(`${moveNo}:${h.color === 'w' ? 'white' : 'black'}`, h.before);
        replay.move(h.san);
      }
    } catch { /* bad PGN — reasons just won't be computed */ }
  }
  /** The engine's preferred move as SAN + the reason it's preferred (geometry). */
  const engineReason = (m: MoveAnnotation): { san: string; why: string | null } | null => {
    if (!m.bestMove || m.bestMove.length < 4) return null;
    const fenBefore = fenBeforeByKey.get(`${m.moveNumber}:${m.color}`);
    if (!fenBefore) return null;
    try {
      const c = new Chess(fenBefore);
      const u = m.bestMove;
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!mv) return null;
      const why = describeMoveGeometry(fenBefore, mv.san, m.color);
      return { san: mv.san, why };
    } catch {
      return null;
    }
  };

  // COUNTERFACTUAL swing — what the move actually cost, in pawns, from the
  // MOVER's perspective (bestMoveEval = the eval best play would have kept;
  // evaluation = the eval after the move played; both White-POV centipawns).
  // This is the raw material for the coach's "had you found X…" beat — the
  // number IS the verdict, so the phrasing model never has to invent one.
  const swingPawns = (m: MoveAnnotation): number | null => {
    if (typeof m.evaluation !== 'number' || typeof m.bestMoveEval !== 'number') return null;
    const raw = m.color === 'white' ? m.bestMoveEval - m.evaluation : m.evaluation - m.bestMoveEval;
    return raw > 0 ? raw / 100 : null;
  };

  const blunders = anns.filter((a) => a.classification === 'blunder');
  const mistakes = anns.filter((a) => a.classification === 'mistake');
  const inaccuracies = anns.filter((a) => a.classification === 'inaccuracy');
  const total = blunders.length + mistakes.length + inaccuracies.length;

  // FINISHED SPOKEN PROSE, second person when the student's seat is known
  // (2026-10-18: narration computed-only — this text goes out with no model
  // rewrite, so it is written the way the coach says it).
  const sc = opts.studentColor;
  const nameOf = (c: 'white' | 'black'): string => (c === 'white' ? opts.white : opts.black);
  const actor = (c: 'white' | 'black'): string => (sc ? (c === sc ? 'you' : 'they') : nameOf(c));
  const counted = (b: number, mi: number, ina: number): string => {
    const bits = [
      b ? `${b} ${b === 1 ? 'blunder' : 'blunders'}` : '',
      mi ? `${mi} ${mi === 1 ? 'mistake' : 'mistakes'}` : '',
      ina ? `${ina} ${ina === 1 ? 'inaccuracy' : 'inaccuracies'}` : '',
    ].filter(Boolean);
    return bits.length ? andList(bits) : 'nothing';
  };
  const countsFor = (c: 'white' | 'black'): string => counted(
    blunders.filter((a) => a.color === c).length,
    mistakes.filter((a) => a.color === c).length,
    inaccuracies.filter((a) => a.color === c).length,
  );

  const parts: string[] = [];
  const moves = `in about ${opts.moveCount} moves`;
  if (sc) {
    const opp = nameOf(sc === 'white' ? 'black' : 'white');
    const won = (opts.result === '1-0' && sc === 'white') || (opts.result === '0-1' && sc === 'black');
    const lost = (opts.result === '1-0' && sc === 'black') || (opts.result === '0-1' && sc === 'white');
    const seat = sc === 'white' ? 'White' : 'Black';
    const how = won ? 'won' : lost ? 'lost' : opts.result === '1/2-1/2' ? 'drew' : 'played';
    parts.push(`You ${how} as ${seat} against ${opp}, ${moves}.`);
    parts.push(`The engine flagged ${countsFor(sc)} from you, and ${countsFor(sc === 'white' ? 'black' : 'white')} from them.`);
  } else {
    const outcome = opts.result === '1-0' ? `${opts.white} won` : opts.result === '0-1' ? `${opts.black} won` : opts.result === '1/2-1/2' ? 'it was drawn' : 'no result was recorded';
    parts.push(`${opts.white} had White against ${opts.black}. ${openSentence(outcome)}, ${moves}.`);
    parts.push(`The engine flagged ${counted(blunders.length, mistakes.length, inaccuracies.length)} across both players.`);
  }

  // Each critical moment is grounded: the move played, what it cost, and the
  // engine's preferred move with WHY (its geometry on the board).
  const critical = anns.filter(
    (a) => a.classification === 'blunder' || a.classification === 'mistake' || a.classification === 'brilliant',
  );
  // EVERY critical moment (G4.5: "no ceiling on … moments in a recap"). A
  // messy 40-move game has more than eight, and the ones past the eighth were
  // exactly the late-game collapses the student most needed to see.
  for (const m of critical) {
    const who = actor(m.color);
    if (m.classification === 'brilliant') {
      parts.push(`On move ${m.moveNumber}, ${who} found ${m.san} — a brilliant move.`);
      continue;
    }
    const swing = swingPawns(m);
    // "points", not "pawns" — one unit per read; the app says points everywhere.
    const cost = swing !== null && swing >= 0.5 ? ` that cost ${costWords(swing * 100)}` : '';
    // ROOT the "why" in the engine-reasoning walk: the preferred move in SAN +
    // what it achieves. With no board to read, the move is not named at all —
    // a raw UCI string is never spoken.
    const reason = engineReason(m);
    const better = reason ? ` ${reason.san} was better${reason.why ? `: it ${reason.why}` : ''}.` : '';
    parts.push(`On move ${m.moveNumber}, ${who} played ${m.san}, ${withArticle(m.classification)}${cost}.${better}`);
  }
  // Name THE turning point when the game had several costed moments — the
  // biggest single swing is the story's hinge, computed, never chosen by the LLM.
  const costed = critical
    .map((m) => ({ m, swing: m.classification === 'brilliant' ? null : swingPawns(m) }))
    .filter((x): x is { m: MoveAnnotation; swing: number } => x.swing !== null && x.swing >= 1.0)
    .sort((a, b) => b.swing - a.swing);
  if (costed.length >= 2) {
    const top = costed[0];
    parts.push(`The turning point was move ${top.m.moveNumber}, ${top.m.san} — the biggest swing of the game, ${costWords(top.swing * 100)}.`);
  }

  // Honest, computed calibration — never "well played" when the engine
  // disagrees. The verdict grades the STUDENT: count only their errors when the
  // colour is known, so an opponent's blunders can't be read as the student's
  // (board-awareness sweep, 2026-07-22). When the colour is unknown, describe
  // the GAME (both players) rather than misattribute a personal grade.
  const myB = sc ? blunders.filter((a) => a.color === sc).length : blunders.length;
  const myM = sc ? mistakes.filter((a) => a.color === sc).length : mistakes.length;
  const myTotal = sc
    ? myB + myM + inaccuracies.filter((a) => a.color === sc).length
    : total;
  const verdict = sc
    ? (myB >= 2 ? 'Multiple blunders on your side — significant issues to address.'
      : myB === 1 ? 'One blunder was your main turning point.'
      : myM >= 2 ? 'A few mistakes cost you ground.'
      : myTotal <= 1 ? 'Cleanly played — very few engine-flagged errors from you.'
      : 'A solid game from you, with a few inaccuracies to tighten up.')
    : (myB >= 2 ? 'The game saw multiple blunders across both sides.'
      : myB === 1 ? 'One blunder was the main turning point of the game.'
      : myM >= 2 ? 'A few mistakes decided the balance.'
      : myTotal <= 1 ? 'A clean game — very few engine-flagged errors either side.'
      : 'A solid game with a few inaccuracies on the board.');
  parts.push(verdict);

  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['engine:stockfish'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// DATA-CAPTURE for the previously-missing questions (David 2026-07-10: "add in
// the data capture to the missing questions"). Each is a PURE fact-computer over
// data the app already persists — G0: compute the fact in code, voiceFacts
// phrases it, the LLM decides nothing.
// ─────────────────────────────────────────────────────────────────────────────

/** Time-trouble profile — how often the student blunders on a low clock.
 *  Sourced from `detectTimeTrouble` (blunders made at/under LOW_TIME_MS crossed
 *  against per-ply `clockRemainingMs`). Answers "do I play too fast / flag / lose
 *  on time". */
export interface TimeTroubleLike {
  /** Blunders made at/under the low-time bar. */
  hits: number;
  /** Total analyzed blunders (the denominator for the share). */
  totalBlunders: number;
  /** How many of the student's games carry per-ply clock data. */
  gamesWithClock: number;
  /** The lowest clock (ms) a blunder was made on, if any. */
  lowestClockMs: number | null;
}
export function assembleTimeTroubleAnswer(t: TimeTroubleLike): GroundedAnswer | null {
  // No clock data at all → nothing to compute (the caller serves a no-data line).
  if (t.gamesWithClock <= 0) return null;
  if (t.hits <= 0) {
    const facts =
      `Across your ${t.gamesWithClock} game${t.gamesWithClock === 1 ? '' : 's'} with clock data, ` +
      `none of your blunders came in time trouble — your errors aren't clock-driven, so slowing down isn't the fix here.`;
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games', 'engine:stockfish'] };
  }
  const share = t.totalBlunders > 0 ? Math.round((t.hits / t.totalBlunders) * 100) : 0;
  const shareStr = share > 0 ? ` — about ${share}% of your analyzed blunders` : '';
  const lowest = typeof t.lowestClockMs === 'number'
    ? ` Your worst came with just ${Math.max(0, Math.round(t.lowestClockMs / 1000))} seconds left.`
    : '';
  const facts =
    `${t.hits} of your blunders came in time trouble${shareStr} — mistakes made with under 30 seconds on the clock.` +
    lowest +
    ` That's a clock-management leak: bank time earlier so you're not deciding critical moves on the increment.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games', 'engine:stockfish'] };
}

/** Most-recent-game result — answers "did I win my last game / what was the
 *  result / how did my last game go". Pure formatter over the latest game record. */
export interface LastGameLike {
  outcome: 'win' | 'loss' | 'draw';
  playerColor: 'white' | 'black';
  opponent?: string | null;
  opening?: string | null;
  /** Human phrase for how it ended ("checkmate", "resignation", "on time", …). */
  endReason?: string | null;
  movesPlayed?: number | null;
}
export function assembleLastGameAnswer(g: LastGameLike | null): GroundedAnswer | null {
  if (!g) return null;
  const verb = g.outcome === 'win' ? 'won' : g.outcome === 'loss' ? 'lost' : 'drew';
  const vs = g.opponent ? ` against ${g.opponent}` : '';
  const as = ` as ${g.playerColor}`;
  const opn = g.opening ? ` in the ${g.opening}` : '';
  const how = g.endReason ? ` (${g.endReason})` : '';
  const len = typeof g.movesPlayed === 'number' && g.movesPlayed > 0 ? ` after ${g.movesPlayed} moves` : '';
  const facts = `Your last game: you ${verb}${as}${vs}${opn}${how}${len}.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:your-games'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// POSITIONAL-FEATURE answers (David 2026-07-10: "make sure the answers are
// calculated with the correct deterministic data"). The eval-only
// assemblePositionAssessment answers "who's winning" but NOT "who controls the
// center / how many pieces / is my structure sound" — those need the STATIC
// features, computed here from the FEN via positionReadingService (pure
// chess.js — same module for every static feature this function reads, per
// David 2026-08-14: "all the coding in one place so knowledge doesn't get
// forgotten in a different file". This used to split material/center off into
// a separate positionAssessor.ts with its own duplicate pawn-structure/king-
// safety logic that nothing ever read — deleted; countMaterial/
// centralPieceCount now live alongside the rest of this file's static reads.
// ─────────────────────────────────────────────────────────────────────────────
import { findBlockades, findPieceQuality, goodPieceReason, findWeakPawns, findWeakSquares, campHoles, holeTargets, developmentRead, kingSafetyRead, countMaterial, centralPieceCount } from './positionReadingService';
import { rotateStem } from '../utils/rotateStem';
import { isOutpost } from './outpost';
import { findQueenGrabTraps, queenGrabTrapLine } from './queenGrabTrap';
import { stripThink } from '../utils/thinkPause';
import { methodRead, methodLine, weaknessLine } from './planChoice';
import { findTiedDefenders } from './tiedDefender';

// ONE topic list — the router's (`questionIntents.positionalTopic`) is the
// source; a second hand-kept copy here had to be kept in step by hand.
export type { PositionalTopic } from '../coach/questionIntents';
import type { PositionalTopic } from '../coach/questionIntents';
import { unmarked } from '../utils/sanMark';
import { readBoard, readBoardAll, minorityLever, positionReadKind, type BoardContexts } from './boardComputers';
import { consideredTries } from './tryCandidates';

const PIECE_WORD: Record<string, string> = { p: 'pawns', n: 'knights', b: 'bishops', r: 'rooks', q: 'queen', k: 'king' };

export function assemblePositionalAnswer(
  fen: string, studentColor: 'white' | 'black', topic: PositionalTopic, ask?: string,
  /** The game's opening, when the caller knows it — the structure answer names
   *  the opening a structure is at home in when the game came from another. */
  openingName?: string | null,
  /** The move that produced `fen`, when known — the material balance is read
   *  settled, so a pending recapture is not "down a piece" (WO-MATERIAL-01). */
  lastMove?: LastMove | null,
): GroundedAnswer | null {
  // Board-validity guard (2026-09-09): every branch reads the FEN through
  // chess.js, so an unparseable FEN can only produce garbage — degrade to a
  // null (honest decline) rather than a bogus read. Must NOT rely on
  // countMaterial throwing; it no longer does for a malformed FEN.
  try { new Chess(fen); } catch { return null; }
  let a: ReturnType<typeof countMaterial>;
  try { a = countMaterial(fen); } catch { return null; }

  // FALSE-PREMISE CHECK (2026-08-13 audit): "is my queen on h5 well placed?"
  // at the start position must be CORRECTED from the board, never answered as
  // if the premise were true (and never topic-switched to the best move). When
  // the ask names a piece ON a square, verify it — a mismatch is itself the
  // grounded answer.
  if (topic === 'piece' && ask) {
    const m = ask.toLowerCase().match(/\b(queen|rook|bishop|knight|pawn|king)\s+(?:on|at)\s+([a-h][1-8])\b/);
    if (m) {
      const LETTER: Record<string, string> = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p', king: 'k' };
      const wanted = LETTER[m[1]];
      const sq = m[2];
      try {
        const board = new Chess(fen);
        const cell = board.get(sq as Parameters<Chess['get']>[0]);
        const myC2: 'w' | 'b' = studentColor === 'white' ? 'w' : 'b';
        if (!cell || cell.type !== wanted || cell.color !== myC2) {
          const actual = cell
            ? `${cell.color === myC2 ? 'your' : "your opponent's"} ${REVIEW_PIECE_NAME[cell.type] ?? cell.type} is on ${sq}`
            : `${sq} is empty`;
          // Where IS their piece of that type? Name real squares only.
          const homes: string[] = [];
          for (const row of board.board()) {
            for (const c of row) {
              if (c && c.type === wanted && c.color === myC2) homes.push(c.square);
            }
          }
          const whereabouts = homes.length
            ? ` Your ${m[1]}${homes.length > 1 ? 's are' : ' is'} on ${homes.join(' and ')}.`
            : ` You have no ${m[1]} on the board.`;
          return {
            facts: `Your ${m[1]} isn't on ${sq} — ${actual}.${whereabouts}`,
            bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'],
          };
        }
      } catch { /* bad fen — fall through to the generic read */ }
    }
  }
  const me = studentColor;
  const opp = studentColor === 'white' ? 'black' : 'white';
  const myC: 'w' | 'b' = me === 'white' ? 'w' : 'b';
  const src = ['board:chess.js'];

  if (topic === 'material') {
    const adv = me === 'white' ? a.advantage : -a.advantage;
    const mineCount = me === 'white' ? a.material.white : a.material.black;
    const pieces = (['q', 'r', 'b', 'n', 'p'] as const)
      .filter((p) => (mineCount[p] ?? 0) > 0)
      .map((p) => `${mineCount[p]} ${PIECE_WORD[p]}`)
      .join(', ');
    const settledAdv = settledLeadFor(fen, myC, lastMove ?? null);
    const words = (n: number): string => n === 0 ? 'Material is even.' : n > 0 ? `You're up ${n} point${n === 1 ? '' : 's'} of material.` : `You're down ${Math.abs(n)} point${Math.abs(n) === 1 ? '' : 's'} of material.`;
    // Mid-exchange: say what the board shows AND where the trade lands — a raw
    // "you're down 3" while the recapture is yours to make is a false read.
    const pendingSq = lastMove?.captured ? lastMove.to : null;
    const balance = settledAdv !== adv && pendingSq
      ? `${words(settledAdv).replace(/\.$/, '')} once the trade on ${pendingSq} is finished.`
      : words(adv);
    return { facts: `${balance} You have ${pieces}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'center') {
    const central = centralPieceCount(fen);
    const mine = me === 'white' ? central.white : central.black;
    const theirs = me === 'white' ? central.black : central.white;
    const verdict = mine > theirs ? `you control the center` : mine < theirs ? `they control the center` : `the center is contested`;
    return { facts: `You have ${mine} piece${mine === 1 ? '' : 's'} bearing on the centre to their ${theirs} — ${verdict}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'development') {
    const d = developmentRead(fen, myC);
    if (!d) return null;
    const oppC: 'w' | 'b' = myC === 'w' ? 'b' : 'w';
    const dOpp = developmentRead(fen, oppC);
    const castled = d.castled ? 'and you have castled' : 'and you have not castled yet';
    // Report BOTH sides so "how many pieces has White developed?" is answered
    // whoever is asked about (David 2026-09-09), board-true from chess.js.
    const theirs = dOpp ? ` They have developed ${dOpp.developedMinors} of ${dOpp.totalMinors}${dOpp.castled ? ' and castled' : ''}.` : '';
    return { facts: `You've developed ${d.developedMinors} of your ${d.totalMinors} minor pieces ${castled}.${theirs}`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'structure') {
    const wp = findWeakPawns(fen, myC);
    const iso = wp.isolated.length ? `isolated pawn${wp.isolated.length === 1 ? '' : 's'} on ${wp.isolated.join(', ')}` : '';
    const dbl = wp.doubled.length ? `doubled pawn${wp.doubled.length === 1 ? '' : 's'} on ${wp.doubled.join(', ')}` : '';
    const bwd = wp.backward.length ? `backward pawn${wp.backward.length === 1 ? '' : 's'} on ${wp.backward.join(', ')}` : '';
    const faults = [iso, dbl, bwd].filter(Boolean).join(' and ');
    return { facts: faults ? `Your pawn structure has ${faults}.` : `Your pawn structure is sound — no isolated, doubled, or backward pawns.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'king') {
    // kingSafetyRead is the ONE king-safety read now — it already carries
    // castled + exposed (this used to also cross-check a duplicate castled/
    // exposed pair computed independently in the deleted positionAssessor.ts;
    // the two rarely disagreed, and when they did there was no reason to
    // prefer one over the other — one computer, one answer).
    // ONE king-safety computer: the king topic is the same question the
    // king-lines lane answers (walk 5: this branch said "its pawn shield is
    // compromised" after 1.e4 e5 2.Nf3 Nc6, because `exposed` is set by a
    // king in the centre alone). The only fact added here is the one that
    // computer does not say: the king has not castled yet and still can.
    const base = assembleKingSafetyAnswer(fen, me, 'me');
    if (!base) return null;
    const k = kingSafetyRead(fen, myC);
    const rights = fen.split(' ')[2] ?? '-';
    const canStill = myC === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
    const tail = k?.inCenter && canStill ? ' It is still in the centre — castling soon tucks it away.' : '';
    return { ...base, facts: `${base.facts}${tail}` };
  }

  if (topic === 'key-squares') {
    // Holes = squares no pawn of a side can ever guard. A white hole is a
    // weakness in White's camp that the OTHER side wants to occupy. So the
    // student's OUTPOST targets are the opponent's holes; the student's own
    // holes are the squares to watch. Deterministic geometry (G3) — never the
    // engine, never the model. Honest decline when the pawns leave no holes.
    // THE HOLES IN EACH CAMP (`campHoles`): in that side's own half, with a
    // knight or a same-coloured bishop of the other side to use them — never
    // every square a pawn can't reach.
    const meSide: 'w' | 'b' = me === 'white' ? 'w' : 'b';
    const oppSide: 'w' | 'b' = me === 'white' ? 'b' : 'w';
    const myHoles = campHoles(fen, meSide, oppSide);
    const oppHoles = campHoles(fen, oppSide, meSide);
    if (myHoles.length === 0 && oppHoles.length === 0) {
      const raw = findWeakSquares(fen);
      const anyHole = raw.white.length + raw.black.length > 0;
      return { facts: anyHole
        ? `No hole in either camp that a knight or bishop could use yet — a pawn break is how you create one.`
        : `No weak squares for either side yet — every pawn is still covered. A pawn break is how you create one.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    }
    // …and WHO gets there, how (the same route Learn names — one computer,
    // chat and Learn say it the same way, walk 2026-09-30).
    const route = oppHoles.map((h) => ({ h, r: minorRouteToSquare(fen, h, me === 'white' ? 'w' : 'b') })).find((x) => x.r);
    const getThere = route?.r
      ? ` Your ${REVIEW_PIECE_NAME[route.r.piece]} on ${route.r.from} gets to ${route.h}${route.r.via ? ` via ${route.r.via}` : ' in one move'}.`
      : '';
    const targets = oppHoles.length
      ? `${opp === 'white' ? 'White' : 'Black'} can't cover ${oppHoles.join(', ')} — those are your outpost targets, especially for a knight.${getThere}`
      : '';
    const own = myHoles.length
      ? `Watch your own weak squares on ${myHoles.join(', ')} — no pawn of yours can guard ${myHoles.length === 1 ? 'it' : 'them'}.`
      : '';
    return { facts: [targets, own].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  const oppC: 'w' | 'b' = myC === 'w' ? 'b' : 'w';

  if (topic === 'space') {
    // ONE RULE for "more space" — the narration's (`ownsMoreSpace`, territory
    // behind the pawns). The chat read the pawn-hit count and could tell the
    // student the opposite of what the coach had just said (2026-10-17).
    const t = computeTerritory(fen);
    const mine = me === 'white' ? t.white : t.black;
    const theirs = me === 'white' ? t.black : t.white;
    const verdict = ownsMoreSpace(fen, myC) ? 'you have more space' : ownsMoreSpace(fen, oppC) ? 'they have more space' : 'space is about even';
    return { facts: `Behind your pawns you have ${mine} square${mine === 1 ? '' : 's'} of room on the central files to their ${theirs} — ${verdict}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'color-complex') {
    // A colour-complex weakness: a side missing its bishop of one colour with
    // ≥2 own-camp holes of that colour. Deterministic (G3) — the opponent's
    // pieces settle on those squares unchallenged. Honest decline when neither
    // side has one.
    // The one colour-complex read and its one wording (the registry's), theirs first.
    const cc = readBoardAll('colourComplex', { fen, student: myC });
    if (cc.length === 0) return { facts: `No colour-complex weakness right now — both sides still hold the bishop that covers those squares.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return { facts: cc.map((f) => f.text).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'minority-attack') {
    // A pawn minority on a flank with a legal lever ready to make contact. Names
    // the concrete push + target (G3), never a vague "play on the wing".
    // The one minority-attack read and its one wording (the registry's): the
    // student's own first, else theirs.
    const ma = readBoardAll('minority', { fen, student: myC });
    const mine = ma.find((f) => f.seat === 'student');
    if (mine) return { facts: mine.text, bestMoveSan: minorityLever(mine), bestMoveFromTo: null, sources: src };
    const theirs = ma.find((f) => f.seat === 'opponent');
    if (theirs) return { facts: theirs.text, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return { facts: `No minority attack going — no flank where one side has fewer pawns with a lever ready to strike.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'bishop-pair') {
    const mineBP = bishopPair(fen, myC);
    const theirsBP = bishopPair(fen, oppC);
    const facts = mineBP
      ? 'You hold the bishop pair — keep the position open so both bishops bite.'
      : theirsBP
        ? 'They hold the bishop pair — close the position or trade one of theirs off.'
        : 'Neither side has the bishop pair.';
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'passed-pawn') {
    const mineP = findPassedPawns(fen, myC);
    const theirsP = findPassedPawns(fen, oppC);
    if (mineP.length === 0 && theirsP.length === 0) return { facts: 'No passed pawns on either side yet.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const m = mineP.length ? `Your passed pawn${mineP.length > 1 ? 's' : ''} on ${mineP.join(', ')} — push and support ${mineP.length > 1 ? 'them' : 'it'}.` : '';
    const t = theirsP.length ? `Their passer${theirsP.length > 1 ? 's' : ''} on ${theirsP.join(', ')} — blockade before ${theirsP.length > 1 ? 'they run' : 'it runs'}.` : '';
    return { facts: [m, t].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  // GRAB — "can I take that pawn with my queen?": every capture the named
  // piece (or any piece) has, counted — who takes back and with what — and the
  // queen grab that walks into a trap. The habit is the answer's last line.
  if (topic === 'grab') {
    const board = ((): Chess | null => {
      const c0 = new Chess(fen);
      if (c0.turn() === myC) return c0;
      const parts = fen.split(' '); parts[1] = myC; parts[3] = '-';
      try { return new Chess(parts.join(' ')); } catch { return null; }
    })();
    if (!board) return null;
    const t = (ask ?? '').toLowerCase();
    const wantPiece = /\bqueen\b/.test(t) ? 'q' : /\brook\b/.test(t) ? 'r' : /\bbishop\b/.test(t) ? 'b' : /\bknight\b/.test(t) ? 'n' : /\bking\b/.test(t) ? 'k' : /\bpawn\s+takes\b/.test(t) ? 'p' : null;
    const wantSq = /\b(?:on|at)\s+([a-h][1-8])\b/.exec(t)?.[1] ?? null;
    const name = (pc: string): string => REVIEW_PIECE_NAME[pc] ?? pc;
    const caps = board.moves({ verbose: true }).filter((m) => m.captured && (!wantPiece || m.piece === wantPiece) && (!wantSq || m.to === wantSq));
    if (caps.length === 0) {
      return { facts: `${wantPiece ? `Your ${name(wantPiece)} has` : 'You have'} nothing to take right now${wantSq ? ` on ${wantSq}` : ''}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    }
    const traps = findQueenGrabTraps(board.fen());
    const lines = caps.map((m) => {
      // SIGNED: an even trade is not a loss (Nxd5 Nxd5 is a trade, not "you give up more").
      const net = signedLegalSeeFor(board.fen(), m.to, myC);
      const trap = traps.find((g) => g.san === m.san);
      // Each line opens with the capture's SAN, which already says the
      // capture: after it only what it leads to (David 2026-10-30: "queen takes
      // d8, takes the queen"; `captureWords`).
      const nets = afterCaptureSan({ kind: 'nets', captured: m.captured ?? 'p', free: false, gave: net > 0 && (REVIEW_PIECE_VALUE[m.captured ?? 'p'] ?? 0) - net >= (REVIEW_PIECE_VALUE[m.piece] ?? 99) ? m.piece : null }, 'verb');
      if (trap) return `${m.san} ${nets}, but your queen is trapped after it — ${queenGrabTrapLine(trap, 'short')}`;
      if (net > 0) return `${m.san} ${nets} — they cannot win back as much.`;
      if (net === 0) return `${m.san} is an even trade on ${m.to} — they take back, and nothing is won.`;
      const after = new Chess(board.fen()); after.move(m.san);
      const back = after.attackers(m.to, oppC).map((sq) => after.get(sq)).filter((p): p is NonNullable<typeof p> => !!p)
        .sort((x, y) => (REVIEW_PIECE_VALUE[x.type] ?? 0) - (REVIEW_PIECE_VALUE[y.type] ?? 0))[0];
      return back
        ? `${m.san} — but their ${name(back.type)} takes back, and you give up more than you win.`
        : `${m.san} gives up more than it wins.`;
    });
    return { facts: `${lines.join(' ')} Before any capture, count: who takes back, and with what.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  // TIED — a guard that cannot leave its post, on either side.
  if (topic === 'tied') {
    const name = (pc: string): string => REVIEW_PIECE_NAME[pc] ?? pc;
    const theirs = findTiedDefenders(fen, myC).map((t) => `Their ${name(t.defender.piece)} on ${t.defender.square} is tied to guarding their ${name(t.target.piece)} on ${t.target.square} — if it leaves, you win the ${name(t.target.piece)}. Attack something else it must cover and it cannot answer both.`);
    const mine = findTiedDefenders(fen, oppC).map((t) => `Your ${name(t.defender.piece)} on ${t.defender.square} is tied to guarding your ${name(t.target.piece)} on ${t.target.square} — move it and the ${name(t.target.piece)} falls, so watch for a second attack it can't also meet.`);
    // A NAMED piece of theirs is answered first: "is my bishop tied down?".
    const named = /\b(knight|bishop|rook|queen)\b/i.exec(ask ?? '')?.[1]?.toLowerCase();
    const letter = named ? ({ knight: 'n', bishop: 'b', rook: 'r', queen: 'q' } as Record<string, string>)[named] : null;
    if (letter && /\bmy\b/i.test(ask ?? '')) {
      const myTies = findTiedDefenders(fen, oppC).filter((t) => t.defender.piece === letter);
      if (myTies.length === 0) {
        const c = new Chess(fen);
        const squares = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === myC && x.type === letter).map((x) => x.square);
        const where = squares.length ? ` on ${andList(squares)}` : '';
        return { facts: `No — your ${named}${where} is free to move: nothing it guards falls if it leaves.${theirs.length ? ` ${theirs.join(' ')}` : ''}`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
      }
    }
    const all = [...mine, ...theirs];
    return { facts: all.length ? all.join(' ') : 'Nothing is tied down right now: every guarded piece has a spare defender, so any guard can leave its post.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }
  // COUNT — attackers against guards on the square the student names.
  if (topic === 'count') {
    const sq = /\b([a-h][1-8])\b/.exec(ask ?? '')?.[1] as Square | undefined;
    if (!sq) return null;
    const c = new Chess(fen);
    const at = c.get(sq);
    const owner = at ? at.color : null;
    const hitter: 'w' | 'b' = owner && owner !== myC ? myC : oppC;
    const guard: 'w' | 'b' = hitter === myC ? oppC : myC;
    const times = (n: number): string => ['no times', 'once', 'twice', 'three times', 'four times'][n] ?? `${n} times`;
    const a = c.attackers(sq, hitter).length;
    const d = c.attackers(sq, guard).length;
    const who = hitter === myC ? 'You hit' : 'They hit';
    const guards = guard === myC ? 'you guard' : 'they guard';
    const what = at ? `the ${REVIEW_PIECE_NAME[at.type] ?? 'piece'} on ${sq}` : sq;
    const rule = a > d
      ? 'More attackers than guards — but take with the cheapest piece first, and count what each trade costs.'
      : 'Not enough yet: a piece falls only when its attackers outnumber its guards — or when a cheaper piece hits a dearer one.';
    return { facts: `${who} ${what} ${times(a)}, and ${guards} it ${times(d)}. ${rule}`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'best-piece') {
    const sw = { strongest: strongestPiece(fen, myC), weakest: worstPieceNote(fen, myC) };
    if (!sw.strongest && !sw.weakest) return null;
    const best = sw.strongest ? `Your most active piece is the ${REVIEW_PIECE_NAME[sw.strongest.piece] ?? sw.strongest.piece} on ${sw.strongest.square}.` : '';
    // "Worst" only where the one finder named it (WO-DEPTH-01); otherwise it
    // is the least active piece, and said as that.
    const worst = sw.weakest && sw.weakest.square !== sw.strongest?.square
      ? sw.weakest.misplaced
        ? `Your worst piece is the ${REVIEW_PIECE_NAME[sw.weakest.piece] ?? sw.weakest.piece} on ${sw.weakest.square} — it ${sw.weakest.reason}. Find it a better square.`
        : `Your least active is the ${REVIEW_PIECE_NAME[sw.weakest.piece] ?? sw.weakest.piece} on ${sw.weakest.square} — find it a better square.`
      : '';
    // "What is my WORST piece?" leads with the worst one (walk 5).
    const worstFirst = /\b(?:worst|weakest|least\s+active)\b/i.test(ask ?? '');
    return { facts: (worstFirst ? [worst, best] : [best, worst]).filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'pressure') {
    // Filter on the pin-aware VERDICT, not the geometric attacker/defender count
    // — a pinned attacker inflates the count and would false-claim "you're
    // pressuring X" on a piece it can't legally take (2026-09-13 sweep).
    const underPressure = (p: PressureCount): boolean =>
      p.verdict === 'winnable' || p.verdict === 'balanced-tension';
    const onMe = pressuredTargets(fen, oppC).filter(underPressure);
    const onThem = pressuredTargets(fen, myC).filter(underPressure);
    // Every contested piece (G4.5) — the fourth one under pressure is exactly
    // the one the student has not noticed.
    const mine = onMe.length ? `Under pressure for you: ${andList(onMe.map((p) => `the ${REVIEW_PIECE_NAME[p.piece]} on ${p.square}`))}.` : '';
    const theirs = onThem.length ? `You're pressuring ${andList(onThem.map((p) => `the ${REVIEW_PIECE_NAME[p.piece]} on ${p.square}`))}.` : '';
    if (!mine && !theirs) return { facts: 'Nothing is under real pressure right now — attackers and defenders balance out.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return { facts: [mine, theirs].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'targets') {
    // "What is their weakness?" leads with THE weakness and why it is one.
    const wRead = /\bweak/i.test(ask ?? '') ? methodRead(fen, myC) : null;
    const lead = wRead ? weaknessLine(wRead) : null;
    if (lead) return { facts: lead, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const targets = findAttackTargets(fen, myC);
    const turn = fen.split(' ')[1];
    const grabs = turn === myC ? findPawnGrabs(fen).filter((g) => g.safe && g.see > 0) : [];
    const tg = targets.length ? `Aim at ${andList(targets)} — their weak point${targets.length > 1 ? 's' : ''}.` : '';
    const gr = grabs.length ? `Free pawn${grabs.length > 1 ? 's' : ''}: ${andList(grabs.map((g) => g.capture))}.` : '';
    if (tg || gr) return { facts: [tg, gr].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
    // No concrete target yet — name what to work toward: their weak pawns, then
    // the holes to provoke, then "make one with a break". Never a bare deflect.
    const wp = findWeakPawns(fen, oppC);
    const weak = [...wp.isolated, ...wp.backward, ...wp.doubled];
    if (weak.length) return { facts: `No loose piece to grab, but their ${andList(weak)} pawn${weak.length > 1 ? 's are' : ' is'} the long-term target — pile up on ${weak.length > 1 ? 'them' : 'it'}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const oppHoles = campHoles(fen, oppC, myC);
    if (oppHoles.length) return { facts: `Nothing hanging yet — the target is the weak square${oppHoles.length > 1 ? 's' : ''} on ${andList(oppHoles)}. Occupy ${oppHoles.length > 1 ? 'them' : 'it'} and build from there.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return { facts: `No target yet — the structure is solid, so provoke a weakness with a pawn break before you attack.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'open-files') {
    const f = findOpenFiles(fen);
    const mySemi = myC === 'w' ? f.whiteSemiOpen : f.blackSemiOpen;
    if (f.open.length === 0 && mySemi.length === 0) return { facts: 'No open or half-open files for your rooks yet — a pawn break can create one.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
    // "The d-file is half-open for you — put a rook there" (walk 5: "Rook
    // files: half-open: the d-file" read like a label).
    const files = [...f.open, ...mySemi];
    const openTxt = f.open.length ? `${fileList(f.open)} ${f.open.length > 1 ? 'are' : 'is'} open` : '';
    const semiTxt = mySemi.length ? `${fileList(mySemi)} ${mySemi.length > 1 ? 'are' : 'is'} half-open for you` : '';
    const body = [openTxt, semiTxt].filter(Boolean).join(', and ');
    return { facts: `${openSentence(body)} — put a rook ${files.length > 1 ? 'on one of them' : 'there'}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'pawn-breaks') {
    const turn = fen.split(' ')[1];
    if (turn !== myC) return { facts: `It's not your move, so there's no break to play this instant — line one up for when it's your turn.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const breaks = findPawnBreaks(fen);
    if (breaks.length === 0) return { facts: 'No pawn break available right now — the structure is locked or none makes contact.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return { facts: `Your pawn break${breaks.length > 1 ? 's' : ''}: ${andList(breaks)} — that's how you open the position.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'structure-name') {
    const s = namedPawnStructure(fen, myC);
    if (s) {
      const transfer = structureTransfer(s.name, openingName);
      return { facts: `This is ${s.name}. ${s.plan}${transfer ? ` ${transfer}` : ''}`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    }
    // Not a textbook-named structure — still describe it board-truthfully from
    // the pawn faults on each side rather than declining.
    const mineWp = findWeakPawns(fen, myC);
    const oppWp = findWeakPawns(fen, oppC);
    const faultTxt = (wp: ReturnType<typeof findWeakPawns>): string => {
      const parts = [
        wp.isolated.length ? `isolated on ${wp.isolated.join(', ')}` : '',
        wp.doubled.length ? `doubled on ${wp.doubled.join(', ')}` : '',
        wp.backward.length ? `backward on ${wp.backward.join(', ')}` : '',
      ].filter(Boolean);
      return parts.join(', ');
    };
    const mineTxt = faultTxt(mineWp);
    const oppTxt = faultTxt(oppWp);
    if (!mineTxt && !oppTxt) return { facts: `Not a textbook-named structure — the pawns are still symmetrical and sound on both sides. The game will turn on piece play and the first break.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const parts = [
      mineTxt ? `yours: ${mineTxt}` : '',
      oppTxt ? `theirs: ${oppTxt}` : '',
    ].filter(Boolean);
    return { facts: `No textbook name for it, but here are the pawn features. ${sentenceEach(parts)} Play against the weaker structure.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'xray') {
    const x = findXrays(fen, myC);
    if (x.length === 0) return { facts: 'No x-ray pressure of yours right now — no rook, bishop, or queen lined up through a piece.', bestMoveSan: null, bestMoveFromTo: null, sources: src };
    const n = x[0];
    return { facts: `Your ${REVIEW_PIECE_NAME[n.sliderPiece]} on ${n.slider} x-rays their ${REVIEW_PIECE_NAME[n.targetPiece]} on ${n.target} through ${n.blocker} — build the pressure.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  if (topic === 'maneuver') {
    const nr = findKnightReroute(fen, myC);
    const rl = findRookLift(fen, myC);
    const fi = findFianchetto(fen, myC);
    const bl = findBlockade(fen, myC);
    const bits: string[] = [];
    if (nr) bits.push(`reroute your knight ${nr.from}–${nr.via ? `${nr.via}–` : ''}${nr.to}`);
    if (rl) bits.push(`lift your rook ${rl.rook}–${rl.to}`);
    if (fi) bits.push(`fianchetto a bishop to ${fi}`);
    if (bl) bits.push(`blockade on ${bl.blocker}`);
    if (bits.length) return { facts: `Piece ideas: ${andList(bits)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    // No textbook maneuver fired — still give direction: send the worst-placed
    // piece toward an outpost (a hole in their camp) or just to a better square.
    const oppHoles = holeTargets(fen, myC === 'w' ? 'b' : 'w', myC);
    const sw = { weakest: worstPieceNote(fen, myC) };
    if (sw.weakest && oppHoles.length) return { facts: `No forced maneuver, but your ${REVIEW_PIECE_NAME[sw.weakest.piece]} on ${sw.weakest.square} is your ${sw.weakest.misplaced ? 'worst' : 'least active'} piece — route it toward the outpost${oppHoles.length > 1 ? 's' : ''} on ${orList(oppHoles)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    if (sw.weakest) return { facts: `No forced maneuver here — the improving move is to reroute your ${REVIEW_PIECE_NAME[sw.weakest.piece]} on ${sw.weakest.square}, your ${sw.weakest.misplaced ? 'worst' : 'least active'} piece: it ${sw.weakest.reason}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    return null;
  }

  if (topic === 'endgame-plan') {
    const ka = kingActivation(fen, myC);
    const op = oppositionRead(fen, myC);
    const rb = rookBehindPasser(fen, myC);
    const bm = bestMinorToKeep(fen, myC);
    const bits: string[] = [];
    if (ka) bits.push(`march your king toward ${ka.to}`);
    if (op) bits.push(op.holds ? 'you hold the opposition' : 'fight for the opposition');
    if (rb) bits.push(`get your rook behind the passer on ${rb.pawn}`);
    if (bm) bits.push(`keep your ${REVIEW_PIECE_NAME[bm.note.piece]} on ${bm.note.square}${bm.dominant ? ' — it dominates' : ''}`);
    // THE ENDING'S OWN RULE LEADS (2026-10-01): the one endgame computer that
    // speaks over the live board — a named technique (Lucena, Philidor, the
    // basic mates, two pawns that defend each other) — so the chat answer and
    // the board say the same thing. A bare matchup principle stays out: it is
    // generic beside the concrete steps below.
    let rule: string | null = null;
    try {
      const c = endgameConceptFor(fen, myC);
      if (c && c.source === 'technique') rule = c.full;
    } catch { rule = null; }
    if (!rule && bits.length === 0) return null;
    const steps = bits.length ? `Endgame technique: ${andList(bits)}.` : '';
    return { facts: [rule, steps].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
  }

  // piece quality
  const quality = findPieceQuality(fen).filter((q) => q.color === myC);
  // "IS MY BISHOP ON E3 GOOD OR BAD?" ASKS ABOUT ONE PIECE (question walk
  // 2026-09-27: answered "none of your pieces stand out" — a survey, not the
  // piece). The quality read when it has one, else the board facts that make
  // the verdict: its squares, what it hits, and for a bishop its pawns' colour.
  const named = ask ? /\b(knight|night|bishop|rook|queen)\s+on\s+([a-h][1-8])\b|\bmy\s+([a-h][1-8])[\s-]?(knight|night|bishop|rook|queen)\b/i.exec(ask) : null;
  if (named) {
    const sq = (named[2] ?? named[3]).toLowerCase() as Square;
    const w0 = (named[1] ?? named[4]).toLowerCase(); const word = w0 === 'night' ? 'knight' : w0;
    const board = new Chess(fen);
    const here = board.get(sq);
    const type = ({ knight: 'n', bishop: 'b', rook: 'r', queen: 'q' } as Record<string, string>)[word];
    if (here && here.color === myC && here.type === type) {
      const q = quality.find((x) => x.square === sq);
      if (q) {
        // The why rides with the verdict, as in Learn (2026-10-14).
        const why = q.quality === 'good' ? goodPieceReason(q.kind) : null;
        return { facts: `${q.quality === 'good' ? 'Good' : 'Bad'} — your ${word} on ${sq}: ${q.reason}${why ? `, and that matters because ${why}` : ''}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
      }
      const moves = mobilityMap(board, myC).get(sq) ?? 0;
      const enemy: 'w' | 'b' = myC === 'w' ? 'b' : 'w';
      const hits = board.board().flat()
        .filter((x): x is NonNullable<typeof x> => !!x && x.color === enemy && x.type !== 'k' && board.attackers(x.square, myC).includes(sq))
        .map((x) => `${REVIEW_PIECE_NAME[x.type]} on ${x.square}`);
      const bits = [`Neither — your ${word} on ${sq} is doing an ordinary job: it has ${moves} square${moves === 1 ? '' : 's'} to go to`];
      if (type === 'b') {
        const parity = (s2: string): number => (s2.charCodeAt(0) - 97 + Number(s2[1])) % 2;
        const mine = board.board().flat().filter((x) => x && x.color === myC && x.type === 'p');
        const same = mine.filter((x) => x && parity(x.square) === parity(sq)).length;
        bits.push(`${same} of your ${mine.length} pawns stand on its colour`);
      }
      if (hits.length > 0) bits.push(`it hits their ${andList(hits)}`);
      return { facts: `${andList(bits)}.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
    }
  }
  if (quality.length === 0) return { facts: `None of your pieces stand out as especially good or bad right now.`, bestMoveSan: null, bestMoveFromTo: null, sources: src };
  const good = quality.filter((q) => q.quality === 'good').map((q) => `${PIECE_WORD[q.piece] ?? q.piece} on ${q.square} (${q.reason})`);
  const bad = quality.filter((q) => q.quality === 'bad').map((q) => `${PIECE_WORD[q.piece] ?? q.piece} on ${q.square} (${q.reason})`);
  const g = good.length ? `Well-placed: your ${good.join(', ')}.` : '';
  const b = bad.length ? `Poorly-placed: your ${bad.join(', ')}.` : '';
  return { facts: [g, b].filter(Boolean).join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: src };
}

// ═══ COUNTER-REPERTOIRE RECOMMENDATION (David 2026-07-15) — "what should I
// play against the Pirc?" answered with the app's curated counter-repertoire,
// style-matched to the student's own Stockfish-classified game profile, and
// backed by honest anonymous stats. NEVER a pro's name in the phrasing. ═══

/** One curated recommendation, a structural subset of CounterRecommendation. */
interface CounterRecLike {
  openingId: string;
  name: string;
  styleTags: ReadonlyArray<string>;
  stat?: { games: number; scorePct: number } | null;
}

/** The student's aggregated style profile (getPlayerStyleProfile). */
interface StyleProfileLike {
  style: string;
  count: number;
  total: number;
}

/** Style clusters for matching a player profile to a recommendation's tags:
 *  the attacking cluster and the quiet cluster. Same vocabulary as
 *  gameStyleClassifier. */
const ATTACKING_STYLES = new Set(['tactical', 'aggressive', 'sharp']);
const QUIET_STYLES = new Set(['positional', 'solid']);

function styleMatches(profileStyle: string, tags: ReadonlyArray<string>): boolean {
  const attacking = ATTACKING_STYLES.has(profileStyle);
  const quiet = QUIET_STYLES.has(profileStyle);
  return tags.some((t) => (attacking && ATTACKING_STYLES.has(t)) || (quiet && QUIET_STYLES.has(t)));
}

const STYLE_WORD: Record<string, string> = {
  tactical: 'tactical', aggressive: 'aggressive', sharp: 'sharp',
  positional: 'positional', solid: 'solid',
};

/**
 * pickCounterRecommendation — the ONE selection rule shared by the answer
 * prose and the action chip (they must never disagree): exactly one
 * style-matched line → that line; otherwise the first (curated order).
 * Null only when the list is empty.
 */
export function pickCounterRecommendation(
  recs: ReadonlyArray<CounterRecLike>,
  profile: StyleProfileLike | null | undefined,
): CounterRecLike | null {
  const pool = recs.filter((r) => r.name && r.openingId);
  if (pool.length === 0) return null;
  if (pool.length === 1 || !profile) return pool[0];
  const matched = pool.filter((r) => styleMatches(profile.style, r.styleTags));
  if (matched.length === 1) return matched[0];
  return pool[0];
}

/** Anonymous corpus stat — the phrasing contract bans pro names. */
function statClause(stat: { games: number; scorePct: number } | null | undefined): string {
  if (!stat || stat.games <= 0) return '';
  // The stat is ONE strong player's own games (the pro-repertoire corpus), not
  // master play at large (walk 6, S1: "73.4% across 370 games at grandmaster
  // level"). Anonymous by contract — the phrasing never names the player.
  return ` — a titled player scored ${stat.scorePct}% with it across ${stat.games.toLocaleString()} of their own games`;
}

/**
 * assembleCounterRepertoireAnswer — the grounded "what should I play against
 * X?" answer (David 2026-07-15, after the live coach answered the Pirc ask
 * with a bare "e4, +0.6" position eval). Selection logic is ALL here in code:
 * one recommendation → recommend it; two → name BOTH and pick the one whose
 * styleTags match the student's own Stockfish-classified style profile (or
 * the first, style-neutral, when no profile / no match). Stats are the honest
 * curated corpus numbers + the student's own matchup score. First-person coach
 * voice, anonymous stats, never a pro's name (the phrasing contract). The LLM
 * only rephrases downstream (G0).
 */
export function assembleCounterRepertoireAnswer(opts: {
  opponentDisplayName: string;
  studentSide: 'white' | 'black';
  recommendations: ReadonlyArray<CounterRecLike>;
  userMatchup?: { winRate: number; games: number } | null;
  styleProfile?: StyleProfileLike | null;
}): GroundedAnswer | null {
  const recs = opts.recommendations.filter((r) => r.name && r.openingId);
  if (recs.length === 0) return null;

  const matchup = opts.userMatchup && opts.userMatchup.games > 0
    ? ` In your own games you score ${opts.userMatchup.winRate}% against it over ${opts.userMatchup.games} game${opts.userMatchup.games === 1 ? '' : 's'} — that's the gap this plugs.`
    : '';

  if (recs.length === 1) {
    const r = recs[0];
    const facts =
      `Against ${opts.opponentDisplayName}, the recommendation is ${r.name}${statClause(r.stat)}.${matchup}` +
      ` Want to learn it? The full line is ready for you.`;
    return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:counter-repertoire'] };
  }

  // Two (or more — present the top two) recommendations.
  const [a, b] = recs;
  const styleWordFor = (r: CounterRecLike): string => STYLE_WORD[r.styleTags[0]] ?? r.styleTags[0] ?? '';
  const profile = opts.styleProfile ?? null;
  const aMatch = profile ? styleMatches(profile.style, a.styleTags) : false;
  const bMatch = profile ? styleMatches(profile.style, b.styleTags) : false;
  // Exactly one style-matched line → it's the pick, and the style is the
  // stated reason. Otherwise default to the first (curated order) neutrally.
  const pick = pickCounterRecommendation(recs, profile) ?? a;
  const styleReason = profile && (aMatch !== bMatch)
    ? ` Your own games lean ${STYLE_WORD[profile.style] ?? profile.style} (${profile.count} of your last ${profile.total} analyzed), so start with ${pick.name}`
    : ` Start with ${pick.name}`;

  const facts =
    `There are two answers to ${opts.opponentDisplayName}: ${a.name} (${styleWordFor(a)}) and ${b.name} (${styleWordFor(b)}).` +
    `${styleReason}${statClause(pick.stat)}.${matchup}` +
    ` Want to learn it? The full line is ready for you.`;
  return { facts, bestMoveSan: null, bestMoveFromTo: null, sources: ['data:counter-repertoire'] };
}

/** A detector's description, mid-sentence and seated: "Capturing knight on
 *  f3…" after "Watch out —" read raw, with nobody's knight (hand walk 2340). */
/** A detector description seated and standing as its own sentence ("Your
 *  bishop on g4 pins their knight on f3 against their queen on d1"). The raw
 *  text ("Bishop on g4 pins knight on f3…") was spoken as-is (hand walk 800). */
function seatedSentence(description: string, fen: string, studentColorWB: 'w' | 'b'): string {
  const s = seatedDescription(description, fen, studentColorWB);
  return openSentence(s);
}

function seatedDescription(description: string, fen: string, studentColorWB: 'w' | 'b'): string {
  const lowered = continueSentence(description);
  return seatPieceReferences(lowered, fen, studentColorWB);
}

/**
 * seatPieceReferences — the deterministic MINE/YOURS layer (David 2026-07-21:
 * "ship the correct answer to the LLM — build the deterministic mine/yours
 * guard into the package"). Tactic descriptions come out of the detector
 * seatless ("Bishop on c5 pins pawn on f2 against king on g1"), which left
 * the house-voice model to INVENT the possessive — and it flipped seats
 * (G0 violation: the LLM was deciding). This computes the owner of every
 * "<piece> on <square>" reference from the BOARD and stamps your/their into
 * the fact itself, so the model is handed the seat and never chooses one.
 * References already carrying a possessive, and mismatched/vacated squares,
 * are left untouched. Pure chess.js; on any parse problem the text ships
 * unchanged.
 */
export { seatPieceReferences } from '../utils/seatPieces';

/**
 * describeStudentThreat — THE THREAT CALL-OUT (David 2026-07-21, emphatic:
 * "The coach should identify my threat and call it out!!"). After the
 * student's move, compute the biggest immediate threat the move CREATED —
 * mate-in-one, a safe royal fork, or a capture that wins clean material —
 * by giving the student a hypothetical second move in a row (null-move
 * scan). Board-provable only (chess.js + SEE + the fork-safety check); the
 * Berlin case this exists for: after ...Bc5, ...Nxf2 wins the f2 pawn and
 * forks queen and rook, and the king cannot recapture because the c5
 * bishop covers f2 — a threat the review walked straight past.
 *
 * Returns null when: the position is in check (the check IS the story),
 * no qualifying threat exists, or the same threat already existed before
 * the move (never re-narrate a standing threat every ply).
 */
/** A detected NEW threat, as structured board truth — the PACKAGE the voice
 *  is handed (David 2026-07-22: "delivered in the package! BEFORE THE
 *  DECISION!"): kind, landing square, fork targets, and the squares that
 *  GUARD the landing square, so prevention and recognition teaching are
 *  computed, never improvised. */
export interface DetectedThreat {
  san: string;
  detail: string;
  kind: 'mate' | 'fork' | 'capture';
  /** The threatening piece's ORIGIN square — for drawing the threat arrow
   *  (from → landing) on the board so the threat is SHOWN, not just spoken
   *  (David 2026-07-24: "no threat detection" — it fired in audio but nothing
   *  was drawn). */
  from: string;
  /** The threatening piece's landing square. */
  landing: string;
  /** Fork victims ("queen on d1"), empty for non-forks. */
  targets: string[];
  /** The SQUARES of the fork victims (for highlighting them on the board),
   *  parallel to `targets`. Empty for non-forks. */
  targetSquares: string[];
  /** Squares of the mover's pieces that DEFEND the landing square — the
   *  foundation a defender can undermine (the Berlin Bc5 guarding f2). */
  guards: string[];
  rank: number;
}

/** detectNewThreat — the structured core of the threat call-out: the biggest
 *  NEW threat `moverWB`'s move created (mate-in-one / safe royal fork / clean
 *  SEE-verified capture), via the null-move scan. Side-agnostic: pass the
 *  student's color for "you're threatening", the opponent's for "their move
 *  threatens" + the prevention teaching. Null when nothing qualifies, the
 *  position is in check, or the same threat existed before the move. */
export function detectNewThreat(
  fenBefore: string,
  fenAfter: string,
  moverWB: 'w' | 'b',
): DetectedThreat | null {
  try {
    const after = new Chess(fenAfter);
    if (after.inCheck()) return null; // the check is already the narration
    const findBest = (fen: string): DetectedThreat | null => {
      let c: Chess;
      try { c = new Chess(fen); } catch { return null; }
      if (c.turn() !== moverWB || c.inCheck() || c.isGameOver()) return null;
      let best: DetectedThreat | null = null;
      const enemy: 'w' | 'b' = moverWB === 'w' ? 'b' : 'w';
      const guardsOf = (sim: Chess, sq: string): string[] =>
        sim.attackers(sq as Square, moverWB).filter((g) => g !== sq);
      for (const mv of c.moves({ verbose: true })) {
        const sim = new Chess(fen);
        let played: ReturnType<Chess['move']> | null = null;
        try { played = sim.move(mv.san); } catch { continue; }
        if (!played) continue;
        // Mate-in-one: the highest-ranked threat, always safe to name.
        if (sim.isCheckmate()) {
          best = { san: mv.san, detail: 'delivers checkmate', kind: 'mate', from: played.from, landing: played.to, targets: [], targetSquares: [], guards: guardsOf(sim, played.to), rank: 1000 };
          break;
        }
        // Safe royal fork from the landing square (king + major, or two majors),
        // un-takeable with profit.
        const majors: string[] = [];
        const majorSquares: string[] = [];
        let kingSquare: string | null = null;
        let hitsKing = false;
        for (const row of sim.board()) {
          for (const cell of row) {
            if (!cell || cell.color !== enemy) continue;
            if (cell.type !== 'k' && cell.type !== 'q' && cell.type !== 'r') continue;
            if (!sim.attackers(cell.square, moverWB).includes(played.to)) continue;
            if (cell.type === 'k') { hitsKing = true; kingSquare = cell.square; }
            else { majors.push(`${cell.type === 'q' ? 'queen' : 'rook'} on ${cell.square}`); majorSquares.push(cell.square); }
          }
        }
        if ((hitsKing && majors.length >= 1) || majors.length >= 2) {
          // …and not simply TRADED OFF by a piece it forks (Danya Fozb 27.Ne7:
          // "threatening Qc6+ — it forks the king and queen on d6" — …Qxc6
          // Nxc6 swaps queens and the fork wins nothing).
          const tradedByVictim = sim.moves({ verbose: true }).some((x) => x.to === played.to && !!x.captured && x.piece !== 'k' && majorSquares.includes(x.from) && (PIECE_VALUE_LOCAL[x.piece] ?? 99) <= (PIECE_VALUE_LOCAL[played.piece] ?? 0));
          if (landingIsSafe(sim.fen(), played.to) && !tradedByVictim) { // forker un-takeable (pin-aware)
            // Every reader says the detail after the threat's SAN ("threatening
            // Nxf7 — …"), which already says the capture: what it nets, never
            // the capture again (David 2026-10-30; `captureWords`).
            const capBit = played.captured ? `${afterCaptureSan({ kind: 'nets', captured: played.captured, free: false, gave: null }, 'verb')} and ` : '';
            // SEAT-NEUTRAL victims ("the king", "the queen on d1") — this
            // detector is side-agnostic (called for BOTH the student's threats
            // AND the opponent's). Baking "their king" made "their move
            // threatens … forks THEIR king" read as the opponent's own king
            // when it is in fact the STUDENT's (board-awareness sweep,
            // 2026-07-22). The consumer's framing ("you're threatening" /
            // "their move threatens") already carries whose move it is.
            // EVERY piece it forks (G4.5): the king and the first major alone
            // dropped the rook of a king-queen-rook fork.
            const forkTargets = `the ${andList(hitsKing ? ['king', ...majors] : majors)}`;
            const rank = 500 + (played.captured ? PIECE_VALUE_LOCAL[played.captured] ?? 0 : 0);
            if (!best || rank > best.rank) {
              best = { san: mv.san, detail: `${capBit}forks ${forkTargets}`, kind: 'fork', from: played.from, landing: played.to, targets: hitsKing ? ['king', ...majors] : majors, targetSquares: hitsKing ? [kingSquare as string, ...majorSquares] : majorSquares, guards: guardsOf(sim, played.to), rank };
            }
            continue;
          }
        }
        // Clean material win: a capture whose static exchange nets a piece —
        // AND survives the opponent's immediate counter-tactics (the same
        // verification the cost clause gets; a poisoned Qxb2-style grab must
        // never be narrated as a threat).
        if (played.captured) {
          const net = legalSeeGain(c.fen(), mv.to); // mover to move — legal winning capture (pin-aware)
          if (net >= 3 && (!best || net > best.rank)
            && !captureHasCounterTactic(fen, mv.san, moverWB === 'w' ? 'b' : 'w', net)) {
            best = { san: mv.san, detail: afterCaptureSan({ kind: 'nets', captured: played.captured, free: false, gave: (REVIEW_PIECE_VALUE[played.captured] ?? 0) - net >= (REVIEW_PIECE_VALUE[played.piece] ?? 99) ? played.piece : null }, 'verb'), kind: 'capture', from: mv.from, landing: mv.to, targets: [], targetSquares: [], guards: guardsOf(sim, mv.to), rank: net };
          }
        }
      }
      return best;
    };
    // Flip the side to move so the mover "moves again" — the threat scan.
    const parts = fenAfter.split(' ');
    parts[1] = moverWB;
    parts[3] = '-'; // clear en passant — not meaningful for a null-move scan
    const threat = findBest(parts.join(' '));
    if (!threat) return null;
    // A CAPTURE THREAT THE VICTIM SIMPLY WALKS AWAY FROM IS NOT A WIN (walk 6,
    // R6: every attack on a queen was spoken as "it wins their queen", and with
    // computed stakes it LED the ply at nine points, though the queen just
    // moved). It stands only if EVERY reply still leaves a winning capture.
    if (threat.kind === 'capture' && captureThreatIsAnswerable(fenAfter, moverWB)) return null;
    // A THREAT FROM THE MIDDLE OF A TRADE IS NO THREAT (review walk 2026-10-01,
    // ply 45: 23.Qxc7 took the queen and was told "you're now threatening
    // Qxd8+ — it wins their rook on d8 and forks…" while …Rxc7 takes the queen
    // straight back). The agent just captured something worth at least itself
    // and they recapture it without losing material: the trade completes and
    // the threat never exists. A piece that took LESS than itself (Nxe5 taking
    // a pawn) still threatens — a swap is one answer, not the end of it.
    const enemyWB: 'w' | 'b' = moverWB === 'w' ? 'b' : 'w';
    let tookValue = 0;
    try {
      const was = new Chess(fenBefore).get(threat.from as Square);
      if (was && was.color === enemyWB) tookValue = PIECE_VALUE_LOCAL[was.type] ?? 0;
    } catch { tookValue = 0; }
    const agent = after.get(threat.from as Square);
    const midTrade = !!agent && tookValue > 0 && tookValue >= (PIECE_VALUE_LOCAL[agent.type] ?? 99)
      && after.turn() === enemyWB
      && after.moves({ verbose: true }).some((m) => m.to === threat.from && !!m.captured)
      && signedLegalSeeFor(fenAfter, threat.from as Square, enemyWB) >= 0;
    if (midTrade) return null;
    // NEW threats only — a threat that already existed before the move was
    // not created by it, and re-narrating a standing threat every ply is
    // noise (the repetition class).
    const prior = findBest(fenBefore);
    if (prior && prior.san === threat.san) return null;
    // …AND A CAPTURE THAT ALREADY STOOD (mirror -FRuDd_oXz4, 29…Kf8: "which
    // threatens gxh3" — the pawn on g4 hit the knight on h3 before the king
    // stepped out of check, where the scan above cannot look). The same
    // capturer already attacked the same unit, the move brought no new
    // attacker and took no defender away: the move did not make the threat.
    if (threat.kind === 'capture') {
      try {
        const before = new Chess(fenBefore);
        const a = after.get(threat.from as Square); const b = before.get(threat.from as Square);
        const va = after.get(threat.landing as Square); const vb = before.get(threat.landing as Square);
        const same = !!a && !!b && a.type === b.type && a.color === b.color && !!va && !!vb && va.type === vb.type && va.color === vb.color;
        if (same && before.attackers(threat.landing as Square, moverWB).includes(threat.from as Square)) {
          const wasAtk = new Set(before.attackers(threat.landing as Square, moverWB));
          const newAttacker = after.attackers(threat.landing as Square, moverWB).some((x) => !wasAtk.has(x));
          const nowDef = new Set(after.attackers(threat.landing as Square, enemyWB));
          const lostDefender = before.attackers(threat.landing as Square, enemyWB).some((x) => !nowDef.has(x));
          if (!newAttacker && !lostDefender) return null;
        }
      } catch { /* the scan's own verdict stands */ }
    }
    return threat;
  } catch {
    return null;
  }
}

/** True when the side under threat has a reply after which `moverWB` no longer
 *  has any capture netting a piece (≥3 by static exchange). `fenAfter` has the
 *  threatened side to move. Mirrors how a player reads a threat: move the
 *  piece, guard it, block, or take the attacker. */
export function captureThreatIsAnswerable(fenAfter: string, moverWB: 'w' | 'b'): boolean {
  let pos: Chess;
  try { pos = new Chess(fenAfter); } catch { return false; }
  if (pos.turn() === moverWB) return false;
  for (const reply of pos.moves({ verbose: true })) {
    const sim = new Chess(fenAfter);
    try { sim.move(reply.san); } catch { continue; }
    if (sim.isGameOver()) return true;
    let stillWins = false;
    for (const cap of sim.moves({ verbose: true })) {
      if (!cap.captured) continue;
      if (legalSeeGainOn(sim, cap.to) >= 3) { stillWins = true; break; }
    }
    if (!stillWins) return true;
  }
  return false;
}

/** The student-voice phrasing of detectNewThreat (back-compat wrapper). */
export function describeStudentThreat(
  fenBefore: string,
  fenAfter: string,
  studentWB: 'w' | 'b',
): string | null {
  const t = detectNewThreat(fenBefore, fenAfter, studentWB);
  return t ? `you're now threatening ${t.san} — it ${t.detail}` : null;
}

const PIECE_VALUE_LOCAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * THE ALIGNMENT — the half of a fork's geometry that is readable BEFORE the
 * fork exists, factored out so the two registers cannot drift apart.
 *
 * A fork's geometry has two halves and they are true at DIFFERENT times. The
 * ALIGNMENT (the victims sitting inside one piece's reach of the landing square)
 * is true before the move: the mover's move cannot move the VICTIM's pieces, so
 * those squares are unchanged. The GUARD (what backs the landing square up) is
 * frequently CREATED by the move — in the Berlin, `Bc5` is what puts a defender
 * on c5 in the first place.
 *
 * Reading the shipped beat caught exactly that: a "the signal was on the board
 * before Bc5 ever existed" sentence that then cited c5, a square that only
 * exists after Bc5. Splitting the clause is what makes the retrospective
 * register honest, and it is a split in the COMPUTER rather than a second
 * detector, so the live and review renderings keep describing one geometry.
 */
export function forkAlignmentClause(
  threat: DetectedThreat,
  /** WHOSE PIECES — REQUIRED (2026-10-28). The targets are bare nouns; the
   *  clause owns the determiner, so a caller can never stack one on another
   *  ("their the king and rook on a8", six times over 34 of David's games). */
  owner: 'the' | 'your' | 'their',
): string {
  const sanPieceLetter = /^([NBRQK])/.exec(threat.san);
  const forkerType = sanPieceLetter ? sanPieceLetter[1].toLowerCase() : 'p';
  const each = threat.targets.length > 2 ? 'all' : 'both';
  const geom = forkerType === 'n'
    ? `sitting one knight's-hop from ${threat.landing}`
    : forkerType === 'p'
      ? `${each} caught by a pawn on ${threat.landing}`
      : `${each} in the ${REVIEW_PIECE_NAME[forkerType]}'s line from ${threat.landing}`;
  return `${owner} ${andList(threat.targets)} ${geom}`;
}

/**
 * describeThreatRecognition — TEACH THE PATTERN (David 2026-07-22: "TEACH the
 * user how to identify and prevent it"). Names the board geometry that made
 * the threat possible, computed from the DetectedThreat package — the
 * precursor the student should learn to SEE before it lands.
 */
export function describeThreatRecognition(
  threat: DetectedThreat,
  fenAfter: string,
  victimWB: 'w' | 'b',
  /** IS THE VICTIM THE STUDENT? REQUIRED — a new caller must decide, it must
   *  never default.
   *
   *  The fork clause names two possessions: who covers the landing square (the
   *  VICTIM's defenders) and who backs it up (the MOVER's guards). Both were
   *  hardcoded to the student because the one caller for two years
   *  (`buildDrillThreatSpot`, the Learn spot-it drill) always has the student as
   *  the victim. The moment this fires on the student's OWN missed shot the
   *  seats swap, and the sentence says "nothing of yours covers d5" about the
   *  OPPONENT's cover — a perspective inversion inside the function whose whole
   *  job is to teach. Optional-with-a-default would have shipped that silently;
   *  required means the compiler asks. */
  victimIsStudent: boolean,
): string | null {
  try {
    const c = new Chess(fenAfter);
    if (threat.kind === 'fork') {
      // The VICTIM defends the landing square; the MOVER backs it up. Which of
      // those is "yours" flips with the seat — never assume.
      const victimPoss = victimIsStudent ? 'yours' : 'theirs';
      const victimCovers = victimIsStudent ? 'you cover' : 'they cover';
      const moverPoss = victimIsStudent ? 'their' : 'your';
      const victimGuards = c.attackers(threat.landing as Square, victimWB).length;
      const guardBit = victimGuards === 0
        ? `and nothing of ${victimPoss} covers ${threat.landing}`
        : threat.guards.length > 0
          ? `and ${threat.landing} is backed up by ${moverPoss} piece on ${threat.guards[0]}`
          : `even though ${victimCovers} ${threat.landing}`;
      // The geometry depends on the FORKING PIECE — "one knight's-hop" is only
      // true for a knight fork; detectNewThreat scans EVERY piece's moves, so a
      // queen/rook/bishop fork must not get the knight's-hop lie (board-awareness
      // sweep, 2026-07-22). Read the forker's type from the THREAT'S SAN — the
      // piece that MOVES — not off the landing square: on a capture-fork
      // (Nxf2) the landing square still holds the VICTIM (the f2 pawn), so
      // reading it there misread the knight as a pawn and dropped the
      // knight's-hop geometry entirely (fidelity test, Berlin ...Bc5→Nxf2).
      return `the pattern to spot: ${forkAlignmentClause(threat, 'the')}, ${guardBit} — that alignment IS the fork, a move before it lands`;
    }
    if (threat.kind === 'capture') {
      const cell = c.get(threat.landing as Square);
      const noun = cell ? REVIEW_PIECE_NAME[cell.type] : 'piece';
      // The capture threat gates on SEE net ≥ 3 — which a DEFENDED high-value
      // victim (NxQ, queen guarded by a pawn) satisfies. "sits loose /
      // undefended" was then false on the very piece it teaches (board-awareness
      // sweep, 2026-07-22). Check the actual defence and word it honestly.
      const defended = c.attackers(threat.landing as Square, victimWB).length > 0;
      return defended
        ? `the pattern to spot: the ${noun} on ${threat.landing} is worth more than what attacks it — an under-defended high-value piece falls to a cheaper attacker`
        : `the pattern to spot: the ${noun} on ${threat.landing} sits loose — an undefended piece is a standing invitation, and tactics find it`;
    }
    // Mate threat: don't assert the flight squares are ALREADY gone (a supported
    // mate removes them only when it arrives) — teach the habit, not a false
    // current-board claim (board-awareness sweep, 2026-07-22).
    return `the pattern to spot: a mating net is forming around the king — count its flight squares before the checks start, because that's what runs out`;
  } catch {
    return null;
  }
}

/**
 * describeThreatPrevention — TEACH THE DEFENSE. Given the DetectedThreat
 * package and the engine's stored best reply (delivered in the package — the
 * next ply's analysis, no fresh search), name HOW the defense meets the
 * threat, computed from the board:
 *   • undermines the guard — the defense attacks a piece that backs the
 *     threat's landing square (the Berlin d4! hitting the c5 bishop that
 *     guarded f2);
 *   • covers the landing square — the square gains a defender and the tactic
 *     no longer wins the exchange;
 *   • moves the target — a forked piece steps off the alignment;
 *   • else, verified relief — the threat simply no longer works after it.
 * Null when the defense doesn't verifiably address the threat (never claim a
 * defense the board can't prove).
 */
export function describeThreatPrevention(
  fenAfter: string,
  threat: DetectedThreat,
  defenseSan: string,
  threatWB: 'w' | 'b',
): string | null {
  try {
    const c = new Chess(fenAfter);
    const def = c.move(defenseSan);
    if (!def) return null;
    const defenderWB: 'w' | 'b' = threatWB === 'w' ? 'b' : 'w';
    // (0) The threatened piece ITSELF steps out of danger — the defense move
    // vacates the landing square. "adding a defender to <square>" is FALSE here:
    // the square is now empty, so the piece that just fled cannot be said to
    // "defend" it (audit 2026-07-24: Qb3 / Nf6 / Re8 / Bxe6 were each wrongly
    // said to "add a defender" to the very square they FLED). Describe the escape.
    if (def.from === threat.landing) {
      return renderThreatAnswer({ how: 'escape', defense: defenseSan, piece: REVIEW_PIECE_NAME[def.piece], capture: def.captured ? afterCaptureSan({ kind: 'nets', captured: def.captured, free: false, gave: null }, 'participle') : null });
    }
    // (1) Undermine the guard: the defense attacks a guard of the landing sq.
    // "holding the WHOLE combination together" is only true when there is a
    // SINGLE guard — hitting one of two dismantles nothing (board-awareness
    // sweep, 2026-07-22).
    for (const g of threat.guards) {
      const cell = c.get(g as Square);
      if (cell && cell.color === threatWB && c.attackers(g as Square, defenderWB).includes(def.to)) {
        return renderThreatAnswer({ how: 'hit-guard', defense: defenseSan, piece: REVIEW_PIECE_NAME[cell.type], square: g, sole: threat.guards.length === 1 });
      }
    }
    // (2) Cover the landing square: it gains a defender from the defense. Don't
    // over-claim "no longer safe" (a knight winning a defended queen still
    // wins even with an added defender) and don't call it "the fork square"
    // when the threat was a capture/mate — describe what the move DID
    // (board-awareness sweep, 2026-07-22).
    if (c.attackers(threat.landing as Square, defenderWB).includes(def.to)) {
      return renderThreatAnswer({ how: 'add-defender', defense: defenseSan, square: threat.landing });
    }
    // (3) Move the target: a forked piece stepped off the alignment.
    for (const t of threat.targets) {
      const sq = t.match(/on ([a-h][1-8])/)?.[1];
      if (sq && def.from === sq) {
        return renderThreatAnswer({ how: 'step-off', defense: defenseSan, piece: t.replace(/ on [a-h][1-8]/, '') });
      }
    }
    // (4) Verified relief: the threat move no longer works at all.
    const flip = c.fen().split(' ');
    flip[1] = threatWB;
    flip[3] = '-';
    try {
      const probe = new Chess(flip.join(' '));
      if (!probe.inCheck()) {
        const still = probe.moves().some((m) => m.replace(/[+#!?]+$/, '') === threat.san.replace(/[+#!?]+$/, ''));
        if (!still) return renderThreatAnswer({ how: 'rules-out', defense: defenseSan, threat: threat.san });
      }
    } catch { /* fall through */ }
    return null; // the defense fights elsewhere — don't claim what the board can't prove
  } catch {
    return null;
  }
}

/** One side of a two-move comparison, mover POV (positive = good for the side
 *  choosing). `lineUci` is best play AFTER the move. */
export interface ComparedMove {
  san: string;
  evalCp: number | null;
  mateIn: number | null;
  lineUci: readonly string[];
}

/**
 * assembleCompareMovesAnswer — "dxe5 or Qxe5?" (question walk 2026-09-27). The
 * engine scores both; the better one is named; the worse one is shown WITH its
 * refutation — the reply the engine plays and what it takes — so the student
 * hears why, not only which. Both equal → said so. All computed (G0).
 */
export function assembleCompareMovesAnswer(opts: { fen: string; a: ComparedMove; b: ComparedMove; studentColor: 'white' | 'black' | null }): GroundedAnswer | null {
  const score = (m: ComparedMove): number | null =>
    typeof m.mateIn === 'number' ? (m.mateIn > 0 ? 100000 - m.mateIn : -100000 - m.mateIn) : m.evalCp;
  const sa = score(opts.a); const sb = score(opts.b);
  if (sa === null || sb === null) return null;
  const [better, worse] = sa >= sb ? [opts.a, opts.b] : [opts.b, opts.a];
  const gap = Math.abs(sa - sb);
  const mover: 'white' | 'black' = opts.fen.split(' ')[1] === 'b' ? 'black' : 'white';
  const refutation = (m: ComparedMove): string | null => {
    try {
      const c = new Chess(opts.fen);
      c.move(m.san);
      const u = m.lineUci[0];
      if (!u) return null;
      const reply = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!reply) return null;
      if (c.isCheckmate()) return `${unmarked(reply.san)} is mate`;
      // In piece words, with no SAN: the capture said once (David 2026-10-30).
      if (reply.captured) return captureInWords({ piece: reply.piece, captured: reply.captured, square: reply.to }, 'they');
      return reply.san;
    } catch { return null; }
  };
  if (gap <= 30) {
    const after = evalPhrase(better.evalCp, better.mateIn, mover, opts.studentColor);
    return {
      facts: `${opts.a.san} and ${opts.b.san} come to about the same${after ? ` — ${after} either way` : ''}.`,
      bestMoveSan: better.san, bestMoveFromTo: null, sources: ['engine:stockfish', 'board:chess.js'],
    };
  }
  const why = refutation(worse);
  const parts = [`${better.san} is better.`];
  // THE MECHANISM (David 2026-10-05: "Why was the knight to one square better
  // than the other when they both checked the king???") — one piece hitting
  // two things, against a move that hits one. Read off the board.
  const how = mechanismContrast(opts.fen, better.san, worse.san);
  if (how) parts.push(how);
  else {
    // The worse move's own story along its line — a check the king walks out of.
    const missed = moveMissed(opts.fen, worse.san, worse.lineUci);
    if (missed && /checks, but the king steps/.test(missed.text)) parts.push(missed.text);
  }
  // The line is the reason; the decimal is not (pass 3: "about 5.0 points
  // worse" after the line already showed the queen falling).
  parts.push(why
    ? `${worse.san}? Then ${why}.`
    : `${worse.san} is ${gap >= 250 ? 'much' : 'a little'} worse.`);
  let fromTo: { from: string; to: string } | null = null;
  try { const mv = new Chess(opts.fen).move(better.san); fromTo = { from: mv.from, to: mv.to }; } catch { /* keep null */ }
  // BOTH LINES as arrows + Walk buttons (David: "arrows only" to compare;
  // "button tap to play out any lines the user wants").
  const lineOf = (m: ComparedMove): import('../types').WalkableLine | null => {
    try {
      const c = new Chess(opts.fen);
      const first = c.move(m.san);
      if (!first) return null;
      return walkableLine(opts.fen, [first.san, ...pvSans(c.fen(), m.lineUci, 4)], first.san);
    } catch { return null; }
  };
  const lines = [lineOf(better), lineOf(worse)].filter((l): l is import('../types').WalkableLine => l !== null);
  return { facts: parts.join(' '), bestMoveSan: better.san, bestMoveFromTo: fromTo, sources: ['engine:stockfish', 'board:chess.js'], ...(lines.length > 0 ? { lines } : {}) };
}

/**
 * assembleCaptureOnAnswer — "can they take on c5?" / "can I take on e5?"
 * (question walk 2026-09-27: the flat refusal "I can't verify that" while the
 * app computes exactly this for every hanging-piece read). Lists the side's
 * legal captures on the square — asked hypothetically, so the turn is flipped
 * when it is not theirs — and says whether the exchange wins material, from the
 * same pin-aware SEE as the hanging read. All computed (G0).
 */
export function assembleCaptureOnAnswer(opts: { fen: string; square: string; capturer: 'student' | 'opponent'; studentColor: 'white' | 'black' }): GroundedAnswer | null {
  const me: 'w' | 'b' = opts.studentColor === 'white' ? 'w' : 'b';
  const side: 'w' | 'b' = opts.capturer === 'student' ? me : (me === 'w' ? 'b' : 'w');
  const sq = opts.square as Square;
  let board: Chess;
  try {
    const parts = opts.fen.split(' ');
    parts[1] = side; parts[3] = '-';
    board = new Chess(parts.join(' '));
  } catch { return null; }
  const target = board.get(sq);
  const who = opts.capturer === 'student' ? 'you' : 'they';
  const Who = cap(who);
  if (!target || target.color === side) {
    return { facts: `There's nothing of ${opts.capturer === 'student' ? 'theirs' : 'yours'} on ${sq} to take.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  const captures = board.moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (captures.length === 0) {
    return { facts: `No — nothing of ${opts.capturer === 'student' ? 'yours' : 'theirs'} can take on ${sq} right now.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  let read: number | null = 0;
  try { read = captureRead(opts.fen, sq, side); } catch { read = 0; }
  const gain = read ?? 0;
  const sans = orList(captures.map((m) => m.san));
  const victim = `${opts.capturer === 'student' ? 'their' : 'your'} ${REVIEW_PIECE_NAME[target.type] ?? 'piece'} on ${sq}`;
  const notTheirTurn = new Chess(opts.fen).turn() !== side;
  // The SAN says the capture once ("Rxc5 wins your pawn on c5" and "can take
  // with Rxc5" each said it twice, David 2026-10-30): after it, what it nets.
  const nets = afterCaptureSan({ kind: 'nets', captured: target.type, free: false, gave: null }, 'verb');
  const facts = gain > 0
    ? `Yes — ${sans} ${nets}, about ${gain} point${gain === 1 ? '' : 's'}${notTheirTurn && opts.capturer === 'opponent' ? ' if you leave it' : ''}.`
    : read === null
      ? `${Who} can play ${sans} — with a check on the board, what it wins is decided after the check is answered.`
      : `${Who} can play ${sans}, but it doesn't win anything — ${victim} is defended well enough.`;
  const first = captures[0];
  return { facts, bestMoveSan: null, bestMoveFromTo: gain > 0 ? { from: first.from, to: first.to } : null, sources: ['board:chess.js'] };
}

/**
 * assemblePawnStrengthAnswer — "is my d-pawn strong?" (question walk
 * 2026-09-27: answered with the best move). Reads the pawn itself off the
 * board: passed or not, protected by a pawn, blockaded, squares to queening,
 * and whether it can be won right now. Every clause is a chess.js fact (G0).
 */
export function assemblePawnStrengthAnswer(opts: { fen: string; file: string; studentColor: 'white' | 'black' }): GroundedAnswer | null {
  let board: Chess;
  try { board = new Chess(opts.fen); } catch { return null; }
  const me: 'w' | 'b' = opts.studentColor === 'white' ? 'w' : 'b';
  const dir = me === 'w' ? 1 : -1;
  const f = opts.file.toLowerCase();
  const fileIdx = f.charCodeAt(0) - 97;
  if (fileIdx < 0 || fileIdx > 7) return null;
  const mine: Square[] = [];
  for (let r = 1; r <= 8; r += 1) {
    const sq = `${f}${r}` as Square;
    const p = board.get(sq);
    if (p && p.type === 'p' && p.color === me) mine.push(sq);
  }
  if (mine.length === 0) {
    return { facts: `You don't have a pawn on the ${f}-file.`, bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
  }
  // The most advanced one is the one people ask about.
  const sq = mine.sort((a, b) => (Number(b[1]) - Number(a[1])) * dir)[0];
  const rank = Number(sq[1]);
  const toGo = me === 'w' ? 8 - rank : rank - 1;
  const passed = findPassedPawns(opts.fen, me).includes(sq);
  const protectedBy: string[] = [];
  for (const df of [-1, 1]) {
    const pf = fileIdx + df; const pr = rank - dir;
    if (pf < 0 || pf > 7 || pr < 1 || pr > 8) continue;
    const s = `${String.fromCharCode(97 + pf)}${pr}` as Square;
    const p = board.get(s);
    if (p && p.type === 'p' && p.color === me) protectedBy.push(s);
  }
  const frontRank = rank + dir;
  const front = frontRank >= 1 && frontRank <= 8 ? board.get(`${f}${frontRank}` as Square) : undefined;
  const blockader = front && front.color !== me ? `${REVIEW_PIECE_NAME[front.type] ?? 'piece'} on ${f}${frontRank}` : null;
  // Through the safety door: "strong" needs a standing zero, never a check
  // that stops the capture for one move.
  let loseable: number | null = 0;
  try { loseable = captureRead(opts.fen, sq, me === 'w' ? 'b' : 'w'); } catch { loseable = 0; }
  const parts: string[] = [];
  const squares = `${toGo} square${toGo === 1 ? '' : 's'} from queening`;
  const strong = passed && !blockader && loseable === 0 && (protectedBy.length > 0 || toGo <= 3);
  if (passed) {
    // One answer to "strong?" and "weak?" alike: a healthy passer is named as
    // a strength, never a bare "Yes" that reads as agreeing it is weak
    // (question walk 2026-09-27: "Is my e6 pawn weak?" → "Yes — … passed").
    parts.push(`${strong ? "It's a strength — " : ''}your pawn on ${sq} is a passed pawn, ${squares}${blockader ? `, but their ${blockader} blocks it` : ', and nothing stands in front of it'}.`);
  } else {
    // "IS IT WEAK?" IS ABOUT HEALTH, NOT RUNNING (question walk 2026-09-27:
    // "Is my d4 pawn weak?" was answered "it isn't passed"). The structural
    // reads — isolated, doubled, backward — then the live count of who hits it.
    const enemy: 'w' | 'b' = me === 'w' ? 'b' : 'w';
    const adj = [fileIdx - 1, fileIdx + 1].filter((i) => i >= 0 && i <= 7).map((i) => String.fromCharCode(97 + i));
    const ownOn = (file: string): number[] => {
      const out: number[] = [];
      for (let r = 1; r <= 8; r += 1) { const p = board.get(`${file}${r}` as Square); if (p && p.type === 'p' && p.color === me) out.push(r); }
      return out;
    };
    const isolated = adj.every((a) => ownOn(a).length === 0);
    const doubled = mine.length > 1;
    const stop = frontRank >= 1 && frontRank <= 8 ? (`${f}${frontRank}` as Square) : null;
    const stopHitByPawn = !!stop && board.attackers(stop, enemy).some((x) => board.get(x)?.type === 'p');
    // Backward = every neighbour pawn is already PAST it, so none can come up
    // beside it; a neighbour level with it (d4 next to e4) is not that.
    const neighbourRanks = adj.flatMap((a) => ownOn(a));
    const allAhead = neighbourRanks.length > 0 && neighbourRanks.every((r) => (r - rank) * dir > 0);
    const backward = !isolated && protectedBy.length === 0 && allAhead && stopHitByPawn;
    const faults: string[] = [];
    if (isolated) faults.push(`isolated — no pawn on the ${adj.map((a) => `${a}-file`).join(' or ')} can ever defend it`);
    if (backward) faults.push(`backward — no pawn can come up to support it, and their pawn controls ${stop}`);
    if (doubled) faults.push(`doubled with your other ${f}-pawn`);
    parts.push(faults.length > 0
      ? `Yes — your pawn on ${sq} is ${andList(faults)}.`
      : `Not structurally — your pawn on ${sq} isn't isolated, doubled or backward.`);
    const name = (x: Square): string => `${REVIEW_PIECE_NAME[board.get(x)?.type ?? 'p'] ?? 'piece'} on ${x}`;
    const hitters = board.attackers(sq, enemy);
    const guards = board.attackers(sq, me);
    if (hitters.length > 0) {
      parts.push(`Right now it's attacked ${hitters.length === 1 ? 'once' : `${hitters.length} times`} (${andList(hitters.map(name))}) and defended ${guards.length === 0 ? 'by nothing' : guards.length === 1 ? 'once' : `${guards.length} times`}${guards.length > 0 ? ` (${andList(guards.map(name))})` : ''}.`);
    }
  }
  if (protectedBy.length > 0) parts.push(`It's protected by your pawn on ${andList(protectedBy)}.`);
  else if (passed) parts.push(`No pawn protects it, so it needs a piece behind it.`);
  // It can be won only once it is their move: on yours it is a warning, not a
  // loss (hand walk 2026-10-09: "right now it can be won" with White to move).
  if (loseable !== null && loseable > 0) {
    parts.push(board.turn() === me ? `Careful — if you leave it, they win it.` : `Careful — they can win it now.`);
  }
  return { facts: parts.join(' '), bestMoveSan: null, bestMoveFromTo: null, sources: ['board:chess.js'] };
}

/**
 * The soundness verdict on a sacrifice ALREADY PLAYED — "was b5 a sound
 * sacrifice?" (question walk 2026-09-27: the played-move lane graded it as a
 * move choice and never answered "sound?"). The same bands as the candidate
 * lane, judged by the eval after it, mover POV. Null when the move gave nothing.
 */
export function playedSacrificeVerdict(fenBefore: string, san: string, evalAfterMoverCp: number | null, cpLoss: number | null): string | null {
  // A GAMBIT PAWN counts here: the student called it a sacrifice, and the
  // board confirms the pawn is on offer. (The candidate lane keeps 2 so an
  // ordinary pawn push is never announced as a sacrifice unprompted.)
  const offer = sacrificeOffer(fenBefore, san, 1);
  if (offer === null || evalAfterMoverCp === null) return null;
  const give = offer.give;
  // Judged by what the sacrifice COST against best play, not by the eval
  // alone: an opening that is already a touch worse for you does not make the
  // engine's own top move "speculative" (it said both, in one answer).
  const cost = cpLoss ?? Math.max(0, -evalAfterMoverCp);
  if (cost <= 30 || evalAfterMoverCp >= -30) return `${san} was a sound sacrifice — you gave ${give} and the position held up.`;
  if (cost <= 150) return `${san} was speculative — you gave ${give}, and the compensation doesn't quite cover it.`;
  return `${san} was unsound — you gave ${give} for too little.`;
}

/** The run of captures the game's last move ended (square, points, what the
 *  capturer netted on that square), or null when the last move took nothing. */
export function lastCaptureOf(history: readonly string[] | undefined): PrevCaptureContext | null {
  if (!history || history.length === 0) return null;
  const run = captureRunOfMoves(null, history);
  return run?.square ? run : null;
}

/** WHERE THE GAME LEFT THE LINE THE STUDENT ASKED FOR — the one path Learn's
 *  opening lane and Play's plan tracker both read (David 2026-11-21). It owns
 *  the asked line (the exact PGN the student launched, else the named
 *  opening's canonical entry) and the departure computer; the surface only
 *  says it.
 *
 *  🔒 IT SPEAKS ONLY WHEN LEAVING THE LINE HURT (David 2026-11-21: "It should
 *  only speak if it hurts the user. Like staying on book was better
 *  because…"): the student's own move left it, the move cost at least a
 *  mistake (`MISTAKE_CP`, the surface's one price — REQUIRED, null when the
 *  move is not priced, and then nothing is said), and the board shows what the
 *  line's move does that theirs does not (`bookMoveWhy`; never bare, the
 *  opening-slip rule). The opponent leaving the line costs the student
 *  nothing, so it is never said. Null otherwise. */
export function askedLineLeft(
  asked: { name: string; pgn?: string | null },
  played: readonly string[],
  studentColor: 'w' | 'b',
  sinceIndex: number,
  costCp: number | null,
): { text: string; squares: string[]; departure: AskedLineDeparture; canonicalName: string } | null {
  if (costCp === null || costCp < MISTAKE_CP) return null;
  const pgn = asked.pgn?.trim();
  const entry = pgn ? null : resolveOpeningEntry(asked.name);
  const line = pgn ? pgn.split(/\s+/).filter(Boolean) : entry?.moves ?? [];
  if (line.length === 0) return null;
  const departure = askedLineDeparture(played, line, studentColor, sinceIndex);
  if (!departure || departure.seat !== 'student') return null;
  let fen: string;
  try { const c = new Chess(); for (const san of played.slice(0, departure.ply)) c.move(san); fen = c.fen(); } catch { return null; }
  const why = bookMoveWhy(fen, departure.book, departure.played, studentColor);
  if (!why?.job) return null;
  const canonicalName = entry?.canonicalName ?? asked.name;
  const text = renderAskedLineLeft({ name: spokenOpeningLabel(canonicalName), book: departure.book, job: why.job, left: why.left ?? null, moveNumber: departure.moveNumber, ply: departure.ply });
  return { text, squares: [...why.squares], departure, canonicalName };
}
