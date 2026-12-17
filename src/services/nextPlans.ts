// nextPlans — the FORWARD-PLAN computer, as a LEAF (2026-09-19).
//
// `deriveNextPlans` (every plan the structure earns, each with its HOW) and
// the worst-placed-piece finder lived in reviewTeachingPoints, which imports
// from groundedAnswer — so the CHAT plan lane in groundedAnswer could not reach
// the one computer that already knew the method, and answered "what's my plan"
// with levers alone ("break with d4 or f4; put a rook on the e-file") while
// review, one import away, said "the plan from here is to win their weak pawn
// on d5. Here's how: …" (PLAN §C 17, #64). Capability parity: one computer,
// both surfaces. Nothing here imports a surface module; keep it that way.
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { reachWords } from '../utils/reachWords';
import { isUndevelopedInOpening } from '../utils/undeveloped';
import { outsidePasserDecoy } from './endgamePawnReads';
import { Chess, type Color, type Square, type PieceSymbol } from 'chess.js';
import { describeStructure } from './boardStructure';
import { computePieceRoute, computeSliderRoute } from './forwardTeaching';
import { isOutpost } from './outpost';
import { routeVia } from '../utils/routeWords';
import { findPieceQuality, legalSeeGainFor, pieceScope } from './positionReadingService';
import { enemyKingStuckInCenter } from './reviewSacrifice';
import { openSentence } from '../utils/openSentence';
import { withMover } from '../utils/sideToMove';
import { detectPlanRace, kingCatchesPasser, planRaceClause, pushesToPromote, stepsToPromote } from './planRace';
import { countWord, andList } from '../utils/andList';
import { absolutePinRay } from './pinGeometry';

export const PIECE_NOUN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

interface Cell { type: string; color: Color; square: string; }

export function cells(chess: Chess): Cell[] {
  const out: Cell[] = [];
  for (const row of chess.board()) for (const c of row) if (c) out.push({ type: c.type, color: c.color, square: c.square });
  return out;
}

/**
 * Does EITHER side have a checkmate in one from this board? The side to move
 * is read off the real position; the other side off a null-move flip (which
 * can be illegal when that side is already in check — then only the real side
 * is judged). Board-true, chess.js only.
 */
function isLightSquare(sq: string): boolean {
  return (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0;
}

/** A minor or bigger that the other side wins at least two pawns' worth of
 *  by SEE. Only ATTACKED pieces reach the (costly) SEE — the full-board
 *  `findHangingBySee` sweep was ~15 ms a ply, a second across a review. */
export function pieceEnPrise(chess: Chess, fen: string): boolean {
  for (const row of chess.board()) {
    for (const c of row) {
      if (!c || c.type === 'p' || c.type === 'k') continue;
      const enemy: Color = c.color === 'w' ? 'b' : 'w';
      if (!chess.isAttacked(c.square, enemy)) continue;
      if (legalSeeGainFor(fen, c.square, enemy) >= 2) return true;
    }
  }
  return false;
}

export function mateInOneExists(chess: Chess): boolean {
  const probes: Chess[] = [chess];
  try {
    const parts = chess.fen().split(' ');
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-';
    probes.push(new Chess(parts.join(' ')));
  } catch { /* the flipped board is illegal — judge the real one only */ }
  for (const p of probes) {
    try {
      for (const m of p.moves()) {
        const after = new Chess(p.fen());
        after.move(m);
        if (after.isCheckmate()) return true;
      }
    } catch { /* an unreadable probe proves nothing */ }
  }
  return false;
}

/** WHY the worst piece is the worst — the board's own reason, one per kind. */
export type WorstKind = 'stuck' | 'rim-knight' | 'bad-bishop' | 'no-file-rook';

export interface WorstPiece {
  sq: Square;
  type: 'n' | 'b' | 'r';
  /** The squares it can go to (`mobilityMap`) — the number every reader says. */
  m: number;
  kind: WorstKind;
  /** 'no-file-rook': the open file it wants, and the square on it one move
   *  away when it has one. */
  file?: string;
  reach?: Square | null;
}

/**
 * THE ONE WORST PIECE (David 2026-09-15 → WO-DEPTH-01, 2026-11-08). Every
 * surface that names "your worst piece" reads this, so one board can never name
 * two. Five readers each had their own pick — this finder (the least mobile
 * piece, at most one square), `pieceWish` (the board's 'bad' read first: the
 * rim knight, the hemmed-in bishop), `planChoice` (a rook with no open file),
 * the principle detectors (the least mobile of the three, at most two) and
 * Review's ablation (the least mobile minor, at most three): on David's first
 * 120 games two of them disagreed on most boards where both spoke.
 *
 * The piece: of the pieces that pass the gates, the least mobile of those the
 * board calls poor — stuck (one square or none), on the rim, or hemmed in
 * behind its own pawns — the board's 'bad' read winning a tie. With none, once
 * a file is open and no rook or queen of yours stands on it, the rook that
 * reaches it (David 2026-10-15: "improve the rook by placing it on open file").
 * The gates: not while in check, never an undeveloped piece, a rook on its own
 * back rank, a piece under attack, a pinned one, a minor on an outpost, or a
 * guard of a piece they attack — each of those has a job, or its own lesson.
 */
export function findWorstPlacedPiece(
  chess: Chess,
  studentColorWB: Color,
): WorstPiece | null {
  // While a king is in check the plan IS the check; nothing gets repositioned.
  if (chess.isCheck()) return null;
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  const fen = chess.fen();
  const mob = mobilityMap(chess, studentColorWB); // ONE moves() enumeration
  const all = cells(chess);
  const bad = new Map(findPieceQuality(fen)
    .filter((n) => n.color === studentColorWB && n.quality === 'bad')
    .map((n) => [n.square, n.kind === 'rim-knight' ? 'rim-knight' as const : 'bad-bishop' as const]));
  // A GUARD IS NOT IDLE (Learn walk 2026-10-02, ply 56: "the knight on h6 is
  // doing nothing" while it was the only thing guarding the queen on g4 that
  // they were about to take): a piece without which a piece they attack would
  // be guarded no more often than it is hit.
  const guards = new Set<string>();
  for (const c of all) {
    if (c.color !== studentColorWB || c.type === 'k') continue;
    try {
      const hit = chess.attackers(c.square as Square, enemy).length;
      if (hit === 0) continue;
      const guarded = chess.attackers(c.square as Square, studentColorWB);
      if (guarded.length <= hit) for (const g of guarded) guards.add(g);
    } catch { /* an unreadable square proves nothing */ }
  }
  let worst: WorstPiece | null = null;
  for (const c of all) {
    if (c.color !== studentColorWB) continue;
    if (c.type !== 'n' && c.type !== 'b' && c.type !== 'r') continue;
    // An UNDEVELOPED piece is not misplaced — its lesson is development, with
    // its own clause (walk 5: "rescue your worst piece, the bishop on c8" at
    // move 10 of a Najdorf, spoken on the OPPONENT's ply).
    if (isUndevelopedInOpening(fen, studentColorWB, c.type, c.square)) continue;
    // A ROOK ON ITS OWN BACK RANK is where rooks live until a file opens —
    // its low mobility is the closed centre, not a bad square (walk 6, R10).
    if (c.type === 'r' && c.square[1] === (studentColorWB === 'w' ? '1' : '8')) continue;
    // A piece UNDER ATTACK needs saving, not rerouting.
    try { if (chess.attackers(c.square as Square, enemy).length > 0) continue; } catch { /* keep the candidate */ }
    // A minor on a real OUTPOST is doing a job.
    if ((c.type === 'n' || c.type === 'b') && isOutpost(chess, c.square, studentColorWB, true)) continue;
    // A PINNED piece is immobile because of the pin; the lesson is the pin.
    if (isPinnedPiece(chess, c.square as Square, studentColorWB)) continue;
    if (guards.has(c.square)) continue;
    const m = mob.get(c.square) ?? 0;
    const poor = bad.get(c.square as Square) ?? (m <= 1 ? 'stuck' as const : null);
    if (!poor) continue;
    const better = !worst || m < worst.m || (m === worst.m && poor !== 'stuck' && worst.kind === 'stuck');
    if (better) worst = { sq: c.square as Square, type: c.type, m, kind: poor };
  }
  if (worst) return worst;
  // A ROOK WITH NO FILE: an open file no rook or queen of yours stands on. The
  // rook that reaches it in one move is the one; none reaches → the first.
  // A rook already on an open or half-open file has its job (decision
  // baseline 2026-11-08: "find a better square for your rook on d8" beside
  // "your rook on d8 is your best-placed piece — it has the half-open d-file").
  const struct = describeStructure(fen);
  const file = struct?.pawns.openFiles.find((f) => !all.some((c) => c.color === studentColorWB && (c.type === 'r' || c.type === 'q') && c.square[0] === f));
  if (!file || !struct) return null;
  const working = new Set([...struct.pawns.openFiles, ...struct.pawns.halfOpenFiles[studentColorWB]]);
  const idle = (sq: string): boolean => !working.has(sq[0]);
  const asMe = withMover(fen, studentColorWB);
  let reach: { from: string; to: string } | undefined;
  try { reach = asMe ? new Chess(asMe).moves({ verbose: true }).find((m) => m.piece === 'r' && m.to[0] === file && m.from[0] !== file && !m.captured && idle(m.from)) : undefined; } catch { reach = undefined; }
  const rookSq = reach?.from ?? all.find((c) => c.color === studentColorWB && c.type === 'r' && idle(c.square))?.square;
  if (!rookSq) return null;
  return { sq: rookSq as Square, type: 'r', m: mob.get(rookSq) ?? 0, kind: 'no-file-rook', file, reach: (reach?.to as Square | undefined) ?? null };
}

/** The reason a worst piece is the worst, as a predicate after "the knight on
 *  a5" — the one wording every reader says it with. */
export function worstReason(w: Pick<WorstPiece, 'kind' | 'm' | 'file'>): string {
  switch (w.kind) {
    case 'rim-knight': return 'is stuck on the rim';
    case 'bad-bishop': return 'is hemmed in behind its own pawns';
    // The file IS open — the rook is not on it (speedrun 4T9: "your rook on a8,
    // with no open file yet. So the plan: put a rook on the open c-file").
    case 'no-file-rook': return w.file ? `is still off the open ${w.file}-file` : 'is still off the open file';
    default: return reachWords(w.m);
  }
}

/** WHERE THE WORST PIECE GOES — the one route reader (WO-DEPTH-01). A knight to
 *  its outpost (`computePieceRoute`), a bishop to a long diagonal or a rook to a
 *  file (`computeSliderRoute`), with what the square gives it. Null: no road,
 *  and then no plan — "a better square" teaches nothing. */
export function worstPieceRoute(fen: string, sq: Square): { target: Square; route: Square[]; via: Square[]; aim: string } | null {
  const k = computePieceRoute(fen, sq);
  if (k && k.route.length) {
    const back = k.backedBy ? `, and the ${k.backedBy[0]}-pawn backs it up` : '';
    return { target: k.target, route: k.route, via: k.route.slice(0, -1), aim: `an outpost no pawn can chase it from${back}` };
  }
  const s = computeSliderRoute(fen, sq);
  if (s && s.route.length) {
    const aim = s.piece === 'b'
      ? `where it sweeps a long diagonal instead of ${s.scopeNow} square${s.scopeNow === 1 ? '' : 's'}`
      : `on the ${s.target[0]}-file, with no pawn of its own in the way`;
    return { target: s.target, route: s.route, via: s.route.slice(0, -1), aim };
  }
  return null;
}

/** THE WORST PIECE, as a note — the one answer to "which of your pieces is
 *  worst" (census 8, OS-11 duplicate map: `strongestWeakestPiece` had its own
 *  scope-only answer that named undeveloped pieces and back-rank rooks). */
/** THE WORST PIECE — one owner (census 8). The misplaced piece the reroute
 *  plan names (`findWorstPlacedPiece`, `misplaced: true`) when there is one;
 *  otherwise the least active piece by the squares it covers, so a student who
 *  ASKS always gets an answer (the scope-only reading it replaced answered on
 *  every board — "what is my worst piece?" at move 8 went silent without it).
 *  `scope` is always the squares covered, the number the answer says. */
export function worstPieceNote(fen: string, color: Color): { square: Square; piece: PieceSymbol; scope: number; misplaced: boolean; reason: string; kind: WorstKind | null } | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const w = findWorstPlacedPiece(chess, color);
  if (w) return { square: w.sq, piece: w.type, scope: pieceScope(chess, w.sq), misplaced: true, reason: worstReason(w), kind: w.kind };
  let least: { square: Square; piece: PieceSymbol; scope: number; misplaced: boolean; reason: string; kind: WorstKind | null } | null = null;
  for (const c of cells(chess)) {
    if (c.color !== color || c.type === 'p' || c.type === 'k') continue;
    const scope = pieceScope(chess, c.square as Square);
    if (!least || scope < least.scope) least = { square: c.square as Square, piece: c.type as PieceSymbol, scope, misplaced: false, reason: `covers only ${scope} square${scope === 1 ? '' : 's'}`, kind: null };
  }
  return least;
}

/** Is the `color` piece on `sq` absolutely pinned to its own king — THE LEGAL
 *  PIN, read off `pinGeometry.absolutePinRay` (WO-STORY-MATRIX-01 P1-7,
 *  2026-10-30). This file walked its own copy of that ray; `kingSafety` walked
 *  a third, which read a piece standing beyond a checking slider as pinned. */
export function isPinnedPiece(chess: Chess, sq: Square, color: Color): boolean {
  try {
    return chess.get(sq)?.color === color && absolutePinRay(chess, sq) !== null;
  } catch { return false; }
}

/**
 * "THE PLANS FROM HERE" — the FORWARD plans the student should pursue, each with
 * the concrete HOW (David 2026-07-20: "add in more future plans … and exactly HOW
 * to do those plans"). A great review doesn't only describe the board and name a
 * plan — it spells out the method: which squares, which pieces, which breaks.
 * Board-derived (G0), in Danya priority order; returns EVERY plan that genuinely
 * applies (not just the top one), so the student hears the full agenda. Empty when
 * nothing concrete stands out.
 */
interface NextPlanOpts {
  studentPovCp?: number | null;
  /** REQUIRED: may a plan name the student's next move — the first square of
   *  a route? Learn's live board holds it (LEARN NAMES NO MOVE UNASKED; Black
   *  walk 2026-10-19: "walk it to c3, by way of d2"); Review and chat name it. */
  namesStudentMoves: boolean;
}

export function deriveNextPlans(
  fen: string,
  studentColorWB: Color,
  opts: NextPlanOpts,
): string[] {
  return deriveNextPlanFacts(fen, studentColorWB, opts).map((p) => p.text);
}

/** The plan kinds `deriveNextPlanFacts` emits — one per numbered branch. */
export type PlanKind = 'king-attack' | 'passer' | 'weak-pawn' | 'open-file' | 'outpost' | 'worst-piece' | 'convert' | 'bishop-pair' | 'pawn-colour';

/** THE ONE CLAIM OF A PLAN `deriveNextPlanFacts` makes: its kind and the
 *  file it works on (a passer is one plan however the pawn moves — exf4
 *  changes its file). Every computer that says one of these plans claims it
 *  here, so the board's plan (`planOfTheBoard`) and the structure plan
 *  (`boardPlanFacts`) saying the same plan fold into one (the miracle board:
 *  "The plan from here is to win their weak pawn on b5. Here's how: …" said
 *  twice in one read). */
export function nextPlanClaim(f: { kind: string; file?: string | null; squares: readonly string[] }): string {
  return f.kind === 'passer' ? 'plan:passer' : `plan:${f.kind}:${f.file ?? f.squares[0]?.[0] ?? ''}`;
}

/** A plan with the board objects it is about, so a later move can be checked
 *  against them (`planStopped`) — never read back out of the sentence. */
export interface PlanFact {
  kind: PlanKind;
  text: string;
  /** The squares the plan is built on: the king it hunts, the pawn it pushes,
   *  the pawn it besieges and its blockade square, the outpost, the piece. */
  squares: string[];
  /** The file, for the file plans (the open file, the king-attack file). */
  file: string | null;
  /** One stable id per plan on this board: kind + anchor. */
  id: string;
  /** The goal alone, to follow "the plan is to …" ("seize the open c-file"). */
  goal: string;
  /** The same goal as a gerund, to follow "before …" ("seizing the open c-file"). */
  goalIng: string;
}

export function deriveNextPlanFacts(
  fen: string,
  studentColorWB: Color,
  // The engine's student-POV eval at this position, when the caller has one.
  // The material plan reads the COUNT; the count lies while the material is
  // on its way back (walk 2026-09-23: after Bxf7+ Kxf7 the review said "convert
  // your extra material" at +0.5 for the other side — Ng5+ was about to win the
  // bishop back). With an eval in hand, "extra" must also be an edge.
  opts: NextPlanOpts,
): PlanFact[] {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return []; }
  // A MATE ON THE BOARD OUTRANKS EVERY PLAN (WO-STANDARD-01 D-15, prod tape
  // 2026-09-22: with Qxf7# available the coach said "win their weak pawn on
  // h7 — plant your knight on h6"). Rank: mate threat > material > plan. When
  // either side has a mate in one from this position, there IS no plan to
  // state — the mate is the whole story, and the tactic facets already name
  // it. Computed here, in the plan computer, so no surface can rank around it.
  if (mateInOneExists(chess)) return [];
  // …and the same ranking one rung down: while a whole piece is en prise the
  // material IS the story. Walk 5 (R7): after fxe5 attacked the student's
  // knight on f6 the review prescribed a blockade plan instead of the knight.
  // SEE nets in pawns; a lone pawn (gain 1) stays out — a gambit pawn is not a verdict.
  // Not while in check: SEE there is read with every recapture illegal until
  // the check is answered, so a defended piece reads as lost (Opera Game after
  // Bxb5+ scored the guarded f6 knight at 3).
  if (!chess.inCheck() && pieceEnPrise(chess, fen)) return [];
  const struct = describeStructure(fen);
  if (!struct) return [];
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  const all = cells(chess);
  const fullmove = Number(fen.split(' ')[5] ?? '0');
  const plans: PlanFact[] = [];
  // The goal and the how are coupled at emission, never read back from the
  // sentence (planChoice says why one goal comes before another).
  // A PAWN'S PLAN IS KEYED BY ITS FILE, NOT ITS SQUARE (v6 re-run 2026-10-29,
  // chesscom-143368469378: their c-pawn walked c4 → c7 and each step was "the
  // plan changes here — now it's to win their weak pawn on c5 … c6 … c7").
  // A pawn changes file only by taking — then it is another pawn, and another
  // plan. The plan arc keys its passers the same way (`passer:d`).
  const PAWN_PLAN: ReadonlySet<PlanKind> = new Set<PlanKind>(['weak-pawn', 'passer']);
  // A FACT ABOUT THE GOAL is its own sentence, before the how ("It is 3
  // squares from queening"): inside the how, a repeated how's steps were
  // dropped and left "Here's how: it is 3 squares from queening" (prod focus
  // audit 2026-11-09).
  const add = (kind: PlanKind, goal: string, goalIng: string, how: string, squares: string[], file: string | null = null, fact: string | null = null): void => {
    const anchor = PAWN_PLAN.has(kind) && squares[0] ? squares[0][0] : squares[0] ?? file ?? '';
    plans.push({ kind, text: `the plan from here is to ${goal}.${fact ? ` ${fact}` : ''} Here's how: ${how}`, squares, file, id: `${kind}:${anchor}`, goal, goalIng });
  };

  // 1. Enemy king exposed in the centre → open lines and attack it, HOW spelled out.
  const enemyKing = all.find((c) => c.type === 'k' && c.color === enemy);
  const openCentralFile = struct.pawns.openFiles.find((f) => f === 'd' || f === 'e') ?? null;
  // …and only with queens on: a central king is the ENDGAME's right square, and
  // "attack their king stuck on f2" in a rook ending (review tape 2026-09-25)
  // is the middlegame worry the king reads already drop without queens.
  const queensOn = all.some((c) => c.type === 'q');
  // ONE stuck-king reader (`enemyKingStuckInCenter`), shared with the sacrifice
  // compensation — this used to be a second copy of the same test.
  if (enemyKing && queensOn && openCentralFile && enemyKingStuckInCenter(fen, studentColorWB)) {
    // The soft squares in front of a stuck king — where a sac usually lands.
    const softSquares = enemy === 'w' ? 'd2 or f2' : 'd7 or f7';
    // Rook clause scales to the rooks the student actually HAS (prescription
    // gate, David 2026-07-22 — never prescribe a piece that isn't there).
    const rookCount = all.filter((c) => c.type === 'r' && c.color === studentColorWB).length;
    // The same four steps in fewer words (Learn audit on prod, 2026-10-13: this
    // plan alone was ~80 words of a 117-word turn, against the 35–50 bar). A
    // rewording, never a cut — every step still speaks.
    const fileClause = rookCount >= 2
      ? `double your rooks on the open ${openCentralFile}-file, `
      : rookCount === 1
        ? `put your rook on the open ${openCentralFile}-file, `
        : '';
    add('king-attack', `attack their king on ${enemyKing.square} before it gets out`, `attacking their king on ${enemyKing.square}`, `tuck your own king away, ${fileClause}bring pieces in with tempo, and look for a sacrifice on ${softSquares} to strip its cover`, [enemyKing.square, ...softSquares.split(' or ')], openCentralFile);
  }

  // 2. Your passed pawn → push it, HOW spelled out. The king joins the escort
  // ONLY once the queens are off — telling a student to march the king up a
  // middlegame board is phase-blind advice (template-logic sweep, David
  // 2026-07-22: read every authored line as a chess player).
  // A passer with THEIR piece planted in front of it is blockaded: "push it"
  // is not the plan while that piece sits there (planStopped says why).
  // TWO PASSERS: THE PLAN RUNS THE BETTER ONE (prod Review 2026-10-29: "your
  // passed pawn on h2", then four plies later "the plan changes — your passed
  // pawn on f2" with nothing changed for h2: the plan took the first passer in
  // the list). Better = fewer pushes to queen, then farther from their king's
  // reach of the queening square — and never the one their king stands in
  // front of; the list order only breaks a full tie.
  const enemyKingSq = all.find((c) => c.type === 'k' && c.color === enemy)?.square ?? null;
  const pushesLeft = (sq: string): number => (studentColorWB === 'w' ? 8 - Number(sq[1]) : Number(sq[1]) - 1);
  const kingReach = (sq: string): number => {
    if (!enemyKingSq) return 8;
    const queenRank = studentColorWB === 'w' ? 8 : 1;
    return Math.max(Math.abs(enemyKingSq.charCodeAt(0) - sq.charCodeAt(0)), Math.abs(Number(enemyKingSq[1]) - queenRank));
  };
  const kingInFront = (sq: string): boolean => !!enemyKingSq && enemyKingSq[0] === sq[0]
    && (studentColorWB === 'w' ? Number(enemyKingSq[1]) > Number(sq[1]) : Number(enemyKingSq[1]) < Number(sq[1]));
  const passer = struct.pawns.passedPawns[studentColorWB]
    .filter((sq) => {
      const front = `${sq[0]}${Number(sq[1]) + (studentColorWB === 'w' ? 1 : -1)}` as Square;
      const blocker = chess.get(front);
      // A pawn ending's passer their king takes is no plan to promote (Danya,
      // beginner chess strategy #6: c3 "two pushes from queening" with their
      // king beside c2).
      return !(blocker && blocker.color === enemy) && kingCatchesPasser(chess, sq, studentColorWB, 'now') !== true;
    })
    .map((sq, i) => ({ sq, i }))
    .sort((a, b) => pushesLeft(a.sq) - pushesLeft(b.sq) || Number(kingInFront(a.sq)) - Number(kingInFront(b.sq)) || kingReach(b.sq) - kingReach(a.sq) || a.i - b.i)[0]?.sq;
  // THE OUTSIDE PASSER IN A PAWN ENDING IS A DECOY, NOT A RUNNER (Danya,
  // kYbh2NTFsS8 37…Kf5: "leave the h-pawn, walk to the queenside"; the engine
  // with him). Their king is already inside its square, so "escort it home"
  // walks the king the wrong way: the plan is to let their king take it and
  // spend that time on the other wing — the one decoy computer decides.
  const decoy = passer ? outsidePasserDecoy(fen, studentColorWB) : null;
  if (passer && decoy && decoy.passer === passer) {
    add('passer', `use your passed pawn on ${passer} as a decoy`, `using your passed pawn on ${passer} as a decoy`,
      `Their king has to go and take it. While it does, march your king to the pawns on the ${decoy.wing}. Leave the pawn where it is — each push shortens their king's walk`,
      [passer, ...decoy.squares.filter((q) => q !== passer)]);
  } else if (passer) {
    const queensOn = all.some((c) => c.type === 'q');
    // ONE STEP A SENTENCE (the human register, David 2026-11-08): the count,
    // the piece in the way, the escort, the pushes — never one breath held
    // together by a semicolon and two dashes.
    const escort = queensOn
      ? 'escort it with your pieces, and bring the king in once the queens come off.'
      : 'escort it with your king and pieces.';
    const how = passerHow(chess, passer, studentColorWB);
    add('passer', `get your passed pawn on ${passer} promoting`, `pushing your passed pawn on ${passer}`, `${how.cover}${how.cover ? openSentence(escort) : escort} Push it one safe square at a time, and every push brings it closer to promotion`, [passer, ...how.squares], null, how.distance);
  }

  // 3. An enemy weak (isolated) pawn on the c–f files → besiege it, HOW spelled
  // out. Only prescribe pieces the student actually HAS — "plant a knight"
  // with no knight on the board is nonsense advice (template-logic sweep).
  // An ADVANCED passer is a runner, not a pawn to besiege (Danya, beginner
  // chess strategy #6: "win their weak pawn on d6" two pushes from queening) —
  // the passer read owns it, as in positionalRead.
  const enemyToGo = (sq: string): number => (enemy === 'w' ? 8 - Number(sq[1]) : Number(sq[1]) - 1);
  // A PAWN LEFT BEHIND FOR GOOD IS BESIEGEABLE TOO (2026-12-03, his IQP
  // speedrun). Reading `isolatedPawns` alone meant the plan went silent the
  // moment the isolani gained a neighbour — on 13…bxc6 his teaching is "c6 is
  // now essentially isolated, since d5 can't go backwards to defend it", and
  // he wins that pawn; our plan could not name it, because c6 has a d-pawn
  // beside it. Additive on purpose: a TRUE isolani is the sharper weakness and
  // still wins the slot wherever one exists, so no board that had this plan
  // gets a different one.
  const siegeable = (list: readonly string[]): string[] => list.filter((sq) => !(struct.pawns.passedPawns[enemy].includes(sq) && enemyToGo(sq) <= 2));
  const isolatedSiege = siegeable(struct.pawns.isolatedPawns[enemy]);
  // 🔴 A LEFT-BEHIND PAWN IS A SIEGE TARGET ONLY IN THE CENTRE FILES
  // (2026-12-03, caught by `reviewOneClaimOnce`). The reading is true of edge
  // pawns too — a quiet h3 beside a pawn on g3 can never be pawn-defended
  // again — but besieging one is not a plan, and worse, those pawns WALK: with
  // h3 admitted, his real game planned "win their weak pawn on h3", then said
  // "their pawn moved from h3 to h4, so it is no longer the weak pawn you were
  // besieging" the moment it stepped, which is the plan churn that test
  // exists to stop. A true isolani keeps its fallback to any file (an isolated
  // a-pawn really is a target); this reading does not.
  // 🔴 AND ONLY WHERE THE SQUARE IN FRONT OF IT IS A HOLE (2026-12-04, the
  // merge's voice gate). A pawn left behind whose stop square a pawn of its
  // own still covers is the Sicilian's d6 behind e6: a backward pawn guarded
  // from the front, where the "blockader" on d5 is simply taken by …exd5. The
  // plan read "plant your knight on d5" and, in the same answer, "break with
  // d5" — two plans for one square, one of them losing a piece. A true
  // isolani never has this (no pawn beside it), so it keeps its fallback.
  const stopOf = (sq: string): string => `${sq[0]}${enemy === 'w' ? Number(sq[1]) + 1 : Number(sq[1]) - 1}`;
  const enemyPawnCovers = (sq: string): boolean => {
    const f = sq.charCodeAt(0); const r = Number(sq[1]) + (enemy === 'w' ? -1 : 1);
    if (r < 1 || r > 8) return false;
    return [f - 1, f + 1].some((x) => {
      if (x < 97 || x > 104) return false;
      const pc = chess.get(`${String.fromCharCode(x)}${r}` as Square);
      return !!pc && pc.type === 'p' && pc.color === enemy;
    });
  };
  const leftBehindSiege = siegeable(struct.pawns.leftBehindPawns[enemy]
    .filter((sq) => !struct.pawns.isolatedPawns[enemy].includes(sq))
    .filter((sq) => 'cdef'.includes(sq[0]))
    .filter((sq) => !enemyPawnCovers(stopOf(sq))));
  // THE CENTRE-FILE PREFERENCE COMES FIRST, ACROSS BOTH READINGS — and that
  // is a fix, not just an addition. On his board after 13…bxc6 the isolated
  // list holds only a7, a rook's pawn on its home rank behind its own wall,
  // so ranking isolated-before-left-behind made the plan "win their weak pawn
  // on a7" while he was busy winning c6. The existing preference for the c–f
  // files is exactly the judgement that says which of the two is the target;
  // it just never got to see c6. Within one file class the true isolani still
  // wins, so a board whose isolani is central (d5, one ply earlier) is
  // untouched.
  const weak = [...isolatedSiege, ...leftBehindSiege].find((sq) => 'cdef'.includes(sq[0]))
    ?? isolatedSiege[0] ?? leftBehindSiege[0];
  if (weak) {
    const block = `${weak[0]}${enemy === 'w' ? Number(weak[1]) + 1 : Number(weak[1]) - 1}`;
    // The blockader is an ACTUAL board object — its noun is interpolated from
    // the piece found, so prescribing an absent piece is unwritable (root-
    // cause doctrine, David 2026-07-22). Knight preferred (the classic
    // blockader), any minor otherwise, square-control phrasing when no minor
    // exists at all.
    // What already stands on the block square decides the clause (walk 5,
    // R7: "plant your knight on e6" with the student's own pawn on e6). A
    // student pawn there has already done the blockading; an enemy piece
    // there means the square is not ours to plant on; a student minor there
    // is the blockader already. A bishop is only offered when it can ever
    // stand on that square's colour.
    const occupant = chess.get(block as Square);
    const sqLight = isLightSquare(block);
    // A KNIGHT THAT CAN GET THERE (Danya, the double bishop sacrifice #4:
    // "plant your knight on f6" with the only knight on b6, which cannot reach
    // it): two knight jumps at most.
    const knightNear = (from: string): boolean => {
      const jumps = (sq: string): string[] => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
        .map(([df, dr]) => [sq.charCodeAt(0) - 97 + df, Number(sq[1]) + dr]).filter(([fi, r]) => fi >= 0 && fi < 8 && r >= 1 && r <= 8)
        .map(([fi, r]) => `${String.fromCharCode(97 + fi)}${r}`);
      return from === block || jumps(from).includes(block) || jumps(from).some((j) => jumps(j).includes(block));
    };
    const blockader = all.find((c) => c.type === 'n' && c.color === studentColorWB && knightNear(c.square))
      ?? all.find((c) => c.type === 'b' && c.color === studentColorWB && isLightSquare(c.square) === sqLight)
      ?? null;
    // 🔴 A PAWN THAT HAS ALREADY CROSSED INTO YOUR HALF IS HIT, NOT BLOCKADED
    // (transcript gold, French Advance 6si_sctYAS0 after …dxc4: "plant your
    // knight on c3, in front of it" — c3 is the square White's own c-pawn
    // wants, a knight there does not touch c4, and the engine's best lines
    // play c3 and Nfd2 / Nbd2, the knight going where it HITS the pawn). The
    // blockade is the method against a pawn on its own half that could still
    // run; one already deep in yours is won by the pieces that attack it: a
    // knight of yours that reaches, in one jump, a square from which it hits
    // the pawn and no pawn of theirs covers.
    const ownPawnStops = occupant?.color === studentColorWB && occupant.type === 'p';
    const deep = !ownPawnStops && (enemy === 'b' ? Number(weak[1]) <= 4 : Number(weak[1]) >= 5);
    const hitSquare = deep ? knightHitSquare(chess, weak, studentColorWB) : null;
    const blockBit = deep
      ? hitSquare
        ? `bring your knight on ${hitSquare.from} to ${hitSquare.to}, where it hits it`
        : null
      : occupant && occupant.color === studentColorWB && occupant.type === 'p'
      ? `your pawn on ${block} already stops it from advancing`
      : occupant && occupant.color === studentColorWB && (occupant.type === 'n' || occupant.type === 'b')
        ? `keep your ${occupant.type === 'n' ? 'knight' : 'bishop'} on ${block}, in front of it, so it can never advance`
        : occupant
          ? null
          : blockader
            ? `plant your ${blockader.type === 'n' ? 'knight' : 'bishop'} on ${block}, in front of it, so it can never advance`
            : `control ${block}, the square in front of it, so it can never advance`;
    // The pieces that win it are the ones on the board (replay 2026-10-19,
    // 42.Nb5: "stack your heavy pieces on its file" in a knight ending).
    // NAME WHAT IS THERE (Black walk 2026-10-19, move 24: "stack your heavy
    // pieces" with ONE rook and no queens): one heavy piece goes to the file,
    // two or more stack on it.
    const heavies = chess.board().flat().filter((p) => p && p.color === studentColorWB && (p.type === 'r' || p.type === 'q'));
    const rooks = heavies.filter((p) => p?.type === 'r').length;
    const heavyNoun = heavies.length === 1
      ? `put your ${rooks === 1 ? 'rook' : 'queen'} on its file`
      : rooks === heavies.length
        ? 'stack your rooks on its file'
        : rooks === 0 ? 'bring your queens to its file' : `stack your ${rooks === 1 ? 'rook' : 'rooks'} and queen on its file`;
    // One step a sentence (David 2026-11-08, the human voice): "control h3 …;
    // then stack your rooks … — each one is a piece of theirs tied to it" was
    // two steps and an aside joined into one breath.
    // A FILE SHUT BY YOUR OWN PAWN IS NO ROAD (Danya, positional combinations
    // #4: d5 "cannot be attacked directly" — White's own d4 pawn stands on
    // the file): the heavy pieces cannot reach it down the file, so the
    // attack comes from the side.
    // Any pawn of yours on the file between the target and your back rank
    // shuts it (the c2 pawn behind c4), not only one on the square in front.
    const fileShut = (occupant?.color === studentColorWB && occupant.type === 'p') || ownPawnBehind(chess, weak, studentColorWB);
    // THE DEFENDERS ARE THE ONES ON THE BOARD (Danya, never resign
    // prematurely #0: "trade off its defenders" in a pawn ending, where
    // nothing guards it and there are no pieces to bring). Its guards that
    // are pieces, and the student's own pieces besides the king.
    const guards = chess.attackers(weak as Square, enemy).filter((sq) => { const p = chess.get(sq); return !!p && p.type !== 'p' && p.type !== 'k'; }).length;
    const tradeOff = guards === 0 ? '' : guards === 1 ? ' and trade off the piece that guards it' : ' and trade off its defenders: each one is tied to it';
    const myPieces = all.some((c) => c.color === studentColorWB && c.type !== 'p' && c.type !== 'k');
    const pile = !myPieces
      ? 'bring your king to it'
      : fileShut
      ? `it cannot be hit down the file, so bring your pieces at it from the side${tradeOff}`
      : heavies.length > 0
      ? `${heavyNoun}${tradeOff}`
      : `bring your king and pieces to it${tradeOff}`;
    // THE SECOND TARGET (mirror 26ZXZEiudhA #138: f5 and h3 in one rook
    // ending): another isolated pawn of theirs that nothing guards is said
    // beside the first, so the plan names every pawn there is to collect.
    // Only a true isolani with no guard at all — a pawn left behind walks,
    // and a guarded one is not yet a target.
    // An ending's target (queens off): a pawn still on its home rank behind
    // its wall in a middlegame is no target yet.
    const homeRank = enemy === 'w' ? '2' : '7';
    const second = queensOn ? undefined : isolatedSiege.find((sq) => sq !== weak && sq[0] !== weak[0] && sq[1] !== homeRank && chess.attackers(sq as Square, enemy).length === 0);
    const secondFact = second ? `Their pawn on ${second} is a second target: nothing of theirs guards it.` : null;
    add('weak-pawn', `win their weak pawn on ${weak}`, `winning their weak pawn on ${weak}`, `${blockBit ? `${blockBit}. Then ` : ''}${pile}${countBit(chess, weak as Square, studentColorWB)}`, second ? [weak, block, second] : [weak, block], null, secondFact);
  }

  // 4. An open file you don't yet own with a heavy piece → seize it, HOW
  // spelled out — only when the student still HAS a rook to put there.
  const myRooks = all.filter((c) => c.type === 'r' && c.color === studentColorWB);
  const myHeavyFiles = new Set(all.filter((c) => (c.type === 'r' || c.type === 'q') && c.color === studentColorWB).map((c) => c.square[0]));
  // "Before they contest it" — a file their rook or queen already stands on
  // is contested, not free to seize.
  const theirHeavyFiles = new Set(all.filter((c) => (c.type === 'r' || c.type === 'q') && c.color === enemy).map((c) => c.square[0]));
  const freeOpenFile = struct.pawns.openFiles.find((f) => !myHeavyFiles.has(f) && !theirHeavyFiles.has(f));
  if (freeOpenFile && myRooks.length > 0) {
    // The seventh rank is said for what it holds (Danya, rooks on the seventh
    // revisited #0: "where a rook attacks pawns from behind" on a board with
    // no pawns): their pawns there, or their king penned on its back rank.
    const seventh = studentColorWB === 'w' ? '7' : '2';
    const back = studentColorWB === 'w' ? '8' : '1';
    const pawnsOn7 = all.some((c) => c.type === 'p' && c.color === enemy && c.square[1] === seventh);
    const kingOnBack = all.some((c) => c.type === 'k' && c.color === enemy && c.square[1] === back);
    const why = pawnsOn7 ? ', where a rook attacks their pawns from behind' : kingOnBack ? ', where a rook pens their king on its back rank' : '';
    const then = myRooks.length >= 2
      ? `Then double your rooks on it, so nothing can challenge them${why ? `, and aim for the seventh rank${why}` : ''}`
      : why ? `Then aim for the seventh rank${why}` : 'Then use it to reach their camp';
    add('open-file', `seize the open ${freeOpenFile}-file`, `seizing the open ${freeOpenFile}-file`, `${rookReachBit(chess, myRooks, freeOpenFile)}. ${then}`, [], freeOpenFile);
  }

  // 5. You already hold an outpost → dominate from it, HOW spelled out.
  // Danya's "monster knight on e5", "the dream square c5", "the strong d5
  // knight": the boss is a KNIGHT, off the rim, in their half or on a central
  // square. A bishop on a guarded square, or a knight on h5 or on its own
  // third rank, is a piece standing well, never the board's boss.
  const isBoss = (o: { square: string; piece: string }): boolean => {
    if (o.piece !== 'n' || 'ah'.includes(o.square[0])) return false;
    const r = Number(o.square[1]);
    const theirHalf = studentColorWB === 'w' ? r >= 5 : r <= 4;
    return theirHalf || ('de'.includes(o.square[0]) && (r === 4 || r === 5));
  };
  const myOutpost = struct.outposts.find((o) => o.color === studentColorWB && isBoss(o));
  if (myOutpost) {
    const guard = guardPawnBit(chess, myOutpost.square as Square, studentColorWB);
    add('outpost', `make that ${myOutpost.piece === 'n' ? 'knight' : 'bishop'} on ${myOutpost.square} the boss of the board`, `building around your ${myOutpost.piece === 'n' ? 'knight' : 'bishop'} on ${myOutpost.square}`, `${guard.text} and refuse trades that give it up — from there it presses on everything around it`, [myOutpost.square, ...guard.squares]);
  }

  // 6. Your worst-placed piece (stuck) → reroute it, HOW spelled out.
  if (fullmove >= 10) {
    // The rook with no file is the open-file plan's job (plan 4), said there.
    const found = findWorstPlacedPiece(chess, studentColorWB);
    const worst = found && found.kind !== 'no-file-rook' ? found : null;
    // NO ROUTE, NO PLAN (WO-DEPTH-01, 2026-11-08): on David's 120 games the
    // route computers found no square for 777 of the 903 worst pieces, and
    // the plan said "walk it to a square where it bites" — no square, no job,
    // the line the specificity rule bans. Empty beats generic.
    const route = worst ? routeBit(fen, worst.sq, opts.namesStudentMoves) : null;
    if (worst && route) {
      add('worst-piece', `rescue your worst piece, the ${PIECE_NOUN[worst.type]} on ${worst.sq}, which ${worstReason(worst)}`, `rescuing your ${PIECE_NOUN[worst.type]} on ${worst.sq}`, `${route.text}before you attack — a piece doing nothing leaves you a piece down in the fight`, [worst.sq, ...route.squares]);
    }
  }

  // 7. Up a clear amount of material → simplify and convert, HOW spelled out.
  // The surplus NOUN is COMPOSED from the actual material breakdown — "the
  // extra piece" was hand-typed while bal >= 2 can be two pawns or the
  // exchange (root-cause doctrine, David 2026-07-22: advice text is composed
  // from board objects, never written ahead of the board).
  const bal = struct.material.balance * (studentColorWB === 'w' ? 1 : -1);
  const evalAgrees = opts.studentPovCp === undefined || opts.studentPovCp === null || opts.studentPovCp >= 50;
  if (bal >= 2 && evalAgrees) {
    const pts: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
    const nonPawn = (color: Color): number => all.filter((c) => c.color === color && c.type !== 'p' && c.type !== 'k')
      .reduce((s, c) => s + (pts[c.type] ?? 0), 0);
    const pawnDiff = all.filter((c) => c.color === studentColorWB && c.type === 'p').length
      - all.filter((c) => c.color === enemy && c.type === 'p').length;
    const nonPawnDiff = nonPawn(studentColorWB) - nonPawn(enemy);
    // Named by WHICH pieces are extra, never by a point threshold (an extra
    // rook is 5 points and is not "the extra piece").
    const diff = (t: string): number => all.filter((c) => c.color === studentColorWB && c.type === t).length
      - all.filter((c) => c.color === enemy && c.type === t).length;
    const minors = diff('n') + diff('b');
    const rooks = diff('r');
    const queens = diff('q');
    const surplus = queens === 0 && rooks === 0 && minors === 1 ? 'the extra piece'
      : queens === 0 && rooks === 0 && minors > 1 ? 'the extra pieces'
      : queens === 0 && rooks === 1 && minors === -1 ? 'the exchange'
      : queens === 0 && rooks >= 1 && minors === 0 ? `the extra rook${rooks > 1 ? 's' : ''}`
      : nonPawnDiff > 0 ? 'your extra material'
      : pawnDiff >= 1 ? `your extra pawn${pawnDiff > 1 ? 's' : ''}`
      : 'your material edge';
    const anyPawns = all.some((c) => c.type === 'p' && c.color === studentColorWB);
    add('convert', `convert your extra material`, `converting your extra material`, `trade pieces${anyPawns ? ', keep the pawns,' : ''} and keep it simple — every trade makes ${surplus} count for more`, []);
  }

  // 8. Bishop pair → open the position for the two bishops, HOW spelled out.
  const myB = all.filter((c) => c.type === 'b' && c.color === studentColorWB).length;
  const enemyB = all.filter((c) => c.type === 'b' && c.color === enemy).length;
  if (myB >= 2 && enemyB <= 1) {
    // "MAKE THE PAIR COUNT", never "cash in" — cashing-in reads as selling the
    // asset, which contradicts the very next clause about guarding both from a
    // swap (David 2026-07-22). The pair converts by DOMINATING an open board
    // while both bishops live; the trade comes last, at full price.
    // The "outgun" comparison names what the enemy ACTUALLY has (prescription
    // gate — never reference a piece that isn't on the board, even in an idiom).
    const enemyN = all.some((c) => c.type === 'n' && c.color === enemy);
    const rival = enemyN && enemyB === 1 ? 'their knight and bishop'
      : enemyN ? 'their knights'
      : enemyB === 1 ? 'their lone bishop'
      : 'anything they have left';
    add('bishop-pair', `make your bishop pair count`, `opening the board for your bishops`, `trade pawns to open the board and keep both bishops — on an open board two bishops outgun ${rival}`, all.filter((c) => c.type === 'b' && c.color === studentColorWB).map((c) => c.square));
  }


  // TRADE OFF THE FIANCHETTO BISHOP (his attack recipe against the dragon
  // shape: "Bh6 trade, h4-h5, hxg6"): their king castled behind a fianchettoed
  // bishop, queens on, and the student's bishop of that colour can step next
  // to it now on a square it is not lost on. With an h-pawn free to march to
  // h5 and the student's king not on that wing, the storm joins the plan.
  if (queensOn && enemyKing) {
    const wing = enemyKing.square[0] === 'g' || enemyKing.square[0] === 'h' ? { b: 'g', side: 'h' } : enemyKing.square[0] === 'b' || enemyKing.square[0] === 'a' || enemyKing.square[0] === 'c' ? { b: 'b', side: 'a' } : null;
    const home = enemy === 'w' ? 1 : 8;
    const r2 = enemy === 'w' ? 2 : 7;
    const r3 = enemy === 'w' ? 3 : 6;
    if (wing && Number(enemyKing.square[1]) === home) {
      const fianSq = `${wing.b}${r2}` as Square;
      const fb = chess.get(fianSq);
      const pawnSq = `${wing.b}${r3}` as Square;
      const pw = chess.get(pawnSq);
      const target = `${wing.side}${r3}` as Square;
      const dark = (sq: string): boolean => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 0;
      if (fb && fb.type === 'b' && fb.color === enemy && pw && pw.type === 'p' && pw.color === enemy) {
        const p2 = fen.split(' '); p2[1] = studentColorWB; p2[3] = '-';
        let mover: Chess | null = null;
        try { mover = new Chess(p2.join(' ')); } catch { mover = null; }
        const step = mover && !mover.inCheck() ? mover.moves({ verbose: true }).find((m) => m.piece === 'b' && m.to === target && !m.captured && dark(m.from) === dark(fianSq)) : undefined;
        if (mover && step) {
          const base = mover.fen();
          mover.move({ from: step.from, to: step.to });
          // not safe yet: a queen move that backs the square first
          let queenTo: string | null = null;
          if (legalSeeGainFor(mover.fen(), target, enemy) > 0) {
            const q0 = new Chess(base);
            for (const qm of q0.moves({ verbose: true })) {
              if (qm.piece !== 'q' || qm.captured) continue;
              const q1 = new Chess(base); q1.move({ from: qm.from, to: qm.to });
              if (legalSeeGainFor(q1.fen(), qm.to as Square, enemy) > 0) continue;
              const p3 = q1.fen().split(' '); p3[1] = studentColorWB; p3[3] = '-';
              try { const q2 = new Chess(p3.join(' ')); q2.move({ from: step.from, to: step.to }); if (legalSeeGainFor(q2.fen(), target, enemy) <= 0) { queenTo = qm.to; break; } } catch { /* illegal */ }
            }
          }
          if (legalSeeGainFor(mover.fen(), target, enemy) <= 0 || queenTo) {
            const myKing = all.find((c) => c.type === 'k' && c.color === studentColorWB);
            const pawnHome = studentColorWB === 'w' ? 2 : 7;
            const dir = studentColorWB === 'w' ? 1 : -1;
            const myPawn = all.find((c) => c.type === 'p' && c.color === studentColorWB && c.square[0] === wing.side);
            const toFive = studentColorWB === 'w' ? 5 : 4;
            const clear = !!myPawn && (() => { for (let r = Number(myPawn.square[1]) + dir; r !== toFive + dir; r += dir) { if (chess.get(`${wing.side}${r}` as Square)) return false; } return true; })();
            const storm = !!myPawn && Math.abs(Number(myPawn.square[1]) - pawnHome) <= 1 && clear && !!myKing && !['f', 'g', 'h', 'a', 'b', 'c'].filter((f) => (wing.b === 'g' ? 'fgh' : 'abc').includes(f)).includes(myKing.square[0]);
            const fiveSq = `${wing.side}${toFive}`;
            add('king-attack', `trade off their bishop on ${fianSq}, the guard of their king on ${enemyKing.square}`, `trading off their bishop on ${fianSq}`,
              `${queenTo ? `bring your queen to ${queenTo} to back it up, then ` : ''}put your bishop on ${target} to offer the trade: once their bishop on ${fianSq} is gone, the ${dark(fianSq) ? 'dark' : 'light'} squares around their king lose their bishop${storm ? `, and your ${wing.side}-pawn can march to ${fiveSq} to hit their pawn on ${pawnSq}` : ''}`,
              [target, fianSq, enemyKing.square], null);
          }
        }
      }
    }
  }

  // PAWNS AWAY FROM THEIR LONE BISHOP'S COLOUR (his "Black wants pawns on
  // dark squares for a blockade against the light bishop"): they have one
  // bishop, the student has none of that colour, and two or more of the
  // student's pawns stand on its colour where it can hit them.
  {
    const light = (sq: string): boolean => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 1;
    const theirB = all.filter((c) => c.type === 'b' && c.color === enemy);
    const myB = all.filter((c) => c.type === 'b' && c.color === studentColorWB);
    if (theirB.length === 1 && (!queensOn || myB.length === 0)) {
      const col = light(theirB[0].square);
      const exposed = all.filter((c) => c.type === 'p' && c.color === studentColorWB && light(c.square) === col).map((c) => c.square).sort();
      const onOther = all.filter((c) => c.type === 'p' && c.color === studentColorWB && light(c.square) !== col).length;
      if (!myB.some((b) => light(b.square) === col) && exposed.length >= 2 && exposed.length > onOther) {
        const cw = col ? 'light' : 'dark'; const ow = col ? 'dark' : 'light';
        add('pawn-colour', `keep your pawns off the ${cw} squares, where their bishop on ${theirB[0].square} can reach them`, `putting your pawns on ${ow} squares`,
          `your pawns on ${andList(exposed)} stand on ${cw} squares, the only ones their bishop can ever attack: move them to ${ow} squares when you can, and the bishop has nothing to bite`,
          [theirB[0].square, ...exposed], null);
      }
    }
  }

  // BREAK THE PAWN IN FRONT OF THE BATTERY (his "remove g6 so the
  // bishop-queen battery bites", "take on g6, opening the king"): the
  // student's queen and bishop stand together on one diagonal aimed at their
  // castled king, and the first unit of theirs down it is a pawn of the king's
  // cover, with the square behind it next to their king. An own pawn on the
  // way that can take that pawn is the lever.
  if (queensOn && enemyKing) {
    const dirs: Array<[number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const at = (f: number, r: number): string => `${String.fromCharCode(97 + f)}${r + 1}`;
    const kd = (sq: string): number => Math.max(Math.abs(sq.charCodeAt(0) - enemyKing.square.charCodeAt(0)), Math.abs(Number(sq[1]) - Number(enemyKing.square[1])));
    let done = false;
    for (const bsh of all.filter((c) => c.type === 'b' && c.color === studentColorWB)) {
      if (done) break;
      for (const [df, dr] of dirs) {
        let f = bsh.square.charCodeAt(0) - 97 + df; let r = Number(bsh.square[1]) - 1 + dr;
        // the queen right behind the bishop on the same diagonal (the battery)
        const bf = bsh.square.charCodeAt(0) - 97 - df; const br = Number(bsh.square[1]) - 1 - dr;
        let qb: string | null = null;
        for (let x = bf, y = br; x >= 0 && x < 8 && y >= 0 && y < 8; x -= df, y -= dr) { const c = chess.get(at(x, y) as Square); if (!c) continue; if (c.type === 'q' && c.color === studentColorWB) qb = at(x, y); break; }
        if (!qb) continue;
        let lever: string | null = null;
        while (f >= 0 && f < 8 && r >= 0 && r < 8) {
          const sq = at(f, r); const c = chess.get(sq as Square);
          if (c) {
            if (c.color === studentColorWB && c.type === 'p' && !lever) { lever = sq; f += df; r += dr; continue; }
            if (c.color === enemy && c.type === 'p' && kd(sq) <= 2) {
              const nf = f + df; const nr = r + dr;
              const behind = nf >= 0 && nf < 8 && nr >= 0 && nr < 8 ? at(nf, nr) : null;
              const leverTakes = !lever || (Math.abs(lever.charCodeAt(0) - sq.charCodeAt(0)) === 1 && Number(sq[1]) - Number(lever[1]) === (studentColorWB === 'w' ? 1 : -1));
              if (behind && kd(behind) <= 1 && leverTakes) {
                const how = lever ? `your pawn on ${lever} can take it and tear open the cover in front of their king` : `once it is gone, the line runs on to ${behind}, next to their king`;
                add('king-attack', `break open their pawn on ${sq} in front of their king on ${enemyKing.square}`, `breaking open their pawn on ${sq}`,
                  `your queen on ${qb} and bishop on ${bsh.square} stand in one line aimed at it: ${how}`,
                  [sq, behind, enemyKing.square], null);
                done = true;
              }
            }
            break;
          }
          f += df; r += dr;
        }
        if (done) break;
      }
    }
  }
  return plans;
}

// ── THE CONCRETE HOW (David 2026-10-15: "teach the user how to think for
// themselves") — each plan's method computed on THIS board: the count, the
// piece, the square, the distance. Clauses, never a move in SAN: the student
// still finds the move.

const TIMES = ['no times', 'once', 'twice', 'three times', 'four times'];
const times = (n: number): string => TIMES[n] ?? `${n} times`;


/** The passer's distance to queening, and the enemy piece covering its next square. */
function passerHow(chess: Chess, passer: string, color: Color): { distance: string; cover: string; squares: string[] } {
  const rank = Number(passer[1]);
  // PUSHES, THE RACE'S OWN COUNT (prod Review audit 2026-11-11: "It is six
  // squares from queening … yours on h2 was 5 pushes from queening" — one pawn,
  // two numbers in one turn). A pawn on its start square with two empty squares
  // ahead saves a move with the double step; `pushesToPromote` counts it.
  const left = pushesToPromote(chess, passer, color);
  const front = `${passer[0]}${rank + (color === 'w' ? 1 : -1)}` as Square;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  let cover = '';
  const squares: string[] = [];
  try {
    const by = chess.attackers(front, enemy).map((sq) => ({ sq, p: chess.get(sq) })).filter((x) => x.p && x.p.type !== 'k');
    if (by.length > 0) {
      cover = `their ${PIECE_NOUN[by[0].p?.type ?? 'p']} on ${by[0].sq} covers ${front}, so drive it off or cover ${front} yourself first. `;
      squares.push(by[0].sq, front);
    }
  } catch { cover = ''; }
  // A ROOK BELONGS BEHIND THE PASSER (his "the other rook to d8 to support
  // the d5 pawn"; Tarrasch's rule): a rook of yours that lands on the
  // passer's file behind it in one move, with nothing between it and the
  // pawn — named when no rook of yours stands there yet.
  const behind = ((): string => {
    try {
      const step = color === 'w' ? 1 : -1;
      const own = (sq: string): boolean => { const p = chess.get(sq as Square); return !!p && p.color === color && (p.type === 'r' || p.type === 'q'); };
      const clearTo = (r0: number): boolean => { for (let r = r0 + step; r !== rank; r += step) if (chess.get(`${passer[0]}${r}` as Square)) return false; return true; };
      for (let r = rank - step; r >= 1 && r <= 8; r -= step) { const p = chess.get(`${passer[0]}${r}` as Square); if (p) { if (own(`${passer[0]}${r}`) && p.type === 'r') return ''; break; } }
      const asMe = withMover(chess.fen(), color);
      if (!asMe) return '';
      const b = new Chess(asMe);
      const cands = b.moves({ verbose: true }).filter((m) => m.piece === 'r' && !m.captured && m.to[0] === passer[0] && (color === 'w' ? Number(m.to[1]) < rank : Number(m.to[1]) > rank) && clearTo(Number(m.to[1])));
      if (cands.length === 0) return '';
      const c = cands.sort((x, y) => Math.abs(Number(y.to[1]) - rank) - Math.abs(Number(x.to[1]) - rank))[0];
      squares.push(c.to);
      return `A rook belongs behind it: ${color === 'b' ? '…' : ''}${c.san} puts one there. `;
    } catch { return ''; }
  })();
  cover += behind;
  // Said as a word (prod Review audit 2026-11-11: "It is 6 squares from
  // queening" — a person says "six").
  return { distance: `It is ${countWord(left)} push${left === 1 ? '' : 'es'} from queening.`, cover, squares };
}

/** The weak pawn counted: how often the student hits it against its guards. */
function countBit(chess: Chess, weak: Square, color: Color): string {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  let a = 0; let d = 0;
  try { a = chess.attackers(weak, color).length; d = chess.attackers(weak, enemy).length; } catch { return ''; }
  // "they guard it no times" (replay 2026-10-19, 17.hxg3): an unguarded pawn
  // is said as unguarded.
  const guards = d === 0 ? 'nothing of theirs guards it' : `they guard it ${times(d)}`;
  if (a === 0) return d === 0
    ? `. Count it: nothing of theirs guards it — the first attacker you bring wins it`
    : `. Count it: you don't hit it yet and ${guards} — bring attackers until yours outnumber the guards`;
  if (d === 0) return `. Count it: you hit it ${times(a)} and ${guards}`;
  return a > d
    ? `. Count it: you hit it ${times(a)} and they guard it ${times(d)} — more attackers than guards`
    : `. Count it: you hit it ${times(a)} and they guard it ${times(d)} — add attackers until yours outnumber the guards`;
}

/** Whether a rook of the student's reaches the file in one move. */
function rookReachBit(chess: Chess, rooks: readonly Cell[], file: string): string {
  const me = rooks[0]?.color;
  const f = me ? withMover(chess.fen(), me) : null;
  const board = f ? new Chess(f) : null;
  const reach = board ? board.moves({ verbose: true }).some((m) => m.piece === 'r' && m.to[0] === file && m.from[0] !== file) : false;
  const key = stemKeyOf(chess.fen());
  return reach
    ? rotateStem(['put a rook on it now, before they contest it: one of yours gets there in a single move', 'one of your rooks gets there in a single move, so take the file before they contest it'], key)
    : rotateStem(['clear a path for a rook first: none of yours reaches the file in one move yet', 'none of your rooks reaches it in one move yet, so clear a path for one before they contest it'], key);
}

/** The pawn that guards the outpost, named. */
function guardPawnBit(chess: Chess, sq: Square, color: Color): { text: string; squares: string[] } {
  const behind = Number(sq[1]) + (color === 'w' ? -1 : 1);
  for (const df of [-1, 1]) {
    const f = String.fromCharCode(sq.charCodeAt(0) + df);
    if (f < 'a' || f > 'h') continue;
    const at = `${f}${behind}` as Square;
    const p = chess.get(at);
    if (p && p.type === 'p' && p.color === color) return { text: `keep your pawn on ${at} guarding it`, squares: [at] };
  }
  return { text: 'keep a pawn guarding it', squares: [] };
}

/** Where the worst piece wants to go, by its own route computer. */
/** The worst piece's road, or null when the route computers find no square
 *  for it (then there is no plan to say). Held, a one-hop route IS the move,
 *  so nothing is left to say but the move: null too. */
function routeBit(fen: string, sq: Square, namesStudentMoves: boolean): { text: string; squares: string[] } | null {
  const r = worstPieceRoute(fen, sq);
  if (!r) return null;
  // Held: the destination, never the step — a one-hop route IS the move.
  if (!namesStudentMoves) return r.route.length === 1 ? null : { text: `walk it toward ${r.target} `, squares: [r.target] };
  const via = r.route.slice(0, -1);
  return { text: `walk it to ${r.target}${routeVia(via)}${via.length ? ',' : ''} `, squares: [r.target, ...via] };
}

export function mobilityMap(chess: Chess, color: Color): Map<string, number> {
  const out = new Map<string, number>();
  const parts = chess.fen().split(' ');
  parts[1] = color; parts[3] = '-';
  try {
    for (const mv of new Chess(parts.join(' ')).moves({ verbose: true })) {
      out.set(mv.from, (out.get(mv.from) ?? 0) + 1);
    }
  } catch { /* leave empty */ }
  return out;
}

/** The plan's goal in the plan arc's own id form (`aimsOf`): a passer and a
 *  file by their file, an outpost by its square, the king attack as one. Null
 *  for a plan the arc has no aim for. */
export function planAimKey(kind: string, at: string | null): string | null {
  if (kind === 'king-attack') return 'plan-aim:king-attack';
  if (!at) return null;
  if (kind === 'passer') return `plan-aim:passer:${at[0]}`;
  if (kind === 'open-file') return `plan-aim:file:${at[0]}`;
  if (kind === 'outpost') return `plan-aim:outpost:${at}`;
  return null;
}

/** The trump clause itself, for a list of reasons ("Your passed pawn on d5 is a
 *  long-term trump"); `owner` is the seated possessive. */
export function passerTrumpClause(owner: string, square: string): string {
  return `${owner} passed pawn on ${square} is a long-term trump`;
}

/**
 * A passer, said as what the board makes of it (Danya article boards
 * 2026-11-18: "their passed pawn on d2 is the danger — get a piece in front of
 * it" with the king already on d1; "a long-term trump" for a pawn one push from
 * queening; "their passed pawn on f5 is the danger" while yours queens next
 * move). One sentence per state, each read off the board:
 *  - BLOCKADED — a piece of the other side stands in front: the blockade is the
 *    fact (yours to break, theirs to keep);
 *  - CLOSE — two pushes or fewer: the count, nothing long-term about it (a
 *    piece of the pawn's own side in front steps aside first) — unless this
 *    pawn is a runner in the race below, which says its count;
 *  - A RACE — both sides have a runner (`detectPlanRace`): the race is the
 *    fact, said once, from the student's side — their passer's sentence is
 *    null;
 *  - theirs five or more pushes away: a long-term asset, not the danger yet;
 *  - a pawn ending: the king is the only stopper;
 *  - otherwise the long-term trump (yours) or the pawn to blockade (theirs).
 * `own` = the passer is the student's.
 */
export function passerTrumpSentence(fen: string, square: string, own: boolean): string | null {
  let chess: Chess | null = null;
  try { chess = new Chess(fen); } catch { chess = null; }
  const pawn = chess?.get(square as Square);
  if (chess && pawn && pawn.type === 'p') {
    const block = passerBlock(fen, square, pawn.color);
    const front = frontSquare(square, pawn.color);
    if (block.kind === 'enemy' && front) {
      const piece = STRUCT_PIECE_NOUN[block.piece ?? 'p'];
      // THE BLOCKADER IS TIED TO IT (Danya, "miracle on the chess board":
      // "Black's rook is tied down (to blockading b5)"): when nothing else of
      // its side covers the pawn's path, the piece in front cannot leave —
      // the blockade costs that piece its freedom, both seats.
      const tied = block.piece && block.piece !== 'p' && block.piece !== 'k' && blockaderTied(chess, square, pawn.color, front);
      return own
        ? `Your passed pawn on ${square} is blockaded by their ${piece} on ${front} — challenge or drive off that ${piece} before it can run.${tied ? ` That ${piece} is tied to the job: nothing else of theirs covers the pawn's path.` : ''}`
        : `Their passed pawn on ${square} is held: your ${piece} on ${front} stands in front of it, and it cannot move while the ${piece} stays.${tied ? ` But your ${piece} is tied to that job: nothing else of yours covers the pawn's path.` : ''}`;
    }
    const student: Color = own ? pawn.color : (pawn.color === 'w' ? 'b' : 'w');
    const race = detectPlanRace(fen, student);
    const inRace = race?.kind === 'passer-race' && (own ? race.yourPawn : race.theirPawn) === square;
    const left = pushesToPromote(chess, square, pawn.color);
    if (left <= 2 && !inRace) {
      const n = `${countWord(left)} push${left === 1 ? '' : 'es'}`;
      if (own && kingCatchesPasser(chess, square, pawn.color, 'now') === true) {
        return `Your passed pawn on ${square} is ${n} from queening, but their king is close enough to take it.`;
      }
      // THE RULE OF THE SQUARE (Danya, beginner chess strategy #6: "Black's
      // king is too far away to stop the d-pawn"): in a pawn ending, a king
      // that cannot catch it is not told to stand in front of it.
      if (!own && kingCatchesPasser(chess, square, pawn.color) === false) {
        return `Their passed pawn on ${square} is ${n} from queening, and your king is outside its square — it cannot catch it.`;
      }
      const aside = block.kind === 'friendly' && front
        ? ` once ${own ? 'your' : 'their'} ${STRUCT_PIECE_NOUN[block.piece ?? 'p']} on ${front} steps aside`
        : '';
      return own
        ? `Your passed pawn on ${square} is ${n} from queening${aside} — every move counts now.`
        : `Their passed pawn on ${square} is ${n} from queening${aside}. Put ${chess.board().flat().some((c) => !!c && c.type !== 'p' && c.type !== 'k' && c.color !== pawn.color) ? 'a piece' : 'your king'} in front of it before it runs.`;
    }
    // A passer whose next square they win is said by the structure plan
    // ("it needs guarding, not pushing"), never as a trump (Danya, the double
    // attack #2: d5 "is very weak … a target even when defended").
    if (own && passerStopper(fen, square, pawn.color)) return null;
    if (race?.kind === 'passer-race') {
      if (!own) return null;
      const raceText = planRaceClause(fen, student, 'live');
      if (raceText) return `${openSentence(raceText)}.`;
    }
    // A passer still at home is no danger yet (Danya article boards
    // 2026-11-18: "their passed pawn on h7 is the danger … before it runs"
    // with the queens on and six pushes to go): it is their long-term asset.
    if (!own && left >= 5) {
      return `${passerTrumpClause('Their', square)} for them — still ${countWord(left)} pushes from queening.`;
    }
    // No piece left to trade: "every trade that clears its path" names
    // nothing on the board — the king is the only stopper.
    const piecesLeft = chess.board().flat().some((c) => !!c && c.type !== 'p' && c.type !== 'k');
    if (!piecesLeft) {
      return own
        ? `${passerTrumpClause('Your', square)} — with no pieces left, only their king can stop it.`
        : `Their passed pawn on ${square} is the danger — with no pieces left, only your king can stop it.`;
    }
  }
  return own
    ? `${passerTrumpClause('Your', square)} — every trade that clears its path makes it stronger.`
    : theirPasserDanger(square);
}

/** THE PASSER'S ROAD (the reason their passer is the danger): every square in
 *  front of it to its queening square is empty — no piece of either side
 *  stands in its way. Read only where the danger sentence is the plain one
 *  (no blockade, no race, three or four pushes to go); null otherwise. The
 *  squares, nearest first. */
export function passerRoadClear(fen: string, square: string): string[] | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const pawn = chess.get(square as Square);
  if (!pawn || pawn.type !== 'p') return null;
  if (passerTrumpSentence(fen, square, false) !== theirPasserDanger(square)) return null;
  const dir = pawn.color === 'w' ? 1 : -1;
  const out: string[] = [];
  for (let r = Number(square[1]) + dir; r >= 1 && r <= 8; r += dir) {
    const at = `${square[0]}${r}` as Square;
    if (chess.get(at)) return null;
    out.push(at);
  }
  return out.length >= 2 ? out : null;
}

const theirPasserDanger = (square: string): string =>
  `Their passed pawn on ${square} is the danger — get a piece in front of it and blockade before it runs.`;

// ── THE STRUCTURE'S PLAN (census 9, 2026-10-20) ─────────────────────────────
// One file owns every sentence that says what a pawn structure asks of you:
// the trump (a passer, its blockade, the race), the isolani and the named
// skeletons. They moved here from boardPlan.ts and positionReadingService.ts,
// which each had their own copy of the isolani.


const STRUCT_PIECE_NOUN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** The square directly in front of a pawn (toward promotion), or null off-board. */
/** Is the piece blockading the passer on `pawnSquare` its side's only cover
 *  of the pawn's path? The path is every square from the blockade to the
 *  queening square; read on the board with the blockader lifted off, so a
 *  line it was masking counts. Pure: chess.js only. */
export function blockaderTied(chess: Chess, pawnSquare: string, pawnColor: Color, front: string): boolean {
  const holder: Color = pawnColor === 'w' ? 'b' : 'w';
  let lifted: Chess;
  try { lifted = new Chess(chess.fen()); } catch { return false; }
  lifted.remove(front as Square);
  const file = pawnSquare[0];
  const fromRank = Number(front[1]);
  const step = pawnColor === 'w' ? 1 : -1;
  const lastRank = pawnColor === 'w' ? 8 : 1;
  for (let r = fromRank; ; r += step) {
    const s = `${file}${r}` as Square;
    const on = lifted.get(s);
    if (on && on.color === holder) return false;
    if (lifted.attackers(s, holder).length > 0) return false;
    if (r === lastRank) break;
  }
  return true;
}

function frontSquare(square: string, color: Color): string | null {
  const file = square[0];
  const rank = Number.parseInt(square[1] ?? '0', 10);
  const nr = color === 'w' ? rank + 1 : rank - 1;
  if (nr < 1 || nr > 8) return null;
  return `${file}${nr}`;
}

/** What blocks a passer's advance: 'clear' (front empty, push it), 'enemy' (a
 *  blockader sits in front — the push is stopped), or 'friendly' (self-blocked).
 *  Board-true via chess.js so the plan never says "push it" on a pawn that can't
 *  move (B#4). Returns the blocker's piece letter when occupied. */
function passerBlock(fen: string, square: string, color: Color): { kind: 'clear' | 'enemy' | 'friendly'; piece?: string } {
  const front = frontSquare(square, color);
  if (!front) return { kind: 'clear' }; // already on the promotion rank — nothing ahead
  try {
    const occ = new Chess(fen).get(front as Square);
    if (!occ) return { kind: 'clear' };
    return { kind: occ.color === color ? 'friendly' : 'enemy', piece: occ.type };
  } catch { return { kind: 'clear' }; }
}

/** The most advanced pawn square in a list, for the given colour. */
function mostAdvanced(squares: string[], color: Color): string | null {
  if (squares.length === 0) return null;
  return [...squares].sort((a, b) => stepsToPromote(a, color) - stepsToPromote(b, color))[0];
}


/**
 * The plan the structure dictates for the STUDENT, or null when the structure
 * has no canonical single plan. Priority: a passed pawn (yours = push, theirs =
 * blockade) outranks an isolani read, because a passer is the more forcing
 * feature.
 */
/**
 * A plan's TEXT and its stable IDENTITY.
 *
 * The plan memory (once `planMemory.stepPlan`, now `planThread.structurePlanEvent`)
 * decided "has the plan changed?" by comparing the
 * rendered SENTENCE, so every plan that names a square which MOVES re-announced
 * itself on each push — "your passed pawn on b5" became "on b6" and read as a
 * brand-new plan. Comparing rendered prose to establish identity is the same
 * anti-pattern as scraping squares back out of a sentence. The `id` names the
 * plan KIND (and the race VERDICT, because a flip genuinely is a new plan); it
 * deliberately omits the square, so advancing the pawn you were told to advance
 * is not a change of plan.
 */
export interface StructurePlanFact {
  text: string;
  id: string;
  /** The plan arc's aim key for the same goal (`planAimKey`), so the structure
   *  trump and the plan thread are one claim (census 9). */
  aim?: string;
  /** The positional read's key for the same idea (`positionalRead` passer
   *  key), so the two lanes that both read one passer are one claim to the
   *  say-once memory (fresh-game walk 2026-09-27: "their passed pawn on h2"
   *  spoken at move 18 by one, at move 21 by the other). */
  ideaKey?: string;
  /** The squares the plan is about (the passer), coupled at emission so the
   *  decider can see "push your d3 pawn" and "escort the d3 pawn" are one
   *  claim (one thread per move, probe 2026-10-17). */
  squares?: string[];
}

/** The text alone — the shape four existing callers want. */
export function structurePlan(fen: string, studentColor: Color): string | null {
  return structurePlanFact(fen, studentColor)?.text ?? null;
}

/** The enemy piece that stops a passer's next push: the push lands where
 *  they win it (SEE), and the first of their pieces covering that square. */
function passerStopper(fen: string, square: string, color: Color): { front: Square; by: Square; piece: PieceSymbol } | null {
  const turned = withMover(fen, color);
  if (!turned) return null;
  let c: Chess;
  try { c = new Chess(turned); } catch { return null; }
  const front = `${square[0]}${Number(square[1]) + (color === 'w' ? 1 : -1)}` as Square;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  try { c.move({ from: square as Square, to: front, promotion: 'q' }); } catch { return null; }
  if (legalSeeGainFor(c.fen(), front, enemy) <= 0) return null;
  const by = c.attackers(front, enemy)[0];
  const piece = by ? c.get(by)?.type : undefined;
  return by && piece ? { front, by, piece } : null;
}

/** `color`'s lead in PIECES (knight/bishop 3, rook 5, queen 9; pawns not
 *  counted) once the side to move cashes its best legal capture (legal SEE):
 *  the piece it takes comes off, and the capturer comes off when the exchange
 *  costs it (a pawn capturer leaves the piece count alone). */
export function settledPieceLead(fen: string, color: Color): number {
  const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let c: Chess;
  try { c = new Chess(fen); } catch { return 0; }
  let lead = 0;
  for (const p of c.board().flat()) if (p && p.type !== 'p' && V[p.type]) lead += (p.color === color ? 1 : -1) * V[p.type];
  const mover = c.turn();
  let best = 0; let shift = 0;
  for (const p of c.board().flat()) {
    if (!p || p.color === mover || p.type === 'k') continue;
    const g = legalSeeGainFor(fen, p.square, mover);
    if (g <= best) continue;
    best = g;
    const took = V[p.type] ?? 0;
    const lost = took - g;
    shift = (p.type === 'p' ? 0 : took) - (lost >= 3 ? lost : 0);
  }
  return lead + (mover === color ? shift : -shift);
}

export function structurePlanFact(fen: string, studentColor: Color): StructurePlanFact | null {
  const s = describeStructure(fen);
  if (!s) return null;
  const opp: Color = studentColor === 'w' ? 'b' : 'w';

  // Passed pawns — the most forcing structural feature. But "push it" is only
  // honest when the pawn can actually advance (B#4): a blockaded passer needs the
  // blockader challenged first, and a self-blocked one needs its path cleared.
  const mine = mostAdvanced(s.pawns.passedPawns[studentColor], studentColor);
  if (mine) {
    const block = passerBlock(fen, mine, studentColor);
    if (block.kind === 'enemy') {
      return { id: 'passer-blockaded-enemy', aim: `plan-aim:passer:${mine[0]}`, ideaKey: `student-passer-${mine[0]}`, squares: [mine], text: `Your passed pawn on ${mine} is a trump, but their ${STRUCT_PIECE_NOUN[block.piece ?? 'p']} blockades it — challenge or dislodge that blockader before it can run.` };
    }
    if (block.kind === 'friendly') {
      return { id: 'passer-blockaded-friendly', aim: `plan-aim:passer:${mine[0]}`, ideaKey: `student-passer-${mine[0]}`, squares: [mine], text: `Your passed pawn on ${mine} is a trump, but your own ${STRUCT_PIECE_NOUN[block.piece ?? 'p']} sits in its path — clear the way before it can advance.` };
    }
    // A RUNNER THAT CANNOT RUN IS NOT A TRUMP (Danya have-check 2026-11-19).
    // Beginner chess strategy #6: their king takes c3 on c2 — "push it" walks
    // it into the king. The double attack #2: d5 "is very weak … a target
    // even when defended", with their queen covering d4 — "push it" drops it.
    const caught = (() => { try { return kingCatchesPasser(new Chess(fen), mine, studentColor, 'now') === true; } catch { return false; } })();
    if (caught) {
      return { id: 'passer-caught', aim: `plan-aim:passer:${mine[0]}`, ideaKey: `student-passer-${mine[0]}`, squares: [mine], text: `Your passed pawn on ${mine} is no runner: their king is close enough to take it.` };
    }
    const stopper = passerStopper(fen, mine, studentColor);
    if (stopper) {
      return { id: 'passer-stopped', aim: `plan-aim:passer:${mine[0]}`, ideaKey: `student-passer-${mine[0]}`, squares: [mine, stopper.front, stopper.by], text: `Your passed pawn on ${mine} can't advance yet: their ${STRUCT_PIECE_NOUN[stopper.piece]} on ${stopper.by} covers ${stopper.front}. For now it needs guarding, not pushing.` };
    }
    // 🚨 THE ELSE-CHAIN DEFECT (found reading the code, 2026-09-17). Everything
    // below used to be unreachable whenever the student had a passer of their
    // own, so with runners on BOTH wings the coach said "push it and make them
    // deal with the promotion" and never once checked whether THEIRS queens
    // first. That is the coach telling you to run a race it has not looked at.
    // The race clause carries its own instruction (push, or stop theirs first),
    // so it REPLACES the bare push rather than sitting beside it.
    //
    // The register is pinned to 'live' by THIS function's own prose — every
    // sentence here is present tense ("is the trump here"), so the caller does
    // not get to choose it. Review gets the retrospective wording through the
    // `[plan-race]` facet instead.
    // ONLY a PASSER race may stand in for the passer plan. Reading real games
    // caught this: at Karpov–Kasparov move 14 White has a passed d-pawn, and an
    // unfiltered race handed back the FILE-collision clause — so the student was
    // told about the c-file and the passed pawn was never mentioned at all. A
    // race replaces this plan only when it is about the very thing this plan is
    // about; the file collision reaches review through its own `[plan-race]`
    // facet, where it sits BESIDE the plan instead of deleting it.
    const race = detectPlanRace(fen, studentColor);
    const raceText = race?.kind === 'passer-race' ? planRaceClause(fen, studentColor, 'live') : null;
    if (race?.kind === 'passer-race' && raceText) {
      return {
        id: `passer-race:${race.youQueenFirst ? 'you' : 'them'}`,
        text: `${openSentence(raceText)}.`,
      };
    }
    return { id: 'passer-mine', aim: `plan-aim:passer:${mine[0]}`, ideaKey: `student-passer-${mine[0]}`, squares: [mine], text: `Your passed pawn on ${mine} is the trump here — push it and make them deal with the promotion.` };
  }
  const theirs = mostAdvanced(s.pawns.passedPawns[opp], opp);
  if (theirs) {
    return { id: 'passer-theirs', ideaKey: `opponent-passer-${theirs[0]}`, squares: [theirs], text: passerTrumpSentence(fen, theirs, false) ?? theirPasserDanger(theirs) };
  }

  // THE ISOLANI — one definition and one sentence, shared with the named
  // structure (census 9: this branch had its own "central isolated pawn"
  // reading, any rank, and its own plan text beside namedPawnStructure's).
  // The student's own isolated pawn first, the named isolani before the
  // broad one; then theirs the same way (the coverage measure caught an
  // opponent's isolani spoken over the student's own isolated e-pawn).
  const iso = isolaniStructure(fen, studentColor);
  const named = iso ? { id: iso.mine ? 'iqp-mine' : 'iqp-theirs', ideaKey: `structure:${iso.name}`, squares: [iso.square], text: `${openSentence(iso.name)} — ${iso.plan}.` } : null;
  if (named && iso?.mine) return named;
  // Any OTHER isolated d- or e-pawn (an enemy d-pawn still on the file, a pawn
  // on the 3rd/6th rank, an e-pawn): not the named isolani with its outposts,
  // but still a pawn no pawn can guard — keep pieces on, or trade toward it.
  const centralFile = (sq: string): boolean => sq[0] === 'd' || sq[0] === 'e';
  // ALREADY AN ENDGAME (Danya, in pursuit of zugzwang #1: "trade pieces and
  // pile onto it" with one rook each): the trades are done, so the plan is
  // the endgame's, never "trade toward it" or "don't drift into it".
  let ending = false;
  try { ending = new Chess(fen).board().flat().filter((p) => p && p.type !== 'p' && p.type !== 'k').length <= 2; } catch { ending = false; }
  // A PIECE UP OR DOWN, THE TRADES ARE THE MATERIAL'S CALL (Danya v4 26ZX
  // 27.axb3: a piece up with an isolated e-pawn, "keep pieces on" was the
  // opposite of the plan): the isolated pawn's advice about trades is said
  // only when the student does not lead by a piece.
  // The lead is the SETTLED one (Danya v4 26ZX game 1, gxf5 with …cxb3 to
  // come): the side to move's best capture is cashed first, so a piece just
  // taken that wins one back next move is no level board.
  const pieceLead = settledPieceLead(fen, studentColor);
  const myIso = pieceLead >= 3 ? undefined : s.pawns.isolatedPawns[studentColor].filter(centralFile)[0];
  if (myIso) {
    return { id: 'iqp-mine', squares: [myIso], text: ending
      ? `Your isolated pawn on ${myIso} is a target in this ending — keep your pieces active around it.`
      : `You're playing with the isolated pawn on ${myIso} — keep pieces on and use the open lines for activity. Don't drift into the endgame where it's a target.` };
  }
  if (named) return named;
  // A pawn to PILE ONTO stands on a file we can use (Danya, the king march #1:
  // White's e3 pawn behind Black's own e5 pawn is no target — no rook or
  // queen of Black's can reach it down the file, and his read is the king's
  // march): our own pawn in front of it on its file shuts the pile off.
  const pileable = (sq: string): boolean => {
    try {
      const ours = new Chess(fen).findPiece({ type: 'p', color: studentColor });
      const r = Number(sq[1]);
      return !ours.some((p) => p[0] === sq[0] && (opp === 'w' ? Number(p[1]) > r : Number(p[1]) < r));
    } catch { return false; }
  };
  const theirIso = s.pawns.isolatedPawns[opp].filter(centralFile).filter(pileable)[0];
  if (theirIso) {
    return { id: 'iqp-theirs', squares: [theirIso], text: ending
      ? `They have an isolated pawn on ${theirIso}, and in an ending like this it is a target: pile onto it.`
      : `They have an isolated pawn on ${theirIso}, so trade pieces and pile onto it: in the endgame it falls.` };
  }

  return null;
}

/** A NAMED PAWN STRUCTURE + its standing plan — Naroditsky's closing lesson
 *  ("catalogue the typical structures from your openings and their plans"). This
 *  is the deterministic proxy for his "we've move-ordered into a French" teaching:
 *  the pawn SKELETON, not the move order, names the family. Recognises the few
 *  clearest, highest-frequency skeletons; returns null otherwise (empty > vague).
 *  Pure pawn geometry (G3). */
export function namedPawnStructure(
  fen: string,
  /** The student's seat — REQUIRED: "you hold the isolani" is seat-relative, and
   *  it used to be hardcoded to White (a Black student was told they held
   *  White's pawn). */
  studentColor: Color,
): { name: string; plan: string } | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const wp = new Set<string>(); const bp = new Set<string>();
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === 'p') (cell.color === 'w' ? wp : bp).add(cell.square);
  }
  const w = (s: string): boolean => wp.has(s);
  const b = (s: string): boolean => bp.has(s);
  // FRENCH / ADVANCE CHAIN — White d4+e5 vs Black d5+e6, the locked chain.
  // A lever is named only while Black still has the pawn to pull it (tabia
  // read 2026-10-29: "you hit d4 with …c5" on a board where …cxd4 cxd4 had
  // taken the c-pawn off): …c5 needs a c-pawn on c7, c6 or c5; …f6 an f-pawn
  // on f7 or f6. With neither, the chain is not this plan's to name.
  if (w('d4') && w('e5') && b('d5') && b('e6')) {
    const c5 = b('c7') || b('c6') || b('c5');
    const f6 = b('f7') || b('f6');
    // SEATED (hand walk 1600, Caro-Kann as Black: "Black hits d4 with …c5").
    const [hit, hold] = studentColor === 'w' ? ['they hit', 'you defend'] : ['you hit', 'they defend'];
    if (c5 && f6) return { name: 'French-type pawn chain', plan: `the break comes at the base of the chain — ${hit} d4 with …c5 and …f6. ${openSentence(hold)} the head on e5 and play on the kingside` };
    if (c5) return { name: 'French-type pawn chain', plan: `the break comes at the base of the chain — ${hit} d4 with …c5. ${openSentence(hold)} the head on e5 and play on the kingside` };
    if (f6) return { name: 'French-type pawn chain', plan: `the break comes at the head of the chain — ${hit} e5 with …f6. ${openSentence(hold)} it and play on the kingside` };
  }
  // CLOSED CENTRE — White d5+e4 vs Black d6+e5. Named by the STRUCTURE, never
  // by an opening: the same chain arises from the Damiano, the Philidor and the
  // Old Indian, and "King's-Indian" in a Damiano (1000 walk 2026-09-27, 4.d5)
  // named an opening the student was not playing. The plan is the chain's own.
  if (w('d5') && w('e4') && b('d6') && b('e5')) {
    // The queenside break is c5 only while c5 is free: with Black's own pawn
    // already on c5 (the Benoni/Czech chain) White breaks with b4 (manual claim
    // check 2026-09-30, item 160: "you break on the queenside with c5" there).
    const qBreak = b('c5') ? 'b4' : 'c5';
    return studentColor === 'w'
      ? { name: 'Closed centre', plan: `the wings decide: they storm the kingside with …f5-f4 and a pawn avalanche. You break on the queenside with ${qBreak}` }
      : { name: 'Closed centre', plan: `the wings decide: you storm the kingside with …f5-f4 and a pawn avalanche. They break on the queenside with ${qBreak}` };
  }
  const iso = isolaniStructure(fen, studentColor);
  if (iso) return { name: iso.name, plan: iso.plan };
  // HANGING PAWNS — the one reader (`hangingPawns`), both seats.
  const hang = hangingPawns(fen);
  if (hang.includes('w')) {
    return studentColor === 'w'
      ? { name: 'You have the hanging pawns', plan: 'they grip the centre and can lunge with d5 or c5 — but if they’re fixed and blockaded they turn into two weaknesses' }
      : { name: 'They have the hanging pawns', plan: 'they grip the centre and threaten a d5 or c5 lunge — provoke and blockade them to make them targets' };
  }
  if (hang.includes('b')) {
    return studentColor === 'w'
      ? { name: 'They have the hanging pawns', plan: 'they grip the centre and threaten a …d4 or …c4 lunge — provoke and blockade them to make them targets' }
      : { name: 'You have the hanging pawns', plan: 'they grip the centre and can lunge with …d4 or …c4 — but if they’re fixed and blockaded they turn into two weaknesses' };
  }
  return null;
}

/** HANGING PAWNS — THE ONE DEFINITION, BOTH SEATS: the c- and d-pawns abreast
 *  on the side's 4th rank (c4+d4 for White, c5+d5 for Black) with no pawn of
 *  theirs on the b- or e-file beside them. The sides that have them, White
 *  first. Read by the named structure and by the cause readers
 *  (`causeReaders`). */
export function hangingPawns(fen: string): Color[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const pawns = { w: new Set<string>(), b: new Set<string>() };
  for (const row of c.board()) for (const cell of row) if (cell && cell.type === 'p') pawns[cell.color].add(cell.square);
  const onFile = (set: Set<string>, file: string): boolean => [...set].some((sq) => sq[0] === file);
  const out: Color[] = [];
  for (const side of ['w', 'b'] as const) {
    const r = side === 'w' ? '4' : '5';
    const set = pawns[side];
    if (set.has(`c${r}`) && set.has(`d${r}`) && !onFile(set, 'b') && !onFile(set, 'e')) out.push(side);
  }
  return out;
}

/** THE ISOLATED QUEEN'S PAWN — the one definition (a lone d-pawn on d4/d5 with
 *  no friendly c- or e-pawn and no enemy d-pawn), its seated name and plan. Read
 *  by the named structure AND the structure trump, so both say one sentence. */
export function isolaniStructure(fen: string, studentColor: Color): { name: string; plan: string; square: string; mine: boolean } | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const wp = new Set<string>(); const bp = new Set<string>();
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === 'p') (cell.color === 'w' ? wp : bp).add(cell.square);
  }
  const fileCount = (set: Set<string>, file: string): number => [...set].filter((s) => s[0] === file).length;
  // ISOLATED QUEEN’S PAWN — a d-pawn with no friendly c- or e-pawns.
  const holder = (white: boolean): string => ((white ? 'w' : 'b') === studentColor ? 'You hold' : 'They hold');
  for (const [set, white] of [[wp, true], [bp, false]] as const) {
    // An isolani is a d4/d5 pawn — its whole plan is the d4/d5 outpost and the
    // central files (Sicilian walk 2026-09-27: "the isolated queen's pawn … the
    // d5/d4 outpost" about a pawn on d3 in a rook ending).
    const dRank = [...set].find((s) => s === (white ? 'd4' : 'd5') || s === (white ? 'd5' : 'd4'));
    // A true isolani: no friendly c/e-pawn, and no enemy d-pawn on the file.
    const enemy = white ? bp : wp;
    // …and exactly ONE d-pawn, standing in the centre (4th or 5th rank): doubled
    // d-pawns on d6 and d4 are not the isolani this plan describes (hand walk
    // 2026-09-30, Ruy 15…exd4), and a pawn still on d6 is not its outpost story.
    const oneCentral = fileCount(set, 'd') === 1 && !!dRank && (dRank[1] === '4' || dRank[1] === '5');
    if (dRank && oneCentral && fileCount(set, 'c') === 0 && fileCount(set, 'e') === 0 && fileCount(enemy, 'd') === 0) {
      // SEATED, AND WHAT TO DO (walk 2026-09-30: "the owner attacks, the
      // blockader trades down" never said which one the student is).
      const front = `${dRank[0]}${Number(dRank[1]) + (white ? 1 : -1)}`;
      const mine = (white ? 'w' : 'b') === studentColor;
      return {
        name: `${holder(white)} the isolated queen’s pawn`, square: dRank, mine,
        plan: mine
          ? `play actively while pieces are on — the isolani gives you open files and the outposts beside it, but every trade makes it weaker, so avoid simplifying`
          : `blockade it on ${front}, ideally with a knight, and trade pieces — every trade makes the pawn weaker, and in the endgame it becomes a target`,
      };
    }
  }
  return null;
}


/** A knight of `me` that reaches, in one jump, an empty square hitting
 *  `target` that no enemy pawn covers — the nearest such knight and square. */
function knightHitSquare(chess: Chess, target: string, me: Color): { from: string; to: string } | null {
  const them: Color = me === 'w' ? 'b' : 'w';
  const jumps = (sq: string): string[] => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
    .map(([df, dr]) => [sq.charCodeAt(0) - 97 + df, Number(sq[1]) + dr]).filter(([fi, r]) => fi >= 0 && fi < 8 && r >= 1 && r <= 8)
    .map(([fi, r]) => `${String.fromCharCode(97 + fi)}${r}`);
  const hitFrom = new Set(jumps(target));
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== me || p.type !== 'n') continue;
    for (const to of jumps(p.square)) {
      if (!hitFrom.has(to) || chess.get(to as Square)) continue;
      const pawnCovered = chess.attackers(to as Square, them).some((a) => chess.get(a)?.type === 'p');
      if (!pawnCovered) return { from: p.square, to };
    }
  }
  return null;
}

/** A pawn of `me` on `target`'s file between it and `me`'s back rank. */
function ownPawnBehind(chess: Chess, target: string, me: Color): boolean {
  const f = target[0]; const r = Number(target[1]);
  for (let x = 1; x <= 8; x += 1) {
    if (me === 'w' ? x >= r : x <= r) continue;
    const p = chess.get(`${f}${x}` as Square);
    if (p && p.type === 'p' && p.color === me) return true;
  }
  return false;
}
