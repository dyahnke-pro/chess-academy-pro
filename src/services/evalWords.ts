// EVAL WORDS — how good a move is and how much the choice mattered, in a
// player's words, priced off the engine's own reads (G0: the engine decides,
// this module only reads its numbers; teachingSentence writes the sentence).
//
// Three reads, all DATA:
//   - `moveVerdictOf`: the move's grade (clearly best, a sound grab, the
//     simplest way to stay winning, a small inaccuracy, a mistake, a blunder)
//     from what it costs against the board's best line, with what the move
//     itself is (a retreat, a second move of a piece, a developing move, a
//     capture) when that is the point worth saying;
//   - `standingOf`: who stands better on a board, by the one band ladder
//     (`evalBand`), with the material count when the count is the reason and
//     the endgame named when the queens are gone;
//   - `decisionWeightOf`: whether the choice mattered — several moves inside
//     the same expected score ("any of these"), read for a move already played
//     or for the move in front of the side to move.
// Pure: chess.js only.
import { Chess, type Square } from 'chess.js';
import { evalBand, type EvalBand } from './evalBand';
import { expectedScore, seatCp } from './winChance';
import { materialBalance } from './pieceValues';

export interface EvalLine { evaluation: number; mate: number | null; moves: readonly string[] }
type Side = 'w' | 'b';

/** Two moves are "about equally good" when their expected scores sit closer
 *  than this — under half a pawn in a level game, more when one side is
 *  winning (the win is the same win whichever way it is kept). The SAME bar
 *  as an inaccuracy, so "clearly the best" and "any of these" can never both
 *  be said of one board. */
export const SAME_CHOICE_ES = 0.04;
/** A won (or lost) board: past this, a cost that keeps the band is not an
 *  error the player needs to hear. */
const DECIDED_CP = 300;
/** Below this move number the opening's book owns the choice. */
const FIRST_FREE_MOVE = 6;
/** What a move gives away, in expected score (a draw is 0.5): the bars sit
 *  where the centipawn bars sit on a level board (half a pawn, a pawn, two
 *  pawns), and stretch as the game is decided. */
export const INACCURACY_ES = 0.04;
export const MISTAKE_ES = 0.09;
export const BLUNDER_ES = 0.18;
/** The main mistake so far is said only with this many earlier moves of the
 *  side to compare against. */
const MAIN_PRIOR_MOVES = 3;
/** A lost game lost faster: what the best move would have held, in cp. */
const HASTENS_CP = 200;
/** A practical move is worth naming only when the engine's preference is
 *  worth this much (smaller is the same move to a player). */
const PRACTICAL_FLOOR_CP = 30;
const signedBandOf = (cp: number): string => `${evalBand(cp)}:${cp > 0 ? '+' : cp < 0 ? '-' : '0'}`.replace(/^level:.*/, 'level');
/** A win kept: past this the game stays clearly won. */
const KEPT_WIN_CP = 250;

const sideOf = (fen: string): Side => (fen.split(' ')[1] === 'b' ? 'b' : 'w');
const uciOfMove = (m: { from: string; to: string; promotion?: string }): string => `${m.from}${m.to}${m.promotion ?? ''}`;
function sanAt(fen: string, uci: string | undefined): string | null {
  if (!uci || uci.length < 4) return null;
  try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch { return null; }
}

// ───────────────────────── standing ─────────────────────────

export interface Standing {
  /** White-POV centipawns (mate folded to ±MATE_CP by `seatCp`). */
  cp: number;
  band: EvalBand;
  /** The side the band favours, null on a level board. */
  favours: Side | null;
  /** Material, in pawns, for the side the band favours (0 when level or the
   *  count disagrees with the engine — then the count is not the reason). */
  materialEdge: number;
  /** The queens are gone: the board is an endgame. */
  endgame: boolean;
  /** A forced mate is on the board for `favours`. */
  mate: boolean;
}

export function standingOf(fen: string, lines: readonly EvalLine[]): Standing | null {
  const top = lines[0];
  if (!top) return null;
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const cp = seatCp(top, 'w');
  const band = evalBand(cp);
  const favours: Side | null = band === 'level' ? null : cp > 0 ? 'w' : 'b';
  const bal = materialBalance(fen);
  const edge = favours ? (favours === 'w' ? bal : -bal) : 0;
  const queens = board.board().flat().filter((c) => c?.type === 'q').length;
  // The count is the reason only when it carries most of the engine's number
  // (a pawn up at +7 is winning for another reason).
  const explains = edge > 0 && edge >= Math.abs(cp) / 100 - 1.5;
  return { cp, band, favours, materialEdge: explains ? edge : 0, endgame: queens === 0, mate: top.mate != null };
}

// ───────────────────────── decision weight ─────────────────────────

export interface DecisionWeight {
  /** The moves (SAN) that are about equally good, best first. */
  moves: string[];
  /** The move played from this board, when the read is about a move already
   *  made — always one of `moves`. Null: the read is about the next move. */
  played: string | null;
  /** The side that chooses. */
  mover: Side;
}

/** Several moves inside one expected score (`SAME_CHOICE_ES`) of the best.
 *  `playedCp` is the played move's own value (mover POV) when it is not one of
 *  `lines`. `played` (SAN) reads it for a move already made: it speaks only when that
 *  move is one of them — otherwise the choice DID matter and the move's own
 *  grade says so. */
export function decisionWeightOf(fen: string, lines: readonly EvalLine[], played: string | null, playedCp: number | null = null): DecisionWeight | null {
  if (lines.length < 2) return null;
  if (Number(fen.split(' ')[5] ?? 1) < FIRST_FREE_MOVE) return null;
  const mover = sideOf(fen);
  const es = (l: EvalLine): number => expectedScore(seatCp(l, mover));
  const best = es(lines[0]);
  // A board with a forced mate in hand is never "any move".
  if (lines[0].mate != null) return null;
  const close = lines.filter((l) => best - es(l) < SAME_CHOICE_ES);
  if (close.length < 2) return null;
  const sans = close.map((l) => sanAt(fen, l.moves[0])).filter((s): s is string => !!s);
  if (sans.length < 2) return null;
  if (played === null) return { moves: sans, played: null, mover };
  const clean = (s: string): string => s.replace(/[+#!?]/g, '');
  if (sans.some((s) => clean(s) === clean(played))) return { moves: sans, played, mover };
  // The played move outside the read's top lines: its own read after the
  // move (mover POV) says whether it was one of the equal moves too.
  if (playedCp === null || best - expectedScore(playedCp) >= SAME_CHOICE_ES) return null;
  return { moves: [...sans, played], played, mover };
}

// ───────────────────────── the move's verdict ─────────────────────────

export type MoveGrade =
  | 'clear-best' // the best move, by a margin over the next
  | 'good'       // the best or within a hair, said only for what the move is
  | 'simplest'   // not the best, a capture that keeps a won game won
  | 'better-recapture' // a capture that holds, but the other capture on that square was a touch better
  | 'inaccuracy' | 'mistake' | 'blunder'
  // A good practical move: it keeps the same band, but the engine prefers
  // another by more than a hair (his practical idea AND the engine's
  // preference, said together — David's rule).
  | 'practical'
  // A lost game made lost faster: the best move would have held out longer.
  | 'hastens';

export type MoveNature = 'retreat' | 'again' | 'develop' | 'grab' | null;

export interface MoveVerdict {
  san: string;
  mover: Side;
  grade: MoveGrade;
  /** What the move cost against the best line, mover POV centipawns (≥ 0). */
  costCp: number;
  /** The best move (SAN) when the played move was not it. */
  bestSan: string | null;
  /** clear-best: the next best move and how much it gives up. */
  runnerUp: { san: string; gapCp: number } | null;
  /** What the move is, when that is the point worth saying with a good grade. */
  nature: MoveNature;
  /** The square both recaptures take on (better-recapture). */
  square: string | null;
  /** The mover's standing after the move, by the band ladder. */
  after: Standing | null;
  /** The biggest swing among this side's moves in the game so far (a
   *  RELATIVE claim, read off `priorCostsCp`): the main mistake so far. */
  main: boolean;
  /** WHERE THE GAME TURNED (an engine-true reading of "the decisive mistake"):
   *  a graded error that took a board that was level or better for the mover
   *  and left it clearly worse or lost. `before` is the best line's band for
   *  the mover, `now` the band the move left (both mover POV). */
  turning: { before: 'level' | 'better'; now: EvalBand } | null;
}

const MINOR_HOME: Record<Side, readonly string[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

/** Is the piece on `sq` attacked by a pawn of the other side on `fen`? */
function kickedByPawn(fen: string, sq: string, color: Side): boolean {
  const file = sq.charCodeAt(0); const rank = Number(sq[1]);
  const dir = color === 'w' ? 1 : -1; // an enemy pawn attacking it stands one rank ahead of it
  let b: Chess;
  try { b = new Chess(fen); } catch { return false; }
  return [-1, 1].some((d) => {
    const f = String.fromCharCode(file + d); const r = rank + dir;
    if (f < 'a' || f > 'h' || r < 1 || r > 8) return false;
    const p = b.get(`${f}${r}` as never);
    return !!p && p.type === 'p' && p.color !== color;
  });
}

function natureOf(fen: string, m: { from: string; to: string; piece: string; color: Side; captured?: string }): MoveNature {
  if (m.captured) return m.captured === 'p' ? 'grab' : null;
  if (m.piece === 'p' || m.piece === 'k') return null;
  // A piece a pawn kicked, moved again: the second move of it costs nothing
  // here (his "you can afford to move the same piece twice").
  if ((m.piece === 'n' || m.piece === 'b') && kickedByPawn(fen, m.from, m.color)) return 'again';
  const back = (r: string): number => (m.color === 'w' ? Number(r) : 9 - Number(r));
  if (back(m.to[1]) < back(m.from[1])) return 'retreat';
  if ((m.piece === 'n' || m.piece === 'b') && MINOR_HOME[m.color].includes(m.from)) return 'develop';
  return null;
}

/**
 * The verdict on `san` played at `fenBefore`. `before` is the board's own read
 * (best first, MultiPV), `after` the read of the board the move made. Null
 * when there is nothing a player would say about the move's worth: a plain
 * good move, a lost game made no more lost, or reads too thin to price it.
 */
/** The mover's earlier moves in this game cost so much (mover POV cp, each
 *  ≥ 0) — null where the surface does not know the game's costs (a lesson). */
export function moveVerdictOf(fenBefore: string, san: string, before: readonly EvalLine[], after: readonly EvalLine[], priorCostsCp: readonly number[] | null = null): MoveVerdict | null {
  const top = before[0];
  if (!top) return null;
  let move: ReturnType<Chess['move']>; let fenAfter: string;
  try { const c = new Chess(fenBefore); move = c.move(san); fenAfter = c.fen(); } catch { return null; }
  const mover = move.color as Side;
  const uci = uciOfMove(move);
  const own = before.find((l) => l.moves[0] === uci);
  const playedCp = own ? seatCp(own, mover) : after[0] ? seatCp(after[0], mover) : null;
  if (playedCp === null) return null;
  const bestCp = seatCp(top, mover);
  const isBest = top.moves[0] === uci;
  const cost = isBest ? 0 : Math.max(0, bestCp - playedCp);
  const bestSan = isBest ? null : sanAt(fenBefore, top.moves[0]);
  const standAfter = standingOf(fenAfter, after.length ? after : own ? [{ ...own, moves: own.moves.slice(1) }] : []);
  // THE MAIN MISTAKE SO FAR is relative: this move cost more than every
  // earlier move of the same side (at least three of them to compare with).
  const main = !!priorCostsCp && priorCostsCp.length >= MAIN_PRIOR_MOVES && cost > Math.max(...priorCostsCp);
  const turned = !isBest && bestCp > -50 && playedCp <= -150 ? { before: bestCp >= 50 ? 'better' as const : 'level' as const, now: evalBand(playedCp) } : null;
  const base = { san: move.san, mover, costCp: Math.round(cost), bestSan, after: standAfter, square: null as string | null, runnerUp: null as MoveVerdict['runnerUp'], main, turning: null as MoveVerdict['turning'] };

  // PRICED IN WINNING CHANCES, NOT CENTIPAWNS: a pawn and a quarter thrown
  // away at +4 still leaves the game won, the same pawn at 0 decides it.
  const drop = expectedScore(bestCp) - expectedScore(playedCp);
  // A lost game stays lost: a grade is news only when the move lost it much
  // faster (a mate on the board, or two pawns more) than the best would have.
  if (bestCp <= -DECIDED_CP && playedCp <= -DECIDED_CP) {
    return cost >= HASTENS_CP && bestSan ? { ...base, grade: 'hastens', nature: null } : null;
  }
  // A won game kept clearly won: a capture that does it is the simplest way;
  // nothing else short of a real mistake is news.
  if (bestCp >= DECIDED_CP && playedCp >= KEPT_WIN_CP && drop < MISTAKE_ES) {
    if (!isBest && move.captured && cost >= 15) return { ...base, grade: 'simplest', nature: null };
    return null;
  }
  if (drop >= BLUNDER_ES) return { ...base, grade: 'blunder', nature: null, turning: turned };
  if (drop >= MISTAKE_ES) return { ...base, grade: 'mistake', nature: null, turning: turned };
  // HIS PRACTICAL MOVE, THE ENGINE'S PREFERENCE (David's rule): a move that
  // keeps the same band but is not one of the equal moves is a good practical
  // choice — said together with the engine's move. Only a move that changes
  // the band is an inaccuracy.
  const sameBand = signedBandOf(bestCp) === signedBandOf(playedCp);
  if (drop >= INACCURACY_ES && !sameBand) return { ...base, grade: 'inaccuracy', nature: null, turning: turned };
  if (!isBest && bestSan && sameBand && drop >= SAME_CHOICE_ES && cost >= PRACTICAL_FLOOR_CP) return { ...base, grade: 'practical', nature: null };

  // A capture that holds, beside the other capture on the same square that
  // was a touch better (his "in hindsight the other recapture").
  if (!isBest && move.captured && cost >= 15) {
    let bestMove: ReturnType<Chess['move']> | null = null;
    try { bestMove = new Chess(fenBefore).move({ from: top.moves[0].slice(0, 2), to: top.moves[0].slice(2, 4), promotion: top.moves[0][4] }); } catch { bestMove = null; }
    if (bestMove?.captured && bestMove.to === move.to) return { ...base, grade: 'better-recapture', nature: null, square: move.to };
  }

  // The best by a margin: the next best gives up at least an inaccuracy.
  if (isBest && before.length >= 2) {
    const next = before[1];
    const gap = bestCp - seatCp(next, mover);
    const nextSan = sanAt(fenBefore, next.moves[0]);
    if (expectedScore(bestCp) - expectedScore(seatCp(next, mover)) >= INACCURACY_ES && nextSan) return { ...base, grade: 'clear-best', nature: natureOf(fenBefore, move as never), runnerUp: { san: nextSan, gapCp: Math.round(gap) } };
  }
  // A good move speaks only for what it is — the retreat that is still good,
  // the second move of a piece that costs nothing, the developing move that is
  // the best, the pawn grab that holds.
  const nature = cost <= 15 ? natureOf(fenBefore, move as never) : null;
  if (!nature) return null;
  return { ...base, grade: 'good', nature };
}

// ───────────────────────── develop before grabbing ─────────────────────────

/** The opening's choice is read this far. */
const DEVELOP_LAST_MOVE = 20;

export interface DevelopOverGrab {
  /** The move played is the developing move, or the grab. */
  played: 'develop' | 'grab';
  /** The developing move (minor off its home square, or castling) and the
   *  pawn capture, SAN. */
  developSan: string;
  grabSan: string;
  /** What the grab gives up against the developing move, cp (mover POV). */
  costCp: number;
  mover: Side;
}

const isDeveloping = (m: { piece: string; from: string; captured?: string; flags: string; color: Side }): boolean =>
  /[kq]/.test(m.flags) || (!m.captured && (m.piece === 'n' || m.piece === 'b') && MINOR_HOME[m.color].includes(m.from));

/**
 * DEVELOPMENT BEFORE THE PAWN (his "prioritize development over grabbing
 * pawns", "White gives up d4 and keeps developing", "simply d5, developing,
 * is more important"): in the opening, with a minor still at home or the king
 * still to castle, the engine's read of the board puts a developing move a
 * clear inaccuracy ahead of a pawn capture on offer. Read for the move played:
 * the developing move, within the same choice as the best, with the grab left
 * on the board; or the grab, an inaccuracy or worse, where the best move
 * develops.
 */
export function developOverGrab(fenBefore: string, san: string, before: readonly EvalLine[]): DevelopOverGrab | null {
  if (before.length < 2 || before[0].mate != null) return null;
  if (Number(fenBefore.split(' ')[5] ?? 1) > DEVELOP_LAST_MOVE) return null;
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  const mover = c.turn() as Side;
  const home = c.board().flat().some((x) => !!x && x.color === mover && (x.type === 'n' || x.type === 'b') && MINOR_HOME[mover].includes(x.square));
  if (!home && !c.getCastlingRights(mover).k && !c.getCastlingRights(mover).q) return null;
  let played: ReturnType<Chess['move']>;
  try { played = new Chess(fenBefore).move(san); } catch { return null; }
  const es = (l: EvalLine): number => expectedScore(seatCp(l, mover));
  const moveOf = (l: EvalLine): ReturnType<Chess['move']> | null => {
    try { return new Chess(fenBefore).move({ from: l.moves[0].slice(0, 2), to: l.moves[0].slice(2, 4), promotion: l.moves[0][4] }); } catch { return null; }
  };
  const best = es(before[0]);
  const own = before.find((l) => l.moves[0] === uciOfMove(played));
  if (!own) return null;
  const isGrab = (m: ReturnType<Chess['move']>): boolean => m.captured === 'p';
  if (isDeveloping(played as never) && best - es(own) < SAME_CHOICE_ES) {
    for (const l of before) {
      const m = moveOf(l);
      // The grab is an inaccuracy against the board's best, and clearly
      // worse than the developing move played.
      if (!m || !isGrab(m) || best - es(l) < INACCURACY_ES || seatCp(own, mover) - seatCp(l, mover) < 25) continue;
      return { played: 'develop', developSan: played.san, grabSan: m.san, costCp: Math.round(seatCp(own, mover) - seatCp(l, mover)), mover };
    }
    return null;
  }
  if (isGrab(played) && best - es(own) >= INACCURACY_ES) {
    const m = moveOf(before[0]);
    if (!m || !isDeveloping(m as never)) return null;
    return { played: 'grab', developSan: m.san, grabSan: played.san, costCp: Math.round(seatCp(before[0], mover) - seatCp(own, mover)), mover };
  }
  return null;
}

// ───────────────────────── what the line comes to ─────────────────────────

/** A line is read this far for its material end. */
const COMES_TO_PLIES = 12;

/** The material, per kind, from White's side: queens, rooks, minor pieces
 *  (a bishop and a knight are one kind here), pawns. */
function kindsOf(c: Chess): [number, number, number, number] {
  const d: [number, number, number, number] = [0, 0, 0, 0];
  for (const row of c.board()) for (const x of row) {
    if (!x || x.type === 'k') continue;
    const i = x.type === 'q' ? 0 : x.type === 'r' ? 1 : x.type === 'p' ? 3 : 2;
    d[i] += x.color === 'w' ? 1 : -1;
  }
  return d;
}
const pointsOf = (d: readonly number[]): number => d[0] * 9 + d[1] * 5 + d[2] * 3 + d[3];

/** The engine's line takes a PIECE (not a pawn) in its next moves: the trade
 *  is still running through a zwischenzug ("Nge5, …Nd5, then Rxd1"), so two
 *  quiet plies do not settle it. `c` is left as it was. */
function pieceTakenNext(c: Chess, next: readonly string[]): boolean {
  const probe = new Chess(c.fen());
  for (const u of next) {
    let m;
    try { m = probe.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
    if (m.captured && m.captured !== 'p') return true;
  }
  return false;
}

export interface LineComesTo {
  /** The line, SAN, up to its last capture (where the material settles). */
  sans: string[];
  /** The side to move on the board the line starts on. */
  first: Side;
  /** White-POV points now and where the line settles. */
  edgeNow: number;
  edgeEnd: number;
  /** The board where the material settles. */
  fenEnd: string;
}

/**
 * WHAT A LINE COMES TO (his "turned the edge into a whole extra knight", "Black
 * must give the queen for two pieces", "an extra piece"): the engine's best
 * line from this board played to where its captures stop (two quiet plies, no
 * check, after the last capture), and the material it leaves. Said only when
 * the line is a trade sequence (two captures or more, settling past its first
 * move) that changes who is ahead or by how much in kind (level, pawns, a
 * piece's worth), from a board not already a rook's worth apart, and when the engine's own number agrees with that count (a piece up at
 * +0.1 is not what the line comes to). `lastTo`: the square the move that made
 * this board landed on — a line opening with the take-back there is the trade
 * still in progress, not a line of its own.
 *
 * NOT futures' claim: `lineStory` names a TRY's terminal outcome (perpetual,
 * promotion, mate, stalemate, bare draw) and `standingRefutations` /
 * `changeReason` say why a tempting try loses to the best move. Neither reads
 * the BEST line's own settled material balance from the board it starts on.
 */
export function lineComesTo(fen: string, top: EvalLine | undefined, lastTo: string | null): LineComesTo | null {
  if (!top || top.mate != null || top.moves.length < 3) return null;
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const first = sideOf(fen);
  const now = kindsOf(c);
  const sans: string[] = [];
  let last = 0; let caps = 0; let quiet = 0; let fenEnd = fen;
  for (let i = 0; i < Math.min(top.moves.length, COMES_TO_PLIES); i += 1) {
    const u = top.moves[i];
    let m;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
    if (i === 0 && m.captured && lastTo && m.to === lastTo) return null;
    sans.push(m.san);
    if (m.captured || m.promotion) { last = i + 1; caps += 1; quiet = 0; fenEnd = c.fen(); continue; }
    if (c.inCheck()) { quiet = 0; continue; }
    quiet += 1;
    // Settled: two quiet plies AND nothing left hanging — a zwischenzug
    // ("Ne5, …Nd5, then Rxd1") keeps the trade open until the loose piece
    // is taken (his "turned the edge into a whole extra knight").
    if (quiet >= 2 && last > 0 && !pieceTakenNext(c, top.moves.slice(i + 1, i + 3))) break;
  }
  if (last < 2 || caps < 2 || quiet < 1) return null;
  const end = kindsOf(new Chess(fenEnd));
  const edgeNow = pointsOf(now);
  const edgeEnd = pointsOf(end);
  // Said when the line changes the story: who is ahead, or level / pawns /
  // a piece's worth — never a bigger lead on a board already a rook up.
  if (Math.abs(edgeNow) >= 5) return null;
  const cls = (e: number): number => Math.sign(e) * (e === 0 ? 0 : Math.abs(e) <= 2 ? 1 : 2);
  if (cls(edgeNow) === cls(edgeEnd)) return null;
  // The engine agrees the count is the story.
  const cp = top.evaluation;
  if (edgeEnd === 0 ? Math.abs(cp) >= 150 : (cp > 0) !== (edgeEnd > 0) || Math.abs(cp) < 100 * Math.min(Math.abs(edgeEnd), 3) - 150) return null;
  return { sans: sans.slice(0, last), first, edgeNow, edgeEnd, fenEnd };
}

export interface LineGoesDry {
  /** The move and the line after it, SAN, up to the last capture. */
  sans: string[];
  /** Who plays the first move (the side to move on `fenBefore`). */
  first: Side;
  fenEnd: string;
  /** Non-pawn pieces traded off in the line (both sides together). */
  piecesOff: number;
}

/** The engine's own number, white POV, under which a settled line is level. */
const DRY_CP = 30;

const piecesOf = (c: Chess): number => c.board().flat().filter((x) => x && x.type !== 'p' && x.type !== 'k').length;

/**
 * A LINE THAT GOES DRY (his "the main …Bxd2+ Nbxd2 …d5 line leads to a dry,
 * colourless position"): a capture that starts a run of trades — the move
 * itself plus the engine's best line after it — which settles (two quiet
 * plies, no piece left to take) with the material exactly as it was, at least
 * one pair of pieces off, and the engine at dead level. NOT `lineComesTo`'s
 * claim: that one is said only when the line CHANGES the material story; this
 * is the line that changes nothing but the number of pieces.
 */
/** The move and the engine's line after it, walked to where its trades
 *  settle (two quiet plies, the line's next two moves taking no piece). */
function walkTrades(fenBefore: string, san: string, after: EvalLine): { c0: Chess; sans: string[]; caps: number; fenEnd: string } | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  const c0 = new Chess(fenBefore);
  let played;
  try { played = c.move(san); } catch { return null; }
  if (!played.captured) return null;
  const sans: string[] = [played.san];
  let last = 1; let caps = 1; let quiet = 0; let fenEnd = c.fen(); let settled = false;
  for (let i = 0; i < Math.min(after.moves.length, COMES_TO_PLIES - 1); i += 1) {
    const u = after.moves[i];
    let m;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
    sans.push(m.san);
    if (m.captured || m.promotion) { last = sans.length; caps += 1; quiet = 0; fenEnd = c.fen(); continue; }
    if (c.inCheck()) { quiet = 0; continue; }
    quiet += 1;
    if (quiet >= 2 && !pieceTakenNext(c, after.moves.slice(i + 1, i + 3))) { settled = true; break; }
  }
  if (!settled) return null;
  return { c0, sans: sans.slice(0, last), caps, fenEnd };
}

export function lineGoesDry(fenBefore: string, san: string, after: EvalLine | undefined): LineGoesDry | null {
  if (!after || after.mate != null || Math.abs(after.evaluation) > DRY_CP) return null;
  const w = walkTrades(fenBefore, san, after);
  if (!w || w.caps < 3) return null;
  const end = new Chess(w.fenEnd);
  if (pointsOf(kindsOf(end)) !== pointsOf(kindsOf(w.c0))) return null;
  const piecesOff = piecesOf(w.c0) - piecesOf(end);
  if (piecesOff < 2) return null;
  // A line that hands one side the bishop pair or a file is not dry.
  if (tradeGifts(fenBefore, w.fenEnd).length > 0) return null;
  return { sans: w.sans, first: sideOf(fenBefore), fenEnd: w.fenEnd, piecesOff };
}

export type TradeGift =
  | { kind: 'bishop-pair'; side: Side }
  | { kind: 'half-open-file'; side: Side; file: string; rook: string };

/** WHAT A RUN OF TRADES HANDS OVER, read on the board before it and where it
 *  settles: the bishop pair (one side keeps two bishops on opposite colours
 *  while the other, which had two, is down to one or none), and a half-open
 *  file (a side's rook stands on a file its own pawn left in the trades,
 *  with an enemy pawn still on it). */
export function tradeGifts(fenStart: string, fenEnd: string): TradeGift[] {
  let a: Chess; let b: Chess;
  try { a = new Chess(fenStart); b = new Chess(fenEnd); } catch { return []; }
  const out: TradeGift[] = [];
  const bishops = (c: Chess, side: Side): Square[] => c.board().flat().filter((x) => x && x.type === 'b' && x.color === side).map((x) => x!.square);
  const pair = (c: Chess, side: Side): boolean => {
    const sq = bishops(c, side);
    const col = (s: string): number => (s.charCodeAt(0) - 97 + Number(s[1])) % 2;
    return sq.length >= 2 && new Set(sq.map(col)).size === 2;
  };
  for (const side of ['w', 'b'] as const) {
    const them: Side = side === 'w' ? 'b' : 'w';
    if (pair(b, side) && !pair(b, them) && pair(a, them)) out.push({ kind: 'bishop-pair', side });
  }
  const pawnOn = (c: Chess, side: Side, file: string): boolean => c.board().flat().some((x) => x && x.type === 'p' && x.color === side && x.square[0] === file);
  for (const x of b.board().flat()) {
    if (!x || x.type !== 'r') continue;
    const f = x.square[0];
    const them: Side = x.color === 'w' ? 'b' : 'w';
    if (!pawnOn(b, x.color, f) && pawnOn(b, them, f) && pawnOn(a, x.color, f)) out.push({ kind: 'half-open-file', side: x.color, file: f, rook: x.square });
  }
  return out;
}

export interface MoveTradesLeave {
  sans: string[];
  first: Side;
  edgeStart: number;
  edgeEnd: number;
  fenEnd: string;
  gifts: TradeGift[];
}

/**
 * WHAT A CAPTURE'S TRADES HAND OVER (his "Bxf7+ is popular but gives Black the
 * f-file and the bishop pair"): the move and the engine's line after it,
 * settled; material ends within a pawn of level, and the trades hand one side
 * the bishop pair or a half-open file for its rook. NOT `lineComesTo`'s claim
 * (the material where the line settles): this is what the material count does
 * not show.
 */
export function moveTradesLeave(fenBefore: string, san: string, after: EvalLine | undefined): MoveTradesLeave | null {
  if (!after || after.mate != null) return null;
  const w = walkTrades(fenBefore, san, after);
  if (!w || w.caps < 2) return null;
  const edgeEnd = pointsOf(kindsOf(new Chess(w.fenEnd)));
  if (Math.abs(edgeEnd) > 1) return null;
  const gifts = tradeGifts(fenBefore, w.fenEnd);
  if (gifts.length === 0) return null;
  return { sans: w.sans, first: sideOf(fenBefore), edgeStart: pointsOf(kindsOf(w.c0)), edgeEnd, fenEnd: w.fenEnd, gifts };
}

export interface RecaptureChoice {
  square: string;
  mover: Side;
  pawnSan: string;
  pieceSan: string;
  /** The file the pawn leaves with no pawn of the mover's on it. */
  opensFile: string | null;
  /** The file where the pawn recapture leaves two pawns of the mover's. */
  doubledFile: string | null;
  /** The opened file runs past the mover's own king (its file or the next). */
  nearKing: boolean;
}

/** Two recaptures within this much of each other are a choice, not a mistake. */
const RECAPTURE_CHOICE_CP = 50;

/**
 * THE RECAPTURE IS A REAL DECISION (his "the recapture is a real decision, not
 * automatic", 475 …Bxf3: Rxf3 or gxf3): the move played takes back on a square
 * where the engine rates another recapture on the same square about as good,
 * one with a pawn and one with a piece, and the pawn one changes the
 * structure — it doubles the mover's pawns or leaves a file with no pawn of
 * theirs. Data: which recapture does what.
 */
export function recaptureChoice(fenBefore: string, san: string, before: readonly EvalLine[]): RecaptureChoice | null {
  let c: Chess; let move;
  try { c = new Chess(fenBefore); move = c.move(san); } catch { return null; }
  if (!move.captured) return null;
  const mover = move.color as Side;
  const uci = uciOfMove(move);
  const own = before.find((l) => l.moves[0] === uci);
  if (!own) return null;
  const legal = new Chess(fenBefore).moves({ verbose: true });
  const other = before.map((l) => ({ l, m: legal.find((x) => uciOfMove(x) === l.moves[0]) }))
    .find(({ l, m }) => m && m.to === move.to && m.captured && uciOfMove(m) !== uci && (m.piece === 'p') !== (move.piece === 'p') && Math.abs(seatCp(l, mover) - seatCp(own, mover)) <= RECAPTURE_CHOICE_CP);
  if (!other || !other.m) return null;
  const pawnMove = move.piece === 'p' ? move : other.m;
  const pieceMove = move.piece === 'p' ? other.m : move;
  const b = new Chess(fenBefore); b.move(pawnMove.san);
  const pawnsOn = (f: string): number => b.board().flat().filter((x) => x && x.type === 'p' && x.color === mover && x.square[0] === f).length;
  const opensFile = pawnsOn(pawnMove.from[0]) === 0 ? pawnMove.from[0] : null;
  const doubledFile = pawnsOn(pawnMove.to[0]) >= 2 ? pawnMove.to[0] : null;
  if (!opensFile && !doubledFile) return null;
  const king = b.board().flat().find((x) => x && x.type === 'k' && x.color === mover);
  const nearKing = !!opensFile && !!king && Math.abs(king.square.charCodeAt(0) - opensFile.charCodeAt(0)) <= 1;
  return { square: move.to, mover, pawnSan: pawnMove.san, pieceSan: pieceMove.san, opensFile, doubledFile, nearKing };
}

/** The pawns a centipawn gap is worth, in the words players use. */
export function pawnsWords(cp: number): string {
  const p = Math.abs(cp) / 100;
  if (p < 0.75) return 'about half a pawn';
  if (p < 1.25) return 'about a pawn';
  if (p < 1.75) return 'about a pawn and a half';
  if (p < 2.5) return 'about two pawns';
  if (p < 4) return 'about a piece';
  return 'more than a piece';
}

/** THE THREE READS OF A PLAYED MOVE in one call — what the registry's
 *  `evalWords` computer reads: the move's grade, whether the choice mattered
 *  (`playedCp`: the played move's own value, mover POV), and the standing it
 *  leaves on `fenAfter`. */
export function evalWords(fenBefore: string, san: string, fenAfter: string, before: readonly EvalLine[], after: readonly EvalLine[], playedCp: number | null, priorCostsCp: readonly number[] | null = null): {
  verdict: MoveVerdict | null; weight: DecisionWeight | null; standing: Standing | null;
} {
  return {
    verdict: moveVerdictOf(fenBefore, san, before, after, priorCostsCp),
    weight: decisionWeightOf(fenBefore, before, san, playedCp),
    standing: standingOf(fenAfter, after),
  };
}
