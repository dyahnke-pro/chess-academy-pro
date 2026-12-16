// habitMoments — HIS RULES OF THUMB, SAID ON THE MOVE THEY BELONG TO (Danya
// transcript gold, principle / habit / practical, 2026-12-06).
//
// A principle cannot be said every move. Each one here is a TRIGGERED read:
// a computable moment where the rule is the right lesson, read off the board,
// the game's own history and the engine's reads. The data says only what the
// board proves; the renderer words it (`teachingSentence.renderHabitMoment`).
//   · ahead-check — the student is ahead in material won in the last few
//     moves: the stretch where most players go wrong; what is loose now;
//   · fork-scan — the student grabs material: no knight of theirs can (or one
//     can) hit two units at once after the grab;
//   · threat-bias — a capture that threatens is no better than the quiet one;
//   · centre-locked — the move locks the centre: piece placement decides;
//   · second-move — a piece moves twice in the opening with the centre closed
//     and the engine does not punish it;
//   · chain-defence — a pawn props up an advanced chain their pawns will hit;
//   · open-centre — a pawn exchange opens the centre for the better-developed
//     side against a king still at home;
//   · king-walk — a king walks out with the queens on;
//   · assets — the student is newly winning: the list of assets to convert;
//   · won-ending — a won ending: the order of the plan, then play it fast;
//   · win-most — several moves win; the best wins the most;
//   · grab-or-simple — a pawn grab near the best leaves the piece attacked, a
//     simpler move keeps nearly the same score;
//   · plain-move — winning, the quiet move beats the flashy check or sacrifice;
//   · castling-opens — the move clears the last square between king and rook;
//   · looks-scary — their pieces crowd your king, the engine says you are fine;
//   · not-the-recapture — they take; taking back is the reflex, but a bigger
//     capture elsewhere wins more.
//
// PURE: chess.js and the shared board readers.
import { clockReads, type ClockRead, type GameClock } from './timeTroubleDetector';
import { moveJob, THEIRS } from './bookMoveWhy';
import { NO_FOLLOW, settledNetForLine, computeExchangeLedger, materialGainWords, heardProofCut } from './exchangeLedger';
import { moveStops } from './moveStops';
import { pieceSafeSquares } from './queenNet';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { materialBalance, MATERIAL_VALUE } from './pieceValues';
import { leadUpWords } from './exchangeLedger';
/** A point count as pawns, only where the board has no pieces to name. */
const pawnsWords = (n: number): string => (n === 1 ? 'a pawn' : `${n} pawns' worth`);
import { legalSeeGainFor, bestCaptureGainFor, asIfToMove as asIfToMoveOrNull } from './positionReadingService';
import { lockedPawnPairs, isPassedPawnAt } from './boardStructure';
import type { AnalysisLine } from '../types';
import { mastersMovesSync, respectedMasterMove } from './masterPlayLookup';
import { evalBand, type EvalBand } from './evalBand';
import { wcGap } from './winChance';
import { loadedCaptures, decisionWeightOf } from './evalWords';
import OPENING_CHARACTER from '../data/opening-character.json';
import { rawFiring } from './firingSwitch';
import { namedStructureStanding } from './namedStructure';
import { plyOfFen } from '../utils/plyOfFen';
import { humanMoveProbabilities } from './humanMove';
import CLUB_PRACTICE from '../data/club-practice.json';

export interface Unit { square: string; piece: PieceSymbol }
export type HabitMoment =
  | { kind: 'ahead-check'; seat: 'student'; lead: number; leadWords: string; loose: Unit[];
    /** what brings the check now: material just won, or the luft move that gives the castled king its first flight square */
    when: 'won' | 'luft' }
  | { kind: 'fork-scan'; seat: 'student'; grab: string; forks: Array<{ knight: string; square: string; targets: Unit[] }> }
  | { kind: 'threat-bias'; seat: 'student'; threatSan: string; hit: Unit; quietSan: string; gapCp: number }
  | { kind: 'centre-locked'; mine: boolean; white: string; black: string; early: boolean }
  | { kind: 'second-move'; mine: boolean; piece: PieceSymbol; to: string; home: number; closed: boolean }
  | { kind: 'chain-defence'; mine: boolean; pawn: string; lever: string; target: string }
  | { kind: 'open-centre'; mine: boolean; king: string }
  | { kind: 'king-walk'; mine: boolean; king: string }
  | { kind: 'assets'; material: string; passers: string[]; bishopPair: boolean; kingHome: string | null }
  | { kind: 'won-ending'; wing: 'queenside' | 'kingside' | null; passers: string[] }
  | { kind: 'win-most'; seat: 'student'; best: string; next: string; gapCp: number;
      /** What each line nets for the student at its settled end, in pieces
       *  ("a knight", "a pawn"), or null when the ledger cannot say. */
      bestWins: string | null; nextWins: string | null }
  // ── need 14-16 (2026-12-08) ──
  | { kind: 'castling-opens'; mine: boolean; wing: 'kingside' | 'queenside'; castle: string; both: boolean }
  | { kind: 'grab-or-simple'; seat: 'student'; piece: PieceSymbol; square: string; rim: boolean; alt: string; gapCp: number; best: boolean }
  | { kind: 'plain-move'; seat: 'student'; flashy: string; how: 'check' | 'sacrifice'; gapCp: number }
  | { kind: 'looks-scary'; mine: boolean; king: string; attackers: Unit[]; winning: boolean }
  | { kind: 'not-the-recapture'; seat: 'student'; took: string; square: string; recapture: string; best: string; wins: Unit }
  | { kind: 'ahead-trade'; seat: 'student'; lead: number; leadWords: string; coming: boolean }
  | { kind: 'defender-back'; mine: boolean; piece: PieceSymbol; to: string; covers: string[] }
  | { kind: 'see-the-mate'; seat: 'student'; moves: number }
  | { kind: 'book-standing'; mine: boolean; band: 'main' | 'respected' | 'rare'; pct: number; games: number; total: number; main?: { san: string; pct: number } }
  /** The move against the other common master move here, by share (work-b29, QVw8 #111/#124, QJ3Y #29). */
  | { kind: 'book-compare'; mine: boolean; more: boolean; other: string; pct: number; otherPct: number; total: number }
  // ── round 3 (habits3, 2026-12-07) ──
  | { kind: 'two-jobs'; mine: boolean; jobs: HabitJob[] }
  | { kind: 'same-target'; seat: 'student'; prev: string; target: Unit; took: string[]; safeLeft: string[] }
  | { kind: 'their-next'; attacked: Unit[]; next: string | null; home: Unit[] }
  | { kind: 'sideline-answer'; seat: 'student'; theirs: string; theirPct: number; pct: number }
  | { kind: 'past-book'; seat: 'student'; theirs: string }
  | { kind: 'attack-stalled'; mine: false; went: string; wing: 'kingside' | 'queenside' }
  | { kind: 'toothless'; mine: false; best: string; costCp: number }
  | { kind: 'sideline-met'; mine: false; yours: string; yourPct: number; engineBest: boolean; bookPct: number | null }
  | { kind: 'rim-for-centre'; seat: 'student'; rim: Unit; guards: Unit[] }
  /** The student's sound move seems to drop a piece: the obvious capture of it
   *  is refuted in the engine's read after the move (`refute`: the student's
   *  answer to it). */
  /** A pawn move that takes away the square their piece answers the plan
   *  move with (`plan` then `reply` in the engine's read before the move). */
  /** A fianchetto start against their centre pawn, the student's own centre
   *  pawns still home: the hypermodern idea (`bishop`: where it will stand). */
  | { kind: 'hypermodern'; bishop: string; pawns: string[] }
  | { kind: 'prophylaxis'; square: string; piece: Unit; plan: string; reply: string }
  | { kind: 'looks-impossible'; piece: Unit; take: string; refute: string; gapCp: number }
  | { kind: 'think-budget'; mine: boolean; band: 'only' | 'complex' | 'won-many' | 'captures'; moves: string[]; gapCp: number; played: boolean; captures?: number }
  | { kind: 'clock'; read: ClockRead }
  | { kind: 'won-not-simple'; mine: boolean; only: string; next: string; bestCp: number; nextCp: number }
  | { kind: 'dynamic'; mine: boolean; contacts: Array<{ from: string; to: string }> }
  | { kind: 'lost-early'; seat: 'student'; move: number }
  | { kind: 'punish-order'; seat: 'student'; order: string[]; next: string; gapCp: number }
  | { kind: 'key-issue'; seat: 'student'; lost: number; threat: { by: Unit; target: Unit } | null; watch: string | null; band: EvalBand }
  | { kind: 'keep-going'; seat: 'student'; reply: string | null; costCp: number }
  | { kind: 'level-not-mistake'; mine: false; best: string | null; costCp: number;
    /** The move's own job (`moveJob`, their seat, compact form) when it is not the engine's
     *  own choice: what makes a non-best move sound is what it does. Null when none. */
    job: string | null }
  | { kind: 'quiet'; mine: boolean }
  | { kind: 'squeeze'; seat: 'student'; only: string; next: string; gapCp: number; squares: string[] }
  | { kind: 'centre-piece'; seat: 'student'; piece: PieceSymbol; square: string; eyes: string[]; theirKing?: string | null }
  | { kind: 'save-or-play'; seat: 'student'; pawn: string; best: string; gapCp: number }
  | { kind: 'cash-in'; seat: 'student'; lead: number; leadWords: string; plies: number }
  | { kind: 'castle-side'; seat: 'student'; wing: 'kingside' | 'queenside'; gap: string; healthy: boolean }
  | { kind: 'opening-character'; name: string; classes: OpeningClass[]; mine: boolean | null; against: boolean; gist: string | null; made: boolean }
  | { kind: 'out-of-book'; mine: boolean; total: number; games: number }
  | { kind: 'study-pointer'; theme: StudyTheme; squares: string[] }
  | { kind: 'reply-findable'; best: string; band: 'natural' | 'hard'; p1400: number; p2000: number; rank: number }
  | { kind: 'club-practice'; mine: boolean; band: 'most-played' | 'dubious-scores' | 'scores-well' | 'met-in-practice'; pct: number; oneIn?: number; masterPct?: number; score: number; others: number; games: number; best: string | null; costCp: number | null; motif: 'greek-gift' | null }
  // ── round 4 (games 6–10 habits, 2026-12-08) ──
  /** `next` (v4 #141, his "still check whether they hit your rook"): the
   *  student's unguarded rooks and queen not hit now, each with every move of
   *  theirs that would hit it next — said only when the unit simply takes
   *  each hitter for free. */
  | { kind: 'attacked-not-threat'; seat: 'student'; hits: Array<{ unit: Unit; by: Unit[]; guards: Unit[] }>; gaveUp: boolean; next: Array<{ unit: Unit; moves: string[] }> }
  | { kind: 'king-xray-flight'; mine: boolean; king: string; flight: string; slider: Unit; again: Unit | null }
  | { kind: 'undefended'; mine: boolean; target: Unit; how: 'hit' | 'xray'; move: string | null; check: boolean; homeBishop: string | null; via: Unit | null; slider: Unit | null; /** mirror build 6 (-FRuD #228/#229): the student's front piece can step off the x-ray WITH A CAPTURE (`san`, Black's with dots), so the capture uncovers the hit. No verdict on the capture: the line has to be worked out. */ uncover: { san: string; takes: PieceSymbol } | null }
  | { kind: 'threat-ignored'; mine: boolean; unit: Unit; by: Unit; best: string; played: boolean; moved: boolean; counter: Unit | null; exposedKing?: string | null;
      /** WHAT THEIR THREAT COSTS THEM (Danya v4 …Nc3 against gxf4: "ask what
       *  the defence costs them"): the material the engine's line, its
       *  ignoring move first, nets the mover at its settled end — two pawns'
       *  worth or more — in pieces; null otherwise. */
      nets: string | null }
  | { kind: 'pawn-storm-calm'; seat: 'student'; pawn: string; king: string; cp: number }
  | { kind: 'question-automatic'; mine: boolean; auto: string; gapCp: number }
  | { kind: 'autopilot'; mine: boolean; best: string; costCp: number }
  /** A plain move that stops their move, a little below the engine's best
   *  (Danya v4 h3 against …Bg4: unpleasant to face; d5 is the engine's). */
  | { kind: 'practical-stop'; mine: boolean; best: string; costCp: number; stops: string; would: string; squares: string[] }
  /** The student's move stops their idea, and an earlier move of this game
   *  did too (Danya v4: h3 against …Bg4, a4 against …b5). */
  | { kind: 'prophylaxis-thread'; seat: 'student'; stops: string; would: string; earlierSan: string; earlierStops: string; squares: string[] }
  | { kind: 'left-loose'; mine: boolean; unit: Unit; by: Unit; costCp: number | null }
  | { kind: 'escape-squares'; seat: 'student'; piece: PieceSymbol; from: string; to: string; bad: string[]; safe: number }
  | { kind: 'queen-hunted'; queenMine: boolean; queen: string; by: Unit; safe: string[] }
  | { kind: 'convert-pawns'; seat: 'student'; lead: number; pawn: string; played: boolean; rooks: number }
  | { kind: 'push-drawback'; mine: boolean; holes: string[]; eyed: Array<{ hole: string; by: Unit }>; king: string }
  | { kind: 'tempo-not-best'; who: 'mover' | 'reply'; mine: boolean; tempo: string; how: 'check' | 'kick'; target: Unit | null; best: string; gapCp: number }
  /** `onGuard`: a block onto a square the checker's side attacks, held there by a guard of its own side (358s #321, Rf3 under the king on g3). */
  | { kind: 'check-answer'; checkedMine: boolean; given: boolean; king: string; hold: string[]; bad: { san: string; gapCp: number; how: CheckAnswer } | null; played: string | null; blocks: string[]; onGuard?: { san: string; square: string; guard: string; guardOn: string } }
  | { kind: 'blocks-own-piece'; mine: boolean; piece: PieceSymbol; shut: string; by: string }
  /** a piece went to a square and came straight back: two moves for nothing, and the other side's move in between came for free (`free`: that move, a Black move with its dots) */
  | { kind: 'there-and-back'; moverMine: boolean; piece: string; home: string; away: string; free: string }
  | { kind: 'careful-reply'; replierMine: boolean; target: Unit; hold: string[]; bad: string; gapCp: number; run?: { gapCp: number; exact: boolean } | null; /** the hit unit holds by stepping forward as well as by going back: the forward move (SAN) */ forward?: string }
  | { kind: 'castle-pick'; pickerMine: boolean; king: string; best: string; wing: 'kingside' | 'queenside'; theirs: 'kingside' | 'queenside' | null }
  | { kind: 'win-objective'; seat: 'student'; cp: number; piece: PieceSymbol; to: string; targets: Unit[] }
  /** A minor kicked by a pawn can trade itself off or step back, and stepping back is as good (KwbA #66/#71). */
  /** A knight leaves home toward the centre though its usual square is taken and the rim square was open (KwbA #61). */
  | { kind: 'knight-not-rim'; mine: boolean; from: string; to: string; rim: string; usual: string }
  /** mirror 26ZXZEiudhA #157: the student's pawn push takes a central square their knight could jump to next. */
  | { kind: 'square-first'; square: string; knight: string }
  /** mirror 26ZXZEiudhA #140: the student's passed pawn runs, and their king
   *  is outside its square (own pieces in its path counted as tempi). */
  | { kind: 'pawn-runs'; pawn: string; promo: string; steps: number; clear: Unit[]; king: string; kingMoves: number }
  /** gaps-r7 (QVw8 #51): their move answers a check, and a unit of the
   *  student's that was already hit before the check is still hit — the
   *  engine's best saves it. */
  | { kind: 'threat-after-check'; answer: string; unit: Unit; by: Unit;
      /** REQUIRED: the squares the hit unit can go to without being won there
       *  (`pieceSafeSquares`, read on the board after the answer); null when the read cannot stand. */
      safe: string[] | null }
  /** lessons-none-r7 (OE2p #30, QVw8 #234/#257): a quiet move newly aims a piece
   *  at a square next to the other king, and the engine says it wins nothing:
   *  one move rarely decides — do not fear every one-move threat. */
  | { kind: 'calm-threat'; mine: boolean; piece: PieceSymbol; to: string; aim: string; king: string; gainCp: number }
  | { kind: 'retreat-or-trade'; mine: boolean; stage: 'kick' | 'retreat'; piece: PieceSymbol; from: string; retreat: string; trade: string; pawn: string }
  /** mirror build 6 (-FRuD #332): low on the clock, a piece of the student's
   *  is hit but guarded, and it shields a bigger piece behind it on the same
   *  line: every move it has lets the slider take that piece. The quick move
   *  is the wrong one. Said only when the student did not move it. */
  | { kind: 'hurry-shield'; seat: 'student'; leftSec: number; shield: Unit; by: Unit; behind: Unit }
  /** mirror build 6 (-FRuD #280): their move lets the student trade off one of
   *  the pieces aimed at the student's king — the engine's own best line makes
   *  the trade. `line`: the moves up to the capture, Black's with dots. */
  | { kind: 'attacker-traded'; seat: 'student'; played: string; line: string[]; piece: PieceSymbol; from: string; aim: string; king: string }
  /** mirror build 6 (-FRuD #351): they grab a pawn, the engine had a better
   *  move by `gapCp`, and the student's best reply is a check: the attack
   *  moves first. `played`/`best`/`reply` carry Black's dots. */
  /** The student's development is complete on the board the move is played
   *  on (no minor at home, king castled): the plan starts. `brk`: the pawn
   *  break the standing structure gives the student, with the pawn it hits
   *  and, when the structure's usual break is held, that square. */
  | { kind: 'development-done'; seat: 'student'; first: boolean; brk: { square: string; hits: string; held: string | null; wing: 'kingside' | 'queenside' | 'centre'; dot: '…' | '' } | null }
  /** THE OPENING'S STOPS, RECAPPED where development is done (Danya v4:
   *  "develop, then h3 and a4 to take their ideas away"): the student's moves
   *  this game, the move played included, that took a pin, kick or fork of
   *  theirs away — two or more. */
  | { kind: 'opening-recap'; seat: 'student'; stops: ReadonlyArray<{ san: string; stops: string; now: boolean }>;
      /** The plan the recap hands on (Danya v4 game 0: "and secure d4 with
       *  c3"): the student's central pawn, hit hard with no pawn guard, and
       *  the push that gives it one (`pawnGuardPlan`, on the board after the
       *  move); the minor that must step off first. Null when none. */
      guard: { pawn: string; move: string; blocker: { piece: string; square: string } | null } | null }
  /** A pawn break after which the engine's line is a run of trades: at
   *  least four captures in its first six moves, material level at the end
   *  and the score level. `line` is the run, dotted; `off` what each side
   *  loses, as words. */
  | { kind: 'liquidation'; mine: boolean; line: string[]; off: string[]; square: string }
  /** A king step out of check onto the square a piece of its own needed:
   *  the engine's line steps elsewhere and later blocks a check on `square`
   *  with `block`; the move played costs `costCp` and is met by `check`. */
  | { kind: 'blocking-square-taken'; mine: boolean; square: string; better: string; block: string; check: string; costCp: number }
  /** The student's capture leaves them material up, and the engine still
   *  has them clearly worse: their next moves in its line (`moves`, at least
   *  one a check) all come on the wing of the student's king. */
  | { kind: 'pawn-for-initiative'; seat: 'student'; up: number; moves: string[]; wing: 'kingside' | 'queenside'; king: string; cp: number }
  /** The student hits a pawn; the engine's defence is to push it one step,
   *  and the squares that pawn covered (`holes`) are then covered by no pawn
   *  of theirs — squares of the colour on which they have no bishop left and
   *  the student still has one. */
  | { kind: 'colour-gone'; seat: 'student'; pawn: string; push: string; holes: string[]; colour: 'dark' | 'light' }
  /** Their costly move has more than one good answer: each of `answers`
   *  (strongest first) leaves the student at least a pawn ahead by the
   *  engine's read of the board after it. */
  | { kind: 'punish-many'; seat: 'student'; answers: string[]; costCp: number }
  /** After the student's move, a pawn push of theirs (`push`) hits a piece
   *  of the student's (`hits`), but the engine reads it at least a pawn worse
   *  than their best (`best`): its line answers with a capture (`take`, of
   *  `took`) that threatens mate on `mateOn`. */
  | { kind: 'push-fails-mate'; seat: 'student'; push: string; hits: Unit; best: string; take: string; took: Unit; mateOn: string; costCp: number }
  /** The move played passes over a rook move the engine rates clearly
   *  better, and from that square the rook has a lift to the enemy king:
   *  up the file to `via`, across to `to`, where it gives check. */
  | { kind: 'missed-lift'; mine: boolean; best: string; from: string; via: string; to: string; king: string; costCp: number }
  /** A pawn break played too soon: it costs real value now, and a line the
   *  engine rates about as good as its best plays the same push later,
   *  after `first`. */
  | { kind: 'break-too-soon'; mine: boolean; first: string[]; target: string; costCp: number }
  | { kind: 'grab-lets-attack'; seat: 'student'; played: string; best: string; reply: string; gapCp: number; pawn: string; mate: boolean }

export type CheckAnswer = 'king' | 'block' | 'capture';

export type HabitJob = { job: 'blocks-check' } | { job: 'develops'; piece: PieceSymbol } | { job: 'threatens'; unit: Unit } | { job: 'defends'; unit: Unit } | { job: 'wins'; unit: Unit };
export type OpeningClass = 'solid' | 'positional' | 'attacking' | 'dynamic';
/** A board theme a book in the app's library teaches (`STUDY_SHELF`). */
export type StudyTheme = 'isolated-pawns' | 'rook-ending' | 'pawn-ending';
/** WHERE TO STUDY IT: each theme's chapter in the app's own library
 *  (src/data/library, public-domain books), by book id and the page heading as
 *  it stands there (a test holds every heading to the library). */
export const STUDY_SHELF: Record<StudyTheme, { book: string; title: string; author: string; heading: string }> = {
  'isolated-pawns': { book: 'my-system', title: 'My System', author: 'Nimzowitsch', heading: 'Chapter III · Section 3 — The isolani as an end game weakness' },
  'rook-ending': { book: 'chess-fundamentals', title: 'Chess Fundamentals', author: 'Capablanca', heading: '28. ENDINGS WITH ONE ROOK AND PAWNS' },
  'pawn-ending': { book: 'chess-fundamentals', title: 'Chess Fundamentals', author: 'Capablanca', heading: '3. PAWN ENDINGS' },
};

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const boardOf = (fen: string): Chess | null => { try { return new Chess(fen); } catch { return null; } };
const sign = (c: Color): number => (c === 'w' ? 1 : -1);
/** A read's score from `side`'s chair (mate as ±10000). */
function cpFor(l: AnalysisLine | undefined, side: Color): number | null {
  if (!l) return null;
  if (l.mate != null) return sign(side) * (l.mate > 0 ? 10000 : -10000);
  return l.evaluation == null ? null : sign(side) * l.evaluation;
}
const CENTRE_FILES = new Set(['c', 'd', 'e', 'f']);
const HOME: Record<string, readonly string[]> = { wn: ['b1', 'g1'], wb: ['c1', 'f1'], bn: ['b8', 'g8'], bb: ['c8', 'f8'] };
const minorsHome = (c: Chess, side: Color): number => (['n', 'b'] as const).reduce((n, t) => n + HOME[`${side}${t}`].filter((s) => { const p = c.get(s as Square); return p?.type === t && p.color === side; }).length, 0);
const kingSquare = (c: Chess, side: Color): string | null => { for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === side) return p.square; return null; };
const castled = (c: Chess, side: Color): boolean => { const k = kingSquare(c, side); return !!k && ['g', 'c', 'b', 'h'].includes(k[0]) && k[1] === (side === 'w' ? '1' : '8'); };
/** Minor pieces out plus one for a castled king. */
const development = (c: Chess, side: Color): number => 4 - minorsHome(c, side) + (castled(c, side) ? 1 : 0);

/** Material balance for `side` after each ply of `history`. */
function balances(history: readonly string[], side: Color): number[] | null {
  const c = new Chess();
  const out: number[] = [];
  try { for (const s of history) { c.move(s); out.push(sign(side) * materialBalance(c.fen())); } } catch { return null; }
  return out;
}
/** How many plies the run of `ok` balances at the end has lasted. */
function runLength(bals: readonly number[], ok: (b: number) => boolean): number {
  let n = 0;
  for (let i = bals.length - 1; i >= 0 && ok(bals[i]); i--) n++;
  return n;
}

/** Units of `side` the other side can win outright on `fen`. */
/** Squares the king of `side`, on its back rank, has on the rank in front of it: empty or holding a piece of the
 *  other side, and not attacked by it. 0 when the king is off its back rank. */
function flightSquares(fen: string, side: Color): number {
  const b = boardOf(fen); if (!b) return 0;
  const k = b.findPiece({ type: 'k', color: side })[0]; if (!k) return 0;
  const back = side === 'w' ? '1' : '8'; const front = side === 'w' ? 2 : 7;
  if (k[1] !== back) return 0;
  const them: Color = side === 'w' ? 'b' : 'w';
  let n = 0;
  for (const df of [-1, 0, 1]) {
    const f = k.charCodeAt(0) + df; if (f < 97 || f > 104) continue;
    const sq = `${String.fromCharCode(f)}${front}` as Square;
    const p = b.get(sq);
    if (p && p.color === side) continue;
    if (!b.isAttacked(sq, them)) n += 1;
  }
  return n;
}

function looseUnits(fen: string, side: Color): Unit[] {
  const c = boardOf(fen);
  if (!c) return [];
  const out: Unit[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== side || p.type === 'k') continue;
    if (legalSeeGainFor(fen, p.square, other(side)) > 0) out.push({ square: p.square, piece: p.type });
  }
  return out;
}

/** The eight squares around a king. */
function kingRing(sq: string): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]);
  const out: string[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    if (!df && !dr) continue;
    const nf = f + df; const nr = r + dr;
    if (nf >= 97 && nf <= 104 && nr >= 1 && nr <= 8) out.push(`${String.fromCharCode(nf)}${nr}`);
  }
  return out;
}

/** Squares a knight on `sq` attacks. */
function knightReach(sq: string): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]);
  const out: string[] = [];
  for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
    const nf = f + df; const nr = r + dr;
    if (nf >= 97 && nf <= 104 && nr >= 1 && nr <= 8) out.push(`${String.fromCharCode(nf)}${nr}`);
  }
  return out;
}

/** Knight landings for `side` (to move on `fen`) that hit two of the other
 *  side's units worth a minor or more (the king counts). */
function knightForks(fen: string, side: Color): Array<{ knight: string; square: string; targets: Unit[] }> {
  const c = boardOf(fen);
  if (!c || c.turn() !== side) return [];
  const out: Array<{ knight: string; square: string; targets: Unit[] }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n') continue;
    const targets: Unit[] = [];
    for (const s of knightReach(m.to)) {
      const p = c.get(s as Square);
      if (p && p.color !== side && (p.type === 'k' || MATERIAL_VALUE[p.type] >= 3)) targets.push({ square: s, piece: p.type });
    }
    if (targets.length < 2) continue;
    // A landing the other side simply takes for free is not a fork.
    const after = boardOf(fen); if (!after) continue;
    after.move(m.san);
    if (legalSeeGainFor(after.fen(), m.to as Square, other(side)) >= 3) continue;
    out.push({ knight: m.from, square: m.to, targets });
  }
  return out;
}

/** The non-pawn enemy unit a move newly attacks (a threat), or null. */
function newThreat(fenBefore: string, san: string): Unit | null {
  const c = boardOf(fenBefore);
  if (!c) return null;
  let mv; try { mv = c.move(san); } catch { return null; }
  if (c.inCheck()) return null;
  const mover = mv.color;
  const fenAfter = c.fen();
  const asIf = fenAfter.split(' '); asIf[1] = mover; asIf[3] = '-';
  const probe = boardOf(asIf.join(' '));
  if (!probe) return null;
  for (const m of probe.moves({ verbose: true })) {
    if (m.from !== mv.to || !m.captured || m.captured === 'p' || m.captured === 'k') continue;
    // Newly hit: the piece on `from` before the move did not hit it.
    const v = MATERIAL_VALUE[m.captured] ?? 0;
    if (v > (MATERIAL_VALUE[mv.piece] ?? 0) || legalSeeGainFor(fenAfter, m.to as Square, mover) > 0) return { square: m.to, piece: m.captured };
  }
  return null;
}

const sanOf = (fen: string, uci: string | undefined): string | null => {
  if (!uci) return null;
  const c = boardOf(fen);
  try { return c ? c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san : null; } catch { return null; }
};

function passersOf(fen: string, side: Color): string[] {
  const c = boardOf(fen);
  if (!c) return [];
  const out: string[] = [];
  for (const row of c.board()) for (const p of row) if (p && p.type === 'p' && p.color === side && isPassedPawnAt(fen, p.square, side)) out.push(p.square);
  return out;
}

function materialWords(fen: string, side: Color): string | null {
  const c = boardOf(fen);
  if (!c) return null;
  const count = (col: Color, t: PieceSymbol): number => c.board().flat().filter((p) => p && p.color === col && p.type === t).length;
  const d = (t: PieceSymbol): number => count(side, t) - count(other(side), t);
  const bal = sign(side) * materialBalance(fen);
  if (d('q') > 0) return 'an extra queen';
  if (d('r') > 0 && d('n') + d('b') >= 0) return 'an extra rook';
  if (d('n') + d('b') > 0 && d('r') >= 0) return 'an extra piece';
  if (bal >= 2) return `${bal} extra pawns' worth of material`;
  return null;
}

export interface HabitInput {
  fenBefore: string;
  san: string;
  /** The moves before this one, from the start (empty when unknown). */
  history: readonly string[];
  student: Color;
  /** The engine's MultiPV before the move and after it (White's view). */
  before: readonly AnalysisLine[];
  after: readonly AnalysisLine[];
  /** Every legal reply after the move, read (the replier's view), when the
   *  surface has them (a lesson's `everyAfter`); else null. */
  every?: ReadonlyArray<{ uci: string; cp: number }> | null;
  /** The game's clocks and ratings (`GameRecord` fields), when the surface
   *  has the game; null where it has none (a lesson line, a study). */
  clock?: GameClock | null;
}

/** ≥ this lead (pawns) is material won. */
const LEAD = 2;
/** The stretch "right after" winning it, in plies. */
const JUST_WON_PLIES = 12;
/** The mover, given a free move on `fen`, has a mate in one. */
function threatensMate(fen: string, mover: Color): boolean {
  const probe = boardOf(asIfToMove(fen, mover));
  if (!probe) return false;
  for (const m of probe.moves({ verbose: true })) {
    const b = new Chess(probe.fen());
    b.move(m);
    if (b.isCheckmate()) return true;
  }
  return false;
}
/** The least a move must give up in expected score (`winChance.wcGap`) to be
 *  called a slip (a pawn and a half from +5 is ~0.1, two pawns from level
 *  ~0.17; two pawns at +8 is ~0.05) and an autopilot move (40 centipawns from
 *  level is ~0.037). */
const SLIP_STAKES = 0.08;
/** A board the engine already calls decided (ten pawns, or a mate). */
const DECIDED_CP = 1000;
const AUTOPILOT_STAKES = 0.03;
const WINNING_CP = 300;
/** Under a pawn below the best: a practical move, not a mistake. */
const PRACTICAL_STOP_CP = 100;
/** A prophylactic move is sound: within a third of a pawn of the best. */
const PROPHYLAXIS_COST_CP = 35;
const SOUND_CP = 30;

/** No pawn on c–f can take a pawn on c–f, and a head-to-head pair stands there. */
function closedCentre(c: Chess, locked: number): boolean {
  // One head-to-head pair (1.e4 e5, an exchange's d4/d5) is not a closed
  // centre: the pawns beside it can still strike. Two pairs on c–f with no
  // capture left are.
  if (locked < 2) return false;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type !== 'p' || !CENTRE_FILES.has(p.square[0])) continue;
    const dir = p.color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const s = `${String.fromCharCode(p.square.charCodeAt(0) + df)}${Number(p.square[1]) + dir}`;
      const q = /^[a-h][1-8]$/.test(s) ? c.get(s as Square) : undefined;
      if (q && q.type === 'p' && q.color !== p.color && CENTRE_FILES.has(s[0])) return false;
    }
  }
  return true;
}


// ───────────── round 3 helpers ─────────────
const key4 = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const CHARACTER = OPENING_CHARACTER as Record<string, { name: string; classes: OpeningClass[]; ply: number; side?: 'w' | 'b' | null; gist?: string }>;
/** How long the game is still in its opening for the character's sake. */
const CHARACTER_LAST_MOVE = 15;
/** THE GAME'S OPENING, from its boards: the deepest character board the game
 *  passed through (the history's boards and the board after the move). A
 *  board's own ply is read off its FEN when no history is given, so the board
 *  that makes the opening is known from the board alone. */
function gameCharacter(history: readonly string[], fenBefore: string, fenAfter: string): { ch: (typeof CHARACTER)[string]; made: boolean; gist: string | null } | null {
  const passed: Array<(typeof CHARACTER)[string]> = [];
  // The board before the move is the opening's own board: the game is in it
  // (read off the board, when no history reaches it).
  const was = CHARACTER[key4(fenBefore)];
  if (was && plyOfFen(fenBefore) === was.ply) passed.push(was);
  const c = new Chess();
  for (const m of history) {
    try { c.move(m); } catch { break; }
    const k = CHARACTER[key4(c.fen())];
    if (k && c.history().length === k.ply && !passed.includes(k)) passed.push(k);
  }
  const here = CHARACTER[key4(fenAfter)];
  const made = !!here && plyOfFen(fenAfter) === here.ply;
  if (made && !passed.includes(here)) passed.push(here);
  const ch = passed[passed.length - 1];
  if (!ch) return null;
  // A deeper name keeps the gist of its family's first board (the Alekhine's
  // gist rides on its Normal Variation).
  const fam = (n: string): string => n.split(':')[0].trim();
  const gist = [...passed].reverse().find((x) => x.gist && fam(x.name) === fam(ch.name))?.gist ?? null;
  return { ch, made, gist };
}
/** The board after `moves` from the start, or null. */
function boardAfter(moves: readonly string[]): Chess | null {
  const c = new Chess();
  try { for (const m of moves) c.move(m); } catch { return null; }
  return c;
}
/** The SANs of the first `n` moves of a read's line from `fen`. */
function lineSans(fen: string, uci: readonly string[], n: number): string[] {
  const c = boardOf(fen);
  const out: string[] = [];
  if (!c) return out;
  for (const u of uci.slice(0, n)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
}
/** `fen` with `side` to move and no en passant square. */
/** A non-pawn, non-king unit of `side` the knight on `sq` attacks. */
function attackedPieces(b: Chess, sq: Square, side: Color): boolean {
  const f = sq.charCodeAt(0); const r = Number(sq[1]);
  return [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].some(([df, dr]) => {
    const ff = f + df; const rr = r + dr;
    if (ff < 97 || ff > 104 || rr < 1 || rr > 8) return false;
    const p = b.get(`${String.fromCharCode(ff)}${rr}` as Square);
    return !!p && p.color === side && p.type !== 'p' && p.type !== 'k';
  });
}

function asIfToMove(fen: string, side: Color): string {
  const p = fen.split(' '); p[1] = side; p[3] = '-'; return p.join(' ');
}
/** The squares the piece on `sq` can go to without being lost there. */
function safeSquares(fen: string, sq: string): string[] {
  const c0 = boardOf(fen);
  const p = c0?.get(sq as Square);
  if (!c0 || !p) return [];
  const probe = boardOf(asIfToMove(fen, p.color));
  if (!probe) return [];
  const out: string[] = [];
  for (const m of probe.moves({ verbose: true })) {
    if (m.from !== sq) continue;
    const a = boardOf(probe.fen()); if (!a) continue;
    a.move(m.san);
    if (legalSeeGainFor(a.fen(), m.to as Square, other(p.color)) <= 0) out.push(m.to);
  }
  return [...new Set(out)];
}
/** Units of `of` attacked by the piece standing on `from` (as if it were to move). */
function hitBy(fen: string, from: string, of: Color): Unit[] {
  const c = boardOf(fen);
  const p = c?.get(from as Square);
  if (!c || !p) return [];
  const probe = boardOf(asIfToMove(fen, p.color));
  if (!probe) return [];
  const out: Unit[] = [];
  for (const m of probe.moves({ verbose: true })) {
    if (m.from === from && m.captured && m.captured !== 'k') out.push({ square: m.to, piece: m.captured });
  }
  // a pawn hits diagonally whether or not it may move there now
  return out.filter((u, k) => out.findIndex((x) => x.square === u.square) === k && c.get(u.square as Square)?.color === of);
}
/** The masters' share of `san` at `fen` (0–100) and the board's total, or null. */
function bookShare(fen: string, san: string): { pct: number; total: number; top: boolean } | null {
  const book = mastersMovesSync(fen);
  if (!book || book.length === 0) return null;
  const total = book.reduce((n, m) => n + m.games, 0);
  if (total === 0) return null;
  const clean = (x: string): string => x.replace(/[+#!?]/g, '');
  const hit = book.find((m) => clean(m.san) === clean(san));
  const top = [...book].sort((a, b) => b.games - a.games)[0];
  return { pct: Math.round((100 * (hit?.games ?? 0)) / total), total, top: !!hit && hit === top };
}
const CENTRE_SQUARES = ['d4', 'd5', 'e4', 'e5'];
/** Club games (Lichess 1600–2000, blitz to classical) by board: the board's
 *  results and its most played moves with theirs (`build-club-practice.py`). */
const CLUB = CLUB_PRACTICE as unknown as Record<string, { t: [number, number, number]; m: Array<[string, number, number, number]> }>;
/** The club games' moves at `fen` (games each), most played first — the one
 *  read of the club table for every reader. Null where the table has no board. */
export function clubMovesAt(fen: string): Array<{ san: string; games: number }> | null {
  const row = CLUB[fen.split(' ').slice(0, 4).join(' ')];
  if (!row) return null;
  return row.m.map(([san, w, d, b]) => ({ san, games: w + d + b })).sort((a, b) => b.games - a.games);
}

/** Their pieces (not pawns, not the king) that attack a square next to or on `side`'s king. */
function kingZoneAttackers(c: Chess, side: Color): Unit[] {
  const k = kingSquare(c, side);
  if (!k) return [];
  const out: Unit[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const s = `${String.fromCharCode(k.charCodeAt(0) + df)}${Number(k[1]) + dr}`;
    if (!/^[a-h][1-8]$/.test(s)) continue;
    for (const a of c.attackers(s as Square, other(side))) {
      const p = c.get(a);
      if (p && p.type !== 'p' && p.type !== 'k' && !out.some((u) => u.square === a)) out.push({ square: a, piece: p.type });
    }
  }
  return out;
}

const fullmoveAt = (fen: string): number => Number(fen.split(' ')[5] ?? 99);

/** Their pawn grab is priced when the engine has a move at least this much better… */
const GRAB_COST_CP = 50;
/** …and the student stands at least this well after it. */
const GRAB_STUDENT_AHEAD_CP = 150;

/** The engine must have the student at least this much worse for the initiative to be called theirs. */
const INITIATIVE_CP = 150;
const LIQ_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const countWordsG = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? String(n);
/** A move must give up at least this much for a missed idea to be named. */
const LIFT_COST_CP = 150;
/** THE ROOK LIFT behind a quiet rook move (`uci`, played on `fen`): from its
 *  new square the rook can go along the file to `via` and from there along
 *  the rank to `to`, where it gives check — each step on empty squares and
 *  onto a square where the rook is not lost by the count. Null when the move
 *  is not a quiet rook move, or no such lift exists. Geometry only: it names
 *  where the rook can go, never that it wins. */
export function rookLift(fen: string, uci: string): { from: string; via: string; to: string; king: string } | null {
  const b = boardOf(fen);
  if (!b) return null;
  const side = b.turn();
  let m: Move;
  try { m = b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
  if (m.piece !== 'r' || m.captured || b.inCheck()) return null;
  const them: Color = side === 'w' ? 'b' : 'w';
  // An attacking idea: the queens are still on, and the rook changes file to
  // get there (a rook already on the file had the lift before the move).
  if (m.from[0] === m.to[0] || !b.board().flat().some((p) => p?.type === 'q' && p.color === side)) return null;
  const one = boardOf(asIfToMove(b.fen(), side));
  if (!one) return null;
  const king = kingSquare(one, them);
  if (!king) return null;
  for (const up of one.moves({ square: m.to as Square, verbose: true })) {
    if (up.captured || up.to[0] !== m.to[0]) continue;
    // A lift goes forward, into the middle of the board.
    const rank = Number(up.to[1]);
    const fwd = side === 'w' ? rank - Number(m.to[1]) : Number(m.to[1]) - rank;
    if (fwd < 2 || rank < 3 || rank > 6) continue;
    const x = new Chess(one.fen());
    x.move(up);
    if (x.inCheck() || legalSeeGainFor(x.fen(), up.to as Square, them) > 0) continue;
    const two = boardOf(asIfToMove(x.fen(), side));
    if (!two) continue;
    for (const across of two.moves({ square: up.to as Square, verbose: true })) {
      if (across.captured || across.to[1] !== up.to[1] || !across.san.includes('+') || Math.abs(across.to.charCodeAt(0) - king.charCodeAt(0)) > 1) continue;
      const y = new Chess(two.fen());
      y.move(across);
      if (legalSeeGainFor(y.fen(), across.to as Square, them) > 0) continue;
      return { from: m.to, via: up.to, to: across.to, king };
    }
  }
  return null;
}

/** THE ATTACKER TRADED OFF: on `fenAfter` (the student to move) the engine's
 *  line `uci` has the student take a piece of theirs with a piece worth the
 *  same and be taken back there (a trade) within its first three moves, and
 *  that piece, from where it stood on `fenBefore`, hit a square next to the
 *  student's king. */
export function attackerTrade(fenBefore: string, san: string, uci: readonly string[], student: Color): { line: string[]; piece: PieceSymbol; from: string; aim: string; king: string } | null {
  const b0 = boardOf(fenBefore);
  if (!b0 || b0.turn() === student) return null;
  const c = boardOf(fenBefore);
  if (!c) return null;
  let played: Move; try { played = c.move(san); } catch { return null; }
  const dot = (s: string, side: Color): string => (side === 'b' ? `…${s}` : s);
  const sans: string[] = []; const trail: Move[] = [];
  for (let k = 0; k < Math.min(uci.length, 4); k++) {
    let m: Move;
    try { m = c.move({ from: uci[k].slice(0, 2), to: uci[k].slice(2, 4), promotion: uci[k][4] }); } catch { return null; }
    trail.push(m); sans.push(dot(m.san, m.color));
    if (m.color !== student || !m.captured || m.captured === 'p') continue;
    if ((MATERIAL_VALUE[m.captured] ?? 0) !== (MATERIAL_VALUE[m.piece] ?? 0)) return null;
    const back = uci[k + 1];
    if (!back || back.slice(2, 4) !== m.to) return null;
    try { if (!new Chess(c.fen()).move({ from: back.slice(0, 2), to: back.slice(2, 4), promotion: back[4] })) return null; } catch { return null; }
    // Where the traded piece stood on the board the mover faced.
    let sq: string = m.to;
    for (let j = k - 1; j >= 0; j--) if (trail[j].color !== student && trail[j].to === sq) sq = trail[j].from;
    // They took on that square themselves: taking back is a recapture, not a
    // trade their move allowed.
    if (played.to === m.to && played.captured && k === 0) return null;
    if (played.to === sq) sq = played.from;
    const at = b0.get(sq as Square);
    if (!at || at.color === student || at.type !== m.captured) return null;
    const king = b0.board().flat().find((x) => x && x.type === 'k' && x.color === student)?.square;
    if (!king) return null;
    const aim = kingRing(king).find((r) => b0.attackers(r as Square, other(student)).includes(sq as Square));
    if (!aim) return null;
    return { line: sans, piece: m.captured, from: sq, aim, king };
  }
  return null;
}

/** A move of the shielding piece within this of the engine's best is no mistake: the lesson is not said. */
const SHIELD_MOVE_BAD_CP = 100;
/** A piece of `side` (to move) that a slider hits and its own side guards
 *  well enough, standing between that slider and a bigger piece of `side`:
 *  every legal move it has lets the slider take the piece behind for a gain. */
export function shieldTrap(fen: string, side: Color): { shield: Unit; by: Unit; behind: Unit } | null {
  const c = boardOf(fen);
  if (!c || c.turn() !== side) return null;
  const opp = other(side);
  const at = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : (`${String.fromCharCode(97 + f)}${r}` as Square));
  for (const row of c.board()) for (const s of row) {
    if (!s || s.color !== opp || (s.type !== 'b' && s.type !== 'r' && s.type !== 'q')) continue;
    const dirs = [...(s.type !== 'b' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : []), ...(s.type !== 'r' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [])];
    const f0 = s.square.charCodeAt(0) - 97; const r0 = Number(s.square[1]);
    for (const [df, dr] of dirs) {
      let shield: Unit | null = null; let behind: Unit | null = null;
      for (let k = 1; k < 8; k++) {
        const sq = at(f0 + df * k, r0 + dr * k);
        if (!sq) break;
        const p = c.get(sq);
        if (!p) continue;
        if (p.color !== side) break;
        if (!shield) { if (p.type === 'p' || p.type === 'k') break; shield = { square: sq, piece: p.type }; continue; }
        if (p.type !== 'k') behind = { square: sq, piece: p.type };
        break;
      }
      if (!shield || !behind) continue;
      const back: Unit = behind;
      if ((MATERIAL_VALUE[behind.piece] ?? 0) <= (MATERIAL_VALUE[shield.piece] ?? 0)) continue;
      // Guarded where it stands: taking it wins them nothing.
      const theirs = asIfToMove(fen, opp);
      if (legalSeeGainFor(theirs, shield.square as Square, opp) > 0) continue;
      const moves = c.moves({ square: shield.square as Square, verbose: true });
      if (moves.length === 0) continue;
      const allLose = moves.every((m) => {
        const b = new Chess(fen); b.move(m);
        if (b.isGameOver()) return false;
        const takes = b.moves({ verbose: true }).some((t) => t.from === s.square && t.to === back.square);
        return takes && legalSeeGainFor(b.fen(), back.square as Square, opp) > 0;
      });
      if (!allLose) continue;
      return { shield, by: { square: s.square, piece: s.type }, behind };
    }
  }
  return null;
}

/** A capture this close to the best (cp) is one that works. */
const CAPTURE_WORKS_CP = 50;
/** A quiet move this close to the best (cp) keeps the plan: a pawn at most. */
const PLAN_KEEP_COST_CP = 100;
/** The last move of `history` (SAN) CAPTURED on `sq`: a capture there is a
 *  take-back. A piece that merely moved there (Ne5, offering a trade) is no
 *  take-back: taking it is a choice among the captures (v4 …Nxe5). */
const lastMoveLandedOn = (history: readonly string[], sq: string): boolean => {
  const last = history[history.length - 1] ?? '';
  return last.includes('x') && (last.match(/[a-h][1-8]/g) ?? []).pop() === sq;
};
/** A capture this much below the replier's best (cp) is refuted. */
const IMPOSSIBLE_GAP_CP = 150;

export function habitMoments(i: HabitInput): HabitMoment[] {
  const out: HabitMoment[] = [];
  const before = boardOf(i.fenBefore);
  if (!before) return out;
  const mover = before.turn();
  const mine = mover === i.student;
  const c = boardOf(i.fenBefore);
  let mv; try { mv = c!.move(i.san); } catch { return out; }
  const after = c!;
  const fenAfter = after.fen();
  const moverBefore = cpFor(i.before[0], mover);
  const playedUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
  const playedLine = i.before.find((l) => l.moves[0] === playedUci);
  const moverAfter = cpFor(i.after[0], mover);
  const cost = moverBefore != null && moverAfter != null ? moverBefore - moverAfter : null;
  const studentAfter = cpFor(i.after[0], i.student);
  const bals = i.history.length > 0 ? balances(i.history, i.student) : null;

  // AHEAD — CHECK BEFORE YOU RELAX. The student, to move, is ahead by material
  // won in the last few moves, and the engine agrees it is a real edge.
  if (mine && bals && bals.length > 0) {
    const lead = sign(i.student) * materialBalance(i.fenBefore);
    const run = runLength(bals, (b) => b >= LEAD);
    if (lead >= LEAD && run > 0 && run <= JUST_WON_PLIES && moverBefore != null && moverBefore >= 150) {
      out.push({ kind: 'ahead-check', seat: 'student', lead, leadWords: leadUpWords(i.fenBefore, i.student) ?? pawnsWords(lead), loose: looseUnits(i.fenBefore, i.student), when: 'won' });
    } else if (lead >= LEAD && run > JUST_WON_PLIES && moverBefore != null && moverBefore >= 150 && cost != null && cost <= 50
      && mv.piece === 'p' && !mv.captured && flightSquares(i.fenBefore, mover) === 0 && flightSquares(fenAfter, mover) > 0) {
      // …and when the last safety move is made (mirror 1671V8LrEwk #83): the luft that gives the castled king its
      // first square off the back rank, played with a lead — the moment the danger looks over. Checked on the board
      // after the move: what is loose then.
      out.push({ kind: 'ahead-check', seat: 'student', lead, leadWords: leadUpWords(fenAfter, i.student) ?? pawnsWords(lead), loose: looseUnits(fenAfter, i.student), when: 'luft' });
    }
  }

  // THE GRAB — SCAN FOR FORKS. A sound capture that wins material for the student.
  if (mine && mv.captured && cost != null && cost <= 50) {
    const gain = sign(i.student) * (materialBalance(fenAfter) - materialBalance(i.fenBefore));
    if (gain > 0 && legalSeeGainFor(fenAfter, mv.to as Square, other(i.student)) <= 0) {
      out.push({ kind: 'fork-scan', seat: 'student', grab: mv.san, forks: knightForks(fenAfter, other(i.student)) });
    }
  }

  // A THREAT IS NOT BETTER FOR BEING A THREAT. The student's capture, and
  // another capture on the same square that hits a piece, rated no better.
  if (mine && mv.captured && playedLine && !newThreat(i.fenBefore, i.san)) {
    const playedCp = cpFor(playedLine, mover);
    for (const l of i.before) {
      if (l.moves[0] === playedUci || l.moves[0]?.slice(2, 4) !== mv.to) continue;
      const tSan = sanOf(i.fenBefore, l.moves[0]);
      const tCp = cpFor(l, mover);
      if (!tSan || tCp == null || playedCp == null || tCp - playedCp > SOUND_CP) continue;
      const hit = newThreat(i.fenBefore, tSan);
      if (hit) { out.push({ kind: 'threat-bias', seat: 'student', threatSan: tSan, hit, quietSan: mv.san, gapCp: playedCp - tCp }); break; }
    }
  }

  // THE CENTRE LOCKS. The move makes the first head-to-head pawn pair on c–f.
  const lockedBefore = lockedPawnPairs(before).filter((p) => CENTRE_FILES.has(p.white[0]));
  const lockedAfter = lockedPawnPairs(after).filter((p) => CENTRE_FILES.has(p.white[0]));
  if (mv.piece === 'p' && !closedCentre(before, lockedBefore.length) && closedCentre(after, lockedAfter.length)) {
    const made = lockedAfter.find((p) => p.white === mv.to || p.black === mv.to) ?? lockedAfter[0];
    out.push({ kind: 'centre-locked', mine, white: made.white, black: made.black, early: Number(i.fenBefore.split(' ')[5] ?? 99) <= 5 });
  }

  // THE SECOND MOVE OF A PIECE, AND THE CENTRE CLOSED. Opening; a minor that
  // already moved moves again, not to take, not to escape; pieces still at
  // home; the centre locked; the engine rates it within a third of a pawn.
  const fullmove = Number(i.fenBefore.split(' ')[5] ?? 99);
  if (fullmove <= 12 && (mv.piece === 'n' || mv.piece === 'b') && !mv.captured && !HOME[`${mover}${mv.piece}`].includes(mv.from)
    && legalSeeGainFor(i.fenBefore, mv.from as Square, other(mover)) <= 0 && lockedBefore.length > 0 && cost != null && cost <= SOUND_CP) {
    const home = minorsHome(after, mover);
    if (home > 0) out.push({ kind: 'second-move', mine, piece: mv.piece, to: mv.to, home, closed: closedCentre(before, lockedBefore.length) });
  }

  // A CHAIN IS WORTH ITS DEFENCE. A pawn move guards an own pawn in the other
  // half, and the engine's line brings their pawn against that chain.
  if (mv.piece === 'p' && !mv.captured) {
    const dir = mover === 'w' ? 1 : -1;
    const guarded = [-1, 1].map((df) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dir}`)
      .filter((s) => /^[a-h][1-8]$/.test(s)).find((s) => { const p = after.get(s as Square); return p?.type === 'p' && p.color === mover && (mover === 'w' ? Number(s[1]) >= 5 : Number(s[1]) <= 4); });
    const line = i.after[0]?.moves ?? [];
    if (guarded) {
      const b = boardOf(fenAfter);
      for (let k = 0; b && k < Math.min(line.length, 4); k++) {
        let m; try { m = b.move({ from: line[k].slice(0, 2), to: line[k].slice(2, 4), promotion: line[k][4] }); } catch { break; }
        if (m.color === mover || m.piece !== 'p') continue;
        const hits = [-1, 1].map((df) => `${String.fromCharCode(m.to.charCodeAt(0) + df)}${Number(m.to[1]) - dir}`);
        const target = [guarded, mv.to].find((s) => hits.includes(s));
        if (target) { out.push({ kind: 'chain-defence', mine, pawn: guarded, lever: m.san, target }); break; }
      }
    }
  }

  // THE CENTRE OPENS FOR THE BETTER-DEVELOPED SIDE. A pawn capture on c–f by
  // the side further developed, against a king still on its home square.
  if (mv.piece === 'p' && mv.captured && CENTRE_FILES.has(mv.from[0])) {
    const theirKing = kingSquare(after, other(mover));
    const home = other(mover) === 'w' ? 'e1' : 'e8';
    if (theirKing === home && development(after, mover) - development(after, other(mover)) >= 1 && moverAfter != null && moverAfter >= 100) {
      out.push({ kind: 'open-centre', mine, king: home });
    }
  }

  // THE KING WALKS OUT with the queens on.
  if (mv.piece === 'k' && !mv.san.startsWith('O-O')) {
    const queens = ['w', 'b'].every((s) => after.board().flat().some((p) => p && p.type === 'q' && p.color === s));
    const backRank = mover === 'w' ? '1' : '8';
    if (queens && mv.to[1] !== backRank && CENTRE_FILES.has(mv.to[0])) {
      const shield = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dr}`))
        .filter((s) => /^[a-h][1-8]$/.test(s) && after.get(s as Square)?.type === 'p' && after.get(s as Square)?.color === mover).length;
      if (shield <= 1) out.push({ kind: 'king-walk', mine, king: mv.to });
    }
  }

  // NEWLY WINNING — LIST THE ASSETS. The student's lead of a piece's worth
  // or more began in the last four plies and the engine says winning.
  if (bals && studentAfter != null && studentAfter >= WINNING_CP) {
    const all = [...bals, sign(i.student) * materialBalance(fenAfter)];
    const run = runLength(all, (b) => b >= 3);
    const words = materialWords(fenAfter, i.student);
    if (run > 0 && run <= 4 && words) {
      const bp = (s: Color): number => after.board().flat().filter((p) => p && p.color === s && p.type === 'b').length;
      const k = kingSquare(after, other(i.student));
      const kHome = k && ['d', 'e', 'f'].includes(k[0]) && k[1] === (i.student === 'w' ? '8' : '1') && !castled(after, other(i.student)) ? k : null;
      out.push({ kind: 'assets', material: words, passers: passersOf(fenAfter, i.student), bishopPair: bp(i.student) >= 2 && bp(other(i.student)) < 2, kingHome: kHome });
    }
  }

  // A WON ENDING — CHART THE ORDER. No queens, the student winning.
  const queensOff = !after.board().flat().some((p) => p && p.type === 'q');
  const pieceMaterial = (s: Color): number => after.board().flat().reduce((n, p) => n + (p && p.color === s && p.type !== 'p' && p.type !== 'k' ? MATERIAL_VALUE[p.type] : 0), 0);
  if (queensOff && studentAfter != null && studentAfter >= WINNING_CP && pieceMaterial('w') <= 16 && pieceMaterial('b') <= 16) {
    const pawns = (s: Color, wing: 'q' | 'k'): number => after.board().flat().filter((p) => p && p.type === 'p' && p.color === s && (wing === 'q' ? p.square[0] <= 'd' : p.square[0] >= 'e')).length;
    const wing = pawns(i.student, 'q') > pawns(other(i.student), 'q') ? 'queenside' : pawns(i.student, 'k') > pawns(other(i.student), 'k') ? 'kingside' : null;
    out.push({ kind: 'won-ending', wing, passers: passersOf(fenAfter, i.student) });
  }

  // SEVERAL MOVES WIN — THE BEST WINS THE MOST.
  // A QUIET BEST MOVE THAT WINS MORE THAN THE GRAB (Danya v4 Nge5 against
  // Rxd1: the knight move nets a knight, the capture only a pawn): the
  // comparison is with the best capture among the lines.
  if (mine && playedLine === i.before[0]) {
    const a0 = cpFor(i.before[0], mover);
    // The grab compared is a capture the engine has clearly below the best.
    const nextLine = mv.captured ? i.before[1] : i.before.slice(1, 5).find((l) => { const c = cpFor(l, mover); return (sanOf(i.fenBefore, l.moves[0]) ?? '').includes('x') && a0 != null && c != null && a0 - c >= 100; });
    const a = cpFor(i.before[0], mover); const b = nextLine ? cpFor(nextLine, mover) : null;
    const nextSan = sanOf(i.fenBefore, nextLine?.moves[0]);
    if (nextLine && a != null && b != null && nextSan && a >= 150 && b >= 40 && a - b >= 100 && a < 10000) {
      const nets = (l: AnalysisLine): { net: number | null; words: string | null } => {
        const sans: string[] = [];
        try { const c = new Chess(i.fenBefore); for (const u of l.moves) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { /* the playable prefix */ }
        const net = settledNetForLine(i.fenBefore, sans, mover);
        const ledger = net !== null && net > 0 ? computeExchangeLedger(i.fenBefore, sans, mover) : null;
        return { net, words: ledger ? materialGainWords(ledger) : null };
      };
      const x = nets(i.before[0]); const y = nets(nextLine);
      // The pieces are said only where the count agrees with the engine: the
      // best nets more than the other line.
      const said = x.words && y.words && x.net !== null && y.net !== null && x.net > y.net;
      out.push({ kind: 'win-most', seat: 'student', best: mv.san, next: nextSan, gapCp: a - b, bestWins: said ? x.words : null, nextWins: said ? y.words : null });
    }
  }
  // IT LOOKS SCARY — JUDGE IT CONCRETELY. After the move, three or more of
  // their pieces bear on the squares around the student's king (two or fewer
  // before), yet the engine still has the student clearly better and no mate
  // in its lines: count the real threats, not the pieces.
  {
    const zoneBefore = kingZoneAttackers(before, i.student);
    const zoneAfter = kingZoneAttackers(after, i.student);
    const mateAgainst = i.after.some((l) => l.mate != null && sign(i.student) * l.mate < 0);
    if (zoneAfter.length >= 3 && zoneBefore.length < 3 && studentAfter != null && studentAfter >= 150 && studentAfter < 10000 && !mateAgainst && !after.inCheck()) {
      out.push({ kind: 'looks-scary', mine, king: kingSquare(after, i.student) ?? '', attackers: zoneAfter, winning: studentAfter >= WINNING_CP });
    }
  }
  // THE MOVE CLEARS THE WAY TO CASTLE. Past the first moves, the moved piece
  // was the last one between the mover's king and a rook it may still castle
  // with, and castling to that side is now legal for them: a choice of wing
  // the other side has to see coming.
  if (fullmoveAt(i.fenBefore) >= 8 && mv.piece !== 'k' && !mv.flags.includes('k') && !mv.flags.includes('q')) {
    const back = mover === 'w' ? '1' : '8';
    for (const [wing, files, flag] of [['kingside', ['f', 'g'], 'k'], ['queenside', ['b', 'c', 'd'], 'q']] as const) {
      if (!files.includes(mv.from[0] as never) || mv.from[1] !== back) continue;
      const probe = boardOf(asIfToMove(fenAfter, mover));
      const kms = probe?.moves({ verbose: true }).filter((m) => m.piece === 'k' && (m.flags.includes('k') || m.flags.includes('q'))) ?? [];
      const cm = kms.find((m) => m.flags.includes(flag));
      if (cm) out.push({ kind: 'castling-opens', mine, wing, castle: cm.san, both: kms.length > 1 });
    }
  }
  // NOT THE REFLEX RECAPTURE — TAKE THE LINE THAT WINS THE MOST. They have
  // just captured; the student can take back on that square, but the engine's
  // best reply captures a bigger unit elsewhere and keeps a winning score.
  if (!mine && mv.captured) {
    const best = i.after[0];
    const bestCp = cpFor(best, i.student);
    const bestUci = best?.moves[0];
    const recaps = after.moves({ verbose: true }).filter((m) => m.to === mv.to && !!m.captured).sort((x, y) => MATERIAL_VALUE[x.piece] - MATERIAL_VALUE[y.piece]);
    const bm = bestUci ? after.moves({ verbose: true }).find((m) => m.from === bestUci.slice(0, 2) && m.to === bestUci.slice(2, 4)) : undefined;
    if (bm && bm.captured && bm.to !== mv.to && recaps.length > 0 && bestCp != null && bestCp >= 150
      && MATERIAL_VALUE[bm.captured] > MATERIAL_VALUE[mv.piece]) {
      out.push({ kind: 'not-the-recapture', seat: 'student', took: mv.san, square: mv.to, recapture: recaps[0].san, best: bm.san, wins: { square: bm.to, piece: bm.captured } });
    }
  }
  // AHEAD — TRADE. The student, ahead by two pawns or more, trades like for like.
  if (mine && mv.captured && mv.captured !== 'p' && MATERIAL_VALUE[mv.captured] === MATERIAL_VALUE[mv.piece] && cost != null && cost <= 50) {
    // The lead counts what the engine's line wins by force (a piece hanging
    // to the next move is already the student's).
    const pvEndFen = playedLine ? (() => { const c2 = boardOf(i.fenBefore); for (const u of playedLine.moves.slice(0, 4)) { try { c2!.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } } return c2 ? c2.fen() : null; })() : null;
    const pvEnd = pvEndFen ? sign(i.student) * materialBalance(pvEndFen) : -99;
    const now = sign(i.student) * materialBalance(i.fenBefore);
    const lead = Math.max(now, pvEnd);
    // the lead in words from the pieces on the board it is counted on
    const leadFen = pvEnd > now && pvEndFen ? pvEndFen : i.fenBefore;
    if (lead >= LEAD) out.push({ kind: 'ahead-trade', seat: 'student', lead, leadWords: leadUpWords(leadFen, i.student) ?? pawnsWords(lead), coming: now < LEAD });
  }

  // A DEFENDER COMES HOME. A minor steps back to its own back rank, and the
  // engine has it among its best (within a fifth of a pawn).
  if ((mv.piece === 'n' || mv.piece === 'b') && !mv.captured && mv.to[1] === (mover === 'w' ? '1' : '8') && mv.from[1] !== mv.to[1] && cost != null && cost <= 20) {
    const probe = boardOf(fenAfter.replace(/ [wb] /, ` ${mover} `).replace(/ [a-h][36] /, ' - '));
    const covers = probe ? [...new Set(probe.moves({ verbose: true }).filter((m) => m.from === mv.to).map((m) => m.to))] : [];
    const front = covers.filter((sq) => { const p = after.get(sq as Square); return !p || p.color === mover; });
    if (front.length >= 2) out.push({ kind: 'defender-back', mine, piece: mv.piece, to: mv.to, covers: front });
  }

  // A FORCED MATE IS ON: see it whole before you move.
  if (mine && i.before[0]?.mate != null && sign(mover) * i.before[0].mate > 0 && Math.abs(i.before[0].mate) <= 6 && playedLine === i.before[0]) {
    out.push({ kind: 'see-the-mate', seat: 'student', moves: Math.abs(i.before[0].mate) });
  }

  // WHERE THE MOVE STANDS IN MASTER PRACTICE.
  const book = mastersMovesSync(i.fenBefore);
  // A MOVE THE MASTERS PLAY here (`respectedMasterMove`): a book move is
  // never "toothless" or "autopilot" over a shallow read's few centipawns
  // (bc8, QVw89_6fh2Y#240: 1.c4 was called a stock move with no bite that
  // "gives up about half a pawn" to 1.e4 — at depth 20 the gap is a fifth of
  // a pawn, and 1.c4 is a main opening).
  const respectedBook = respectedMasterMove(i.fenBefore, mv.san);
  if (book && book.length > 0) {
    const total = book.reduce((n, m) => n + m.games, 0);
    const hit = book.find((m) => m.san === mv.san);
    const top = [...book].sort((a, b) => b.games - a.games)[0];
    if (total >= 200) {
      const games = hit?.games ?? 0;
      const pct = Math.round((100 * games) / total);
      if (hit && hit === top && pct >= 45) out.push({ kind: 'book-standing', mine, band: 'main', pct, games, total });
      // A respected move that is not the main one is said beside the main
      // one (Dj_hLEdDpAg#8: "…d5 instead" of his usual …Nf6, 35% to 41%).
      else if (hit && pct >= 10) out.push({ kind: 'book-standing', mine, band: 'respected', pct, games, total, ...(hit !== top ? { main: { san: top.san, pct: Math.round((100 * top.games) / total) } } : {}) });
      else if (hit && pct < 5 && cost != null && cost <= 50) out.push({ kind: 'book-standing', mine, band: 'rare', pct, games, total });
    }
    // THE MOVE AGAINST THE OTHER COMMON ONE (work-b29): computed on any
    // master count (the 200-game bar is a WHEN decision, left to FIRING; the
    // count rides on the moment): played at least twice as often as the next
    // master move, or the usual move played at least twice as often as it —
    // each with 5% of the games and three games or more.
    if (hit && total > 0) {
      const ranked = [...book].sort((a, b) => b.games - a.games);
      const pctOf = (g: number): number => Math.round((100 * g) / total);
      const pct = pctOf(hit.games);
      const other = hit === top ? ranked[1] : top;
      if (other && other.games >= 3 && pctOf(other.games) >= 5) {
        if (hit.games >= 2 * other.games) out.push({ kind: 'book-compare', mine, more: true, other: other.san, pct, otherPct: pctOf(other.games), total });
        else if (other.games >= 2 * hit.games && pct >= 1) out.push({ kind: 'book-compare', mine, more: false, other: other.san, pct, otherPct: pctOf(other.games), total });
      }
    }
  }
  // ════════════ round 3 (habits3) ════════════
  const fullmoveNo = Number(i.fenBefore.split(' ')[5] ?? 99);
  const moverLines = i.before.map((l) => ({ l, cp: cpFor(l, mover), san: sanOf(i.fenBefore, l.moves[0]) }));
  const playedCp = playedLine ? cpFor(playedLine, mover) : (moverAfter != null ? moverAfter : null);
  const playedCost = moverBefore != null && playedCp != null ? Math.max(0, moverBefore - playedCp) : null;
  // WHAT THE COST WEIGHS, in expected score (`wcGap`): two pawns given back at
  // +10 or inside a forced mate is no slip (OMpuTbOzyoc#158 Nf6+ at +9.6 next
  // to Rxc7's +10.2, #170 d5 still mating, depth 18) — the same centipawns
  // that decide a level game weigh almost nothing once the game is decided.
  const playedStakes = moverBefore != null && playedCp != null ? wcGap(moverBefore, playedCp) : null;

  // A PAWN GRAB THAT BRINGS COMPLICATIONS. The student's piece takes a pawn
  // near the engine's best, but stands attacked where it landed, and a
  // simpler move (no pawn grab) keeps nearly the same score: the practical
  // choice in a fast game.
  if (mine && mv.captured === 'p' && mv.piece !== 'p' && mv.piece !== 'k' && playedCost != null && playedCost <= 30 && playedCp != null && Math.abs(playedCp) < 300
    && after.attackers(mv.to as Square, other(mover)).length > 0 && legalSeeGainFor(fenAfter, mv.to as Square, other(mover)) <= 0) {
    for (const l of i.before) {
      const u = l.moves[0];
      if (!u || u === playedUci) continue;
      const lc = cpFor(l, mover);
      if (lc == null || playedCp - lc > 60) continue;
      const probe = boardOf(i.fenBefore);
      let am; try { am = probe!.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { continue; }
      if (am.captured === 'p') continue;
      out.push({ kind: 'grab-or-simple', seat: 'student', piece: mv.piece, square: mv.to, rim: mv.to[0] === 'a' || mv.to[0] === 'h', alt: am.san, gapCp: Math.max(0, playedCp - lc), best: playedLine === i.before[0] });
      break;
    }
  }
  // THE PLAIN MOVE BEATS THE SPECTACULAR ONE. The student, winning, plays a
  // quiet move near the engine's best, while a check or a sacrifice on the
  // board — the flashy try — is rated clearly lower by the engine.
  if (mine && !mv.captured && !after.inCheck() && playedCp != null && playedCp >= WINNING_CP && playedCp < 10000 && playedCost != null && playedCost <= 60) {
    for (const l of i.before) {
      const u = l.moves[0];
      if (!u || u === playedUci) continue;
      const lc = cpFor(l, mover);
      if (lc == null || playedCp - lc < 75) continue;
      const probe = boardOf(i.fenBefore);
      let fm; try { fm = probe!.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { continue; }
      const sac = fm.piece !== 'p' && fm.piece !== 'k' && legalSeeGainFor(probe!.fen(), fm.to as Square, other(mover)) >= MATERIAL_VALUE[fm.piece] - (fm.captured ? MATERIAL_VALUE[fm.captured] : 0) && MATERIAL_VALUE[fm.piece] > (fm.captured ? MATERIAL_VALUE[fm.captured] : 0);
      const how = probe!.inCheck() ? 'check' : sac ? 'sacrifice' : null;
      if (how) { out.push({ kind: 'plain-move', seat: 'student', flashy: fm.san, how, gapCp: playedCp - lc }); break; }
    }
  }

  // TWO JOBS AT ONCE. One move answers a check or saves a unit AND develops,
  // threatens or wins something.
  {
    const jobs: HabitJob[] = [];
    if (before.inCheck() && mv.piece !== 'k' && !mv.captured) jobs.push({ job: 'blocks-check' });
    const looseThen = looseUnits(i.fenBefore, mover).filter((u) => u.square !== mv.from);
    const looseNow = new Set(looseUnits(fenAfter, mover).map((u) => u.square));
    const saved = looseThen.find((u) => !looseNow.has(u.square));
    if (saved && !mv.captured) jobs.push({ job: 'defends', unit: saved });
    if ((mv.piece === 'n' || mv.piece === 'b') && HOME[`${mover}${mv.piece}`].includes(mv.from) && fullmoveNo <= 15) jobs.push({ job: 'develops', piece: mv.piece });
    const threat = newThreat(i.fenBefore, i.san);
    if (threat) jobs.push({ job: 'threatens', unit: threat });
    if (mv.captured && mv.captured !== 'p' && legalSeeGainFor(fenAfter, mv.to as Square, other(mover)) <= 0) jobs.push({ job: 'wins', unit: { square: mv.to, piece: mv.captured } });
    const answers = jobs.some((j) => j.job === 'blocks-check' || j.job === 'defends');
    if (jobs.length >= 2 && answers && (playedCost == null || playedCost <= 50)) out.push({ kind: 'two-jobs', mine, jobs });
  }

  // GOOD MOVES HANG TOGETHER. The student's move hits an enemy piece whose
  // safe squares the student's previous move had already taken.
  if (mine && i.history.length >= 2) {
    const target = newThreat(i.fenBefore, i.san);
    const p0 = boardAfter(i.history.slice(0, -2));
    const prev = i.history[i.history.length - 2];
    if (target && MATERIAL_VALUE[target.piece] >= 3 && p0) {
      const p1 = boardOf(p0.fen()); let pm; try { pm = p1?.move(prev); } catch { pm = null; }
      const tp = p0.get(target.square as Square);
      if (p1 && pm && tp && tp.type === target.piece && tp.color !== mover) {
        const was = safeSquares(p0.fen(), target.square);
        const then = new Set(safeSquares(p1.fen(), target.square));
        const took = was.filter((sq) => !then.has(sq));
        const left = safeSquares(asIfToMove(fenAfter, other(mover)), target.square);
        if (took.length > 0 && left.length <= 1 && (playedCost == null || playedCost <= 50)) {
          out.push({ kind: 'same-target', seat: 'student', prev: pm.san, target, took, safeLeft: left });
        }
      }
    }
  }

  // ASK WHAT THEY WANT NEXT. Their developing move in the opening that newly
  // hits a unit of the student's; their follow-up is the engine's line.
  if (!mine && fullmoveNo <= 12 && (mv.piece === 'n' || mv.piece === 'b') && HOME[`${mover}${mv.piece}`].includes(mv.from)) {
    const hits = hitBy(fenAfter, mv.to, i.student);
    const was = new Set(hitBy(i.fenBefore, mv.from, i.student).map((u) => u.square));
    const fresh = hits.filter((u) => !was.has(u.square));
    if (fresh.length > 0) {
      const pv = lineSans(fenAfter, i.after[0]?.moves ?? [], 2);
      const home: Unit[] = [];
      for (const t of ['n', 'b'] as const) for (const sq of HOME[`${mover}${t}`]) { const p = after.get(sq as Square); if (p?.type === t && p.color === mover) home.push({ square: sq, piece: t }); }
      out.push({ kind: 'their-next', attacked: fresh, next: pv.length === 2 ? pv[1] : null, home });
    }
  }

  // THE SIDELINE, AND THE MOVE YOU KNOW. Their last move is rare among
  // masters; the student answers with a well-trodden, sound move.
  if (mine && i.history.length >= 1) {
    const pb = boardAfter(i.history.slice(0, -1));
    const theirs = i.history[i.history.length - 1];
    const tShare = pb ? bookShare(pb.fen(), theirs) : null;
    const mShare = bookShare(i.fenBefore, i.san);
    const recaptureNow = (() => { const pb2 = boardAfter(i.history.slice(0, -1)); try { const t = pb2?.move(theirs); return !!t?.captured && t.to === mv.to; } catch { return false; } })();
    if (tShare && mShare && tShare.total >= 200 && tShare.pct >= 1 && tShare.pct < 5 && mShare.pct >= 10 && mShare.pct < 95 && !recaptureNow && (playedCost == null || playedCost <= 30)) {
      out.push({ kind: 'sideline-answer', seat: 'student', theirs, theirPct: tShare.pct, pct: mShare.pct });
    }
    // Past the book: the master games stop at their move, and the student
    // plays a sound developing move (one of the engine's best).
    const bookThen = pb ? mastersMovesSync(pb.fen()) : null;
    const bookNow = mastersMovesSync(i.fenBefore);
    const sound = playedCost != null && playedCost <= 30;
    const develops = (mv.piece === 'n' || mv.piece === 'b') && HOME[`${mover}${mv.piece}`].includes(mv.from);
    if (bookThen && bookThen.length > 0 && (!bookNow || bookNow.length === 0) && sound && develops) {
      out.push({ kind: 'past-book', seat: 'student', theirs });
    }
  }
  // DODGING THE MAIN LINE DOES NOT ALWAYS DODGE THE THEORY. The student's last
  // move was rare among masters; their reply is the engine's best.
  if (!mine && i.history.length >= 1) {
    const pb = boardAfter(i.history.slice(0, -1));
    const yours = i.history[i.history.length - 1];
    const yShare = pb ? bookShare(pb.fen(), yours) : null;
    const rShare = bookShare(i.fenBefore, i.san);
    const engineBest = playedLine === i.before[0] && moverLines.length > 1 && moverLines[1].cp != null && moverLines[0].cp != null && moverLines[0].cp - moverLines[1].cp >= 15;
    if (yShare && !yShare.top && yShare.total >= 50 && yShare.pct < 20 && engineBest) {
      out.push({ kind: 'sideline-met', mine: false, yours, yourPct: yShare.pct, engineBest, bookPct: rShare ? rShare.pct : null });
    }
  }

  // A RIM PAWN FOR THE CENTRE. The student's best-or-near move leaves a rim
  // pawn they can take, and guards a central unit of the student's.
  if (mine && playedCost != null && playedCost <= 30 && !mv.captured) {
    const rim = looseUnits(fenAfter, mover).find((u) => u.piece === 'p' && (u.square[0] === 'a' || u.square[0] === 'h'));
    if (rim) {
      const guardedThen = (fen: string, sq: string): number => { const c = boardOf(fen); return c ? c.attackers(sq as Square, mover).length : 0; };
      const guards: Unit[] = [];
      for (const sq of CENTRE_SQUARES) {
        const p = after.get(sq as Square);
        if (p && p.color === mover && p.type === 'p' && guardedThen(fenAfter, sq) > guardedThen(i.fenBefore, sq)) guards.push({ square: sq, piece: p.type });
      }
      if (guards.length > 0) out.push({ kind: 'rim-for-centre', seat: 'student', rim, guards });
    }
  }

  // HOW MUCH THIS BOARD DESERVES (his clock remarks, read off the board): many
  // moves keep the same score (no long think needed), or only one holds.
  if (mine && fullmoveNo >= 8 && moverLines.length >= 3 && moverLines.every((x) => x.cp != null && Math.abs(x.cp) < 5000)) {
    // One claim per board: where the eval reader says the equal moves are a
    // real decision (`evalWords.decisionWeightOf`), "only one holds" and
    // "worth a long think" are not said beside it.
    const choice = decisionWeightOf(i.fenBefore, i.before, i.san) !== null;
    const best = moverLines[0].cp as number;
    const close = moverLines.filter((x) => best - (x.cp as number) <= 25 && x.san);
    const played = playedCost != null && playedCost <= 25;
    // "Many moves hold" on a quiet board is the eval reader's claim
    // (`evalWords.decisionWeightOf`, one owner). On a loaded board — captures on
    // the board for both sides, "many moves hold" is the engine's view after
    // the tactics are worked out, and working them out is the long think (his
    // 475 16.Be3: "a very complicated position, worth a long think").
    const captures = loadedCaptures(i.fenBefore);
    // WELL AHEAD, MANY MOVES KEEP IT (his "when well ahead, prefer sound moves
    // over calculation", "many wins exist: pick the simplest"): winning but
    // four moves or more stay winning and within a pawn of the best. A
    // decision read: equal options ARE the decision, never cut for a flat eval
    // (David 2026-12-08); repeats are the say-once ledger's.
    const keeps = moverLines.filter((x) => x.san && (x.cp as number) >= Math.max(WON_CP, best - 100));
    if (!choice && close.length >= 3 && played && captures !== null) out.push({ kind: 'think-budget', mine, band: 'complex', moves: close.map((x) => x.san as string), gapCp: 0, played: true, captures });
    else if (best >= WON_CP && best < 5000 && keeps.length >= 4 && played) out.push({ kind: 'think-budget', mine, band: 'won-many', moves: keeps.map((x) => x.san as string), gapCp: 0, played: true });
    else if (!choice && best - (moverLines[1].cp as number) >= ONLY_GAP_CP && moverLines[0].san && Math.abs(best) < 600) {
      out.push({ kind: 'think-budget', mine, band: 'only', moves: [moverLines[0].san, moverLines[1].san ?? ''].filter(Boolean), gapCp: best - (moverLines[1].cp as number), played: playedLine === i.before[0] });
    } else if (captures !== null && mv.captured && playedCost != null && playedCost <= CAPTURE_WORKS_CP && !lastMoveLandedOn(i.history, mv.to)) {
      // SEVERAL CAPTURES, GO THROUGH EACH (his "with several captures on the
      // board, check each one for tactics"): a loaded board, and the student's
      // capture is one that works (within half a pawn of the best).
      out.push({ kind: 'think-budget', mine, band: 'captures', moves: [mv.san], gapCp: playedCost, played: true, captures });
    }
  }

  // THE MOVE THAT SEEMS IMPOSSIBLE (his "always look at the move that looks
  // impossible"): the student's move holds (within half a pawn of the best),
  // yet a piece of theirs now looks lost to a plain capture — and the
  // engine's read after the move prices that capture well below the reply's
  // best, the student's answer to it named.
  if (mine && playedCost != null && playedCost <= CAPTURE_WORKS_CP && i.after.length >= 2) {
    const them = other(mover);
    const theirBest = cpFor(i.after[0], them);
    for (const l of i.after.slice(1)) {
      const take = playUci(fenAfter, l.moves[0]);
      const cp = cpFor(l, them);
      if (!take || !take.m.captured || take.m.captured === 'p' || cp == null || theirBest == null) continue;
      if (theirBest - cp < IMPOSSIBLE_GAP_CP) continue;
      if (legalSeeGainFor(fenAfter, take.m.to as Square, them) < 3) continue;
      const answer = playUci(take.c.fen(), l.moves[1]);
      // A plain take-back on the same square is a trade, not the hidden idea.
      if (!answer || answer.m.to === take.m.to) continue;
      const refute = answer.m.san;
      out.push({ kind: 'looks-impossible', piece: { square: take.m.to, piece: take.m.captured }, take: take.m.san, refute, gapCp: theirBest - cp });
      break;
    }
  }

  // THE HYPERMODERN START (his "let them build the centre, then strike at it
  // from a distance"): in the first three moves the student pushes the knight
  // pawn one step to make room for a fianchetto, their centre pawn already
  // stands on the fourth rank, and the student's own d- and e-pawns are home.
  if (mine && mv.piece === 'p' && !mv.captured && fullmoveNo <= 3 && (mv.from[0] === 'g' || mv.from[0] === 'b')
    && Math.abs(Number(mv.to[1]) - Number(mv.from[1])) === 1) {
    const home = mover === 'w' ? '2' : '7';
    const fourth = mover === 'w' ? '5' : '4';
    const ownHome = ['d', 'e'].every((f) => { const p0 = after.get(`${f}${home}` as Square); return !!p0 && p0.type === 'p' && p0.color === mover; });
    const theirs = ['d', 'e'].map((f) => `${f}${fourth}`).filter((sq) => { const p0 = after.get(sq as Square); return !!p0 && p0.type === 'p' && p0.color !== mover; });
    const bishopSq = `${mv.from[0]}${home}`;
    const b = after.get((mv.from[0] === 'g' ? `f${mover === 'w' ? '1' : '8'}` : `c${mover === 'w' ? '1' : '8'}`) as Square);
    if (ownHome && theirs.length > 0 && b && b.type === 'b' && b.color === mover) out.push({ kind: 'hypermodern', bishop: bishopSq, pawns: theirs });
  }

  // PROPHYLAXIS (his "prophylactic moves keep the plan running"): the
  // student's pawn move takes away the square their piece uses to answer the
  // plan move — in the engine's read before the move, the plan move and then
  // their piece landing on a square this pawn now covers.
  if (mine && mv.piece === 'p' && !mv.captured && playedCost != null && playedCost <= PLAN_KEEP_COST_CP) {
    const dir = mover === 'w' ? 1 : -1;
    const them = other(mover);
    const covers = [-1, 1].map((df) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dir}`).filter((x) => /^[a-h][1-8]$/.test(x));
    for (const l of i.before) {
      if (l.moves[0] === playedUci || l.moves.length < 2) continue;
      const plan = playUci(i.fenBefore, l.moves[0]);
      if (!plan) continue;
      const reply = playUci(plan.c.fen(), l.moves[1]);
      if (!reply || reply.m.captured || reply.m.piece === 'p' || reply.m.piece === 'k' || !covers.includes(reply.m.to)) continue;
      // An ANSWER: from that square their piece hits a piece of the student's
      // (a minor or more) — the counterplay the pawn move takes away.
      const hitsPiece = reply.c.board().flat().some((u) => !!u && u.color === mover && u.type !== 'p' && u.type !== 'k' && reply.c.attackers(u.square, them).includes(reply.m.to as Square));
      if (!hitsPiece) continue;
      // The square was free for it before: no pawn of the student's covered it.
      if (attackersOf(before, reply.m.to, mover).some((u) => u.piece === 'p')) continue;
      out.push({ kind: 'prophylaxis', square: reply.m.to, piece: { square: reply.m.from, piece: reply.m.piece }, plan: plan.m.san, reply: reply.m.san });
      break;
    }
  }

  // THE CLOCK AND THE OPPONENT (his clock and practical remarks), read off
  // the game record when the surface has one.
  if (i.clock) for (const read of clockReads(i.clock, i.student)) out.push({ kind: 'clock', read });
  // THEIR PAWN GRAB, YOUR ATTACK FIRST: not a recapture, the engine's read
  // before and after the move prices it, the student stands clearly better
  // after it, and the student's best reply gives check.
  if (!mine && mv.captured === 'p' && moverBefore !== null && i.before[0] && i.after[0]) {
    const last = i.history[i.history.length - 1] ?? '';
    const lastTo = (last.match(/[a-h][1-8]/g) ?? []).pop();
    const recapture = last.includes('x') && lastTo === mv.to;
    const playedCp = cpFor(i.after[0], mover);
    const bestUci = i.before[0].moves[0] ?? '';
    const replyUci = i.after[0].moves[0] ?? '';
    if (!recapture && playedCp !== null && moverBefore - playedCp >= GRAB_COST_CP && -playedCp >= GRAB_STUDENT_AHEAD_CP && bestUci && bestUci !== playedUci && replyUci) {
      // The engine's own move must leave the pawn alone: where it takes too,
      // the lesson is which capture, not whether to take.
      const bb = boardOf(i.fenBefore);
      let bestMv: Move | null = null;
      try { bestMv = bb ? bb.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }) : null; } catch { bestMv = null; }
      const best = bestMv && !bestMv.captured ? bestMv.san : null;
      const r = boardOf(fenAfter);
      let reply: Move | null = null;
      try { reply = r ? r.move({ from: replyUci.slice(0, 2), to: replyUci.slice(2, 4), promotion: replyUci[4] }) : null; } catch { reply = null; }
      // "Under fire" is a count on the board: at least two of the student's
      // pieces hit the squares round their king once the pawn is taken.
      const atKing = kingZoneAttackers(after, mover).length;
      if (best && reply && r && r.inCheck() && atKing >= 2) {
        const d = (x: string, side: Color): string => `${side === 'b' ? '…' : ''}${x}`;
        out.push({ kind: 'grab-lets-attack', seat: 'student', played: d(mv.san, mover), best: d(best, mover), reply: d(reply.san, other(mover)), gapCp: moverBefore - playedCp, pawn: mv.to, mate: r.isCheckmate() });
      }
    }
  }
  // DEVELOPMENT IS DONE, SO THE PLAN STARTS (his "development is complete, so
  // White starts operating on the side where he is stronger"): the student
  // moves on a board where every minor is out and the king is castled, still
  // in the first twenty moves with the queens on. Said on the first such
  // board; on later ones only with the WHEN rules lifted.
  if (mine && Number(i.fenBefore.split(' ')[5] ?? 99) <= 20 && minorsHome(before, i.student) === 0 && castled(before, i.student)
    && before.board().flat().filter((p) => p?.type === 'q').length === 2) {
    let first = i.history.length > 0;
    try {
      const r = new Chess();
      for (const h of i.history) { if (r.turn() === i.student && minorsHome(r, i.student) === 0 && castled(r, i.student)) { first = false; break; } r.move(h); }
      if (first && r.fen().split(' ').slice(0, 2).join(' ') !== i.fenBefore.split(' ').slice(0, 2).join(' ')) first = false;
    } catch { first = false; }
    const st = namedStructureStanding(i.fenBefore, i.san);
    const o = st?.instead?.[i.student] ?? null;
    const brk = o ? { square: o.square, hits: o.hits, held: st?.held?.[i.student]?.square ?? null, wing: (o.square[0] >= 'f' ? 'kingside' : o.square[0] <= 'c' ? 'queenside' : 'centre') as 'kingside' | 'queenside' | 'centre', dot: (i.student === 'b' ? '…' : '') as '…' | '' } : null;
    const stops: Array<{ san: string; stops: string; now: boolean }> = [];
    const PROPHYLAXIS = new Set(['pin', 'kick', 'fork']);
    const stopOf = (fen: string, san: string): string | null => moveStops(fen, san, true).find((x) => PROPHYLAXIS.has(x.kind) && !/answers/.test(x.would))?.san ?? null;
    try {
      const g = new Chess();
      for (const h of i.history) { const fb = g.fen(); const m = g.move(h); if (m.color !== i.student || m.captured) continue; const st = stopOf(fb, m.san); if (st) stops.push({ san: m.san, stops: st, now: false }); }
    } catch { stops.length = 0; }
    if (!mv.captured) { const st = stopOf(i.fenBefore, i.san); if (st) stops.push({ san: mv.san, stops: st, now: true }); }
    if (first || (rawFiring() && brk)) out.push({ kind: 'development-done', seat: 'student', first, brk });
    if (first && stops.length >= 2) out.push({ kind: 'opening-recap', seat: 'student', stops, guard: null }); // the guard is filled by the registry (boardComputers), which owns planIdeas: importing it here closes an import cycle (planIdeas → moveInsight → boardComputers → habitMoments)
  }
  if (!mine && i.after[0]) {
    const t = attackerTrade(i.fenBefore, i.san, i.after[0].moves, i.student);
    if (t) out.push({ kind: 'attacker-traded', seat: 'student', played: `${mover === 'b' ? '…' : ''}${mv.san}`, ...t });
  }
  if (i.clock && mine) {
    const low = clockReads(i.clock, i.student).find((r) => r.kind === 'clock-low' && r.mine);
    const trap = low && low.kind === 'clock-low' ? shieldTrap(i.fenBefore, mover) : null;
    // "The wrong one" is a verdict: it needs the engine's read of the board,
    // and none of its lines may have a move of that piece at or near the top
    // (a counter-shot that gives the bigger piece up on purpose).
    const bestCp = moverBefore;
    const nearTop = trap !== null && i.before.some((l) => {
      const v = cpFor(l, mover);
      return (l.moves[0] ?? '').slice(0, 2) === trap.shield.square && v !== null && bestCp !== null && bestCp - v < SHIELD_MOVE_BAD_CP;
    });
    if (low && low.kind === 'clock-low' && trap && bestCp !== null && !nearTop && mv.from !== trap.shield.square) out.push({ kind: 'hurry-shield', seat: 'student', leftSec: low.leftSec, ...trap });
  }

  // WON ON THE ENGINE, NOT SIMPLE IN PRACTICE (his 475 "engine says lost, but
  // practically it is far from simple"): the side to move is winning (three
  // pawns or more, no mate), and only one move keeps it there — the next best
  // gives a pawn or more back and drops under the winning bar. Either seat.
  if (fullmoveNo >= 10 && moverLines.length >= 2 && moverLines[0].cp != null && moverLines[1].cp != null && moverLines[0].san && moverLines[1].san) {
    const b0 = moverLines[0].cp as number; const b1 = moverLines[1].cp as number;
    // A quiet only-move is the hard one to find; a capture or check is the move anyone looks at first.
    const quietOnly = !/[x+#]/.test(moverLines[0].san);
    if (quietOnly && b0 >= WON_CP && b0 < 5000 && b1 < WON_CP && b0 - b1 >= 100) out.push({ kind: 'won-not-simple', mine, only: moverLines[0].san, next: moverLines[1].san, bestCp: b0, nextCp: b1 });
  }

  // A DYNAMIC POSITION: pieces in contact, so the threats change every move.
  {
    const contacts: Array<{ from: string; to: string }> = [];
    for (const side of [mover, other(mover)] as Color[]) {
      const probe = boardOf(asIfToMove(fenAfter, side));
      for (const m of probe?.moves({ verbose: true }) ?? []) if (m.captured && m.captured !== 'k' && !contacts.some((x) => x.from === m.from && x.to === m.to)) contacts.push({ from: m.from, to: m.to });
    }
    const theirs = contacts.filter((x) => after.get(x.from as Square)?.color !== mover).length;
    const yours = contacts.length - theirs;
    const spread = moverLines.length >= 5 && moverLines[0].cp != null && moverLines[4].cp != null ? (moverLines[0].cp as number) - (moverLines[4].cp as number) : 0;
    if (mine && contacts.length >= 8 && theirs >= 2 && yours >= 2 && spread >= 30 && fullmoveNo >= 10) out.push({ kind: 'dynamic', mine, contacts });
  }

  // LOST EARLY. The student is winning by a mile while the game is young.
  if (mine && fullmoveNo <= 20 && moverBefore != null && moverBefore >= 600) out.push({ kind: 'lost-early', seat: 'student', move: fullmoveNo });

  // THE PUNISHMENT HAS AN ORDER. Winning, one move clearly cleanest, a line to it.
  if (mine && playedLine === i.before[0] && moverLines.length >= 2 && moverLines[0].cp != null && moverLines[1].cp != null && moverLines[1].san) {
    const gap = (moverLines[0].cp as number) - (moverLines[1].cp as number);
    const order = lineSans(i.fenBefore, i.before[0].moves, 5);
    if ((moverLines[0].cp as number) >= 300 && gap >= 100 && order.length >= 5 && (moverLines[0].cp as number) < 10000) {
      out.push({ kind: 'punish-order', seat: 'student', order, next: moverLines[1].san, gapCp: gap });
    }
  }

  // DON'T PANIC — NAME THE KEY ISSUE. The student is material down from the
  // last few moves, the engine does not call it lost, and here is their threat.
  if (mine && bals && bals.length >= 2 && moverBefore != null && moverBefore > -300 && moverBefore <= 100) {
    const now = sign(i.student) * materialBalance(fenAfter);
    const then = bals[Math.max(0, bals.length - 7)];
    if (now <= then - 1) {
      let threat: { by: Unit; target: Unit } | null = null;
      const probe = boardOf(fenAfter);
      for (const m of probe?.moves({ verbose: true }) ?? []) {
        if (!m.captured || m.captured === 'k') continue;
        if (legalSeeGainFor(fenAfter, m.to as Square, other(mover)) <= 0) continue;
        if (!threat || MATERIAL_VALUE[m.captured] > MATERIAL_VALUE[threat.target.piece]) threat = { by: { square: m.from, piece: m.piece }, target: { square: m.to, piece: m.captured } };
      }
      const watch = threat ? null : lineSans(fenAfter, i.after[0]?.moves ?? [], 1)[0] ?? null;
      out.push({ kind: 'key-issue', seat: 'student', lost: then - now, threat, watch, band: evalBand(moverBefore) });
    }
  }

  // A SLIP HAPPENS — KEEP GOING. The student's move costs a lot.
  if (mine && playedCost != null && playedCost >= 200 && moverBefore != null && moverBefore > -500 && playedStakes != null && playedStakes >= SLIP_STAKES) {
    const reply = lineSans(fenAfter, i.after[0]?.moves ?? [], 1)[0] ?? null;
    out.push({ kind: 'keep-going', seat: 'student', reply, costCp: playedCost });
  }

  // LEVEL IS NOT THEIR MISTAKE. Their move is within a hair of the best and the
  // game is level.
  if (!mine && fullmoveNo >= 5 && fullmoveNo <= 15 && playedCost != null && playedCost <= 15 && moverAfter != null && evalBand(moverAfter) === 'level') {
    const best = playedLine === i.before[0] ? null : moverLines[0]?.san ?? null;
    // A MOVE THAT IS NOT THE ENGINE'S OWN CHOICE CARRIES ITS JOB (6si_sctYAS0#21,
    // "…b5 is a decent move" with his reasons): the verdict says what the move does.
    const j = best ? moveJob(i.fenBefore, i.san, mover, THEIRS, null, NO_FOLLOW) : null;
    const job = j ? (j.compact ?? j.clause).replace(/^it\s+/i, '') : null;
    out.push({ kind: 'level-not-mistake', mine: false, best, costCp: playedCost, job });
  }

  // TOOTHLESS, NOT A BLUNDER. Their quiet move gives up a little and with it
  // the edge they had: a stock move, no mistake, no bite.
  if (!mine && !mv.captured && !after.inCheck() && moverBefore != null && moverAfter != null && moverBefore >= 0 && moverAfter < 0
    && playedCost != null && playedCost >= 25 && playedCost <= 80 && playedLine !== i.before[0] && moverLines[0].san && !newThreat(i.fenBefore, i.san) && !respectedBook) {
    out.push({ kind: 'toothless', mine: false, best: moverLines[0].san, costCp: playedCost });
  }

  // AN ATTACK THAT FOUND NOTHING. Their earlier move went to the wing of the
  // student's king; now they turn to the other wing, and the engine has the
  // game level.
  if (!mine && i.history.length >= 2 && moverAfter != null && Math.abs(moverAfter) <= 50 && mv.piece !== 'p' && mv.piece !== 'k') {
    const sk = kingSquare(after, i.student);
    const homeRank = i.student === 'w' ? '1' : '8';
    const kingWing = sk && sk[1] === homeRank && fullmoveNo >= 12 ? (sk[0] >= 'g' ? 'k' : sk[0] <= 'c' ? 'q' : null) : null;
    const onWing = (sq: string, w: 'k' | 'q'): boolean => (w === 'k' ? sq[0] >= 'f' : sq[0] <= 'c');
    const prevB = boardAfter(i.history.slice(0, -2));
    let pm; try { pm = prevB?.move(i.history[i.history.length - 2]); } catch { pm = null; }
    if (kingWing && pm && pm.color === mover && pm.piece !== 'p' && pm.piece !== 'k' && onWing(pm.to, kingWing)
      && onWing(mv.to, kingWing === 'k' ? 'q' : 'k') && !onWing(mv.from, kingWing === 'k' ? 'q' : 'k')) {
      out.push({ kind: 'attack-stalled', mine: false, went: pm.san, wing: kingWing === 'k' ? 'kingside' : 'queenside' });
    }
  }

  // A QUIET POSITION: nothing wins material for either side, no check, and the
  // engine's best moves sit close together.
  {
    const winsSomething = (side: Color): boolean => {
      const probe = boardOf(asIfToMove(fenAfter, side));
      return (probe?.moves({ verbose: true }) ?? []).some((m) => !!m.captured && legalSeeGainFor(fenAfter, m.to as Square, side) > 0);
    };
    const al = i.after.map((l) => cpFor(l, other(mover)));
    const calm = al.length >= 3 && al.every((x) => x != null) && (al[0] as number) - (al[2] as number) <= 25 && Math.abs(al[0] as number) < 80;
    if (fullmoveNo >= 6 && fullmoveNo <= 25 && !after.inCheck() && !mv.captured && calm && !winsSomething('w') && !winsSomething('b')) out.push({ kind: 'quiet', mine });
  }

  // THE SQUEEZE. After the student's sound quiet move only one reply of theirs
  // keeps the score; the next gives up clearly more.
  const theirLast = i.history.length > 0 ? (() => { const pb = boardAfter(i.history.slice(0, -1)); try { return pb?.move(i.history[i.history.length - 1]) ?? null; } catch { return null; } })() : null;
  // A pawn that takes back is patient; a piece grabbing back is not the squeeze.
  const recapture = mv.piece === 'p' && !!mv.captured && !!theirLast?.captured && theirLast.to === mv.to;
  if (mine && (!mv.captured || recapture) && !after.inCheck() && (recapture || !newThreat(i.fenBefore, i.san)) && playedCost != null && playedCost <= 20 && i.after.length >= 3) {
    const theirs = i.after.map((l) => ({ cp: cpFor(l, other(mover)), san: sanOf(fenAfter, l.moves[0]) }));
    const onlyRecaptures = (i.after[0]?.moves[0] ?? '').slice(2, 4) === mv.to;
    if (!onlyRecaptures && theirs[0].cp != null && theirs[1].cp != null && theirs[0].san && theirs[1].san && theirs[0].cp - theirs[1].cp >= 60 && Math.abs(theirs[0].cp) < 300) {
      // The squares of the one good reply and the next best: the fact is about
      // THEIR choice, not a habit on no square (it was held as the same idea as
      // any other rule of thumb on the move — Dj#21).
      const sq = [i.after[0].moves[0], i.after[1].moves[0]].flatMap((u) => (u ? [u.slice(0, 2), u.slice(2, 4)] : []));
      out.push({ kind: 'squeeze', seat: 'student', only: theirs[0].san, next: theirs[1].san, gapCp: theirs[0].cp - theirs[1].cp, squares: sq });
    }
  }

  // A PIECE IN THE CENTRE. The student's minor lands on d4/d5/e4/e5 where no
  // enemy pawn can ever hit it.
  if (mine && (mv.piece === 'n' || mv.piece === 'b') && !mv.captured && CENTRE_SQUARES.includes(mv.to) && playedCost != null && playedCost <= 30) {
    const f = mv.to.charCodeAt(0); const r = Number(mv.to[1]); const dir = mover === 'w' ? 1 : -1;
    // An enemy pawn can kick it if it stands on the square that hits it, or
    // can walk there up its file with nothing in the way.
    const kick = [-1, 1].some((df) => {
      const file = String.fromCharCode(f + df);
      if (file < 'a' || file > 'h') return false;
      const hitRank = r + dir;
      if (hitRank < 1 || hitRank > 8) return false;
      for (let rr = hitRank; rr >= 1 && rr <= 8; rr += dir) {
        const p = after.get(`${file}${rr}` as Square);
        // A piece in the way can move off; a pawn of the mover's blocks for good.
        if (!p || p.type !== 'p') continue;
        return p.color !== mover;
      }
      return false;
    });
    if (!kick) {
      const eyes = mv.piece === 'n' ? knightReach(mv.to).filter((sq) => (mover === 'w' ? Number(sq[1]) >= 4 : Number(sq[1]) <= 5) && after.get(sq as Square)?.color !== mover) : [];
      // gaps-r6 (MMEL #278): all the more with their king still in the centre (d/e file, castling gone).
      const foe = other(mover);
      const tk = kingSquare(after, foe);
      const rights = fenAfter.split(' ')[2] ?? '-';
      const theirKing = tk && (tk[0] === 'd' || tk[0] === 'e') && !(foe === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights)) ? tk : null;
      out.push({ kind: 'centre-piece', seat: 'student', piece: mv.piece, square: mv.to, eyes, theirKing });
    }
  }

  // SAVE THE PAWN, OR PLAY. The student moves a pawn that the engine's best
  // move would have left unprotected; the best was only a little better.
  if (mine && mv.piece === 'p' && !mv.captured && playedLine !== i.before[0] && playedCost != null && playedCost <= 40 && moverLines[0].san) {
    const bestUci = i.before[0].moves[0];
    const b = boardOf(i.fenBefore); let bm; try { bm = b?.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }); } catch { bm = null; }
    if (b && bm && bm.from !== mv.from && legalSeeGainFor(b.fen(), mv.from as Square, other(mover)) > 0 && legalSeeGainFor(i.fenBefore, mv.from as Square, other(mover)) <= 0) {
      out.push({ kind: 'save-or-play', seat: 'student', pawn: mv.from, best: moverLines[0].san, gapCp: playedCost });
    }
  }

  // CASH IN WHEN IT PAYS. The student's forcing line nets two pawns or more,
  // starting from a level count a few moves ago.
  if (mine && playedLine === i.before[0] && bals && bals.length >= 4 && (mv.captured || after.inCheck())) {
    const c = boardOf(i.fenBefore);
    let plies = 0;
    for (const u of i.before[0].moves.slice(0, 8)) { try { c!.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); plies++; } catch { break; } }
    const end = c ? sign(i.student) * materialBalance(c.fen()) : 0;
    const start = Math.min(...bals.slice(-6));
    if (plies >= 4 && end >= 2 && end <= 4 && start <= 0 && c) out.push({ kind: 'cash-in', seat: 'student', lead: end, leadWords: leadUpWords(c.fen(), i.student) ?? pawnsWords(end), plies });
  }

  // WHICH WING FOR THE KING. Castling while the other wing's pawns, healthy as
  // a structure, would leave a gap in front of the king.
  if (mine && mv.san.startsWith('O-O')) {
    const wing: 'kingside' | 'queenside' = mv.san === 'O-O' ? 'queenside' : 'kingside';
    const back = mover === 'w' ? 1 : 2; const files = wing === 'queenside' ? ['a', 'b', 'c'] : ['f', 'g', 'h'];
    const gaps = files.filter((f) => { const p = after.get(`${f}${back === 1 ? 2 : 7}` as Square); return !(p?.type === 'p' && p.color === mover); });
    const pawnsThere = files.filter((f) => after.board().flat().some((p) => p && p.type === 'p' && p.color === mover && p.square[0] === f)).length;
    const perFile = files.map((f) => after.board().flat().filter((p) => p && p.type === 'p' && p.color === mover && p.square[0] === f).length);
    if (gaps.length === 1 && pawnsThere === 3 && perFile.every((n) => n === 1) && (playedCost == null || playedCost <= 30)) out.push({ kind: 'castle-side', seat: 'student', wing, gap: `${gaps[0]}${back === 1 ? 2 : 7}`, healthy: true });
  }

  // THE OPENING'S CHARACTER, on the move that makes it (curated styles).
  // Said on the move that makes it; under the raw switch, on any move of the
  // game while it is still in that opening.
  {
    const g = gameCharacter(i.history, i.fenBefore, fenAfter);
    if (g && (g.made || (rawFiring() && fullmoveNo <= CHARACTER_LAST_MOVE))) {
      const ch = g.ch;
      out.push({ kind: 'opening-character', name: ch.name, classes: ch.classes, mine: ch.side == null ? null : ch.side === i.student, against: ch.side === 'w' && !ch.name.includes(':') && /Defen[cs]e$/.test(ch.name), gist: g.gist, made: g.made });
    }
  }

  // OUT OF THE BOOK. The move no master game here has played.
  {
    const share = bookShare(i.fenBefore, i.san);
    const next = mastersMovesSync(fenAfter);
    const games = (mastersMovesSync(i.fenBefore) ?? []).find((m) => m.san.replace(/[+#!?]/g, '') === i.san.replace(/[+#!?]/g, ''))?.games ?? 0;
    if (share && share.total >= 20 && fullmoveNo <= 20 && (games === 0 || !next || next.length === 0)) out.push({ kind: 'out-of-book', mine, total: share.total, games });
  }
  // WHERE TO STUDY IT (his book tips, 1671#85): on the student's move, a board
  // whose theme a chapter of the app's library teaches — their isolated pawns
  // against none of yours with the material level or better, a rook ending, a
  // pawn ending.
  if (mine && fullmoveNo >= 12) {
    const pawnsOf = (s: Color): string[] => after.board().flat().filter((p) => p && p.type === 'p' && p.color === s).map((p) => p!.square);
    const isolated = (s: Color): string[] => { const ps = pawnsOf(s); return ps.filter((sq) => !ps.some((o) => Math.abs(o.charCodeAt(0) - sq.charCodeAt(0)) === 1)); };
    const pieces = (s: Color): PieceSymbol[] => after.board().flat().filter((p) => p && p.color === s && p.type !== 'p' && p.type !== 'k').map((p) => p!.type);
    const mineP = pieces(mover); const theirP = pieces(other(mover));
    const theirIso = isolated(other(mover));
    if (mineP.length === 0 && theirP.length === 0 && pawnsOf('w').length + pawnsOf('b').length > 0) out.push({ kind: 'study-pointer', theme: 'pawn-ending', squares: [] });
    else if (mineP.length === 1 && theirP.length === 1 && mineP[0] === 'r' && theirP[0] === 'r') out.push({ kind: 'study-pointer', theme: 'rook-ending', squares: [] });
    else if (theirIso.length >= 2 && isolated(mover).length === 0 && sign(mover) * materialBalance(fenAfter) >= 0 && !mv.captured && moverBefore != null && moverBefore >= 50 && moverBefore <= 600 && (playedCost == null || playedCost <= 50)) out.push({ kind: 'study-pointer', theme: 'isolated-pawns', squares: theirIso });
  }
  // HOW FINDABLE THEIR BEST REPLY IS, from the model of real players over
  // every legal reply (his "that's not a move most 1400s find"; where the
  // model disagrees, the model's number is what is said). The best reply is
  // the engine's first line after the move; it must be quiet (no capture, no
  // check) — the question is whether a player SEES the idea.
  if (mine && i.every && i.every.length >= 10 && i.after[0]?.moves[0]) {
    const bestUci = i.after[0].moves[0];
    const bm = (() => { const b2 = boardOf(fenAfter); try { return b2?.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }) ?? null; } catch { return null; } })();
    if (bm && !bm.captured && !bm.san.includes('+')) {
      const scored = i.every.map((r) => ({ uci: r.uci, cp: r.cp }));
      const at = (r: number): Array<{ uci: string; p: number }> => humanMoveProbabilities(fenAfter, scored, r).sort((a, b) => b.p - a.p);
      const lo = at(1400); const hi = at(2000);
      const rank = lo.findIndex((x) => x.uci === bestUci) + 1;
      const p1400 = lo.find((x) => x.uci === bestUci)?.p ?? 0; const p2000 = hi.find((x) => x.uci === bestUci)?.p ?? 0;
      if (rank > 0 && rank <= 3 && p1400 >= 0.05) out.push({ kind: 'reply-findable', best: bm.san, band: 'natural', p1400, p2000, rank });
      else if (rank > 10 && p1400 < 0.02) out.push({ kind: 'reply-findable', best: bm.san, band: 'hard', p1400, p2000, rank });
    }
  }
  // WHAT CLUB PLAYERS DO HERE, AND HOW IT SCORES (his "most club players
  // still play …e5", "objectively bad but it scores well", "this pattern wins
  // many practical games"), read off the shipped club data for this board.
  {
    const club = CLUB[key4(i.fenBefore)];
    const clean = (x: string): string => x.replace(/[+#!?]/g, '');
    const row = club?.m.find((x) => clean(x[0]) === clean(i.san));
    if (club && row) {
      const total = club.t[0] + club.t[1] + club.t[2];
      const games = row[1] + row[2] + row[3];
      const scoreOf = (w: number, d: number, b: number): number => (mover === 'w' ? w + d / 2 : b + d / 2) / Math.max(1, w + d + b);
      const score = scoreOf(row[1], row[2], row[3]);
      // The other moves' games here: a move that is most of the games cannot
      // lift the board's own average above itself.
      const avg = scoreOf(club.t[0] - row[1], club.t[1] - row[2], club.t[2] - row[3]);
      const top = [...club.m].sort((a, b) => (b[1] + b[2] + b[3]) - (a[1] + a[2] + a[3]))[0];
      const isTop = !!top && clean(top[0]) === clean(i.san);
      const pct = Math.round((100 * games) / Math.max(1, total));
      const best = moverLines[0]?.san && playedLine !== i.before[0] ? moverLines[0].san : null;
      const motif = mv.piece === 'b' && mv.captured === 'p' && after.inCheck() && (mv.to === 'h7' || mv.to === 'h2') ? 'greek-gift' as const : null;
      const base = { kind: 'club-practice' as const, mine, pct, score: Math.round(score * 100), others: Math.round(avg * 100), games, best, costCp: playedCost, motif };
      if (games >= 100 && score >= 0.7 && score >= avg + 0.1) out.push({ ...base, band: 'scores-well' });
      else if (isTop && pct >= 20 && total >= 1000 && playedCost != null && playedCost >= 30 && best && score >= avg - 0.02) out.push({ ...base, band: 'dubious-scores' });
      // A real choice: at least three moves each in a tenth of the games.
      const choice = club.m.filter((x) => (x[1] + x[2] + x[3]) / Math.max(1, total) >= 0.1).length >= 3;
      if (!out.some((x) => x.kind === 'club-practice') && isTop && pct >= 30 && total >= 1000 && fullmoveNo <= 10 && choice) out.push({ ...base, band: 'most-played' });
      // MET IN PRACTICE, THOUGH MASTERS AVOID IT (6si_sctYAS0#155, …c4 in the
      // Advance French: 4.4% of 217,329 club games, the fifth choice, against
      // 5 of 229 master games). A sideline club players choose often enough to
      // meet over the board — at least 3% of the games (1 in 33), on a board
      // of 1,000+ club games — that the masters rarely play (under 3% of 100+
      // master games, and at most two-thirds of the club share). Not one of
      // the club's three main moves: those are the main lines, not the
      // sideline you get surprised by. Measured over the club table: it fires
      // on 6.5% of club games on the boards it covers (173 moves of 617 boards).
      if (!out.some((x) => x.kind === 'club-practice') && total >= 1000) {
        const ranked = [...club.m].sort((a, b) => (b[1] + b[2] + b[3]) - (a[1] + a[2] + a[3]));
        const rank = ranked.findIndex((x) => clean(x[0]) === clean(i.san)) + 1;
        const book = mastersMovesSync(i.fenBefore);
        const mTotal = (book ?? []).reduce((n, m) => n + m.games, 0);
        const mGames = (book ?? []).find((m) => clean(m.san) === clean(i.san))?.games ?? 0;
        const share = games / total; const mShare = mTotal > 0 ? mGames / mTotal : 1;
        if (rank >= 4 && share >= 0.03 && mTotal >= 100 && mShare < 0.03 && share >= 1.5 * mShare) {
          out.push({ ...base, band: 'met-in-practice', oneIn: Math.round(total / games), masterPct: Math.round(100 * mShare) });
        }
      }
    }
  }
  // ONE MOVE RARELY DECIDES (lessons-none-r7, OE2p #30, QVw8 #234/#257): a
  // quiet move (no capture, no check) newly aims the moved piece at a square
  // next to the other king, and the engine says it gained nothing — the side
  // under it is not losing. Event `begins`: the aim is new with this move.
  // "Nothing falls there yet" is false when the aim square is a mate threat
  // (QJ3YfBMrVls#45: Nf5 next to the queen on h6 threatens Qg7#, +12 at depth
  // 20) or when the board was already decided before it (a mate on the board):
  // "gained nothing" is then read against a won board, not against nothing.
  // Nor a move that drops material (QVw89_6fh2Y#26 …Ne4, a knight lost to
  // Nxe4): its lesson is the slip, not a calm one-move threat.
  if (!mv.captured && !after.inCheck() && moverBefore != null && moverAfter != null && moverAfter - moverBefore <= 30 && moverBefore - moverAfter < 100 && moverBefore < DECIDED_CP && !threatensMate(fenAfter, mover)) {
    const them2 = other(mover);
    const king = kingSquare(after, them2);
    if (king) {
      const aim = kingRing(king).find((z) => {
        const occ = after.get(z as Square);
        if (occ && occ.color === mover) return false;
        return after.attackers(z as Square, mover).includes(mv.to as Square) && !before.attackers(z as Square, mover).includes(mv.from as Square);
      });
      if (aim) out.push({ kind: 'calm-threat', mine, piece: mv.piece, to: mv.to, aim, king, gainCp: moverAfter - moverBefore });
    }
  }
  // THE PROPHYLAXIS THREAD (Danya v4: h3 against …Bg4, then a4 against …b5 —
  // "this game is about stopping their ideas"): the student's move takes a
  // pin, kick or fork of theirs away, sound (within a third of a pawn), and
  // an earlier student move of this game did the same.
  if (mine && !mv.captured && i.history.length > 0 && (cost === null || cost <= PROPHYLAXIS_COST_CP)) {
    const PROPHYLAXIS = new Set(['pin', 'kick', 'fork']);
    // PROPHYLAXIS IS A QUIET MOVE (mirror v4 game 0: g3 hit the queen on f4,
    // so …h5 only had to wait — g3 trapped the queen, it took nothing away).
    // A move that makes a capture threat of its own puts their idea off a
    // move; it is not the thread of taking their ideas away.
    const quietStop = (fb: string, san: string): boolean => {
      try {
        const c = new Chess(fb); const me = c.turn(); c.move(san);
        const was = asIfToMoveOrNull(fb, me); const now = asIfToMoveOrNull(c.fen(), me);
        const before = was ? bestCaptureGainFor(was, me) : 0;
        const after = now ? bestCaptureGainFor(now, me) : 0;
        return !(after >= 1 && after > before);
      } catch { return false; }
    };
    const now = quietStop(i.fenBefore, i.san) ? moveStops(i.fenBefore, i.san, true).find((x) => PROPHYLAXIS.has(x.kind) && !/answers/.test(x.would)) : undefined;
    if (now) {
      let earlier: { san: string; stops: string } | null = null;
      try {
        const g = new Chess();
        for (const h of i.history) {
          const fb = g.fen();
          const m = g.move(h);
          if (m.color !== i.student || m.captured) continue;
          const st = quietStop(fb, m.san) ? moveStops(fb, m.san, true).find((x) => PROPHYLAXIS.has(x.kind) && !/answers/.test(x.would)) : undefined;
          if (st) earlier = { san: m.san, stops: st.san };
        }
      } catch { earlier = null; }
      if (earlier) out.push({ kind: 'prophylaxis-thread', seat: 'student', stops: now.san, would: now.would, earlierSan: earlier.san, earlierStops: earlier.stops, squares: now.squares });
    }
  }
  out.push(...roundFour({ i, before, after, mv, mover, mine, fenAfter, moverLines, playedLine, playedCost, playedCp, moverBefore, moverAfter, fullmoveNo }));
  return out;
}

// ════════════ round 4 (games 6–10 habits) ════════════
interface R4 {
  i: HabitInput; before: Chess; after: Chess; mv: Move; mover: Color; mine: boolean; fenAfter: string;
  moverLines: Array<{ l: AnalysisLine; cp: number | null; san: string | null }>;
  playedLine: AnalysisLine | undefined; playedCost: number | null; playedCp: number | null;
  moverBefore: number | null; moverAfter: number | null; fullmoveNo: number;
}
const unitAt = (c: Chess, sq: string): Unit | null => { const p = c.get(sq as Square); return p ? { square: sq, piece: p.type } : null; };
/** `side`'s pieces attacking `sq` on `c`, cheapest first (the king last). */
function attackersOf(c: Chess, sq: string, side: Color): Unit[] {
  const out = c.attackers(sq as Square, side).map((s) => unitAt(c, s)).filter((u): u is Unit => !!u);
  const v = (u: Unit): number => (u.piece === 'k' ? 99 : MATERIAL_VALUE[u.piece]);
  return out.sort((a, b) => v(a) - v(b));
}
/** `side`'s units (not the king) with no defender at all. */
function undefendedUnits(c: Chess, side: Color, pawns: boolean): Unit[] {
  const out: Unit[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== side || p.type === 'k' || (!pawns && p.type === 'p')) continue;
    if (c.attackers(p.square, side).length === 0) out.push({ square: p.square, piece: p.type });
  }
  return out.sort((a, b) => MATERIAL_VALUE[b.piece] - MATERIAL_VALUE[a.piece]);
}
const playUci = (fen: string, uci: string | undefined): { c: Chess; m: Move } | null => {
  if (!uci) return null;
  const c = boardOf(fen);
  try { const m = c?.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return c && m ? { c, m } : null; } catch { return null; }
};
const isPawnSan = (san: string): boolean => /^[a-h]/.test(san);
/** Squares strictly between two squares on one line (rank, file or diagonal). */
function between(a: string, b: string): string[] {
  const df = Math.sign(b.charCodeAt(0) - a.charCodeAt(0)); const dr = Math.sign(Number(b[1]) - Number(a[1]));
  const nf = Math.abs(b.charCodeAt(0) - a.charCodeAt(0)); const nr = Math.abs(Number(b[1]) - Number(a[1]));
  if (!(nf === 0 || nr === 0 || nf === nr)) return [];
  const out: string[] = [];
  for (let k = 1; k < Math.max(nf, nr); k++) out.push(`${String.fromCharCode(a.charCodeAt(0) + df * k)}${Number(a[1]) + dr * k}`);
  return out;
}
const DIAG: Array<[number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function roundFour(x: R4): HabitMoment[] {
  const { i, before, after, mv, mover, mine, fenAfter, moverLines, playedLine, playedCost, playedCp, moverBefore, fullmoveNo } = x;
  const playedStakes = moverBefore != null && playedCp != null ? wcGap(moverBefore, playedCp) : null;
  const out: HabitMoment[] = [];
  const them = other(mover);
  const isBest = !!playedLine && playedLine === i.before[0];

  // IS THEIR CAPTURE REALLY A THREAT? (his "ask whether it is really a threat
  // before reacting"): after the student's move nothing of theirs can be won,
  // yet their pieces hit units the move did not run from or add a guard to.
  if (mine && !before.inCheck() && !after.inCheck() && looseUnits(fenAfter, i.student).length === 0) {
    const hits: Array<{ unit: Unit; by: Unit[]; guards: Unit[] }> = [];
    let gaveUp = false;
    for (const row of after.board()) for (const p of row) {
      if (!p || p.color !== mover || p.type === 'k' || p.square === mv.to) continue;
      const by = attackersOf(after, p.square, them).filter((u) => u.piece !== 'k' && u.piece !== 'p');
      if (by.length === 0) continue;
      const guardsBefore = before.attackers(p.square, mover).length;
      const guardsAfter = after.attackers(p.square, mover).length;
      if (guardsAfter > guardsBefore) continue;
      if (guardsAfter < guardsBefore) gaveUp = true;
      // The guards are the reason it is no threat (his "…Nxe5 is not on:
      // the knight on f3 guards e5"), so they ride with the hit.
      hits.push({ unit: { square: p.square, piece: p.type }, by, guards: attackersOf(after, p.square, mover) });
    }
    // ONE MOVE AHEAD: an unguarded rook or queen of the student's that nothing
    // hits now — every move of theirs that would hit it next, and whether the
    // unit just takes the hitter for free. All answered: said as safe for now.
    const next: Array<{ unit: Unit; moves: string[] }> = [];
    if (hits.length > 0) {
      for (const row of after.board()) for (const p of row) {
        if (!p || p.color !== mover || (p.type !== 'r' && p.type !== 'q')) continue;
        if (after.attackers(p.square, them).length > 0 || after.attackers(p.square, mover).length > 0) continue;
        const moves: string[] = []; let answered = true;
        for (const m2 of after.moves({ verbose: true })) {
          if (m2.captured || m2.piece === 'k') continue;
          const c2 = boardOf(fenAfter); if (!c2) continue;
          try { c2.move(m2.san); } catch { continue; }
          if (!c2.attackers(p.square, them).includes(m2.to as Square)) continue;
          moves.push(m2.san);
          const c3 = boardOf(c2.fen());
          let took = false;
          try { took = !!c3 && !!c3.move({ from: p.square, to: m2.to }); } catch { took = false; }
          if (!took || !c3 || c3.attackers(m2.to as Square, them).length > 0) { answered = false; break; }
        }
        if (answered && moves.length > 0) next.push({ unit: { square: p.square, piece: p.type }, moves });
      }
    }
    if (hits.length > 0) out.push({ kind: 'attacked-not-threat', seat: 'student', hits: hits.sort((a, b) => MATERIAL_VALUE[b.unit.piece] - MATERIAL_VALUE[a.unit.piece]), gaveUp, next });
  }

  // THE KING'S FLIGHT SQUARE ON AN X-RAY (Danya r6, MMEL #277: "if the king
  // steps onto the f-file it is x-rayed again"). The king of the side to move
  // on a board, already standing on a line of an enemy queen, rook or bishop
  // with one or two pieces between (one of them the slider's own — the
  // discovery that can open it); one of its legal king moves lands on another
  // such line. Read on the board before the move for the mover's king, and on
  // the board after it for the other king (the move just made it when the
  // move's piece is on the line; under the raw switch, whenever it stands).
  {
    const xrayLine = (b: Chess, at: string, foe: Color): { slider: Unit } | null => {
      for (const [df, dr] of [...DIAG, ...ORTHO]) {
        const between: Array<{ color: Color }> = [];
        for (let k = 1; k < 8; k++) {
          const s = `${String.fromCharCode(at.charCodeAt(0) + df * k)}${Number(at[1]) + dr * k}`;
          if (!/^[a-h][1-8]$/.test(s)) break;
          const q = b.get(s as Square);
          if (!q) continue;
          const diag = df !== 0 && dr !== 0;
          if (q.color === foe && (q.type === 'q' || (diag ? q.type === 'b' : q.type === 'r'))) {
            if (between.length >= 1 && between.length <= 2 && between.some((x) => x.color === foe)) return { slider: { square: s, piece: q.type } };
            break;
          }
          if (q.type === 'k') break;
          between.push({ color: q.color });
          if (between.length > 2) break;
        }
      }
      return null;
    };
    const read = (b: Chess, touched: ReadonlySet<string> | null): HabitMoment | null => {
      if (b.inCheck() || b.isGameOver()) return null;
      const side = b.turn(); const foe = other(side);
      const king = kingSquare(b, side);
      if (!king) return null;
      const now = xrayLine(b, king, foe);
      if (!now) return null;
      for (const m of b.moves({ verbose: true })) {
        if (m.piece !== 'k' || m.captured || m.san.startsWith('O-O')) continue;
        const b2 = boardOf(b.fen()); if (!b2) continue;
        try { b2.move(m.san); } catch { continue; }
        const x = xrayLine(b2, m.to, foe);
        if (!x || x.slider.square === now.slider.square) continue;
        if (touched && !touched.has(x.slider.square) && !touched.has(now.slider.square)) continue;
        return { kind: 'king-xray-flight', mine: side === i.student, king, flight: m.to, slider: x.slider, again: now.slider };
      }
      return null;
    };
    const raw = rawFiring();
    if (raw) { const r = read(before, null); if (r) out.push(r); }
    const r2 = read(after, raw ? null : new Set([mv.from, mv.to]));
    if (r2) out.push(r2);
  }

  // THE UNDEFENDED PIECES (his "look for the undefended pieces to find the
  // tactic", "check first whether a rook is undefended", "especially one being
  // x-rayed"). After the student's move: a slider of theirs x-rays an
  // undefended enemy piece through one of their own. Else, on the board where
  // the student is to move: an undefended enemy piece a student move can hit
  // (the engine's best first), with the bishop still at home that leaves a
  // corner rook unguarded.
  {
    let found: HabitMoment | null = null;
    // The x-ray onto an undefended piece, read for the student's sliders on
    // the board after the move: every x-ray that stands, through a piece or a
    // pawn of the student's (Builder C, r5, J4Wz: "your rook on b1 x-rays
    // their rook on b8 through b2", a line the …Rc5 move never touched;
    // `moved` narrows it to the piece that moved, for a caller that wants it).
    const xrayOf = (side: Color, moved: string | null): HabitMoment | null => {
      const foe = other(side);
      for (const row of after.board()) for (const p of row) {
        if (!p || p.color !== side || !['b', 'r', 'q'].includes(p.type)) continue;
        const dirs = p.type === 'b' ? DIAG : p.type === 'r' ? ORTHO : [...DIAG, ...ORTHO];
        for (const [df, dr] of dirs) {
          const seen: Unit[] = [];
          for (let k = 1; k < 8 && seen.length < 2; k++) {
            const s = `${String.fromCharCode(p.square.charCodeAt(0) + df * k)}${Number(p.square[1]) + dr * k}`;
            if (!/^[a-h][1-8]$/.test(s)) break;
            const q = after.get(s as Square);
            if (q) seen.push({ square: s, piece: q.type });
          }
          if (seen.length < 2) continue;
          const [front, back] = seen;
          const fp = after.get(front.square as Square); const bp = after.get(back.square as Square);
          if (!fp || !bp || fp.color !== side || fp.type === 'k' || bp.color !== foe || bp.type === 'k' || bp.type === 'p') continue;
          if (after.attackers(back.square as Square, foe).length > 0) continue;
          if (moved && p.square !== moved && front.square !== moved) continue;
          let uncover: { san: string; takes: PieceSymbol } | null = null;
          if (side === i.student) {
            const b = boardOf(asIfToMove(after.fen(), side));
            const caps = b ? b.moves({ square: front.square as Square, verbose: true }).filter((m) => !!m.captured) : [];
            caps.sort((x, y) => (MATERIAL_VALUE[y.captured ?? 'p'] ?? 0) - (MATERIAL_VALUE[x.captured ?? 'p'] ?? 0));
            for (const m of caps) {
              const d = new Chess(m.before); d.move(m);
              if (!d.attackers(back.square as Square, side).includes(p.square)) continue;
              const still = d.get(back.square as Square);
              if (!still || still.color !== foe || !m.captured) continue;
              uncover = { san: `${side === 'b' ? '…' : ''}${m.san}`, takes: m.captured };
              break;
            }
          }
          return { kind: 'undefended', mine: side === i.student, target: back, how: 'xray', move: null, check: false, homeBishop: null, via: front, slider: { square: p.square, piece: p.type }, uncover };
        }
      }
      return null;
    };
    // Read after either side's move: an x-ray stands until a piece moves off
    // the line, and the move just played need not touch it (J4Wz #95: Nc6,
    // with Rb1–b2–Rb8 still there).
    if (!after.inCheck()) {
      const x = xrayOf(i.student, null);
      if (x) out.push(x);
    }
    if (!found) {
      const board = mine ? before : after;
      const fen = mine ? i.fenBefore : fenAfter;
      const studentSide = i.student;
      const targets = undefendedUnits(board, other(studentSide), false);
      if (targets.length > 0 && board.turn() === studentSide && !board.inCheck()) {
        const lines = mine ? i.before : i.after;
        const bestUci = lines[0]?.moves[0];
        // The engine's own best vouches for its landing square (a check the
        // other side can take is still the tactic); any other move must land safe.
        const hits = (m: Move): Unit | null => {
          if (m.captured && targets.some((t) => t.square === m.to)) return { square: m.to, piece: m.captured };
          const c2 = boardOf(fen); if (!c2) return null;
          try { c2.move(m.san); } catch { return null; }
          const engineBest = `${m.from}${m.to}${m.promotion ?? ''}` === bestUci;
          if (!engineBest && legalSeeGainFor(c2.fen(), m.to as Square, other(studentSide)) > 0) return null;
          const hit = hitBy(c2.fen(), m.to, other(studentSide));
          return targets.find((t) => hit.some((h) => h.square === t.square)) ?? null;
        };
        const legal = board.moves({ verbose: true });
        const ordered = [...legal.filter((m) => `${m.from}${m.to}${m.promotion ?? ''}` === bestUci), ...legal];
        for (const m of ordered) {
          const t = hits(m);
          if (!t) continue;
          const back = other(studentSide) === 'w' ? '1' : '8';
          const bishopHome = t.piece === 'r' && t.square[1] === back
            ? (t.square[0] === 'a' ? `c${back}` : t.square[0] === 'h' ? `f${back}` : null) : null;
          const bh = bishopHome && board.get(bishopHome as Square)?.type === 'b' && board.get(bishopHome as Square)?.color === other(studentSide) ? bishopHome : null;
          found = { kind: 'undefended', mine, target: t, how: 'hit', move: m.san, check: m.san.includes('+'), homeBishop: bh, via: null, slider: null, uncover: null };
          break;
        }
      }
    }
    if (found) out.push(found);
  }

  // FIRST ASK WHETHER TO REACT AT ALL (his "can you play the planned move
  // anyway, despite the threat", "don't get scared of a threat"): a unit of
  // the mover's is really under attack, and the engine's best leaves it there.
  if (!before.inCheck() && i.before[0]) {
    const threatened = looseUnits(i.fenBefore, mover).filter((u) => attackersOf(before, u.square, them).some((a) => a.piece !== 'k'))
      .sort((a, b) => MATERIAL_VALUE[b.piece] - MATERIAL_VALUE[a.piece]);
    const t = threatened[0];
    const best = playUci(i.fenBefore, i.before[0].moves[0]);
    if (t && best && best.m.from !== t.square && !best.c.inCheck()) {
      const by = attackersOf(before, t.square, them).filter((a) => a.piece !== 'k')[0];
      const stillHit = best.c.get(t.square as Square)?.color === mover && legalSeeGainFor(best.c.fen(), t.square as Square, them) > 0;
      if (by && stillHit && best.m.to !== by.square) {
        const counterSan = best.m.san;
        // gaps-r6 (KAH #158): a pawn left hanging because the grabber's king is
        // in real danger — off its back rank with no castling left, the
        // mover's queen still on.
        const gk = kingSquare(before, them);
        const backRk = them === 'w' ? '1' : '8';
        const rights = i.fenBefore.split(' ')[2] ?? '-';
        const canCastle = them === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
        const moverQueen = before.board().flat().some((p) => p && p.type === 'q' && p.color === mover);
        const exposedKing = t.piece === 'p' && gk && gk[1] !== backRk && !canCastle && moverQueen ? gk : null;
        let nets: string | null = null;
        {
          const sans: string[] = [];
          try { const c = new Chess(i.fenBefore); for (const u of i.before[0].moves) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { /* the playable prefix */ }
          // What the line nets is counted only as far as a listener can
          // follow it (`heardProofCut`, the one heard-proof rule): a quiet
          // line's far tail is the engine's guess (mirror v4 game 0 ply 48:
          // the 14-ply line's …Nxe6 Bxe6+ said "a queen and a rook for two
          // knights", which a deeper read does not play).
          // The claim is the SMALLER of the two counts, the heard cut and the
          // whole line's settled end: a tail that hands material back (the
          // f4 pawn retaken on ply 8) lowers it, a tail the engine only
          // guesses never raises it.
          const cut = heardProofCut(i.fenBefore, sans, mover);
          const heard = cut && !cut.mate && cut.ledger?.settled ? cut.ledger : null;
          const net = settledNetForLine(i.fenBefore, sans, mover);
          const whole = net !== null ? computeExchangeLedger(i.fenBefore, sans, mover) : null;
          const wholeLedger = whole && whole.netPawns === net ? whole : null;
          const ledger = heard && wholeLedger ? (wholeLedger.netPawns < heard.netPawns ? wholeLedger : heard) : heard;
          nets = ledger && ledger.netPawns >= 2 ? materialGainWords(ledger) : null;
        }
        out.push({ kind: 'threat-ignored', mine, unit: t, by, best: counterSan, played: isBest, moved: mv.from === t.square, counter: newThreat(i.fenBefore, counterSan), exposedKing, nets });
      }
    }
  }

  // ONE PAWN PUSH IS NOT A MATING ATTACK (his "don't panic at a kingside pawn
  // push"): their pawn comes up toward the student's castled king, and the
  // engine still has the student fine.
  if (!mine && mv.piece === 'p' && !mv.captured) {
    const k = kingSquare(after, i.student);
    const sCp = cpFor(i.after[0], i.student);
    const wingOk = k && (k[0] >= 'f' ? mv.to[0] >= 'f' : k[0] <= 'c' ? mv.to[0] <= 'c' : false);
    const homeRank = i.student === 'w' ? 1 : 8;
    const mateAgainst = i.after.some((l) => l.mate != null && sign(i.student) * l.mate < 0);
    if (k && wingOk && Number(k[1]) === homeRank && Math.abs(Number(mv.to[1]) - homeRank) <= 4 && sCp != null && sCp >= -50 && sCp < 5000 && !mateAgainst) {
      out.push({ kind: 'pawn-storm-calm', seat: 'student', pawn: mv.to, king: k, cp: sCp });
    }
  }

  // QUESTION THE AUTOMATIC MOVE (his "don't play automatic moves, question each
  // one"): the mover plays the engine's best, and the capture that comes first
  // to mind is clearly worse.
  if (isBest && moverLines.length >= 2 && moverLines[0].cp != null && Math.abs(moverLines[0].cp) < 5000 && !mv.captured) {
    const auto = moverLines.slice(1).find((x) => x.san && x.san.includes('x') && x.cp != null);
    if (auto && auto.cp != null && moverLines[0].cp - auto.cp >= 40) out.push({ kind: 'question-automatic', mine, auto: auto.san as string, gapCp: moverLines[0].cp - auto.cp });
  }

  // NOT ON AUTOPILOT (his "look for the strongest move", "always look for a
  // better move unless you are short of time"): the move played is not the
  // engine's first choice and costs real value.
  if (!isBest && playedCost != null && playedCost >= 40 && playedCost <= 700 && playedStakes != null && playedStakes >= AUTOPILOT_STAKES && moverLines[0]?.san && moverBefore != null && Math.abs(moverBefore) < 5000 && !(playedCost < 100 && respectedMasterMove(i.fenBefore, mv.san))) {
    // A PLAIN MOVE THAT TAKES THEIR MOVE AWAY is not autopilot (Danya v4 h3,
    // half a pawn below d5, against …Bg4): under a pawn below the best, a
    // quiet move that stops a pin, fork or hit of theirs is said as what it
    // is — unpleasant to face — with the engine's better move beside it.
    const stop = playedCost < PRACTICAL_STOP_CP && !mv.captured && !after.inCheck()
      ? moveStops(i.fenBefore, i.san, mine).find((x) => x.kind === 'pin' || x.kind === 'fork' || x.kind === 'kick') ?? null
      : null;
    if (stop && !/answers/.test(stop.would)) out.push({ kind: 'practical-stop', mine, best: moverLines[0].san, costCp: playedCost, stops: stop.san, would: stop.would, squares: stop.squares });
    else out.push({ kind: 'autopilot', mine, best: moverLines[0].san, costCp: playedCost });
  }

  // THE BREAK LIQUIDATES (his "most likely there is some liquidation on f5"):
  // a pawn push that hits a pawn, after which the engine's own line trades
  // at least four units in six moves and the game stays level.
  if (mv.piece === 'p' && !mv.captured && i.after[0] && i.after[0].mate == null && Math.abs(i.after[0].evaluation ?? 999) <= 80) {
    const dirL = mover === 'w' ? 1 : -1;
    const hitsPawn = [-1, 1].some((df) => { const sq = `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dirL}`; if (!/^[a-h][1-8]$/.test(sq)) return false; const p = after.get(sq as Square); return p?.type === 'p' && p.color !== mover; });
    const b = hitsPawn ? boardOf(fenAfter) : null;
    if (b) {
      const line: string[] = []; const off: Record<Color, PieceSymbol[]> = { w: [], b: [] };
      let caps = 0; let lastCap = -1; let ok = true;
      const sans: string[] = [];
      for (let k = 0; k < Math.min(6, i.after[0].moves.length); k++) {
        const u = i.after[0].moves[k];
        let m: Move; try { m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { ok = false; break; }
        sans.push(`${m.color === 'b' ? '…' : ''}${m.san}`);
        if (m.captured) { caps++; lastCap = k; off[m.color === 'w' ? 'b' : 'w'].push(m.captured); }
      }
      const val = (xs: PieceSymbol[]): number => xs.reduce((n, x) => n + (MATERIAL_VALUE[x] ?? 0), 0);
      if (ok && caps >= 4 && sans[0]?.includes('x') && Math.abs(val(off.w) - val(off.b)) <= 0.5) {
        line.push(...sans.slice(0, lastCap + 1));
        const words = (xs: PieceSymbol[]): string => { const n: Record<string, number> = {}; for (const x of xs) n[x] = (n[x] ?? 0) + 1; return Object.entries(n).map(([t, c]) => `${c === 1 ? 'a' : countWordsG(c)} ${LIQ_NAME[t] ?? 'piece'}${c === 1 ? '' : 's'}`).join(' and '); };
        out.push({ kind: 'liquidation', mine, line, off: [words(off[i.student]), words(off[other(i.student)])], square: mv.to });
      }
    }
  }
  // THE KING TOOK THE BLOCKING SQUARE (his "a square must be left open for
  // that piece"): in check, the king steps to a square where, in the engine's
  // own line, a piece of the same side later blocks a check.
  if (mv.piece === 'k' && before.inCheck() && !isBest && playedCost != null && playedCost >= LIFT_COST_CP && playedCost <= 700 && i.before[0] && i.after[0]?.moves[0]) {
    const b = boardOf(i.fenBefore);
    let better: string | null = null; let block: string | null = null;
    for (let k = 0; b && k < Math.min(8, i.before[0].moves.length); k++) {
      const u = i.before[0].moves[k];
      const wasCheck = b.inCheck();
      let m: Move; try { m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
      if (k === 0) { if (m.piece !== 'k') break; better = m.san; continue; }
      if (m.color === mover && wasCheck && m.piece !== 'k' && !m.captured && m.to === mv.to) { block = m.san; break; }
    }
    const r = boardOf(fenAfter);
    let chk: Move | null = null;
    try { const u = i.after[0].moves[0]; chk = r ? r.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) : null; } catch { chk = null; }
    if (better && block && chk && r && r.inCheck()) {
      const d = (x: string, side: Color): string => `${side === 'b' ? '…' : ''}${x}`;
      out.push({ kind: 'blocking-square-taken', mine, square: mv.to, better: d(better, mover), block: d(block, mover), check: d(chk.san, other(mover)), costCp: playedCost });
    }
  }
  // MATERIAL UP, INITIATIVE GONE (his "it wins a pawn but gives Black a
  // massive initiative on the kingside"): the student takes, stands at least
  // a pawn up, and the engine has them clearly worse, with their next three
  // moves of its line all on the wing of the student's king, one a check.
  if (mine && mv.captured && i.after[0] && i.after[0].mate == null) {
    const up = sign(i.student) * materialBalance(fenAfter);
    const sCp = cpFor(i.after[0], i.student);
    const k = kingSquare(after, i.student);
    if (up >= 1 && sCp != null && sCp <= -INITIATIVE_CP && k && (k[0] >= 'f' || k[0] <= 'c')) {
      const b = boardOf(fenAfter);
      const theirs: Move[] = [];
      for (let n = 0; b && n < Math.min(6, i.after[0].moves.length); n++) {
        const u = i.after[0].moves[n];
        let m: Move; try { m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
        if (m.color !== i.student) theirs.push(m);
      }
      const near = (m: Move): boolean => Math.abs(m.to.charCodeAt(0) - k.charCodeAt(0)) <= 3;
      if (theirs.length >= 3 && theirs.slice(0, 3).every(near) && theirs.slice(0, 3).some((m) => m.san.includes('+'))) {
        out.push({ kind: 'pawn-for-initiative', seat: 'student', up, moves: theirs.slice(0, 3).map((m) => `${m.color === 'b' ? '…' : ''}${m.san}`), wing: k[0] >= 'f' ? 'kingside' : 'queenside', king: k, cp: -sCp });
      }
    }
  }
  // THE BISHOP THAT IS MISSED (his "Black suffers on the dark squares, having
  // lost the dark-squared bishop"): the student's move hits a pawn, the
  // engine answers by pushing it one step, and the squares it covered are
  // left to the student's bishop of that colour, which has no rival.
  if (mine && mv.piece !== 'p' && i.after[0]?.moves[0]) {
    const u = i.after[0].moves[0];
    const pawn = after.get(u.slice(0, 2) as Square);
    const one = Math.abs(Number(u[3]) - Number(u[1])) === 1 && u[0] === u[2];
    if (pawn?.type === 'p' && pawn.color === them && one && after.attackers(u.slice(0, 2) as Square, mover).includes(mv.to as Square) && !before.attackers(u.slice(0, 2) as Square, mover).length) {
      const dark = (sq: string): boolean => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 0;
      const colour = dark(u.slice(0, 2)) ? 'dark' : 'light';
      const bishops = (side: Color): number => after.board().flat().filter((p) => p && p.type === 'b' && p.color === side && dark(p.square) === (colour === 'dark')).length;
      const b = boardOf(fenAfter);
      let ok = false;
      try { ok = !!b?.move({ from: u.slice(0, 2), to: u.slice(2, 4) }); } catch { ok = false; }
      if (ok && b && bishops(them) === 0 && bishops(mover) > 0) {
        const dirT = them === 'w' ? 1 : -1;
        const covered = [-1, 1].map((df) => `${String.fromCharCode(u.charCodeAt(0) + df)}${Number(u[1]) + dirT}`).filter((sq) => /^[a-h][1-8]$/.test(sq));
        const holes = covered.filter((sq) => !b.get(sq as Square) && !b.attackers(sq as Square, them).some((a) => b.get(a)?.type === 'p'));
        if (holes.length > 0) out.push({ kind: 'colour-gone', seat: 'student', pawn: u.slice(0, 2), push: `${them === 'b' ? '…' : ''}${u.slice(2, 4)}`, holes, colour });
      }
    }
  }
  // SEVERAL WAYS TO PUNISH IT (his "if Black plays …f5, White has several
  // options"): their move costs real value and at least two of the student's
  // replies are read a pawn or more ahead.
  if (!mine && playedCost != null && playedCost >= LIFT_COST_CP && i.after.length >= 2) {
    const good = i.after.filter((l) => l.mate == null && (cpFor(l, i.student) ?? -9999) >= 100 && (cpFor(l, i.student) ?? 9999) < 5000)
      .sort((x, y) => (cpFor(y, i.student) ?? 0) - (cpFor(x, i.student) ?? 0));
    const answers = good.map((l) => sanOf(fenAfter, l.moves[0])).filter((x): x is string => !!x).map((x) => `${i.student === 'b' ? '…' : ''}${x}`);
    if (answers.length >= 2 && answers.length <= 3) out.push({ kind: 'punish-many', seat: 'student', answers, costCp: playedCost });
  }
  // THE COUNTER-PUSH THAT FAILS (his "it may look scary, but tactically it
  // fails"): after the student's move, a pawn push of theirs hits one of the
  // student's pieces, yet the engine reads it a pawn or more below their best,
  // because its line answers with a capture that threatens mate.
  if (mine && i.after.length >= 2) {
    const bestCp = cpFor(i.after[0], them);
    for (const l of i.after.slice(1)) {
      const cp = cpFor(l, them);
      if (bestCp == null || cp == null || bestCp - cp < 100 || l.mate != null) continue;
      const push = playUci(fenAfter, l.moves[0]);
      if (!push || push.m.piece !== 'p' || push.m.captured) continue;
      const hit = push.c.board().flat().find((p) => p && p.color === mover && p.type !== 'p' && p.type !== 'k' && push.c.attackers(p.square, them).includes(push.m.to as Square));
      if (!hit) continue;
      const take = playUci(push.c.fen(), l.moves[1]);
      // The mate threat is the point only when the capture takes no more than
      // the push hit; a bigger capture is the reason on its own.
      if (!take || !take.m.captured || take.c.inCheck() || MATERIAL_VALUE[take.m.captured] > MATERIAL_VALUE[hit.type]) continue;
      const probe = boardOf(asIfToMove(take.c.fen(), mover));
      const mateMove = probe?.moves({ verbose: true }).find((m) => { const b = new Chess(probe.fen()); b.move(m); return b.isCheckmate(); });
      if (!mateMove) continue;
      const best = sanOf(fenAfter, i.after[0].moves[0]);
      const dot = them === 'b' ? '…' : '';
      if (!best) continue;
      out.push({ kind: 'push-fails-mate', seat: 'student', push: `${dot}${push.m.san}`, hits: { square: hit.square, piece: hit.type }, best: `${dot}${best}`, take: take.m.san, took: { square: take.m.to, piece: take.m.captured }, mateOn: mateMove.to, costCp: bestCp - cp });
      break;
    }
  }
  // THE ROOK LIFT PASSED OVER (his "missed a key attacking idea"): the
  // engine's first choice is a quiet rook move worth clearly more than the
  // move played, and from its new square the rook can lift up the file and
  // swing across to give check.
  if (!isBest && playedCost != null && playedCost >= LIFT_COST_CP && playedCost <= 700 && moverBefore != null && Math.abs(moverBefore) < 5000 && i.before[0]?.moves[0]) {
    const lift = rookLift(i.fenBefore, i.before[0].moves[0]);
    if (lift && moverLines[0]?.san) out.push({ kind: 'missed-lift', mine, best: `${mover === 'b' ? '…' : ''}${moverLines[0].san}`, ...lift, costCp: playedCost });
  }
  // THE RIGHT BREAK, TOO SOON: a pawn push against an enemy pawn that costs
  // real value now, while a line the engine keeps within a third of a pawn
  // of its best plays the very same push after other moves first.
  if (!isBest && playedCost != null && playedCost >= LIFT_COST_CP && playedCost <= 500 && mv.piece === 'p' && !mv.captured && moverBefore != null && Math.abs(moverBefore) < 5000) {
    const playedUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
    const dirP = mover === 'w' ? 1 : -1;
    const target = [-1, 1].map((df) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dirP}`)
      .find((sq) => { if (!/^[a-h][1-8]$/.test(sq)) return false; const p = after.get(sq as Square); return p?.type === 'p' && p.color !== mover; });
    const bestCp = cpFor(i.before[0], mover);
    if (target && bestCp != null) {
      for (const l of i.before) {
        const cp = cpFor(l, mover);
        if (cp == null || bestCp - cp > SOUND_CP) continue;
        const at = l.moves.findIndex((u, k) => k >= 2 && k % 2 === 0 && u === playedUci);
        if (at < 0 || at > 4) continue;
        const b = boardOf(i.fenBefore);
        const first: string[] = [];
        let ok = !!b;
        for (let k = 0; b && k < at; k++) {
          try { const m = b.move({ from: l.moves[k].slice(0, 2), to: l.moves[k].slice(2, 4), promotion: l.moves[k][4] }); if (m.color === mover) first.push(`${mover === 'b' ? '…' : ''}${m.san}`); } catch { ok = false; break; }
        }
        // The target must still be an enemy pawn when the push lands.
        const tp = ok && b ? b.get(target as Square) : null;
        if (ok && first.length > 0 && tp?.type === 'p' && tp.color !== mover) { out.push({ kind: 'break-too-soon', mine, first, target, costCp: playedCost }); break; }
      }
    }
  }

  // THE MOVE LEFT A UNIT LOOSE (his "don't sacrifice pawns just because it
  // looks good", "don't assume a piece cannot capture"): the moved piece was
  // guarding a unit that the other side can now win.
  {
    let best: { unit: Unit; by: Unit } | null = null;
    for (const row of after.board()) for (const p of row) {
      if (!p || p.color !== mover || p.type === 'k' || p.square === mv.to) continue;
      if (!before.attackers(p.square, mover).includes(mv.from as Square)) continue;
      if (legalSeeGainFor(i.fenBefore, p.square, them) > 0 || legalSeeGainFor(fenAfter, p.square, them) <= 0) continue;
      const by = attackersOf(after, p.square, them)[0];
      if (by && (!best || MATERIAL_VALUE[p.type] > MATERIAL_VALUE[best.unit.piece])) best = { unit: { square: p.square, piece: p.type }, by };
    }
    if (best && !after.inCheck()) out.push({ kind: 'left-loose', mine, unit: best.unit, by: best.by, costCp: playedCost });
  }

  // ASK WHAT HAPPENS ON EACH SQUARE (his "ask what happens if you play the
  // move"): the student's attacked piece steps away, and some of its squares
  // would lose it.
  if (mine && !mv.captured && mv.piece !== 'p' && mv.piece !== 'k' && !before.inCheck() && legalSeeGainFor(i.fenBefore, mv.from as Square, them) > 0) {
    const bad: string[] = []; let safe = 0;
    for (const m of before.moves({ verbose: true })) {
      if (m.from !== mv.from || m.captured) continue;
      const c2 = boardOf(i.fenBefore); if (!c2) continue;
      try { c2.move(m.san); } catch { continue; }
      if (legalSeeGainFor(c2.fen(), m.to as Square, them) > 0) bad.push(m.to); else safe += 1;
    }
    const uniqBad = [...new Set(bad)];
    if (uniqBad.length > 0 && !uniqBad.includes(mv.to)) out.push({ kind: 'escape-squares', seat: 'student', piece: mv.piece, from: mv.from, to: mv.to, bad: uniqBad, safe });
  }

  // TAKE THE SQUARE FIRST (his habit, mirror 26ZXZEiudhA #157): the
  // student's quiet pawn push, near the best, now covers a central square
  // (c- to f-file, ranks 3–6) that a knight of theirs could jump to on its
  // next move and that no pawn of the student's covered before.
  // Past the opening (move 12), and the knight there would hit a piece of
  // the student's: a square it really wants, not a developing square.
  if (mine && mv.piece === 'p' && !mv.captured && (playedCost == null || playedCost <= 50) && Number(i.fenBefore.split(' ')[5] ?? 0) >= 12) {
    const them = mover === 'w' ? 'b' : 'w';
    const probe = boardOf(asIfToMove(i.fenBefore, them));
    const b0 = boardOf(i.fenBefore)!;
    const dir = mover === 'w' ? 1 : -1;
    const f = mv.to.charCodeAt(0); const r = Number(mv.to[1]) + dir;
    for (const df of [-1, 1]) {
      const sq = `${String.fromCharCode(f + df)}${r}` as Square;
      if (!'cdef'.includes(sq[0]) || r < 3 || r > 6) continue;
      if (b0.attackers(sq, mover).some((a) => b0.get(a)?.type === 'p')) continue;
      const jump = probe?.moves({ verbose: true }).find((x) => x.piece === 'n' && x.to === sq && !x.captured);
      const hitsPiece = (): boolean => {
        const k = boardOf(asIfToMove(i.fenBefore, them));
        if (!k || !jump) return false;
        try { k.move({ from: jump.from, to: jump.to }); } catch { return false; }
        return k.moves({ verbose: true }).some((x) => x.from === sq && !!x.captured && x.captured !== 'p') || attackedPieces(k, sq, mover);
      };
      // The habit is said once: the prophylaxis read on the same square says it.
      if (out.some((x) => x.kind === 'prophylaxis' && x.square === sq)) break;
      if (jump && hitsPiece()) { out.push({ kind: 'square-first', square: sq, knight: jump.from }); break; }
    }
  }

  // THE PAWN THAT RUNS (his "ignore the threats, the pawn is too fast"): the
  // student pushes a passed pawn, near the best, with no piece of theirs on
  // its road; counting each piece of the student's own still on the road as a
  // move to clear it, their king (to move) is outside the pawn's square — too
  // far from the queening square to catch it. Only the king's race is claimed.
  if (mine && mv.piece === 'p' && !mv.promotion && (playedCost == null || playedCost <= 50)) {
    const them = mover === 'w' ? 'b' : 'w';
    const dir = mover === 'w' ? 1 : -1;
    const file = mv.to[0];
    const promoRank = mover === 'w' ? 8 : 1;
    const passed = [-1, 0, 1].every((df) => {
      const f = String.fromCharCode(file.charCodeAt(0) + df);
      if (f < 'a' || f > 'h') return true;
      for (let r = Number(mv.to[1]) + dir; r >= 1 && r <= 8; r += dir) { const p = after.get(`${f}${r}` as Square); if (p && p.type === 'p' && p.color === them) return false; }
      return true;
    });
    const road: Array<{ sq: string; p: ReturnType<typeof after.get> }> = [];
    for (let r = Number(mv.to[1]) + dir; r >= 1 && r <= 8; r += dir) road.push({ sq: `${file}${r}`, p: after.get(`${file}${r}` as Square) });
    const blocked = road.some((x) => x.p && (x.p.color === them || x.p.type === 'p'));
    const clear: Unit[] = road.filter((x) => x.p && x.p.color === mover).map((x) => ({ square: x.sq, piece: x.p!.type }));
    const kSq = after.board().flat().find((u) => u && u.type === 'k' && u.color === them)?.square;
    // An ending, and no piece of theirs bears on the road now: the race is the
    // king's (queens on the board, or a piece already on the road, and it is not).
    const queens = after.board().flat().some((u) => u && u.type === 'q');
    const watched = road.some((x) => after.attackers(x.sq as Square, them).some((a) => after.get(a)?.type !== 'k'));
    if (passed && !blocked && !queens && !watched && kSq && road.length >= 2) {
      const promo = `${file}${promoRank}`;
      const kingMoves = Math.max(Math.abs(kSq.charCodeAt(0) - promo.charCodeAt(0)), Math.abs(Number(kSq[1]) - promoRank));
      const steps = road.length;
      if (kingMoves > steps + clear.length) out.push({ kind: 'pawn-runs', pawn: mv.to, promo, steps, clear, king: kSq, kingMoves });
    }
  }

  // KNIGHTS TOWARD THE CENTRE, NOT THE RIM (his "knights should not be
  // developed to the rim", KwbA #61): a knight leaves b1/g1 (b8/g8) for a
  // square off the rim while its usual square (c3/f3, c6/f6) holds a piece of
  // its own side and the rim square (a3/h3, a6/h6) was open to it.
  if (mv.piece === 'n' && ['b1', 'g1', 'b8', 'g8'].includes(mv.from) && !mv.captured && mv.to[0] !== 'a' && mv.to[0] !== 'h' && (playedCost == null || playedCost <= 50)) {
    const r3 = mover === 'w' ? '3' : '6';
    const usual = `${mv.from[0] === 'b' ? 'c' : 'f'}${r3}`;
    const rim = `${mv.from[0] === 'b' ? 'a' : 'h'}${r3}`;
    const b0 = boardOf(i.fenBefore)!;
    const u = b0.get(usual as Square);
    const rimOpen = b0.moves({ verbose: true }).some((m) => m.from === mv.from && m.to === rim && !m.captured);
    if (u && u.color === mover && rimOpen && mv.to !== usual) out.push({ kind: 'knight-not-rim', mine, from: mv.from, to: mv.to, rim, usual });
  }

  // THE OLD THREAT AFTER THE CHECKS (his "the knight is hanging, and that
  // must not be forgotten", QVw8 #51): the student checked, they answer it, and
  // a piece of the student's that stood attacked before the check still stands
  // attacked by the same unit — winnable — while the engine's best saves it
  // (moves it or takes the attacker).
  if (!mine && before.inCheck() && !after.inCheck()) {
    const best = i.after[0]?.moves[0];
    if (best) {
      let found: { unit: Unit; by: Unit } | null = null;
      for (const row of after.board()) for (const p of row) {
        if (found || !p || p.color !== i.student || p.type === 'p' || p.type === 'k') continue;
        if (legalSeeGainFor(fenAfter, p.square, mover) <= 0) continue;
        const was = before.get(p.square as Square);
        if (!was || was.color !== i.student || was.type !== p.type) continue;
        const by = attackersOf(after, p.square, mover)[0];
        if (!by || !before.attackers(p.square as Square, mover).includes(by.square as Square)) continue;
        if (best.slice(0, 2) !== p.square && best.slice(2, 4) !== by.square) continue;
        found = { unit: { square: p.square, piece: p.type }, by };
      }
      if (found) out.push({ kind: 'threat-after-check', answer: mv.san, unit: found.unit, by: found.by, safe: pieceSafeSquares(fenAfter, found.unit.square as Square) });
    }
  }

  // A RETREAT IS NOT BAD BY ITSELF (his "retreating moves are not bad in
  // themselves", "beginners trade whenever they can"; KwbA #66/#71): a minor
  // hit by a pawn can trade itself off on an equal or bigger piece or step
  // back, and stepping back is as good. Said on the kick (the piece's owner
  // to move: the engine's best reply is a retreat of that piece within 30cp of
  // the best trade) and on the retreat played (within 30cp of the best, a
  // trade by the same piece legal on the board).
  {
    const minorTrade = (c0: Chess, from: string): string | null => {
      const own = c0.get(from as Square);
      if (!own) return null;
      const t = c0.moves({ verbose: true }).find((m) => m.from === from && m.captured && m.captured !== 'p' && MATERIAL_VALUE[m.captured] >= MATERIAL_VALUE[own.type]);
      return t ? t.san : null;
    };
    const backward = (color: Color, from: string, to: string): boolean => (color === 'w' ? Number(to[1]) <= Number(from[1]) : Number(to[1]) >= Number(from[1]));
    // the kick: the mover's pawn hits a minor of the other side
    if (mv.piece === 'p' && !mv.captured && !after.inCheck()) {
      for (const u of hitBy(fenAfter, mv.to, them).filter((x) => x.piece === 'n' || x.piece === 'b')) {
        const trade = minorTrade(after, u.square);
        if (!trade) continue;
        const lines = i.after.map((l) => ({ cp: cpFor(l, them), san: sanOf(fenAfter, l.moves[0]), uci: l.moves[0] }));
        const tradeUci = (() => { const c2 = boardOf(fenAfter); const m2 = c2?.move(trade); return m2 ? `${m2.from}${m2.to}` : ''; })();
        const best = lines[0];
        if (!best?.san || best.cp == null || !best.uci || best.uci.slice(0, 2) !== u.square) continue;
        const bm = boardOf(fenAfter)?.move(best.san);
        if (!bm || bm.captured || !backward(them, bm.from, bm.to)) continue;
        const tl = lines.find((l) => l.uci?.slice(0, 4) === tradeUci);
        if (tl && tl.cp != null && tl.cp > best.cp) continue;
        out.push({ kind: 'retreat-or-trade', mine: them === i.student, stage: 'kick', piece: u.piece, from: u.square, retreat: best.san, trade, pawn: mv.to });
        break;
      }
    }
    // the retreat played: the piece was hit by a pawn and a trade was there
    if ((mv.piece === 'n' || mv.piece === 'b') && !mv.captured && !before.inCheck() && backward(mover, mv.from, mv.to)
      && attackersOf(before, mv.from as Square, them).some((a) => a.piece === 'p') && (playedCost == null || playedCost <= 30)) {
      const trade = minorTrade(boardOf(i.fenBefore)!, mv.from);
      const pawn = attackersOf(before, mv.from as Square, them).find((a) => a.piece === 'p');
      if (trade && pawn) out.push({ kind: 'retreat-or-trade', mine, stage: 'retreat', piece: mv.piece, from: mv.from, retreat: mv.san, trade, pawn: pawn.square });
    }
  }

  // A QUEEN IN THE CENTRE IS HUNTED (his "queen traps in the centre are more
  // common than people think"): a pawn or minor hits the other queen on c3–f6.
  if (['p', 'n', 'b'].includes(mv.piece) && !after.inCheck()) {
    const hitNow = hitBy(fenAfter, mv.to, them).find((u) => u.piece === 'q');
    const hitThen = hitBy(i.fenBefore, mv.from, them).some((u) => u.piece === 'q');
    if (hitNow && !hitThen && 'cdef'.includes(hitNow.square[0]) && Number(hitNow.square[1]) >= 3 && Number(hitNow.square[1]) <= 6) {
      out.push({ kind: 'queen-hunted', queenMine: them === i.student, queen: hitNow.square, by: { square: mv.to, piece: mv.piece }, safe: safeSquares(fenAfter, hitNow.square) });
    }
  }

  // FAR AHEAD, USE THE PAWNS (his "players forget their pawns", "a big lead is
  // hard to convert", "the simple way to win"): the student is well up in
  // material and a pawn move keeps the win.
  if (mine && moverBefore != null && moverBefore >= WON_CP && moverBefore < 5000) {
    const lead = sign(i.student) * materialBalance(i.fenBefore);
    const best0 = moverLines[0]?.cp;
    if (lead >= 3 && best0 != null) {
      // gaps-r5 (J4Wz #115–#117): the student's rooks, for "a new queen mates faster than the rooks"
      const rooks = after.board().flat().filter((q) => q && q.color === i.student && q.type === 'r').length;
      if (mv.piece === 'p' && playedCost != null && playedCost <= 40) out.push({ kind: 'convert-pawns', seat: 'student', lead, pawn: mv.san, played: true, rooks });
      else if (mv.piece !== 'p' && playedCp != null) {
        const p = moverLines.find((y) => y.san && isPawnSan(y.san) && y.cp != null && y.cp >= best0 - 40 && y.cp >= playedCp);
        if (p) out.push({ kind: 'convert-pawns', seat: 'student', lead, pawn: p.san as string, played: false, rooks });
      }
    }
  }

  // EVERY ATTACKING MOVE HAS A DRAWBACK (his "ask what the drawback of each
  // move is"): a pawn in front of the mover's castled king moves, the squares
  // it guarded lose their pawn guard, and an enemy piece already eyes one.
  if (mv.piece === 'p' && !mv.captured) {
    const k = kingSquare(after, mover);
    const back = mover === 'w' ? '1' : '8';
    if (k && k[1] === back && 'abcfgh'.includes(k[0]) && Math.abs(mv.from.charCodeAt(0) - k.charCodeAt(0)) <= 1) {
      const dir = mover === 'w' ? 1 : -1;
      const guarded = [-1, 1].map((df) => `${String.fromCharCode(mv.from.charCodeAt(0) + df)}${Number(mv.from[1]) + dir}`).filter((s) => /^[a-h][1-8]$/.test(s));
      // A hole is a square near the king (two steps at most: "beside your
      // king") that holds no man of theirs — a square their pawn stands on
      // was a target, not a guard post (Danya v4 26ZX 28…g5: f5 held their
      // pawn, three ranks from the king on g8).
      const near = (s: string): boolean => Math.max(Math.abs(s.charCodeAt(0) - k.charCodeAt(0)), Math.abs(Number(s[1]) - Number(k[1]))) <= 2;
      const holes = guarded.filter((s) => near(s) && after.get(s as Square)?.color !== them && !attackersOf(after, s, mover).some((u) => u.piece === 'p'));
      const eyed = holes.flatMap((h) => { const a = attackersOf(after, h, them).filter((u) => u.piece !== 'p' && u.piece !== 'k'); return a.length ? [{ hole: h, by: a[a.length - 1] }] : []; });
      if (eyed.length > 0) out.push({ kind: 'push-drawback', mine, holes, eyed, king: k });
    }
  }

  // A MOVE WITH TEMPO IS NOT GOOD FOR THAT ALONE (his "check the specifics",
  // "think outside the box, not the straightforward move"): a check or a kick
  // among the engine's lines is clearly worse than the best — for the mover
  // here, or for the reply after the move.
  {
    const tempoOf = (fen: string, san: string | null): { how: 'check' | 'kick'; target: Unit | null } | null => {
      if (!san || san.includes('x')) return null;
      if (san.includes('+')) return { how: 'check', target: null };
      const t = newThreat(fen, san);
      return t ? { how: 'kick', target: t } : null;
    };
    const tryLines = (fen: string, lines: readonly AnalysisLine[], side: Color, who: 'mover' | 'reply'): boolean => {
      const ls = lines.map((l) => ({ cp: cpFor(l, side), san: sanOf(fen, l.moves[0]) }));
      const top = ls[0];
      if (ls.length < 2 || !top || top.cp == null || Math.abs(top.cp) >= 5000 || !top.san) return false;
      const topCp = top.cp; const topSan = top.san;
      for (const y of ls.slice(1)) {
        const t = tempoOf(fen, y.san);
        if (!t || y.cp == null) continue;
        const gap = topCp - y.cp;
        if (gap >= (who === 'mover' ? 25 : 75)) {
          out.push({ kind: 'tempo-not-best', who, mine: side === i.student, tempo: y.san as string, how: t.how, target: t.target, best: topSan, gapCp: gap });
          return true;
        }
      }
      return false;
    };
    if (!before.inCheck() && !isBest) tryLines(i.fenBefore, i.before, mover, 'mover');
    if (!after.inCheck()) tryLines(fenAfter, i.after, them, 'reply');
  }

  // ANSWERING A CHECK (his "blocking first sets off a cascade", "which concrete
  // signals make a king move right", "name the threat, then ask if you can
  // cover the square"): every answer to a check, weighed.
  {
    const answerKind = (m: Move): CheckAnswer => (m.piece === 'k' ? 'king' : m.captured ? 'capture' : 'block');
    const weigh = (fen: string, lines: readonly AnalysisLine[], side: Color): { hold: string[]; bad: { san: string; gapCp: number; how: CheckAnswer } | null } | null => {
      const ls = lines.map((l) => { const p = playUci(fen, l.moves[0]); return { cp: cpFor(l, side), m: p?.m ?? null }; }).filter((y) => y.m && y.cp != null) as Array<{ cp: number; m: Move }>;
      if (ls.length < 2 || Math.abs(ls[0].cp) >= 5000) return null;
      const hold = ls.filter((y) => ls[0].cp - y.cp <= 30).map((y) => y.m.san);
      const b = ls.find((y) => ls[0].cp - y.cp >= 100 && answerKind(y.m) === 'block');
      return { hold, bad: b ? { san: b.m.san, gapCp: ls[0].cp - b.cp, how: 'block' } : null };
    };
    if (after.inCheck()) {
      const king = kingSquare(after, them) ?? '';
      const blocks = after.moves({ verbose: true }).filter((m) => m.piece !== 'k' && !m.captured && between(mv.to, king).includes(m.to)).map((m) => m.san);
      // Two habits, said side by side (DqBi8Zt412s#151, …Qd4+ with Bd2 a
      // losing block): name the threat and ask about the square in between,
      // whenever a block exists; and, where the read shows a block that
      // loses, weigh every answer. The second never crowds out the first.
      // A block onto an attacked square that its own side guards: the
      // square looks unsafe, and the guard makes it a block that holds.
      const onGuard = ((): { san: string; square: string; guard: string; guardOn: string } | undefined => {
        for (const m of after.moves({ verbose: true })) {
          if (m.piece === 'k' || m.captured || !between(mv.to, king).includes(m.to)) continue;
          const b2 = new Chess(after.fen()); b2.move(m.san);
          if (b2.attackers(m.to as Square, mover).length === 0) continue;
          const g = b2.attackers(m.to as Square, them)[0];
          const gp = g ? b2.get(g) : null;
          if (gp) return { san: m.san, square: m.to, guard: gp.type, guardOn: g };
        }
        return undefined;
      })();
      if (blocks.length > 0) out.push({ kind: 'check-answer', checkedMine: them === i.student, given: true, king, hold: [], bad: null, played: null, blocks, ...(onGuard ? { onGuard } : {}) });
      if (i.after.length >= 2) {
        const w = weigh(fenAfter, i.after, them);
        if (w && w.bad) out.push({ kind: 'check-answer', checkedMine: them === i.student, given: true, king, hold: w.hold, bad: w.bad, played: null, blocks });
      }
    }
    if (before.inCheck() && i.before.length >= 2) {
      const w = weigh(i.fenBefore, i.before, mover);
      if (w && w.bad && w.hold.includes(mv.san)) out.push({ kind: 'check-answer', checkedMine: mine, given: false, king: kingSquare(before, mover) ?? '', hold: w.hold, bad: w.bad, played: mv.san, blocks: [] });
    }
  }

  // DON'T BLOCK YOUR OWN PIECES (his "avoid blocking your pieces like that"):
  // the move takes the last square from a bishop still at home.
  {
    const probeB = boardOf(asIfToMove(i.fenBefore, mover)); const probeA = boardOf(asIfToMove(fenAfter, mover));
    for (const sq of HOME[`${mover}b`]) {
      const p = before.get(sq as Square);
      if (!probeB || !probeA || p?.type !== 'b' || p.color !== mover || after.get(sq as Square)?.type !== 'b') continue;
      const nb = probeB.moves({ verbose: true }).filter((m) => m.from === sq).length;
      const na = probeA.moves({ verbose: true }).filter((m) => m.from === sq).length;
      const touches = Math.abs(mv.to.charCodeAt(0) - sq.charCodeAt(0)) === 1 && Math.abs(Number(mv.to[1]) - Number(sq[1])) === 1;
      if (nb >= 1 && na === 0 && touches) out.push({ kind: 'blocks-own-piece', mine, piece: 'b', shut: sq, by: mv.to });
    }
  }

  // THERE AND BACK (mirror -FRuDd_oXz4 #49, "White has in effect gained a
  // tempo"): the piece just played returns to the square it left on its
  // side's previous move, neither move a capture, and the other side's move
  // in between was not itself a step back to where its piece came from. Two
  // moves spent for nothing: the move in between came for free.
  if (i.history.length >= 2 && mv.piece !== 'p' && mv.piece !== 'k' && !mv.captured) {
    try {
      const h = new Chess();
      const played: Array<{ from: string; to: string; piece: string; captured?: string; san: string }> = [];
      for (const sanH of i.history) { const x = h.move(sanH); played.push({ from: x.from, to: x.to, piece: x.piece, captured: x.captured, san: x.san }); }
      const prevOwn = played[played.length - 2];
      const between = played[played.length - 1];
      const earlier = played[played.length - 3];
      const backToo = !!earlier && earlier.piece === between.piece && earlier.to === between.from && earlier.from === between.to;
      if (prevOwn && prevOwn.piece === mv.piece && prevOwn.to === mv.from && prevOwn.from === mv.to && !prevOwn.captured && !between.captured && !backToo) {
        out.push({ kind: 'there-and-back', moverMine: mine, piece: mv.piece, home: mv.to, away: mv.from, free: `${mover === 'w' ? '…' : ''}${between.san}` });
      }
    } catch { /* a history that does not replay from the start: no read */ }
  }

  // CAREFUL FOR A MOVE (his "Black has to be tactically careful for one
  // move"): the move hits a unit that can be won, and only some answers hold.
  if (!after.inCheck() && i.after.length >= 3) {
    const was = new Set(hitBy(i.fenBefore, mv.from, them).map((u) => u.square));
    const target = hitBy(fenAfter, mv.to, them).find((u) => !was.has(u.square) && legalSeeGainFor(fenAfter, u.square as Square, mover) > 0);
    if (target) {
      const ls = i.after.map((l) => ({ cp: cpFor(l, them), san: sanOf(fenAfter, l.moves[0]) })).filter((y) => y.cp != null && y.san) as Array<{ cp: number; san: string }>;
      if (ls.length >= 3 && Math.abs(ls[0].cp) < 5000) {
        const hold = ls.filter((y) => ls[0].cp - y.cp <= 30).map((y) => y.san);
        const bad = ls.find((y) => ls[0].cp - y.cp >= 75);
        // HIT BACK, DON'T RUN (bc8, OE2pJpVVzYw#54: after …d5 hits the
        // bishop on c4, taking on f6 is right, not saving the bishop): the
        // engine's best leaves the hit unit where it stands and itself
        // captures or attacks a piece of theirs, and every move of the hit
        // unit is at least a pawn and a half worse. A target move outside the
        // engine's listed lines scores no better than the last line, so the
        // gap is then a lower bound.
        let run: { gapCp: number; exact: boolean } | null = null;
        const bestUci = i.after[0]?.moves[0] ?? '';
        if (bad && hold.length >= 1 && target.piece !== 'p' && bestUci.slice(0, 2) !== target.square) {
          const bp = boardOf(fenAfter);
          const bm = bp ? (() => { try { return bp.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }); } catch { return null; } })() : null;
          const hitsBack = !!bm && (!!bm.captured || hitBy(bp!.fen(), bm.to, mover).some((u) => u.piece !== 'p'));
          const runs = i.after.filter((l) => l.moves[0]?.slice(0, 2) === target.square).map((l) => cpFor(l, them)).filter((c): c is number => c != null);
          const last = cpFor(i.after[i.after.length - 1], them);
          const runCp = runs.length ? Math.max(...runs) : last;
          const legalRun = (boardOf(fenAfter)?.moves({ square: target.square as Square, verbose: true }) ?? []).length > 0;
          if (hitsBack && legalRun && runCp != null && ls[0].cp - runCp >= 150) run = { gapCp: ls[0].cp - runCp, exact: runs.length > 0 };
        }
        // NOT ONLY BACK (mirror -FRuDd_oXz4 #241): among the answers that
        // hold, the hit unit has one that goes back and one that goes forward.
        let forward: string | undefined;
        {
          const rel = (sq: string): number => (them === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
          const own = i.after.filter((l) => { const cp = cpFor(l, them); return cp != null && ls[0].cp - cp <= 30 && l.moves[0]?.slice(0, 2) === target.square; });
          const fwd = own.find((l) => rel(l.moves[0].slice(2, 4)) > rel(target.square));
          const back = own.find((l) => rel(l.moves[0].slice(2, 4)) < rel(target.square));
          if (fwd && back) forward = sanOf(fenAfter, fwd.moves[0]) ?? undefined;
        }
        if (bad && hold.length >= 1) out.push({ kind: 'careful-reply', replierMine: them === i.student, target, hold, bad: bad.san, gapCp: ls[0].cp - bad.cp, run, ...(forward ? { forward } : {}) });
      }
    }
  }

  // PICK THE CASTLING SIDE (his "build the intuition to pick a side in
  // seconds"): after the move, the side to move still has both castling
  // rights, and the engine's best clears one wing.
  {
    const rights = fenAfter.split(' ')[2] ?? '-';
    const [kr, qr] = them === 'w' ? ['K', 'Q'] : ['k', 'q'];
    const home = them === 'w' ? 'e1' : 'e8';
    const b0 = playUci(fenAfter, i.after[0]?.moves[0]);
    if (fullmoveNo >= 6 && rights.includes(kr) && rights.includes(qr) && kingSquare(after, them) === home && b0 && b0.m.piece !== 'k') {
      const back = home[1];
      const wing = ['f', 'g'].includes(b0.m.from[0]) && b0.m.from[1] === back ? 'kingside' : ['b', 'c', 'd'].includes(b0.m.from[0]) && b0.m.from[1] === back ? 'queenside' : null;
      const ok = kingSquare(after, mover);
      const theirs = ok && castled(after, mover) ? (ok[0] >= 'f' ? 'kingside' : 'queenside') : null;
      if (wing) out.push({ kind: 'castle-pick', pickerMine: them === i.student, king: home, best: b0.m.san, wing, theirs });
    }
  }

  // KNOW HOW THE GAME WILL BE WON (his "ask what your objective is"): the
  // student is winning, plays the engine's best quiet move, and it aims at
  // units of theirs.
  if (mine && isBest && !mv.captured && fullmoveNo >= 12 && mv.piece !== 'p') {
    const sCp = cpFor(i.after[0], i.student);
    if (sCp != null && sCp >= WON_CP && sCp < 5000) {
      const targets = hitBy(fenAfter, mv.to, them);
      if (targets.length > 0) out.push({ kind: 'win-objective', seat: 'student', cp: sCp, piece: mv.piece, to: mv.to, targets });
    }
  }
  return out;
}

/** The squares a round-4 habit points at (null: not a round-4 kind). */
export function habitRoundFourSquares(m: HabitMoment): string[] | null {
  switch (m.kind) {
    case 'attacked-not-threat': return m.hits.flatMap((h) => [h.unit.square, ...h.by.map((u) => u.square), ...h.guards.map((u) => u.square)]);
    case 'undefended': return [m.target.square, ...(m.via ? [m.via.square] : []), ...(m.slider ? [m.slider.square] : []), ...(m.homeBishop ? [m.homeBishop] : [])];
    case 'threat-ignored': return [m.unit.square, m.by.square, ...(m.counter ? [m.counter.square] : [])];
    case 'pawn-storm-calm': return [m.pawn, m.king];
    case 'left-loose': return [m.unit.square, m.by.square];
    case 'hurry-shield': return [m.shield.square, m.by.square, m.behind.square];
    case 'attacker-traded': return [m.from, m.aim, m.king];
    case 'missed-lift': return [m.from, m.via, m.to, m.king];
    case 'liquidation': case 'blocking-square-taken': return [m.square];
    case 'pawn-for-initiative': return [m.king];
    case 'punish-many': return [];
    case 'push-fails-mate': return [m.hits.square, m.took.square, m.mateOn];
    case 'colour-gone': return [m.pawn, ...m.holes];
    case 'development-done': return m.brk ? [m.brk.square, m.brk.hits] : [];
    case 'break-too-soon': return [m.target];
    case 'grab-lets-attack': return [m.pawn];
    case 'escape-squares': return [m.to, ...m.bad];
    case 'retreat-or-trade': return [m.from, m.pawn];
    case 'knight-not-rim': return [m.to, m.rim, m.usual];
    case 'square-first': return [m.square, m.knight];
    case 'pawn-runs': return [m.pawn, m.promo, m.king, ...m.clear.map((u) => u.square)];
    case 'threat-after-check': return [m.unit.square, m.by.square];
    case 'calm-threat': return [m.to, m.aim, m.king];
    case 'queen-hunted': return [m.queen, m.by.square, ...m.safe];
    case 'push-drawback': return [...m.holes, ...m.eyed.map((e) => e.by.square)];
    case 'tempo-not-best': return m.target ? [m.target.square] : [];
    case 'check-answer': return [m.king];
    case 'blocks-own-piece': return [m.shut, m.by];
    case 'there-and-back': return [m.home, m.away];
    case 'careful-reply': return [m.target.square];
    case 'castle-pick': return [m.king];
    case 'win-objective': return [m.to, ...m.targets.map((u) => u.square)];
    case 'question-automatic': case 'autopilot': case 'convert-pawns': return [];
    case 'practical-stop': return m.squares;
    case 'prophylaxis-thread': return m.squares;
    case 'opening-recap': return [];
    default: return null;
  }
}

/** THE STAKES OF A LOADED BOARD: the mover has two captures or more and
 *  every one of the equal moves is quiet — each capture on offer is worse
 *  than the quiet moves, so the long think is working out why (a forcing
 *  consequence, not just captures on the board: 409 of 3,702 bench boards on
 *  captures alone, see b1FireRates). */
/** "Only one move holds" from this gap to the next best (with the move that holds quiet). */
const ONLY_GAP_CP = 60;

/** Won on the engine: three pawns or more for the side to move. */
const WON_CP = 300;
