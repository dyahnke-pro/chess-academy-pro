// WHY NOT THAT MOVE — THE BOARD'S OWN REASON (Danya transcript gold, kinds
// why-not-move and threat-answered, 2026-12-06). His rule-outs are mostly not
// material: "…Bc5 runs into Nde4, gaining a tempo", "Nbd2 blocks the bishop
// on c1", "cxb5 opens the c-file", "Qb3 is no threat: the bishop on h5 guards
// f7", "if …h6, the bishop drops to h4". The material refuters
// (`weighedMoves.temptingOnBoard` / `standingRefutations`) say a try only when
// its line wins something or the result changes; this computer says the
// concrete board reason a candidate falls short, read with chess.js on the
// boards of the engine's own line, and how the engine rates it beside its best.
//
// Candidates are the moves a player weighs here: the engine's next best moves
// and the moves the human model's eye picks (`humanMove`), each with its read.
// A candidate the side to move would play on this board is said as a try
// ("…Bc5 runs into …"); on the board the other side is to move on, the same
// shapes are their tries, and a try that attacks a piece is said with its
// answer ("If …h6, Bh4: …"). Data only: `teachingSentence.renderWhyNot`
// writes the sentence.
import { pieceSafeSquares } from './queenNet';
import { guardLost } from './squareReads';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { eyeRead, CANDIDATE_BAR, refutationOf, candidateMoves, temptingRefuted, temptingOnBoard, squareChoiceSiblings, type WeighRead } from './weighedMoves';
import { seatCp } from './winChance';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';
import { MATERIAL_VALUE, materialBalance } from './pieceValues';
import { PIECE_NAMES } from '../types/tacticTypes';
import { temptingKey } from './conceptKey';
import { isOutpost } from './outpost';
import { trappedAt, lineTakesPiece, strandedAt } from './trappedPiece';
import { findPins, isRealSkewer } from './pinGeometry';
import { pawnHook, hookCreated } from './moveInsight';
import { mustDefendPieces } from './threatOut';
import { detectTacticType } from './missedTacticService';
import { readsAgree } from './lineTrust';
import { activeLanding, type ActiveLanding } from './moveStops';
import type { CandidateWhy } from './coachFact';
import { namedMovePrice } from './namedMovePrice';

/** A cost under this (cp, the mover's seat) is the engine calling the try
 *  about as good as its best: the reason is still the board's, and the
 *  sentence says the engine rates it close. */
export const WHY_NOT_CLOSE_CP = 30;
/** How many of the engine's next-best moves a player weighs beside its best. */
export const WHY_NOT_ENGINE_RANKS = 3;
/** How many of the eye's picks a player weighs. */
export const WHY_NOT_EYE_PICKS = 4;
/** The move played gets its board reason only when the engine rates it at
 *  least this far (cp, the mover's seat) below its best: an error. */
export const WHY_NOT_PLAYED_COST = 50;

export type WhyNotReason =
  /** The line's reply (or the next one) hits the piece the try moved, or a
   *  bigger piece of the mover's, with a smaller one: a tempo. */
  | { kind: 'kick'; replies: string[]; piece: string; square: string; moved: boolean }
  /** The reply checks and hits a unit nothing guards. */
  | { kind: 'check-hit'; reply: string; piece: string; square: string }
  /** The try takes the last square of the mover's own piece still at home. */
  | { kind: 'shuts-in'; piece: string; square: string }
  /** A pawn capture that empties the file the mover's own king stands on. */
  | { kind: 'opens-king-file'; file: string; king: string; use: string | null }
  /** The reply lands a minor piece on a square no pawn of the mover's can
   *  ever kick it from, and the try left that square with fewer guards. */
  | { kind: 'outpost'; reply: string; piece: string; square: string }
  /** The try lines up on a unit that is guarded: nothing is won. */
  | { kind: 'guarded'; target: string; targetSq: string; guard: string; guardSq: string;
    /** The try pins the unit to their king, and this move of theirs (SAN)
     *  steps a piece between: the pin is blocked as well as guarded
     *  (…Bd7 against Bb5). Null when it is no pin or nothing can block. */
    pinBlock: string | null;
    /** A rook or queen hit deep in the other half: the squares it can step to
     *  safely and stay at least as far up the board (video 4, the rook on f4:
     *  guarded, and e4 is there for it). Empty otherwise. */
    forward: string[] }
  /** A try that hits a piece, met by that piece stepping away and still
   *  hitting a unit of the try's side. */
  | { kind: 'met'; reply: string; piece: string; from: string; to: string; hits: { piece: string; square: string } | null; pin: boolean }
  /** A check that also hits a piece, met by a block that guards it. */
  | { kind: 'block-guard'; reply: string; piece: string; square: string }
  /** A try that hits their queen or rook as if to trap it, but the piece
   *  still has a safe square (one or two), and the line's reply goes there. */
  | { kind: 'escapes'; reply: string; piece: string; from: string; to: string; safe: string[] }
  /** A discovered check, met by the king stepping out (and hitting the piece
   *  that moved). */
  | { kind: 'king-steps'; reply: string; hits: { piece: string; square: string } | null }
  /** The reply checks and the king has to walk (castling gone). */
  | { kind: 'check-king'; reply: string; king: string }
  /** The piece the try moved stands loose on its new square, and a quiet
   *  move of theirs hits it there. */
  | { kind: 'exposed'; piece: string; square: string; hitter: string }
  /** A pawn push whose line has their pawn strike at it (a lever against the
   *  pawn that just advanced). */
  | { kind: 'lever'; replies: string[]; square: string }
  /** The reply hits two units of the mover's at once, and the mover has to
   *  spend its next move answering it. */
  | { kind: 'double'; reply: string; targets: Array<{ piece: string; square: string }> }
  /** The move played puts its piece where their first reply in the line
   *  simply takes it and wins material (the move played only). */
  | { kind: 'hangs'; piece: string; square: string; taker: string }
  /** A check next to their king that looks dangerous, but the checking
   *  piece is simply taken and the exchange loses (`taker`: the capture). Read
   *  on the board alone, so a check the engine never lists is still weighed. */
  | { kind: 'check-taken'; piece: string; square: string; taker: string }
  /** WHERE A HOME MINOR GOES (his "f4 is covered, d2 is a terrible square,
   *  e3 risks …Ng4"): every square it can develop to falls short — covered by
   *  a piece of theirs that wins it, taking the square another home minor
   *  wants, or hit at once by a minor of theirs that lands safely. Squares a
   *  pawn of theirs hits fail too and are not named (no one weighs them). */
  | { kind: 'home-squares'; piece: string; from: string; squares: Array<{ to: string; why: 'covered' | 'blocks' | 'hit'; by: { piece: string; square: string } | null; move: string | null }> }
  /** A pawn move gives up a square in the mover's camp for good: no pawn of
   *  the mover's can ever cover it again, and a minor of theirs can reach it
   *  (`by`: the piece, and its square). */
  /** `cover`: the mover's pieces that still cover the hole after the move;
   *  `fill`: the mover's pawn on the hole's file, behind it, with a clear road
   *  to step onto it later (null when none) — his "the pieces cover it, and
   *  …e5 can come later" (v4 26ZXZEiudhA game 1, …d5). */
  | { kind: 'hole'; square: string; by: { piece: string; square: string }; cover: Array<{ piece: string; square: string }>; fill: string | null }
  /** The try takes a guard off a square, and their knight, bishop or queen
   *  can now land there safely and do something (`moveStops.activeLanding`):
   *  his "Bb6 retreat lets the other knight reach d5", "d6 would hand White
   *  the e6 square". */
  | { kind: 'hands-square'; reply: string; piece: string; from: string; square: string; landing: ActiveLanding }
  /** A pawn move leaves another pawn of the mover's with no pawn to guard it
   *  (`open`: on a file with no pawn of theirs, open to their rooks). */
  | { kind: 'pawn-loose'; square: string; open: boolean; hitBy?: string; /** instead of a pawn: a knight or bishop that loses its pawn guard with a line piece of theirs lined up on it through pawns only (`squareReads.guardLost` xray) */ piece?: { piece: string; by: { piece: string; square: string }; through: string[]; loose: boolean; /** how the line opens, proven on the board (`lineOpens`) */ opens?: LineOpens } }
  /** A check met by a block that develops a piece off its home square. */
  | { kind: 'block-develops'; reply: string; piece: string }
  /** A check the king simply steps out of (not a discovery). */
  | { kind: 'king-runs'; reply: string; to: string }
  | { kind: 'grab-trapped'; reply: string; piece: string; square: string; took: string; stranded?: boolean }
  /** The reply pins a piece of the mover's (to its king, or to a bigger piece). */
  | { kind: 'walks-into-pin'; reply: string; pinner: string; pinnerSq: string; piece: string; square: string; behind: string; behindSq: string }
  /** Castling behind a pawn their pawn can reach and pry open (`pawnHook`). */
  | { kind: 'castles-into-hook'; hook: string; pawn: string; contact: string; pawnMove?: boolean }
  /** The try leaves a piece that was already hanging where it stands, and the
   *  reply takes it (`mustDefendPieces`, the one must-defend read). */
  | { kind: 'ignores-threat'; reply: string; piece: string; square: string }
  /** A pawn capture that stacks two of the mover's pawns on one file. */
  | { kind: 'doubles'; file: string }
  /** In the opening, a minor steps back toward home while another minor has
   *  not moved yet: a lost tempo. */
  | { kind: 'retreat-tempo'; piece: string; home: { piece: string; square: string } }
  /** Their reply leaves a piece of the mover's with no way out. */
  | { kind: 'gets-trapped'; reply: string; piece: string; square: string }
  /** The reply checks along a line, with a bigger piece behind the king. */
  | { kind: 'skewer'; reply: string; piece: string; square: string }
  /** The queen walks away from its own king, and their checks come. */
  | { kind: 'leaves-king'; check: string; moves: string[] }
  /** The line's pawn trades open a line, and their slider takes down it. */
  | { kind: 'opens-line'; moves: string[]; taker: string; piece: string; square: string }
  /** The reply is a discovered check: another piece of theirs gives it. */
  | { kind: 'discovered'; reply: string; checker: string; checkerSq: string; took: string | null }
  /** THE LURE: their first reply takes with check, the king takes back, and
   *  the next check is a tactic (a fork, a discovered or a double check) that
   *  leaves them `up` (pawns) at the line's quiet end. */
  | { kind: 'lure'; lure: string; take: string; reply: string; motif: 'fork' | 'discovered' | 'double' | 'hits'; took: string | null; wins: { piece: string; square: string } | null; up: number;
    /** The check-capture gives more than it takes (a sacrifice), or trades. */
    sac: boolean }
  /** The line wins material or mates: the one cost walker's refutation
   *  (`weighedMoves.refutationOf`), said in its own words after the try. */
  | { kind: 'loses'; because: string }
  /** The same minor piece, out from home: the try puts it on a square further
   *  from the centre than the engine's best does, for a small cost (his "…Bd7
   *  is slightly better than …Bb7 there because it is more central"). */
  | { kind: 'less-central'; piece: string; square: string; better: string; betterSquare: string }
  /** NEED NOT BE RUSHED (his 26ZX "Nc5 is tempting but need not be rushed"):
   *  the try hits a piece, the reply just steps it back and hits nothing, and
   *  the try costs a little against the best — it wins nothing now. */
  | { kind: 'can-wait'; reply: string; piece: string; from: string; to: string; also: Array<{ piece: string; square: string }>;
      /** The reply moves the piece toward its own side (a retreat); a pawn's push is forward. */
      back: boolean };

export interface WhyNot {
  san: string;
  uci: string;
  mover: Color;
  /** The try is the move played on this board (said only with `guarded`). */
  played: boolean;
  reason: WhyNotReason;
  /** The engine's best on this board (SAN), and the try's cost against it
   *  from the mover's seat; null cost when the try has no read. */
  best: string | null;
  costCp: number | null;
  /** The try is the engine's own best here (his practical choice differs). */
  engineBest: boolean;
  squares: string[];
  key: string;
  claims: string[];
  /** Other tries of the side to move that run into the SAME check that costs
   *  the king its castling (named, most tempting first): one standing reason,
   *  said once with every try it answers — never one line per try. */
  alsoTries: string[];
  /** A try's reason to be weighed (REQUIRED on a try; null only on the move
   *  played, which is not a try). */
  candidateWhy: CandidateWhy | null;
}

function boardOf(fen: string): Chess | null {
  try { return new Chess(fen); } catch { return null; }
}
function uciOf(m: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}
function play(b: Chess, uci: string): Move | null {
  try { return b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
}
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const value = (t: string): number => MATERIAL_VALUE[t] ?? 0;
const name = (t: string): string => PIECE_NAMES[t] ?? t;
/** A move named as a player says it: a Black move with its "…". */
const dotted = (san: string, by: Color): string => `${by === 'b' ? '…' : ''}${san}`;

/** The squares `sq`'s piece attacks on `b` (its own colour's attacks). */
function attacks(b: Chess, sq: Square): Square[] {
  const p = b.get(sq);
  if (!p) return [];
  const out: Square[] = [];
  for (const f of 'abcdefgh') for (let r = 1; r <= 8; r += 1) {
    const t = `${f}${r}` as Square;
    if (t !== sq && b.attackers(t, p.color).includes(sq)) out.push(t);
  }
  return out;
}

/** Units of `side` the piece on `sq` hits on `b`, through one of its own
 *  pieces on the same line (a battery: the queen behind the bishop). */
function hitsThroughBattery(b: Chess, sq: Square): Square[] {
  const p = b.get(sq);
  if (!p || !['b', 'r', 'q'].includes(p.type)) return [];
  const dirs: Array<[number, number]> = [];
  if (p.type !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (p.type !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  const out: Square[] = [];
  const f0 = sq.charCodeAt(0) - 97; const r0 = Number(sq[1]);
  for (const [df, dr] of dirs) {
    let f = f0 + df; let r = r0 + dr; let through = false;
    while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
      const t = `${String.fromCharCode(97 + f)}${r}` as Square;
      const q = b.get(t);
      if (q) {
        const diag = df !== 0 && dr !== 0;
        const slides = q.type === 'q' || (diag ? q.type === 'b' : q.type === 'r');
        if (q.color === p.color && !through && slides) { through = true; }
        else { if (q.color !== p.color && through) out.push(t); break; }
      }
      f += df; r += dr;
    }
  }
  return out;
}

/** The line's moves as SAN from `fen` (stops at the first that does not play). */
function sansOf(fen: string, ucis: readonly string[]): string[] {
  const b = boardOf(fen);
  if (!b) return [];
  const out: string[] = [];
  for (const u of ucis) { const m = play(b, u); if (!m) break; out.push(dotted(m.san, m.color)); }
  return out;
}

/** The board after `ucis` from `fen`, or null. */
function boardAfter(fen: string, ucis: readonly string[]): Chess | null {
  const b = boardOf(fen);
  if (!b) return null;
  for (const u of ucis) if (!play(b, u)) return null;
  return b;
}

/** The lowest-valued guard of `sq` for `side` on `b`, the king last. */
function lowestGuard(b: Chess, sq: Square, side: Color): Square | null {
  const g = b.attackers(sq, side).map((s) => ({ s, v: b.get(s)?.type === 'k' ? 99 : value(b.get(s)?.type ?? '') }));
  g.sort((x, y) => x.v - y.v);
  return g[0]?.s ?? null;
}

// ── the reasons ─────────────────────────────────────────────────────────────

/** THE KICK: the opponent's first or second move in the try's line hits the
 *  piece the try moved (or a bigger piece of the mover's) from a square it did
 *  not hit it from before, with a piece worth less or the hit piece left
 *  where it can be taken: the try loses time. */
/** `seconds`: the other reads of the try's board (REQUIRED). A kick one move
 *  deep is named on one read; a kick a move later rests on the mover's
 *  in-between move, so a second read must play the same moves to it (the
 *  depth that holds: 2Mys 11.Nxb5 …Be6 Kb1 …a6 was a depth-12 line, and at
 *  depth 18 White answers …Be6 with Qxd6 — no tempo). */
function kickReason(fen: string, m: Move, line: readonly string[], seconds: ReadonlyArray<readonly string[] | null | undefined>): WhyNotReason | null {
  const mover = m.color;
  for (const k of [1, 3]) {
    if (k === 3 && !readsAgree(line, seconds, 4)) break;
    const reply = line[k];
    if (!reply) break;
    const pre = boardAfter(fen, line.slice(0, k));
    const post = boardAfter(fen, line.slice(0, k + 1));
    if (!pre || !post) break;
    const rm = (() => { const c = new Chess(pre.fen()); return play(c, reply); })();
    // A line that takes material before the hit is the material refuter's.
    if (!rm || rm.captured) break;
    if (k === 3 && line.slice(1, 3).some((u, j) => { const c = boardAfter(fen, line.slice(0, j + 1)); return !!c && !!c.get(u.slice(2, 4) as Square); })) break;
    if (post.inCheck()) continue;
    const by = post.get(rm.to);
    if (!by) continue;
    // The piece the try moved, where it stands now (it may have moved on).
    const movedAt = ((): Square | null => {
      let at: Square = m.to;
      for (let j = 2; j < k; j += 2) { const u = line[j]; if (u && u.slice(0, 2) === at) at = u.slice(2, 4) as Square; }
      return post.get(at)?.color === mover ? at : null;
    })();
    const targets = attacks(post, rm.to).filter((t) => {
      const p = post.get(t);
      if (!p || p.color !== mover || p.type === 'k') return false;
      // Newly hit: the replying piece did not hit it from where it stood.
      if (pre.get(rm.from)?.color === by.color && attacks(pre, rm.from).includes(t)) return false;
      const worth = value(p.type) > value(by.type) || (legalSeeGainFor(asIfToMove(post.fen(), by.color) ?? post.fen(), t, by.color) > 0)
        // The piece the try moved, hit by one of equal worth, and the line has
        // it step away: harassed, it spends a move.
        || (t === movedAt && value(p.type) === value(by.type) && line[k + 1]?.slice(0, 2) === t);
      // Past the first reply only the piece the try moved: a piece that went
      // somewhere later in the line is the line's choice, not the try's fault.
      return worth && (t === movedAt || (k === 1 && value(p.type) >= 3));
    });
    if (targets.length === 0) continue;
    // The moved piece first; else the biggest piece hit.
    const t = targets.includes(movedAt as Square) ? (movedAt as Square) : [...targets].sort((x, y) => value(post.get(y)!.type) - value(post.get(x)!.type))[0];
    // The mover answers the hit in the line (moves it or covers it): the
    // tempo is real — or the line wins it.
    const answer = line[k + 1];
    const answered = !answer || answer.slice(0, 2) === t || ((): boolean => {
      const after = boardAfter(fen, line.slice(0, k + 2));
      return !!after && after.attackers(t, mover).length > post.attackers(t, mover).length;
    })();
    if (!answered) continue;
    const replies = sansOf(fen, line.slice(0, k + 1)).filter((_, j) => j % 2 === 1);
    return { kind: 'kick', replies, piece: name(post.get(t)!.type), square: t, moved: t === movedAt };
  }
  return null;
}

/** THE CHECK THAT HITS: the reply checks and hits a unit nothing guards. */
function checkHitReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const reply = line[1];
  if (!reply) return null;
  const post = boardAfter(fen, line.slice(0, 2));
  if (!post || !post.inCheck()) return null;
  const to = reply.slice(2, 4) as Square;
  const by = post.get(to);
  if (!by) return null;
  for (const t of attacks(post, to)) {
    const p = post.get(t);
    if (!p || p.color !== m.color || p.type === 'k') continue;
    if (post.attackers(t, m.color).length > 0) continue;
    return { kind: 'check-hit', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(p.type), square: t };
  }
  return null;
}

/** THE PIECE SHUT IN: a piece of the mover's still on its first rank had a
 *  move before the try and has none after it, the try's landing square the
 *  one it needed. */
function shutsInReason(fen: string, m: Move): WhyNotReason | null {
  if (m.captured) return null;
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const asMover = asIfToMove(after.fen(), m.color);
  if (!asMover) return null;
  const again = boardOf(asMover);
  if (!again) return null;
  const home = m.color === 'w' ? '1' : '8';
  for (const row of before.board()) for (const p of row) {
    if (!p || p.color !== m.color || p.type !== 'b' || p.square[1] !== home || p.square === m.from) continue;
    const had = before.moves({ square: p.square, verbose: true }).length;
    const has = again.moves({ square: p.square as Square, verbose: true }).length;
    if (had > 0 && has === 0 && before.attackers(m.to, m.color).includes(p.square)) return { kind: 'shuts-in', piece: name(p.type), square: p.square };
  }
  return null;
}

/** THE KING'S FILE OPENED: a pawn capture that takes the mover's last pawn
 *  off the file its own king stands on, the other side having a rook or a
 *  queen to use it, and no pawn of theirs on it either — and the engine's own
 *  line after the try USES it: within four moves of theirs a rook or queen of
 *  theirs lands on the file, or checks down it, while the king still stands
 *  there (bc8, OE2pJpVVzYw#54: "exf6 opens the e-file in front of your king"
 *  was said where the line castled and put White's own rook on that file;
 *  the empty file alone is no reason the engine prefers another move). The
 *  engine's own best keeps the standing cost without a use (`line` null):
 *  there it is what the move gives up, not why it loses to another. */
function opensKingFileReason(fen: string, m: Move, line: readonly string[] | null): WhyNotReason | null {
  if (m.piece !== 'p' || !m.captured) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m))) return null;
  const file = m.from[0];
  const grid = after.board().flat();
  const king = grid.find((p) => p && p.type === 'k' && p.color === m.color);
  if (!king || king.square[0] !== file) return null;
  if (grid.some((p) => p && p.type === 'p' && p.square[0] === file)) return null;
  if (!grid.some((p) => p && p.color !== m.color && (p.type === 'r' || p.type === 'q'))) return null;
  if (line === null) return { kind: 'opens-king-file', file, king: king.square, use: null };
  const b = boardOf(fen);
  if (!b || line[0] !== uciOf(m)) return null;
  for (let k = 0; k < Math.min(line.length, 8); k += 1) {
    const mv = play(b, line[k]);
    if (!mv) return null;
    if (mv.color === m.color) continue;
    const ks = b.board().flat().find((p) => p && p.type === 'k' && p.color === m.color)?.square;
    if (!ks || ks[0] !== file) return null;
    if ((mv.piece === 'r' || mv.piece === 'q') && mv.to[0] === file) return { kind: 'opens-king-file', file, king: king.square, use: dotted(mv.san, mv.color) };
  }
  return null;
}

/** No pawn of `side` can ever attack `sq` (none on a neighbouring file
 *  behind it). */
function noPawnCanKick(b: Chess, sq: Square, side: Color): boolean {
  const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]);
  for (const p of b.board().flat()) {
    if (!p || p.type !== 'p' || p.color !== side) continue;
    const pf = p.square.charCodeAt(0) - 97; const pr = Number(p.square[1]);
    if (Math.abs(pf - f) !== 1) continue;
    if (side === 'w' ? pr < r : pr > r) return false;
  }
  return true;
}

/** THE SQUARE HANDED OVER: the reply puts a knight or bishop on a square in
 *  the mover's half no pawn of the mover's can ever kick it from, a square the
 *  best move kept better guarded. */
function outpostReason(fen: string, m: Move, line: readonly string[], best: readonly string[] | null): WhyNotReason | null {
  const reply = line[1];
  if (!reply || !best?.length) return null;
  const post = boardAfter(fen, line.slice(0, 2));
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const bestBoard = boardAfter(fen, best.slice(0, 1));
  if (!post || !tryBoard || !bestBoard) return null;
  const sq = reply.slice(2, 4) as Square;
  if (tryBoard.get(sq) || post.inCheck()) return null;
  const p = post.get(sq);
  if (!p || (p.type !== 'n' && p.type !== 'b') || p.color === m.color) return null;
  const rank = Number(sq[1]);
  if (m.color === 'w' ? rank > 4 : rank < 5) return null;
  if (!noPawnCanKick(post, sq, m.color)) return null;
  if (tryBoard.attackers(sq, m.color).length >= bestBoard.attackers(sq, m.color).length) return null;
  return { kind: 'outpost', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(p.type), square: sq };
}

/** NO THREAT AFTER ALL: the try is a quiet move whose piece now lines up on a
 *  unit of theirs (directly or through a battery) it did not hit before, and
 *  taking on that unit with the move back wins nothing — it is guarded. */
function guardedReason(fen: string, m: Move): WhyNotReason | null {
  if (m.captured || m.san.includes('+') || m.san.includes('#')) return null;
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const asMover = asIfToMove(after.fen(), m.color);
  if (!asMover) return null;
  const again = boardOf(asMover);
  if (!again) return null;
  const them = other(m.color);
  const hitBefore = new Set<string>([...attacks(before, m.from), ...hitsThroughBattery(before, m.from)]);
  const kingAt = again.board().flat().find((p) => p && p.type === 'k' && p.color === them)?.square ?? null;
  const hits = [...attacks(again, m.to), ...hitsThroughBattery(again, m.to)].filter((t) => {
    const p = again.get(t);
    if (!p || p.color !== them || p.type === 'k' || hitBefore.has(t)) return false;
    // A piece worth hitting, or the pawn beside the king hit twice (a
    // battery: what looks like a threat).
    const besideKing = !!kingAt && p.type === 'p' && Math.abs(t.charCodeAt(0) - kingAt.charCodeAt(0)) <= 1 && Math.abs(Number(t[1]) - Number(kingAt[1])) <= 1;
    return value(p.type) >= 3 || (besideKing && again.attackers(t, m.color).length + hitsThroughBattery(again, m.to).filter((x) => x === t).length >= 2);
  });
  for (const t of hits) {
    // Only a unit the move really does not win: taking on it (the battery
    // behind the piece counted) wins nothing.
    if (legalSeeGainFor(asMover, t, m.color) > 0) continue;
    const g = lowestGuard(again, t, them);
    if (!g) continue;
    const gp = again.get(g);
    if (!gp || gp.type === 'k') continue;
    return { kind: 'guarded', target: name(again.get(t)!.type), targetSq: t, guard: name(gp.type), guardSq: g, pinBlock: pinBlockOf(after, m, t as Square, kingAt as Square | null), forward: forwardSafe(after.fen(), t as Square) };
  }
  return null;
}

/** A rook or queen standing in the other side's half: the squares it can step
 *  to without being won there and stay at least as far up the board. */
function forwardSafe(fen: string, t: Square): string[] {
  const b = boardOf(fen);
  const p = b?.get(t);
  if (!p || (p.type !== 'r' && p.type !== 'q')) return [];
  const up = (sq: string): number => (p.color === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  if (up(t) < 5) return [];
  return (pieceSafeSquares(fen, t) ?? []).filter((sq) => up(sq) >= up(t) && !b!.get(sq as Square)).sort();
}

/** The try's piece on `m.to` pins the unit on `t` to their king on `king`
 *  (a slider, the unit alone between them): their cheapest piece (never the
 *  king, never the pinned unit) that can step onto a square between the
 *  unit and the king, as SAN. */
function pinBlockOf(after: Chess, m: Move, t: Square, king: Square | null): string | null {
  if (!king || !['b', 'r', 'q'].includes(m.piece)) return null;
  const f = (s: string): number => s.charCodeAt(0) - 97; const r = (s: string): number => Number(s[1]) - 1;
  const df = Math.sign(f(king) - f(m.to)); const dr = Math.sign(r(king) - r(m.to));
  const fd = Math.abs(f(king) - f(m.to)); const rd = Math.abs(r(king) - r(m.to));
  if (!(fd === rd || fd === 0 || rd === 0)) return null;
  if ((fd === rd) !== (m.piece !== 'r') && m.piece !== 'q') return null;
  const path: Square[] = [];
  for (let x = f(m.to) + df, y = r(m.to) + dr; x !== f(king) || y !== r(king); x += df, y += dr) path.push(`${String.fromCharCode(97 + x)}${y + 1}` as Square);
  const occ = path.filter((s) => after.get(s));
  if (occ.length !== 1 || occ[0] !== t) return null;
  const between = path.slice(path.indexOf(t) + 1);
  if (!between.length || after.turn() === m.color) return null;
  const blocks = after.moves({ verbose: true }).filter((x) => x.piece !== 'k' && x.from !== t && between.includes(x.to) && !x.captured);
  if (!blocks.length) return null;
  blocks.sort((a, b) => value(a.piece) - value(b.piece) || (a.piece === 'p' ? 1 : 0) - (b.piece === 'p' ? 1 : 0));
  return `${after.turn() === 'b' ? '…' : ''}${blocks[0].san}`;
}

/** NOT A TRAP (his "Re4 would not trap the queen: it still has d6"): the
 *  try newly hits their queen or rook with a cheaper piece, the piece has
 *  only one or two squares left where nothing cheaper takes it and nothing
 *  takes it for free, and the line's reply walks it to one of them. */
function escapesReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const reply = line[1];
  if (!reply || m.san.includes('+')) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  if (!tryBoard) return null;
  const from = reply.slice(0, 2) as Square; const to = reply.slice(2, 4) as Square;
  const piece = tryBoard.get(from);
  if (m.piece === 'k' || !piece || piece.color === m.color || (piece.type !== 'q' && piece.type !== 'r') || tryBoard.get(to)) return null;
  if (value(m.piece) >= value(piece.type) || !attacks(tryBoard, m.to).includes(from)) return null;
  const before = boardOf(fen);
  if (before && attacks(before, m.from).includes(from)) return null;
  const safe = safeSquares(tryBoard, from);
  if (safe.length === 0 || safe.length > 2 || !safe.includes(to)) return null;
  return { kind: 'escapes', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(piece.type), from, to, safe };
}

/** The quiet squares the piece on `sq` can step to where no cheaper unit of
 *  the other side hits it and it is not hit unguarded. */
function safeSquares(b: Chess, sq: Square): Square[] {
  const p = b.get(sq);
  if (!p) return [];
  const asMover = asIfToMove(b.fen(), p.color);
  const c = asMover ? boardOf(asMover) : null;
  if (!c) return [];
  const out: Square[] = [];
  for (const mv of c.moves({ square: sq, verbose: true })) {
    if (mv.captured) continue;
    const after = new Chess(c.fen()); after.move(mv);
    const hitters = after.attackers(mv.to, other(p.color));
    if (hitters.length === 0) { out.push(mv.to); continue; }
    const cheaper = hitters.some((h) => value(after.get(h)?.type ?? 'k') < value(p.type));
    const guarded = after.attackers(mv.to, p.color).length > 0;
    if (!cheaper && guarded) out.push(mv.to);
  }
  return out;
}

/** THE TRY THAT HITS A PIECE, AND ITS ANSWER: the try attacks a piece of the
 *  other side; the line's reply moves that piece (not a capture), and from its
 *  new square it still hits a unit of the try's side — or still pins one. */
/** The bound on what a try that can wait may cost (`can-wait`). */
export const CAN_WAIT_MAX_CP = 60;
function canWaitReason(fen: string, m: Move, line: readonly string[], costCp: number): WhyNotReason | null {
  // A piece move: a pawn push is a commitment its own reasons answer (a lever).
  if (costCp < 1 || costCp > CAN_WAIT_MAX_CP || m.captured || m.san.includes('+') || m.piece === 'p') return null;
  const reply = line[1];
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!reply || !tryBoard || !post) return null;
  const from = reply.slice(0, 2) as Square; const to = reply.slice(2, 4) as Square;
  const piece = tryBoard.get(from);
  if (!piece || piece.color === m.color || piece.type === 'k' || tryBoard.get(to)) return null;
  if (!attacks(tryBoard, m.to).includes(from)) return null;
  const before = boardOf(fen);
  if (before && attacks(before, m.from).includes(from)) return null;
  // The retreat hits nothing of the try's side worth a minor.
  if (attacks(post, to).some((t) => { const p = post.get(t); return !!p && p.color === m.color && p.type !== 'k' && value(p.type) >= 3; })) return null;
  // What else it hits: a piece, or a unit nothing guards.
  const also = attacks(tryBoard, m.to).filter((t) => { const p = tryBoard.get(t); return t !== from && !!p && p.color === piece.color && p.type !== 'k' && (value(p.type) >= 3 || tryBoard.attackers(t as Square, piece.color).length === 0); }).map((t) => ({ piece: name(tryBoard.get(t)!.type), square: t }));
  const homeward = (sq: Square): number => (piece.color === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  const back = homeward(to) < homeward(from);
  return { kind: 'can-wait', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(piece.type), from, to, also, back };
}

function metReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const reply = line[1];
  if (!reply || m.san.includes('+')) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!tryBoard || !post) return null;
  const from = reply.slice(0, 2) as Square; const to = reply.slice(2, 4) as Square;
  const piece = tryBoard.get(from);
  if (!piece || piece.color === m.color || post.get(to)?.color !== piece.color) return null;
  if (tryBoard.get(to)) return null;
  // The try hit it (the moved piece, newly).
  if (!attacks(tryBoard, m.to).includes(from)) return null;
  const before = boardOf(fen);
  if (before && attacks(before, m.from).includes(from)) return null;
  const hits = attacks(post, to).filter((t) => { const p = post.get(t); return !!p && p.color === m.color && p.type !== 'k' && value(p.type) >= 3; });
  // the pin is the one pin finder's (pinGeometry.findPins), never a private ray walk
  const pinnedSet = new Set(findPins(post, to).map((p) => p.involvedSquares[1]));
  const pinned = hits.find((t) => pinnedSet.has(t)) ?? null;
  const hit = pinned ?? hits.sort((x, y) => value(post.get(y)!.type) - value(post.get(x)!.type))[0] ?? null;
  if (!hit) return null;
  return { kind: 'met', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(piece.type), from, to, hits: { piece: name(post.get(hit)!.type), square: hit }, pin: !!pinned };
}

/** THE CHECK THAT FORKS, BLOCKED: the try checks and hits a piece; the reply
 *  blocks the check and the piece is safe after it. */
function blockGuardReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!m.san.includes('+')) return null;
  const reply = line[1];
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!reply || !tryBoard || !post) return null;
  const rm = ((): Move | null => { const c = new Chess(tryBoard.fen()); return play(c, reply); })();
  if (!rm || rm.piece === 'k' || rm.captured) return null;
  const hit = attacks(tryBoard, m.to).find((t) => { const p = tryBoard.get(t); return !!p && p.color !== m.color && p.type !== 'k' && value(p.type) >= 3; });
  if (!hit) return null;
  if (legalSeeGainFor(asIfToMove(post.fen(), m.color) ?? post.fen(), hit, m.color) > 0) return null;
  if (!post.attackers(hit, other(m.color)).includes(rm.to)) return null;
  return { kind: 'block-guard', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(tryBoard.get(hit)!.type), square: hit };
}

/** THE CHECK EASILY BLOCKED (his "Bb5+ is easily blocked by …Nc6"): the
 *  reply interposes a minor piece straight off its home square — the block
 *  develops it. */
function blockDevelopsReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!m.san.includes('+') || m.san.includes('#')) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  if (!tryBoard || !line[1]) return null;
  const rm = ((): Move | null => { const c = new Chess(tryBoard.fen()); return play(c, line[1]); })();
  if (!rm || rm.captured || (rm.piece !== 'n' && rm.piece !== 'b')) return null;
  if (rm.from[1] !== (rm.color === 'w' ? '1' : '8')) return null;
  // it blocks: the checker no longer gives check after it
  const post = boardAfter(fen, line.slice(0, 2));
  if (!post || post.inCheck()) return null;
  const king = tryBoard.board().flat().find((p) => p && p.type === 'k' && p.color === rm.color);
  if (!king || !tryBoard.attackers(king.square, m.color).includes(m.to)) return null;
  return { kind: 'block-develops', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(rm.piece) };
}

/** CASTLING INTO A HOOK (his "queenside castling is bad: c6 is a hook for
 *  b4-b5"): after the castling try, a pawn in front of the king is a hook a
 *  pawn of theirs can reach and capture (the one hook read, `pawnHook`),
 *  where the king did not stand behind one before. */
function castlesIntoHookReason(fen: string, m: Move): WhyNotReason | null {
  if (!m.san.startsWith('O-O')) return null;
  const them = other(m.color);
  const b = boardOf(fen);
  if (!b || !play(b, uciOf(m))) return null;
  if (pawnHook(fen, them)) return null;
  const h = pawnHook(b.fen(), them);
  return h ? { kind: 'castles-into-hook', hook: h.hook, pawn: h.pawn, contact: h.contact } : null;
}

/** THE HOOK A PAWN MOVE HANDS THEM (his "g3 would badly weaken White's
 *  king"): the one hook-made read (`hookCreated`). */
function makesHookReason(fen: string, m: Move): WhyNotReason | null {
  if (m.piece !== 'p') return null;
  const h = hookCreated(fen, m.san);
  if (!h) return null;
  const b = boardOf(fen);
  if (!b || !play(b, uciOf(m))) return null;
  const full = pawnHook(b.fen(), other(m.color));
  return full ? { kind: 'castles-into-hook', hook: full.hook, pawn: full.pawn, contact: full.contact, pawnMove: true } : null;
}

/** THE TRY THAT DOES NOTHING AGAINST THE THREAT (his "…Rc8 does nothing
 *  against the threat"): before it, a piece of the mover's was already
 *  hanging (the one must-defend read, `mustDefendPieces`); the try neither
 *  moves it nor saves it, and their reply takes it. */
function ignoresThreatReason(fen: string, m: Move, line: readonly string[], best: readonly string[] | null): WhyNotReason | null {
  if (!line[1]) return null;
  const hanging = mustDefendPieces(fen, m.color);
  if (hanging.length === 0) return null;
  const takes = line[1].slice(2, 4);
  const h = hanging.find((x) => x.square === takes && x.square !== m.from);
  if (!h || m.captured) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  if (!tryBoard || !mustDefendPieces(tryBoard.fen(), m.color).some((x) => x.square === h.square)) return null;
  // A threat the engine's own best move does not meet either is no reason
  // this try falls short (Y-a6 5…Nh6: the gambit pawn on d4 falls after the
  // best …Na5 too) — the try's real fault is elsewhere.
  if (best && best[0] && best[0] !== uciOf(m)) {
    const bestBoard = boardAfter(fen, best.slice(0, 1));
    if (bestBoard && mustDefendPieces(bestBoard.fen(), m.color).some((x) => x.square === h.square)) return null;
  }
  return { kind: 'ignores-threat', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(h.piece), square: h.square };
}

/** THE PAWN CAPTURE THAT DOUBLES (his "recapturing with the pawn looks more
 *  natural" — and costs the structure): a pawn takes onto a file where
 *  another pawn of the mover's already stands. */
function doublesReason(fen: string, m: Move): WhyNotReason | null {
  if (m.piece !== 'p' || !m.captured) return null;
  const b = boardOf(fen);
  if (!b) return null;
  const file = m.to[0];
  const stacked = b.board().flat().some((c) => c && c.type === 'p' && c.color === m.color && c.square[0] === file);
  return stacked ? { kind: 'doubles', file } : null;
}

/** THE RETREAT THAT LOSES TIME (his "retreating the bishop to e7 just
 *  wastes time", "Bd3 despite losing a tempo"): in the opening a knight or
 *  bishop steps back toward its own side, nothing hits it where it stood, and
 *  another minor of the mover's is still on its home square. */
function retreatTempoReason(fen: string, m: Move): WhyNotReason | null {
  if ((m.piece !== 'n' && m.piece !== 'b') || m.captured) return null;
  if (Number(fen.split(' ')[5] ?? '99') > 14) return null;
  const back = m.color === 'w' ? Number(m.to[1]) < Number(m.from[1]) : Number(m.to[1]) > Number(m.from[1]);
  if (!back) return null;
  const b = boardOf(fen);
  if (!b || b.inCheck() || b.attackers(m.from as Square, other(m.color)).length > 0) return null;
  const homeRank = m.color === 'w' ? '1' : '8';
  const homes: Record<string, string[]> = { n: ['b', 'g'], b: ['c', 'f'] };
  for (const t of ['n', 'b']) for (const f of homes[t]) {
    const sq = `${f}${homeRank}` as Square;
    const c = b.get(sq);
    if (c && c.color === m.color && c.type === t && sq !== m.from) return { kind: 'retreat-tempo', piece: name(m.piece), home: { piece: name(t), square: sq } };
  }
  return null;
}

/** THE PIECE THE REPLY TRAPS (his "…exd4 is met by Bf4, trapping the c7
 *  queen"): after their reply a piece of the mover's — not the one that was
 *  just taken — has no way out (`trappedAt`), it was not trapped before the
 *  reply, and the line takes it. */
function trappedByReplyReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!line[1]) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!tryBoard || !post) return null;
  // a reply that takes a piece is the material reason, said by the loss walker
  const took = tryBoard.get(line[1].slice(2, 4) as Square);
  if (took && took.color === m.color && value(took.type) >= 3) return null;
  for (const c of post.board().flat()) {
    if (!c || c.color !== m.color || value(c.type) < 3 || c.type === 'k') continue;
    if (!trappedAt(post.fen(), c.square) || trappedAt(tryBoard.fen(), c.square)) continue;
    if (!lineTakesPiece(post.fen(), c.square, line.slice(2))) continue;
    return { kind: 'gets-trapped', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(c.type), square: c.square };
  }
  return null;
}

/** THE SKEWER IT RUNS INTO (his "after Kxe7, Bxg5+ skewers the king and the
 *  d8 queen"): their reply checks with a rook, bishop or queen, and behind the
 *  king on the same line stands a piece of the mover's the king will leave. */
function skewerReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!line[1]) return null;
  const post = boardAfter(fen, line.slice(0, 2));
  if (!post || !post.inCheck()) return null;
  const to = line[1].slice(2, 4) as Square;
  const ch = post.get(to);
  if (!ch || ch.color === m.color || !['r', 'b', 'q'].includes(ch.type)) return null;
  const king = post.board().flat().find((p) => p && p.type === 'k' && p.color === m.color);
  if (!king || !post.attackers(king.square, ch.color).includes(to)) return null;
  const df = Math.sign(king.square.charCodeAt(0) - to.charCodeAt(0)); const dr = Math.sign(Number(king.square[1]) - Number(to[1]));
  for (let f = king.square.charCodeAt(0) + df, r = Number(king.square[1]) + dr; f >= 97 && f <= 104 && r >= 1 && r <= 8; f += df, r += dr) {
    const sq = `${String.fromCharCode(f)}${r}` as Square;
    const c = post.get(sq);
    if (!c) continue;
    if (c.color !== m.color || value(c.type) < 3) return null;
    // the ONE skewer rule (pinGeometry.isRealSkewer) and the ONE classifier name it
    if (!isRealSkewer(post, to, king.square, sq)) return null;
    const tryFen = boardAfter(fen, line.slice(0, 1))?.fen();
    if (!tryFen || detectTacticType(tryFen, line[1], line.slice(1)) !== 'skewer') return null;
    // the line goes on to take it
    if (!line.slice(2).some((u, i) => i % 2 === 1 && u.slice(2, 4) === sq)) return null;
    return { kind: 'skewer', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(c.type), square: sq };
  }
  return null;
}

/** THE QUEEN THAT ABANDONS THE KING (his "Qg4 abandons the king; keep the
 *  queen close"): a queen move from next to its own king to four or more
 *  squares away, and their side gives check within the line's next moves. */
function leavesKingReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (m.piece !== 'q') return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const king = b.board().flat().find((p) => p && p.type === 'k' && p.color === m.color);
  if (!king) return null;
  const dist = (a: string, c: string): number => Math.max(Math.abs(a.charCodeAt(0) - c.charCodeAt(0)), Math.abs(Number(a[1]) - Number(c[1])));
  if (dist(m.from, king.square) > 2 || dist(m.to, king.square) < 4) return null;
  // a queen simply taken is the material reason, said by the loss walker
  if (line.slice(1).some((u, i) => i % 2 === 0 && u.slice(2, 4) === m.to)) return null;
  const sans = sansOf(fen, line.slice(0, 5));
  for (let j = 1; j < sans.length; j += 2) {
    if (sans[j]?.includes('+')) return { kind: 'leaves-king', check: sans[j], moves: sans.slice(1, j) };
  }
  return null;
}

/** THE LINE THE TRADE OPENS (his "…a6 fails because axb5 axb5 drops the
 *  a8 rook"): in the first moves of the line, a rook, bishop or queen of
 *  theirs takes a piece of the mover's down a line a pawn stood on at the
 *  start — the pawn trades opened it. */
function opensLineReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  let start: Chess;
  try { start = new Chess(fen); } catch { return null; }
  for (let j = 1; j < Math.min(line.length, 6); j += 2) {
    const b = boardAfter(fen, line.slice(0, j));
    if (!b) return null;
    const x = ((): Move | null => { const c = new Chess(b.fen()); return play(c, line[j]); })();
    if (!x || !x.captured || !['r', 'b', 'q'].includes(x.piece) || x.color === m.color || value(x.captured) < 3) continue;
    if (line[j - 1]?.slice(2, 4) === x.to) continue; // a recapture is a trade, not a line opened
    const df = Math.sign(x.to.charCodeAt(0) - x.from.charCodeAt(0)); const dr = Math.sign(Number(x.to[1]) - Number(x.from[1]));
    let opened = false;
    for (let f = x.from.charCodeAt(0) + df, r = Number(x.from[1]) + dr; `${String.fromCharCode(f)}${r}` !== x.to; f += df, r += dr) {
      if (start.get(`${String.fromCharCode(f)}${r}` as Square)?.type === 'p') { opened = true; break; }
    }
    if (!opened || j < 2) continue;
    const sans = sansOf(fen, line.slice(0, j + 1));
    return { kind: 'opens-line', moves: sans.slice(1, j), taker: sans[j] ?? '', piece: name(x.captured), square: x.to };
  }
  return null;
}

/** THE PIN IT WALKS INTO (his "…Nd6 would walk into a pin"): their reply
 *  is a bishop, rook or queen move that pins a piece of the mover's — to its
 *  king, or to a bigger piece behind — that was not pinned before. */
function pinReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!line[1]) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!tryBoard || !post) return null;
  // the moved piece steps onto a line already held by their slider
  const startPins = new Set(findPins(new Chess(fen)).map((p) => p.involvedSquares[1]));
  for (const p of findPins(tryBoard)) {
    const [pinnerSq, pinnedSq, behindSq] = p.involvedSquares;
    const pr = tryBoard.get(pinnerSq as Square); const behind = tryBoard.get(behindSq as Square);
    if (pinnedSq !== m.to || !pr || !behind || pr.color === m.color || behind.color !== m.color || startPins.has(pinnedSq) || value(m.piece) < 3) continue;
    if (behind.type !== 'k' && value(behind.type) <= value(m.piece)) continue;
    return { kind: 'walks-into-pin', reply: '', pinner: name(pr.type), pinnerSq, piece: name(m.piece), square: m.to, behind: name(behind.type), behindSq };
  }
  // a reply that takes a piece is the material reason, said by the loss walker
  const took = tryBoard.get(line[1].slice(2, 4) as Square);
  if (took && took.color === m.color && value(took.type) >= 3) return null;
  const to = line[1].slice(2, 4) as Square;
  if (post.isCheckmate()) return null;
  const pinner = post.get(to);
  if (!pinner || pinner.color === m.color || !['b', 'r', 'q'].includes(pinner.type)) return null;
  const before = new Set(findPins(tryBoard).map((p) => p.involvedSquares[1]));
  for (const p of findPins(post, to)) {
    const [, pinnedSq, behindSq] = p.involvedSquares;
    const pinned = post.get(pinnedSq as Square);
    const behind = post.get(behindSq as Square);
    if (!pinned || !behind || pinned.color !== m.color || behind.color !== m.color || before.has(pinnedSq) || value(pinned.type) < 3) continue;
    if (behind.type !== 'k' && value(behind.type) <= value(pinned.type)) continue;
    // the try's doing: the same reply on the board before it pins nothing
    const asThem = asIfToMove(fen, other(m.color));
    const pre = asThem ? boardOf(asThem) : null;
    if (pre && play(pre, line[1]) && findPins(pre, to).some((q) => q.involvedSquares[1] === pinnedSq)) continue;
    return { kind: 'walks-into-pin', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', pinner: name(pinner.type), pinnerSq: to, piece: name(pinned.type), square: pinnedSq, behind: name(behind.type), behindSq };
  }
  return null;
}

/** THE DISCOVERED CHECK IT RUNS INTO (his "Kxf7 fails to fxe7+, a
 *  discovered check"): their reply moves a piece off a line and another of
 *  their pieces gives the check, so the mover must answer the king and the
 *  piece that moved is free. Said only where the line goes on to win. */
function discoveredReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const d = discoveredAt(fen, m, line, 1);
  if (!d) return null;
  return { kind: 'discovered', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', checker: d.checker, checkerSq: d.checkerSq, took: d.took };
}

/** THE LURE (his "…Ngf6 first, and Bxf7+ and Nxe5+ recovers with interest",
 *  "…Nxe4 fails to Bxf7+ Kxf7 Nxe5+"): their first reply takes with check
 *  and the king has to take back, and that walks the king into a check that
 *  is also a tactic — a fork, a discovered or a double check, as the one
 *  classifier (`detectTacticType`) names it — and the line ends with them
 *  ahead of where they stood before the try. */
function lureReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!lureFirst(fen, line) || !line[3]) return null;
  const pre = boardAfter(fen, line.slice(0, 3));
  const post = boardAfter(fen, line.slice(0, 4));
  if (!pre || !post || !post.inCheck()) return null;
  const named = detectTacticType(pre.fen(), line[3], line.slice(3));
  const rm = play(new Chess(pre.fen()), line[3]);
  if (!rm) return null;
  // Not named a tactic by the classifier: still the check that also hits
  // the piece the line takes next (a board fact, no motif named).
  const motif = named === 'fork' ? 'fork' : named === 'discovered_check' || named === 'discovered_attack' ? 'discovered' : named === 'double_check' ? 'double' : 'hits';
  const king = post.board().flat().find((p) => p && p.type === 'k' && p.color === m.color);
  const double = !!king && post.attackers(king.square, rm.color).length >= 2;
  // What the check hits besides the king (the fork's other target): the
  // piece the line takes next.
  const nextU: string = line[5] ?? '';
  const before5 = nextU ? boardAfter(fen, line.slice(0, 5)) : null;
  const victim = before5 ? before5.get(nextU.slice(2, 4) as Square) : null;
  const taker = before5 ? before5.get(nextU.slice(0, 2) as Square) : null;
  const winSq = nextU.slice(2, 4) as Square;
  const wins = victim && taker && victim.color === m.color && taker.color !== m.color && victim.type !== 'p' && victim.type !== 'k'
    ? { piece: name(victim.type), square: winSq } : null;
  if (motif === 'hits' && !(wins && nextU.slice(0, 2) === rm.to && attacks(post, rm.to).includes(winSq))) return null;
  // With interest: at the line's quiet end the other side is up on the
  // board before the try.
  const quiet = quietBalance(fen, line, 6, other(m.color));
  if (quiet === null || quiet < 1) return null;
  const sans = sansOf(fen, line.slice(0, 4));
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const r1 = tryBoard ? play(new Chess(tryBoard.fen()), line[1]) : null;
  const sac = !!r1 && value(r1.piece) > value(r1.captured ?? 'p');
  return { kind: 'lure', sac, lure: sans[1] ?? '', take: sans[2] ?? '', reply: sans[3] ?? '', motif: double ? 'double' : motif, took: rm.captured ? name(rm.captured) : null, wins, up: quiet };
}

/** Material of `side` minus the other's at the first quiet point of the line
 *  from ply `from` on (no capture next), against the board before the line;
 *  null when the line ends mid-exchange. */
function quietBalance(fen: string, line: readonly string[], from: number, side: Color): number | null {
  const bal = (b: Chess): number => b.board().flat().reduce((t, p) => t + (p && p.type !== 'k' ? (p.color === side ? 1 : -1) * value(p.type) : 0), 0);
  const start = boardOf(fen);
  if (!start) return null;
  for (let j = from; j <= Math.min(line.length, from + 4); j += 1) {
    const b = boardAfter(fen, line.slice(0, j));
    if (!b) return null;
    const nx = line[j];
    if (!nx) return j === line.length ? null : null;
    if (!b.get(nx.slice(2, 4) as Square)) return bal(b) - bal(start);
  }
  return null;
}

/** The line's move at `k` (theirs) uncovers a check on the mover's king, as
 *  the one classifier (`detectTacticType`) names it. */
function discoveredAt(fen: string, m: Move, line: readonly string[], k: number): { checker: string; checkerSq: Square; took: string | null } | null {
  if (!line[k]) return null;
  const pre = boardAfter(fen, line.slice(0, k));
  if (!pre) return null;
  const rm = ((): Move | null => { const c = new Chess(pre.fen()); return play(c, line[k]); })();
  const post = boardAfter(fen, line.slice(0, k + 1));
  if (!rm || !post || !post.inCheck() || rm.color === m.color) return null;
  const king = post.board().flat().find((p) => p && p.type === 'k' && p.color === m.color);
  if (!king) return null;
  const checkers = post.attackers(king.square, rm.color);
  if (checkers.includes(rm.to) && checkers.length === 1) return null;
  if (checkers.length === 0) return null;
  const checkerSq = checkers.find((c) => c !== rm.to) ?? checkers[0];
  const named = detectTacticType(pre.fen(), line[k], line.slice(k));
  if (named !== 'discovered_check' && named !== 'double_check' && named !== 'discovered_attack') return null;
  const cp = post.get(checkerSq);
  return cp ? { checker: name(cp.type), checkerSq, took: rm.captured ? name(rm.captured) : null } : null;
}

/** Their first reply takes with check and the king takes back (the lure). */
function lureFirst(fen: string, line: readonly string[]): boolean {
  if (!line[1] || !line[2] || line[2].slice(2, 4) !== line[1].slice(2, 4)) return false;
  const pre = boardAfter(fen, line.slice(0, 1));
  const r1 = pre ? play(new Chess(pre.fen()), line[1]) : null;
  if (!r1 || !r1.captured || !/\+/.test(r1.san)) return false;
  const mid = boardAfter(fen, line.slice(0, 2));
  return mid?.get(line[2].slice(0, 2) as Square)?.type === 'k';
}

/** THE GRAB THAT TRAPS THE GRABBER (his "grabbing h2 is bad: e5 comes and
 *  the bishop is trapped"): a piece takes, and on the square it took — at
 *  once, or after their reply — it has no way out (`trappedAt`), and the line
 *  does take it. */
function grabTrappedReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!m.captured || !['n', 'b', 'r', 'q'].includes(m.piece)) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  if (!tryBoard) return null;
  const took = name(m.captured);
  if (trappedAt(tryBoard.fen(), m.to) && lineTakesPiece(fen, m.from, line)) return { kind: 'grab-trapped', reply: '', piece: name(m.piece), square: m.to, took };
  // stranded deep in their camp: every square it can go to loses it, and the line takes it
  if ((m.piece === 'n' || m.piece === 'b') && strandedAt(tryBoard.fen(), m.to) && lineTakesPiece(fen, m.from, line)) return { kind: 'grab-trapped', reply: '', piece: name(m.piece), square: m.to, took, stranded: true };
  if (!line[1] || line[1].slice(2, 4) === m.to) return null;
  const post = boardAfter(fen, line.slice(0, 2));
  if (!post || post.get(m.to as Square)?.type !== m.piece) return null;
  if (!lineTakesPiece(fen, m.from, line)) return null;
  // trapped at once after the reply, or one move later (…Bxh2 g3 then Kg2:
  // the reply shut the door, the king comes to take it)
  const later = line[3] && line[2]?.slice(0, 2) !== m.to ? boardAfter(fen, line.slice(0, 4)) : null;
  const trapped = !!trappedAt(post.fen(), m.to) || (!!later && later.get(m.to as Square)?.type === m.piece && !!trappedAt(later.fen(), m.to));
  if (!trapped) return null;
  return { kind: 'grab-trapped', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', piece: name(m.piece), square: m.to, took };
}

/** THE CHECK THAT ONLY CHASES (his "Rf1+ lets the king run"): a direct check
 *  the king answers by stepping away (said for a try the engine rates lower). */
function kingRunsReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (!m.san.includes('+') || m.san.includes('#')) return null;
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  if (!tryBoard || !line[1]) return null;
  const king = tryBoard.board().flat().find((p) => p && p.type === 'k' && p.color !== m.color);
  if (!king || !tryBoard.attackers(king.square, m.color).includes(m.to) || line[1].slice(0, 2) !== king.square) return null;
  const rm = ((): Move | null => { const c = new Chess(tryBoard.fen()); return play(c, line[1]); })();
  if (!rm || rm.captured) return null;
  // NOT "ONLY" WHEN THE CHECK WINS SOMETHING (mirror 6si #6: Ng5+ …Kg8 and
  // the knight takes on e6). After the king steps, the checking piece hits a
  // unit it wins by the exchange count: the check gained a target.
  const after = boardAfter(fen, line.slice(0, 2));
  if (after) {
    const c = new Chess(after.fen());
    const wins = c.moves({ square: m.to, verbose: true }).some((x) => !!x.captured && legalSeeGainFor(after.fen(), x.to as Square, m.color) > 0);
    if (wins) return null;
    // NOR WHEN THE CHECK OPENS AN ATTACK THAT WINS (mirror 6si v2 #4: Ba3+
    // …Kd8 Ne6+ and Nxf8): over the mover's next two moves of the line, once
    // the king has stepped, the mover comes out at least a pawn up, or mates.
    const rest = boardAfter(fen, line.slice(0, 6));
    if (rest && line.length > 2 && (rest.isCheckmate() || (m.color === 'w' ? 1 : -1) * (materialBalance(rest.fen()) - materialBalance(after.fen())) >= 1)) return null;
    // …nor when the check gains the move: the mover's next move of the line
    // (not a king move) gives check again, wins material by the exchange
    // count, or hits a PIECE (never a pawn) worth more or unguarded — and is
    // not the checker going back where it came from (Ba3+ …Kd7 Bc5, hitting the queen on b6).
    if (line[2]) {
      const nb = new Chess(after.fen());
      const nm = play(nb, line[2]);
      if (nm && nm.color === m.color && nm.piece !== 'k' && !(nm.from === m.to && nm.to === m.from)) {
        const them: Color = m.color === 'w' ? 'b' : 'w';
        const hitsPiece = nb.board().flat().some((x) => !!x && x.color === them && x.type !== 'k' && x.type !== 'p'
          && nb.attackers(x.square, m.color).includes(nm.to)
          && (nb.attackers(x.square, them).length === 0 || (MATERIAL_VALUE[x.type] ?? 0) > (MATERIAL_VALUE[nm.piece] ?? 0)));
        if (nm.san.includes('+') || (!!nm.captured && legalSeeGainFor(after.fen(), nm.to as Square, m.color) > 0) || hitsPiece) return null;
      }
    }
  }
  return { kind: 'king-runs', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', to: rm.to };
}

/** THE DISCOVERED CHECK THAT FIZZLES: the try uncovers a check (another piece
 *  gives it), the reply steps the king out, and nothing is won. */
function kingStepsReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const reply = line[1];
  const tryBoard = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  if (!reply || !tryBoard || !post || !tryBoard.inCheck()) return null;
  const king = tryBoard.board().flat().find((p) => p && p.type === 'k' && p.color !== m.color);
  if (!king || tryBoard.attackers(king.square, m.color).includes(m.to)) return null;
  if (reply.slice(0, 2) !== king.square) return null;
  const kt = reply.slice(2, 4) as Square;
  const hit = attacks(post, kt).includes(m.to) && post.get(m.to)?.color === m.color ? { piece: name(post.get(m.to)!.type), square: m.to } : null;
  return { kind: 'king-steps', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', hits: hit };
}

/** THE LINE WINS SOMETHING: the one cost walker's refutation of the try
 *  against the engine's best (a pawn or more, the line named per
 *  `lineTrust`), in its own words — null when the line proves no loss. */
function lossReason(fen: string, uci: string, student: Color, reads: readonly WeighRead[], played = false): WhyNotReason | null {
  const r = refutationOf({ fen, uci, student, reads, priorMove: null, rating: null });
  if (!r?.because) return null;
  // A PIECE SIMPLY GIVEN AWAY IS NO TRY (the material refuter's own rule):
  // the first reply takes the piece that moved, a rook's worth or more. The
  // move PLAYED is said all the same: it was made, and it drops the piece.
  if (!played && !r.reason.mate && r.reason.plies[0]?.uci.slice(2, 4) === uci.slice(2, 4) && r.reason.netForWinner >= 4) return null;
  return { kind: 'loses', because: r.because };
}

/** THE LEVER: the try pushes a pawn, and their first or second move in the
 *  line is a pawn move that attacks it where it stands. */
function leverReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (m.piece !== 'p' || m.captured) return null;
  for (const k of [1, 3]) {
    const u = line[k];
    const pre = boardAfter(fen, line.slice(0, k));
    const post = boardAfter(fen, line.slice(0, k + 1));
    if (!u || !pre || !post) break;
    if (pre.get(u.slice(2, 4) as Square)) break;
    const p = post.get(u.slice(2, 4) as Square);
    if (!p || p.type !== 'p') continue;
    if (post.get(m.to)?.color !== m.color || post.get(m.to)?.type !== 'p') break;
    if (!attacks(post, u.slice(2, 4) as Square).includes(m.to)) continue;
    return { kind: 'lever', replies: sansOf(fen, line.slice(0, k + 1)).filter((_, j) => j % 2 === 1), square: m.to };
  }
  return null;
}

/** THE DOUBLE ATTACK: the reply (not a capture, not a check) newly hits two
 *  units of the mover's, and the mover's next move in the line answers one of
 *  them (moves it, or cuts the line, or adds a guard). */
function doubleReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const reply = line[1]; const answer = line[2];
  const pre = boardAfter(fen, line.slice(0, 1));
  const post = boardAfter(fen, line.slice(0, 2));
  const next = boardAfter(fen, line.slice(0, 3));
  if (!reply || !answer || !pre || !post || !next || post.inCheck()) return null;
  if (pre.get(reply.slice(2, 4) as Square)) return null;
  const to = reply.slice(2, 4) as Square;
  const by = post.get(to);
  if (!by || by.type === 'p' || by.type === 'k') return null;
  const before = new Set(attacks(pre, reply.slice(0, 2) as Square));
  const hit = attacks(post, to).filter((t) => { const p = post.get(t); return !!p && p.color === m.color && p.type !== 'k' && !before.has(t); });
  if (hit.length < 2) return null;
  const answered = hit.some((t) => answer.slice(0, 2) === t || !attacks(next, to).includes(t) || next.attackers(t, m.color).length > post.attackers(t, m.color).length);
  if (!answered) return null;
  return { kind: 'double', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', targets: hit.map((t) => ({ piece: name(post.get(t)!.type), square: t })) };
}

/** THE CHECK THAT MOVES THE KING: the reply gives check to a king that could
 *  still castle and the mover's next move in the line is a king step — the
 *  king walks, castling gone. */
function checkKingReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  const post = boardAfter(fen, line.slice(0, 2));
  const kmove = line[2];
  if (!post || !post.inCheck() || !kmove) return null;
  const k = post.get(kmove.slice(0, 2) as Square);
  if (!k || k.type !== 'k' || k.color !== m.color) return null;
  // A king that could still castle: the walk costs it that.
  const rights = fen.split(' ')[2] ?? '-';
  if (!(m.color === 'w' ? /[KQ]/ : /[kq]/).test(rights)) return null;
  if (Math.abs(kmove.charCodeAt(0) - kmove.charCodeAt(2)) > 1) return null;
  // "Has to walk" only when the check leaves nothing but king moves: a check
  // that can be blocked or taken (…Bb4+ met by c3) costs no castling.
  if (post.moves({ verbose: true }).some((r) => r.piece !== 'k')) return null;
  return { kind: 'check-king', reply: sansOf(fen, line.slice(0, 2))[1] ?? '', king: kmove.slice(2, 4) };
}

/** LEFT LOOSE WHERE IT LANDS: nothing of the mover's guards the piece the
 *  try moved on its new square, and the other side has a quiet move that hits
 *  it there from a square the mover cannot take on for free. */
/** THE PIECE LEFT TO BE TAKEN (the move played only): the line's first
 *  reply captures the piece that moved, and that capture wins material on its
 *  own (the exchange on that square nets them something). */
function hangsReason(fen: string, m: Move, line: readonly string[]): WhyNotReason | null {
  if (m.piece === 'k' || line[0] !== uciOf(m) || !line[1] || line[1].slice(2, 4) !== m.to) return null;
  const after = boardOf(fen);
  if (!after || !play(after, line[0])) return null;
  const them = other(m.color);
  // A capture taken back is a trade, not a piece left to be taken: what they
  // win on the square must beat what the move itself took (1671 …Nxc3 bxc3).
  if (legalSeeGainFor(after.fen(), m.to, them) <= value(m.captured ?? '')) return null;
  const reply = boardOf(after.fen());
  const r = reply ? play(reply, line[1]) : null;
  if (!r) return null;
  return { kind: 'hangs', piece: name(m.piece), square: m.to, taker: dotted(r.san, them) };
}

/** THE CHECK THAT IS SIMPLY TAKEN (his "Rh8+ looks dangerous, but …Bxh8"):
 *  a rook or queen checks from a square beside or two from their king, and
 *  their cheapest capture of it wins the exchange (static, two points or
 *  more). The sacrifice a player weighs because it is a check at the king. */
function checkTakenReason(fen: string, m: Move): WhyNotReason | null {
  if (!m.san.includes('+') || (m.piece !== 'r' && m.piece !== 'q')) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m))) return null;
  const them = other(m.color);
  const king = after.board().flat().find((p) => p && p.type === 'k' && p.color === them);
  if (!king) return null;
  const dist = Math.max(Math.abs(king.square.charCodeAt(0) - m.to.charCodeAt(0)), Math.abs(Number(king.square[1]) - Number(m.to[1])));
  if (dist > 2) return null;
  if (legalSeeGainFor(after.fen(), m.to, them) - value(m.captured ?? '') < 2) return null;
  const takes = after.moves({ verbose: true }).filter((x) => x.to === m.to && x.captured).sort((x, y) => value(x.piece) - value(y.piece) || (x.piece === 'k' ? 1 : 0) - (y.piece === 'k' ? 1 : 0));
  const t = takes.find((x) => x.piece !== 'k') ?? takes[0];
  if (!t) return null;
  return { kind: 'check-taken', piece: name(m.piece), square: m.to, taker: dotted(t.san, them) };
}

/** WHERE A HOME MINOR GOES (`home-squares`): for the side to move, a bishop
 *  or knight on its home square whose every quiet developing move falls
 *  short, with at least two of them named. Returns the reason on the move a
 *  player would weigh first (the first named square). */
function homeSquares(fen: string): Array<{ m: Move; reason: WhyNotReason }> {
  const b = boardOf(fen);
  if (!b || b.inCheck()) return [];
  const me = b.turn(); const them = other(me);
  const home = me === 'w' ? '1' : '8';
  const out: Array<{ m: Move; reason: WhyNotReason }> = [];
  const moves = b.moves({ verbose: true });
  const homeMinors = b.board().flat().filter((p) => p && p.color === me && (p.type === 'n' || p.type === 'b') && p.square[1] === home) as Array<{ square: Square; type: PieceSymbol }>;
  for (const pc of homeMinors) {
    if (pc.type !== 'b') continue; // the bishop's diagonal is the choice he weighs; a knight's squares are its own read
    const devs = moves.filter((m) => m.from === pc.square && !m.captured);
    if (devs.length < 2) continue;
    const named: Array<{ to: string; why: 'covered' | 'blocks' | 'hit'; by: { piece: string; square: string } | null; move: string | null }> = [];
    let first: Move | null = null;
    let allFail = true;
    for (const m of devs) {
      const after = boardOf(fen);
      if (!after || !play(after, uciOf(m))) { allFail = false; break; }
      const hitters = after.attackers(m.to as Square, them);
      if (hitters.some((h) => after.get(h)?.type === 'p')) continue; // a pawn takes it: no one weighs it
      if (legalSeeGainFor(after.fen(), m.to as Square, them) >= 2) {
        const by = hitters.map((h) => ({ sq: h, t: after.get(h)!.type })).sort((x, y) => value(x.t) - value(y.t))[0];
        named.push({ to: m.to, why: 'covered', by: by ? { piece: name(by.t), square: by.sq } : null, move: null });
        first ??= m; continue;
      }
      const other2 = homeMinors.find((o2) => o2.square !== pc.square && moves.some((x) => x.from === o2.square && x.to === m.to && !x.captured));
      if (other2) { named.push({ to: m.to, why: 'blocks', by: { piece: name(other2.type), square: other2.square }, move: null }); first ??= m; continue; }
      // Hit at once: a quiet minor move of theirs that lands safe and attacks it.
      const turn = after.fen().split(' '); turn[3] = '-';
      let theirs: Chess | null = null;
      try { theirs = new Chess(turn.join(' ')); } catch { theirs = null; }
      // The hit that comes into the mover's half nearest its king first (his
      // …Ng4, not …Nd5).
      const king = after.board().flat().find((p) => p && p.type === 'k' && p.color === me)?.square ?? null;
      const near = (sq: string): number => (king ? Math.max(Math.abs(sq.charCodeAt(0) - king.charCodeAt(0)), Math.abs(Number(sq[1]) - Number(king[1]))) : 0);
      const mine = (sq: string): boolean => (me === 'w' ? Number(sq[1]) <= 4 : Number(sq[1]) >= 5);
      const hit = (theirs?.moves({ verbose: true }) ?? []).filter((x) => (x.piece === 'n' || x.piece === 'b') && !x.captured && ((): boolean => {
        const c = new Chess(theirs!.fen()); c.move(x.san);
        if (!c.attackers(m.to as Square, them).includes(x.to) || legalSeeGainFor(c.fen(), x.to, me) > 0) return false;
        // …and taking on the square leaves only a pawn to take back (the
        // trade that damages the pawns: …Ng4xe3, fxe3).
        const t = new Chess(c.fen()); const tf = t.fen().split(' '); tf[1] = them; tf[3] = '-';
        let tt: Chess; try { tt = new Chess(tf.join(' ')); } catch { return false; }
        const take = tt.moves({ verbose: true }).find((y) => y.from === x.to && y.to === m.to);
        if (!take) return false;
        tt.move(take.san);
        const backs = tt.moves({ verbose: true }).filter((y) => y.to === m.to && y.captured);
        return backs.length > 0 && backs.every((y) => y.piece === 'p');
      })()).sort((x, y) => Number(mine(y.to)) - Number(mine(x.to)) || near(x.to) - near(y.to))[0];
      if (hit) { named.push({ to: m.to, why: 'hit', by: { piece: name(hit.piece), square: hit.to }, move: dotted(hit.san, them) }); first ??= m; continue; }
      allFail = false; break;
    }
    if (!allFail || named.length < 2 || !first) continue;
    out.push({ m: first, reason: { kind: 'home-squares', piece: name(pc.type), from: pc.square, squares: named } });
  }
  return out;
}

/** THE HOLE (his "…d6 hands White the e6 square"): a pawn move that leaves a
 *  square in the mover's own half, one the pawn covered from where it stood,
 *  with no pawn of the mover's that can ever cover it again — and a knight or
 *  bishop of theirs on it already in reach (it hits the square now, or lands
 *  there in one move). */
export function holeReason(fen: string, m: Move): WhyNotReason | null {
  if (m.piece !== 'p') return null;
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const them = other(m.color);
  const df = m.from.charCodeAt(0);
  const r = Number(m.from[1]) + (m.color === 'w' ? 1 : -1);
  for (const f of [df - 1, df + 1]) {
    if (f < 97 || f > 104 || r < 1 || r > 8) continue;
    const sq = `${String.fromCharCode(f)}${r}` as Square;
    const on = after.get(sq);
    if (on && on.color === m.color) continue;
    // A central square (the c- to f-files): a hole on the rim is no lasting
    // harm — unless it is beside their own castled king (his "not …g5: too
    // many kingside weaknesses").
    const kSq = before.board().flat().find((p) => p && p.type === 'k' && p.color === m.color)?.square ?? null;
    const byKing = !!kSq && kSq[1] === (m.color === 'w' ? '1' : '8') && 'abcgh'.includes(kSq[0])
      && Math.abs(kSq.charCodeAt(0) - sq.charCodeAt(0)) <= 1 && Math.abs(Number(kSq[1]) - Number(sq[1])) <= 2;
    if ((sq[0] < 'c' || sq[0] > 'f') && !byKing) continue;
    if (isOutpost(before, sq, them, false) || !isOutpost(after, sq, them, false)) continue;
    // a minor of theirs within reach of the square
    let by: { piece: string; square: string } | null = null;
    // A knight or bishop of theirs that hits the square now, or a knight that
    // gets there (or hits it) in one move: the piece that lives in a hole.
    for (const s2 of after.attackers(sq, them)) { const p = after.get(s2); if (p && (p.type === 'n' || p.type === 'b')) { by = { piece: name(p.type), square: s2 }; break; } }
    if (!by) {
      const asThem = asIfToMove(after.fen(), them);
      const tb = asThem ? boardOf(asThem) : null;
      if (tb) {
        for (const mv of tb.moves({ verbose: true })) {
          if (mv.piece !== 'n' || mv.captured) continue;
          const c = boardOf(tb.fen());
          if (!c || !play(c, uciOf(mv))) continue;
          if (mv.to === sq || c.attackers(sq, them).includes(mv.to)) { by = { piece: name(mv.piece), square: mv.from }; break; }
        }
      }
    }
    if (by) {
      const cover = after.attackers(sq, m.color).map((s2) => ({ s2, p: after.get(s2) }))
        .filter((x) => !!x.p && x.p.type !== 'p' && x.p.type !== 'k').map((x) => ({ piece: name(x.p!.type), square: x.s2 as string }));
      // A pawn of the mover's on the hole's file, behind it, every square up to
      // and including the hole empty: it can still step onto the hole later.
      let fill: string | null = null;
      const step = m.color === 'w' ? 1 : -1;
      for (let rr = Number(sq[1]) - step; rr >= 1 && rr <= 8; rr -= step) {
        const at = `${sq[0]}${rr}` as Square;
        const p = after.get(at);
        if (!p) continue;
        if (p.type === 'p' && p.color === m.color) {
          let clear = true;
          for (let q = rr + step; q !== Number(sq[1]) + step; q += step) if (after.get(`${sq[0]}${q}` as Square)) { clear = false; break; }
          if (clear) fill = at;
        }
        break;
      }
      return { kind: 'hole', square: sq, by, cover, fill };
    }
  }
  return null;
}

/** A SQUARE HANDED OVER: the try's unit guarded a square on its old square
 *  (or a pawn's, on its file) and no longer does; their knight, bishop or
 *  queen that could not land there actively before now can
 *  (`moveStops.activeLanding`, the one "where a piece wants to go" read). */
export function handsSquareReason(fen: string, m: Move): WhyNotReason | null {
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m)) || after.inCheck()) return null;
  const them = other(m.color);
  for (const x of after.moves({ verbose: true })) {
    if (!['n', 'b', 'r', 'q'].includes(x.piece) || x.captured || x.san.includes('+')) continue;
    // A rook let onto a file is a quiet try's cost; a capture's cost is the
    // material it hands over, read by the material refuter.
    if (x.piece === 'r' && m.captured) continue;
    if (!before.attackers(x.to, m.color).includes(m.from) || after.attackers(x.to, m.color).includes(m.to)) continue;
    const now = activeLanding(after.fen(), x.from, x.to);
    // The hit on the try's own piece is the kick reason's, said there.
    if (!now || (typeof now.hit === 'object' && now.hit.square === m.to)) continue;
    if (activeLanding(fen, x.from, x.to)) continue;
    return { kind: 'hands-square', reply: dotted(x.san, them), piece: name(x.piece), from: x.from, square: x.to, landing: now };
  }
  return null;
}

/** HOW THE LINE ONTO THE PIECE OPENS, move by move on the board (chess.js
 *  only): their pawn in the way takes off the file and is retaken by a pawn;
 *  then a pawn of theirs steps up beside the mover's pawn in the way, and if
 *  that pawn takes it, the line piece takes the piece. `back` is a pawn of the
 *  mover's that then takes a piece of theirs, so the line comes to a trade. */
export interface LineOpens {
  /** their moves and the mover's answers that clear the way, as said */
  moves: string[];
  /** the mover's pawn capture that opens the line */
  take: string;
  /** the line piece's capture of the piece */
  wins: string;
  /** the mover's pawn capture of a piece of theirs straight after, if any */
  back: { san: string; piece: string; square: string } | null;
}
export function lineOpens(fenAfter: string, target: Square, by: Square, through: readonly string[]): LineOpens | null {
  const b = boardOf(fenAfter);
  if (!b) return null;
  const them = b.turn();
  const mover = other(them);
  const pawns = through.map((sq) => ({ sq: sq as Square, on: b.get(sq as Square) }));
  if (pawns.some((x) => !x.on || x.on.type !== 'p')) return null;
  const theirs = pawns.filter((x) => x.on!.color === them);
  const own = pawns.filter((x) => x.on!.color === mover);
  if (theirs.length > 1 || own.length !== 1) return null;
  const said: string[] = [];
  if (theirs.length === 1) {
    // Their pawn leaves the file by taking; a pawn of the mover's takes back.
    const off = b.moves({ square: theirs[0].sq, verbose: true }).find((x) => !!x.captured && x.to[0] !== x.from[0]);
    if (!off) return null;
    const m1 = play(b, uciOf(off));
    if (!m1) return null;
    const re = b.moves({ verbose: true }).find((x) => x.piece === 'p' && x.to === m1.to && !!x.captured && x.from !== own[0].sq);
    if (!re) return null;
    const m2 = play(b, uciOf(re));
    if (!m2) return null;
    said.push(dotted(m1.san, them), dotted(m2.san, mover));
  }
  // Their pawn steps up where the mover's pawn in the way can take it.
  for (const lever of b.moves({ verbose: true }).filter((x) => x.piece === 'p' && !x.captured && !x.promotion)) {
    const c = boardOf(b.fen());
    if (!c) continue;
    const l = play(c, uciOf(lever));
    if (!l) continue;
    const take = c.moves({ square: own[0].sq, verbose: true }).find((x) => x.to === l.to && !!x.captured);
    if (!take) continue;
    const t = play(c, uciOf(take));
    if (!t) continue;
    const win = c.moves({ square: by, verbose: true }).find((x) => x.to === target && !!x.captured);
    if (!win) continue;
    const w = play(c, uciOf(win));
    if (!w) continue;
    // The piece really hangs: nothing of the mover's takes back on its square.
    const answers = c.moves({ verbose: true });
    if (answers.some((x) => x.to === target && !!x.captured)) continue;
    const backMove = answers.find((x) => x.piece === 'p' && !!x.captured && x.captured !== 'p');
    return {
      moves: [...said, dotted(l.san, them)],
      take: dotted(t.san, mover),
      wins: dotted(w.san, them),
      back: backMove ? { san: dotted(backMove.san, mover), piece: name(backMove.captured ?? 'p'), square: backMove.to } : null,
    };
  }
  return null;
}

/** THE PAWN LEFT WITHOUT A PAWN GUARD (his "…b6 weakens c6"): a quiet pawn
 *  move that took away the only pawn guarding another pawn of the mover's. */
export function pawnLooseReason(fen: string, m: Move, line: readonly string[] = []): WhyNotReason | null {
  if (m.piece !== 'p' || m.captured) return null;
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const them = other(m.color);
  // A PIECE FIRST (mirror -FRuDd_oXz4 #72–#76): the push takes the pawn guard
  // from a knight or bishop their line piece is lined up on. One read with
  // the played-move sentence (`squareReads.guardLost`).
  {
    const gl = guardLost(fen, m.san);
    if (gl && gl.piece !== 'p' && gl.xray) {
      const opens = gl.xray.loose ? lineOpens(after.fen(), gl.left as Square, gl.xray.from as Square, gl.xray.through) : null;
      return { kind: 'pawn-loose', square: gl.left, open: false, piece: { piece: name(gl.piece), by: { piece: name(gl.xray.piece), square: gl.xray.from }, through: [...gl.xray.through], loose: gl.xray.loose, ...(opens ? { opens } : {}) } };
    }
  }
  const pawnGuards = (b: Chess, sq: Square): number => b.attackers(sq, m.color).filter((s2) => b.get(s2)?.type === 'p').length;
  for (const row of before.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color !== m.color || p.square === m.from) continue;
    if (!before.attackers(p.square, m.color).includes(m.from)) continue;
    if (pawnGuards(before, p.square) !== 1 || pawnGuards(after, p.square) !== 0) continue;
    let open = after.board().flat().some((q) => !!q && q.color === them && (q.type === 'r' || q.type === 'q'));
    for (let k = 1; k <= 8; k += 1) { const q = after.get(`${p.square[0]}${k}` as Square); if (q && q.type === 'p' && q.color === them) open = false; }
    // Only a pawn they can get at: on a file open to their rooks, or hit already,
    // or hit by the line's reply (his "g3 would badly weaken White's king":
    // g2-g3 leaves h3 unguarded, and …Rh6 goes straight at it).
    let hitBy: string | undefined;
    if (!open && after.attackers(p.square, them).length === 0) {
      if (line[0] !== uciOf(m) || !line[1]) continue;
      const r = boardAfter(fen, line.slice(0, 2));
      if (!r || r.attackers(p.square, them).length === 0) continue;
      hitBy = sansOf(fen, line.slice(0, 2))[1];
      if (!hitBy) continue;
    }
    return { kind: 'pawn-loose', square: p.square, open, ...(hitBy ? { hitBy } : {}) };
  }
  return null;
}

/** The piece on `sq` (its side to move on `b`) has a move to a square `them`
 *  does not attack. */
function steps(b: Chess, sq: Square, them: Color): boolean {
  for (const x of b.moves({ square: sq, verbose: true })) {
    const c = new Chess(b.fen());
    try { c.move(x.san); } catch { continue; }
    if (c.attackers(x.to, them).length === 0) return true;
  }
  return false;
}

function exposedReason(fen: string, m: Move): WhyNotReason | null {
  if (m.piece === 'p' || m.piece === 'k' || m.captured) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m)) || after.inCheck()) return null;
  if (after.attackers(m.to, m.color).length > 0) return null;
  const them = other(m.color);
  let best: { san: string; v: number } | null = null;
  for (const r of after.moves({ verbose: true })) {
    if (r.captured || r.san.includes('+') || r.piece === 'k') continue;
    const c = new Chess(after.fen());
    try { c.move(r.san); } catch { continue; }
    if (!c.attackers(m.to, them).includes(r.to)) continue;
    if (after.attackers(m.to, them).includes(r.from)) continue;
    // The hitter is not simply taken (it stands where the mover wins nothing).
    if (legalSeeGainFor(c.fen(), r.to, m.color) > 0) continue;
    // The hit that does most: one that hits more of the mover's units at
    // once (a double attack) first, then the smallest hitter.
    const hits = attacks(c, r.to).filter((t) => c.get(t)?.color === m.color && c.get(t)?.type !== 'k' && !attacks(after, r.from).includes(t)).length;
    // A hit on the lone piece that simply steps away wins nothing
    // (OMpuTbOzyoc#229: …Nc6 and d5 — …Ne5, …Nc6 level with …Nbd7 and d5
    // half a pawn worse than O-O at depth 20): only a double attack, or a
    // piece with no safe square, makes the loose piece a reason.
    // The other units it hits count only when they are loose or worth more
    // than the hitter (QVw89_6fh2Y#24: Qf3 against …Ne4 also hits f7, which
    // the rook and king guard).
    const real = attacks(c, r.to).filter((t) => t !== m.to && c.get(t)?.color === m.color && c.get(t)?.type !== 'k' && !attacks(after, r.from).includes(t)
      && (c.attackers(t, m.color).length === 0 || value(c.get(t)!.type) > value(r.piece))).length;
    if (real === 0 && steps(c, m.to, them)) continue;
    const v = value(r.piece) - hits * 100;
    if (!best || v < best.v) best = { san: dotted(r.san, them), v };
  }
  return best ? { kind: 'exposed', piece: name(m.piece), square: m.to, hitter: best.san } : null;
}

/** The quiet piece move whose piece, on its new square, newly hits (directly
 *  or through a battery) a piece of theirs, a unit nothing guards, or the
 *  pawn beside their king. */
function hitsTarget(fen: string, m: Move): boolean {
  if (m.captured || m.piece === 'k' || m.san.includes('+')) return false;
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return false;
  const them = other(m.color);
  const kingAt = after.board().flat().find((p) => p && p.type === 'k' && p.color === them)?.square ?? null;
  const was = new Set<string>([...attacks(before, m.from), ...hitsThroughBattery(before, m.from)]);
  return [...attacks(after, m.to), ...hitsThroughBattery(after, m.to)].some((t) => {
    const p = after.get(t);
    if (!p || p.color !== them || p.type === 'k' || was.has(t)) return false;
    const besideKing = !!kingAt && p.type === 'p' && Math.abs(t.charCodeAt(0) - kingAt.charCodeAt(0)) <= 1 && Math.abs(Number(t[1]) - Number(kingAt[1])) <= 1;
    // A pawn push counts only when it kicks a piece.
    if (m.piece === 'p') return value(p.type) >= 3;
    return besideKing || after.attackers(t, them).length === 0 || value(p.type) >= 3;
  });
}

/** THE TRY'S OTHER REFUTATIONS: the engine's other good replies to the try
 *  (reads of the same try whose reply scores within `ALT_REPLY_CP` of the
 *  try's main read for the side answering it), each a line of its own. */
export const ALT_REPLY_CP = 100;
function replyLines(reads: readonly WeighRead[], uci: string, mover: Color): Array<readonly string[]> {
  const mine = reads.filter((r) => r.moves[0] === uci && r.moves.length >= 2);
  if (mine.length === 0) return [];
  const answer = other(mover);
  const top = Math.max(...mine.map((r) => seatCp(r, answer)));
  const seen = new Set<string>();
  return mine.filter((r) => top - seatCp(r, answer) <= ALT_REPLY_CP && !seen.has(`${r.moves[1]} ${r.moves[2] ?? ""}`) && (seen.add(`${r.moves[1]} ${r.moves[2] ?? ""}`), true)).map((r) => r.moves);
}

// ── the candidates ──────────────────────────────────────────────────────────

/** WHY NOT — every candidate a player weighs on `fen` (the engine's next
 *  best moves and the eye's picks, each with its read in `reads`) with the
 *  board's own reason it falls short; and `played`, the move made on this
 *  board, when it lines up on a unit that turns out guarded. Ordered as the
 *  reads rank them. Empty when nothing has a reason. */
export function whyNotMove(args: { fen: string; student: Color; rating: number; reads: readonly WeighRead[] | null; played: string | null;
  /** The move that led to `fen` — the same input `temptingRefuted` /
   *  `temptingOnBoard` read, so the try they own is known here (REQUIRED). */
  priorMove: { fenBefore: string; san: string } | null }): WhyNot[] {
  const b = boardOf(args.fen);
  if (!b || !args.reads || args.reads.length < 2) return [];
  const mover = b.turn();
  const legal = new Map(b.moves({ verbose: true }).map((m) => [uciOf(m), m]));
  const uniq = args.reads.filter((r, i) => !!r.moves[0] && legal.has(r.moves[0]) && args.reads!.findIndex((x) => x.moves[0] === r.moves[0]) === i);
  if (uniq.length === 0) return [];
  const ranked = [...uniq].sort((x, y) => seatCp(y, mover) - seatCp(x, mover));
  const best = ranked[0];
  const second = ranked[1] ?? null;
  const bestSan = legal.get(best.moves[0])?.san ?? null;
  const playedMove = args.played ? ((): Move | null => { try { return new Chess(args.fen).move(args.played as string); } catch { return null; } })() : null;
  const playedUci = playedMove ? uciOf(playedMove) : null;
  const sources = weighedPickSources(args.fen, args.rating, args.played, ranked, playedUci);
  const picks = new Set(sources.keys());
  // …and the quiet piece move that goes after a piece, a loose unit or the
  // pawn beside their king: the eye rates it low as a KIND of move, but a
  // player weighs every move that hits such a target.
  const byTarget = new Set<string>();
  for (const [u, m] of legal) if (!picks.has(u) && hitsTarget(args.fen, m)) { picks.add(u); byTarget.add(u); }
  // THE MATERIAL RULE-OUT HAS ONE OWNER: the try `temptingRefuted` (after the
  // move played) or `temptingOnBoard` (the board before anyone moves) says is
  // theirs — the same claim, the same refutation line. Its "loses" reason is
  // not said again here; a board reason of its own still is.
  const owned = ((): string | null => {
    try {
      if (playedMove) return temptingRefuted({ fenBefore: args.fen, san: playedMove.san, student: args.student, rating: args.rating, reads: args.reads!, priorMove: args.priorMove })?.key ?? null;
      return temptingOnBoard({ fen: args.fen, student: args.student, rating: args.rating, reads: args.reads!, priorMove: args.priorMove })[0]?.key ?? null;
    } catch { return null; }
  })();
  const out: WhyNot[] = [];
  for (const uci of picks) {
    if (uci === playedUci) continue;
    const m = legal.get(uci);
    const read = uniq.find((r) => r.moves[0] === uci);
    if (m && !read) {
      // A check the engine does not list is still weighed (every check is):
      // the board alone says when it is simply taken.
      const ct = checkTakenReason(args.fen, m);
      if (ct) out.push({ ...build(args.fen, m, ct, { best: bestSan, cost: null, engineBest: false, played: false, line: [] }), candidateWhy: 'tempting' });
      continue;
    }
    if (!m || !read) continue;
    const isBest = read === best;
    const line = read.moves;
    const against = isBest ? second : best;
    // On the engine's own best only the standing board reasons are read: what
    // it gives up for the line the engine still prefers.
    // On the engine's own best only the standing board reasons are read —
    // every one of them: what it gives up for the line the engine still
    // prefers. A try the engine rates lower is said with its first reason, the
    // line's material first (the one cost walker), then the board's.
    const cost0 = isBest ? 0 : Math.max(0, Math.round(seatCp(best, mover) - seatCp(read, mover)));
    const reasons: WhyNotReason[] = isBest
      ? [m.piece === 'q' && Number(args.fen.split(' ')[5] ?? '99') <= 12 ? kickReason(args.fen, m, line, [read.earlier]) : null, opensKingFileReason(args.fen, m, null), shutsInReason(args.fen, m), outpostReason(args.fen, m, line, against?.moves ?? null), holeReason(args.fen, m) ?? handsSquareReason(args.fen, m), pawnLooseReason(args.fen, m, line)].filter((x): x is WhyNotReason => !!x)
      : [grabTrappedReason(args.fen, m, line) ?? ignoresThreatReason(args.fen, m, line, best?.moves ?? null) ?? (cost0 >= WHY_NOT_PLAYED_COST ? lureReason(args.fen, m, line) ?? discoveredReason(args.fen, m, line) ?? skewerReason(args.fen, m, line) ?? trappedByReplyReason(args.fen, m, line) ?? pinReason(args.fen, m, line) ?? opensLineReason(args.fen, m, line) ?? leavesKingReason(args.fen, m, line) : null) ?? (owned === temptingKey(uci) ? null : lossReason(args.fen, uci, args.student, uniq)) ?? checkTakenReason(args.fen, m) ?? checkHitReason(args.fen, m, line) ?? kingStepsReason(args.fen, m, line) ?? blockGuardReason(args.fen, m, line) ?? blockDevelopsReason(args.fen, m, line) ?? escapesReason(args.fen, m, line) ?? metReason(args.fen, m, line) ?? canWaitReason(args.fen, m, line, cost0)
        ?? checkKingReason(args.fen, m, line) ?? (cost0 >= WHY_NOT_PLAYED_COST ? kingRunsReason(args.fen, m, line) : null) ?? kickReason(args.fen, m, line, [read.earlier]) ?? replyLines(args.reads ?? [], uci, mover).slice(1).map((l) => kickReason(args.fen, m, l, [])).find((x) => !!x)
        ?? replyLines(args.reads ?? [], uci, mover).map((l) => doubleReason(args.fen, m, l)).find((x) => !!x) ?? leverReason(args.fen, m, line) ?? shutsInReason(args.fen, m) ?? opensKingFileReason(args.fen, m, line) ?? doublesReason(args.fen, m) ?? castlesIntoHookReason(args.fen, m) ?? makesHookReason(args.fen, m) ?? retreatTempoReason(args.fen, m)
        ?? outpostReason(args.fen, m, line, best.moves) ?? holeReason(args.fen, m) ?? handsSquareReason(args.fen, m) ?? pawnLooseReason(args.fen, m, line) ?? guardedReason(args.fen, m) ?? exposedReason(args.fen, m)
        ?? lessCentralReason(args.fen, m, uniq, mover)].filter((x): x is WhyNotReason => !!x);
    // The threat a try only seems to make is its own claim beside the reason
    // it falls short ("Qb3 hits nothing on f7 — and …b5 kicks the bishop").
    if (!isBest && byTarget.has(uci) && reasons.length > 0 && reasons[0].kind !== 'guarded') { const g = guardedReason(args.fen, m); if (g) reasons.push(g); }
    const cost = isBest ? 0 : Math.max(0, Math.round(seatCp(best, mover) - seatCp(read, mover)));
    // A move weighed only for what it hits says "no threat" only of the pawn
    // beside their king (the f7 battery): a guarded piece it merely eyes is
    // no reason anyone weighed it.
    if (byTarget.has(uci)) {
      const kingPawn = (r: WhyNotReason): boolean => r.kind === 'guarded' && r.target === 'pawn';
      for (let j = reasons.length - 1; j >= 0; j -= 1) if (reasons[j].kind === 'guarded' && !kingPawn(reasons[j])) reasons.splice(j, 1);
    }
    const why = candidateWhyOf(m, byTarget.has(uci) ? 'target' : sources.get(uci), cost);
    if (why === null) continue;
    for (const reason of reasons) out.push({ ...build(args.fen, m, reason, { best: isBest ? (against ? legal.get(against.moves[0])?.san ?? null : null) : bestSan, cost, engineBest: isBest, played: false, line }), candidateWhy: why });
  }
  // Where a home minor goes, when no square works (read on the board alone).
  for (const h of homeSquares(args.fen)) out.push({ ...build(args.fen, h.m, h.reason, { best: null, cost: null, engineBest: false, played: false, line: [] }), candidateWhy: 'natural' });
  // ONE CHECK, MANY TRIES: where the same check costs castling after two or
  // more tries, it is the board's threat, said once with the tries it answers
  // (most tempting first), not one "runs into" line per try.
  const tempt = new Map(eyeRead(args.fen, args.rating).map((e) => [e.uci, e.p]));
  const groups = new Map<string, WhyNot[]>();
  for (const w of out) if (w.reason.kind === 'check-king') groups.set(w.reason.reply, [...(groups.get(w.reason.reply) ?? []), w]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.sort((x, y) => (tempt.get(y.uci) ?? 0) - (tempt.get(x.uci) ?? 0) || (y.san.includes('x') ? 1 : 0) - (x.san.includes('x') ? 1 : 0));
    const [lead, ...rest] = g;
    lead.alsoTries = rest.map((w) => dotted(w.san, w.mover));
    lead.claims = [...new Set([...lead.claims, ...rest.flatMap((w) => w.claims)])];
    lead.squares = [...new Set([...lead.squares, ...rest.flatMap((w) => [w.uci.slice(0, 2), w.uci.slice(2, 4)])])];
    const drop = new Set(rest);
    for (let j = out.length - 1; j >= 0; j -= 1) if (drop.has(out[j])) out.splice(j, 1);
  }
  if (playedMove) {
    // THE MOVE PLAYED, WHEN IT IS AN ERROR (2026-12-07): the board's own
    // reason it falls short, read on its own line exactly as a try's is —
    // "Qxd4 runs into …Nc6, which hits your queen", "Bf4 drops the bishop".
    // Its read is the line from the board after it (the caller's), and it is
    // said only where the engine rates it at least `WHY_NOT_PLAYED_COST`
    // below its best: a sound move has no reason to fall short.
    const read = uniq.find((r) => r.moves[0] === playedUci);
    const cost = read && read !== best ? Math.round(seatCp(best, mover) - seatCp(read, mover)) : null;
    let said = false;
    if (read && cost !== null && cost >= WHY_NOT_PLAYED_COST) {
      const line = read.moves;
      const r = grabTrappedReason(args.fen, playedMove, line) ?? ignoresThreatReason(args.fen, playedMove, line, best?.moves ?? null) ?? lureReason(args.fen, playedMove, line) ?? discoveredReason(args.fen, playedMove, line) ?? skewerReason(args.fen, playedMove, line) ?? trappedByReplyReason(args.fen, playedMove, line) ?? pinReason(args.fen, playedMove, line) ?? opensLineReason(args.fen, playedMove, line) ?? leavesKingReason(args.fen, playedMove, line) ?? (owned === temptingKey(playedUci as string) ? null : lossReason(args.fen, playedUci as string, args.student, uniq, true)) ?? hangsReason(args.fen, playedMove, line) ?? checkHitReason(args.fen, playedMove, line) ?? kingStepsReason(args.fen, playedMove, line)
        ?? blockGuardReason(args.fen, playedMove, line) ?? blockDevelopsReason(args.fen, playedMove, line) ?? escapesReason(args.fen, playedMove, line) ?? metReason(args.fen, playedMove, line) ?? checkKingReason(args.fen, playedMove, line) ?? kingRunsReason(args.fen, playedMove, line) ?? kickReason(args.fen, playedMove, line, [read.earlier])
        ?? doubleReason(args.fen, playedMove, line) ?? leverReason(args.fen, playedMove, line) ?? shutsInReason(args.fen, playedMove) ?? opensKingFileReason(args.fen, playedMove, line) ?? doublesReason(args.fen, playedMove) ?? castlesIntoHookReason(args.fen, playedMove) ?? makesHookReason(args.fen, playedMove) ?? retreatTempoReason(args.fen, playedMove)
        ?? outpostReason(args.fen, playedMove, line, best.moves) ?? handsSquareReason(args.fen, playedMove) ?? guardedReason(args.fen, playedMove) ?? exposedReason(args.fen, playedMove);
      if (r) { out.push(build(args.fen, playedMove, r, { best: bestSan, cost, engineBest: false, played: true, line })); said = r.kind === 'guarded'; }
    }
    // What a pawn move PLAYED gives up for good is a standing fact of the
    // structure, said whatever the engine's cost: the square no pawn can
    // cover again, the pawn left with no pawn to guard it.
    {
      const done = new Set(out.filter((w) => w.played).map((w) => w.reason.kind));
      for (const r of [holeReason(args.fen, playedMove), pawnLooseReason(args.fen, playedMove, read?.moves ?? [])]) {
        if (r && !done.has(r.kind)) out.push(build(args.fen, playedMove, r, { best: bestSan, cost, engineBest: false, played: true, line: read?.moves ?? [] }));
      }
    }
    const g = said ? null : guardedReason(args.fen, playedMove);
    if (g) out.push(build(args.fen, playedMove, g, { best: bestSan, cost: null, engineBest: false, played: true, line: [] }));
  }
  return out;
}


/** How far a square sits from the centre (d4/d5/e4/e5 = 1). */
function centreDistance(sq: string): number {
  return Math.abs(sq.charCodeAt(0) - 100.5) + Math.abs(Number(sq[1]) - 4.5);
}
/** The bound on what "a little worse" may cost to be said as a placement
 *  choice, not a mistake. */
export const LESS_CENTRAL_MAX_CP = 60;
/** THE SAME MINOR, A LESS CENTRAL SQUARE: in the opening (to move 15) a
 *  knight or bishop leaves home for a square further from the centre than
 *  the same piece's best square in the reads, that square's move being one of
 *  the best on the board (within LESS_CENTRAL_TOP_CP), and the try costs a
 *  little against it (1 to LESS_CENTRAL_MAX_CP). */
export const LESS_CENTRAL_TOP_CP = 20;
export function lessCentralReason(fen: string, m: Move, reads: readonly WeighRead[], mover: Color): WhyNotReason | null {
  if (Number(fen.split(' ')[5] ?? 99) > 15) return null;
  if (m.piece !== 'n' && m.piece !== 'b') return null;
  if (m.from[1] !== (m.color === 'w' ? '1' : '8')) return null;
  if (reads.length === 0) return null;
  const cp = (r: WeighRead): number => seatCp(r, mover);
  const top = Math.max(...reads.map(cp));
  const priced = namedMovePrice(fen, m.san, [reads]);
  const own = priced ? reads.find((r) => r.moves[0] === priced.uci) : undefined;
  const sib = reads.filter((r) => r.moves[0].slice(0, 2) === m.from && r.moves[0] !== uciOf(m)).sort((a, b) => cp(b) - cp(a))[0];
  if (!own || !sib) return null;
  const cost = cp(sib) - cp(own);
  if (top - cp(sib) > LESS_CENTRAL_TOP_CP || cost < 1 || cost > LESS_CENTRAL_MAX_CP) return null;
  const b = boardOf(fen);
  const better = b ? play(b, sib.moves[0]) : null;
  if (!better || centreDistance(better.to) >= centreDistance(m.to)) return null;
  return { kind: 'less-central', piece: name(m.piece), square: m.to, better: better.san, betterSquare: better.to };
}

/** THE MOVES A PLAYER WEIGHS on `fen` (one list, read by `whyNotMove` and
 *  `tryLines`): the engine's next best moves (`ranked`: the board's reads,
 *  best first for the side to move), its best unless it is the move played,
 *  the eye's picks, the quiet moves that threaten or defend, and every
 *  capture and check. */
export function weighedPicks(fen: string, rating: number, played: string | null, ranked: readonly WeighRead[], playedUci: string | null = null): Set<string> {
  return new Set(weighedPickSources(fen, rating, played, ranked, playedUci).keys());
}

/** Where a weighed move came from (`weighedPicks`): the engine's top lines,
 *  the eye's picks at the student's level, the moves weighed for what they
 *  do, or the captures and checks. A move from several keeps its first. */
export type PickSource = 'engine' | 'eye' | 'candidate' | 'forcing';
export function weighedPickSources(fen: string, rating: number, played: string | null, ranked: readonly WeighRead[], playedUci: string | null = null): Map<string, PickSource> {
  const b = boardOf(fen);
  const picks = new Map<string, PickSource>();
  const add = (u: string, src: PickSource): void => { if (!picks.has(u)) picks.set(u, src); };
  if (!b || ranked.length === 0) return picks;
  const legal = new Map(b.moves({ verbose: true }).map((m) => [uciOf(m), m]));
  for (const r of ranked.slice(1, 1 + WHY_NOT_ENGINE_RANKS)) add(r.moves[0], 'engine');
  // The engine's best is weighed too where it is not the move played: his
  // practical choice can differ, and then the board's reason against it is
  // said with the engine's verdict.
  if (ranked[0].moves[0] !== playedUci) add(ranked[0].moves[0], 'engine');
  const eye = eyeRead(fen, rating);
  for (const e of eye.filter((x) => x.p >= CANDIDATE_BAR).sort((x, y) => y.p - x.p).slice(0, WHY_NOT_EYE_PICKS)) add(e.uci, 'eye');
  // …and the moves weighed for what they do: a quiet move that threatens or
  // defends (`weighedMoves.candidateMoves`, the one candidate list).
  for (const c of candidateMoves(fen, rating, { played: played, scored: null })) add(c.uci, 'candidate');
  // Every capture and every check is weighed: a strong player looks at each
  // (`tryCandidates.reasonTries` weighs them the same way).
  for (const [u, m] of legal) if (m.captured || m.san.includes('+')) add(u, 'forcing');
  // …and the other squares of a minor the best moves bring out (where to put
  // the piece), the one rule `weighCandidateUcis` reads with.
  const mover = b.turn();
  for (const u of squareChoiceSiblings(fen, ranked.map((r) => ({ uci: r.moves[0], cp: seatCp(r, mover) })))) add(u, 'candidate');
  return picks;
}

/** WHY A TRY IS A REAL CANDIDATE (the decider caps tries by it): as good as
 *  the best (`equal`), a capture, a check or a hit on a target that falls
 *  short (`tempting`), one of the engine's next best (`close`), or a move the
 *  eye picks at the student's level (`natural`). Null: no reason anyone would
 *  weigh it, so it is not said. */
export const WHY_NOT_EQUAL_CP = 20;
export function candidateWhyOf(m: Pick<Move, 'captured' | 'san'>, source: PickSource | 'target' | undefined, costCp: number | null): CandidateWhy | null {
  if (costCp !== null && costCp <= WHY_NOT_EQUAL_CP) return 'equal';
  if (m.captured || /[+#]/.test(m.san) || source === 'target' || source === 'forcing') return 'tempting';
  if (source === 'engine') return 'close';
  if (source === 'eye' || source === 'candidate') return 'natural';
  return null;
}

function build(fen: string, m: Move, reason: WhyNotReason, o: { best: string | null; cost: number | null; engineBest: boolean; played: boolean; line: readonly string[] }): WhyNot {
  void fen;
  const sq = new Set<string>([m.from, m.to]);
  switch (reason.kind) {
    case 'kick': case 'check-hit': case 'outpost': case 'block-guard': sq.add(reason.square); break;
    case 'shuts-in': sq.add(reason.square); break;
    case 'less-central': sq.add(reason.square); sq.add(reason.betterSquare); break;
    case 'can-wait': sq.add(reason.from); sq.add(reason.to); for (const a of reason.also) sq.add(a.square); break;
    case 'guarded': sq.add(reason.targetSq); sq.add(reason.guardSq); break;
    case 'escapes': sq.add(reason.from); sq.add(reason.to); break;
    case 'met': sq.add(reason.to); if (reason.hits) sq.add(reason.hits.square); break;
    case 'king-steps': if (reason.hits) sq.add(reason.hits.square); break;
    case 'opens-king-file': sq.add(reason.king); break;
    case 'loses': break;
    case 'check-king': sq.add(reason.king); break;
    case 'lever': sq.add(reason.square); break;
    case 'double': for (const t of reason.targets) sq.add(t.square); break;
    case 'home-squares': for (const x of reason.squares) sq.add(x.to); break;
    case 'exposed': case 'hangs': case 'check-taken': case 'hole': case 'pawn-loose': sq.add(reason.square); break;
    case 'hands-square': sq.add(reason.square); sq.add(reason.from); if (typeof reason.landing.hit === 'object') sq.add(reason.landing.hit.square); break;
    case 'king-runs': sq.add(reason.to); break;
    case 'grab-trapped': sq.add(reason.square); break;
    case 'discovered': sq.add(reason.checkerSq); break;
    case 'lure': if (reason.wins) sq.add(reason.wins.square); break;
    case 'walks-into-pin': sq.add(reason.square); sq.add(reason.behindSq); break;
    case 'opens-line': sq.add(reason.square); break;
    case 'leaves-king': break;
    case 'skewer': sq.add(reason.square); break;
    case 'gets-trapped': sq.add(reason.square); break;
    case 'doubles': break;
    case 'ignores-threat': sq.add(reason.square); break;
    case 'castles-into-hook': sq.add(reason.hook); sq.add(reason.pawn); break;
    case 'retreat-tempo': sq.add(reason.home.square); break;
    case 'block-develops': break;
  }
  // A threat that is no threat is an observation, not the try's rule-out:
  // its own claim, so the rule-out (`tempting:`/`try:`, shared with
  // temptingRefuted and lineTactics) is still said once.
  const key = reason.kind === 'guarded' ? `no-threat:${m.from}${m.to}:${reason.targetSq}` : temptingKey(`${m.from}${m.to}${m.promotion ?? ''}`);
  const claims = reason.kind === 'guarded' ? [key] : [key, `try:${m.from}${m.to}${m.promotion ?? ''}`, `why-not:${reason.kind}:${[...sq].join(',')}`];
  return { san: m.san, uci: `${m.from}${m.to}${m.promotion ?? ''}`, mover: m.color, played: o.played, reason, best: o.best, costCp: o.cost, engineBest: o.engineBest, squares: [...sq], key, claims, alsoTries: [], candidateWhy: null };
}

/** The try as a player names it ("…Bc5"). */
export function whyNotName(w: WhyNot): string {
  return dotted(w.san, w.mover);
}
