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
import { countKingAttack } from './kingSafety';
import type { EngineJudgement } from './engineJudgements';
import { Chess, type Square } from 'chess.js';
import { evalBand, type EvalBand } from './evalBand';
import { expectedScore, seatCp } from './winChance';
import { materialBalance, CAPTURE_VALUE } from './pieceValues';
import { leadUpWords } from './exchangeLedger';
import { hasMateThreat, mustDefendPieces } from './threatOut';
import { tradeGifts, type TradeGift } from './tradeQuality';
import { respectedMasterMove } from './masterPlayLookup';
import { homeSquaresOf } from './development';

export interface EvalLine { evaluation: number; mate: number | null; moves: readonly string[];
  /** The played move priced by the board-after search (`storedFanBefore`), not a line of this board's own read. */
  ownBoard?: boolean }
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
  /** The lead `materialEdge` counts, by piece ("the exchange and three
   *  pawns"), null when the count is not the reason. */
  lead: string | null;
}

/** THE COUNT WHERE A TRADE IN PROGRESS SETTLES: a board whose engine line
 *  opens with a run of captures that brings the count nearer level (the
 *  take-back of a piece just taken, "…Bxc3, bxc3") is counted after that
 *  run, at its quiet end — never mid-trade (mirror 1671V8LrEwk: "five points
 *  up" read with the bishop on c3 not yet taken back). A run that widens the
 *  gap is a grab still to come, and the board stands as it is. */
export function settledCountFen(fen: string, top: EvalLine | undefined): string {
  if (!top) return fen;
  let c: Chess;
  try { c = new Chess(fen); } catch { return fen; }
  const now = materialBalance(fen);
  let end = fen;
  for (const u of top.moves.slice(0, 8)) {
    let m;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    if (!m.captured) break;
    end = c.fen();
  }
  return end !== fen && Math.abs(materialBalance(end)) < Math.abs(now) ? end : fen;
}

export function standingOf(fen: string, lines: readonly EvalLine[]): Standing | null {
  const top = lines[0];
  if (!top) return null;
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const cp = seatCp(top, 'w');
  const band = evalBand(cp);
  const favours: Side | null = band === 'level' ? null : cp > 0 ? 'w' : 'b';
  const counted = settledCountFen(fen, top);
  const bal = materialBalance(counted);
  const edge = favours ? (favours === 'w' ? bal : -bal) : 0;
  const queens = board.board().flat().filter((c) => c?.type === 'q').length;
  // The count is the reason only when it carries most of the engine's number
  // (a pawn up at +7 is winning for another reason).
  const explains = edge > 0 && edge >= Math.abs(cp) / 100 - 1.5;
  return { cp, band, favours, materialEdge: explains ? edge : 0, endgame: queens === 0, mate: top.mate != null, lead: explains && favours ? leadUpWords(counted, favours) : null };
}

// ───────────────────────── the standing in his words ─────────────────────────

/** HOW HE GRADES A STANDING (work-b29, games 31–34: "absolutely devastating",
 *  "firmly in the driver's seat", "a very pleasant position", "solid", "no
 *  immediate duress"): the engine's band split finer, with two board reads —
 *  the favoured side's pieces on the other king's squares (the attack) and
 *  whether anything of a side is under fire (calm). Read on demand from the
 *  reads the standing already has. */
export interface StandingColour {
  favours: Side | null;
  tier: 'crushing' | 'driver' | 'pleasant' | 'edge' | 'level';
  attack: boolean;
  /** The favoured side (both sides when level) has nothing to defend. */
  calm: boolean;
  over: boolean;
}

const COLOUR_CRUSHING = 350; const COLOUR_DRIVER = 250; const COLOUR_PLEASANT = 100; const COLOUR_EDGE = 40;

function underFire(fen: string, side: Side): boolean {
  return mustDefendPieces(fen, side).length > 0 || hasMateThreat(fen, side);
}

export function standingColourOf(fenAfter: string, st: Standing): StandingColour | null {
  let c: Chess;
  try { c = new Chess(fenAfter); } catch { return null; }
  const abs = Math.abs(st.cp);
  if (!st.favours || abs < COLOUR_EDGE) {
    const calm = !underFire(fenAfter, 'w') && !underFire(fenAfter, 'b');
    return calm ? { favours: null, tier: 'level', attack: false, calm, over: false } : null;
  }
  const f = st.favours;
  const tier = st.mate || abs >= COLOUR_CRUSHING ? 'crushing' : abs >= COLOUR_DRIVER ? 'driver' : abs >= COLOUR_PLEASANT ? 'pleasant' : 'edge';
  // The one king-attack count (`kingSafety.countKingAttack`, the ring and the
  // king's cover): the queen and another unit bearing there — a pawn only once
  // it is in the other half.
  const ka = countKingAttack(c, f, { withCover: true });
  const hitters = ka ? [...ka.attackers].filter((a) => c.get(a as Square)?.type !== 'p' || (f === 'w' ? Number(a[1]) >= 5 : Number(a[1]) <= 4)) : [];
  const attack = hitters.length >= 2 && hitters.some((a) => c.get(a as Square)?.type === 'q');
  const calm = !underFire(fenAfter, f);
  if (tier === 'edge' && !calm) return null;
  return { favours: f, tier, attack, calm, over: st.mate || abs >= 600 };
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

interface ChoiceLine { evaluation: number; mate?: number | null; moves: readonly string[] }
/** HOW MUCH THE CHOICE ON A BOARD MATTERS, off its MultiPV (moved here from
 *  engineJudgements, the decision-weight computer's second read beside
 *  `decisionWeightOf`): many good moves, defend, any move, both captures,
 *  dicey (only one move holds), straightforward (only one wins), not
 *  quietly. The side to move on `fen`, `lines` best first. */
export function choiceWeightOf(fen: string, lines: readonly ChoiceLine[]): EngineJudgement | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const side = c.turn();
  const seen = new Set<string>();
  const ls = lines.filter((l) => l.moves[0] && !seen.has(l.moves[0]) && (seen.add(l.moves[0]), true));
  if (ls.length < 4 || ls.some((l) => l.mate != null)) return null;
  const cps = ls.map((l) => seatCp(l, side)).sort((a, b) => b - a);
  const sans = (n: number): string[] => ls.slice(0, n).map((l) => {
    try { const d = new Chess(fen); return d.move({ from: l.moves[0].slice(0, 2), to: l.moves[0].slice(2, 4), promotion: l.moves[0][4] }).san; } catch { return ''; }
  }).filter(Boolean);
  const best = cps[0];
  const king = (() => { for (const row of c.board()) for (const x of row) if (x && x.type === 'k' && x.color === side) return x.square; return null; })();
  const queen = (() => { for (const row of c.board()) for (const x of row) if (x && x.type === 'q' && x.color !== side) return x.square; return null; })();
  const dist = (a: Square, b: Square): number => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]));
  const near = cps.filter((x) => best - x <= 40).length;
  if (king && queen && dist(king, queen) <= 3 && near >= 4 && cps[3] >= -100) return { kind: 'choice', verdict: 'defend', side, moves: sans(near) };
  if (cps.length >= 5 && cps.every((x) => x >= 150) && best - cps[cps.length - 1] <= 250 && best < 500) {
    const n = cps.length;
    return { kind: 'choice', verdict: 'many-good', side, moves: sans(n) };
  }
  // both captures win: the two best moves are captures, both winning by three pawns or more and within 0.3 of
  // each other, the third a pawn below them (Nd2 #139: "both recaptures are obviously winning")
  {
    const two = sans(2);
    if (two.length === 2 && two.every((x) => x.includes('x')) && cps[1] >= 300 && best - cps[1] <= 30 && cps[2] <= best - 100) return { kind: 'choice', verdict: 'both-captures', side, moves: two };
  }
  // dicey: only one move keeps it close to level (the side a little worse or level, every other move a pawn worse)
  if (best <= 20 && best >= -120 && cps[1] <= best - 100) return { kind: 'choice', verdict: 'dicey', side, moves: sans(1) };
  // straightforward: the best move wins clearly and the rest do not
  if (best >= 250 && cps[1] <= best - 200 && cps[1] < 150) return { kind: 'choice', verdict: 'straightforward', side, moves: sans(1) };
  // not going quietly: the losing side's best three moves all strike (a check or a capture)
  if (best <= -300) {
    const top = sans(3);
    if (top.length === 3 && top.every((x) => /[+x]/.test(x))) return { kind: 'choice', verdict: 'not-quietly', side, moves: top };
  }
  if (c.moveNumber() <= 15 && Math.abs(best) < 100 && cps.filter((x) => best - x <= 12).length >= 5) return { kind: 'choice', verdict: 'any-move', side, moves: sans(cps.filter((x) => best - x <= 12).length) };
  return null;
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
  // A loaded board (captures on for both sides) is never "the choice hardly
  // mattered": the equal scores are the engine's view after the tactics are
  // worked out, and working them out is the long think (habitMoments
  // `think-budget` 'complex' says so on that board, one claim each).
  // In a decided position (three pawns or more either way) the tactics are
  // the winning side's to choose among, and "either works" is the read (his
  // 26ZX "either rook capture is fine").
  if (boardLoaded(fen) && Math.abs(seatCp(lines[0], mover)) < DECIDED_CP) return null;
  const close = lines.filter((l) => best - es(l) < SAME_CHOICE_ES);
  if (close.length < 2) return null;
  const sans = close.map((l) => sanAt(fen, l.moves[0])).filter((s): s is string => !!s);
  if (sans.length < 2) return null;
  // A REAL decision only (the lead's ruling 2026-12-08, his decision-weight
  // ideas on ~11% of boards): the equal moves differ in KIND — or it is the
  // choice of which unit takes back, or of where a hit piece goes.
  // Clearly ahead, keeping the edge either way IS the decision (his "Qe2
  // instead of Re1 was also winning", "many winning paths").
  // Clearly ahead, several pieces each keep the edge — keeping it either way
  // IS the decision (his "Qe2 instead of Re1 was also winning", "either rook
  // capture is fine", "many winning paths").
  const ahead = seatCp(lines[0], mover) >= CLEARLY_AHEAD_CP && new Set(close.map((l) => l.moves[0].slice(0, 2))).size >= 2;
  if (!ahead && !realChoice(fen, close.map((l) => l.moves[0]), played)) return null;
  if (played === null) return { moves: sans, played: null, mover };
  const clean = (s: string): string => s.replace(/[+#!?]/g, '');
  if (sans.some((s) => clean(s) === clean(played))) return { moves: sans, played, mover };
  // The played move outside the read's top lines: its own read after the
  // move (mover POV) says whether it was one of the equal moves too.
  if (playedCp === null || best - expectedScore(playedCp) >= SAME_CHOICE_ES) return null;
  return { moves: [...sans, played], played, mover };
}

/** What KIND of move: a capture, castling, a pawn move, or a quiet piece move. */
function moveKind(fen: string, m: { captured?: string; san: string; piece: string; to: string; color: string }): string {
  if (m.captured) return 'capture';
  if (m.san.startsWith('O-O')) return 'castle';
  if (m.piece === 'p') {
    // A pawn move that hits an enemy pawn is a lever: it changes the structure.
    try {
      const b = new Chess(fen); b.move(m.san);
      const dir = m.color === 'w' ? 1 : -1;
      const f = m.to.charCodeAt(0); const r = Number(m.to[1]) + dir;
      for (const df of [-1, 1]) {
        const sq = `${String.fromCharCode(f + df)}${r}`;
        const p = /^[a-h][1-8]$/.test(sq) ? b.get(sq as Square) : undefined;
        if (p && p.type === 'p' && p.color !== m.color) return 'lever';
      }
    } catch { /* quiet */ }
  }
  return 'quiet';
}
/** The equal moves are a decision worth saying: two of them differ in kind
 *  (a capture, castling, a pawn lever, a quiet move — a trade or a structure
 *  change against keeping things as they are); two
 *  captures on one square by different units (which unit takes back); or the
 *  move played (or, with none, every equal move) moves a piece that stood hit
 *  by something cheaper or hit and unguarded — where it goes is the choice.
 *  Two quiet developing moves are no decision. */
export function realChoice(fen: string, ucis: readonly string[], played: string | null): boolean {
  let b: Chess;
  try { b = new Chess(fen); } catch { return false; }
  const ms = ucis.map((u) => { try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } }).filter((m): m is NonNullable<typeof m> => !!m);
  // Two equal moves are a choice when one trades or castles and the other does
  // not; a lever against a quiet move needs a wider set (three or more).
  const kinds = ms.map((m) => moveKind(fen, m));
  const strong = new Set(kinds.map((k) => (k === 'capture' || k === 'castle' ? k : 'other')));
  if (strong.size >= 2) return true;
  if (ms.length >= 3 && new Set(kinds).size >= 2) return true;
  const takes = ms.filter((m) => m.captured);
  for (const t of takes) if (takes.some((x) => x.to === t.to && x.piece !== t.piece)) return true;
  const hit = (m: { from: string; piece: string; color: string }): boolean => {
    if (m.piece === 'k' || m.piece === 'p') return false;
    const them = m.color === 'w' ? 'b' : 'w';
    const hitters = b.attackers(m.from as Square, them);
    if (hitters.length === 0) return false;
    return hitters.some((sq) => (UNIT_VALUE[b.get(sq)?.type ?? 'k'] ?? 100) < (UNIT_VALUE[m.piece] ?? 0)) || b.attackers(m.from as Square, m.color as 'w' | 'b').length === 0;
  };
  if (played !== null) {
    let pm;
    try { pm = new Chess(fen).move(played); } catch { return false; }
    return hit(pm);
  }
  return ms.length > 0 && ms.every(hit);
}
const UNIT_VALUE = CAPTURE_VALUE;
const CLEARLY_AHEAD_CP = 150;

/** Captures on the board for both sides: at least `LOADED_CAPTURES` in all,
 *  two of the side to move's and one of theirs (kings never counted). */
export function boardLoaded(fen: string): boolean { return loadedCaptures(fen) !== null; }
/** How many captures load the board (`boardLoaded`), or null when it is not. */
export function loadedCaptures(fen: string): number | null {
  const mover = sideOf(fen);
  const caps: Array<{ from: string; to: string; mine: boolean }> = [];
  for (const side of [mover, mover === 'w' ? 'b' : 'w'] as Side[]) {
    const parts = fen.split(' ');
    parts[1] = side;
    parts[3] = side === mover ? parts[3] : '-';
    let b: Chess;
    try { b = new Chess(parts.join(' ')); } catch { continue; }
    for (const m of b.moves({ verbose: true })) if (m.captured && m.captured !== 'k' && !caps.some((x) => x.from === m.from && x.to === m.to)) caps.push({ from: m.from, to: m.to, mine: side === mover });
  }
  return caps.length >= LOADED_CAPTURES && caps.filter((x) => x.mine).length >= 2 && caps.some((x) => !x.mine) ? caps.length : null;
}
const LOADED_CAPTURES = 5;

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

/** `centre-grab`: the capture takes a pawn of a two-pawn centre (their pawns
 *  side by side on d4/e4 or d5/e5), so the centre is broken up (video 4,
 *  …Nxe4 against e4+d4). */
export type MoveNature = 'retreat' | 'again' | 'develop' | 'grab' | 'centre-grab' | 'castle' | 'odd' | null;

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

const MINOR_HOME: Record<Side, readonly string[]> = { w: [...homeSquaresOf('n', 'w'), ...homeSquaresOf('b', 'w')], b: [...homeSquaresOf('n', 'b'), ...homeSquaresOf('b', 'b')] };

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
  if (m.captured) {
    if (m.captured !== 'p') return null;
    const theirs = m.color === 'w' ? 'b' : 'w';
    const centre = theirs === 'w' ? ['d4', 'e4'] : ['d5', 'e5'];
    if (centre.includes(m.to)) {
      try {
        const b = new Chess(fen);
        if (centre.every((sq) => { const p = b.get(sq as never); return !!p && p.type === 'p' && p.color === theirs; })) return 'centre-grab';
      } catch { /* not a board */ }
    }
    return 'grab';
  }
  // Castling: the king two files over — the natural move he names ("castling
  // is available here as a natural option").
  if (m.piece === 'k' && Math.abs(m.from.charCodeAt(0) - m.to.charCodeAt(0)) === 2) return 'castle';
  if (m.piece === 'p' || m.piece === 'k') return null;
  // A piece a pawn kicked, moved again: the second move of it costs nothing
  // here (his "you can afford to move the same piece twice").
  if ((m.piece === 'n' || m.piece === 'b') && kickedByPawn(fen, m.from, m.color)) return 'again';
  const back = (r: string): number => (m.color === 'w' ? Number(r) : 9 - Number(r));
  if (back(m.to[1]) < back(m.from[1])) return 'retreat';
  if ((m.piece === 'n' || m.piece === 'b') && MINOR_HOME[m.color].includes(m.from)) return 'develop';
  return null;
}

/** The mover's piece on `sq` (not a pawn or king) has no legal move — pinned
 *  or boxed in — and a pawn of theirs can step to hit it from a square no
 *  piece of the mover takes for free. */
function frozenUnderPawn(fenAfter: string, sq: Square, mover: Side): boolean {
  const parts = fenAfter.split(' ');
  const mine = new Chess([parts[0], mover, parts[2], '-', parts[4], parts[5]].join(' '));
  const unit = mine.get(sq);
  if (!unit || unit.color !== mover || unit.type === 'p' || unit.type === 'k') return false;
  if (mine.moves({ square: sq }).length > 0) return false;
  let theirs: Chess;
  try { theirs = new Chess(fenAfter); } catch { return false; }
  if (theirs.turn() === mover) return false;
  for (const m of theirs.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured) continue;
    const b = new Chess(theirs.fen());
    b.move(m);
    if (!b.attackers(sq, b.turn() === 'w' ? 'b' : 'w').includes(m.to)) continue;
    if (b.attackers(m.to, mover).length === 0 || b.attackers(m.to, m.color).length > 0) return true;
  }
  return false;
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
  // A master move here is the masters' choice, not a practical one the engine
  // beats (bc8: 1.c4 "half a pawn" worse than 1.e4 off a shallow read).
  // A piece the move left frozen where a pawn hits it next is lost, whatever a
  // shallow read prices: never "a good practical move" (OMpuTbOzyoc#223:
  // …Nc6 into Qa4's pin, d5 wins it — +4.4 against …Nbd7's +2.4 at depth 20).
  // THE ENGINE'S ONE PREFERENCE MUST BE RESOLVED (danya v5b-3 F-ply29): when
  // another move of this board's read sits inside one expected score of the
  // top, the read does not single out the move it would name — a deeper read
  // may rank them the other way (Ne5 top on a depth-12 read, Bd3 at 18) —
  // so no "the engine prefers X by …" is said.
  const unresolvedBest = before.some((l, k) => k > 0 && !l.ownBoard && l.moves[0] !== uci && l.moves[0] !== top.moves[0] && l.mate == null
    && expectedScore(bestCp) - expectedScore(seatCp(l, mover)) < SAME_CHOICE_ES);
  if (!isBest && bestSan && sameBand && drop >= SAME_CHOICE_ES && cost >= PRACTICAL_FLOOR_CP && !(cost < 100 && respectedMasterMove(fenBefore, move.san))) {
    if (unresolvedBest) return null;
    // The read's price is the shallow one, so no grade is said: the tactic
    // computers say the piece is lost.
    return frozenUnderPawn(fenAfter, move.to, mover) ? null : { ...base, grade: 'practical', nature: null };
  }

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
    if (expectedScore(bestCp) - expectedScore(seatCp(next, mover)) >= INACCURACY_ES && nextSan) { const nat = natureOf(fenBefore, move as never); return { ...base, grade: 'clear-best', nature: nat, square: nat === 'centre-grab' ? move.to : base.square, runnerUp: { san: nextSan, gapCp: Math.round(gap) } }; }
  }
  // A good move speaks only for what it is — the retreat that is still good,
  // the second move of a piece that costs nothing, the developing move that is
  // the best, the pawn grab that holds.
  const nature = cost <= 15 ? natureOf(fenBefore, move as never) ?? (oddLooking(fenBefore, move as never) ? 'odd' as const : null) : null;
  if (!nature) return null;
  return { ...base, grade: 'good', nature, square: nature === 'centre-grab' ? move.to : base.square };
}

/** A sound move a player might doubt (danya b3r6: "nothing is wrong with f3",
 *  "Rg3 is a good move for sure"): a quiet f-, g- or h-pawn step, or a rook
 *  lifted to the third (sixth) rank. */
function oddLooking(_fen: string, m: { piece: string; from: string; to: string; color: string; captured?: string; san: string }): boolean {
  if (m.captured || /[+#]/.test(m.san)) return false;
  if (m.piece === 'p') return ['f', 'g', 'h'].includes(m.from[0]) && (m.color === 'w' ? m.to[1] === '3' || m.to[1] === '4' : m.to[1] === '6' || m.to[1] === '5');
  // A lift off the back ranks, or a swing along the third rank to the king's wing.
  if (m.piece === 'r') { const third = m.color === 'w' ? '3' : '6'; return m.to[1] === third && (m.from[1] !== third || ['f', 'g', 'h'].includes(m.to[0])); }
  return false;
}

// ───────────────────────── develop before grabbing ─────────────────────────

/** The mover's lead (cp) for "the pawn can wait". */
const FIRST_AHEAD_CP = 100;
/** The opening's choice is read this far. */
const DEVELOP_LAST_MOVE = 20;

export interface DevelopOverGrab {
  /** The move played is the developing move, or the grab — or, `first`, the
   *  developing move with the grab just as good and still on offer after
   *  their reply (the pawn can wait, nothing to work out now). */
  played: 'develop' | 'grab' | 'first';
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
export function developOverGrab(fenBefore: string, san: string, before: readonly EvalLine[], after: readonly EvalLine[] = []): DevelopOverGrab | null {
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
    // THE PAWN CAN WAIT (mirror 1671V8LrEwk #21, castling a pawn up with
    // …Nxd4 on offer): the grab is just as good as the move played, the mover
    // is already ahead, and the engine's line after the move played answers
    // their best reply with that same grab — it does not run away, so there
    // is nothing to work out now.
    if (seatCp(before[0], mover) < FIRST_AHEAD_CP || !after[0] || after[0].mate != null) return null;
    for (const l of before) {
      const m = moveOf(l);
      if (!m || !isGrab(m) || best - es(l) >= SAME_CHOICE_ES) continue;
      const g = uciOfMove(m);
      if (after[0].moves[1] !== g) continue;
      const probe = new Chess(fenBefore);
      try { probe.move(san); probe.move({ from: after[0].moves[0].slice(0, 2), to: after[0].moves[0].slice(2, 4), promotion: after[0].moves[0][4] }); } catch { continue; }
      const again = probe.moves({ verbose: true }).find((x) => uciOfMove(x) === g);
      if (!again || again.captured !== 'p' || seatCp(after[0], mover) < FIRST_AHEAD_CP) continue;
      return { played: 'first', developSan: played.san, grabSan: m.san, costCp: Math.round(seatCp(own, mover) - seatCp(l, mover)), mover };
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
  const w = settleLine(fen, null, top.moves, lastTo);
  if (!w || w.last < 2 || w.caps < 2 || w.quiet < 1) return null;
  const now = kindsOf(new Chess(fen));
  const end = kindsOf(new Chess(w.fenEnd));
  const edgeNow = pointsOf(now);
  const edgeEnd = pointsOf(end);
  // Said when the line changes the story: who is ahead, or level / pawns /
  // a piece's worth — never a bigger lead on a board already a rook up.
  if (Math.abs(edgeNow) >= 5) return null;
  const cls = (e: number): number => Math.sign(e) * (e === 0 ? 0 : Math.abs(e) <= 2 ? 1 : 2);
  if (cls(edgeNow) === cls(edgeEnd)) return null;
  // Real stakes: the line moves the count by a piece's worth (three points),
  // or ends a piece's worth apart — a pawn traded on or off the count is the
  // standing's to say (284 of 3,702 bench boards at any class change).
  if (Math.abs(edgeEnd - edgeNow) < 3 && Math.abs(cls(edgeEnd)) < 2) return null;
  // The engine agrees the count is the story.
  const cp = top.evaluation;
  if (edgeEnd === 0 ? Math.abs(cp) >= 150 : (cp > 0) !== (edgeEnd > 0) || Math.abs(cp) < 100 * Math.min(Math.abs(edgeEnd), 3) - 150) return null;
  return { sans: w.sans.slice(0, w.last), first: sideOf(fen), edgeNow, edgeEnd, fenEnd: w.fenEnd };
}

/** THE ONE TRADE WALK (`lineComesTo`, `lineGoesDry`, `moveTradesLeave`):
 *  from `fen`, `first` (a move played, or null) then the engine's `line`, to
 *  where the captures settle — two quiet plies, the line's next two moves
 *  taking no piece (a zwischenzug keeps the trade open). `lastTo`: a line
 *  opening with the take-back on that square is the trade still in progress. */
function settleLine(fen: string, first: string | null, line: readonly string[], lastTo: string | null): { sans: string[]; last: number; caps: number; quiet: number; fenEnd: string; settled: boolean } | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const sans: string[] = [];
  let last = 0; let caps = 0; let quiet = 0; let fenEnd = fen; let settled = false;
  if (first !== null) {
    let m;
    try { m = c.move(first); } catch { return null; }
    sans.push(m.san);
    if (m.captured || m.promotion) { last = 1; caps = 1; fenEnd = c.fen(); }
  }
  const room = Math.min(line.length, COMES_TO_PLIES - sans.length);
  for (let i = 0; i < room; i += 1) {
    const u = line[i];
    let m;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
    if (sans.length === 0 && m.captured && lastTo && m.to === lastTo) return null;
    sans.push(m.san);
    if (m.captured || m.promotion) { last = sans.length; caps += 1; quiet = 0; fenEnd = c.fen(); continue; }
    if (c.inCheck()) { quiet = 0; continue; }
    quiet += 1;
    if (quiet >= 2 && last > 0 && !pieceTakenNext(c, line.slice(i + 1, i + 3))) { settled = true; break; }
  }
  return { sans, last, caps, quiet, fenEnd, settled };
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
/** The move and the engine's line after it, settled (`settleLine`). */
function walkTrades(fenBefore: string, san: string, after: EvalLine): { c0: Chess; sans: string[]; caps: number; fenEnd: string } | null {
  let c0: Chess;
  try { c0 = new Chess(fenBefore); if (!new Chess(fenBefore).move(san).captured) return null; } catch { return null; }
  const w = settleLine(fenBefore, san, after.moves, null);
  if (!w || !w.settled) return null;
  return { c0, sans: w.sans.slice(0, w.last), caps: w.caps, fenEnd: w.fenEnd };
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

// ───────────────── his verdict words, banded (danya b3r6) ─────────────────
// "The game is effectively decided", "an easy conversion", "Black's position
// is dire whatever they do", "both recaptures win — the difference is
// marginal", "a threat, but not a scary one". Each read off the same engine
// reads the grade uses; worded by the renderer (`renderVerdictWord`).

export type VerdictWord =
  | { kind: 'decided'; favours: Side; edge: number; endgame: boolean; easy: boolean; lead: string | null }
  | { kind: 'dire'; loser: Side; bestSan: string; cp: number }
  | { kind: 'recaptures'; played: string; other: string; square: string; bothWin: boolean }
  | { kind: 'empty-threat'; san: string; target: string; answer: string };

const GAME_DECIDED_CP = 500;
const ENDING_DECIDED_CP = 200;
const MARGINAL_CP = 40;
const sanOf = (fen: string, uci: string | undefined): string | null => {
  if (!uci) return null;
  try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch { return null; }
};

export function verdictWords(fenBefore: string, san: string, before: readonly EvalLine[], after: readonly EvalLine[]): VerdictWord[] {
  const out: VerdictWord[] = [];
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return out; }
  const fenAfter = c.fen();
  const mover = m.color as Side;
  const st = standingOf(fenAfter, after);
  // DECIDED: a big edge carried by material, or two pawns in an ending.
  if (st && st.favours && !st.mate) {
    const a = Math.abs(st.cp);
    if ((a >= GAME_DECIDED_CP && st.materialEdge >= 2) || (st.endgame && a >= ENDING_DECIDED_CP && st.materialEdge >= 2)) {
      // Easy: the winning side, when on move, keeps it with several moves.
      // Read on the mover's own choice (the board's read before the move) when
      // the mover is the side ahead, else on the board after.
      const pool = mover === st.favours ? before : sideToMove(fenAfter) === st.favours ? after : [];
      const keep = pool.filter((l) => seatCp(l, st.favours as Side) >= Math.max(ENDING_DECIDED_CP, a - 150)).length;
      out.push({ kind: 'decided', favours: st.favours, edge: st.materialEdge, endgame: st.endgame, easy: keep >= 3, lead: st.lead });
    }
  }
  // DIRE: the side to move after the move is clearly lost in every top line.
  {
    const loser = sideToMove(fenAfter);
    const vals = after.slice(0, 3).map((l) => seatCp(l, loser));
    // "Dire either way" (MMELgpZ4CeQ#109 at +1.75 to +2.6): every top answer
    // leaves the side clearly worse, none holds.
    if (vals.length >= 3 && vals.every((v) => v <= -DIRE_CP) && vals[0] > -MATE_FOLD) {
      const best = sanOf(fenAfter, after[0]?.moves[0]);
      if (best) out.push({ kind: 'dire', loser, bestSan: best, cp: vals[0] });
    }
  }
  // RECAPTURES: the move takes back, and another take-back on that square in
  // the board's read is within a hair of it.
  if (m.captured) {
    const own = before.find((l) => l.moves[0] === `${m.from}${m.to}${m.promotion ?? ''}`);
    for (const l of before) {
      const u = l.moves[0];
      if (!u || u.slice(2, 4) !== m.to || u.slice(0, 2) === m.from || !own) continue;
      const other = sanOf(fenBefore, u);
      if (!other || !other.includes('x')) continue;
      const a = seatCp(own, mover); const b = seatCp(l, mover);
      if (Math.abs(a - b) <= MARGINAL_CP) out.push({ kind: 'recaptures', played: m.san, other, square: m.to, bothWin: Math.min(a, b) >= 300 });
      break;
    }
  }
  // A THREAT THAT IS NOT SCARY: the move hits a unit it could take for free
  // next, but their best answer leaves the score where the board had it.
  {
    const probe = new Chess([fenAfter.split(' ')[0], mover, fenAfter.split(' ')[2], '-', '0', '1'].join(' '));
    // A piece hit (not a pawn), by a mover's piece that is not itself en prise
    // to it — an offered trade is no threat.
    const offered = c.attackers(m.to, mover === 'w' ? 'b' : 'w').length > 0;
    const hit = offered ? undefined : probe.moves({ verbose: true }).find((x) => x.from === m.to && x.captured && x.captured !== 'k' && x.captured !== 'p'
      && (probe.attackers(x.to, x.color === 'w' ? 'b' : 'w').length === 0 || (UNIT_VALUE[x.captured] ?? 0) > (UNIT_VALUE[x.piece] ?? 0)));
    const best = before[0]; const ans = after[0];
    if (hit && best && ans && !c.inCheck()) {
      const kept = seatCp(ans, mover);
      const had = seatCp(best, mover);
      const answer = sanOf(fenAfter, ans.moves[0]);
      // Their answer takes the threat away: the mover gains nothing over what the board held.
      if (answer && kept <= had + 30 && had - kept <= 60 && Math.abs(kept) < 300) out.push({ kind: 'empty-threat', san: m.san, target: hit.to, answer });
    }
  }
  return out;
}
const MATE_FOLD = 20_000;
const DIRE_CP = 170;
const sideToMove = (fen: string): Side => (fen.split(' ')[1] === 'b' ? 'b' : 'w');
