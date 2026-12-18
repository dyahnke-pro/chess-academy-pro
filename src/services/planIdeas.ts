// planIdeas — THE PLAN A STRONG PLAYER READS OFF THE STRUCTURE (transcript
// gold, 2026-12-06: his plan ideas were the largest missing kind, ~65 of 81
// on a board).
//
// Each read is a general rule about pawns, kings, files and pieces, read off
// the board with chess.js; the engine's lines (when the surface has them)
// decide only which move comes next and veto a plan the engine disagrees with.
// Data only — the sentence is `teachingSentence.renderPlanIdea`.
//
//   chain-lever      — their pawn chain, and the pawn moves of yours that hit
//                      its links (front link first), with the prep a lever
//                      square needs when they guard it more than you do.
//   pawn-guard       — your advanced central pawn hit by their pieces with no
//                      pawn guarding it, and the one-step push that guards it.
//   pawn-target      — their pawn in your half that no pawn of theirs can ever
//                      guard, and the quiet moves of yours that hit it.
//   capture-target   — a pawn capture of yours that, after their pawn takes
//                      back, leaves that pawn one no pawn can guard.
//   fianchetto-attack— their king castled behind g6 and a bishop on g7, your
//                      king not on that wing: close the centre, Qd2/Be3,
//                      castle long, Bh6 to trade the bishop, the h-pawn at g6.
//   storm-slow       — kings on opposite wings, your storm pawn N moves from
//                      contact and no good engine move pushes it, while a
//                      piece move is as good as the best.
//   rooks-centre     — minors out and king castled: the rooks to the open
//                      central file, and behind an attacked central pawn.
//   develop-next     — the engine's best line develops a minor from home next.
//   swing            — the best line brings a queen, rook or knight to the
//                      enemy king's wing, hitting more squares round it.
//   castle-signal    — a rook move that gives up short castling while long
//                      castling stays: the king goes long.
//   pawn-freed       — a piece moves off the square in front of its own pawn,
//                      freeing pushes, one of them a break.
//   target-shift     — a pawn move that leaves a pawn of the mover's that no
//                      pawn can guard any more: a new target.
// Pure: chess.js.
import { Chess, type Color, type Move, type Square } from 'chess.js';
import { rawFiring } from './firingSwitch';
import { withMover } from '../utils/sideToMove';
import { type EngineLine, lineScore, playLine, sortedLines } from './engineLineRead';
import { pawnHook } from './moveInsight';
import { openingAtPosition, openingPositionsLoaded } from './openingPositions';
import type { IdeaKind } from './ideaKind';
import { materialBalance } from './pieceValues';
import { findPins } from './pinGeometry';
import { findXrays, legalSeeGainFor, pressureCount } from './positionReadingService';
import { occupant } from '../utils/occupant';

const FILES = 'abcdefgh';
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const sq = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : `${FILES[f]}${r}` as Square);
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]);
const dirOf = (c: Color): number => (c === 'w' ? 1 : -1);
const isDark = (s: string): boolean => (fileOf(s) + rankOf(s)) % 2 === 1; // a1 (0 + 1) is dark

export type PlanIdea =
  | { kind: 'chain-lever'; side: Color; levers: Array<{ move: string; hits: string; prep: string | null }>; order: { first: string; later: string; link: string; step: string } | null; /** a lever that only loses its pawn: the link takes it and nothing can take back */ dead?: Array<{ move: string; hits: string; taken: string }> }
  | { kind: 'pawn-guard'; side: Color; pawn: string; move: string; attackers: number; blocker: { piece: string; square: string } | null }
  | { kind: 'pawn-target'; side: Color; pawn: string; hitters: Array<{ move: string; piece: string }> }
  | { kind: 'capture-target'; side: Color; capture: string; recapture: string; pawn: string }
  | { kind: 'fianchetto-attack'; side: Color; king: string; bishop: string; close: string | null; develop: string[]; castleLong: boolean; trade: string | null; hPawn: { from: string; to: string; hits: string } | null; gPawn: { support: string; kicks: string | null } | null }
  | { kind: 'fianchetto-trade'; side: Color; king: string; bishop: string; trade: string; tradeBy: Color; squares: string[] }
  | { kind: 'central-squares'; side: Color; moves: readonly string[] }
  | { kind: 'storm-slow'; side: Color; pawn: string; contact: string; hook: string; pushes: number; piece: string; storm: { king: string; moves: readonly string[]; hope?: boolean } | null }
  | { kind: 'majority-push'; side: Color; wing: 'queenside' | 'kingside'; count: number; against: number; pawn: string; support: string | null; push: string }
  | { kind: 'rooks-centre'; side: Color; open: { file: string; move: string; presses?: { piece: string; square: string; pinned: boolean; behind?: string } } | null; behind: { pawn: string; move: string } | null }
  | { kind: 'develop-next'; side: Color; moves: string[]; then?: string; whyFirst?: { king: string | null; pawn: string | null }; blocked?: string; groups?: string[][] }
  /** THE CHAIN NEEDS NOTHING (6si #20): the side's locked chain pawns (each
   *  faces a pawn of theirs), all held — no pawn of theirs hits them and each
   *  is guarded at least as often as it is hit. Its own idea, said beside the
   *  side's develop-next (it is why the moves go to development), never glued
   *  into that sentence. */
  | { kind: 'chain-held'; side: Color; pawns: string[] }
  | { kind: 'swing'; side: Color; move: string; piece: string; king: string; gain: number; first: boolean; best: boolean }
  | { kind: 'castle-signal'; side: Color; move: string; king: string }
  | { kind: 'pawn-freed'; side: Color; move: string; pawn: string; pushes: string[]; hits: string }
  /** THE PREPARED BREAK, HELD BACK (mirror -FRuDd_oXz4 #78, #364, #367): the mover's move before last freed a
   *  pawn for a break (`pawn-freed`), the break is still there to be played, and the mover plays a different
   *  pawn move instead. `held` is the break (the freed push that hits a pawn), `by` the move that freed it. */
  | { kind: 'plan-held'; side: Color; move: string; held: string; by: string; pawn: string; hits: string }
  | { kind: 'base-choice'; side: Color; base: string; hold: string; develop: string; capture: string; costCp: number; played: boolean }
  | { kind: 'material-open'; side: Color; move: string; ahead: number; file: string }
  | { kind: 'line-regain'; side: Color; after: string; between: string[]; regain: string; pawns: number }
  | { kind: 'route'; side: Color; piece: string; moves: string[]; first: boolean; from: string }
  | { kind: 'minority-attack'; side: Color; pawns: string[]; target: string; rook: string | null }
  | { kind: 'king-in'; side: Color; moves: string[] }
  | { kind: 'rook-behind'; side: Color; move: string; pawn: string; push: string }
  | { kind: 'open-file-king'; side: Color; file: string; rook: string; king: string; half: boolean }
  | { kind: 'grab-or-develop'; side: Color; grab: string; develop: string; frees: string | null; costCp: number; played: string }
  | { kind: 'pawn-offer'; side: Color; offer: string; take: string; takeCost: number; push: string | null; pushCost: number | null; best: string }
  | { kind: 'greek-gift-setup'; side: Color; bishop: string; knight: string; king: string }
  | { kind: 'outpost-trade'; side: Color; move: string; bishop: string; hole: string; knight: string }
  | { kind: 'move-order'; side: Color; first: string; reply: string; name: string }
  | { kind: 'tension-gone'; side: Color; pawn: string; kicked: string; piece: string; released: string }
  | { kind: 'if-kicked'; side: Color; their: string; piece: string; from: string; to: string; king: string; also: readonly string[]; played: boolean }
  | { kind: 'target-shift'; side: Color; move: string; pawn: string; was: string[]; shieldsKing: string | null;
    /** Set by the try computer only: the pawn try that makes the target is itself
     *  sound (the engine's best or close to it), so the cost it accepts is said
     *  with its verdict (6si_sctYAS0#110). */
    sound?: boolean }
  | { kind: 'line-plan'; side: Color; steps: PlanStep[]; best: boolean; improve: boolean }
  | { kind: 'cannot-stop'; side: Color; move: string; lines: number }
  | { kind: 'target-gone'; side: Color; move: string; pawn: string; king: string }
  | { kind: 'develop-lag'; side: Color; home: string[]; rooksApart: boolean; kingHome: boolean; lead: number }
  | { kind: 'ending-plan'; side: Color; king: string | null; rooks: Array<{ move: string; file: string; open: boolean }>; pieceUp?: 'n' | 'b' | 'r' | 'piece' }
  | { kind: 'regain-later'; side: Color; pawn: string; capture: string; hit: number; guarded: number; prep: string[] }
  | { kind: 'practical-move'; side: Color; move: string; does: StepDoes[]; then: PlanStep | null; best: string; costCp: number;
    /** The move is a pawn step in front of the mover's own king on its back
     *  rank (video 4, …h6 with the king on g8): the loosening is part of the
     *  price. The king's square, or null. */
    loosens: string | null }
  | { kind: 'best-retreat'; side: Color; move: string; piece: string; from: string; next: string | null; nextCost: number | null }
  | { kind: 'develop-race'; side: Color; need: number; theirNeed: number; strike: string; does: StepDoes[] }
  | { kind: 'split-majorities'; side: Color; wing: 'queenside' | 'centre'; count: number; against: number; theirCount: number; theirAgainst: number }
  | { kind: 'recapture-choice'; side: Color; pawn: string; piece: string; square: string; clears: string; users: string[]; costCp: number }
  | { kind: 'keep-pressure'; side: Color; cp: number; quiet: number; first: string }
  | { kind: 'knight-starved'; side: Color; knight: string; takes: Array<{ pawn: string; square: string }> }
  | { kind: 'clear-queening'; side: Color; piece: string; square: string; pawn: string; move: string; promote: string }
  /** A back-rank rook's road into the game: its own pawn ahead on its file
   *  steps on (`push`), the rook comes to the square it left (`via`) and swings
   *  along that rank to `to`, where it hits `target` down the file. */
  | { kind: 'rook-road'; side: Color; rook: string; push: string; via: string; to: string; target: { piece: string; square: string } };

/** What one move of a plan does, read off the board before and after it. */
export type StepDoes =
  | { k: 'hits'; piece: string; square: string }
  | { k: 'frees'; bishop: string; square: string }
  | { k: 'develops' } | { k: 'castles' }
  /** `target`: a pawn of theirs on that file the rook now hits and did not before (none: null). */
  | { k: 'file'; file: string; open: boolean; target: string | null }
  | { k: 'lift' }
  | { k: 'toward-king' }
  | { k: 'king-in' }
  | { k: 'centre'; square: string }
  | { k: 'takes'; piece: string; square: string }
  | { k: 'breaks'; square: string }
  | { k: 'passer' }
  | { k: 'queens' }
  | { k: 'shield'; square: string }
  | { k: 'guards'; square: string }
  | { k: 'heads'; square: string }
  | { k: 'denies'; square: string; piece: string; lever?: string }
  | { k: 'retreats' }
  | { k: 'faces'; piece: string; square: string }
  | { k: 'presses'; piece: string; square: string; pinned: boolean; behind?: string }
  | { k: 'offers-trade'; piece: string; square: string }
  | { k: 'activates' }
  /** a pawn push on to a square their piece attacks, where a pawn of the mover's guards it and no piece of its own would be enough */
  | { k: 'backed'; pawn: string; against: { piece: string; square: string } };
/** One move of a sequence plan: the move, the opponent move it needs first
 *  (when it is only legal after their reply), what it does. */
export interface PlanStep { move: string; after: string | null; does: StepDoes[] }

export interface PlanIdeasInput {
  /** The board the plan is read on. */
  fen: string;
  /** The move that reached `fen`, with the board before it, when there is one. */
  prior: { fenBefore: string; san: string } | null;
  /** The engine's lines on `fen`, White's seat (moves UCI). Empty: none. */
  lines: readonly EngineLine[];
  /** The engine's lines on the board before `prior` (White's seat), where the
   *  surface has them: what the mover could have played instead. */
  priorLines?: readonly EngineLine[];
  /** The mover's own move BEFORE `prior` (two plies earlier), with its board, where the surface has the
   *  game: what that move prepared, and whether `prior` followed it up. */
  ownBefore?: { fenBefore: string; san: string } | null;
}

function load(fen: string): Chess | null { try { return new Chess(fen); } catch { return null; } }

function pawns(c: Chess, color: Color): Square[] {
  return c.board().flat().flatMap((p) => (p && p.type === 'p' && p.color === color ? [p.square] : []));
}

function kingOf(c: Chess, color: Color): Square | null {
  return c.findPiece({ type: 'k', color })[0] ?? null;
}

/** Legal moves of `color` on `fen`, the side put on move when it is not. */
function movesOf(fen: string, color: Color): Move[] {
  const f = withMover(fen, color);
  if (!f) return [];
  try { return new Chess(f).moves({ verbose: true }); } catch { return []; }
}

/** Squares a pawn of `color` on `from` attacks. */
function pawnHits(from: string, color: Color): Square[] {
  return [sq(fileOf(from) - 1, rankOf(from) + dirOf(color)), sq(fileOf(from) + 1, rankOf(from) + dirOf(color))].filter((s): s is Square => !!s);
}

function pawnAttackers(c: Chess, target: string, color: Color): number {
  return c.attackers(target as Square, color).filter((a) => c.get(a)?.type === 'p').length;
}

/** No pawn of `color` stands guarding `pawnSq` now, and none on a neighbouring
 *  file stands behind it to step up and guard it later. */
export function unguardablePawn(c: Chess, pawnSq: string, color: Color): boolean {
  const d = dirOf(color);
  for (const df of [-1, 1]) {
    const f = fileOf(pawnSq) + df;
    if (f < 0 || f > 7) continue;
    for (let r = 1; r <= 8; r += 1) {
      const p = c.get(sq(f, r) as Square);
      if (!p || p.type !== 'p' || p.color !== color) continue;
      // A pawn level with it or behind it (toward its own home) can still
      // reach the guarding square, rank+... in front of it never comes back.
      if ((rankOf(pawnSq) - r) * d > 0) {
        // …unless an enemy pawn stands on its file before the guarding square:
        // a pawn never passes a pawn in front of it.
        const guardRank = rankOf(pawnSq) - d;
        let blocked = false;
        for (let k = r + d; (guardRank - k) * d >= 0; k += d) { const q = c.get(sq(f, k) as Square); if (q && q.type === 'p' && q.color !== color) blocked = true; }
        if (!blocked) return false;
      }
    }
  }
  return true;
}

// ── chain-lever ────────────────────────────────────────────────────────────
function chainLever(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const d = dirOf(them);
  const theirs = new Set(pawns(c, them));
  // Links of a chain: their pawns diagonally connected, front-to-back, at
  // least the front one advanced past the middle into your half or the centre.
  const links = [...theirs].filter((p) => {
    const behind = [sq(fileOf(p) - 1, rankOf(p) - d), sq(fileOf(p) + 1, rankOf(p) - d)];
    const ahead = [sq(fileOf(p) - 1, rankOf(p) + d), sq(fileOf(p) + 1, rankOf(p) + d)];
    return behind.some((s) => s && theirs.has(s)) || ahead.some((s) => s && theirs.has(s));
  }).filter((p) => (them === 'b' ? rankOf(p) <= 5 : rankOf(p) >= 4));
  if (links.length < 2) return null;
  const moves = movesOf(fen, side).filter((m) => m.piece === 'p' && !m.captured && !m.promotion);
  const out: Array<{ move: string; hits: string; prep: string | null; depth: number }> = [];
  const dead: Array<{ move: string; hits: string; taken: string }> = [];
  for (const link of links) {
    // A link one of your pawns already hits is tension, not a plan.
    if (pawnAttackers(c, link, side) > 0) continue;
    for (const m of moves) {
      if (!pawnHits(m.to, side).includes(link)) continue;
      const after = new Chess(c.fen().split(' ')[1] === side ? c.fen() : (withMover(fen, side) as string));
      after.move(m.san);
      // The lever is an offer to trade on its square: the link takes it, so
      // the link counts among their attackers there.
      const mine = after.attackers(m.to, side).length;
      const foe = after.attackers(m.to, them).length;
      let prep: string | null = null;
      if (foe > mine) {
        // A pawn move first that guards the lever square.
        const p = moves.find((pm) => pm.from !== m.from && pawnHits(pm.to, side).includes(m.to));
        if (!p) {
          // THE LEVER THAT ONLY LOSES A PAWN (mirror -FRuDd_oXz4 #58): no
          // pawn can back it, the link takes it, and nothing takes back.
          if (mine === 0) {
            try {
              const cap = after.move({ from: link, to: m.to });
              if (cap && after.attackers(m.to, side).length === 0) dead.push({ move: m.san, hits: link, taken: cap.san });
            } catch { /* the link cannot take: not this case */ }
          }
          continue;
        }
        prep = p.san;
      }
      out.push({ move: m.san, hits: link, prep, depth: Math.abs(rankOf(link) - (them === 'b' ? 8 : 1)) });
      break;
    }
  }
  if (out.length === 0) return dead.length ? { kind: 'chain-lever', side, levers: [], order: null, dead } : null;
  // The front link (deepest into your half) first.
  out.sort((a, b) => b.depth - a.depth);
  const seen = new Set<string>();
  const levers = out.filter((l) => (seen.has(l.move) ? false : (seen.add(l.move), true))).map(({ move, hits, prep }) => ({ move, hits, prep }));
  // WHY THIS ORDER: a later lever played first lets its link step past it
  // (onto an empty square no pawn of yours hits), and the lever hits nothing.
  let order: { first: string; later: string; link: string; step: string } | null = null;
  for (const l of levers.slice(1)) {
    const b = new Chess(withMover(fen, side) as string);
    try { b.move(l.move); } catch { continue; }
    const step = sq(fileOf(l.hits), rankOf(l.hits) + d);
    if (!step || b.get(step) || pawnAttackers(b, step, side) > 0) continue;
    order = { first: levers[0].move, later: l.move, link: l.hits, step };
    break;
  }
  return { kind: 'chain-lever', side, levers, order, ...(dead.length ? { dead } : {}) };
}

/** THE CHAIN LEVERS `planIdeas` says for `side` on `fen` (the one owner of
 *  the claim "push X to hit their chain link on Y"): what another computer
 *  saying the same break on the same board defers to. */
export function chainLeversOf(fen: string, side: Color): ReadonlyArray<{ move: string; hits: string }> {
  const c = load(fen);
  if (!c) return [];
  const p = chainLever(c, fen, side);
  return p && p.kind === 'chain-lever' ? p.levers.map((l) => ({ move: l.move, hits: l.hits })) : [];
}

// ── pawn-guard ─────────────────────────────────────────────────────────────
function pawnGuard(c: Chess, fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const them = other(side);
  const adv = side === 'w' ? [4, 5] : [5, 4];
  const moves = movesOf(fen, side).filter((m) => m.piece === 'p' && !m.captured && Math.abs(rankOf(m.to) - rankOf(m.from)) === 1);
  for (const p of pawns(c, side)) {
    if (!'cdef'.includes(p[0]) || !adv.includes(rankOf(p))) continue;
    if (pawnAttackers(c, p, side) > 0) continue;
    const attackers = c.attackers(p, them).length;
    // Real pressure: hit twice or more, and at least as often as it is guarded
    // (a pawn hit once is the threat reader's, answered by any guard).
    if (attackers < 2 || attackers < c.attackers(p, side).length) continue;
    let m: { san: string } | undefined = moves.find((pm) => pawnHits(pm.to, side).includes(p) && pawnAttackers(c, pm.to, them) === 0);
    // The guarding square may hold a piece of yours that has to step aside
    // first: "once your knight on c3 moves, c3 gives it one".
    let blocker: { piece: string; square: string } | null = null;
    if (!m) {
      for (const df of [-1, 1]) {
        const to = sq(fileOf(p) + df, rankOf(p) - dirOf(side));
        const from = to ? sq(fileOf(to), rankOf(to) - dirOf(side)) : null;
        if (!to || !from) continue;
        const pawn = c.get(from); const occ = c.get(to);
        if (pawn?.type === 'p' && pawn.color === side && occ && occ.color === side && (occ.type === 'n' || occ.type === 'b') && pawnAttackers(c, to, them) === 0) {
          m = { san: to }; blocker = { piece: occ.type, square: to }; break;
        }
      }
    }
    if (!m) continue;
    // On the move with the engine's lines, the push must be among its good moves.
    // (or comes within the side's first three moves of a good line: Ne2 then c3).
    if (c.turn() === side && lines.length && !inGoodLines(fen, lines, side, m.san, 3)) continue;
    return { kind: 'pawn-guard', side, pawn: p, move: m.san, attackers, blocker };
  }
  return null;
}

/** The pawn guard a side's hard-pressed central pawn wants (`pawnGuard`): the
 *  push that gives it one, and the minor that must step off the square first.
 *  Null when no such pawn. Shared with the opening recap (habitMoments). */
export function pawnGuardPlan(fen: string, side: Color, lines: readonly EngineLine[]): { pawn: string; move: string; blocker: { piece: string; square: string } | null } | null {
  const c = load(fen);
  if (!c) return null;
  const p = pawnGuard(c, fen, side, lines);
  return p && p.kind === 'pawn-guard' ? { pawn: p.pawn, move: p.move, blocker: p.blocker } : null;
}

// ── pawn-target ────────────────────────────────────────────────────────────
function targetsIn(c: Chess, side: Color): Square[] {
  const them = other(side);
  return pawns(c, them).filter((p) => (them === 'b' ? rankOf(p) <= 4 : rankOf(p) >= 5))
    .filter((p) => unguardablePawn(c, p, them));
}

function hittersOf(fen: string, side: Color, target: string): Array<{ move: string; piece: string }> {
  const them = other(side);
  const out: Array<{ move: string; piece: string }> = [];
  for (const m of movesOf(fen, side)) {
    if (m.captured || m.piece === 'p' || m.piece === 'k' || m.isKingsideCastle() || m.isQueensideCastle()) continue;
    const before = new Chess(withMover(fen, side) as string);
    if (before.attackers(target as Square, side).includes(m.from)) continue;
    const after = new Chess(withMover(fen, side) as string);
    after.move(m.san);
    if (!after.attackers(target as Square, side).includes(m.to)) continue;
    // Safe: no pawn of theirs hits the square, and nothing hangs there.
    if (pawnAttackers(after, m.to, them) > 0) continue;
    if (after.attackers(m.to, them).length > after.attackers(m.to, side).length) continue;
    out.push({ move: m.san, piece: m.piece });
  }
  const rank: Record<string, number> = { n: 0, b: 1, q: 2, r: 3 };
  return out.sort((a, b) => rank[a.piece] - rank[b.piece]);
}

function pawnTarget(c: Chess, fen: string, side: Color): PlanIdea | null {
  for (const t of targetsIn(c, side)) {
    const hitters = hittersOf(fen, side, t);
    if (hitters.length === 0) continue;
    return { kind: 'pawn-target', side, pawn: t, hitters };
  }
  return null;
}

// ── capture-target ─────────────────────────────────────────────────────────
function captureTarget(c: Chess, fen: string, side: Color): PlanIdea | null {
  if (c.turn() !== side) return null;
  const them = other(side);
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured !== 'p') continue;
    const a = new Chess(fen); a.move(m.san);
    const back = a.moves({ verbose: true }).find((r) => r.to === m.to && r.piece === 'p');
    if (!back) continue;
    a.move(back.san);
    if (!unguardablePawn(a, m.to, them)) continue;
    if (them === 'b' ? rankOf(m.to) > 5 : rankOf(m.to) < 4) continue;
    return { kind: 'capture-target', side, capture: m.san, recapture: back.san, pawn: m.to };
  }
  return null;
}

// ── fianchetto-attack ──────────────────────────────────────────────────────
const ATTACK_VETO_CP = 50;
function fianchettoAttack(c: Chess, fen: string, side: Color, sideCp: number | null, lines: readonly EngineLine[] = []): PlanIdea | null {
  if (sideCp !== null && sideCp < -100) return null;
  // THE ENGINE'S VETO (Danya r6, MMEL #95: after …O-O-O in the Glek, Black's
  // structure gives no kingside attack — Stockfish d16 has White +0.5 to +0.9
  // whatever Black tries). A direct attack is not the plan for a side the
  // engine has half a pawn worse, nor when it needs castling long and the
  // engine's line that castles leaves the side half a pawn worse.
  if (lines.length && sideCp !== null && sideCp < -ATTACK_VETO_CP) return null;
  const them = other(side);
  const back = them === 'b' ? 8 : 1;
  const king = kingOf(c, them);
  if (!king || rankOf(king) !== back || !'gh'.includes(king[0])) return null;
  const g = them === 'b' ? 'g6' : 'g3';
  const gb = them === 'b' ? 'g7' : 'g2';
  const gp = c.get(g as Square); const bp = c.get(gb as Square);
  if (!gp || gp.type !== 'p' || gp.color !== them || !bp || bp.type !== 'b' || bp.color !== them) return null;
  const mine = kingOf(c, side);
  if (!mine || 'fgh'.includes(mine[0])) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const bishops = c.findPiece({ type: 'b', color: side }).filter((b) => isDark(b) === isDark(gb));
  if (bishops.length === 0) return null;
  const moves = movesOf(fen, side);
  const mv = (san: string): boolean => moves.some((m) => m.san === san);
  // Close the centre: your d-pawn hit by their e-pawn, d-pawn push legal.
  const d4 = side === 'w' ? 'd4' : 'd5'; const e5 = side === 'w' ? 'e5' : 'e4'; const d5 = side === 'w' ? 'd5' : 'd4';
  const dp = c.get(d4 as Square); const ep = c.get(e5 as Square);
  const close = dp?.type === 'p' && dp.color === side && ep?.type === 'p' && ep.color === them && mv(d5) ? d5 : null;
  const develop: string[] = [];
  const e3 = side === 'w' ? 'e3' : 'e6'; const d2 = side === 'w' ? 'd2' : 'd7'; const h6 = side === 'w' ? 'h6' : 'h3';
  const onDiag = (s: string): boolean => {
    // The bishop's diagonal toward h6 (h3): squares where file - rank is the
    // same as h6's.
    return (fileOf(s) - rankOf(s)) === (fileOf(h6) - rankOf(h6)) || (fileOf(s) + rankOf(s)) === (fileOf(h6) + rankOf(h6));
  };
  const bishopOnDiag = bishops.find((b) => onDiag(b));
  if (!bishopOnDiag) return null;
  const queen = c.findPiece({ type: 'q', color: side })[0];
  if (queen === (side === 'w' ? 'd1' : 'd8') && !c.get(d2 as Square)) develop.push(`Q${d2}`);
  if (bishopOnDiag !== e3 && bishopOnDiag !== h6 && !c.get(e3 as Square) && moves.some((m) => m.from === bishopOnDiag && m.to === e3)) develop.unshift(`B${e3}`);
  const rights = fen.split(' ')[2] ?? '-';
  const castleLong = mine === (side === 'w' ? 'e1' : 'e8') && rights.includes(side === 'w' ? 'Q' : 'q');
  if (castleLong && lines.length && c.turn() === side) {
    const long = side === 'w' ? 'e1c1' : 'e8c8';
    const l = lines.find((x) => x.moves[0] === long);
    if (l && lineScore(l, side) < -ATTACK_VETO_CP) return null;
  }
  // The trade: a clear diagonal from the bishop to h6 (h6 empty).
  let trade: string | null = null;
  if (!c.get(h6 as Square)) {
    const df = Math.sign(fileOf(h6) - fileOf(bishopOnDiag)); const dr = Math.sign(rankOf(h6) - rankOf(bishopOnDiag));
    let f = fileOf(bishopOnDiag) + df; let r = rankOf(bishopOnDiag) + dr; let clear = true;
    while (f !== fileOf(h6)) { if (c.get(sq(f, r) as Square)) { clear = false; break; } f += df; r += dr; }
    if (clear && df !== 0) trade = `B${h6}`;
  }
  // The h-pawn at g6: its file clear up to the square that hits g6.
  let hPawn: { from: string; to: string; hits: string } | null = null;
  const hp = pawns(c, side).find((p) => p[0] === 'h');
  const h5 = side === 'w' ? 'h5' : 'h4';
  // A pawn already on (or past) h5 has no push to it: the walk toward h5
  // would never reach it (it looped forever on an h6 pawn).
  if (hp && (rankOf(h5) - rankOf(hp)) * dirOf(side) > 0) {
    let clear = true;
    for (let r = rankOf(hp) + dirOf(side); r !== rankOf(h5) + dirOf(side); r += dirOf(side)) if (c.get(sq(7, r) as Square)) clear = false;
    if (clear && rankOf(hp) !== rankOf(h5)) hPawn = { from: hp, to: h5, hits: g };
  }
  // f3 backing g4, and what g5 kicks.
  let gPawn: { support: string; kicks: string | null } | null = null;
  const f3 = side === 'w' ? 'f3' : 'f6'; const g2 = side === 'w' ? 'g2' : 'g7'; const f6 = side === 'w' ? 'f6' : 'f3';
  const fp = c.get(f3 as Square); const gpp = c.get(g2 as Square);
  if (fp?.type === 'p' && fp.color === side && gpp?.type === 'p' && gpp.color === side) {
    const kn = c.get(f6 as Square);
    gPawn = { support: f3, kicks: kn && kn.type === 'n' && kn.color === them ? f6 : null };
  }
  if (!trade && !hPawn) return null;
  return { kind: 'fianchetto-attack', side, king, bishop: gb, close, develop, castleLong, trade, hPawn, gPawn };
}

// ── fianchetto-trade ───────────────────────────────────────────────────────
// Danya r6 (Lkxw #115): "once the bishop is gone, White's king is a little
// weak". Their king castled short behind a fianchetto (g-pawn on g3/g6, the
// bishop of that colour still theirs, `fianchetto-attack` asks the kings be on
// opposite wings — this does not), and a good line of `side`'s (within
// GOOD_CP of its best) trades that bishop off in its first eight plies, with
// no bishop of that colour left to them. The squares round the king of the
// bishop's colour are the weakness the trade leaves.
function fianchettoTrade(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const them = other(side);
  const back = them === 'w' ? 1 : 8;
  const king = kingOf(c, them);
  if (!king || rankOf(king) !== back || !'gh'.includes(king[0])) return null;
  const g3 = them === 'w' ? 'g3' : 'g6'; const g2 = them === 'w' ? 'g2' : 'g7';
  const gp = c.get(g3 as Square);
  if (!gp || gp.type !== 'p' || gp.color !== them) return null;
  const colour = isDark(g2);
  const theirs = c.findPiece({ type: 'b', color: them }).filter((b) => isDark(b) === colour);
  if (theirs.length !== 1) return null;
  if (c.findPiece({ type: 'b', color: side }).filter((b) => isDark(b) === colour).length === 0) return null;
  const ls = sortedLines(lines, c.turn());
  if (!ls.length) return null;
  const top = lineScore(ls[0], side);
  for (const l of ls) {
    if (top - lineScore(l, side) > GOOD_CP) continue;
    const { moves } = playLine(fen, l.moves, 8);
    const b = new Chess(fen);
    let bishopAt = theirs[0];
    for (const m of moves) {
      try { b.move(m.san); } catch { break; }
      if (m.from === bishopAt && m.color === them) bishopAt = m.to;
      if (m.to === bishopAt && m.color === side && m.captured === 'b') {
        const squares = [...new Set([king, g2, them === 'w' ? 'f3' : 'f6', them === 'w' ? 'h3' : 'h6', them === 'w' ? 'f1' : 'f8', them === 'w' ? 'h1' : 'h8'])]
          .filter((x) => isDark(x) === colour && Math.abs(fileOf(x) - fileOf(king)) <= 1 && Math.abs(rankOf(x) - rankOf(king)) <= 2 && x !== king);
        return { kind: 'fianchetto-trade', side, king, bishop: theirs[0], trade: m.san, tradeBy: side, squares };
      }
    }
  }
  return null;
}

// ── storm-slow ─────────────────────────────────────────────────────────────
const GOOD_CP = 50;
function goodFirstMoves(fen: string, lines: readonly EngineLine[], side: Color): Move[] {
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return [];
  const top = lineScore(ls[0], side);
  return ls.filter((l) => top - lineScore(l, side) <= GOOD_CP).flatMap((l) => playLine(fen, l.moves, 1).moves.slice(0, 1));
}

/** Does `san` come among `side`'s first `n` moves of a good line (within
 *  GOOD_CP of the best)? True when the engine gave no lines. */
function inGoodLines(fen: string, lines: readonly EngineLine[], side: Color, san: string, n: number): boolean {
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return true;
  const top = lineScore(ls[0], side);
  return ls.filter((l) => top - lineScore(l, side) <= GOOD_CP).some((l) => {
    const { moves } = playLine(fen, l.moves, 2 * n);
    return moves.filter((_, i) => i % 2 === 0).some((m) => m.san === san);
  });
}

/** The opposite-wing storm the engine does not want: none of its good first
 *  moves pushes the storm pawn. Null when the engine gave no lines. */
export function stormNotWanted(fen: string, lines: readonly EngineLine[], side: Color): boolean | null {
  const c = load(fen);
  if (!c || c.turn() !== side || lines.length === 0) return null;
  const hook = pawnHook(fen, side);
  if (!hook) return null;
  const good = goodFirstMoves(fen, lines, side);
  if (good.length === 0) return null;
  return !good.some((m) => m.from === hook.pawn);
}

function stormSlow(c: Chess, fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  if (c.turn() !== side) return null;
  const them = other(side);
  const mine = kingOf(c, side); const theirs = kingOf(c, them);
  if (!mine || !theirs) return null;
  const wing = (s: string): 'k' | 'q' | null => (fileOf(s) >= 5 ? 'k' : fileOf(s) <= 2 ? 'q' : null);
  if (!wing(mine) || !wing(theirs) || wing(mine) === wing(theirs)) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const hook = pawnHook(fen, side);
  if (!hook) return null;
  if (stormNotWanted(fen, lines, side) !== true) return null;
  const piece = goodFirstMoves(fen, lines, side).find((m) => m.piece !== 'p' && m.piece !== 'k');
  if (!piece) return null;
  const dist = Math.abs(rankOf(hook.contact) - rankOf(hook.pawn));
  const homeRank = side === 'w' ? 2 : 7;
  const pushes = rankOf(hook.pawn) === homeRank && dist >= 2 ? dist - 1 : dist;
  return { kind: 'storm-slow', side, pawn: hook.pawn, contact: hook.contact, hook: hook.hook, pushes, piece: piece.san, storm: null };
}

/** THE STORM THE ENGINE SUPPORTS (his "Black's dream: …g5, …h5, …h4"): the
 *  other half of `storm-slow`. Kings on opposite wings, the side's best line
 *  leaves it no worse than a pawn down, and — for the side to move — its good
 *  first moves do push a storm pawn (`stormNotWanted` false): the storm, as
 *  moves (`stormMoves`). Silent with no read. */
function stormSupported(c: Chess, fen: string, side: Color, lines: readonly EngineLine[], prior: { fenBefore: string; san: string } | null): PlanIdea | null {
  // The standing is the line the side TO MOVE picks: a side not to move gets
  // the other side's best, never its own favourite line.
  const lsAll = sortedLines(lines, c.turn());
  if (lsAll.length === 0) return null;
  const score = lineScore(lsAll[0], side);
  // THE LOSING SIDE'S HOPE (his "Black's dream: …g5, …h5, …h4"), a TRY for
  // the side behind, not to move: its storm is said as what it hopes for,
  // never as a good plan, and a lopsided eval does not cut it (decided games
  // past six pawns are not hoping any more). Half a pawn worse is already a
  // hope, not a plan (Danya r6, MMEL #95: after …O-O-O the engine has Black
  // half a pawn worse and its storm wins nothing).
  if (score < -ATTACK_VETO_CP) {
    if (c.turn() === side || score < -600) return null;
    const st = stormMoves(c, side);
    if (!st) return null;
    return { kind: 'storm-slow', side, pawn: st.moves[0], contact: st.moves[0], hook: st.king, pushes: st.moves.length, piece: '', storm: { ...st, hope: true } };
  }
  // NEW ON THIS BOARD: the move that reached it castled or moved a king (the
  // wings just became opposite), or pushed a pawn on the storm's files.
  const tk = kingOf(c, other(side));
  if (!tk) return null;
  if (!rawFiring()) {
    if (!prior) return null;
    let pm: Move;
    try { pm = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
    const stormFile = pm.piece === 'p' && pm.color === side && Math.abs(fileOf(pm.from) - fileOf(tk)) <= 1;
    if (pm.piece !== 'k' && !stormFile) return null;
  }
  if (score < -ATTACK_VETO_CP) return null;
  if (c.turn() === side && stormNotWanted(fen, lines, side) !== false) return null;
  const st = stormMoves(c, side);
  if (!st) return null;
  const hook = pawnHook(fen, side);
  return { kind: 'storm-slow', side, pawn: hook?.pawn ?? st.moves[0], contact: hook?.contact ?? st.moves[0], hook: hook?.hook ?? st.king, pushes: st.moves.length, piece: '', storm: st };
}



// ── central-squares ────────────────────────────────────────────────────────
const CENTRE_SQ = ['d4', 'e4', 'd5', 'e5'];
/** Knights of `side` standing off the centre that can step onto a centre
 *  square now (d4, e4, d5, e5, or c5/f5 · c4/f4 in the other half) where no
 *  enemy pawn hits them and the exchange there loses nothing, and the
 *  engine's good lines (within GOOD_CP of the best) play one of those jumps
 *  in their first four plies: "put the pieces on central squares". */
function centralCandidates(c: Chess, fen: string, side: Color, kicked: ReadonlySet<string>): Move[] {
  const ring = new Set([...CENTRE_SQ, ...(side === 'w' ? ['c5', 'f5'] : ['c4', 'f4'])]);
  const wm = withMover(fen, side); const b = c.turn() === side ? c : (wm ? load(wm) : null);
  if (!b) return [];
  const them = other(side);
  const cand: Move[] = [];
  for (const m of b.moves({ verbose: true })) {
    if (m.piece !== 'n' || m.captured || (ring.has(m.from) && !kicked.has(m.from)) || !ring.has(m.to)) continue;
    const t = load(b.fen()); if (!t) continue;
    t.move({ from: m.from, to: m.to });
    if (t.attackers(m.to, them).some((s) => t.get(s)?.type === 'p')) continue;
    if (t.attackers(m.to, them).length > 0 && t.attackers(m.to, side).length === 0) continue;
    cand.push(m);
  }
  return cand;
}

/** NEW ON THIS BOARD (the positional rule, 2026-12-08): said only when the
 *  move that reached the board kicked one of `side`'s knights, or made a
 *  central jump that was not there before it. */
function centralSquares(c: Chess, fen: string, side: Color, lines: readonly EngineLine[], prior: { fenBefore: string; san: string } | null): PlanIdea | null {
  if (lines.length === 0) return null;
  if (rawFiring()) {
    // RAW FIRING: every central jump the engine's lines play, new or not.
    const ls = sortedLines(lines, c.turn());
    const top = lineScore(ls[0], c.turn());
    const all = centralCandidates(c, fen, side, new Set()).filter((m) => ls.filter((l) => c.turn() !== side || top - lineScore(l, c.turn()) <= GOOD_CP).some((l) => playLine(fen, l.moves, 4).moves.some((x) => x.color === side && x.from === m.from && x.to === m.to)));
    return all.length ? { kind: 'central-squares', side, moves: all.map((m) => m.san) } : null;
  }
  if (!prior) return null;
  const pb = load(prior.fenBefore);
  if (!pb) return null;
  let pm: Move;
  try { pm = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  const kicked = new Set<string>();
  for (const v of c.board().flat()) if (v && v.color === side && v.type === 'n' && c.attackers(v.square, other(side)).includes(pm.to) && !pb.attackers(v.square, other(side)).includes(pm.from)) kicked.add(v.square);
  const cand0 = centralCandidates(c, fen, side, kicked);
  const was = new Set(centralCandidates(pb, prior.fenBefore, side, new Set()).map((m) => `${m.from}${m.to}`));
  const ls = sortedLines(lines, c.turn());
  const top = lineScore(ls[0], c.turn());
  // The side to move: its good lines. The other side: its answer in any
  // line the engine read (each is one of the mover's tries).
  const plays = (m: Move): boolean => ls.filter((l) => c.turn() !== side || top - lineScore(l, c.turn()) <= GOOD_CP).some((l) => playLine(fen, l.moves, 4).moves.some((x) => x.color === side && x.from === m.from && x.to === m.to));
  // ABOUT THE MOVE: a knight the move kicked (it must move: its central
  // squares are the answer, read or not); or, when the move was `side`'s own
  // manoeuvre, a new central jump the engine plays.
  const kickedOnes = cand0.filter((m) => kicked.has(m.from));
  if (kickedOnes.length) return { kind: 'central-squares', side, moves: kickedOnes.map((m) => m.san) };
  if (pm.color !== side) return null;
  const cand = cand0.filter((m) => !was.has(`${m.from}${m.to}`) || m.from === pm.to ? plays(m) : plays(m) && (pm.piece === 'n'));
  if (cand.length === 0) return null;
  return { kind: 'central-squares', side, moves: cand.map((m) => m.san) };
}

// ── storm moves (read by storm-slow) ─────────────────────────────────────────────────────────────
/** Kings on opposite wings, `side` still has its queen and two or more pawns
 *  on the files of the enemy king's wing: the pawn storm those pawns can make,
 *  as moves. Each step pushes the least-advanced storm pawn (a tie goes to the
 *  pawn nearer the enemy king's file), one or two squares from home, never
 *  onto an occupied square or one an enemy pawn attacks; three moves at most.
 *  Not said for the side to move when its own engine lines skip the storm
 *  (that is `storm-slow`). */
function stormMoves(c: Chess, side: Color): { king: string; moves: string[] } | null {
  const them = other(side);
  const mine = kingOf(c, side); const theirs = kingOf(c, them);
  if (!mine || !theirs) return null;
  const wing = (s: string): 'k' | 'q' | null => (fileOf(s) >= 5 ? 'k' : fileOf(s) <= 2 ? 'q' : null);
  if (!wing(mine) || !wing(theirs) || wing(mine) === wing(theirs)) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const kf = fileOf(theirs);
  const files = [kf - 1, kf, kf + 1].filter((f) => f >= 0 && f < 8);
  const d = side === 'w' ? 1 : -1;
  const home = side === 'w' ? 2 : 7;
  const pawnsAt: Array<{ f: number; r: number }> = [];
  for (const f of files) {
    let found: { f: number; r: number } | null = null;
    for (let r = 1; r <= 8; r += 1) { const p = c.get(sq(f, r) as Square); if (p && p.type === 'p' && p.color === side && (!found || (side === 'w' ? r > found.r : r < found.r))) found = { f, r }; }
    if (found) pawnsAt.push(found);
  }
  if (pawnsAt.length < 2) return null;
  const blocked = (f: number, r: number): boolean => {
    if (r < 1 || r > 8) return true;
    if (c.get(sq(f, r) as Square)) return true;
    for (const df of [-1, 1]) { const p = sq(f + df, r + d) ? c.get(sq(f + df, r + d) as Square) : null; if (p && p.type === 'p' && p.color === them) return true; }
    return false;
  };
  const pushes: string[] = [];
  const pos = pawnsAt.map((p) => ({ ...p }));
  for (let step = 0; step < 3; step += 1) {
    const order = pos.map((p, i) => ({ i, adv: (p.r - home) * d, dist: Math.abs(p.f - kf) })).sort((a, b) => a.adv - b.adv || a.dist - b.dist);
    let moved = false;
    for (const o of order) {
      const p = pos[o.i];
      if (blocked(p.f, p.r + d)) continue;
      const two = p.r === home && !blocked(p.f, p.r + 2 * d);
      p.r += two ? 2 * d : d;
      pushes.push(sq(p.f, p.r) as string);
      moved = true;
      break;
    }
    if (!moved) break;
  }
  if (pushes.length < 2) return null;
  return { king: theirs, moves: pushes };
}

// ── majority-push ──────────────────────────────────────────────────────────
function majorityPush(c: Chess, fen: string, side: Color, sideCp: number | null): PlanIdea | null {
  if (sideCp !== null && sideCp < -50) return null;
  const them = other(side);
  const d = dirOf(side);
  const mine = pawns(c, side); const theirs = pawns(c, them);
  // A majority is the plan when it is the game's trump: the side is pawns up,
  // or the queens are off (the ending a majority is made for).
  const queensOff = c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length === 0;
  if (mine.length <= theirs.length && !queensOff) return null;
  const wingOf = (s: string): 'q' | 'k' => (fileOf(s) <= 3 ? 'q' : 'k');
  // A pawn already passed is not part of the majority: the majority is there
  // to MAKE a passer, and one already made is pushed for its own reasons.
  const passed = (p: string): boolean => !theirs.some((x) => Math.abs(fileOf(x) - fileOf(p)) <= 1 && (rankOf(x) - rankOf(p)) * d > 0);
  for (const wing of ['q', 'k'] as const) {
    const m = mine.filter((p) => wingOf(p) === wing && !passed(p)); const t = theirs.filter((p) => wingOf(p) === wing);
    if (m.length <= t.length || new Set(m.map((p) => p[0])).size <= t.length) continue;
    // The candidate: a pawn with no enemy pawn ahead on its file, the most advanced.
    const ahead = (p: string): boolean => t.some((x) => x[0] === p[0] && (rankOf(x) - rankOf(p)) * d > 0);
    const cand = m.filter((p) => !ahead(p)).sort((a, b) => (rankOf(b) - rankOf(a)) * d)[0];
    if (!cand) continue;
    const next = sq(fileOf(cand), rankOf(cand) + d);
    if (!next || c.get(next)) continue;
    const moves = movesOf(fen, side).filter((x) => x.piece === 'p' && !x.captured);
    const push = moves.find((x) => x.from === cand && x.to === next);
    if (!push) continue;
    let support: string | null = null;
    if (pawnAttackers(c, next, them) > pawnAttackers(c, next, side)) {
      // A pawn on a neighbouring file that can walk to the square guarding
      // the push (no pawn in its way; a piece of its own may still have to
      // step aside first): "c5, then d4".
      const guardSq = [sq(fileOf(next) - 1, rankOf(next) - d), sq(fileOf(next) + 1, rankOf(next) - d)].filter((x): x is Square => !!x);
      for (const g of guardSq) {
        const p = mine.find((x) => x[0] === g[0] && (rankOf(g) - rankOf(x)) * d > 0);
        if (!p) continue;
        let clear = true;
        for (let r = rankOf(p) + d; r !== rankOf(g) + d; r += d) { const o = c.get(sq(fileOf(p), r) as Square); if (o && (o.type === 'p' || o.color !== side)) clear = false; }
        if (clear && pawnAttackers(c, g, them) === 0) { support = g; break; }
      }
      if (!support) continue;
    }
    return { kind: 'majority-push', side, wing: wing === 'q' ? 'queenside' : 'kingside', count: m.length, against: t.length, pawn: cand, support, push: push.san };
  }
  return null;
}

// ── split-majorities ───────────────────────────────────────────────────────
/** THE BALANCED STRUCTURE WITH TWO MAJORITIES (his "after cxd6 the structure
 *  is balanced: White gets a queenside majority, Black a central one"): pawns
 *  level, both queens on, at least six pawns a side, and split by the a–c and
 *  d–h files each side has more pawns than the other on one of the two parts.
 *  Read for the side whose majority is on the queenside, so each board says it
 *  once. */
function splitMajorities(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const mine = pawns(c, side); const theirs = pawns(c, them);
  if (mine.length !== theirs.length || mine.length < 6) return null;
  if (c.findPiece({ type: 'q', color: 'w' }).length === 0 || c.findPiece({ type: 'q', color: 'b' }).length === 0) return null;
  const q = (ps: string[]): number => ps.filter((p) => fileOf(p) <= 2).length;
  const mq = q(mine); const tq = q(theirs);
  if (mq <= tq) return null;
  const mc = mine.length - mq; const tc = theirs.length - tq;
  if (tc <= mc) return null;
  // Real majorities: the extra pawns stand on distinct files.
  if (new Set(mine.filter((p) => fileOf(p) <= 2).map((p) => p[0])).size <= tq) return null;
  if (new Set(theirs.filter((p) => fileOf(p) > 2).map((p) => p[0])).size <= mc) return null;
  return { kind: 'split-majorities', side, wing: 'queenside', count: mq, against: tq, theirCount: tc, theirAgainst: mc };
}

// ── rooks-centre ───────────────────────────────────────────────────────────
function minorsHome(c: Chess, side: Color): boolean {
  const r = side === 'w' ? '1' : '8';
  const home: Record<string, string[]> = { n: ['b', 'g'], b: ['c', 'f'] };
  return c.board().flat().some((p) => !!p && p.color === side && (p.type === 'n' || p.type === 'b') && p.square[1] === r && home[p.type].includes(p.square[0]));
}

function rooksCentre(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, side);
  const back = side === 'w' ? 1 : 8;
  if (!king || rankOf(king) !== back || 'de'.includes(king[0])) return null;
  if (minorsHome(c, side)) return null;
  const rooks = c.findPiece({ type: 'r', color: side });
  if (rooks.length === 0) return null;
  const moves = movesOf(fen, side).filter((m) => m.piece === 'r' && !m.captured && rankOf(m.to) === back);
  const rookOnFile = (f: string): boolean => rooks.some((r) => r[0] === f);
  const pawnsOnFile = (f: string): number => [...pawns(c, 'w'), ...pawns(c, 'b')].filter((p) => p[0] === f).length;
  let open: { file: string; move: string } | null = null;
  for (const f of ['e', 'd', 'c']) {
    if (pawnsOnFile(f) !== 0 || rookOnFile(f)) continue;
    const m = moves.find((x) => x.to[0] === f);
    if (m) {
      // What the rook bears on down the open file, read by the one step
      // reader (`stepDoes` 'presses'): a target already hit, or a pinned piece.
      let after: string | null = null;
      try { const b2 = new Chess(withMover(fen, side) ?? fen); b2.move(m.san); after = b2.fen(); } catch { after = null; }
      const pr = after ? stepDoes(withMover(fen, side) ?? fen, m, after, side).find((d): d is Extract<StepDoes, { k: 'presses' }> => d.k === 'presses') : undefined;
      open = { file: f, move: m.san, ...(pr ? { presses: { piece: pr.piece, square: pr.square, pinned: pr.pinned, ...(pr.behind ? { behind: pr.behind } : {}) } } : {}) };
      break;
    }
  }
  let behind: { pawn: string; move: string } | null = null;
  for (const p of pawns(c, side)) {
    if (!'cde'.includes(p[0]) || rookOnFile(p[0])) continue;
    if (pawnAttackers(c, p, side) > 0 || c.attackers(p, them).length === 0) continue;
    const m = moves.find((x) => x.to[0] === p[0] && x.san !== open?.move);
    if (m) { behind = { pawn: p, move: m.san }; break; }
  }
  if (!open && !behind) return null;
  return { kind: 'rooks-centre', side, open, behind };
}

// ── develop-next ───────────────────────────────────────────────────────────
/** Is `san` legal for `side` once only its moves `own` are played from
 *  `fen` (the other side passing between them)? */
function legalAfterOwn(fen: string, side: Color, own: readonly string[], san: string): boolean {
  let f = fen;
  for (const o of own) {
    const c = load(withMover(f, side) ?? '');
    if (!c) return false;
    try { c.move(o); } catch { return false; }
    f = c.fen();
  }
  const c = load(withMover(f, side) ?? '');
  if (!c) return false;
  try { c.move(san); return true; } catch { return false; }
}

/** The side's pawns that face a pawn of theirs head on (the locked chain),
 *  two or more, each guarded at least as often as it is hit and hit by no
 *  pawn: null when any is short. */
function chainHeld(c: Chess, side: Color): string[] | null {
  const them: Color = side === 'w' ? 'b' : 'w';
  const step = side === 'w' ? 1 : -1;
  const out: string[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color !== side) continue;
    const front = c.get(`${p.square[0]}${Number(p.square[1]) + step}` as Square);
    if (!front || front.type !== 'p' || front.color !== them) continue;
    const hit = c.attackers(p.square, them);
    if (hit.some((q) => c.get(q)?.type === 'p')) return null;
    if (hit.length > c.attackers(p.square, side).length) return null;
    out.push(p.square);
  }
  return out.length >= 2 ? out.sort() : null;
}

function developNext(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  // THE OTHER SIDE'S PLAN TOO: on the board where it is not their move, their
  // moves inside the mover's best line (the odd plies).
  const start = c.turn() === side ? 0 : 1;
  const ls = sortedLines(lines, c.turn());
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], c.turn());
  const backRank = side === 'w' ? '1' : '8';
  // The best line first; then a good line (within GOOD_CP) whose first move
  // develops a minor from home — the developing plan as good as the best.
  for (const l of ls.filter((x) => top - lineScore(x, c.turn()) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 6 + start);
    const out: string[] = [];
    for (let i = start; i < moves.length; i += 2) {
      const m = moves[i];
      const b = load(boards[i]);
      if (!b) break;
      // Castling is development too: the king to safety and a rook to the centre.
      const castles = m.isKingsideCastle() || m.isQueensideCastle();
      const home = castles || ((m.piece === 'n' || m.piece === 'b') && m.from[1] === backRank && !m.captured && minorsHome(b, side));
      if (i === start && !home) break;
      // "X first, then Y" must be a plan the side can play on its own: Y
      // stands only when it is legal after the moves already named.
      if (home && i > start && !legalAfterOwn(fen, side, out, m.san)) break;
      if (home) out.push(m.san);
    }
    if (out.length) {
      const blocked = fianchettoBlocker(boards[start], moves[start]);
      return { kind: 'develop-next', side, moves: out, ...(blocked ? { blocked } : {}) };
    }
  }
  return rawFiring() ? developHome(fen, side, lines) : null;
}

/** A FIANCHETTO INTO ITS OWN PAWN (8O4#30, "Bb2 is a little more
 *  passive"): the bishop goes to b2/g2 (b7/g7) and the first unit on its long
 *  diagonal, within two squares, is a pawn of its own — the square that pawn
 *  stands on. `board` is the board the move is played from. */
const LONG_DIAG: Readonly<Record<string, readonly string[]>> = {
  b2: ['c3', 'd4'], g2: ['f3', 'e4'], b7: ['c6', 'd5'], g7: ['f6', 'e5'],
};
function fianchettoBlocker(board: string | undefined, m: { piece: string; to: string; color: string } | undefined): string | undefined {
  if (!board || !m || m.piece !== 'b' || !LONG_DIAG[m.to]) return undefined;
  const c = load(board);
  if (!c) return undefined;
  for (const sq of LONG_DIAG[m.to]) {
    const x = c.get(sq as Square);
    if (!x) continue;
    return x.type === 'p' && x.color === m.color ? sq : undefined;
  }
  return undefined;
}

/** RAW FIRING (`firingSwitch`): the develop plan when the best line's first
 *  move is not a developing one — the squares each home minor can come out
 *  to, as CHOICES per piece (`groups`), never a sequence, and never the
 *  obviously bad ones (David 2026-12-15: no cap per piece; "can we not name
 *  the obvious bad choices?"). Obviously bad, each read off the board:
 *   - a square an enemy pawn hits, or where the piece is simply lost;
 *   - a knight on the rim (a- or h-file);
 *   - a bishop in front of its own unmoved centre pawn (it shuts in d2/e2);
 *   - a move an engine line on this board rates clearly below its best. */
function developHome(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c || !minorsHome(c, side)) return null;
  const backRank = side === 'w' ? '1' : '8';
  const pawnRank = side === 'w' ? '2' : '7';
  const blockRank = side === 'w' ? '3' : '6';
  const them = other(side);
  const ls = c.turn() === side ? sortedLines(lines, side) : [];
  const top = ls.length ? lineScore(ls[0], side) : 0;
  const poor = new Set(ls.filter((l) => top - lineScore(l, side) > GOOD_CP).map((l) => l.moves[0]?.slice(0, 4)));
  const groups = new Map<string, string[]>();
  for (const m of movesOf(fen, side)) {
    if ((m.piece !== 'n' && m.piece !== 'b') || m.from[1] !== backRank || m.captured) continue;
    if (m.piece === 'n' && (m.to[0] === 'a' || m.to[0] === 'h')) continue;
    if (m.piece === 'b' && m.to[1] === blockRank && (m.to[0] === 'd' || m.to[0] === 'e')) {
      const own = c.get(`${m.to[0]}${pawnRank}` as Square);
      if (own && own.type === 'p' && own.color === side) continue;
    }
    if (poor.has(`${m.from}${m.to}`)) continue;
    const t = load(withMover(fen, side) ?? '');
    if (!t) continue;
    try { t.move({ from: m.from, to: m.to }); } catch { continue; }
    if (t.attackers(m.to, them).some((x) => t.get(x)?.type === 'p')) continue;
    if (legalSeeGainFor(t.fen(), m.to, them) > 0) continue;
    groups.set(m.from, [...(groups.get(m.from) ?? []), m.san]);
  }
  const gs = [...groups.values()];
  return gs.length ? { kind: 'develop-next', side, moves: gs.flat(), groups: gs } : null;
}

/** THE DEVELOPING MOVES `planIdeas` says for `side` on `fen` (develop-next,
 *  the one owner of "their next move is to bring out X"). */
export function developNextOf(fen: string, side: Color, lines: readonly EngineLine[]): readonly string[] {
  const p = developNext(fen, side, lines);
  return p && p.kind === 'develop-next' ? p.moves : [];
}

// ── swing ──────────────────────────────────────────────────────────────────
function zoneOf(king: string, them: Color, fen: string): Square[] {
  // A king still at home with short castling ahead is read at its castled square.
  const rights = fen.split(' ')[2] ?? '-';
  let k = king;
  if ((king === 'e8' && them === 'b' && rights.includes('k')) || (king === 'e1' && them === 'w' && rights.includes('K'))) k = them === 'b' ? 'g8' : 'g1';
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -2; dr <= 2; dr += 1) { const s = sq(fileOf(k) + df, rankOf(k) + dr); if (s) out.push(s); }
  return out;
}

function swing(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const start = c.turn() === side ? 0 : 1;
  const them = other(side);
  const king = kingOf(c, them);
  if (!king) return null;
  const ls = sortedLines(lines, c.turn());
  if (ls.length === 0 || lineScore(ls[0], side) < -50) return null;
  const zone = zoneOf(king, them, fen);
  if (!'efgh'.includes(king[0])) return null;
  // The best line first; then a good line (within GOOD_CP) whose first move of
  // the side swings — an attacking option as good as the best.
  const top = lineScore(ls[0], c.turn());
  for (const l of ls.filter((x) => top - lineScore(x, c.turn()) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 6);
    for (let i = start; i < moves.length; i += 2) {
      if (l !== ls[0] && i !== start) break;
      const m = moves[i];
      if (m.captured || !'qrn'.includes(m.piece)) continue;
      if (fileOf(m.to) < 5) continue;
      const before = load(boards[i]); const after = load(boards[i + 1]);
      if (!before || !after) continue;
      const count = (b: Chess, from: string): number => zone.filter((z) => b.attackers(z, side).includes(from as Square)).length;
      const gain = count(after, m.to) - count(before, m.from);
      if (gain < 1) continue;
      return { kind: 'swing', side, move: m.san, piece: m.piece, king, gain, first: l === ls[0] && i === 0 && start === 0, best: l === ls[0] };
    }
  }
  return null;
}

// ── move reads: castle-signal, pawn-freed, target-shift ───────────────────
function castleSignal(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore);
  if (!b) return null;
  let m: Move;
  try { m = b.move(prior.san); } catch { return null; }
  if (m.piece !== 'r') return null;
  const mover = m.color;
  const before = prior.fenBefore.split(' ')[2] ?? '-'; const after = fen.split(' ')[2] ?? '-';
  const short = mover === 'w' ? 'K' : 'k'; const long = mover === 'w' ? 'Q' : 'q';
  if (!before.includes(short) || after.includes(short) || !after.includes(long)) return null;
  const king = mover === 'w' ? 'e1' : 'e8';
  return { kind: 'castle-signal', side: mover, move: m.san, king };
}

function pawnFreed(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece === 'p' || m.piece === 'k') return null;
  const mover = m.color;
  const pawnSq = sq(fileOf(m.from), rankOf(m.from) - dirOf(mover));
  const p = pawnSq ? a.get(pawnSq) : null;
  if (!pawnSq || !p || p.type !== 'p' || p.color !== mover) return null;
  const pushes = movesOf(fen, mover).filter((x) => x.from === pawnSq && !x.captured).map((x) => x.san);
  if (pushes.length === 0) return null;
  // At least one of the freed pushes is a break: it lands hitting an enemy pawn.
  const hit = movesOf(fen, mover).filter((x) => x.from === pawnSq && !x.captured)
    .flatMap((x) => pawnHits(x.to, mover).filter((h) => { const q = a.get(h); return !!q && q.type === 'p' && q.color !== mover; }));
  if (hit.length === 0) return null;
  return { kind: 'pawn-freed', side: mover, move: m.san, pawn: pawnSq, pushes, hits: hit[0] };
}

/** The mover's own move before the last one: the third move from the end of the game, with its board.
 *  Null with fewer than three moves or a history that does not replay. */
export function ownBeforeOf(history: readonly string[]): { fenBefore: string; san: string } | null {
  if (history.length < 3) return null;
  try {
    const c = new Chess();
    for (const s of history.slice(0, -3)) c.move(s);
    const fenBefore = c.fen();
    return { fenBefore, san: c.move(history[history.length - 3]).san };
  } catch { return null; }
}

/** The break the mover prepared a move ago and did not play now. Board facts only: no verdict on the choice. */
export function planHeld(ownBefore: { fenBefore: string; san: string }, prior: { fenBefore: string; san: string }): PlanIdea | null {
  let before: Chess; let m: Move; let own: Move;
  try { const o = new Chess(ownBefore.fenBefore); own = o.move(ownBefore.san); before = new Chess(prior.fenBefore); m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (own.color !== m.color || m.piece !== 'p' || m.captured) return null;
  // What the earlier move freed, read on the board right after it.
  const afterOwn = new Chess(ownBefore.fenBefore); afterOwn.move(ownBefore.san);
  const freed = pawnFreed(ownBefore, afterOwn.fen());
  if (!freed || freed.kind !== 'pawn-freed' || m.from === freed.pawn) return null;
  // The break is still on: the freed pawn stands where it stood, and a push of it still hits their pawn.
  const mover = m.color;
  const still = movesOf(prior.fenBefore, mover).filter((x) => x.from === freed.pawn && !x.captured)
    .filter((x) => pawnHits(x.to, mover).some((h) => { const q = before.get(h); return !!q && q.type === 'p' && q.color !== mover; }));
  if (still.length === 0) return null;
  // Same wing only: a pawn move on the other side of the board is not a change of this plan.
  if ((fileOf(m.from) <= 3) !== (fileOf(freed.pawn) <= 3)) return null;
  const hit = pawnHits(still[0].to, mover).find((h) => { const q = before.get(h); return !!q && q.type === 'p' && q.color !== mover; });
  return hit ? { kind: 'plan-held', side: mover, move: m.san, held: still[0].san, by: own.san, pawn: freed.pawn, hits: hit } : null;
}

function weakSet(c: Chess, color: Color): Set<string> {
  const home = color === 'w' ? 2 : 7;
  return new Set(pawns(c, color).filter((p) => 'bcdefg'.includes(p[0]) && rankOf(p) !== home && unguardablePawn(c, p, color)));
}

function targetShift(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece !== 'p') return null;
  const mover = m.color;
  const was = weakSet(b, mover); const now = weakSet(a, mover);
  const fresh = [...now].filter((p) => !was.has(p) && p !== m.to);
  if (fresh.length === 0) return null;
  // The pawn in front of the mover's own king first: of two pawns a push leaves
  // unguardable (f4 with the king on h2: e4 and g3), the king's is the one that
  // matters most (mirror -FRuDd_oXz4 #86).
  const king = kingOf(a, mover);
  const shields = (p: string): boolean => !!king && Math.abs(fileOf(king) - fileOf(p)) <= 1 && Math.abs(rankOf(king) - rankOf(p)) <= 2;
  const pawn = fresh.find(shields) ?? fresh[0];
  const shieldsKing = king && shields(pawn) ? king : null;
  return { kind: 'target-shift', side: other(mover), move: m.san, pawn, was: [...was].filter((p) => now.has(p)), shieldsKing };
}

// ── greek-gift-setup ───────────────────────────────────────────────────────
/** Their king still in the centre with short castling ahead; your bishop on
 *  the diagonal to h7 (h2) with the path clear; h7 a pawn nothing but the king
 *  would guard once castled (no knight on f6); a knight of yours one jump from
 *  g5 (g4) and your queen on the board: the Greek-gift setup, if they castle. */
function greekGiftSetup(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, them);
  const home = them === 'b' ? 'e8' : 'e1';
  const rights = c.fen().split(' ')[2] ?? '-';
  if (king !== home || !rights.includes(them === 'b' ? 'k' : 'K')) return null;
  const h7 = them === 'b' ? 'h7' : 'h2'; const f6 = them === 'b' ? 'f6' : 'f3'; const g5 = them === 'b' ? 'g5' : 'g4';
  const hp = c.get(h7 as Square);
  if (!hp || hp.type !== 'p' || hp.color !== them) return null;
  const fk = c.get(f6 as Square);
  if (fk && fk.type === 'n' && fk.color === them) return null;
  // Guards of h7 other than the king and the h8 rook (which castling moves).
  const guards = c.attackers(h7 as Square, them).filter((a) => { const p = c.get(a); return !!p && p.type !== 'k' && !(p.type === 'r' && a === (them === 'b' ? 'h8' : 'h1')); });
  if (guards.length > 0) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const bishop = c.findPiece({ type: 'b', color: side }).find((b) => {
    const df = Math.sign(fileOf(h7) - fileOf(b)); const dr = Math.sign(rankOf(h7) - rankOf(b));
    if (Math.abs(fileOf(h7) - fileOf(b)) !== Math.abs(rankOf(h7) - rankOf(b)) || df === 0) return false;
    for (let f = fileOf(b) + df, r = rankOf(b) + dr; f !== fileOf(h7); f += df, r += dr) if (c.get(sq(f, r) as Square)) return false;
    return true;
  });
  if (!bishop) return null;
  // The bishop has to STAND there: one they take for free on their move (the
  // line just took a piece with it, …Ng6 Bxg6, and …hxg6 is next) aims at
  // nothing (6si #99). With the side to move, a hit bishop still has its turn.
  if (c.turn() === them && legalSeeGainFor(c.fen(), bishop, them) > 0) return null;
  const jumps = (x: string): string[] => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([a, b]) => sq(fileOf(x) + a, rankOf(x) + b)).filter((y): y is Square => !!y);
  const knight = c.findPiece({ type: 'n', color: side }).find((n) => jumps(n).includes(g5 as Square) && !c.get(g5 as Square));
  if (!knight) return null;
  return { kind: 'greek-gift-setup', side, bishop, knight, king: home };
}

// ── outpost-trade ──────────────────────────────────────────────────────────
/** A bishop move of yours that offers a trade of their same-coloured bishop
 *  when that bishop is the only piece of theirs guarding a hole in their half
 *  (no pawn of theirs can ever cover it) that a knight of yours can reach in
 *  three jumps. */
function outpostTrade(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const moves = movesOf(fen, side).filter((m) => m.piece === 'b' && !m.captured);
  const theirBishops = c.findPiece({ type: 'b', color: them });
  const knights = c.findPiece({ type: 'n', color: side });
  if (knights.length === 0) return null;
  const reach = (from: string, to: string, n: number): boolean => {
    let front = new Set<string>([from]);
    for (let k = 0; k < n; k += 1) {
      const next = new Set<string>();
      for (const x of front) for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        const y = sq(fileOf(x) + a, rankOf(x) + b);
        if (!y) continue;
        if (y === to) return true;
        const o = c.get(y);
        if (!o || o.color !== side) next.add(y);
      }
      front = next;
    }
    return false;
  };
  const pawnCanCover = (hole: string): boolean => {
    for (const df of [-1, 1]) {
      const f = fileOf(hole) + df;
      if (f < 0 || f > 7) continue;
      for (const p of pawns(c, them)) if (fileOf(p) === f && (rankOf(p) - rankOf(hole)) * dirOf(them) < 0) return true;
    }
    return false;
  };
  for (const tb of theirBishops) {
    for (let f = 0; f < 8; f += 1) for (let r = 1; r <= 8; r += 1) {
      const hole = sq(f, r) as Square;
      if (them === 'b' ? r < 5 || r > 6 : r < 3 || r > 4) continue;
      if (!'cdef'.includes(hole[0]) || c.get(hole)) continue;
      const guards = c.attackers(hole, them);
      if (guards.length !== 1 || guards[0] !== tb || pawnCanCover(hole)) continue;
      const knight = knights.find((n) => reach(n, hole, 3));
      if (!knight) continue;
      const m = moves.find((x) => {
        const a = new Chess(withMover(fen, side) as string); a.move(x.san);
        return a.attackers(tb, side).includes(x.to) && a.attackers(x.to, them).includes(tb);
      });
      if (m) return { kind: 'outpost-trade', side, move: m.san, bishop: tb, hole, knight };
    }
  }
  return null;
}

// ── if-kicked ──────────────────────────────────────────────────────────────
/** In a good line of the side to move (within GOOD_CP), their move newly hits
 *  a bishop of yours and your reply retreats it to a square whose diagonal
 *  reaches a square next to their castled king: "if they kick it, it drops
 *  back aimed at the king". */
function ifKicked(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn(); const side = other(mover);
  const king = kingOf(c, mover);
  if (!king || !'gh'.includes(king[0])) return null;
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], mover);
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 12);
    for (let i = 0; i + 1 < moves.length; i += 2) {
      const m = moves[i]; const reply = moves[i + 1];
      const before = load(boards[i]); const after = load(boards[i + 1]); const end = load(boards[i + 2]);
      if (!before || !after || !end || reply.piece !== 'b' || reply.captured) continue;
      if (!after.attackers(reply.from, mover).includes(m.to) || before.attackers(reply.from, mover).includes(m.from)) continue;
      const k = kingOf(end, mover);
      if (!k) continue;
      const zone = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => sq(fileOf(k) + df, rankOf(k) + dr))).filter((y): y is Square => !!y && y !== k);
      // The bishop's diagonal reaches the king's zone, through empty squares or its first piece.
      const aims = zone.some((z) => {
        if (Math.abs(fileOf(z) - fileOf(reply.to)) !== Math.abs(rankOf(z) - rankOf(reply.to)) || z === reply.to) return false;
        const df = Math.sign(fileOf(z) - fileOf(reply.to)); const dr = Math.sign(rankOf(z) - rankOf(reply.to));
        for (let f = fileOf(reply.to) + df, r = rankOf(reply.to) + dr; f !== fileOf(z); f += df, r += dr) { const o = end.get(sq(f, r) as Square); if (o && o.color === side) return false; }
        return true;
      });
      if (!aims) continue;
      return { kind: 'if-kicked', side, their: m.san, piece: 'b', from: reply.from, to: reply.to, king: k, also: [], played: false };
    }
  }
  return null;
}


/** THE KICK JUST PLAYED (his "if …Na5, the bishop drops to d3 aiming at the
 *  king"): the move that reached the board newly attacks a bishop or knight
 *  of the side to move with a cheaper unit (or a knight on a bishop), and
 *  that piece has quiet retreats toward its own side, safe there, that bear
 *  on a square beside the kicker's king. */
function kickedJustNow(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const c = load(fen); const before = load(prior.fenBefore);
  if (!c || !before || c.inCheck()) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  const side = c.turn(); const kicker = other(side);
  const king = kingOf(c, kicker);
  if (!king) return null;
  const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const zone = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => sq(fileOf(king) + df, rankOf(king) + dr))).filter((y): y is Square => !!y && y !== king);
  const back = side === 'w' ? -1 : 1;
  for (const v of c.board().flat()) {
    if (!v || v.color !== side || (v.type !== 'b' && v.type !== 'n')) continue;
    if (!c.attackers(v.square, kicker).includes(m.to) || before.attackers(v.square, kicker).includes(m.from)) continue;
    if (V[m.piece] > V[v.type] || m.piece === v.type) continue;
    const to: string[] = [];
    for (const x of c.moves({ verbose: true })) {
      if (x.from !== v.square || x.captured || Math.sign(rankOf(x.to) - rankOf(x.from)) !== back) continue;
      const t = load(c.fen()); if (!t) continue;
      t.move({ from: x.from, to: x.to });
      if (t.attackers(x.to, kicker).length) continue;
      if (!zone.some((z) => { const o = t.get(z); return !(o && o.color === side) && t.attackers(z, side).includes(x.to); })) continue;
      to.push(x.to);
    }
    if (to.length) return { kind: 'if-kicked', side, their: m.san, piece: v.type, from: v.square, to: to[0], king, also: to.slice(1), played: true };
  }
  return null;
}


/** THE TENSION GIVEN UP (his "provoking …c4 was the point of Bd3"): the move
 *  that reached the board is a piece of `side` stepping off a square an
 *  enemy pawn hits (it was kicked), and that pawn, one square back, would hit
 *  a pawn of `side` it no longer hits — it passed that square to kick, so the
 *  pressure on that pawn is gone. */
function tensionGone(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const c = load(fen); const pb = load(prior.fenBefore);
  if (!c || !pb) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece === 'p' || m.piece === 'k' || m.captured) return null;
  const side = m.color; const them = other(side);
  const kicker = pb.attackers(m.from, them).find((s2) => pb.get(s2)?.type === 'p');
  if (!kicker) return null;
  const dBack = them === 'w' ? -1 : 1;
  const back = sq(fileOf(kicker), rankOf(kicker) + dBack);
  if (!back || c.get(back)) return null;
  for (const df of [-1, 1]) {
    const hitNow = sq(fileOf(kicker) + df, rankOf(kicker) - dBack);
    const hitBack = sq(fileOf(kicker) + df, rankOf(kicker));
    const p = hitBack ? c.get(hitBack) : null;
    if (!p || p.type !== 'p' || p.color !== side) continue;
    const now = hitNow ? c.get(hitNow) : null;
    if (now && now.type === 'p' && now.color === side) continue;
    if (!hitBack) continue;
    return { kind: 'tension-gone', side, pawn: kicker, kicked: m.from, piece: m.piece, released: hitBack };
  }
  return null;
}


/** THE KICK AS A TRY (his "if …Na5, the bishop drops to d3 aiming at the
 *  king"): when the engine has read the board, a natural candidate of the
 *  side to move — a quiet knight move that newly hits an enemy bishop — after
 *  which that bishop has safe retreats toward its side that bear on the
 *  kicker's king. Said as "if", whatever the kick costs (a try's stake is the
 *  decision, not the eval). */
function kickTry(c: Chess, fen: string): PlanIdea | null {
  for (const m of c.moves({ verbose: true })) {
    // The natural kick: a knight to the rim (…Na5, …Nh5) hitting a bishop.
    if (m.captured || m.piece !== 'n' || !'ah'.includes(m.to[0])) continue;
    const t = load(fen); if (!t) return null;
    t.move({ from: m.from, to: m.to });
    if (t.inCheck()) continue;
    const k = kickedJustNow({ fenBefore: fen, san: m.san }, t.fen());
    if (!k || k.kind !== 'if-kicked' || k.piece !== 'b') continue;
    // Only when the retreat GAINS the aim: the bishop does not bear on the
    // kicker's king's squares from where it stands now.
    const king = k.king;
    const zone = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => sq(fileOf(king) + df, rankOf(king) + dr))).filter((y): y is Square => !!y && y !== king);
    if (zone.some((z) => c.attackers(z, other(c.turn())).includes(k.from as Square))) continue;
    return { ...k, played: false };
  }
  return null;
}


/** ONLY A MOVE ORDER (his "treat it like a normal King's Indian, not as a
 *  special case"): the board is off the named book after the move that
 *  reached it, and one move of the side to move and a reply of the other side
 *  land on a named book position of the same move count — the same opening
 *  reached by another order. An engine move is preferred for the first move. */
const MOVE_ORDER_MEMO = new Map<string, PlanIdea | null>();
function moveOrder(c: Chess, fen: string, lines: readonly EngineLine[], prior: { fenBefore: string; san: string } | null): PlanIdea | null {
  if (!prior || !openingPositionsLoaded()) return null;
  // Pure on the board and the engine's first moves; the line walkers ask it of
  // the same boards again and again (a ply of the Review walk spent minutes
  // here once every try had a read), so the answer is kept.
  const memoKey = `${fen}|${lines.map((l) => l.moves[0]?.slice(0, 4)).join(',')}`;
  const kept = MOVE_ORDER_MEMO.get(memoKey);
  if (kept !== undefined) return kept;
  if (MOVE_ORDER_MEMO.size > 20000) MOVE_ORDER_MEMO.clear();
  const found = moveOrderRead(c, fen, lines);
  MOVE_ORDER_MEMO.set(memoKey, found);
  return found;
}
function moveOrderRead(c: Chess, fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  if (openingAtPosition(fen)) return null;
  const ply = (Number(fen.split(' ')[5]) - 1) * 2 + (c.turn() === 'b' ? 1 : 0);
  if (ply > 24) return null;
  const engine = new Set(lines.map((l) => l.moves[0]?.slice(0, 4)));
  const b = load(fen); if (!b) return null;
  const firsts = b.moves({ verbose: true }).sort((x, y) => Number(engine.has(y.from + y.to)) - Number(engine.has(x.from + x.to)));
  for (const m of firsts) {
    b.move({ from: m.from, to: m.to, promotion: m.promotion });
    for (const r of b.moves({ verbose: true })) {
      b.move({ from: r.from, to: r.to, promotion: r.promotion });
      const hit = openingAtPosition(b.fen());
      b.undo();
      if (hit && hit.plies === ply + 2) { b.undo(); return { kind: 'move-order', side: other(c.turn()), first: m.san, reply: r.san, name: hit.name }; }
    }
    b.undo();
  }
  return null;
}

// ── base-choice ────────────────────────────────────────────────────────────
/** Your pawn at the base of a chain (it guards a pawn of yours diagonally
 *  ahead) hit by a pawn of theirs, with no pawn guarding it, and a one-step
 *  push that would guard it. On the move: the engine's line that pushes it
 *  against a good line (within 80 cp) that develops a minor from home and lets
 *  them take the base — priced. After a developing move that let it go: the
 *  push that would have held it, and their best line taking. */
function baseOf(c: Chess, side: Color): { base: Square; hit: Square } | null {
  const them = other(side);
  for (const p of pawns(c, side)) {
    if (!'cdef'.includes(p[0])) continue;
    const ahead = pawnHits(p, side).some((a) => { const x = c.get(a); return !!x && x.type === 'p' && x.color === side; });
    if (!ahead || pawnAttackers(c, p, side) > 0) continue;
    const hit = c.attackers(p, them).find((a) => c.get(a)?.type === 'p');
    if (hit) return { base: p, hit };
  }
  return null;
}

function guardPush(fen: string, side: Color, base: string): string | null {
  return movesOf(fen, side).find((m) => m.piece === 'p' && !m.captured && Math.abs(rankOf(m.to) - rankOf(m.from)) === 1 && pawnHits(m.to, side).includes(base as Square))?.san ?? null;
}

function baseChoice(c: Chess, fen: string, lines: readonly EngineLine[], prior: { fenBefore: string; san: string } | null): PlanIdea | null {
  const toMove = c.turn();
  const ls = sortedLines(lines, toMove);
  if (ls.length === 0) return null;
  // On the move: hold or develop.
  const b = baseOf(c, toMove);
  if (b) {
    const hold = guardPush(fen, toMove, b.base);
    const top = lineScore(ls[0], toMove);
    const play = (l: EngineLine) => playLine(fen, l.moves, 2).moves;
    const holdLine = hold ? ls.find((l) => play(l)[0]?.san === hold) : undefined;
    const devLine = ls.find((l) => {
      const [m, r] = play(l);
      return !!m && !!r && (m.piece === 'n' || m.piece === 'b') && m.from[1] === (toMove === 'w' ? '1' : '8') && r.to === b.base && !!r.captured;
    });
    if (hold && holdLine && devLine && top - lineScore(devLine, toMove) <= 80) {
      const [m, r] = play(devLine);
      return { kind: 'base-choice', side: toMove, base: b.base, hold, develop: m.san, capture: r.san, costCp: lineScore(holdLine, toMove) - lineScore(devLine, toMove), played: false };
    }
  }
  // After a developing move of the other side that left its base to a capture.
  if (prior) {
    const before = load(prior.fenBefore);
    if (!before) return null;
    let m: Move;
    try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
    if (m.piece !== 'n' && m.piece !== 'b') return null;
    const mover = m.color;
    const ba = baseOf(c, mover);
    if (!ba) return null;
    const hold = guardPush(prior.fenBefore, mover, ba.base);
    const first = playLine(fen, ls[0].moves, 1).moves[0];
    if (!hold || !first || first.to !== ba.base || !first.captured) return null;
    return { kind: 'base-choice', side: mover, base: ba.base, hold, develop: m.san, capture: first.san, costCp: 0, played: true };
  }
  return null;
}

// ── material-open ──────────────────────────────────────────────────────────
/** A pawn capture by a side already a pawn or more ahead (on the board before
 *  it) that leaves its own file without a pawn of its: opening lines suits the
 *  side ahead, and the engine (when it has lines) keeps it a pawn better. */
function materialOpen(fen: string, lines: readonly EngineLine[], prior: { fenBefore: string; san: string }): PlanIdea | null {
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece !== 'p' || !m.captured) return null;
  const side = m.color;
  // Ahead before the capture, or ahead by it (the pawn it wins): either way
  // the side opening lines is the one with more material.
  const ahead = Math.max(materialBalance(prior.fenBefore), materialBalance(fen)) * (side === 'w' ? 1 : -1);
  if (ahead < 1) return null;
  const c = load(fen);
  if (!c || pawns(c, side).some((p) => p[0] === m.from[0])) return null;
  const ls = sortedLines(lines, c.turn());
  if (ls.length && lineScore(ls[0], side) < 50) return null;
  return { kind: 'material-open', side, move: m.san, ahead, file: m.from[0] };
}

// ── line-regain ────────────────────────────────────────────────────────────
/** In the best line, the side not to move is behind after the first reply,
 *  and one of its next two moves captures back to level or better. */
function lineRegain(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn(); const side = other(mover);
  const best = sortedLines(lines, mover)[0];
  if (!best) return null;
  const { moves, boards } = playLine(fen, best.moves, 5);
  if (moves.length < 2) return null;
  const mat = (f: string): number => materialBalance(f) * (side === 'w' ? 1 : -1);
  const down = mat(boards[1]);
  if (down > -1) return null;
  for (const i of [1, 3]) {
    const m = moves[i];
    if (!m || !m.captured) continue;
    // Taking straight back on the same square is a recapture, not a plan.
    if (i === 1 && m.to === moves[0].to) continue;
    if (mat(boards[i + 1]) >= 0 && mat(boards[i + 1]) > down) return { kind: 'line-regain', side, after: moves[0].san, between: moves.slice(1, i).map((x) => x.san), regain: m.san, pawns: mat(boards[i + 1]) - down };
  }
  return null;
}

// ── route ──────────────────────────────────────────────────────────────────
/** A good line of the mover (within GOOD_CP) in which one piece of a side
 *  makes two of that side's moves in a row, quietly: the route it takes. */
function route(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea[] {
  const c = load(fen);
  if (!c) return [];
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return [];
  const top = lineScore(ls[0], mover);
  const start = mover === side ? 0 : 1;
  const reachOf = (x: string): number => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].filter(([df, dr]) => !!sq(fileOf(x) + df, rankOf(x) + dr)).length;
  const rel = (x: string): number => (side === 'w' ? rankOf(x) : 9 - rankOf(x));
  const out: PlanIdea[] = [];
  const seen = new Set<string>();
  const add = (p: Extract<PlanIdea, { kind: 'route' }>): void => { const k = p.moves.join(' '); if (!seen.has(k)) { seen.add(k); out.push(p); } };
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves } = playLine(fen, l.moves, 8);
    for (let i = start; i < moves.length; i += 2) {
      const a = moves[i]; const b = moves[i + 2];
      if (a.captured || a.piece !== 'n') continue;
      // A knight's manoeuvre: two quiet jumps, ending out of its own two back
      // ranks on a square where it reaches more than where it started.
      if (b && !b.captured && b.from === a.to && b.to !== a.from && rel(b.to) >= 3 && reachOf(b.to) > reachOf(a.from)) {
        add({ kind: 'route', side, piece: 'n', moves: [a.san, b.san], first: l === ls[0] && i === start, from: a.from });
        break;
      }
      // A single jump out of a passive post, in the best line: a knight on its
      // own two back ranks reaching four squares or fewer, to one reaching more.
      if (l === ls[0] && i <= start + 2 && rel(a.from) <= 2 && reachOf(a.from) <= 4 && rel(a.to) >= 3 && reachOf(a.to) > reachOf(a.from)) {
        add({ kind: 'route', side, piece: 'n', moves: [a.san], first: i === start, from: a.from });
      }
    }
  }
  return out;
}

// ── minority-attack ────────────────────────────────────────────────────────
/** The Carlsbad shape: on the queenside your a- and b-pawns face three of
 *  theirs (a, b, c), their c-pawn on its sixth/third rank behind a d-pawn, and
 *  your c-file has no pawn: b4 and b5 at their c-pawn, a rook to the b-file. */
function minorityAttack(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const mine = pawns(c, side).filter((p) => 'abc'.includes(p[0]));
  const theirs = pawns(c, them).filter((p) => 'abc'.includes(p[0]));
  if (mine.length !== 2 || theirs.length !== 3) return null;
  if (!mine.some((p) => p[0] === 'a') || !mine.some((p) => p[0] === 'b')) return null;
  const c6 = them === 'b' ? 'c6' : 'c3'; const d5 = them === 'b' ? 'd5' : 'd4'; const d4 = side === 'w' ? 'd4' : 'd5';
  const cp = c.get(c6 as Square); const dp = c.get(d5 as Square); const my = c.get(d4 as Square);
  if (cp?.type !== 'p' || cp.color !== them || dp?.type !== 'p' || dp.color !== them || my?.type !== 'p' || my.color !== side) return null;
  const b5 = side === 'w' ? 'b5' : 'b4';
  const bPawn = mine.find((p) => p[0] === 'b') as string;
  for (let r = rankOf(bPawn) + dirOf(side); r !== rankOf(b5) + dirOf(side); r += dirOf(side)) if (c.get(sq(1, r) as Square)?.type === 'p') return null;
  const steps = side === 'w' ? ['b4', 'b5'] : ['b5', 'b4'];
  const rookMove = movesOf(fen, side).find((m) => m.piece === 'r' && m.to[0] === 'b' && rankOf(m.to) === (side === 'w' ? 1 : 8));
  return { kind: 'minority-attack', side, pawns: steps.filter((s2) => s2 !== bPawn), target: c6, rook: rookMove?.san ?? null };
}

// ── king-in ────────────────────────────────────────────────────────────────
/** An ending (no queens, at most two pieces a side besides pawns): the side's
 *  king walks toward the centre in the mover's best line. */
function kingIn(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea | null {
  const c = load(fen);
  if (!c || c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length > 0) return null;
  const pieces = (col: Color): number => c.board().flat().filter((p) => p && p.color === col && p.type !== 'p' && p.type !== 'k').length;
  if (pieces('w') > 3 || pieces('b') > 3) return null;
  const best = sortedLines(lines, c.turn())[0];
  if (!best) return null;
  const start = c.turn() === side ? 0 : 1;
  const { moves } = playLine(fen, best.moves, 6);
  const dist = (s2: string): number => Math.max(Math.abs(fileOf(s2) - 3.5), Math.abs(rankOf(s2) - 4.5));
  const out: string[] = [];
  for (let i = start; i < moves.length; i += 2) {
    const m = moves[i];
    if (m.piece === 'k' && dist(m.to) < dist(m.from)) out.push(m.san);
  }
  return out.length ? { kind: 'king-in', side, moves: out } : null;
}

// ── rook-behind ────────────────────────────────────────────────────────────
/** A good line's rook move to the file of a pawn of its own side, behind it,
 *  where that pawn has a push that hits an enemy pawn: the rook backs the break. */
function rookBehind(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], mover);
  const start = mover === side ? 0 : 1;
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 4);
    for (let i = start; i < moves.length; i += 2) {
      const m = moves[i];
      if (m.piece !== 'r' || m.captured) continue;
      const b = load(boards[i + 1]);
      if (!b) continue;
      const pawn = pawns(b, side).filter((p) => p[0] === m.to[0] && (rankOf(p) - rankOf(m.to)) * dirOf(side) > 0)
        .sort((x, y) => (rankOf(x) - rankOf(y)) * dirOf(side))[0];
      if (!pawn) continue;
      let clear = true;
      for (let r = rankOf(m.to) + dirOf(side); r !== rankOf(pawn); r += dirOf(side)) if (b.get(sq(fileOf(pawn), r) as Square)) clear = false;
      const next = sq(fileOf(pawn), rankOf(pawn) + dirOf(side));
      if (!clear || !next || b.get(next)) continue;
      const hits = pawnHits(next, side).some((h) => { const q = b.get(h); return !!q && q.type === 'p' && q.color !== side; });
      if (hits) return { kind: 'rook-behind', side, move: m.san, pawn, push: next };
      break;
    }
  }
  return null;
}

// ── open-file-king ─────────────────────────────────────────────────────────
/** A file on the enemy king's wing with no pawn of the side (and none of the
 *  enemy's either, or only one), with a rook of the side on it: the file is
 *  already open, so no pawn storm is needed to get at the king. */
function openFileKing(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, them);
  if (!king || !'fgh'.includes(king[0])) return null;
  for (const f of ['h', 'g', 'f']) {
    if (Math.abs(fileOf(f + '1') - fileOf(king)) > 1) continue;
    if (pawns(c, side).some((p) => p[0] === f)) continue;
    const rook = c.findPiece({ type: 'r', color: side }).find((r) => r[0] === f);
    if (!rook) continue;
    return { kind: 'open-file-king', side, file: f, rook, king, half: pawns(c, them).some((p) => p[0] === f) };
  }
  return null;
}

// ── grab-or-develop ────────────────────────────────────────────────────────
/** On the board before a move: a capture of a pawn was there, and the best
 *  move instead develops (a minor from home, castling, or a pawn move that
 *  opens a home bishop's diagonal) by GOOD_CP or more is not needed: by
 *  at least 20 cp. Said after either move: the choice and its price. */
function grabOrDevelop(prior: { fenBefore: string; san: string }, priorLines: readonly EngineLine[]): PlanIdea | null {
  const b = load(prior.fenBefore);
  if (!b) return null;
  const mover = b.turn();
  const ls = sortedLines(priorLines, mover);
  if (ls.length < 2) return null;
  const firstOf = (l: EngineLine): Move | undefined => playLine(prior.fenBefore, l.moves, 1).moves[0];
  const best = firstOf(ls[0]);
  if (!best) return null;
  const back = mover === 'w' ? '1' : '8';
  const frees = (() => {
    if (best.piece !== 'p') return null;
    const a = load(playLine(prior.fenBefore, ls[0].moves, 1).boards[1]);
    if (!a) return null;
    for (const bsq of b.findPiece({ type: 'b', color: mover })) {
      if (bsq[1] !== back) continue;
      const before = b.moves({ square: bsq, verbose: true }).length;
      const after = new Chess(withMover(a.fen(), mover) as string).moves({ square: bsq, verbose: true }).length;
      if (after > before) return bsq;
    }
    return null;
  })();
  const develops = best.isKingsideCastle() || best.isQueensideCastle() || ((best.piece === 'n' || best.piece === 'b') && best.from[1] === back) || !!frees;
  if (!develops || best.captured) return null;
  const grabLine = ls.find((l) => { const m = firstOf(l); return !!m && m.captured === 'p' && m.piece !== 'p'; });
  if (!grabLine) return null;
  const cost = lineScore(ls[0], mover) - lineScore(grabLine, mover);
  if (cost < 20) return null;
  const grab = firstOf(grabLine);
  if (!grab) return null;
  return { kind: 'grab-or-develop', side: mover, grab: grab.san, develop: best.san, frees, costCp: cost, played: prior.san };
}

// ── pawn-offer ─────────────────────────────────────────────────────────────
/** Your pawn deep in their half hit by a pawn of theirs that it can take (a
 *  gambit pawn offered): the engine's price of taking it, of pushing past it
 *  (giving the pawn back on your terms), against its best move. */
function pawnOffer(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const side = c.turn(); const them = other(side);
  const ls = sortedLines(lines, side);
  if (ls.length < 2) return null;
  const firstOf = (l: EngineLine): Move | undefined => playLine(fen, l.moves, 1).moves[0];
  for (const p of pawns(c, side)) {
    const deep = side === 'w' ? rankOf(p) >= 5 : rankOf(p) <= 4;
    if (!deep) continue;
    const hitter = c.attackers(p, them).find((a) => c.get(a)?.type === 'p');
    if (!hitter) continue;
    const take = ls.find((l) => { const m = firstOf(l); return !!m && m.from === p && m.to === hitter; });
    if (!take) continue;
    const push = ls.find((l) => { const m = firstOf(l); return !!m && m.from === p && !m.captured; });
    const best = ls[0];
    if (take === best) continue;
    const top = lineScore(best, side);
    const takeMove = firstOf(take); const bestMove = firstOf(best);
    if (!takeMove || !bestMove) continue;
    return { kind: 'pawn-offer', side, offer: hitter, take: takeMove.san, takeCost: top - lineScore(take, side),
      push: push ? firstOf(push)?.san ?? null : null, pushCost: push ? top - lineScore(push, side) : null, best: bestMove.san };
  }
  return null;
}

// ── line-plan ──────────────────────────────────────────────────────────────
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CENTRE = new Set(['c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5']);
/** Legal moves of `side`'s piece on `from` on `fen`, the side put on move ([] when it cannot be). */
function movesFrom(fen: string, side: Color, from: string): Move[] {
  const f = withMover(fen, side);
  if (!f) return [];
  try { return new Chess(f).moves({ square: from as Square, verbose: true }); } catch { return []; }
}
/** Run a read; a read that throws gives nothing (never takes the others down). */
function guard<T>(f: () => T, none: T): T { try { return f(); } catch { return none; } }
/** A pawn of `side` on `s` with no enemy pawn ahead of it on its own or a
 *  neighbouring file. */
function isPassed(c: Chess, s: string, side: Color): boolean {
  const them = other(side);
  return !pawns(c, them).some((p) => (fileOf(p) === fileOf(s) ? (rankOf(p) - rankOf(s)) * dirOf(side) > 0 : Math.abs(fileOf(p) - fileOf(s)) === 1 && (rankOf(p) - rankOf(s)) * dirOf(side) >= 0));
}
/** What `m` (a move of `side`) does, read off the boards before and after it. */
export function stepDoes(beforeFen: string, m: Move, afterFen: string, side: Color): StepDoes[] {
  const b = load(beforeFen); const a = load(afterFen);
  if (!b || !a) return [];
  const them = other(side);
  const out: StepDoes[] = [];
  if (m.promotion) out.push({ k: 'queens' });
  if (m.isKingsideCastle() || m.isQueensideCastle()) return [{ k: 'castles' }];
  if (m.captured) out.push({ k: 'takes', piece: m.captured, square: m.to });
  const back = side === 'w' ? '1' : '8';
  if ((m.piece === 'n' || m.piece === 'b') && HOME[side].some(([h, t]) => h === m.from && t === m.piece) && !m.captured) out.push({ k: 'develops' });
  // A piece of theirs newly hit by the moved unit: by a pawn any piece, by a
  // piece one worth more or with no guard.
  const hit = a.board().flat().filter((u): u is NonNullable<typeof u> => !!u && u.color === them && u.type !== 'p' && u.type !== 'k')
    .filter((u) => a.attackers(u.square, side).includes(m.to) && !b.attackers(u.square, side).includes(m.from))
    .filter((u) => m.piece === 'p' || VALUE[u.type] > VALUE[m.piece] || a.attackers(u.square, them).length === 0)
    .sort((x, y) => VALUE[y.type] - VALUE[x.type])[0];
  if (hit) out.push({ k: 'hits', piece: hit.type, square: hit.square });
  if (m.piece === 'p') {
    if (pawnHits(m.to, side).some((h) => { const q = a.get(h); return !!q && q.type === 'p' && q.color === them; }) && !m.captured) out.push({ k: 'breaks', square: pawnHits(m.to, side).find((h) => { const q = a.get(h); return !!q && q.type === 'p' && q.color === them; }) as string });
    if (!m.promotion && isPassed(a, m.to, side)) out.push({ k: 'passer' });
    // A bishop at home that the pawn's move lets on to the square the pawn
    // left on the b- or g-file: the long diagonal opens (…b5, then …Bb7).
    for (const bs of b.findPiece({ type: 'b', color: side })) {
      if (bs[1] !== back || !'bg'.includes(m.from[0]) || Math.abs(fileOf(bs) - fileOf(m.from)) !== 1) continue;
      if (movesFrom(afterFen, side, bs).some((x) => x.to === m.from) && !movesFrom(beforeFen, side, bs).some((x) => x.to === m.from)) { out.push({ k: 'frees', bishop: bs, square: m.from }); break; }
    }
  }
  // A pawn in front of their king newly hit by a queen or rook (f/g/h pawn next to a castled king).
  if ((m.piece === 'q' || m.piece === 'r') && !m.captured) {
    const king = kingOf(a, them);
    if (king && 'fgh'.includes(king[0])) {
      const shield = pawns(a, them).find((p) => Math.abs(fileOf(p) - fileOf(king)) <= 1 && Math.abs(rankOf(p) - rankOf(king)) === 1 && a.attackers(p, side).includes(m.to) && !b.attackers(p, side).includes(m.from));
      if (shield) out.push({ k: 'shield', square: shield });
    }
  }
  // A pawn move that newly guards a pawn of its own.
  if (m.piece === 'p' && !m.captured) {
    const g = pawnHits(m.to, side).find((h) => { const q = a.get(h); return !!q && q.type === 'p' && q.color === side && !pawnHits(m.from, side).includes(h); });
    if (g) out.push({ k: 'guards', square: g });
  }
  if (m.piece === 'r') {
    const own = pawns(a, side).some((p) => p[0] === m.to[0]);
    const was = pawns(b, side).some((p) => p[0] === m.from[0]);
    if (!own && (m.to[0] !== m.from[0] || was)) {
      const target = pawns(a, them).find((p) => p[0] === m.to[0] && a.attackers(p, side).includes(m.to) && !b.attackers(p, side).includes(m.from)) ?? null;
      out.push({ k: 'file', file: m.to[0], open: !pawns(a, them).some((p) => p[0] === m.to[0]), target });
    }
    const rel = (x: string): number => (side === 'w' ? rankOf(x) : 9 - rankOf(x));
    if (rel(m.from) <= 2 && rel(m.to) === 3) out.push({ k: 'lift' });
  }
  if ('qrn'.includes(m.piece) && !m.captured) {
    const king = kingOf(a, them);
    if (king && 'efgh'.includes(king[0])) {
      const zone = zoneOf(king, them, beforeFen);
      const count = (x: Chess, from: string): number => zone.filter((z) => x.attackers(z, side).includes(from as Square)).length;
      if (fileOf(m.to) >= 4 && count(a, m.to) - count(b, m.from) >= 1) out.push({ k: 'toward-king' });
    }
  }
  if (m.piece === 'k') {
    const noQueens = a.findPiece({ type: 'q', color: 'w' }).length + a.findPiece({ type: 'q', color: 'b' }).length === 0;
    const dist = (x: string): number => Math.max(Math.abs(fileOf(x) - 3.5), Math.abs(rankOf(x) - 4.5));
    if (noQueens && dist(m.to) < dist(m.from)) out.push({ k: 'king-in' });
  }
  // A pawn move that takes away a square their knight or bishop could go to.
  if (m.piece === 'p' && !m.captured) {
    const them2 = other(side);
    const before2 = (() => { const f = withMover(beforeFen, them2); if (!f) return [] as Move[]; try { return new Chess(f).moves({ verbose: true }); } catch { return [] as Move[]; } })();
    const newHit = pawnHits(m.to, side).filter((h) => !pawnHits(m.from, side).includes(h));
    // THEIR BREAK FIRST (mirror of -FRuDd_oXz4 #205, "…b6 stops c5"): a push
    // of their pawn on to a square the pawn now hits, where it would hit a
    // pawn of ours — the lever. It outranks a minor piece that could also use
    // the square ("takes c5 from your bishop" named the wrong unit).
    const leverOf = (x: Move): string | undefined => pawnHits(x.to, them2).find((h) => { const u = a.get(h); return !!u && u.color === side && u.type === 'p' && h !== m.to; });
    const brk = before2.find((x) => x.piece === 'p' && !x.captured && newHit.includes(x.to) && !!leverOf(x));
    if (brk) out.push({ k: 'denies', square: brk.to, piece: 'p', lever: leverOf(brk) });
    const lost = brk ? undefined : before2.find((x) => (x.piece === 'n' || x.piece === 'b') && !x.captured && newHit.includes(x.to))
      // …or a push of their pawn on to a square the pawn now hits (a4 stops …b5).
      // (only a push that would kick a piece of ours: the point of stopping it).
      ?? before2.find((x) => x.piece === 'p' && !x.captured && newHit.includes(x.to)
        && pawnHits(x.to, them2).some((h) => { const u = a.get(h); return !!u && u.color === side && u.type !== 'p' && u.type !== 'k'; }));
    if (lost) out.push({ k: 'denies', square: lost.to, piece: lost.piece });
  }
  // A rook (or queen) onto the file of their queen or king, with units still
  // between: it faces it, ready for when the file opens (an x-ray).
  if ((m.piece === 'r' || m.piece === 'q') && !m.captured && m.to[0] !== m.from[0]) {
    // The line is the x-ray reader's latent read (`findXrays({ latent })`):
    // the moved piece down its file onto their queen or king through one or
    // two units.
    const lines = findXrays(a.fen(), side, { latent: true }).filter((x) => x.slider === m.to && x.target[0] === m.to[0]);
    for (const t of ['q', 'k'] as const) {
      const x = lines.find((l) => l.targetPiece === t);
      if (!x || (t === 'q' && m.piece === 'q')) continue;
      if (!(t === 'k' && out.some((d) => d.k === 'shield'))) { out.push({ k: 'faces', piece: t, square: x.target }); break; }
    }
  }
  // A ROOK (or queen) THAT ADDS PRESSURE (his "…Rd8 to add pressure on d4",
  // "Rd1 to pile on the pinned knight"): down the file it now stands on, the
  // first unit of theirs — through its own pieces that slide the same way (a
  // battery) — is a pawn or piece another unit of the mover already hits, or a
  // piece that is pinned. The move adds an attacker it did not have.
  if ((m.piece === 'r' || m.piece === 'q') && !m.captured && m.to[0] !== m.from[0]) {
    const f = fileOf(m.to);
    for (const dir of [1, -1]) {
      let target: string | null = null;
      // One own piece that does not slide this way may stand between: the
      // rook lines up behind it, ready for when it moves.
      let behind: string | null = null;
      for (let r = rankOf(m.to) + dir; r >= 1 && r <= 8; r += dir) {
        const at = sq(f, r) as Square; const u = a.get(at);
        if (!u) continue;
        if (u.color === side && (u.type === 'r' || u.type === 'q')) continue;
        if (u.color === side && !behind && u.type !== 'p' && u.type !== 'k') { behind = at; continue; }
        if (u.color === them && u.type !== 'k') target = at;
        break;
      }
      if (!target) continue;
      const u = a.get(target as Square);
      if (!u) continue;
      // Another attacker already on it: the one count (`pressureCount`).
      const others = (pressureCount(a.fen(), target as Square)?.attackerSquares ?? []).filter((x) => x !== m.to).length;
      const pinned = findPins(a).some((pn) => pn.beneficiary === side && pn.involvedSquares[1] === target);
      // Behind its own piece the rook only presses a pinned piece: that one
      // cannot run when the line opens.
      if (behind ? pinned : (others >= 1 || pinned)) { out.push({ k: 'presses', piece: u.type, square: target, pinned, ...(behind ? { behind } : {}) }); break; }
    }
  }
  // A piece that hits their piece of the same kind while guarded itself:
  // it offers the trade (or chases it off).
  if ('nbrq'.includes(m.piece) && !m.captured) {
    const same = a.board().flat().find((u) => !!u && u.color === them && u.type === m.piece && a.attackers(u.square, side).includes(m.to) && !b.attackers(u.square, side).includes(m.from));
    if (same && a.attackers(m.to, side).length > 0) {
      const k = out.findIndex((d) => d.k === 'hits' && d.square === same.square);
      if (k >= 0) out.splice(k, 1);
      out.push({ k: 'offers-trade', piece: same.type, square: same.square });
    }
  }
  // THE PAWN BEHIND THE PUSH (mirror -FRuDd_oXz4 #79, "the pawn on g3 supports
  // the h-pawn's advance"): the pawn lands on a square a piece of theirs (no
  // pawn) attacks, a pawn of its own guards it, and its other guards alone
  // are fewer than the attackers — the backing pawn is what lets it go there.
  if (m.piece === 'p' && !m.captured && !m.promotion) {
    const att = a.attackers(m.to, them);
    const guards = a.attackers(m.to, side);
    const pawnGuards = guards.filter((g) => a.get(g)?.type === 'p');
    if (att.length > 0 && att.every((x) => a.get(x)?.type !== 'p' && a.get(x)?.type !== 'k') && pawnGuards.length > 0 && guards.length - pawnGuards.length < att.length) {
      const top = [...att].sort((x, y) => VALUE[occupant(a, y).type] - VALUE[occupant(a, x).type])[0];
      out.push({ k: 'backed', pawn: pawnGuards[0], against: { piece: occupant(a, top).type, square: top } });
    }
  }
  // A piece that drops back out of their half into its own.
  if ('nbq'.includes(m.piece) && !m.captured && !m.san.includes('+')) {
    const rel = (x: string): number => (side === 'w' ? rankOf(x) : 9 - rankOf(x));
    if (rel(m.from) >= 5 && rel(m.to) <= 4) out.push({ k: 'retreats' });
  }
  // A minor piece that comes to life: three more squares than before.
  if ((m.piece === 'n' || m.piece === 'b') && !m.captured && !out.some((d) => d.k === 'develops' || d.k === 'retreats')) {
    if (movesFrom(afterFen, side, m.to).length >= movesFrom(beforeFen, side, m.from).length + 3) out.push({ k: 'activates' });
  }
  if ('nbq'.includes(m.piece) && !m.captured && CENTRE.has(m.to) && !out.some((d) => d.k === 'develops')) {
    if (movesFrom(afterFen, side, m.to).length > movesFrom(beforeFen, side, m.from).length) out.push({ k: 'centre', square: m.to });
  }
  return out;
}

/** A good line of the mover (within GOOD_CP of its best) read as the side's
 *  plan: its next two or three moves, each with what it does. A move only
 *  legal after the opponent's reply names that reply. */
function linePlans(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea[] {
  const c = load(fen);
  if (!c) return [];
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return [];
  const top = lineScore(ls[0], mover);
  const start = mover === side ? 0 : 1;
  const out: PlanIdea[] = [];
  const seen = new Set<string>();
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 8);
    const steps: PlanStep[] = [];
    for (let i = start; i < moves.length && steps.length < 3; i += 2) {
      const m = moves[i];
      let does = stepDoes(boards[i], m, boards[i + 1], side);
      // A quiet move with no aim of its own on the way somewhere: the same
      // piece moves again on the side's next move.
      // (within its next two moves, ending where it reaches more than where it started).
      if (does.length === 0 && !m.captured && m.piece !== 'p' && m.piece !== 'k') {
        for (const j of [i + 2, i + 4]) {
          const nx = moves[j];
          if (!nx || nx.captured) continue;
          if (nx.from !== m.to) continue;
          const purpose = j === i + 2 && stepDoes(boards[j], nx, boards[j + 1], side).length > 0;
          const gain = movesFrom(boards[j + 1], side, nx.to).length > movesFrom(boards[i], side, m.from).length;
          if (purpose || gain) does = [{ k: 'heads', square: nx.to }];
          break;
        }
      }
      if (does.length === 0) break;
      // A plan starts with a quiet move, and an exchange ends it: one capture at most.
      if (m.captured && (steps.length === 0 || steps.some((st) => st.does.some((d) => d.k === 'takes')))) break;
      // Legal on the board before the opponent's last reply, and every unit it
      // hits already standing there? Then it does not need that reply.
      let after: string | null = null;
      if (i > 0) {
        const pre = load(withMover(boards[i - 1], side) ?? '');
        let alone = false;
        if (pre) { try { pre.move(m.san); alone = true; } catch { alone = false; } }
        // A unit hit that was not on that square on the board read: name the
        // reply of theirs that put it there.
        const was = load(boards[0]);
        const there = (sq2: string): boolean => { const x = was?.get(sq2 as Square); const y = load(boards[i])?.get(sq2 as Square); return !!x && !!y && x.type === y.type && x.color === y.color; };
        const targets = does.flatMap((d) => (d.k === 'hits' || d.k === 'takes' || d.k === 'breaks' || d.k === 'shield' ? [d.square] : []));
        const moved = targets.find((t) => !there(t));
        const by = moved ? [...moves.slice(0, i)].reverse().find((x) => x.color !== side && x.to === moved) : undefined;
        if (moved && !by) break;
        if (by) after = by.san;
        else if (!alone) after = moves[i - 1].san;
      }
      // One reply of theirs named at most: a plan that needs two is cut before the second.
      if (after && steps.some((st) => st.after)) break;
      steps.push({ move: m.san, after, does });
    }
    // One move is a plan only when it does two things at once (…b5 hits the
    // knight and opens b7 for the bishop).
    if (steps.length < 2 && !(steps.length === 1 && steps[0].does.length >= 2 && !steps[0].after && !steps[0].move.includes('x'))) continue;
    if (steps.every((st) => st.does.every((d) => d.k === 'develops' || d.k === 'castles' || d.k === 'takes'))) continue;
    const key = steps.map((st) => st.move).join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    const improve = steps.every((st) => /^[NBRQ]/.test(st.move) && !st.move.includes('x') && st.does.some((d) => d.k === 'centre' || d.k === 'file' || d.k === 'lift' || d.k === 'toward-king'));
    out.push({ kind: 'line-plan', side, steps, best: l === ls[0], improve });
  }
  return out;
}

// ── cannot-stop ────────────────────────────────────────────────────────────
/** A move of the side NOT to move that comes among its next three moves in
 *  every good line of the mover (three lines or more): whatever the mover
 *  plays, it comes. */
function cannotStop(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn(); const side = other(mover);
  const ls = sortedLines(lines, mover);
  if (ls.length < 3) return null;
  const top = lineScore(ls[0], mover);
  const good = ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP);
  if (good.length < 3) return null;
  const ownMoves = good.map((l) => playLine(fen, l.moves, 6).moves.filter((_, i) => i % 2 === 1).map((m) => m));
  for (const m of ownMoves[0]) {
    if (m.captured) continue;
    if (!ownMoves.every((ms) => ms.some((x) => x.san === m.san))) continue;
    // Only a move that does something a player would want to stop: castling,
    // a hit, a break, a swing at the king, a passed pawn, the king to the centre.
    const at = good.map((l) => playLine(fen, l.moves, 6)).map(({ moves, boards }) => { const i = moves.findIndex((x, k) => k % 2 === 1 && x.san === m.san); return stepDoes(boards[i], moves[i], boards[i + 1], side); })[0];
    if (at.some((d) => d.k === 'castles' || d.k === 'hits' || d.k === 'breaks' || d.k === 'toward-king' || d.k === 'passer' || d.k === 'queens' || d.k === 'king-in' || d.k === 'lift')) return { kind: 'cannot-stop', side, move: m.san, lines: good.length };
  }
  return null;
}

// ── target-gone ────────────────────────────────────────────────────────────
/** Their king can only castle long now; your move takes a piece off their
 *  pawn on f7 (f2): with the king leaving, that pawn stops being the target. */
function targetGone(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return null;
  const side = b.turn(); const them = other(side);
  const rights = fen.split(' ')[2] ?? '-';
  const longOnly = them === 'b' ? rights.includes('q') && !rights.includes('k') : rights.includes('Q') && !rights.includes('K');
  const king = kingOf(a, them);
  if (!longOnly || !king || king[0] !== 'e') return null;
  const pawn = them === 'b' ? 'f7' : 'f2';
  const pc = a.get(pawn as Square);
  if (!pc || pc.type !== 'p' || pc.color !== them) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (!b.attackers(pawn as Square, side).includes(m.from) || a.attackers(pawn as Square, side).includes(m.to)) return null;
  return { kind: 'target-gone', side, move: prior.san, pawn, king };
}

// ── develop-lag ────────────────────────────────────────────────────────────
const HOME: Record<Color, Array<[string, string]>> = {
  w: [['b1', 'n'], ['g1', 'n'], ['c1', 'b'], ['f1', 'b']],
  b: [['b8', 'n'], ['g8', 'n'], ['c8', 'b'], ['f8', 'b']],
};
function lagOf(c: Chess, side: Color): { home: string[]; apart: boolean; kingHome: boolean; score: number } {
  const PN: Record<string, string> = { n: 'N', b: 'B' };
  const home = HOME[side].filter(([s2, t]) => { const p = c.get(s2 as Square); return !!p && p.type === t && p.color === side; }).map(([s2, t]) => `${PN[t]}${s2}`);
  const back = side === 'w' ? 1 : 8;
  const rooks = c.findPiece({ type: 'r', color: side }).filter((r) => rankOf(r) === back).sort();
  let apart = false;
  if (rooks.length === 2) for (let f = fileOf(rooks[0]) + 1; f < fileOf(rooks[1]); f += 1) if (c.get(sq(f, back) as Square)) apart = true;
  const king = kingOf(c, side);
  const kingHome = !!king && rankOf(king) === back && 'de'.includes(king[0]);
  return { home, apart, kingHome, score: home.length + (apart ? 1 : 0) };
}
/** Past move six, a side with two or more units undeveloped (minors at home,
 *  rooks not connected) and at least one more than the other side: its
 *  development is the priority; the other side should strike first. When the
 *  lagging side is to move, a good line must develop first (engine veto). */
function developLag(c: Chess, fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  if (Number(fen.split(' ')[5] ?? '1') < 6) return null;
  if (c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length === 0 && c.board().flat().filter((p) => p && p.type !== 'p' && p.type !== 'k').length <= 4) return null;
  for (const side of ['w', 'b'] as const) {
    const me = lagOf(c, side); const them = lagOf(c, other(side));
    if (me.score < 2 || me.score - them.score < 1 || me.home.length === 0) continue;
    // Engine veto: in a good line the side's first move develops.
    if (lines.length) {
      const ls = sortedLines(lines, c.turn());
      const top = lineScore(ls[0], c.turn());
      const back = side === 'w' ? '1' : '8';
      const at = c.turn() === side ? 0 : 1;
      const develops = ls.filter((l) => top - lineScore(l, c.turn()) <= GOOD_CP).some((l) => {
        const m = playLine(fen, l.moves, at + 1).moves[at];
        return !!m && !m.captured && (m.isKingsideCastle() || m.isQueensideCastle() || ((m.piece === 'n' || m.piece === 'b') && m.from[1] === back) || (m.piece === 'r' && m.from[1] === back));
      });
      if (!develops) continue;
    }
    return { kind: 'develop-lag', side, home: me.home, rooksApart: me.apart, kingHome: me.kingHome, lead: me.score - them.score };
  }
  return null;
}

// ── ending-plan ────────────────────────────────────────────────────────────
/** Queens off: the king steps toward the centre (a square no enemy piece
 *  hits) and each rook goes to an open (or half-open) file it is not on. */
function endingPlan(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c || c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length > 0) return null;
  const them = other(side);
  const mv = load(withMover(fen, side) ?? '');
  if (!mv || mv.inCheck()) return null;
  const legal = mv.moves({ verbose: true });
  const dist = (x: string): number => Math.max(Math.abs(fileOf(x) - 3.5), Math.abs(rankOf(x) - 4.5));
  const inLines = new Set<string>();
  const start = c.turn() === side ? 0 : 1;
  for (const l of sortedLines(lines, c.turn()).slice(0, 5)) playLine(fen, l.moves, 6).moves.forEach((m, i) => { if (i % 2 === start) inLines.add(m.san); });
  const kings = legal.filter((m) => m.piece === 'k' && !m.captured && dist(m.to) < dist(m.from) && c.attackers(m.to, them).length === 0);
  const king = (kings.find((m) => inLines.has(m.san)) ?? kings.sort((x, y) => dist(x.to) - dist(y.to))[0])?.san ?? null;
  const rooks: Array<{ move: string; file: string; open: boolean }> = [];
  const used = new Set<string>();
  for (const r of c.findPiece({ type: 'r', color: side }).sort()) {
    if (!pawns(c, side).some((p) => p[0] === r[0])) continue; // already on a file with no pawn of its own
    const cands = legal.filter((m) => m.from === r && !m.captured && m.to[0] !== r[0] && !used.has(m.to[0]) && !pawns(c, side).some((p) => p[0] === m.to[0]) && c.attackers(m.to, them).length === 0)
      .map((m) => ({ m, open: !pawns(c, them).some((p) => p[0] === m.to[0]) }))
      .sort((x, y) => Number(y.open) - Number(x.open) || Number(inLines.has(y.m.san)) - Number(inLines.has(x.m.san)) || Math.abs(fileOf(x.m.to) - 3.5) - Math.abs(fileOf(y.m.to) - 3.5));
    const pick = cands[0];
    if (pick && rankOf(pick.m.to) === rankOf(r)) { used.add(pick.m.to[0]); rooks.push({ move: pick.m.san, file: pick.m.to[0], open: pick.open }); }
  }
  // A piece or more up (his "a piece up, the king need not go to the centre;
  // the usual endgame rules matter less"): the extra piece does the work, so
  // the king's march is not the plan.
  const pts = (col: Color): number => c.board().flat().reduce((a, x) => a + (x && x.color === col && x.type !== 'k' ? VALUE[x.type] : 0), 0);
  const minors = (col: Color): number => c.board().flat().filter((x) => x && x.color === col && x.type !== 'p' && x.type !== 'k').length;
  const count = (col: Color, t: string): number => c.board().flat().filter((x) => x && x.color === col && x.type === t).length;
  if (pts(side) - pts(them) >= 3 && minors(side) > minors(them) && king) {
    const extra = (['b', 'n', 'r'] as const).filter((t) => count(side, t) > count(them, t));
    return { kind: 'ending-plan', side, king: null, rooks, pieceUp: extra.length === 1 ? extra[0] : 'piece' };
  }
  if (!king && rooks.length === 0) return null;
  if (!king && !c.findPiece({ type: 'r', color: side }).length) return null;
  return { kind: 'ending-plan', side, king, rooks };
}

// ── rook-road ─────────────────────────────────────────────────────────────
/** A ROOK'S ROAD INTO THE GAME (Danya v4 26ZX 15…a5: "the rook can come via
 *  a5 and b5"): a rook on its back rank, its own pawn the first man up its
 *  file; the pawn's one-step push is legal, the rook then reaches the square
 *  the pawn left over empty squares, and from there along that rank to a
 *  square no pawn of theirs hits, from which it hits a piece of theirs (a
 *  minor or more) straight down the new file. chess.js only. */
function rookRoad(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const d = dirOf(side);
  const back = side === 'w' ? 1 : 8;
  for (const r of c.findPiece({ type: 'r', color: side })) {
    if (rankOf(r) !== back) continue;
    const f = fileOf(r);
    let pawn: string | null = null;
    for (let k = back + d; k >= 1 && k <= 8; k += d) {
      const at = sq(f, k); const u = at ? c.get(at) : undefined;
      if (!u) continue;
      if (u.type === 'p' && u.color === side) pawn = at;
      break;
    }
    if (!pawn) continue;
    const ahead = sq(f, rankOf(pawn) + d);
    if (!ahead || c.get(ahead)) continue;
    // The board after the push, the side to move again for the rook.
    const b = new Chess(withMover(c.fen(), side) ?? c.fen());
    try { b.move({ from: pawn as Square, to: ahead }); } catch { continue; }
    // The push is safe: no pawn of theirs takes it, and they win nothing there.
    if (pawnAttackers(b, ahead, them) > 0 || legalSeeGainFor(b.fen(), ahead, them) > 0) continue;
    const b2 = new Chess(withMover(b.fen(), side) ?? b.fen());
    try { b2.move({ from: r, to: pawn as Square }); } catch { continue; }
    const rank = rankOf(pawn);
    // Safe for the rook: nothing of theirs hits the square, but a piece the
    // push itself hits (it has to move first).
    const kicked = new Set([sq(f - 1, rankOf(ahead) + d), sq(f + 1, rankOf(ahead) + d)].filter((x): x is Square => !!x));
    const safe = (t: Square): boolean => b2.attackers(t, them).every((a) => kicked.has(a));
    if (!safe(pawn as Square)) continue;
    for (const step of [-1, 1]) {
      for (let x = f + step; x >= 0 && x <= 7; x += step) {
        const to = sq(x, rank);
        if (!to) break;
        if (b2.get(to)) break;
        if (!safe(to)) continue;
        // Down the new file toward their side: the first man.
        let target: { piece: string; square: string } | null = null;
        for (let k = rank + d; k >= 1 && k <= 8; k += d) {
          const at = sq(x, k); const u = at ? b2.get(at) : undefined;
          if (!u) continue;
          if (u.color === them && u.type !== 'p' && u.type !== 'k') target = { piece: u.type, square: at as string };
          break;
        }
        if (!target) continue;
        return { kind: 'rook-road', side, rook: r, push: ahead, via: pawn, to, target };
      }
    }
  }
  return null;
}

// ── clear-queening ─────────────────────────────────────────────────────────
/** A pawn of the side one step from queening with its own piece on the
 *  queening square: the piece moves off (a good line does it), then the pawn
 *  queens. */
function clearQueening(c: Chess, fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const seventh = side === 'w' ? 7 : 2;
  const start = c.turn() === side ? 0 : 1;
  for (const p of pawns(c, side).filter((x) => rankOf(x) === seventh)) {
    const q = sq(fileOf(p), rankOf(p) + dirOf(side));
    const pc = q ? c.get(q) : undefined;
    if (!q || !pc || pc.color !== side || pc.type === 'p') continue;
    for (const l of sortedLines(lines, c.turn()).slice(0, 5)) {
      const ms = playLine(fen, l.moves).moves;
      const i = ms.findIndex((m, j) => j % 2 === start && j <= start + 2 && m.from === q);
      if (i < 0) continue;
      // The pawn stays: a line that takes it (before or after the piece steps
      // off) clears nothing for it.
      const queens = ms.findIndex((m) => m.color === side && m.from === p && !!m.promotion);
      const end = queens < 0 ? ms.length : queens;
      if (ms.slice(0, end).some((m) => m.color !== side && m.to === p && !!m.captured)) continue;
      // A check the move gives only after the other side's reply is not this
      // board's: the move is named bare.
      const move = i === 0 ? ms[i].san : ms[i].san.replace(/[+#]$/, '');
      return { kind: 'clear-queening', side, piece: pc.type, square: q, pawn: p, move, promote: `${q[0]}${q[1]}=Q` };
    }
  }
  return null;
}

/** What `san` (a capture) nets in material once both sides recapture on that
 *  square with their least valuable legal piece, each stopping when it pays. */
function swapOff(fen: string, san: string): number {
  const c = load(fen);
  if (!c) return 0;
  let m: Move;
  try { m = c.move(san); } catch { return 0; }
  const target = m.to;
  const gains: number[] = [VALUE[m.captured ?? 'p']];
  let onSquare = VALUE[m.piece];
  for (let k = 0; k < 12; k += 1) {
    const rec = c.moves({ verbose: true }).filter((x) => x.to === target && x.captured).sort((x, y) => VALUE[x.piece] - VALUE[y.piece])[0];
    if (!rec) break;
    gains.push(onSquare - gains[gains.length - 1]);
    onSquare = VALUE[rec.piece];
    c.move(rec.san);
  }
  for (let k = gains.length - 1; k > 0; k -= 1) gains[k - 1] = -Math.max(-gains[k - 1], gains[k]);
  return gains[0];
}

// ── regain-later ───────────────────────────────────────────────────────────
/** The side to move is material down; their pawn in its half can be taken now,
 *  but it is guarded at least as often as it is hit and no good line takes it:
 *  the best line first adds attackers to it. Win it back later. */
function regainLater(c: Chess, fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const side = c.turn(); const them = other(side);
  if ((side === 'w' ? 1 : -1) * materialBalance(fen) >= 0) return null;
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], side);
  const firsts = ls.filter((l) => top - lineScore(l, side) <= GOOD_CP).map((l) => playLine(fen, l.moves, 1).moves[0]?.san);
  for (const p of pawns(c, them).filter((x) => (side === 'w' ? rankOf(x) <= 4 : rankOf(x) >= 5))) {
    const cap = c.moves({ verbose: true }).find((m) => m.to === p && m.piece !== 'p' && m.piece !== 'k');
    if (!cap || firsts.includes(cap.san)) continue;
    const hit = c.attackers(p, side).length; const guarded = c.attackers(p, them).length;
    if (guarded < hit || swapOff(fen, cap.san) >= 0) continue;
    const { moves, boards } = playLine(fen, ls[0].moves, 8);
    const prep: string[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      const m = moves[i];
      if (m.captured) break;
      const b = load(boards[i]); const a = load(boards[i + 1]);
      if (!b || !a || a.get(p)?.type !== 'p') break;
      prep.push(m.san);
      if (a.attackers(p, side).includes(m.to) && !b.attackers(p, side).includes(m.from)) return { kind: 'regain-later', side, pawn: p, capture: cap.san, hit, guarded, prep };
    }
  }
  return null;
}

// ── knight-starved ─────────────────────────────────────────────────────────
/** Their knight with no safe square to go to, every square it could use taken
 *  by a pawn of yours (or its own pieces): your pawns restrain it. */
function knightStarved(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  for (const n of c.findPiece({ type: 'n', color: them })) {
    const jumps = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([df, dr]) => sq(fileOf(n) + df, rankOf(n) + dr)).filter((x): x is Square => !!x);
    const takes: Array<{ pawn: string; square: string }> = [];
    let free = 0;
    for (const j of jumps) {
      const occ = c.get(j);
      if (occ && occ.color === them) continue;
      const pawn = c.attackers(j, side).find((a) => c.get(a)?.type === 'p');
      if (pawn) takes.push({ pawn, square: j }); else free += 1;
    }
    if (free === 0 && takes.length > 0) return { kind: 'knight-starved', side, knight: n, takes };
  }
  return null;
}

// ── practical-move ─────────────────────────────────────────────────────────
/** The move played was not the engine's first choice but costs under half a
 *  pawn (PRACTICAL_CP) against it: a playable plan move. Its reason is what it
 *  does (or what the same unit does on its next move in the line after it),
 *  said with the engine's preference. */
const PRACTICAL_CP = 50;
function practicalMove(prior: { fenBefore: string; san: string }, fen: string, lines: readonly EngineLine[], priorLines: readonly EngineLine[]): PlanIdea | null {
  const b = load(prior.fenBefore);
  if (!b) return null;
  const side = b.turn();
  const pls = sortedLines(priorLines, side); const ls = sortedLines(lines, other(side));
  if (pls.length === 0 || ls.length === 0) return null;
  const best = playLine(prior.fenBefore, pls[0].moves, 1).moves[0];
  if (!best || best.san === prior.san) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  // THE PRICE TWO READS AGREE ON: the board after the move is read on its own,
  // at another horizon; when the read before the move lists the move played as
  // one of its lines, that one search prices it too, and the engine "prefers"
  // its best only by what both reads grant (1671V8LrEwk ply 44: …Rfe8 is 9cp
  // below …Rae8 in one depth-18 search, 29cp across the two boards — never
  // "about half a pawn").
  const ownLine = pls.find((l) => (l.moves[0] ?? '').slice(0, 4) === `${m.from}${m.to}`);
  const across = lineScore(pls[0], side) - lineScore(ls[0], side);
  if (across > PRACTICAL_CP) return null;
  const cost = ownLine ? Math.max(0, Math.min(across, lineScore(pls[0], side) - lineScore(ownLine, side))) : across;
  // A capture is a trade's question, not a plan move's.
  if (m.captured) return null;
  const does = stepDoes(prior.fenBefore, m, fen, side);
  // The same unit's next move in a good line after it (best line first).
  let then: PlanStep | null = null;
  const top = lineScore(ls[0], other(side));
  for (const l of ls.filter((x) => top - lineScore(x, other(side)) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 8);
    for (let i = 1; i < moves.length; i += 2) {
      if (moves[i].from !== m.to) continue;
      if (moves[i].captured) break;
      const d = stepDoes(boards[i], moves[i], boards[i + 1], side);
      if (d.length) then = { move: moves[i].san, after: null, does: d };
      break;
    }
    if (then) break;
  }
  if (does.length === 0 && !then) return null;
  const king = b.board().flat().find((x) => x && x.type === 'k' && x.color === side)?.square ?? null;
  const backRank = side === 'w' ? '1' : '8';
  const relFrom = side === 'w' ? Number(m.from[1]) : 9 - Number(m.from[1]);
  const loosens = m.piece === 'p' && king && king[1] === backRank && 'abcgh'.includes(king[0]) && Math.abs(m.from.charCodeAt(0) - king.charCodeAt(0)) <= 1 && relFrom <= 3 ? king : null;
  return { kind: 'practical-move', side, move: prior.san, does, then, best: best.san, costCp: cost, loosens };
}

// ── best-retreat ───────────────────────────────────────────────────────────
/** The side to move's best move drops a piece back out of their half: a
 *  retreat is the hardest good move to see, said with the next good move and
 *  what it costs. */
function bestRetreat(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const side = c.turn();
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return null;
  const { moves, boards } = playLine(fen, ls[0].moves, 1);
  const m = moves[0];
  if (!m || !stepDoes(boards[0], m, boards[1], side).some((d) => d.k === 'retreats')) return null;
  const second = ls[1] ? playLine(fen, ls[1].moves, 1).moves[0] : undefined;
  return { kind: 'best-retreat', side, move: m.san, piece: m.piece, from: m.from, next: second?.san ?? null, nextCost: second ? lineScore(ls[0], side) - lineScore(ls[1], side) : null };
}

// ── develop-race ───────────────────────────────────────────────────────────
/** Moves each side still needs to finish developing: minors at home, a king
 *  still to castle (one move), rooks not connected once castled. */
function devNeed(c: Chess, side: Color, fen: string): number {
  const l = lagOf(c, side);
  const rights = fen.split(' ')[2] ?? '-';
  const canCastle = side === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  return l.home.length + (canCastle && l.kingHome ? 1 : (l.apart ? 1 : 0));
}
/** Both sides one or two moves from finished development: a race. The side
 *  to move, needing no more than the other, strikes first — the first good
 *  move that hits, breaks or checks. */
function developRace(c: Chess, fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const side = c.turn(); const them = other(side);
  const need = devNeed(c, side, fen); const theirNeed = devNeed(c, them, fen);
  if (need < 1 || theirNeed < 1 || theirNeed > 2 || need > theirNeed) return null;
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], side);
  for (const l of ls.filter((x) => top - lineScore(x, side) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 1);
    const m = moves[0];
    if (!m) continue;
    const does = stepDoes(boards[0], m, boards[1], side).filter((d) => d.k === 'hits' || d.k === 'breaks' || d.k === 'takes');
    if (does.length || m.san.includes('+')) return { kind: 'develop-race', side, need, theirNeed, strike: m.san, does };
  }
  return null;
}

// ── recapture-choice ───────────────────────────────────────────────────────
/** Two ways to take back on a square, the best good line with a pawn and
 *  another with a piece: the pawn recapture clears the square it left for the
 *  pieces that can step on to it. */
function recaptureChoice(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const side = c.turn();
  const ls = sortedLines(lines, side);
  if (ls.length < 2) return null;
  const first = (l: EngineLine): Move | undefined => playLine(fen, l.moves, 1).moves[0];
  const pm = first(ls[0]);
  if (!pm || pm.piece !== 'p' || !pm.captured) return null;
  const other2 = ls.slice(1).find((l) => { const m = first(l); return !!m && m.to === pm.to && m.piece !== 'p' && !!m.captured; });
  if (!other2) return null;
  const after = load(playLine(fen, ls[0].moves, 1).boards[1]);
  if (!after) return null;
  const users = movesOf(after.fen(), side).filter((m) => m.to === pm.from && m.piece !== 'p' && m.piece !== 'k').map((m) => m.piece);
  if (users.length === 0) return null;
  const otherMove = first(other2);
  if (!otherMove) return null;
  return { kind: 'recapture-choice', side, pawn: pm.san, piece: otherMove.san, square: pm.to, clears: pm.from, users: [...new Set(users)], costCp: lineScore(ls[0], side) - lineScore(other2, side) };
}

// ── keep-pressure ──────────────────────────────────────────────────────────
/** A side better by more than half a pawn with no forcing move to cash in:
 *  its next move in the best line is quiet and three or more good lines open
 *  with different quiet moves. The principle: keep adding pressure, the
 *  tactic grows out of it. */
function keepPressure(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length < 3) return null;
  for (const side of ['w', 'b'] as const) {
    const cp = lineScore(ls[0], side);
    if (cp < 60 || cp > 400) continue;
    const at = mover === side ? 0 : 1;
    const top = lineScore(ls[0], mover);
    const firsts = ls.filter((l) => top - lineScore(l, mover) <= GOOD_CP).map((l) => playLine(fen, l.moves, at + 1).moves[at]).filter((m): m is Move => !!m);
    const quiet = firsts.filter((m) => !m.captured && !m.san.includes('+'));
    if (firsts.length < 3 || quiet.length < 3 || firsts[0].captured || firsts[0].san.includes('+')) continue;
    // "N quiet moves are about as good" needs two or more different moves:
    // lines that all open with the same move are one choice, not a spread.
    const distinct = new Set(quiet.map((m) => m.san)).size;
    if (distinct < 2) continue;
    return { kind: 'keep-pressure', side, cp, quiet: distinct, first: firsts[0].san };
  }
  return null;
}

/** Every plan idea on the board, both seats. */
export function planIdeas(input: PlanIdeasInput): PlanIdea[] {
  const c = load(input.fen);
  if (!c) return [];
  const out: PlanIdea[] = [];
  const toMove = c.turn();
  const cpFor = (side: Color): number | null => {
    const ls = sortedLines(input.lines, toMove);
    return ls.length ? lineScore(ls[0], side) : null;
  };
  for (const side of ['w', 'b'] as const) {
    const push = (p: PlanIdea | null): void => { if (p) out.push(p); };
    push(chainLever(c, input.fen, side));
    push(pawnGuard(c, input.fen, side, input.lines));
    push(majorityPush(c, input.fen, side, cpFor(side)));
    push(splitMajorities(c, side));
    push(pawnTarget(c, input.fen, side));
    push(captureTarget(c, input.fen, side));
    push(fianchettoAttack(c, input.fen, side, cpFor(side), input.lines));
    push(rooksCentre(c, input.fen, side));
    push(greekGiftSetup(c, side));
    push(minorityAttack(c, input.fen, side));
    push(openFileKing(c, side));
    push(guard(() => stormSupported(c, input.fen, side, input.lines, input.prior), null));
    push(guard(() => centralSquares(c, input.fen, side, input.lines, input.prior), null));
    push(guard(() => knightStarved(c, side), null));
    if (input.lines.length) {
      for (const r of route(input.fen, input.lines, side)) out.push(r);
      push(kingIn(input.fen, input.lines, side));
      push(rookBehind(input.fen, input.lines, side));
    }
    push(outpostTrade(c, input.fen, side));
    if (input.lines.length) {
      for (const lp of guard(() => linePlans(input.fen, input.lines, side), [] as PlanIdea[])) out.push(lp);
      push(guard(() => endingPlan(input.fen, side, input.lines), null));
      push(guard(() => clearQueening(c, input.fen, side, input.lines), null));
      push(guard(() => rookRoad(c, side), null));
      if (side === toMove) push(stormSlow(c, input.fen, side, input.lines));
      push(guard(() => fianchettoTrade(input.fen, side, input.lines), null));
      const dn = developNext(input.fen, side, input.lines);
      push(dn);
      // The chain that needs nothing, on the mover's own board, beside the
      // development it frees the moves for (its own sentence).
      if (dn && dn.kind === 'develop-next' && !dn.groups && side === toMove) {
        const held = chainHeld(c, side);
        if (held) push({ kind: 'chain-held', side, pawns: held });
      }
      push(swing(input.fen, side, input.lines));
    } else if (rawFiring()) {
      push(developHome(input.fen, side, []));
    }
  }
  if (input.lines.length) {
    for (const p of [ifKicked(input.fen, input.lines), baseChoice(c, input.fen, input.lines, input.prior), lineRegain(input.fen, input.lines), pawnOffer(input.fen, input.lines), guard(() => cannotStop(input.fen, input.lines), null), guard(() => regainLater(c, input.fen, input.lines), null), guard(() => bestRetreat(input.fen, input.lines), null), guard(() => recaptureChoice(input.fen, input.lines), null), guard(() => keepPressure(input.fen, input.lines), null), guard(() => developRace(c, input.fen, input.lines), null)]) if (p) out.push(p);
  }
  { const prior = input.prior; if (prior) { const k = guard(() => kickedJustNow(prior, input.fen), null); if (k) out.push(k); } }
  { const prior = input.prior; if (prior) { const t = guard(() => tensionGone(prior, input.fen), null); if (t) out.push(t); } }
  { const mo = guard(() => moveOrder(c, input.fen, input.lines, input.prior), null); if (mo) out.push(mo); }
  if (input.lines.length && !out.some((p) => p.kind === 'if-kicked')) { const k = guard(() => kickTry(c, input.fen), null); if (k) out.push(k); }
  if (input.prior) { const mo = materialOpen(input.fen, input.lines, input.prior); if (mo) out.push(mo); }
  if (input.prior && input.priorLines?.length) { const g = grabOrDevelop(input.prior, input.priorLines); if (g) out.push(g); }
  if (input.prior && input.priorLines?.length && input.lines.length) { const pm = practicalMove(input.prior, input.fen, input.lines, input.priorLines); if (pm) out.push(pm); }
  { const d = guard(() => developLag(c, input.fen, input.lines), null); if (d) out.push(d); }
  // DEVELOPMENT BEFORE THE TARGET (his "finish development before going after
  // c4"): a side with development still to do and a pawn of theirs to win —
  // the development plan says the target comes after it.
  for (const p of out) {
    if (p.kind !== 'develop-next') continue;
    const t = out.find((x) => x.kind === 'pawn-target' && x.side === p.side);
    if (t && t.kind === 'pawn-target') {
      p.then = t.pawn;
      // Why development comes first (his "White cannot work at full strength
      // yet"): the king still on its home square, and a pawn of the side hit
      // by their pieces with no pawn to guard it.
      const k = c.findPiece({ type: 'k', color: p.side })[0] ?? null;
      const home = p.side === 'w' ? 'e1' : 'e8';
      const foe: Color = p.side === 'w' ? 'b' : 'w';
      let pawn: string | null = null;
      for (const row of c.board()) for (const cell of row) {
        // A centre pawn (d- or e-file): the one the side's pieces lean on.
        if (pawn || !cell || cell.color !== p.side || cell.type !== 'p' || !'de'.includes(cell.square[0])) continue;
        if (c.attackers(cell.square, foe).length === 0) continue;
        if (c.attackers(cell.square, p.side).some((g) => c.get(g)?.type === 'p')) continue;
        pawn = cell.square;
      }
      p.whyFirst = { king: k === home ? k : null, pawn };
    }
  }
  if (input.prior) {
    const prior = input.prior; const ownBefore = input.ownBefore;
    for (const p of [guard(() => targetGone(prior, input.fen), null), castleSignal(prior, input.fen), pawnFreed(prior, input.fen), targetShift(prior, input.fen), ownBefore ? guard(() => planHeld(ownBefore, prior), null) : null]) if (p) out.push(p);
  }
  if (!input.prior || rawFiring()) return out;
  const prior = input.prior;
  // What stood before the move: the plans on the board before it, read off its
  // own engine lines (the surface's priorLines). A standing plan that was
  // already there is not new, whichever squares it touches.
  const was = input.priorLines && input.priorLines.length > 0
    ? planIdeas({ fen: input.prior.fenBefore, prior: null, lines: input.priorLines }).filter((p) => !EVENT_KINDS.has(p.kind))
    : [];
  // The held chain is new exactly when the development beside it is: it is
  // the reason for that plan, never a standing plan of its own.
  const kept = out.filter((p) => p.kind === 'chain-held' || EVENT_KINDS.has(p.kind) || (planIsNew(p, prior, input.fen) && !was.some((w) => samePlan(w, p))));
  return kept.filter((p) => p.kind !== 'chain-held' || kept.some((q) => q.kind === 'develop-next' && q.side === p.side));
}

/** THE DECISION KINDS (Builder C, 2026-12-08): read on the board BEFORE a
 *  move, off the mover's own best lines, they say what the move in front of
 *  the mover leads to — his "then White can regain the pawn" (line-regain)
 *  and "if …Na5, the bishop drops to d3" (the kick as a try). A try counts as
 *  about the move (firing rule 1); its stake is the decision. */
export const DECISION_KINDS: ReadonlySet<PlanIdea['kind']> = new Set<PlanIdea['kind']>(['line-regain', 'if-kicked']);

/** Kinds read off the move that reached the board, or gated as new already:
 *  each is new by construction. */
const EVENT_KINDS: ReadonlySet<PlanIdea['kind']> = new Set<PlanIdea['kind']>([
  'if-kicked', 'tension-gone', 'move-order', 'pawn-freed', 'plan-held', 'castle-signal', 'target-gone', 'target-shift', 'material-open',
  'grab-or-develop', 'practical-move', 'central-squares', 'storm-slow', 'line-regain', 'regain-later', 'base-choice', 'recapture-choice',
]);

/** THE POSITIONAL FIRING RULE (David 2026-12-08): a standing plan is said
 *  only when it is NEW on the board — the move that reached it created,
 *  changed or exposed it. Read off the squares: the plan touches the move's
 *  own squares, or a square the moved piece hits now or hit before (what the
 *  move opened, blocked, attacked or gave up). */
function planIsNew(p: PlanIdea, prior: { fenBefore: string; san: string }, fen: string): boolean {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return true;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return true; }
  const touched = new Set<string>([m.from, m.to]);
  for (const s of SQUARES) {
    if (a.attackers(s, m.color).includes(m.to)) touched.add(s);
    if (b.attackers(s, m.color).includes(m.from)) touched.add(s);
  }
  if (m.isKingsideCastle() || m.isQueensideCastle()) return true;
  // A line plan is new when its FIRST step answers the move: it moves the
  // piece the move hit or freed, or lands where the move changed things.
  const sqs = p.kind === 'line-plan' ? (p.steps[0] ? [p.steps[0].move] : []).flatMap((san) => (san.match(/[a-h][1-8]/g) ?? [])) : planIdeaSquares(p);
  return sqs.some((s) => touched.has(s));
}
/** Two readings of one standing plan: same kind and side, and — for a line
 *  plan — a step in common (engine lines reorder the same moves; check and
 *  capture marks aside), otherwise the same squares. */
function samePlan(a: PlanIdea, b: PlanIdea): boolean {
  if (a.kind !== b.kind) return false;
  const sideOf = (p: PlanIdea): unknown => ('side' in p ? p.side : null);
  if (sideOf(a) !== sideOf(b)) return false;
  if (a.kind === 'line-plan' && b.kind === 'line-plan') {
    const norm = (m: string): string => m.replace(/[+#x]/g, '');
    const had = new Set(a.steps.map((st) => norm(st.move)));
    return b.steps.some((st) => had.has(norm(st.move)));
  }
  const k = (p: PlanIdea): string => [...new Set(planIdeaSquares(p))].sort().join(',');
  return k(a) === k(b);
}
const SQUARES: readonly Square[] = Array.from({ length: 64 }, (_, i) => `${'abcdefgh'[i % 8]}${Math.floor(i / 8) + 1}` as Square);

/** The squares a plan idea is about (lit while it is said). */
export function planIdeaSquares(p: PlanIdea): string[] {
  const sqOf = (san: string): string[] => {
    const m = /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(san);
    return m ? [m[1]] : [];
  };
  switch (p.kind) {
    case 'chain-lever': return [...p.levers.flatMap((l) => [...sqOf(l.move), l.hits]), ...(p.dead ?? []).flatMap((x) => [...sqOf(x.move), x.hits])];
    case 'pawn-guard': return [p.pawn, ...sqOf(p.move)];
    case 'pawn-target': return [p.pawn, ...p.hitters.flatMap((h) => sqOf(h.move))];
    case 'capture-target': return [p.pawn];
    case 'fianchetto-attack': return [p.king, p.bishop, ...(p.hPawn ? [p.hPawn.hits] : [])];
    case 'fianchetto-trade': return [p.king, p.bishop, ...p.squares];
    case 'storm-slow': return p.storm ? [...p.storm.moves, p.storm.king] : [p.pawn, p.contact, p.hook];
    case 'central-squares': return p.moves.map((m) => m.replace(/[^a-h1-8]/g, '').slice(-2));
    case 'majority-push': return [p.pawn, ...sqOf(p.push), ...(p.support ? sqOf(p.support) : [])];
    case 'rooks-centre': return [...(p.open ? sqOf(p.open.move) : []), ...(p.behind ? [p.behind.pawn] : [])];
    case 'develop-next': return [...p.moves.flatMap(sqOf), ...(p.then ? [p.then] : []), ...(p.blocked ? [p.blocked] : [])];
    case 'chain-held': return [...p.pawns];
    case 'swing': return [...sqOf(p.move), p.king];
    case 'castle-signal': return [p.king];
    case 'pawn-freed': return [p.pawn, p.hits];
    case 'plan-held': return [p.pawn, p.hits];
    case 'target-shift': return [p.pawn];
    case 'greek-gift-setup': return [p.bishop, p.knight, p.king];
    case 'route': return p.moves.flatMap(sqOf);
    case 'pawn-offer': return [p.offer, ...sqOf(p.take)];
    case 'minority-attack': return [...p.pawns, p.target];
    case 'king-in': return p.moves.flatMap(sqOf);
    case 'rook-behind': return [...sqOf(p.move), p.pawn, p.push];
    case 'open-file-king': return [p.rook, p.king];
    case 'grab-or-develop': return [...sqOf(p.grab), ...sqOf(p.develop)];
    case 'base-choice': return [p.base, ...sqOf(p.hold), ...sqOf(p.develop)];
    case 'material-open': return [...sqOf(p.move)];
    case 'line-regain': return [...sqOf(p.regain)];
    case 'outpost-trade': return [...sqOf(p.move), p.bishop, p.hole];
    case 'if-kicked': return [p.from, p.to, ...p.also, p.king];
    case 'tension-gone': return [p.pawn, p.kicked, p.released];
    case 'move-order': return [];
    case 'line-plan': return p.steps.flatMap((st) => sqOf(st.move));
    case 'cannot-stop': return sqOf(p.move);
    case 'target-gone': return [p.pawn, p.king];
    case 'develop-lag': return p.home.map((h) => h.slice(1));
    case 'ending-plan': return [...(p.king ? sqOf(p.king) : []), ...p.rooks.flatMap((r) => sqOf(r.move))];
    case 'clear-queening': return [p.square, p.pawn];
    case 'rook-road': return [p.rook, p.via, p.to, p.target.square];
    case 'regain-later': return [p.pawn, ...p.prep.flatMap(sqOf)];
    case 'knight-starved': return [p.knight, ...p.takes.map((t) => t.square)];
    case 'practical-move': return [...sqOf(p.move), ...(p.then ? sqOf(p.then.move) : [])];
    case 'best-retreat': return [p.from, ...sqOf(p.move)];
    case 'recapture-choice': return [p.square, p.clears];
    case 'keep-pressure': return sqOf(p.first);
    case 'develop-race': return sqOf(p.strike);
    case 'split-majorities': return [];
  }
}

/** The idea each plan kind is, for the composer's one-idea-a-turn rule — read
 *  off a fact's claim key (`plan-idea:<kind>:…`). */
const PLAN_IDEA_KIND: Record<PlanIdea['kind'], IdeaKind> = {
  'chain-lever': 'structure', 'pawn-guard': 'guard', 'pawn-target': 'weakness', 'capture-target': 'weakness',
  'fianchetto-attack': 'attack-king', 'fianchetto-trade': 'king-safety', 'storm-slow': 'attack-king', 'central-squares': 'center', 'majority-push': 'passed-pawn', 'rooks-centre': 'file',
  'develop-next': 'develop', 'chain-held': 'structure', swing: 'attack-king', 'castle-signal': 'king-safety', 'pawn-freed': 'prepare', 'plan-held': 'plan', 'target-shift': 'weakness',
  'base-choice': 'choice', 'material-open': 'plan', 'line-regain': 'win-material',
  route: 'route', 'pawn-offer': 'choice', 'minority-attack': 'structure', 'king-in': 'king-activity', 'rook-behind': 'file', 'open-file-king': 'attack-king', 'grab-or-develop': 'choice',
  'greek-gift-setup': 'attack-king', 'outpost-trade': 'outpost', 'if-kicked': 'attack-king', 'tension-gone': 'tempo', 'move-order': 'order',
  'line-plan': 'plan', 'cannot-stop': 'prepare', 'target-gone': 'king-safety', 'develop-lag': 'develop', 'ending-plan': 'king-activity', 'clear-queening': 'passed-pawn', 'rook-road': 'route', 'regain-later': 'win-material', 'knight-starved': 'pressure', 'practical-move': 'choice', 'best-retreat': 'choice', 'recapture-choice': 'choice', 'keep-pressure': 'pressure', 'develop-race': 'tempo', 'split-majorities': 'structure',
};
export function planIdeaKind(key: string): IdeaKind {
  return PLAN_IDEA_KIND[key.split(':')[1] as PlanIdea['kind']] ?? 'plan';
}
