// THE BOARD CAUSES OF THE WHY (the wiring sweep, David 2026-12-18: "a sweep to
// wire in all of the computers"). Every reason a strong coach gives reaches the
// why unit as ONE shape: a cause on the board, the contrast (what the other
// move fails to do, on its own board) and the proving move.
//
// Each reader here wraps a computer the app ALREADY has (never a second copy)
// and asks it the contrastive question: does the GOOD move do this, and the
// OTHER move not? (`good`: the better move on a correction, the student's own
// move on a decision; `other`: the move they played, or the move a player at
// their rating weighs.) The fact is read on each move's own board; the proof is
// the good move itself (ply 0 of its line), so `lineTrust` names it as near.
//
// Words are players' words, from the student's seat, with no counts and no
// lists. Three forms per cause so every surface words the SAME fact:
//   job        — what the good move does, present, no subject, never its own
//                landing square ("stops their …c5 break");
//   failsPast  — what the other move did instead ("left your king on g1 less
//                sheltered");
//   failsWould — the same, after "would" ("leave your king on g1 less sheltered").
// Stakes are a fixed table below a pawn (100): a board cause never outranks a
// mate or settled material the line shows; among themselves they rank by how
// much each usually costs. PURE: chess.js and the existing readers.
import { Chess, type Color, type Move, type Square } from 'chess.js';
import type { ConceptId } from './conceptNames';
import { homeMinorCount, isMinorAtHome } from './development';
import { findPassedPawns, findOpenFiles, computeTerritory, kingSafetyRead, legalSeeGainFor } from './positionReadingService';
import { phaseOfFen, type Phase } from './boardConcepts';
import { centreDistance } from '../utils/centreDistance';
import { activity, biggestShift } from './positionalReason';
import { breakStopped } from './breakTiming';
import { castlingTakenAway } from './castlingTakenAway';
import { intoTheirCamp } from './intoTheirCamp';
import { pressureOf } from './targetSelector';
import { counterThreat } from './counterThreat';
import { backRankWeakness, loadedDiscovery } from './kingSiege';
import { shoulderOn } from './shoulderRead';
import { blockade } from './blockade';
import { pieceCage } from './pieceCage';
import { lineCut } from './lineCut';
import { pieceOutFirst } from './pieceOutFirst';
import { knightSquareTaken } from './knightSquareTaken';
import { guardThinned } from './guardThinned';
import { rookBlocksPasser } from './rookBlocksPasser';
import { routePileOn } from './routePileOn';
import { pawnMajority } from './pawnMajority';
import { moveStops } from './moveStops';
import { tradeOfferAt } from './tradeOffer';
import { fileTradeAt } from './fileTrade';
import { minorMatchupOn } from './minorMatchup';
import { defenderTradeBy } from './keyDefender';
import { isOutpost } from './outpost';
import { queenNet } from './queenNet';
import { boxedPiece } from './boxedPiece';
import { newTiedDefender } from './tiedDefender';
import { findPinBreaks } from './pinBreak';
import { opensCheck } from './opensCheck';
import { detectLatentDanger } from './latentDanger';
import { kickAfterRecapture } from './kickMap';
import { captureChoice } from './captureChoice';
import { cPawnShut } from './cPawnShut';
import { rookOnSeventh } from './reviewTeachingPoints';
import { oppositionTaken } from './oppositionRead';
import { kingCourse, outsidePasserDecoy, findBreakthrough, spareTempoWasted } from './endgamePawnReads';
import { shieldAim } from './shieldAim';
import { trickSidestepped, forkTrickFor } from './forkTrick';
import { findQueenGrabTraps } from './queenGrabTrap';
import { detectCentralKingDanger } from './kingSafety';
import { findWeakPawns, findPawnLeftHoles, findColorComplexWeakness, findMinorityAttack, findPawnBreaks, findRookLift, findKnightReroute, findXrays, asIfToMove } from './positionReadingService';
import { recaptureRookJoins } from './tradeQuality';
import { pieceWish } from './pieceWish';
import { captureOrder } from './captureOrder';
import { takesFirst } from './inBetweenMove';
import { falseAlarm } from './falseAlarm';
import { patternFails } from './patternFails';
import { deflectionOn } from './deflection';
import { desperadoAt } from './desperado';
import { poisonedPiece } from './poisonedPiece';
import { chainBase } from './chainBase';
import { kingRace } from './kingRace';
import { andList, withArticle } from '../utils/andList';
import { secondAttacker } from './secondAttacker';
import { ownThreat } from './ownThreat';
import { outOfReach } from './outOfReach';
import { pawnCutsGuard } from './pawnLines';
import { pinnedPawnGuard } from './pinnedPawnGuard';
import { queenHunt } from './queenHunt';
import { castlingWing } from './castlingWing';
import { promotionPlayed } from './promotionChoice';
import { wingWithoutPieces } from './wingWithoutPieces';
import { kingBoxMove } from './kingBox';
import { bothSaved } from './bothSaved';
import { pinStrain, pinComing } from './pinPressure';
import { tensionReleased } from './tensionRelease';
import { tradeKeptAt } from './tradeKept';

/** The readers, one row each: a new reader fails to compile until it has its
 *  concept and its stakes. */
export type WhyCauseReader =
  | 'development' | 'king-shelter' | 'castling-taken' | 'open-file' | 'into-camp'
  | 'endgame-king' | 'passed-pawn' | 'break-stopped' | 'pressure' | 'piece-activity'
  | 'their-piece-freed' | 'space' | 'counter-threat' | 'back-rank' | 'cut-off'
  // Round 2 (the census, highest teaching value first).
  | 'prophylaxis' | 'blockade' | 'key-defender' | 'outpost' | 'minor-matchup' | 'simplify' | 'file-trade'
  | 'route-pile-on' | 'guard-thinned' | 'rook-behind-passer' | 'pawn-majority' | 'piece-cage'
  | 'piece-out-first' | 'line-cut' | 'knight-square'
  // Round 3 (the census, patterns by name first: tactics, structure, endgame technique).
  | 'queen-net' | 'boxed-piece' | 'tied-defender' | 'pin-break' | 'opens-check' | 'latent-pin' | 'kick'
  | 'capture-choice' | 'c-pawn-shut' | 'rook-seventh' | 'opposition' | 'king-course' | 'outside-decoy'
  | 'breakthrough' | 'spare-tempo'
  // Round 4 (the census in the persona's order: patterns by name, the why
  // behind the move — structure, squares, plans — and technique).
  | 'shield-aim' | 'x-ray' | 'fork-trick' | 'queen-grab-trap' | 'central-king' | 'pawn-damage' | 'hole' | 'colour-complex'
  | 'minority-attack' | 'own-break' | 'rook-lift' | 'knight-reroute' | 'piece-wish' | 'recapture-file' | 'rook-joins'
  // Round 5 (the census in the persona's order: the tactics that need the
  // read's other lines or their last move, then structure, then technique).
  | 'capture-order' | 'takes-first' | 'false-alarm' | 'pattern-fails' | 'deflection' | 'desperado' | 'poisoned-piece'
  | 'chain-base' | 'king-race'
  // Round 7 (the census's one-move board readers: the count and the threat,
  // the guard cut or pinned, the hunted queen, the promotion, then the king's
  // wing, the safe square and the box).
  | 'second-attacker' | 'own-threat' | 'guard-cut' | 'pinned-guard' | 'queen-hunt' | 'promotion-choice' | 'both-saved'
  | 'loaded-discovery' | 'castling-wing' | 'out-of-reach' | 'wing-without-pieces' | 'king-box'
  // Round 8 (the pin and its jobs, the kick into a pin, then the trade kept
  // and the tension kept).
  | 'pin-strain' | 'pin-coming' | 'trade-kept' | 'tension-kept';

export const READER_CONCEPT: Readonly<Record<WhyCauseReader, ConceptId>> = {
  development: 'board:development',
  'king-shelter': 'board:king-shield',
  'castling-taken': 'board:king-safety',
  'open-file': 'board:open-file',
  'into-camp': 'board:infiltration',
  'endgame-king': 'board:active-king',
  'passed-pawn': 'board:passed-pawn',
  'break-stopped': 'board:pawn-break',
  pressure: 'board:weak-pawn',
  'piece-activity': 'board:piece-activity',
  'their-piece-freed': 'board:piece-activity',
  space: 'board:space',
  'counter-threat': 'board:counter-threat',
  'back-rank': 'board:back-rank',
  'cut-off': 'board:cut-off',
  prophylaxis: 'board:prophylaxis',
  blockade: 'board:blockade',
  'key-defender': 'board:key-defender',
  outpost: 'board:outpost',
  'minor-matchup': 'board:minor-matchup',
  simplify: 'board:simplify',
  'file-trade': 'board:open-file',
  'route-pile-on': 'board:piece-route',
  'guard-thinned': 'board:loose-piece',
  'rook-behind-passer': 'board:passed-pawn',
  'pawn-majority': 'board:pawn-majority',
  'piece-cage': 'board:trapped-piece',
  'piece-out-first': 'board:bad-bishop',
  'line-cut': 'board:piece-activity',
  'knight-square': 'board:development',
  'queen-net': 'board:trapped-piece',
  'boxed-piece': 'board:trapped-piece',
  'tied-defender': 'motif:overload',
  'pin-break': 'motif:pin',
  'opens-check': 'motif:discovered-check',
  'latent-pin': 'motif:pin',
  kick: 'board:tempo',
  'capture-choice': 'board:outpost',
  'c-pawn-shut': 'board:pawn-centre',
  'rook-seventh': 'board:seventh-rank',
  opposition: 'board:opposition',
  'king-course': 'board:active-king',
  'outside-decoy': 'board:outside-passer',
  breakthrough: 'board:breakthrough',
  'spare-tempo': 'board:tempo',
  'shield-aim': 'motif:x-ray',
  'x-ray': 'motif:x-ray',
  'fork-trick': 'motif:fork',
  'queen-grab-trap': 'board:trapped-piece',
  'central-king': 'board:king-in-centre',
  'pawn-damage': 'board:weak-pawn',
  hole: 'board:hole',
  'colour-complex': 'board:colour-complex',
  'minority-attack': 'board:minority-attack',
  'own-break': 'board:pawn-break',
  'rook-lift': 'board:rook-lift',
  'knight-reroute': 'board:piece-route',
  'piece-wish': 'board:piece-activity',
  'recapture-file': 'board:open-file',
  'rook-joins': 'board:piece-activity',
  'capture-order': 'board:move-order',
  'takes-first': 'motif:zwischenzug',
  'false-alarm': 'board:false-alarm',
  'pattern-fails': 'board:pattern-fails',
  deflection: 'motif:deflection',
  desperado: 'board:desperado',
  'poisoned-piece': 'board:poisoned-piece',
  'chain-base': 'board:pawn-chain',
  'king-race': 'board:active-king',
  'second-attacker': 'board:counting',
  'own-threat': 'board:threat',
  'guard-cut': 'motif:interference',
  'pinned-guard': 'motif:pin',
  'queen-hunt': 'board:trapped-piece',
  'promotion-choice': 'motif:promotion',
  'both-saved': 'board:loose-piece',
  'loaded-discovery': 'motif:discovered-check',
  'castling-wing': 'board:king-safety',
  'out-of-reach': 'board:safe-square',
  'wing-without-pieces': 'board:pawn-break',
  'king-box': 'board:cut-off',
  'pin-strain': 'motif:pin',
  'pin-coming': 'motif:pin',
  'trade-kept': 'board:simplify',
  'tension-kept': 'board:tension',
};
/** WHAT KIND OF FACT EACH READER STATES: a TACTIC (a piece hit, a threat, a
 *  pin, a mating net, a pawn that queens) or a POSITIONAL edge. In a decided
 *  game a positional edge is silent (the contested gate: a swing inside a
 *  decided game means nothing); a tactic can still win or save it. */
export const READER_KIND: Readonly<Record<WhyCauseReader, 'tactical' | 'positional'>> = {
  development: 'positional', 'king-shelter': 'positional', 'castling-taken': 'positional', 'open-file': 'positional', 'into-camp': 'positional',
  'endgame-king': 'positional', 'passed-pawn': 'positional', 'break-stopped': 'positional', pressure: 'positional', 'piece-activity': 'positional',
  'their-piece-freed': 'positional', space: 'positional', 'counter-threat': 'tactical', 'back-rank': 'tactical', 'cut-off': 'positional',
  prophylaxis: 'positional', blockade: 'positional', 'key-defender': 'positional', outpost: 'positional', 'minor-matchup': 'positional', simplify: 'positional',
  'file-trade': 'positional', 'route-pile-on': 'positional', 'guard-thinned': 'tactical', 'rook-behind-passer': 'positional', 'pawn-majority': 'positional',
  'piece-cage': 'positional', 'piece-out-first': 'positional', 'line-cut': 'positional', 'knight-square': 'positional',
  'queen-net': 'tactical', 'boxed-piece': 'tactical', 'tied-defender': 'tactical', 'pin-break': 'tactical', 'opens-check': 'tactical', 'latent-pin': 'tactical',
  kick: 'positional', 'capture-choice': 'positional', 'c-pawn-shut': 'positional', 'rook-seventh': 'positional', opposition: 'positional',
  'king-course': 'positional', 'outside-decoy': 'positional', breakthrough: 'tactical', 'spare-tempo': 'positional',
  'shield-aim': 'tactical', 'x-ray': 'tactical', 'fork-trick': 'tactical', 'queen-grab-trap': 'tactical',
  'central-king': 'positional', 'pawn-damage': 'positional', hole: 'positional', 'colour-complex': 'positional', 'minority-attack': 'positional',
  'own-break': 'positional', 'rook-lift': 'positional', 'knight-reroute': 'positional', 'piece-wish': 'positional', 'recapture-file': 'positional', 'rook-joins': 'positional',
  'capture-order': 'tactical', 'takes-first': 'tactical', 'false-alarm': 'tactical', 'pattern-fails': 'tactical', deflection: 'tactical',
  desperado: 'tactical', 'poisoned-piece': 'tactical', 'chain-base': 'positional', 'king-race': 'positional',
  'second-attacker': 'tactical', 'own-threat': 'tactical', 'guard-cut': 'tactical', 'pinned-guard': 'tactical', 'queen-hunt': 'tactical',
  'promotion-choice': 'tactical', 'both-saved': 'tactical', 'loaded-discovery': 'tactical',
  'castling-wing': 'positional', 'out-of-reach': 'positional', 'wing-without-pieces': 'positional', 'king-box': 'positional',
  'pin-strain': 'tactical', 'pin-coming': 'tactical', 'trade-kept': 'positional', 'tension-kept': 'positional',
};
/** Below a pawn (100): never above what the line's material proves. */
export const READER_STAKES: Readonly<Record<WhyCauseReader, number>> = {
  'king-shelter': 90, 'counter-threat': 90, 'back-rank': 85, 'cut-off': 75, 'break-stopped': 80, 'passed-pawn': 80,
  'castling-taken': 70, 'endgame-king': 70, pressure: 70, 'into-camp': 65,
  development: 60, 'open-file': 60, 'piece-activity': 50, 'their-piece-freed': 50, space: 40,
  prophylaxis: 85, 'guard-thinned': 80, blockade: 75, 'key-defender': 75, 'rook-behind-passer': 70, simplify: 70,
  'minor-matchup': 65, outpost: 65, 'piece-cage': 65, 'pawn-majority': 60, 'route-pile-on': 60, 'file-trade': 55,
  'piece-out-first': 55, 'knight-square': 50, 'line-cut': 45,
  'queen-net': 95, breakthrough: 95, 'boxed-piece': 85, opposition: 85, 'tied-defender': 80, 'pin-break': 80, 'opens-check': 80,
  'outside-decoy': 80, 'latent-pin': 75, 'spare-tempo': 75, 'king-course': 70, 'capture-choice': 65, 'rook-seventh': 65, kick: 60,
  'c-pawn-shut': 55,
  'queen-grab-trap': 95, 'fork-trick': 85, 'central-king': 80, 'shield-aim': 75, 'x-ray': 70, 'pawn-damage': 65, 'hole': 60, 'colour-complex': 60,
  'minority-attack': 60, 'own-break': 60, 'recapture-file': 55, 'rook-joins': 55, 'rook-lift': 50, 'knight-reroute': 50, 'piece-wish': 45,
  'capture-order': 95, 'takes-first': 90, deflection: 90, desperado: 90, 'pattern-fails': 90, 'poisoned-piece': 85, 'false-alarm': 80,
  'king-race': 85, 'chain-base': 60,
  'queen-hunt': 95, 'promotion-choice': 95, 'both-saved': 90, 'second-attacker': 85, 'own-threat': 85, 'guard-cut': 85, 'loaded-discovery': 85,
  'pinned-guard': 80, 'king-box': 75, 'castling-wing': 70, 'wing-without-pieces': 55, 'out-of-reach': 50,
  'pin-coming': 85, 'pin-strain': 80, 'trade-kept': 65, 'tension-kept': 60,
};

export interface BoardCause {
  reader: WhyCauseReader;
  concept: ConceptId;
  stakesCp: number;
  /** The square the cause is about, on the board it is read on. */
  square: string | null;
  job: string;
  failsPast: string;
  failsWould: string;
  /** The job says HOW the good move does it (a piece, a square, a file), not
   *  only the failure turned round — only then is it said as the contrast. */
  mechanism: boolean;
}

const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

interface Side { san: string; uci: string; move: Move; board: Chess }
/** A read of the board before the move (White's view), best first. */
export interface LineRead { evaluation: number; mate?: number | null; moves: readonly string[] }
/** WHAT THE READERS BEYOND THE TWO LINES NEED (round 5): the read's other
 *  lines on the board before the move, and their last move — the one that
 *  made the board. REQUIRED of every caller; null where the surface has none
 *  (a reader that needs it is then silent, never guessing). */
export interface BoardContext {
  reads: readonly LineRead[] | null;
  prior: { fenBefore: string; san: string } | null;
}
/** No read beyond the two lines, no last move. */
export const NO_BOARD_CONTEXT: BoardContext = Object.freeze({ reads: null, prior: null });
interface Ctx { fen: string; mover: Color; them: Color; phase: Phase; good: Side; other: Side; goodLine: readonly string[]; otherLine: readonly string[];
  /** What the other move costs against the good one (null: unknown). */
  costCp: number | null;
  /** The read's lines, best first (null: none). */
  reads: readonly LineRead[] | null;
  /** Their last move (null: unknown). */
  prior: { fenBefore: string; san: string } | null }

function side(fen: string, uci: string): Side | null {
  try {
    const board = new Chess(fen);
    const move = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return move ? { san: move.san, uci, move, board } : null;
  } catch { return null; }
}
function kingOf(c: Chess, color: Color): Square | null {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}
const dots = (c: Ctx, san: string): string => `${c.them === 'b' ? '…' : ''}${san}`;
const tryMove = (fen: string, m: { from: string; to: string }): Chess | null => {
  try { const c = new Chess(fen); return c.move(m) ? c : null; } catch { return null; }
};

/** Either move takes something: a capture's reason is the trade, and the
 *  room, space or freedom read after it is its side effect (real games:
 *  Nxd5, …Nxd4 against …fxe4, …f6 against …Rxh4). */
const eitherCaptures = (c: Ctx): boolean => !!c.good.move.captured || !!c.other.move.captured;
/** `color` could castle on `wing` with the move, on this board. */
function castlesNow(b: Chess, color: Color, wing: 'k' | 'q'): boolean {
  const f = b.fen().split(' '); f[1] = color; f[3] = '-';
  try { return new Chess(f.join(' ')).moves({ verbose: true }).some((m) => (wing === 'k' ? m.isKingsideCastle() : m.isQueensideCastle())); } catch { return false; }
}
/** The double aim at their king's pawn, read with your side to move. */
function aimOf(b: Chess, mover: Color): ReturnType<typeof shieldAim> {
  const f = asIfToMove(b.fen(), mover);
  const a = f ? shieldAim(f) : null;
  return a && a.attacker === mover ? a : null;
}
/** Their pawn the pawn on `sq` hits (diagonally ahead), if any. */
function diagonalPawnTarget(b: Chess, sq: Square, mover: Color): string | null {
  const dir = mover === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const f = sq.charCodeAt(0) + df; const r = Number(sq[1]) + dir;
    if (f < 97 || f > 104 || r < 1 || r > 8) continue;
    const t = `${String.fromCharCode(f)}${r}` as Square;
    const p = b.get(t);
    if (p && p.type === 'p' && p.color !== mover) return t;
  }
  return null;
}
/** The legal moves of the piece on `sq`, as if its side were to move. */
function movesOf(b: Chess, sq: Square): number {
  const p = b.get(sq);
  if (!p) return 0;
  const f = b.fen().split(' '); f[1] = p.color; f[3] = '-';
  try { return new Chess(f.join(' ')).moves({ square: sq }).length; } catch { return 0; }
}
/** The board after a move, and after the reply when that reply takes back
 *  on the move's square (a trade read when it is over). */
function afterTrade(s: Side, line: readonly string[]): string {
  const r = line[1];
  if (!s.move.captured || !r || r.slice(2, 4) !== s.move.to) return s.board.fen();
  const b = tryMove(s.board.fen(), { from: r.slice(0, 2), to: r.slice(2, 4) });
  return b ? b.fen() : s.board.fen();
}
/** The piece on `from` now reaches `to` (the square another unit left),
 *  as if its side were to move. */
function reaches(b: Chess, from: Square, to: Square): boolean {
  const p = b.get(from);
  if (!p) return false;
  const f = b.fen().split(' '); f[1] = p.color; f[3] = '-';
  try { return new Chess(f.join(' ')).moves({ square: from, verbose: true }).some((m) => m.to === to); } catch { return false; }
}
/** The opponent plays `uci` in the other line's first moves (theirs: the odd
 *  plies, ply 0 being the other move). */
function theyPlayInLine(otherLine: readonly string[], uci: string): boolean {
  for (let k = 1; k < Math.min(otherLine.length, 7); k += 2) if (otherLine[k]?.slice(0, 4) === uci) return true;
  return false;
}
/** Their pieces come at `king`'s king inside the line: a check, or a piece of
 *  theirs moved to hit a square next to the king. */
function kingAttackedInLine(fen: string, line: readonly string[], king: Color): boolean {
  const c = new Chess(fen);
  for (const u of line) {
    let m: Move | null = null;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
    if (!m) return false;
    if (m.color === king) continue;
    if (c.inCheck()) return true;
    const k = kingOf(c, king);
    if (!k || m.piece === 'k') continue;
    for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) {
      if (!df && !dr) continue;
      const f = k.charCodeAt(0) + df; const r = Number(k[1]) + dr;
      if (f < 97 || f > 104 || r < 1 || r > 8) continue;
      if (c.attackers(`${String.fromCharCode(f)}${r}` as Square, m.color).includes(m.to)) return true;
    }
  }
  return false;
}

type Reader = (c: Ctx) => (Omit<BoardCause, 'reader' | 'concept' | 'stakesCp'> & { concept?: ConceptId }) | null;

const READERS: Readonly<Record<WhyCauseReader, Reader>> = {
  // DEVELOPMENT (opening): the good move brings a minor off its home square,
  // and the other leaves one more at home.
  development: (c) => {
    if (c.phase !== 'opening') return null;
    if (!isMinorAtHome(c.good.move.piece, c.mover, c.good.move.from)) return null;
    if (homeMinorCount(c.other.board, c.mover) - homeMinorCount(c.good.board, c.mover) < 1) return null;
    return { square: c.good.move.from, job: `develops your ${NAME[c.good.move.piece]}`, failsPast: 'left a minor piece at home', failsWould: 'leave a minor piece at home', mechanism: true };
  },
  // KING SHELTER (not the endgame): the one shelter read (`kingSafetyRead`),
  // the same count the positional reader weighs.
  'king-shelter': (c) => {
    if (c.phase === 'endgame') return null;
    const ko = kingSafetyRead(c.other.board.fen(), c.mover); const kg = kingSafetyRead(c.good.board.fen(), c.mover);
    const ks = (k: typeof ko): number => (k ? (3 - k.shieldPawns) + k.openFilesNearKing.length + (k.inCenter ? 1 : 0) : 0);
    if (!ko || !kg || ks(ko) - ks(kg) < 1) return null;
    const ksq = kingOf(c.other.board, c.mover);
    if (!ksq) return null;
    const castles = /^O-O/.test(c.good.san) || (ko.inCenter && !kg.inCenter);
    // A king in the centre after both moves has no shield to keep: a pawn or a
    // file "by" it is not its shelter (real games: fxe5 and f4 with the king
    // on e1, "less sheltered").
    if (!castles && ko.inCenter && kg.inCenter) return null;
    // The line must show it: after the other move their pieces come at the
    // king — a check, or a piece of theirs moved to hit a square next to it — inside the
    // line read. A shield pawn pushed with nothing coming is not the reason
    // (real games: …f5, …g5, …Kf7 with no attack in the line).
    if (!castles && !kingAttackedInLine(c.other.board.fen(), c.otherLine.slice(1, 7), c.mover)) return null;
    // HOW the good move shelters it: the one part of the read that differs.
    const job = castles ? 'gets your king out of the centre'
      : kg.shieldPawns > ko.shieldPawns ? 'keeps the pawns in front of your king'
      : kg.openFilesNearKing.length < ko.openFilesNearKing.length ? 'keeps the files by your king closed' : 'keeps your king sheltered';
    return { ...(job === 'gets your king out of the centre' ? { concept: 'board:king-in-centre' as const } : {}), square: ksq, job, failsPast: `left your king on ${ksq} less sheltered`, failsWould: `leave your king on ${ksq} less sheltered`, mechanism: job !== 'keeps your king sheltered' };
  },
  // THEIR CASTLING TAKEN AWAY (`castlingTakenAway`): the good move covers a
  // square their king must cross; the other move does not.
  'castling-taken': (c) => {
    const t = castlingTakenAway(c.fen, c.good.san, c.mover);
    if (!t || t.ownGoal || t.denied !== c.them) return null;
    const o = castlingTakenAway(c.fen, c.other.san, c.mover);
    if (o && o.key === t.key) return null;
    const wing = t.wing === 'k' ? 'short' : 'long';
    // "Let their king castle" only where it could, on their move after the
    // other one: nothing of theirs still between king and rook (real games:
    // …Bb7, "let their king castle short" with their bishop on f1).
    if (!castlesNow(c.other.board, c.them, t.wing)) return null;
    return { square: t.squares[t.squares.length - 1] ?? null, job: 'covers a square their king must cross to castle', failsPast: `let their king castle ${wing}`, failsWould: `let their king castle ${wing}`, mechanism: true };
  },
  // A ROOK TO THE OPEN FILE (`findOpenFiles`): the good move puts a rook on an
  // open or half-open file it was not on; the other leaves no rook there.
  'open-file': (c) => {
    if (c.good.move.piece !== 'r') return null;
    const files = findOpenFiles(c.good.board.fen());
    const semi = c.mover === 'w' ? files.whiteSemiOpen : files.blackSemiOpen;
    const onFile = (f: string): boolean => files.open.includes(f) || semi.includes(f);
    const f = c.good.move.to[0];
    if (!onFile(f) || c.good.move.from[0] === f) return null;
    const rookOn = (b: Chess): boolean => b.board().some((row) => row.some((p) => !!p && p.type === 'r' && p.color === c.mover && p.square[0] === f));
    if (rookOn(c.other.board)) return null;
    const kind = files.open.includes(f) ? 'open' : 'half-open';
    // Your rook kept off it — never "left to them": a file half-open for you
    // is one they cannot use (real games: "left the half-open a-file to them"
    // with their own pawn on a2).
    return { square: null, job: `puts your rook on the ${kind} ${f}-file`, failsPast: `kept your rook off the ${kind} ${f}-file`, failsWould: `keep your rook off the ${kind} ${f}-file`, mechanism: true };
  },
  // INTO THEIR CAMP (`intoTheirCamp`): the good move gets a piece into their
  // half where it hits what they cannot keep, or doubles rooks on the
  // seventh; the other move gets no piece in.
  'into-camp': (c) => {
    const r = intoTheirCamp(c.fen, c.good.san);
    if (!r || (r.kind !== 'infiltration' && r.kind !== 'seventh-doubled')) return null;
    const o = intoTheirCamp(c.fen, c.other.san);
    if (o && (o.kind === 'infiltration' || o.kind === 'seventh-doubled')) return null;
    if (r.kind === 'seventh-doubled') return { square: null, job: 'doubles your rooks on the seventh rank', failsPast: 'kept your rooks off the seventh rank', failsWould: 'keep your rooks off the seventh rank', mechanism: false };
    const pn = NAME[r.moved.piece] ?? 'piece';
    return { square: null, job: `gets your ${pn} into their camp`, failsPast: `kept your ${pn} out of their camp`, failsWould: `keep your ${pn} out of their camp`, mechanism: false };
  },
  // THE ENDGAME KING (`centreDistance`): the good move is a king step toward
  // the centre; after the other the king stands further out.
  'endgame-king': (c) => {
    if (c.phase !== 'endgame' || c.good.move.piece !== 'k') return null;
    // Beside a capture the trade is the reason (real games: …Bxe4 against …Kc7).
    if (eitherCaptures(c)) return null;
    const kg = kingOf(c.good.board, c.mover); const ko = kingOf(c.other.board, c.mover);
    if (!kg || !ko || centreDistance(ko) - centreDistance(kg) < 1) return null;
    // "Far from the centre" only when it is: a king one step off it (d6) is
    // not far (real games, Re7 against Kd5).
    if (centreDistance(ko) < 2) return null;
    return { square: ko, job: 'brings your king toward the centre', failsPast: `left your king on ${ko}, far from the centre`, failsWould: `leave your king on ${ko}, far from the centre`, mechanism: false };
  },
  // A PASSED PAWN (`findPassedPawns`) the good move makes and keeps: one more
  // passer than after the other move, and not simply lost on its square.
  'passed-pawn': (c) => {
    const pg = findPassedPawns(c.good.board.fen(), c.mover);
    const po = new Set(findPassedPawns(c.other.board.fen(), c.mover));
    const fresh = pg.filter((s) => !po.has(s) && legalSeeGainFor(c.good.board.fen(), s, c.them) <= 0);
    if (fresh.length === 0 || pg.length <= po.size) return null;
    return { square: fresh[0], job: `makes you a passed pawn on the ${fresh[0][0]}-file`, failsPast: 'gave you no passed pawn', failsWould: 'give you no passed pawn', mechanism: true };
  },
  // THEIR PAWN BREAK STOPPED (`breakStopped`): the good move takes their break
  // away; after the other move the same break is legal and keeps its pawn.
  'break-stopped': (c) => {
    const s = breakStopped(c.fen, c.good.san);
    if (!s) return null;
    const after = tryMove(c.other.board.fen(), s.brk);
    if (!after || legalSeeGainFor(after.fen(), s.brk.to, c.mover) >= 1) return null;
    // The line must show it: they play the break after the other move (real
    // games: …h6 against …c5, "let their c-pawn come forward", where the line
    // never plays c5).
    if (!theyPlayInLine(c.otherLine, `${s.brk.from}${s.brk.to}`)) return null;
    // When the good move lands on the break's own square (…c5 against c4-c5),
    // the break is named by its pawn, never by the square: Learn never says
    // the better move's landing square (real games, step 1).
    if (s.brk.to === c.good.move.to) {
      const pawn = `${s.brk.from[0]}-pawn`;
      return { square: null, job: `gets there before their ${pawn} can`, failsPast: `let their ${pawn} come forward`, failsWould: `let their ${pawn} come forward`, mechanism: true };
    }
    const brk = dots(c, s.brk.san);
    const job = s.how === 'illegal' ? `blocks their ${brk} break` : `makes their ${brk} break lose the pawn`;
    return { square: s.brk.to, job, failsPast: `let them play ${brk}`, failsWould: `let them play ${brk}`, mechanism: true };
  },
  // PRESSURE ON A WEAK PAWN (`pressureOf`): the good move brings a heavy piece
  // onto the file of their isolated or backward pawn; the other adds nothing there.
  pressure: (c) => {
    const p = pressureOf(c.fen, c.good.san, c.goodLine.slice(1));
    if (!p) return null;
    const o = pressureOf(c.fen, c.other.san, c.otherLine.slice(1));
    if (o && o.target === p.target) return null;
    const why = p.why === 'isolated' ? 'isolated ' : p.why === 'backward' ? 'backward ' : '';
    // "onto the file" only when the piece lands on the pawn's file; on a rank
    // or a diagonal it is brought to bear (the real board, step 1).
    const how = p.moved.to[0] === p.target[0] ? 'onto the file of' : 'to bear on';
    return { square: p.target, job: `brings your ${NAME[p.moved.piece]} ${how} their ${why}pawn on ${p.target}`, failsPast: `left their ${why}pawn on ${p.target} alone`, failsWould: `leave their ${why}pawn on ${p.target} alone`, mechanism: true };
  },
  // YOUR PIECE'S ROOM (`positionalReason.biggestShift` + `activity`, the bars
  // the positional reader uses): one of your pieces has much less room after
  // the other move. No counts: the gap decides the words.
  'piece-activity': (c) => {
    if (eitherCaptures(c)) return null;
    const mine = biggestShift(c.fen, c.other.san, c.other.board, c.good.san, c.good.board, c.mover);
    if (!mine || mine.gap < 3 || activity(c.good.board, c.mover) - activity(c.other.board, c.mover) < 4) return null;
    // "Shut in" only when the piece truly has almost no moves; a queen with
    // room to spare is never the reason (real games: "your queen on e7 shut
    // in" with nine squares).
    const shut = movesOf(c.other.board, mine.at) <= 3;
    if (mine.type === 'q' && !shut) return null;
    const how = shut ? 'shut in' : 'with less room';
    const pn = NAME[mine.type] ?? 'piece';
    // HOW the good move frees it, when the board shows it: another unit steps
    // off the piece's line (…e5 for the bishop on c8) — said as the contrast.
    const opens = c.good.move.from !== mine.at && c.good.board.get(mine.at)?.type === mine.type
      && reaches(c.good.board, mine.at, c.good.move.from);
    if (opens) return { square: mine.at, job: `opens the line for your ${pn}`, failsPast: `left your ${pn} on ${mine.at} ${how}`, failsWould: `leave your ${pn} on ${mine.at} ${how}`, mechanism: true };
    return { square: mine.at, job: `keeps your ${pn} free`, failsPast: `left your ${pn} on ${mine.at} ${how}`, failsWould: `leave your ${pn} on ${mine.at} ${how}`, mechanism: false };
  },
  // THEIR PIECE FREED: the other move gives one of their boxed pieces room.
  'their-piece-freed': (c) => {
    if (eitherCaptures(c)) return null;
    const theirs = biggestShift(c.fen, c.good.san, c.good.board, c.other.san, c.other.board, c.them);
    if (!theirs || theirs.gap < 3 || activity(c.other.board, c.them) - activity(c.good.board, c.them) < 4) return null;
    const pn = NAME[theirs.type] ?? 'piece';
    // "Freed" only when their side got more room than on the board before;
    // otherwise the good move is the one that boxes it (Ne6 against the
    // bishop on d7), and the other move just left it as it was.
    const freed = activity(c.other.board, c.them) > activity(new Chess(c.fen), c.them);
    return freed
      ? { square: theirs.at, job: `keeps their ${pn} on ${theirs.at} boxed in`, failsPast: `freed their ${pn} on ${theirs.at}`, failsWould: `free their ${pn} on ${theirs.at}`, mechanism: false }
      : { square: theirs.at, job: `boxes in their ${pn} on ${theirs.at}`, failsPast: `left their ${pn} on ${theirs.at} free`, failsWould: `leave their ${pn} on ${theirs.at} free`, mechanism: false };
  },
  // SPACE (`computeTerritory`), past the positional reader's bar of two.
  space: (c) => {
    if (eitherCaptures(c)) return null;
    const sp = (b: Chess): number => { const t = computeTerritory(b.fen()); return c.mover === 'w' ? t.white - t.black : t.black - t.white; };
    if (sp(c.good.board) - sp(c.other.board) < 2) return null;
    // "Gave up" only when the other move lost space against the board before
    // it; otherwise it simply took none (b6 where …c5 was there to play).
    const lost = sp(c.other.board) < sp(new Chess(c.fen));
    // HOW, when the good move is a pawn push: the pawn that takes it — said as
    // the contrast (never its square).
    // THE PAWN SHUT IN: the other move parks a piece in front of one of your
    // central pawns, which then cannot move at all (real game: …Be6 in front
    // of the e-pawn, …c5 the better move).
    const om = c.other.move;
    const behind = `${om.to[0]}${Number(om.to[1]) + (c.mover === 'w' ? -1 : 1)}` as Square;
    const shut = om.piece !== 'p' && 'cdef'.includes(om.to[0]) ? c.other.board.get(behind) : undefined;
    const blocked = !!shut && shut.type === 'p' && shut.color === c.mover && !new Chess(c.fen).get(om.to);
    const noSpace = blocked
      ? { failsPast: `put your ${NAME[om.piece]} on ${om.to} in front of your ${om.to[0]}-pawn, which can no longer move`, failsWould: `put your ${NAME[om.piece]} on ${om.to} in front of your ${om.to[0]}-pawn, which could no longer move` }
      : { failsPast: 'took no space in the centre', failsWould: 'take no space in the centre' };
    if (!lost && c.good.move.piece === 'p') return { square: null, job: `pushes your ${c.good.move.from[0]}-pawn to take space`, ...noSpace, mechanism: true };
    return lost
      ? { square: null, job: 'keeps your space in the centre', failsPast: 'gave up space in the centre', failsWould: 'give up space in the centre', mechanism: false }
      : { square: null, job: 'takes space in the centre', ...noSpace, mechanism: false };
  },
  // THE COUNTER-THREAT (`counterThreat`): your attacked piece stays, and the
  // good move hits a bigger piece of theirs; the other move makes no such hit.
  'counter-threat': (c) => {
    const t = counterThreat(c.fen, c.good.san);
    if (!t) return null;
    if (counterThreat(c.fen, c.other.san)) return null;
    return { square: t.hit.square, job: `hits their ${NAME[t.hit.piece] ?? t.hit.piece} on ${t.hit.square} instead`, failsPast: 'answered their threat with no threat of your own', failsWould: 'answer their threat with no threat of your own', mechanism: true };
  },
  // THE BACK RANK (`backRankWeakness`): after the other move, a check on your
  // back rank is held by one overworked guard; after the good move it is not.
  'back-rank': (c) => {
    const w = backRankWeakness(c.other.board.fen(), c.mover);
    if (!w || backRankWeakness(c.good.board.fen(), c.mover)) return null;
    // A "check" that takes the piece the other move just put there is the
    // trade it offered, never a weak back rank (real game: Rf1 against Rg8+,
    // "left your back rank weak to …Rxf1+" where Bxf1 simply takes back).
    if (w.check.to === c.other.move.to) return null;
    const k = kingOf(new Chess(c.fen), c.mover);
    const luft = c.good.move.piece === 'p' && !!k && Math.abs(c.good.move.from.charCodeAt(0) - k.charCodeAt(0)) <= 1 && Math.abs(Number(c.good.move.from[1]) - Number(k[1])) <= 1;
    return { square: w.check.to, job: luft ? 'gives your king a square off the back rank' : 'keeps your back rank safe', failsPast: `left your back rank weak to ${dots(c, w.check.san)}`, failsWould: `leave your back rank weak to ${dots(c, w.check.san)}`, mechanism: luft };
  },
  // THE CUT-OFF (`shoulderOn`, pure king-rook-pawn endings): after the good
  // move your rook or king keeps their king from the pawn; after the other it
  // does not.
  'cut-off': (c) => {
    const g = shoulderOn(c.good.board.fen(), c.mover);
    if (!g || g.side !== c.mover) return null;
    const o = shoulderOn(c.other.board.fen(), c.mover);
    if (o && o.side === c.mover && o.king === g.king) return null;
    const job = g.by === 'r' ? 'cuts their king off with your rook' : 'shoulders their king away';
    return { square: g.king, job, failsPast: 'let their king get to the pawn', failsWould: 'let their king get to the pawn', mechanism: true };
  },
  // ── ROUND 2 ──
  // PROPHYLAXIS (`moveStops`): the good move takes away a useful move of
  // theirs (a pin, a kick, a fork, a check, a break) that is still there to
  // play after the other move.
  prophylaxis: (c) => {
    const otherStops = new Set(moveStops(c.fen, c.other.san, true).map((x) => x.san));
    for (const st of moveStops(c.fen, c.good.san, true)) {
      if (st.kind === 'square' || st.kind === 'push' || st.kind === 'indirect' || otherStops.has(st.san)) continue;
      const bare = st.san.replace(/^…/, '');
      if (!tryMove(c.other.board.fen(), { ...sanSquares(c.other.board.fen(), bare) })) continue;
      if (st.squares.includes(c.good.move.to)) continue; // never the landing square
      // The line must show it: they play the stopped move after the other
      // move (real games: "let them play Ne4" and "Qd6" where neither line
      // plays it, and the piece it would hit had already moved).
      const u = sanSquares(c.other.board.fen(), bare);
      if (!theyPlayInLine(c.otherLine, `${u.from}${u.to}`)) continue;
      const would = st.would.replace(/^would /, '');
      // The contrast would only say the cause turned round: not said.
      return { square: null, job: `stops ${st.san}, which would ${would}`, failsPast: `let them play ${st.san}, which ${st.would}`, failsWould: `let them play ${st.san}`, mechanism: false };
    }
    return null;
  },
  // A BLOCKADE (`blockade`): the good move sets a piece in front of their
  // passed pawn; the other leaves it free to move.
  blockade: (c) => {
    const b = blockade(c.fen, c.good.san);
    if (!b || b.kind !== 'set' || b.side !== c.mover || !b.passed) return null;
    const o = blockade(c.fen, c.other.san);
    if (o && o.kind === 'set' && o.pawn === b.pawn) return null;
    return { square: b.pawn, job: `stops their passed pawn on ${b.pawn} with your ${NAME[b.piece]} in front of it`, failsPast: `left their passed pawn on ${b.pawn} free to run`, failsWould: `leave their passed pawn on ${b.pawn} free to run`, mechanism: true };
  },
  // THEIR KEY DEFENDER TRADED (`defenderTradeBy`): the good move takes or
  // offers a trade of the one piece of theirs doing a job no other does.
  'key-defender': (c) => {
    const t = defenderTradeBy(c.fen, c.good.san);
    if (!t || t.defender.side !== c.them) return null;
    const o = defenderTradeBy(c.fen, c.other.san);
    if (o && o.defender.square === t.defender.square) return null;
    const pn = NAME[t.defender.piece]; const sq = t.defender.square;
    const job0 = t.defender.jobs[0];
    const what = job0?.kind === 'king' ? 'that guards their king' : job0?.kind === 'passer' ? 'that stops your passed pawn' : job0?.kind === 'man' ? `that guards their ${NAME[job0.piece]} on ${job0.square}` : 'that holds their weak squares';
    return { square: sq, job: `${t.how === 'takes' ? 'trades off' : 'offers to trade'} their ${pn} on ${sq}, the piece ${what}`, failsPast: `left their ${pn} on ${sq} on guard`, failsWould: `leave their ${pn} on ${sq} on guard`, mechanism: true };
  },
  // AN OUTPOST (`isOutpost`): the good move plants a knight or bishop on a
  // square in their half no pawn of theirs can ever hit, backed by a pawn;
  // after the other move no minor of yours stands on one.
  outpost: (c) => {
    const m = c.good.move;
    if (m.piece !== 'n' && m.piece !== 'b') return null;
    if (!isOutpost(c.good.board, m.to, c.mover, true) || legalSeeGainFor(c.good.board.fen(), m.to, c.them) > 0) return null;
    const anyOn = (b: Chess): boolean => b.board().some((row) => row.some((p) => !!p && p.color === c.mover && (p.type === 'n' || p.type === 'b') && isOutpost(b, p.square, c.mover, true)));
    if (anyOn(c.other.board)) return null;
    const pn = NAME[m.piece];
    return { square: null, job: `plants your ${pn} on a square no pawn of theirs can ever hit`, failsPast: `left your ${pn} off the outpost`, failsWould: `leave your ${pn} off the outpost`, mechanism: true };
  },
  // THE MINOR-PIECE MATCHUP (`minorMatchupOn`): after the good move your
  // knight faces their bad bishop (or your bishop their knight on an open
  // board); after the other move it does not.
  'minor-matchup': (c) => {
    // Read after the trade, never in the middle of it: a capture taken back
    // on its square is read on the board after the recapture (exd5 …exd5 is
    // a locked d-file, not the open board after exd5).
    const g = minorMatchupOn(afterTrade(c.good, c.goodLine));
    if (!g) return null;
    const mine = g.better === 'knight' ? g.knight.color : g.bishop.color;
    if (mine !== c.mover) return null;
    const o = minorMatchupOn(afterTrade(c.other, c.otherLine));
    if (o && (o.better === 'knight' ? o.knight.color : o.bishop.color) === c.mover) return null;
    const job = g.better === 'knight'
      ? (g.badBishop ? 'leaves your knight against their bad bishop' : 'leaves your good knight against their bishop on a closed board')
      : 'leaves your bishop against their knight on an open board';
    const concept: ConceptId = g.better === 'knight' && g.badBishop ? 'board:bad-bishop' : 'board:minor-matchup';
    return { concept, square: g.better === 'knight' ? g.bishop.square : g.knight.square, job, failsPast: 'left the minor pieces as they were', failsWould: 'leave the minor pieces as they were', mechanism: true };
  },
  // SIMPLIFY WHEN AHEAD (`tradeOfferAt`): material up, the good move offers
  // an even trade; the other offers none. The good move is the engine's, so it
  // costs nothing; the lead is counted on the board.
  simplify: (c) => {
    const t = tradeOfferAt(c.fen, c.good.san, 0, 10_000, true);
    if (!t || tradeOfferAt(c.fen, c.other.san, 0, 10_000, true)) return null;
    return { square: t.facing.square, job: `offers to trade your ${NAME[t.piece]} for their ${NAME[t.facing.piece]} while you are ${t.up} up`, failsPast: 'kept the pieces on while you were ahead', failsWould: 'keep the pieces on while you are ahead', mechanism: true };
  },
  // THE FILE TRADE (`fileTradeAt`): the good move challenges their rook on an
  // open file, or trades so the file is yours.
  'file-trade': (c) => {
    const f = fileTradeAt(c.fen, c.good.san, 0, c.goodLine.slice(1), 'refused');
    if (!f || fileTradeAt(c.fen, c.other.san, 0, c.otherLine.slice(1), 'refused')) return null;
    // The file is left to them only when, after the other move, they hold it
    // with a heavy piece and you do not (a rook trade there is not that).
    const heavyOn = (b: Chess, col: Color): boolean => b.board().some((row) => row.some((p) => !!p && p.color === col && (p.type === 'r' || p.type === 'q') && p.square[0] === f.file));
    if (heavyOn(c.other.board, c.mover) || !heavyOn(c.other.board, c.them)) return null;
    if (f.kind === 'challenge') return { square: f.facing.square, job: `challenges their ${NAME[f.facing.piece]} for the open ${f.file}-file`, failsPast: `left them the open ${f.file}-file`, failsWould: `leave them the open ${f.file}-file`, mechanism: true };
    return { square: null, job: `trades rooks so the open ${f.file}-file is yours`, failsPast: `left them the open ${f.file}-file`, failsWould: `leave them the open ${f.file}-file`, mechanism: true };
  },
  // A PIECE REROUTED (`routePileOn`): the good move starts a knight or bishop
  // toward a square where it piles on a unit another of yours already hits.
  'route-pile-on': (c) => {
    const r = routePileOn(c.fen, c.good.san, c.goodLine.slice(1));
    if (!r || routePileOn(c.fen, c.other.san, c.otherLine.slice(1))) return null;
    const pn = NAME[r.piece] ?? r.piece; const tn = NAME[r.target.piece] ?? r.target.piece;
    return { square: r.target.square, job: `reroutes your ${pn} to pile on their ${tn} on ${r.target.square}`, failsPast: `left their ${tn} on ${r.target.square} with one attacker`, failsWould: `leave their ${tn} on ${r.target.square} with one attacker`, mechanism: true };
  },
  // A GUARD TAKEN AWAY (`guardThinned`): the other move takes its guard off
  // a piece of yours that is attacked; the good move keeps it.
  'guard-thinned': (c) => {
    const g = guardThinned(c.fen, c.other.san);
    if (!g || g.mover !== c.mover || !g.attacker || g.left.length > 0 && !g.kingLeft) return null;
    if (guardThinned(c.fen, c.good.san)?.square === g.square) return null;
    // Only when it then loses: their capture there wins material (real games:
    // …c6 off the d6-pawn, still held by the king and the queen).
    if (legalSeeGainFor(c.other.board.fen(), g.square as Square, c.them) <= 0) return null;
    const pn = NAME[g.piece] ?? g.piece;
    return { square: g.square, job: `keeps your ${pn} on ${g.square} guarded`, failsPast: `took the guard off your ${pn} on ${g.square}`, failsWould: `take the guard off your ${pn} on ${g.square}`, mechanism: false };
  },
  // A ROOK IN FRONT OF ITS OWN PASSER (`rookBlocksPasser`): the other move
  // puts your rook in your passed pawn's path.
  'rook-behind-passer': (c) => {
    const r = rookBlocksPasser(c.fen, c.other.san);
    if (!r || !r.newly || r.side !== c.mover) return null;
    const g = rookBlocksPasser(c.fen, c.good.san);
    if (g && g.newly) return null;
    return { square: r.pawn, job: `keeps the road clear for your passed pawn on ${r.pawn}`, failsPast: `put your rook in front of your own passed pawn on ${r.pawn}`, failsWould: `put your rook in front of your own passed pawn on ${r.pawn}`, mechanism: false };
  },
  // A PAWN MAJORITY (`pawnMajority`): the good move makes one or sets it
  // moving; or the other move cripples or gives up yours.
  'pawn-majority': (c) => {
    const g = pawnMajority(c.fen, c.good.san, null);
    const o = pawnMajority(c.fen, c.other.san, null);
    if (o && o.mover === c.mover && (o.event === 'crippled' || o.event === 'gave-up') && !(g && g.key === o.key)) {
      const w = o.majority.wing;
      return { square: null, job: `keeps your ${w} majority whole`, failsPast: `${o.event === 'crippled' ? 'crippled' : 'gave up'} your ${w} pawn majority`, failsWould: `${o.event === 'crippled' ? 'cripple' : 'give up'} your ${w} pawn majority`, mechanism: false };
    }
    if (!g || g.mover !== c.mover || !g.majority.healthy || (g.event !== 'created' && g.event !== 'advance') || (o && o.key === g.key)) return null;
    const w = g.majority.wing;
    return g.event === 'created'
      ? { square: null, job: `makes you ${withArticle(`${w} pawn majority`)}`, failsPast: 'made you no pawn majority', failsWould: 'make you no pawn majority', mechanism: false }
      : { square: null, job: `sets your ${w} majority moving`, failsPast: `left your ${w} majority standing still`, failsWould: `leave your ${w} majority standing still`, mechanism: false };
  },
  // THEIR PIECE CAGED (`pieceCage`): the good move takes the squares their
  // knight or bishop needs; after the other it can still get out.
  'piece-cage': (c) => {
    const g = pieceCage(c.fen, c.good.san, true);
    if (!g || pieceCage(c.fen, c.other.san, true)?.knight === g.knight) return null;
    // The other move takes the piece itself: the trade is its story, never
    // "room to get out" (real game: Bxc5 against Rd1, the bishop on c5 gone).
    if (c.other.move.to === g.knight) return null;
    const pn = NAME[new Chess(c.fen).get(g.knight as Square)?.type ?? 'n'];
    return { square: g.knight, job: `takes the squares their ${pn} on ${g.knight} needs`, failsPast: `left their ${pn} on ${g.knight} room to get out`, failsWould: `leave their ${pn} on ${g.knight} room to get out`, mechanism: false };
  },
  // A PIECE OUT BEFORE THE PAWN SHUTS IT IN (`pieceOutFirst`).
  'piece-out-first': (c) => {
    const g = pieceOutFirst(c.fen, c.good.san, c.goodLine.slice(1));
    if (!g || pieceOutFirst(c.fen, c.other.san, c.otherLine.slice(1))) return null;
    return { square: null, job: `gets your ${g.piece} out before your pawn shuts it in`, failsPast: `left your ${g.piece} to be shut in behind your pawns`, failsWould: `leave your ${g.piece} to be shut in behind your pawns`, mechanism: false };
  },
  // A LINE CUT (`lineCut`): the other move stands in front of your own
  // queen, rook or bishop and takes a square or a target from it.
  'line-cut': (c) => {
    if (eitherCaptures(c)) return null;
    const o = lineCut(c.fen, c.other.san, true);
    if (!o || lineCut(c.fen, c.good.san, true)) return null;
    return { square: null, job: `keeps the line of ${o.piece} open`, failsPast: `blocked ${o.piece}, which no longer sees ${o.lost}`, failsWould: `block ${o.piece}`, mechanism: false };
  },
  // THE KNIGHT'S SQUARE TAKEN (`knightSquareTaken`): the other move pushes a
  // c- or f-pawn onto the square your knight at home wants.
  'knight-square': (c) => {
    if (c.phase !== 'opening') return null;
    const o = knightSquareTaken(c.fen, c.other.san, true, 50);
    if (!o || knightSquareTaken(c.fen, c.good.san, true, 50)) return null;
    return { square: o.pawnSquare, job: 'keeps your knight\'s natural square free', failsPast: `took the square your knight on ${o.knight} wants`, failsWould: `take the square your knight on ${o.knight} wants`, mechanism: false };
  },
  // ── ROUND 3 ──
  // THEIR QUEEN NETTED (`queenNet`): the good move leaves their queen one
  // safe square or none; the other move does not net it.
  'queen-net': (c) => {
    const g = queenNet(c.fen, c.good.san);
    // A queen hitting their queen offers a trade, it nets nothing (the stored
    // reads: …Qa8 against Qf3, "one safe square", Qxa8 the answer).
    if (!g || g.queenColor !== c.them || c.good.move.piece === 'q') return null;
    if (queenNet(c.fen, c.other.san)?.queen === g.queen) return null;
    const job = g.left.length === 0 ? `takes the last safe squares from their queen on ${g.queen}` : `leaves their queen on ${g.queen} one safe square`;
    return { square: g.queen, job, failsPast: `left their queen on ${g.queen} room to run`, failsWould: `leave their queen on ${g.queen} room to run`, mechanism: true };
  },
  // THEIR PIECE BOXED (`boxedPiece`): a pawn of yours hits their knight or
  // bishop and every square it can go to is covered.
  'boxed-piece': (c) => {
    const g = boxedPiece(c.fen, c.good.san);
    if (!g || g.mover !== c.mover) return null;
    if (boxedPiece(c.fen, c.other.san)?.square === g.square) return null;
    const pn = NAME[g.piece] ?? 'piece';
    return { square: g.square, job: `hits their ${pn} on ${g.square} with a pawn where it has no safe square`, failsPast: `left their ${pn} on ${g.square} free to move`, failsWould: `leave their ${pn} on ${g.square} free to move`, mechanism: true };
  },
  // THEIR DEFENDER TIED (`newTiedDefender`): after the good move one of
  // their pieces is the only thing holding another; the other move ties none.
  'tied-defender': (c) => {
    const g = newTiedDefender(c.fen, c.good.board.fen(), c.mover);
    // A piece tied to a piece, by the piece the good move brought: a pawn
    // guarding a pawn is the structure, not a tie (the stored reads: "ties
    // their pawn on a2 to guarding their pawn on b3").
    if (!g || g.defender.piece === 'p' || g.target.piece === 'p') return null;
    // A capture's reason is what it takes (the stored reads: …Rxh4, the
    // exchange given for the h-file, "ties their rook on d1").
    if (c.good.move.captured) return null;
    if (!c.good.board.attackers(g.target.square, c.mover).includes(c.good.move.to)) return null;
    const o = newTiedDefender(c.fen, c.other.board.fen(), c.mover);
    if (o && o.defender.square === g.defender.square) return null;
    const d = NAME[g.defender.piece]; const t = NAME[g.target.piece];
    return { square: g.defender.square, job: `ties their ${d} on ${g.defender.square} to guarding their ${t} on ${g.target.square}`, failsPast: `left their ${d} on ${g.defender.square} free`, failsWould: `leave their ${d} on ${g.defender.square} free`, mechanism: true };
  },
  // OUT OF THE PIN WITH TEMPO (`findPinBreaks`): the good move walks your
  // pinned piece out with a check or a threat; after the other it is still
  // pinned, the pinner and the piece behind where they were.
  'pin-break': (c) => {
    const g = findPinBreaks(c.fen, c.mover).find((b) => b.from === c.good.move.from && b.to === c.good.move.to);
    if (!g) return null;
    const b = c.other.board;
    if (b.get(g.pinned)?.color !== c.mover || b.get(g.pinner)?.color !== c.them || b.get(g.behind)?.color !== c.mover) return null;
    const pn = NAME[g.pinnedPiece];
    return { square: g.pinned, job: `walks your ${pn} out of the pin ${g.how === 'check' ? 'with check' : 'with a threat'}`, failsPast: `left your ${pn} on ${g.pinned} pinned`, failsWould: `leave your ${pn} on ${g.pinned} pinned`, mechanism: true };
  },
  // A CHECK OPENED (`opensCheck`): the good move steps off a line and opens a
  // check its line then gives; the other opens none.
  'opens-check': (c) => {
    const g = opensCheck(c.fen, c.good.san, c.goodLine.slice(1), true, 'now');
    if (!g || opensCheck(c.fen, c.other.san, c.otherLine.slice(1), true, 'now')) return null;
    return { square: g.to, job: `opens the line for your ${g.piece} to check from ${g.from}`, failsPast: `kept your ${g.piece}'s line closed`, failsWould: `keep your ${g.piece}'s line closed`, mechanism: true };
  },
  // A PIN IN WAITING (`detectLatentDanger`): the other move lines your piece
  // up in front of your king or queen on a line their piece holds.
  'latent-pin': (c) => {
    const o = detectLatentDanger(c.other.board.fen(), c.mover);
    // A pawn in front is no pin worth the name (the stored reads: "your pawn
    // on g6 in front of your king").
    if (!o || o.latent || o.frontPiece === 'p') return null;
    const g = detectLatentDanger(c.good.board.fen(), c.mover);
    if (g && !g.latent && g.frontSquare === o.frontSquare && g.backSquare === o.backSquare) return null;
    // Only a line the other move made (it moved the front or back piece onto it).
    if (c.other.move.to !== o.frontSquare && c.other.move.to !== o.backSquare) return null;
    const f = NAME[o.frontPiece]; const bk = NAME[o.backPiece]; const e = NAME[o.enemyPiece];
    return { square: o.frontSquare, job: `keeps your ${f} and ${bk} off one ${o.line}`, failsPast: `lined your ${f} on ${o.frontSquare} up in front of your ${bk} on their ${e}'s ${o.line}`, failsWould: `line your ${f} up in front of your ${bk} on their ${e}'s ${o.line}`, mechanism: false };
  },
  // THE KICK AFTER THE TRADE (`kickAfterRecapture`): the good move takes so
  // their piece takes back on a square your pawn then hits.
  kick: (c) => {
    const reply = c.goodLine[1] ? sanOf(c.good.board.fen(), c.goodLine[1]) : null;
    const g = kickAfterRecapture(c.fen, c.good.san, reply, c.goodLine);
    if (!g) return null;
    const pn = NAME[g.kick.piece] ?? 'piece';
    return { square: g.kick.square, job: `makes their ${pn} take back on ${g.kick.square}, where your pawn kicks it`, failsPast: 'gained no time on their pieces', failsWould: 'gain no time on their pieces', mechanism: true };
  },
  // WHICH PAWN TAKES (`captureChoice`): the other pawn capture hands their
  // knight a square no pawn of yours can ever cover.
  'capture-choice': (c) => {
    const g = captureChoice(c.fen, c.other.san, c.good.san, c.costCp ?? 0);
    if (!g || !g.playedBad) return null;
    return { square: g.square, job: `takes with the pawn that keeps ${g.square} covered`, failsPast: `handed their knight ${g.square} for good`, failsWould: `hand their knight ${g.square} for good`, mechanism: true };
  },
  // THE C-PAWN SHUT IN (`cPawnShut`): the other move puts the knight in front
  // of its own c-pawn while the d-pawn push needs it.
  'c-pawn-shut': (c) => {
    const o = cPawnShut(c.fen, c.other.san);
    if (!o || cPawnShut(c.fen, c.good.san)) return null;
    return { square: o.pawn, job: 'keeps your c-pawn free to back your centre', failsPast: `put your knight in front of your c-pawn on ${o.pawn}, so ${o.push} has no pawn behind it`, failsWould: `put your knight in front of your c-pawn on ${o.pawn}`, mechanism: false };
  },
  // A ROOK ON THE SEVENTH (`rookOnSeventh`): the good move puts a rook on
  // their second rank; after the other no rook of yours stands there.
  'rook-seventh': (c) => {
    if (c.good.move.piece !== 'r' || c.good.move.to[1] !== (c.mover === 'w' ? '7' : '2')) return null;
    if (!rookOnSeventh(c.good.board.fen(), c.mover) || rookOnSeventh(c.other.board.fen(), c.mover)) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    return { square: null, job: 'puts your rook on the seventh rank', failsPast: 'kept your rook off the seventh rank', failsWould: 'keep your rook off the seventh rank', mechanism: true };
  },
  // THE OPPOSITION (`oppositionTaken`): after the good move your king holds
  // it; after the other they hold it.
  opposition: (c) => {
    const g = oppositionTaken(c.fen, c.good.san);
    if (!g || g.read.holder !== c.mover) return null;
    const o = oppositionTaken(c.fen, c.other.san);
    if (o && o.read.holder === c.mover) return null;
    return { square: null, job: 'takes the opposition', failsPast: 'gave them the opposition', failsWould: 'give them the opposition', mechanism: false };
  },
  // THE KING'S COURSE (`kingCourse`, kings and pawns only): the good move
  // steps your king toward their weak pawn; the other leaves it no nearer.
  'king-course': (c) => {
    if (c.good.move.piece !== 'k') return null;
    const t = kingCourse(c.fen, c.mover);
    if (!t) return null;
    const d = (b: Chess): number => { const k = kingOf(b, c.mover); return k ? Math.max(Math.abs(k.charCodeAt(0) - t.target.charCodeAt(0)), Math.abs(Number(k[1]) - Number(t.target[1]))) : 99; };
    if (d(c.other.board) - d(c.good.board) < 1) return null;
    return { square: t.target, job: `heads your king for their weak pawn on ${t.target}`, failsPast: `kept your king no nearer their weak pawn on ${t.target}`, failsWould: `keep your king no nearer their weak pawn on ${t.target}`, mechanism: true };
  },
  // THE OUTSIDE PASSER AS A DECOY (`outsidePasserDecoy`): kept back, it drags
  // their king further; the other move pushes it.
  'outside-decoy': (c) => {
    const d = outsidePasserDecoy(c.fen, c.mover);
    if (!d || c.other.move.from !== d.passer || c.good.move.from === d.passer) return null;
    return { square: d.passer, job: `keeps your outside passed pawn on ${d.passer} back, so their king has further to go`, failsPast: `pushed your outside passed pawn, so their king has less far to go`, failsWould: 'push your outside passed pawn and shorten their king\'s walk', mechanism: true };
  },
  // THE BREAKTHROUGH (`findBreakthrough`): the good line gives a pawn so
  // another pawn queens; the other line does not.
  breakthrough: (c) => {
    const g = findBreakthrough(c.fen, c.goodLine);
    if (!g || findBreakthrough(c.fen, c.otherLine)) return null;
    return { square: g.queens, job: `gives a pawn to break through, so another one queens on ${g.queens}`, failsPast: 'missed the breakthrough', failsWould: 'miss the breakthrough', mechanism: true };
  },
  // A SPARE PAWN MOVE WASTED (`spareTempoWasted`, kings and pawns only): the
  // other move pushes two squares where one keeps a waiting move.
  'spare-tempo': (c) => {
    if (!spareTempoWasted(c.fen, c.other.san, c.good.san, c.costCp ?? 0)) return null;
    return { square: null, job: 'pushes the pawn one square and keeps a spare move', failsPast: 'threw away a spare pawn move with the two-square push', failsWould: 'throw away a spare pawn move with the two-square push', mechanism: true };
  },
  // ── ROUND 4 ──
  // TWO PIECES AT THEIR KING'S PAWN (`shieldAim`): after the good move a
  // pawn beside their king is hit by one piece of yours and x-rayed by
  // another through a piece in front; after the other move it is not.
  'shield-aim': (c) => {
    const g = aimOf(c.good.board, c.mover);
    if (!g || !c.good.board.attackers(g.pawn as Square, c.mover).concat([g.behind.square as Square]).includes(c.good.move.to)) return null;
    const o = aimOf(c.other.board, c.mover);
    if (o && o.pawn === g.pawn) return null;
    // Their reply must leave it standing: an aim they block or break at once
    // is not the reason (real games: …Bf5, g4).
    const r = c.goodLine[1] ? tryMove(c.good.board.fen(), { from: c.goodLine[1].slice(0, 2), to: c.goodLine[1].slice(2, 4) }) : null;
    if (r && aimOf(r, c.mover)?.pawn !== g.pawn) return null;
    return { square: g.pawn, job: `aims two pieces at their pawn on ${g.pawn} beside their king`, failsPast: `left their pawn on ${g.pawn} with one piece of yours on it at most`, failsWould: `leave their pawn on ${g.pawn} with one piece of yours on it at most`, mechanism: true };
  },
  // THE X-RAY (`findXrays`, ready): the good move lines a long piece up on
  // their queen, rook or king behind one piece of YOURS — the discovery that
  // stands ready (the ready read's mask is always the side's own piece; the
  // first draft asked for a piece of theirs and could never fire). The other
  // move does not.
  'x-ray': (c) => {
    const big = (p: string): boolean => p === 'q' || p === 'r' || p === 'k';
    const xs = (b: Chess): ReturnType<typeof findXrays> => { const f = asIfToMove(b.fen(), c.mover); return f ? findXrays(f, c.mover, { ready: true }) : []; };
    const g = xs(c.good.board).find((x) => x.slider === c.good.move.to && big(x.targetPiece) && c.good.board.get(x.blocker)?.color === c.mover);
    if (!g) return null;
    if (xs(c.other.board).some((x) => x.target === g.target)) return null;
    const r = c.goodLine[1] ? tryMove(c.good.board.fen(), { from: c.goodLine[1].slice(0, 2), to: c.goodLine[1].slice(2, 4) }) : null;
    if (r && !xs(r).some((x) => x.target === g.target && x.slider === g.slider)) return null;
    const t = NAME[g.targetPiece]; const bl = NAME[c.good.board.get(g.blocker)?.type ?? 'p'];
    return { square: g.target, job: `lines your ${NAME[g.sliderPiece]} up on their ${t} on ${g.target} behind your ${bl} on ${g.blocker}`, failsPast: `left their ${t} on ${g.target} off your lines`, failsWould: `leave their ${t} on ${g.target} off your lines`, mechanism: true };
  },
  // THEIR FORK TRICK (`trickSidestepped`): the good (quiet) move takes their
  // fork trick off the board; after the other move it still works.
  'fork-trick': (c) => {
    const g = trickSidestepped(c.fen, c.good.san, c.mover, 'their');
    if (!g) return null;
    if (trickSidestepped(c.fen, c.other.san, c.mover, 'their')) return null;
    if (!forkTrickFor(c.other.board.fen(), c.them)) return null;
    return { square: null, job: 'takes away their fork trick', failsPast: 'left them their fork trick', failsWould: 'leave them their fork trick', mechanism: false };
  },
  // THE POISONED GRAB (`findQueenGrabTraps`): the other move grabs with the
  // queen where one reply leaves it no safe square; the good move does not.
  'queen-grab-trap': (c) => {
    const t = findQueenGrabTraps(c.fen).find((x) => x.from === c.other.move.from && x.to === c.other.move.to);
    if (!t || (t.from === c.good.move.from && t.to === c.good.move.to)) return null;
    return { square: t.to, job: 'leaves the poisoned grab alone', failsPast: `grabbed with your queen on ${t.to}, where ${t.replySan} traps it`, failsWould: `grab with your queen on ${t.to}, where ${t.replySan} traps it`, mechanism: false };
  },
  // THE KING IN THE OPENING CENTRE (`detectCentralKingDanger`): after the
  // other move your king sits on a file their rook or queen is aimed down,
  // with the centre about to open; the good move castles or steps off it.
  'central-king': (c) => {
    const o = detectCentralKingDanger(c.other.board.fen(), c.mover);
    if (!o || detectCentralKingDanger(c.good.board.fen(), c.mover)) return null;
    if (c.good.move.piece !== 'k') return null;
    const p = NAME[c.other.board.get(o.aimedFrom as Square)?.type ?? 'r'];
    const job = /^O-O/.test(c.good.san) ? `castles your king off the file their ${p} on ${o.aimedFrom} aims down` : `steps your king off the file their ${p} on ${o.aimedFrom} aims down`;
    return { square: o.kingSquare, job, failsPast: `left your king on ${o.kingSquare}, on the file their ${p} aims down, with the centre about to open`, failsWould: `leave your king on ${o.kingSquare} on the file their ${p} aims down`, mechanism: true };
  },
  // A PAWN WEAKNESS MADE (`findWeakPawns`): once the trades on the line are
  // over, the other move leaves you a doubled or isolated pawn the good move
  // does not, and the board before had none there.
  'pawn-damage': (c) => {
    const before = findWeakPawns(c.fen, c.mover);
    const gb = findWeakPawns(afterTrade(c.good, c.goodLine), c.mover);
    const ob = findWeakPawns(afterTrade(c.other, c.otherLine), c.mover);
    // By FILE: a pawn that moves keeps its weakness on a new square (real
    // games: …c6 "doubled" c-pawns that were doubled on c7 and c5 already).
    const files = (sqs: readonly string[]): Set<string> => new Set(sqs.map((q) => q[0]));
    const fresh = (k: 'doubled' | 'isolated'): string | undefined => ob[k].find((q) => !files(before[k]).has(q[0]) && !files(gb[k]).has(q[0]));
    const d = fresh('doubled');
    if (d) return { square: d, job: 'keeps your pawns undoubled', failsPast: `doubled your pawns on the ${d[0]}-file`, failsWould: `double your pawns on the ${d[0]}-file`, mechanism: false };
    const i = fresh('isolated');
    if (i) return { square: i, job: 'keeps your pawns together', failsPast: `left your pawn on ${i} isolated`, failsWould: `leave your pawn on ${i} isolated`, mechanism: false };
    return null;
  },
  // HOLES LEFT BY A PAWN (`findPawnLeftHoles`): the other move pushes a pawn
  // and leaves holes in your camp their bishop of that colour already hits.
  hole: (c) => {
    if (c.other.move.piece !== 'p') return null;
    const key = (h: { side: Color; file: string }): string => `${h.side}${h.file}`;
    const had = new Set(findPawnLeftHoles(c.fen).map(key));
    const gh = new Set(findPawnLeftHoles(c.good.board.fen()).map(key));
    const o = findPawnLeftHoles(c.other.board.fen()).find((h) => h.side === c.mover && h.file === c.other.move.from[0] && h.hit.length > 0 && !had.has(key(h)) && !gh.has(key(h)));
    if (!o) return null;
    // With no bishop of that colour left the weakness is the colour complex's
    // (its own reader): one board, one cause, never both.
    if (!c.other.board.board().some((row) => row.some((p) => !!p && p.type === 'b' && p.color === c.mover && c.other.board.squareColor(p.square) === o.complex))) return null;
    const sq = o.hit[0];
    return { square: sq, job: `keeps the square ${sq} covered by your pawns`, failsPast: `left a hole on ${sq} their bishop already hits`, failsWould: `leave a hole on ${sq} their bishop already hits`, mechanism: false };
  },
  // A COLOUR COMPLEX GIVEN UP (`findColorComplexWeakness`): after the other
  // move (a trade read to its end) your camp has holes of one colour their
  // knight or bishop reaches, which the good move does not leave.
  'colour-complex': (c) => {
    const mine = (fen: string): ReturnType<typeof findColorComplexWeakness>[number] | undefined => findColorComplexWeakness(fen).find((w) => w.side === c.mover);
    if (mine(c.fen)) return null;
    const o = mine(afterTrade(c.other, c.otherLine));
    if (!o || mine(afterTrade(c.good, c.goodLine))) return null;
    return { square: o.squares[0] ?? null, job: `keeps your ${o.complex} squares covered`, failsPast: `gave up your ${o.complex} squares, holes their ${o.by} can reach`, failsWould: `give up your ${o.complex} squares to their ${o.by}`, mechanism: false };
  },
  // THE MINORITY ATTACK (`findMinorityAttack`): the good move is the lever
  // push of your minority at their pawn; the other move is not.
  'minority-attack': (c) => {
    const m = findMinorityAttack(c.fen, c.mover);
    if (!m || c.good.move.from !== m.leverFrom || c.good.move.to !== m.leverTo) return null;
    if (c.other.move.from === m.leverFrom) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    return { square: m.target, job: `starts the minority attack against their pawn on ${m.target}`, failsPast: `put off the minority attack against their pawn on ${m.target}`, failsWould: `put off the minority attack against their pawn on ${m.target}`, mechanism: true };
  },
  // YOUR OWN PAWN BREAK (`findPawnBreaks`): the good move is a pawn push that
  // strikes their chain and stands safe; the other move breaks nothing, and
  // their reply does not simply lock it (the line keeps the contact).
  'own-break': (c) => {
    if (c.good.move.piece !== 'p' || c.good.move.captured) return null;
    if (!findPawnBreaks(c.fen).includes(c.good.move.to)) return null;
    if (c.other.move.piece === 'p' && findPawnBreaks(c.fen).includes(c.other.move.to)) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    // Their pawn it hits (the break's target), named.
    const hit = diagonalPawnTarget(c.good.board, c.good.move.to, c.mover);
    if (!hit) return null;
    return { square: hit, job: `strikes at their pawn on ${hit} with a pawn break`, failsPast: `left their pawn on ${hit} unchallenged`, failsWould: `leave their pawn on ${hit} unchallenged`, mechanism: true };
  },
  // THE ROOK LIFT (`findRookLift`): the good move lifts the rook to the
  // square from which it swings at their castled king; the other does not.
  'rook-lift': (c) => {
    const l = findRookLift(c.fen, c.mover);
    if (!l || c.good.move.from !== l.rook || c.good.move.to !== l.to) return null;
    if (c.other.move.from === l.rook) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    return { square: l.to, job: `lifts your rook to ${l.to}, to swing it at their king`, failsPast: 'kept your rook out of the attack on their king', failsWould: 'keep your rook out of the attack on their king', mechanism: true };
  },
  // THE KNIGHT'S ROUTE (`findKnightReroute`): the good move is the first hop
  // of your passive knight toward its outpost; the other move is not.
  'knight-reroute': (c) => {
    const r = findKnightReroute(c.fen, c.mover);
    if (!r || c.good.move.from !== r.from || c.good.move.to !== (r.via ?? r.to)) return null;
    if (c.other.move.from === r.from) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    return { square: r.to, job: `starts your knight on ${r.from} toward the outpost on ${r.to}`, failsPast: `left your knight on ${r.from} out of play`, failsWould: `leave your knight on ${r.from} out of play`, mechanism: true };
  },
  // YOUR WORST PIECE (`pieceWish`): the good move takes your worst piece a
  // step toward the square it wants; the other move leaves it where it is.
  'piece-wish': (c) => {
    const w = pieceWish(c.fen, c.mover, null);
    if (!w || c.good.move.from !== w.square) return null;
    if (c.good.move.to !== w.target && !w.via.includes(c.good.move.to)) return null;
    if (c.other.move.from === w.square) return null;
    if (legalSeeGainFor(c.good.board.fen(), c.good.move.to, c.them) > 0) return null;
    const pn = NAME[w.piece];
    return { square: w.square, job: `brings your ${pn} toward ${w.target}, where it does more`, failsPast: `left your ${pn} on ${w.square}, your worst piece`, failsWould: `leave your ${pn} on ${w.square}, your worst piece`, mechanism: true };
  },
  // THE RECAPTURE THAT OPENS A FILE (`findOpenFiles`, the shape of
  // `recaptureOpensFile`): both moves take back on the same square; the good
  // one is the pawn whose file is left half-open with your rook already on
  // it, the other a piece that opens nothing.
  'recapture-file': (c) => {
    if (c.good.move.piece !== 'p' || !c.good.move.captured || !c.other.move.captured || c.other.move.to !== c.good.move.to || c.other.move.piece === 'p') return null;
    const f = c.good.move.from[0];
    const semi = (b: Chess): boolean => { const o = findOpenFiles(b.fen()); return o.open.includes(f) || (c.mover === 'w' ? o.whiteSemiOpen : o.blackSemiOpen).includes(f); };
    const rookOn = c.good.board.board().some((row) => row.some((p) => !!p && p.type === 'r' && p.color === c.mover && p.square[0] === f));
    if (!rookOn || !semi(c.good.board) || semi(c.other.board)) return null;
    return { square: null, job: `takes back with the pawn and opens the ${f}-file for your rook`, failsPast: `kept the ${f}-file shut for your rook`, failsWould: `keep the ${f}-file shut for your rook`, mechanism: true };
  },
  // THE RECAPTURE THAT BRINGS THE ROOK IN (`recaptureRookJoins`): both moves
  // take back on the same square; the good one is the rook, which lands
  // next to their king.
  'rook-joins': (c) => {
    if (c.good.move.piece !== 'r' || !c.good.move.captured || !c.other.move.captured || c.other.move.to !== c.good.move.to) return null;
    if (recaptureRookJoins(new Chess(c.fen), c.good.move.to) !== c.good.move.from) return null;
    return { square: c.good.move.to, job: 'takes back with the rook and brings it next to their king', failsPast: 'kept your rook away from their king', failsWould: 'keep your rook away from their king', mechanism: true };
  },
  // ── ROUND 5 ──
  // THE ORDER OF CAPTURES (`captureOrder`, the read's lines): two pieces to
  // take, the good move takes with check first; the other takes the second
  // one first, and the reads say that costs a pawn or more.
  'capture-order': (c) => {
    if (!c.reads) return null;
    const o = captureOrder(c.fen, c.good.san, c.goodLine.slice(1), c.reads, true, 'now');
    if (!o || c.other.move.to !== o.second.square || !c.other.move.captured) return null;
    return { square: o.second.square, job: `takes with check first, so the ${o.second.piece} on ${o.second.square} cannot get away`,
      failsPast: o.because ? `took on ${o.second.square} first, which ${o.because.replace(/^lets/, 'let')}` : `took on ${o.second.square} first and gave them a move`,
      failsWould: o.because ? `take on ${o.second.square} first, which ${o.because}` : `take on ${o.second.square} first and give them a move`, mechanism: true };
  },
  // THE IN-BETWEEN CAPTURE (`takesFirst`, the read's lines): your attacked
  // piece takes or checks first; the other move retreats it.
  'takes-first': (c) => {
    if (!c.reads || c.reads[0]?.moves[0] !== c.good.uci) return null;
    const t = takesFirst(c.fen, c.good.san, c.good.uci, c.reads);
    if (!t || !t.found || c.other.move.from !== t.from || c.other.move.captured || c.other.board.inCheck()) return null;
    const p = NAME[t.piece];
    const job = t.check ? `gives check with your ${p} first, before it retreats` : `takes their ${NAME[t.captured]} with your ${p} first, before it retreats`;
    return { square: t.to, job, failsPast: `retreated your ${p} at once and gave up the ${t.check ? 'check' : 'capture'} first`, failsWould: `retreat your ${p} at once and give up the ${t.check ? 'check' : 'capture'} first`, mechanism: true };
  },
  // THE THREAT THAT CAN WAIT (`falseAlarm`, their last move): their move made
  // a threat the good move rightly leaves standing; the other move spends the
  // tempo answering it.
  'false-alarm': (c) => {
    const best = c.reads?.[0];
    if (!c.prior || !best || best.moves[0] !== c.good.uci) return null;
    const f = falseAlarm(c.prior.fenBefore, c.fen, { evaluation: best.evaluation, mate: best.mate ?? null, moves: [...best.moves] } as Parameters<typeof falseAlarm>[2]);
    if (!f) return null;
    // The other move answers it: after it the same threat is gone.
    const still = falseAlarm(c.prior.fenBefore, c.fen, { evaluation: best.evaluation, mate: best.mate ?? null, moves: [c.other.uci, ...best.moves.slice(1)] } as Parameters<typeof falseAlarm>[2]);
    if (still) return null;
    const t = dots(c, f.threat.san);
    return { square: f.threat.landing, job: `goes on with the game, since their threat of ${t} can wait`, failsPast: `spent the move answering their threat of ${t}, which could wait`, failsWould: `spend the move answering their threat of ${t}, which can wait`, mechanism: true };
  },
  // THE STOCK SHOT THAT FAILS HERE (`patternFails`, the read's lines): the
  // other move is the check-and-grab or the free-looking grab, and its line
  // loses material or mates.
  'pattern-fails': (c) => {
    if (!c.reads || c.reads.length < 2) return null;
    const f = patternFails(c.fen, c.reads.map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate ?? null })));
    if (!f || f.tempting.replace(/^…/, '').replace(/[+#]$/, '') !== c.other.san.replace(/[+#]$/, '')) return null;
    const shot = f.pattern === 'forking-check' ? 'the check that hits two things' : 'the free-looking grab';
    return { square: f.target, job: `stays away from ${shot}, which fails here`, failsPast: `played ${shot}, which loses ${f.loses} here`, failsWould: `play ${shot}, which loses ${f.loses} here`, mechanism: false };
  },
  // THE DEFLECTION (`deflectionOn`): the good move pulls a guard off its job
  // and wins what it guarded; the other move does not.
  deflection: (c) => {
    const d = deflectionOn(c.fen);
    const strip = (x: string): string => x.replace(/^…/, '').replace(/[+#]$/, '');
    if (!d || strip(d.move) !== strip(c.good.san) || strip(d.move) === strip(c.other.san)) return null;
    const g = NAME[d.defender.piece]; const t = NAME[d.target.piece];
    return { square: d.target.square, job: `pulls their ${g} off its guard of the ${t} on ${d.target.square}`, failsPast: `left their ${g} guarding the ${t} on ${d.target.square}`, failsWould: `leave their ${g} guarding the ${t} on ${d.target.square}`, mechanism: true };
  },
  // THE DESPERADO (`desperadoAt`, the read's lines): a piece of yours that is
  // lost anyway takes something on its way out; the other move lets it go for
  // nothing.
  desperado: (c) => {
    const d = desperadoAt(c.fen, c.good.san, c.good.uci, c.reads ?? []);
    if (!d || !d.found || c.other.move.from === d.from) return null;
    if (legalSeeGainFor(c.other.board.fen(), d.from, c.them) <= 0) return null;
    // The other line takes it (their first two replies): a piece that walks
    // away with check is not "for nothing" (real game: …Qxb2, Bxb7 …Ne2+).
    if (![1, 3].some((k) => c.otherLine[k]?.slice(2, 4) === d.from)) return null;
    const p = NAME[d.piece];
    return { square: d.from, job: `sells your ${p} on ${d.from}, lost anyway, for their ${NAME[d.captured]}`, failsPast: `let your ${p} on ${d.from} go for nothing`, failsWould: `let your ${p} on ${d.from} go for nothing`, mechanism: true };
  },
  // THE POISONED PIECE (`poisonedPiece`): after the good move a piece of
  // yours that looks loose cannot be taken (taking it walks into mate); after
  // the other move the same piece is simply loose.
  'poisoned-piece': (c) => {
    const g = poisonedPiece(c.fen, c.good.san);
    if (!g || poisonedPiece(c.fen, c.other.san)) return null;
    const at = c.other.board.get(g.square);
    if (!at || at.color !== c.mover || at.type !== g.piece) return null;
    if (legalSeeGainFor(c.other.board.fen(), g.square, c.them) <= 0) return null;
    const p = NAME[g.piece];
    return { square: g.square, job: `makes your ${p} on ${g.square} poisoned: taking it runs into mate`, failsPast: `left your ${p} on ${g.square} free to take`, failsWould: `leave your ${p} on ${g.square} free to take`, mechanism: true };
  },
  // THE BASE OF THE CHAIN (`chainBase`): the good move hits the base of their
  // pawn chain so it falls, or guards yours; the other move does neither.
  'chain-base': (c) => {
    const g = chainBase(c.fen, c.good.san, true);
    if (!g) return null;
    const o = chainBase(c.fen, c.other.san, true);
    if (o && o.key === g.key) return null;
    const sq = g.key.split(':')[2];
    return g.act === 'hit'
      ? { square: sq, job: `hits the base of their pawn chain on ${sq}`, failsPast: `left the base of their pawn chain on ${sq} alone`, failsWould: `leave the base of their pawn chain on ${sq} alone`, mechanism: true }
      : { square: sq, job: `guards the base of your pawn chain on ${sq}`, failsPast: `left the base of your pawn chain on ${sq} to fall`, failsWould: `leave the base of your pawn chain on ${sq} to fall`, mechanism: true };
  },
  // THE KING RACE (`kingRace`): after the good move your king reaches the
  // escort square of the passed pawn first; after the other move theirs does.
  'king-race': (c) => {
    if (c.good.move.piece !== 'k') return null;
    const g = kingRace(c.good.board.fen(), c.mover);
    const o = kingRace(c.other.board.fen(), c.mover);
    if (!g || !o || g.pawn !== o.pawn || g.first === o.first) return null;
    const mineFirst = g.first === c.mover;
    const whose = g.side === c.mover ? 'your' : 'their';
    return mineFirst
      ? { square: g.escort, job: `gets your king to ${g.escort} first, beside ${whose} passed pawn`, failsPast: `let their king reach ${g.escort} first`, failsWould: `let their king reach ${g.escort} first`, mechanism: true }
      : null;
  },
  // ── ROUND 7 ──
  // THE SECOND ATTACKER (`secondAttacker`): the good move brings a second
  // piece against a target, so the count now wins it (or taking there mates);
  // the other move does not.
  'second-attacker': (c) => {
    const g = secondAttacker(c.fen, c.good.san);
    // A pawn won by the count is the weak pawn's story (`pressure`, the pile-on
    // route); a pawn here speaks only for the mate on it.
    if (!g || c.other.move.to === g.target || (g.targetPiece === 'p' && !g.mate)) return null;
    const o = secondAttacker(c.fen, c.other.san);
    if (o && o.target === g.target) return null;
    if (legalSeeGainFor(c.other.board.fen(), g.target, c.mover) > 0) return null;
    const t = NAME[g.targetPiece]; const n = NAME[g.newcomer.piece]; const p = NAME[g.partner.piece];
    const job = g.mate ? `brings your ${n} beside your ${p} against ${g.target}, so taking there is mate` : `brings your ${n} beside your ${p} against their ${t} on ${g.target}, so taking there now wins it`;
    return { square: g.target, job, failsPast: `left your ${p} alone against their ${t} on ${g.target}`, failsWould: `leave your ${p} alone against their ${t} on ${g.target}`, mechanism: true };
  },
  // THE THREAT MADE (`ownThreat`): after the good move, handed the move back,
  // you would win material or mate; after the other move, not the same.
  'own-threat': (c) => {
    const g = ownThreat(c.fen, c.good.san);
    if (!g || g.carry.san.includes('=') || (!g.mate && (!g.won || g.gain < 1))) return null;
    const o = ownThreat(c.fen, c.other.san);
    if (o && o.carry.to === g.carry.to && o.mate === g.mate) return null;
    // In check, a threat from a piece the move did not move stood there
    // already: the check only held it off (real game: …Ke8 "threatening"
    // …Rxe2, the rook on c2 since before the check).
    if (new Chess(c.fen).inCheck() && g.carry.from !== c.good.move.to) return null;
    // The other move takes the target itself (real game: …Rxe2+ against
    // …Rbe7 "threatening" …Rxe2+): nothing was left out of danger.
    if (g.won && c.other.move.to === g.won.square) return null;
    const carry = `${c.mover === 'b' ? '…' : ''}${g.carry.san}`;
    if (g.mate) return { square: g.carry.to, job: `threatens mate with ${carry}`, failsPast: `gave them no mate to stop`, failsWould: `give them no mate to stop`, mechanism: true };
    const w = g.won as { square: string; piece: string };
    const t = NAME[w.piece] ?? 'piece';
    return { square: w.square, job: `threatens ${carry}, ${g.trap ? 'winning' : 'taking'} their ${t} on ${w.square}`, failsPast: `left their ${t} on ${w.square} out of danger`, failsWould: `leave their ${t} on ${w.square} out of danger`, mechanism: true };
  },
  // THE GUARD CUT (`pawnCutsGuard`): the good move's pawn lands between their
  // slider and the piece it guarded, which is now lost by the count.
  'guard-cut': (c) => {
    const g = pawnCutsGuard(c.fen, c.good.san, true);
    if (!g) return null;
    const o = pawnCutsGuard(c.fen, c.other.san, true);
    if (o && o.key === g.key) return null;
    const [, slider, victim] = g.squares as [string, string, string];
    const before = new Chess(c.fen);
    const s = before.get(slider as Square); const v = before.get(victim as Square);
    if (!s || !v) return null;
    return { square: victim, job: `cuts their ${NAME[s.type]} off from their ${NAME[v.type]} on ${victim}, which has no guard now`,
      failsPast: `left their ${NAME[s.type]} on ${slider} guarding the ${NAME[v.type]} on ${victim}`, failsWould: `leave their ${NAME[s.type]} on ${slider} guarding the ${NAME[v.type]} on ${victim}`, mechanism: true };
  },
  // THE PINNED GUARD (`pinnedPawnGuard`): the good move hits a unit whose one
  // pawn guard is pinned to the king and cannot take back.
  'pinned-guard': (c) => {
    const g = pinnedPawnGuard(c.fen, c.good.san, true);
    if (!g) return null;
    const o = pinnedPawnGuard(c.fen, c.other.san, true);
    if (o && o.key === g.key) return null;
    const [, target, pawn] = g.squares as [string, string, string];
    const t = c.good.board.get(target as Square);
    if (!t) return null;
    return { square: target, job: `hits their ${NAME[t.type]} on ${target}, whose pawn guard on ${pawn} is pinned and cannot take back`,
      failsPast: `left their ${NAME[t.type]} on ${target} alone`, failsWould: `leave their ${NAME[t.type]} on ${target} alone`, mechanism: true };
  },
  // THE HUNTED QUEEN (`queenHunt`): the good move hits their queen with a
  // smaller piece and it has no safe square; or your own queen leaves a
  // square where one move of theirs would trap it, and the other move leaves
  // it there.
  'queen-hunt': (c) => {
    const g = queenHunt(c.fen, c.good.san, null);
    if (!g) return null;
    if (g.shape === 'escape') {
      if (!g.net || c.other.move.from === g.queen) return null;
      const net = dots(c, g.net.san);
      return { square: g.queen, job: `gets your queen off ${g.queen} before it is trapped there`, failsPast: `left your queen on ${g.queen}, where ${net} traps it`, failsWould: `leave your queen on ${g.queen}, where ${net} traps it`, mechanism: true };
    }
    if (g.shape !== 'boxed' || !g.hunter) return null;
    const o = queenHunt(c.fen, c.other.san, null);
    if (o && o.shape === 'boxed' && o.queen === g.queen) return null;
    const h = NAME[g.hunter.piece];
    return { square: g.queen, job: `hits their queen on ${g.queen} with your ${h}, and it has no safe square`, failsPast: `left their queen on ${g.queen} free to get out`, failsWould: `leave their queen on ${g.queen} free to get out`, mechanism: true };
  },
  // THE PROMOTION (`promotionPlayed`): the good move makes the piece the
  // board needs; the other makes a queen on the same square, which fails.
  'promotion-choice': (c) => {
    if (c.other.move.promotion !== 'q' || c.other.move.to !== c.good.move.to) return null;
    const g = promotionPlayed(c.fen, c.good.san, null);
    if (!g || g.queenMissed || g.choice.piece === 'q') return null;
    const r = g.choice.reason; const p = NAME[g.choice.piece]; const to = g.choice.to;
    switch (r.kind) {
      case 'knight-mates': return { square: to, job: `makes a knight on ${to}, which gives mate`, failsPast: 'made a queen, which gives no mate', failsWould: 'make a queen, which gives no mate', mechanism: true };
      case 'knight-forks': return { square: to, job: `makes a knight on ${to} with check, hitting their queen on ${r.target}`, failsPast: `made a queen and let their queen on ${r.target} go`, failsWould: `make a queen and let their queen on ${r.target} go`, mechanism: true };
      case 'knight-checks': return { square: to, job: `makes a knight on ${to} with check`, failsPast: 'made a queen, which gives no check and lets them hold', failsWould: 'make a queen, which gives no check and lets them hold', mechanism: true };
      case 'queen-stalemates': return { square: to, job: `makes ${withArticle(p)} on ${to}, which keeps the win`, failsPast: 'made a queen, which is stalemate', failsWould: 'make a queen, which is stalemate', mechanism: true };
      case 'queen-trap': return { square: to, job: `makes ${withArticle(p)} on ${to}, which keeps the win`, failsPast: `made a queen, which walks into ${r.trap.check} and a stalemate`, failsWould: `make a queen, which walks into ${r.trap.check} and a stalemate`, mechanism: true };
      case 'queen-lost': return { square: to, job: `makes ${withArticle(p)} on ${to}, which no check can win`, failsPast: `made a queen, which ${dots(c, r.check)} wins`, failsWould: `make a queen, which ${dots(c, r.check)} wins`, mechanism: true };
      default: return null;
    }
  },
  // BOTH SAVED (`bothSaved`): two of your pieces hang, and the good move steps
  // one to a square that guards the other; the other move leaves one hanging.
  'both-saved': (c) => {
    const g = bothSaved(c.fen, c.good.san, []);
    if (!g || bothSaved(c.fen, c.other.san, [])) return null;
    const left = [g.other.square, g.moved.from].find((sq) => {
      if (c.other.move.from === sq) return false;
      const at = c.other.board.get(sq);
      return !!at && at.color === c.mover && legalSeeGainFor(c.other.board.fen(), sq, c.them) > 0;
    });
    if (!left) return null;
    const lp = NAME[c.other.board.get(left)?.type ?? 'p'];
    return { square: g.other.square, job: `steps your ${NAME[g.moved.piece]} to guard your ${NAME[g.other.piece]} on ${g.other.square}, saving both`,
      failsPast: `left your ${lp} on ${left} hanging`, failsWould: `leave your ${lp} on ${left} hanging`, mechanism: true };
  },
  // THE LOADED DISCOVERY (`loadedDiscovery`): after the good move, one of
  // your pieces stands alone between your rook, bishop or queen and their
  // king, so it moves with check; the board before had none, nor does the
  // other move's.
  'loaded-discovery': (c) => {
    const g = loadedDiscovery(c.good.board.fen(), c.mover);
    if (!g || !g.takes.length) return null;
    const was = loadedDiscovery(c.fen, c.mover);
    if (was && was.blocker.square === g.blocker.square) return null;
    const o = loadedDiscovery(c.other.board.fen(), c.mover);
    if (o && o.slider.square === g.slider.square) return null;
    const b = NAME[g.blocker.piece]; const s = NAME[g.slider.piece]; const t = g.takes[0].target;
    return { square: g.king, job: `lines your ${s} up behind your ${b} against their king, so the ${b} takes their ${NAME[t.piece]} on ${t.square} with check`,
      failsPast: `left their king on ${g.king} off your ${s}'s line`, failsWould: `leave their king on ${g.king} off your ${s}'s line`, mechanism: true };
  },
  // WHICH WAY TO CASTLE (`castlingWing`): the good move castles to the wing
  // where they have a pawn on every file; the other castles toward the files
  // they have none on, roads for their rooks.
  'castling-wing': (c) => {
    const g = castlingWing(c.fen, c.good.san, c.mover);
    const o = castlingWing(c.fen, c.other.san, c.mover);
    if (!o || o.kind !== 'into' || !g || g.kind !== 'away') return null;
    const files = o.squares.slice(1).map((q) => q[0]);
    if (files.length < 2) return null;
    const roads = `the ${andList(files.map((f) => `${f}-`))}files`;
    return { square: kingOf(c.good.board, c.mover), job: 'castles to the wing where they still have a pawn on every file', failsPast: `castled toward ${roads}, open roads for their rooks`, failsWould: `castle toward ${roads}, open roads for their rooks`, mechanism: false };
  },
  // THE SAFE SQUARE (`outOfReach`): the good move puts the piece where no pawn
  // and no smaller piece can chase it; the other move puts the same piece
  // where one can.
  'out-of-reach': (c) => {
    if (c.other.move.from !== c.good.move.from) return null;
    const g = outOfReach(c.fen, c.good.san, [c.other.uci]);
    if (!g || g.contrast.left || g.contrast.square !== c.other.move.to) return null;
    const p = NAME[g.piece]; const sq = g.contrast.square; const ch = g.contrast.chase;
    const by = 'now' in ch ? `their ${NAME[ch.now.piece]} on ${ch.now.square} hits it` : `${dots(c, ch.move)} chases it`;
    return { square: g.square, job: `puts your ${p} where no pawn or smaller piece can chase it`, failsPast: `put your ${p} on ${sq}, where ${by}`, failsWould: `put your ${p} on ${sq}, where ${by}`, mechanism: false };
  },
  // A WING LEVER WITH NO PIECES (`wingWithoutPieces`): the other move pushes
  // a pawn lever on a wing where none of your pieces stand, so the file it
  // opens is theirs; the good move does not.
  'wing-without-pieces': (c) => {
    const o = wingWithoutPieces(c.fen, c.other.san, c.mover);
    if (!o || wingWithoutPieces(c.fen, c.good.san, c.mover)) return null;
    return { square: o.push.to, job: `keeps the ${o.wing} pawns back until your pieces are there`, failsPast: `pushed the ${o.push.to[0]}-pawn on the ${o.wing} with none of your pieces there to use the file`, failsWould: `push the ${o.push.to[0]}-pawn on the ${o.wing} with none of your pieces there to use the file`, mechanism: false };
  },
  // THE BOX (`kingBoxMove`): against a bare king, the good move shrinks the
  // box your rook or queen shuts it into; the other does not shrink it as far.
  'king-box': (c) => {
    const g = kingBoxMove(c.fen, c.good.san, c.mover);
    if (!g) return null;
    const o = kingBoxMove(c.fen, c.other.san, c.mover);
    if (o && o.after.area <= g.after.area) return null;
    const p = NAME[g.after.pieceType];
    return { square: g.after.piece, job: `shrinks the box your ${p} shuts their king into`, failsPast: `left their king more room inside the box`, failsWould: `leave their king more room inside the box`, mechanism: false };
  },
  // THE PIN AND ITS JOBS (`pinStrain`): the good move pins a piece of theirs,
  // and the pinned piece was the guard of another unit you hit; the other
  // move makes no such pin.
  'pin-strain': (c) => {
    const g = pinStrain(c.fen, c.good.san).find((d) => d.holder === c.mover && d.strained.some((s) => s.square !== c.other.move.to));
    if (!g) return null;
    if (pinStrain(c.fen, c.other.san).some((d) => d.holder === c.mover && d.pinned === g.pinned)) return null;
    const s = g.strained.find((x) => x.square !== c.other.move.to) as { square: string; piece: string };
    const pn = NAME[g.pinnedPiece]; const sn = NAME[s.piece];
    return { square: g.pinned, job: `pins their ${pn} on ${g.pinned} to their ${NAME[g.behindPiece]}, so it can no longer guard their ${sn} on ${s.square}`,
      failsPast: `left their ${pn} on ${g.pinned} free to guard their ${sn} on ${s.square}`, failsWould: `leave their ${pn} on ${g.pinned} free to guard their ${sn} on ${s.square}`, mechanism: true };
  },
  // THE KICK INTO A PIN (`pinComing`): the good move's pawn hits a piece of
  // theirs, and every quiet retreat walks into a pin; the other move kicks
  // nothing there.
  'pin-coming': (c) => {
    if (c.good.move.piece !== 'p') return null;
    const g = pinComing(c.good.board.fen());
    if (!g || !g.by.includes(c.good.move.to)) return null;
    if (c.other.move.piece === 'p' && pinComing(c.other.board.fen(), g.kicked)) return null;
    const k = NAME[g.kickedPiece];
    return { square: g.kicked, job: `kicks their ${k} on ${g.kicked}, and every quiet retreat runs into the pin ${c.mover === 'b' ? '…' : ''}${g.san}`,
      failsPast: `left their ${k} on ${g.kicked} where it stood`, failsWould: `leave their ${k} on ${g.kicked} where it stood`, mechanism: true };
  },
  // THE TRADE KEPT (`tradeKeptAt`): the other move makes an even trade the
  // good move keeps off the board, and the piece traded off had a job: the
  // guard of one of your units, or pressure on their king.
  'trade-kept': (c) => {
    if (!c.reads || !c.other.move.captured) return null;
    const before = c.reads.map((r, i) => ({ rank: i + 1, evaluation: r.evaluation, moves: [...r.moves], mate: r.mate ?? null }));
    const g = tradeKeptAt({ fenBefore: c.fen, san: c.good.san, before, priorMove: null, theirLast: c.prior });
    if (!g || g.trade.from !== c.other.move.from || g.trade.to !== c.other.move.to) return null;
    const p = NAME[g.trade.piece];
    if (g.reason.kind === 'guard') {
      const gd = NAME[g.reason.guarded.piece]; const sq = g.reason.guarded.square;
      return { square: g.trade.from, job: `keeps your ${p} on ${g.trade.from}, the guard of your ${gd} on ${sq}`,
        failsPast: `traded off your ${p} on ${g.trade.from}, and your ${gd} on ${sq} lost its guard`, failsWould: `trade off your ${p} on ${g.trade.from}, and your ${gd} on ${sq} would lose its guard`, mechanism: true };
    }
    if (g.reason.kind === 'pressure') {
      return { square: g.trade.from, job: `keeps your ${p} on ${g.trade.from} bearing on their king`,
        failsPast: `traded off your ${p} on ${g.trade.from}, which bore on their king on ${g.reason.king}`, failsWould: `trade off your ${p} on ${g.trade.from}, which bears on their king on ${g.reason.king}`, mechanism: false };
    }
    return null;
  },
  // THE TENSION KEPT (`tensionReleased`): the other move takes first, at
  // least half a pawn worse than the good quiet move, and their take-back
  // gains them something (a piece out, a file, a freed piece, a pawn left
  // alone).
  'tension-kept': (c) => {
    // Pawn tension only: a piece taking a piece is a trade, said by its own
    // readers (real game: Bxd7+ "freeing their rook" beside the bishop pair).
    if (!c.reads || c.good.move.captured || c.other.move.piece !== 'p' || c.reads[0]?.moves[0] !== c.good.uci) return null;
    const lines = c.reads.map((r) => ({ moves: r.moves, cp: r.evaluation, mate: r.mate ?? null }));
    const reply = c.otherLine[1] ? sanOf(c.other.board.fen(), c.otherLine[1]) : null;
    const t = tensionReleased(c.fen, c.other.san, lines, null, reply, c.mover);
    if (!t || !t.gains.length) return null;
    const to = c.other.move.to;
    return { square: to, job: `keeps the tension on ${to}`,
      failsPast: `took on ${to} first, and their take-back ${t.gains[0].text}`, failsWould: `take on ${to} first, and their take-back ${t.gains[0].text}`, mechanism: false };
  },
};
/** A UCI move as SAN on `fen`. */
function sanOf(fen: string, u: string): string | null {
  try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })?.san ?? null; } catch { return null; }
}
/** The from/to squares of a SAN on a board (for re-playing it elsewhere). */
function sanSquares(fen: string, san: string): { from: string; to: string } {
  try { const m = new Chess(fen).move(san); return { from: m.from, to: m.to }; } catch { return { from: 'a1', to: 'a1' }; }
}

/** The readers said beside a big cost the line does not show: their fact is
 *  the tactic itself (a piece hit, a move of theirs taken away). Every other
 *  board cause under a cost of two pawns or more is a side effect of what the
 *  engine sees past the line (real games: f4 against Nf4, four pawns). */
export const COST_EXEMPT_READERS: ReadonlySet<WhyCauseReader> = new Set(['counter-threat', 'prophylaxis', 'queen-net', 'boxed-piece', 'tied-defender', 'pin-break', 'opens-check', 'breakthrough', 'opposition']);
/** The readers whose fact IS the material the line shows (a pawn queens
 *  through the breakthrough): never a side effect of it. */
export const MATERIAL_STORY_READERS: ReadonlySet<WhyCauseReader> = new Set(['breakthrough']);
/** The cost from which a board cause must be one of `COST_EXEMPT_READERS`. */
export const BOARD_CAUSE_COST_CAP = 200;
/** The readers whose fact is itself a threat: said beside a forcing move. */
const THREAT_READERS: ReadonlySet<WhyCauseReader> = new Set(['counter-threat', 'back-rank', 'into-camp', 'pressure', 'piece-cage', 'file-trade', 'simplify', 'key-defender',
  'queen-net', 'boxed-piece', 'tied-defender', 'pin-break', 'opens-check', 'kick', 'breakthrough',
  // Round 5: the forcing move's own facts — the order of captures, the
  // in-between capture, the deflection, the desperado sale, the stock shot.
  'capture-order', 'takes-first', 'deflection', 'desperado', 'pattern-fails',
  // …and their threat that can wait: its point is that the forcing move comes first.
  'false-alarm', 'poisoned-piece',
  // Round 7: the count that now wins, the threat made, the guard cut or
  // pinned, the hunted queen, the promotion, both pieces saved, the loaded
  // discovery.
  'second-attacker', 'own-threat', 'guard-cut', 'pinned-guard', 'queen-hunt', 'promotion-choice', 'both-saved', 'loaded-discovery',
  // Round 8: the pin made and the kick into one.
  'pin-strain', 'pin-coming']);
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
/** IS THE GOOD MOVE FORCING? The student is in check; or it gives check; or
 *  it takes a piece (not a pawn: a pawn trade is structure) the other move
 *  does not take on the same square; or it newly hits a piece of theirs worth
 *  more than the hitter, or a piece (not a pawn) nothing of theirs guards. */
export function goodIsForcing(fen: string, good: Side, other: Side, mover: Color, goodLine: readonly string[]): boolean {
  const before = new Chess(fen);
  if (before.inCheck() || good.board.inCheck()) return true;
  // A capture they take straight back (the good line's reply, on the same
  // square) is a trade, and a trade's reason is the board after it.
  const retaken = (goodLine[1] ?? '').slice(2, 4) === good.move.to;
  if (good.move.captured && good.move.captured !== 'p' && !retaken && !(other.move.captured && other.move.to === good.move.to)) return true;
  const them: Color = mover === 'w' ? 'b' : 'w';
  const hitter = VAL[good.move.piece];
  for (const row of good.board.board()) for (const p of row) {
    if (!p || p.color !== them || p.type === 'k') continue;
    if (!good.board.attackers(p.square, mover).includes(good.move.to)) continue;
    if (before.attackers(p.square, mover).length > 0 && VAL[p.type] <= hitter) continue;
    if (VAL[p.type] > hitter || (p.type !== 'p' && good.board.attackers(p.square, them).length === 0)) return true;
  }
  return false;
}

/** The move at `ply` of a line, when it is forcing: a check, or a capture of
 *  a piece (not a pawn) that is not a recapture on the square just moved to. */
export function forcingContinuation(fen: string, line: readonly string[], ply: number): 'check' | 'capture' | null {
  if (line.length <= ply) return null;
  const c = new Chess(fen);
  let prev: Move | null = null;
  for (let k = 0; k <= ply; k += 1) {
    let m: Move | null = null;
    try { m = c.move({ from: line[k].slice(0, 2), to: line[k].slice(2, 4), promotion: line[k][4] }); } catch { return null; }
    if (!m) return null;
    if (k === ply) {
      if (c.inCheck()) return 'check';
      if (m.captured && m.captured !== 'p' && !(prev && prev.to === m.to)) return 'capture';
      return null;
    }
    prev = m;
  }
  return null;
}

/** Does the line's reply (its second move) take a piece (not a pawn) on `sq`,
 *  with nothing taking back there (a recapture makes it a trade)? */
function takesOn(fen: string, line: readonly string[], sq: string): boolean {
  const u = line[1];
  if (!line[0] || !u || u.slice(2, 4) !== sq || (line[2] ?? '').slice(2, 4) === sq) return false;
  try {
    const c = new Chess(fen);
    c.move({ from: line[0].slice(0, 2), to: line[0].slice(2, 4), promotion: line[0][4] });
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    return !!m.captured && m.captured !== 'p';
  } catch { return false; }
}

/** EVERY BOARD CAUSE between the good move's line and the other's, highest
 *  stakes first. Empty when the moves are the same or illegal. */
export function boardCauses(fen: string, goodLine: readonly string[], otherLine: readonly string[], costCp: number | null, context: BoardContext): BoardCause[] {
  if (!goodLine[0] || !otherLine[0] || goodLine[0] === otherLine[0]) return [];
  let mover: Color;
  try { mover = new Chess(fen).turn(); } catch { return []; }
  const good = side(fen, goodLine[0]); const other = side(fen, otherLine[0]);
  if (!good || !other) return [];
  const c: Ctx = { fen, mover, them: mover === 'w' ? 'b' : 'w', phase: phaseOfFen(fen) ?? 'middlegame', good, other, goodLine, otherLine, costCp, reads: context.reads, prior: context.prior };
  // A FORCING good move — or the student in check — has a forcing reason (the
  // check, the capture, the piece it hits), and a board cause beside it is a
  // side effect, never its why (real games, step 1: "Bxh7+ keeps the pawns in
  // front of your king", "f4 keeps your space" when f4 hits the queen). Only
  // the readers whose fact IS a threat stay.
  const forcing = goodIsForcing(fen, good, other, mover, goodLine);
  // A FORCING CONTINUATION in either line — their reply to the other move
  // checks or takes a piece, or the good move's follow-up does — is the
  // tactical reason the engine shows; a board cause is then a side effect
  // ("Bd3 left your queen shut in" where …Qg5+ is the point). A check against
  // the king is still the king shelter's own story.
  const tactic = forcingContinuation(fen, otherLine, 1) ?? forcingContinuation(fen, goodLine, 2);
  // THE OTHER LINE PLAYS THE GOOD MOVE NEXT: the difference is the move in
  // between, never the good move's own job, which the other line gets a move
  // later (real games: …exd3 Bxd3 Nc6 "left a minor piece at home"; …Qe4+
  // Ka1 Kd7 "left your king less sheltered"). A positional edge then speaks
  // for nothing; a tactic may still be what the tempo gave away.
  const goodNext = c.otherLine[2] === goodLine[0];
  // THE OTHER MOVE HANGS THE PIECE IT MOVED: it stepped (taking nothing) to a
  // square their reply takes it on. The lost piece is the story, said by the
  // material cause; a board cause beside it is a side effect (real game:
  // …Rf6 "takes the squares their knight on h4 needs" against …Rh5, Qxh5).
  const hung = !other.move.captured && takesOn(fen, otherLine, other.move.to);
  const out: BoardCause[] = [];
  for (const reader of Object.keys(READERS) as WhyCauseReader[]) {
    if (goodNext && READER_KIND[reader] === 'positional') continue;
    if (hung && !MATERIAL_STORY_READERS.has(reader)) continue;
    if (forcing && !THREAT_READERS.has(reader)) continue;
    if (tactic && !THREAT_READERS.has(reader) && !(tactic === 'check' && reader === 'king-shelter')) continue;
    let r: ReturnType<Reader> = null;
    try { r = READERS[reader](c); } catch { r = null; }
    if (r) out.push({ reader, stakesCp: READER_STAKES[reader], ...r, concept: r.concept ?? READER_CONCEPT[reader] });
  }
  return out.sort((a, b) => b.stakesCp - a.stakesCp);
}

/** The past tense of a job's first verb ("stops their break" → "stopped their
 *  break"): Review and the decision's past forms say the same job. */
const PAST: Readonly<Record<string, string>> = {
  develops: 'developed', pushes: 'pushed', opens: 'opened', covers: 'covered', gives: 'gave', cuts: 'cut', shoulders: 'shouldered', blocks: 'blocked', hits: 'hit', keeps: 'kept', gets: 'got', stops: 'stopped', puts: 'put', doubles: 'doubled',
  brings: 'brought', makes: 'made', piles: 'piled', answers: 'answered', takes: 'took', boxes: 'boxed',
  plants: 'planted', leaves: 'left', threatens: 'threatened', lines: 'lined', shrinks: 'shrank', saves: 'saved', steps: 'stepped', castles: 'castled', offers: 'offered', trades: 'traded', challenges: 'challenged', reroutes: 'rerouted', sets: 'set',
};
export function pastOf(job: string): string {
  return job.replace(/^(\w+)/, (w) => PAST[w] ?? w);
}
