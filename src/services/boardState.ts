// boardState — two facts about the BOARD that decide whether a claim may be said
// at all, on every coach surface (David 2026-09-25: "Root cause fixes this time").
//
// Hand walks found the same two failures on Learn, then again on review, because
// each surface had grown its own guard: Learn filtered in its page code, review
// had nothing. The rules are properties of the position, not of a surface, so
// they live here and BOTH doors read them — `coachDecider.decide()` (review,
// positionFacts and everything built on it) and Learn's alert lanes.
//
//  1. IN FLUX — a capture just landed and the side to move can take back without
//     losing. A STANDING claim describes a board that will not exist next move:
//     "You're a piece up" after …Bxf3 with Bxf3 coming, "Newly undefended: your
//     bishop on c4" before …dxc4, "their rook on d8 is doing the most work".
//  2. MATE ON THE BOARD — the side to move has a forced mate. Everything else is
//     noise beside it: "convert your extra material" with mate in two, "your
//     bishop on f4 is loose" beside a mate in one.
import { Chess } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { isMateEval } from './engineConstants';
import { FACT_LAYER, type FactKind } from './reviewFacetRank';

export interface BoardState {
  /** A capture just landed on this square and the side to move can take back
   *  without losing material; null otherwise. */
  inFlux: string | null;
  /** A forced mate is on the board for either side (engine mate score), or
   *  the side to move has a mate in one. */
  mateOnBoard: boolean;
}

export const CALM_BOARD: BoardState = { inFlux: null, mateOnBoard: false };

/** The square a capture `san` from `fenBefore` landed on, when the reply can
 *  take back on it without losing; null otherwise. */
export function inFluxAfter(fenBefore: string, san: string): string | null {
  try {
    const c = new Chess(fenBefore);
    const m = c.move(san);
    if (!m.captured) return null;
    const retake = c.moves({ verbose: true }).some((r) => r.to === m.to && r.captured);
    if (!retake) return null;
    return legalSeeGainFor(c.fen(), m.to, c.turn()) >= 0 ? m.to : null;
  } catch { return null; }
}

/** The mating move for the side to move, if one mates at once — read off
 *  the board, no engine. */
export function mateInOneMoveOnBoard(fen: string): string | null {
  try {
    const c = new Chess(fen);
    return c.moves({ verbose: true }).find((m) => m.san.endsWith('#'))?.san ?? null;
  } catch { return null; }
}

/** A mate in one for the side to move — read off the board, no engine. */
export function mateInOneOnBoard(fen: string): boolean {
  return mateInOneMoveOnBoard(fen) !== null;
}

/** The board state after `san` was played from `fenBefore`. `evalWhitePov` is
 *  the engine's number for the position after (a mate sentinel when forced);
 *  pass null when there is none and the board alone decides. */
export function boardStateAfter(fenBefore: string, san: string, fenAfter: string, evalWhitePov: number | null): BoardState {
  // A forced mate for EITHER side: the side not to move with an unstoppable
  // mate is just as decided ("You're a piece up — trade pieces" after Bf4+
  // with mate coming, review tape 2026-09-25).
  return { ...boardStateAt(fenAfter, evalWhitePov), inFlux: inFluxAfter(fenBefore, san) };
}

/** The board state of `fen` with no move that produced it (nothing in flux):
 *  the ONE mate trigger — a forced mate for either side by the engine's
 *  number, or a mate in one for the side to move off the board. */
export function boardStateAt(fen: string, evalWhitePov: number | null): BoardState {
  const engineMate = evalWhitePov !== null && isMateEval(evalWhitePov);
  return { inFlux: null, mateOnBoard: engineMate || mateInOneOnBoard(fen) };
}

/** Kinds that state a STANDING fact — material, structure, a piece's standing,
 *  a plan. True of the board as it stands, so false of a board in flux. */
const STANDING: ReadonlySet<FactKind> = new Set<FactKind>([
  'loose', 'count', 'technique', 'stock', 'verdict', 'eval', 'status', 'convert',
  'opp-target', 'worst', 'badbishop', 'complex', 'structure', 'passer', 'minority',
  'rook7', 'plan-now', 'plan-worst-piece', 'plan-race', 'plan-middlegame', 'plan-line',
  'structure-plan', 'student-leans', 'opponent-leans', 'latent-danger', 'latent-chance',
  // Opposite-coloured bishops: a standing reading of the board.
  'opposite-bishops',
  // Who is better and what pays for the material: standing, like the eval.
  'compensation', 'plan-steps',
  // The behaviours under their own kinds, standing as the behaviour lane was.
  'space', 'wishlist',
  'opp-dev', 'king', 'endgame',
  // Castling by hand under its own teaching-move kind: a plan, standing.
  'castling',
]);

/** A defence or a principle is never the mate's story, whatever squares it
 *  shares with the line: beside a forced mate the defence is moot ("move the
 *  queen away from their queen on d8" beside "you have mate in one",
 *  Gotham–Jelena baseline 2026-11-18). */
const NOT_THE_MATES_STORY: ReadonlySet<FactKind> = new Set<FactKind>(['must-defend', 'fundamental', 'defence-idea']);

/** Beside a mate, what may still speak: the mate itself and the verdict on the
 *  move that allowed or found it (and, through `boardVeto`'s `mateSquares`, a
 *  teaching fact about the mate's own squares). */
const BESIDE_MATE: ReadonlySet<FactKind> = new Set<FactKind>([
  'tactic', 'forced', 'move', 'quality', 'praise', 'key-moment', 'deliberation', 'concept',
  'refuted', 'sac', 'sac-why',
  // Refutations under their own teaching-move kinds.
  'common-wrong', 'trap-ahead',
]);

/** What may still be said ABOUT the square in flux: the verdict on the move
 *  that captured, and the exchange itself. Everything else about that piece —
 *  what it pins, eyes, threatens — describes a piece about to be taken
 *  ("their queen on e1 pins your bishop" one move before Rxe1). */
const ABOUT_THE_FLUX_SQUARE: ReadonlySet<FactKind> = new Set<FactKind>([
  'quality', 'praise', 'move', 'forced', 'refuted', 'deliberation', 'key-moment',
  'method', 'opp-think', 'forcing-scan', 'sac', 'sac-why', 'timing', 'trade',
  // A comparison of moves ("Rxf5 or Bxf5 — both keep the win"): about the
  // move chosen, true whatever the square does next (danya b3, OE2pJpVVzYw#106).
  'contrast',
  // The priority before the move, said as a method until it had its own kind
  // (WO-STORY-MATRIX-01 P1-4): the same board answer.
  'priority',
  // The principle the move just played follows — about the MOVE, like its
  // verdict ("d4 opens up the center" stays true after …exd4).
  'rule',
  // The move's own job ("it takes your pawn on d5, and you can take back",
  // "it takes on f7 and hits your queen and rook") — the exchange said as it
  // happens, true of the move whatever comes next.
  'move-job',
  // The teaching moves' own kinds, about the move like the kinds they came
  // from: refutations, the move order, a rule's exception.
  'common-wrong', 'trap-ahead', 'move-order', 'rule-exception', 'false-alarm', 'push-or-hold',
  // The pawn break is said about the trade it offers: "if they take, it
  // opens …" — true of the move whatever the square does next.
  'pawn-break',
]);

type BoardVeto = 'in-flux' | 'beside-mate';

/** The kinds that speak beside a mate in their own right — the mate's facts. */
export function isMateKind(kind: FactKind): boolean {
  return BESIDE_MATE.has(kind);
}

/** Why the board forbids this claim here, or null when it may be said. A fact
 *  of unknown kind is never vetoed — silence must never be a guess. `squares`
 *  are the ones the fact is about, coupled at emission (never scraped). */
export function boardVeto(
  kind: FactKind | null,
  state: BoardState,
  squares?: readonly string[],
  /** The squares the mate's own facts name (the move, the mating square). A
   *  fact that teaches about the move on those squares is part of the mate's
   *  story — "Kb3 threatens mate on c1, and whatever stops it leaves a piece
   *  loose" — and speaks beside it (Saavedra review 2026-11-18). A standing
   *  fact never does: it describes the board the mate makes moot. Callers pass
   *  it only for teaching facts. */
  mateSquares?: ReadonlySet<string>,
): BoardVeto | null {
  if (kind === null) return null;
  if (state.mateOnBoard && !BESIDE_MATE.has(kind)) {
    const aboutMate = !STANDING.has(kind) && !NOT_THE_MATES_STORY.has(kind) && !!mateSquares && !!squares?.some((s) => mateSquares.has(s));
    if (!aboutMate) return 'beside-mate';
  }
  if (state.inFlux && STANDING.has(kind)) return 'in-flux';
  if (state.inFlux && squares?.includes(state.inFlux) && !ABOUT_THE_FLUX_SQUARE.has(kind)) return 'in-flux';
  return null;
}

/** Every kind is either standing or not, and either allowed beside a mate or not
 *  — asserted in tests over `FACT_LAYER`'s keys, so a new kind is decided. */
export const ALL_FACT_KINDS = Object.keys(FACT_LAYER) as FactKind[];
