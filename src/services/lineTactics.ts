/**
 * THE TACTIC IN A LINE (transcript gold, kinds tactic-found / tactic-missed,
 * 2026-12-06). A strong player names the shot and its targets — "Ng5+ hits the
 * king and e6", "Rxe6+ is for the pin on c6, not the check", "Kxf7 Qb3+ and
 * the knight on b4 falls", "…Ned5 Bc4 pins it", "Nde4 uncovers the queen on
 * d4", "castling walks into Bxh7+ Ng5+ Qg4" — and the line that proves it.
 *
 * Pure: chess.js over the moves the engine already read (no engine call). A
 * line is walked move by move and each move is asked what it LANDS:
 *  - a fork: the moved piece hits two units, each the king, worth more than
 *    it, or unguarded, and the line collects one of them;
 *  - a pin: a moved bishop, rook or queen with a piece of theirs in front of
 *    their king or of a bigger piece of theirs;
 *  - a discovered attack: the move uncovers a bishop, rook or queen of the
 *    mover onto their king or onto a piece unguarded or worth more;
 *  - a pinned piece hit: the move attacks a pinned piece with a cheaper unit;
 *  - the sacrifice on h7 / h2 with a knight check behind it (the Greek gift);
 *  - mate, when the line ends in it (with the checks blocked on the way);
 *  - a loose piece taken, later in a line, that had no guard;
 *  - a piece taken by a cheaper one, even guarded (Bxd5 on a queen guarded by
 *    a pawn), where the line nets the difference — at any move of the line,
 *    the first included: a queen left en prise is the board's shot.
 * And two reads with no engine line: a pin standing on the board whose piece a
 * cheaper unit already hits, and the pawn defence of a hit unit whose
 * take-back opens a line onto a loose piece of theirs (…a6, axb5: taking back
 * with …axb5 leaves the rook on a8 to Rxa8).
 */
import { rawFiring } from './firingSwitch';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { EngineLine } from './engineLineRead';
import type { CandidateWhy } from './coachFact';
import { findXrays } from './positionReadingService';
import { trappedAt, lineTakesPiece } from './trappedPiece';
import { pieceCornered, pieceSafeSquares } from './queenNet';

export const STRIKE_VALUE: Readonly<Record<PieceSymbol, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export interface StrikeUnit { piece: PieceSymbol; square: Square; color: Color }

export type StrikeMotif = 'mate' | 'fork' | 'pin' | 'discovered' | 'pinned-hit' | 'greek-gift' | 'f7-shot' | 'loose' | 'outweighs'
  | 'double-check' | 'trapped' | 'hunted' | 'xray-answer' | 'two-for-rook' | 'self-pin' | 'tempo' | 'decoy';

export interface Strike {
  motif: StrikeMotif;
  /** Who strikes. */
  seat: Color;
  /** Index (in the line) of the move that lands the motif. */
  at: number;
  /** The line's moves in SAN from its first move through the payoff. */
  sans: readonly string[];
  /** The same moves in UCI. */
  path: readonly string[];
  /** The striking unit, on its square after the motif move. */
  striker: StrikeUnit;
  /** What it hits: the fork's targets, the pinned piece, the uncovered
   *  target, the pinned piece hit. */
  targets: readonly StrikeUnit[];
  /** The piece behind a pinned piece (a pin, a pinned piece hit). */
  behind: StrikeUnit | null;
  /** For a discovered attack: the unit uncovered. */
  uncovered: StrikeUnit | null;
  /** The best piece the line collects for the striker, when it nets material. */
  wins: StrikeUnit | null;
  /** The motif move gives check. */
  check: boolean;
  /** Mate in this many of the mating side's moves. */
  mateIn: number | null;
  /** In a mate line: the defender's moves that only block a check. */
  blocks: readonly string[];
  /** A decoy (mirror 26ZXZEiudhA #142): the king's capture that lands it on
   *  the square, the check that follows there, the promotion it makes time
   *  for — each as said ("…" on a Black move). */
  decoy?: { take: string; check: string; promotes: string };
  /** A trapped or hunted piece's safe squares (none when trapped). */
  safe?: readonly Square[];
  /** A mate in two that starts with a check: every king reply and the mate
   *  that follows it ("…Kg7 Qh7#", "…Ke7 Qh7#"). */
  routes?: ReadonlyArray<{ reply: string; mate: string }>;
  /** A move into a pin: the pinner's side's next move in the line, which
   *  adds an attacker on the pinned piece (2Mys #61: …Bg5+ Rd2, then …Rd8). */
  pileOn?: string;
  /** A pin to the king: the exchange it takes the sting out of. Their capture
   *  on a unit the pinned piece hits, the striker's side takes back, and the
   *  pinned piece cannot take back in turn (Bb5 against …f6: after …fxe5
   *  Nxe5 the knight on c6 cannot recapture). */
  cutTakeBack?: { capture: string; recapture: string; square: Square };
}

const MAX_PLIES = 10;
const GAIN_WINDOW = 6;

interface Walked { boards: Chess[]; moves: Move[] }

function walk(fen: string, uci: readonly string[]): Walked | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const boards: Chess[] = [new Chess(b.fen())];
  const moves: Move[] = [];
  for (const u of uci.slice(0, MAX_PLIES)) {
    try { moves.push(b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); } catch { break; }
    boards.push(new Chess(b.fen()));
  }
  return moves.length > 0 ? { boards, moves } : null;
}

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** Material of `c` minus the other side's, without kings. */
function balance(b: Chess, c: Color): number {
  let s = 0;
  for (const row of b.board()) for (const p of row) if (p && p.type !== 'k') s += (p.color === c ? 1 : -1) * STRIKE_VALUE[p.type];
  return s;
}

const unitAt = (b: Chess, sq: Square): StrikeUnit | null => {
  const p = b.get(sq);
  return p ? { piece: p.type, square: sq, color: p.color } : null;
};

const guarded = (b: Chess, sq: Square, c: Color): boolean => b.attackers(sq, c).length > 0;
/** Guarded by a unit other than a king that is in check. */
const guardedBesides = (b: Chess, sq: Square, c: Color, kingInCheck: boolean): boolean =>
  b.attackers(sq, c).some((a) => !(kingInCheck && b.get(a)?.type === 'k'));

const FILES = 'abcdefgh';
function step(sq: Square, df: number, dr: number): Square | null {
  const f = FILES.indexOf(sq[0]) + df;
  const r = Number(sq[1]) + dr;
  return f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${FILES[f]}${r}` as Square) : null;
}

const RAYS: Record<'b' | 'r', ReadonlyArray<[number, number]>> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
function raysOf(piece: PieceSymbol): ReadonlyArray<[number, number]> {
  if (piece === 'b') return RAYS.b;
  if (piece === 'r') return RAYS.r;
  if (piece === 'q') return [...RAYS.b, ...RAYS.r];
  return [];
}

/** The board with `c` to move (castling kept, en passant cleared). */
function withTurn(b: Chess, c: Color): Chess | null {
  const f = b.fen().split(' ');
  if (f[1] === c) return new Chess(b.fen());
  try { return new Chess([f[0], c, f[2], '-', '0', '1'].join(' ')); } catch { return null; }
}

/** A square a unit of `c` worth `value` can stand on: the other side does not
 *  hit it, or every hitter is worth at least as much and `c` guards it. */
function safeFor(b: Chess, sq: Square, c: Color, value: number): boolean {
  const hitters = b.attackers(sq, other(c));
  if (hitters.length === 0) return true;
  if (!guarded(b, sq, c)) return false;
  return hitters.every((h) => STRIKE_VALUE[(b.get(h) as { type: PieceSymbol }).type] >= value);
}

/** The unit on `sq` is lost where it stands: hit by a cheaper unit, or hit
 *  and not guarded. */
function lostWhereItStands(b: Chess, sq: Square): boolean {
  const u = b.get(sq);
  if (!u) return false;
  return !safeFor(b, sq, u.color, STRIKE_VALUE[u.type]);
}

/** A slider behind its own piece aimed at their king or a piece: the one
 *  read is `positionReadingService.findXrays` (mode `ready`); this is its
 *  board-relative shape. */
export interface XrayRead { slider: StrikeUnit; mask: StrikeUnit; target: StrikeUnit }
function xraysBy(b: Chess, by: Color): XrayRead[] {
  return findXrays(b.fen(), by, { ready: true }).map((x) => ({
    slider: { piece: x.sliderPiece, square: x.slider, color: by },
    mask: unitAt(b, x.blocker) as StrikeUnit,
    target: { piece: x.targetPiece, square: x.target, color: other(by) },
  }));
}

/** The x-rays a side holds on the board that the board before (`priorFen`)
 *  did not hold, both seats: the discovered attack or check that stands
 *  ready. */
export function newXrays(fen: string, priorFen: string | null, lines: readonly EngineLine[] | null = null): XrayRead[] {
  let b: Chess;
  try { b = new Chess(fen); } catch { return []; }
  if (b.isGameOver()) return [];
  const sig = (x: XrayRead): string => `${x.slider.square}${x.mask.square}${x.target.square}${x.target.piece}`;
  const now = [...xraysBy(b, 'w'), ...xraysBy(b, 'b')];
  if (!priorFen) return now;
  let pb: Chess;
  try { pb = new Chess(priorFen); } catch { return now; }
  const was = new Set([...xraysBy(pb, 'w'), ...xraysBy(pb, 'b')].map(sig));
  // REAL STAKES: an engine line on this board moves the front piece within
  // its first three moves (the discovery is in play), when lines are given.
  const inPlay = (x: XrayRead): boolean => !lines || lines.some((l) => l.moves.slice(0, 3).some((u) => u.slice(0, 2) === x.mask.square));
  return now.filter((x) => !was.has(sig(x)) && inPlay(x));
}

export interface PinRead { pinner: StrikeUnit; pinned: StrikeUnit; behind: StrikeUnit }

/** The pins a slider on `from` holds: the first unit of the other side on a
 *  ray, a piece (not a pawn), with their king or a bigger piece of theirs
 *  (queen or rook) next on the same ray. */
export function pinsBy(b: Chess, from: Square): PinRead[] {
  const pinner = unitAt(b, from);
  if (!pinner) return [];
  const out: PinRead[] = [];
  for (const [df, dr] of raysOf(pinner.piece)) {
    let sq: Square | null = step(from, df, dr);
    let first: StrikeUnit | null = null;
    while (sq) {
      const u = unitAt(b, sq);
      if (u) {
        if (!first) {
          if (u.color === pinner.color || u.piece === 'p' || u.piece === 'k') break;
          first = u;
        } else {
          // A pinned piece that moves along the pin line takes the pinner:
          // the rook on f1 "pinned" to g1 by a queen on e1 just captures it.
          const alongLine = raysOf(first.piece).some(([a, c]) => a === -df && c === -dr);
          if (!alongLine && u.color !== pinner.color && (u.piece === 'k' || ((u.piece === 'q' || u.piece === 'r') && STRIKE_VALUE[u.piece] > STRIKE_VALUE[first.piece]))) {
            out.push({ pinner, pinned: first, behind: u });
          }
          break;
        }
      }
      sq = step(sq, df, dr);
    }
  }
  return out;
}

/** THE TAKE-BACK A PIN TO THE KING REMOVES: on `after` (the pinned side to
 *  move), a unit of the pinner's side that the pinned piece hits, which the
 *  pinned side can capture with another unit; the pinner's side takes back
 *  on that square, and then the pinned side has no legal recapture there
 *  while the pinned piece still eyes it. Pure chess.js. */
function pinCutsTakeBack(after: Chess, pin: PinRead): { capture: string; recapture: string; square: Square } | null {
  const them = pin.pinned.color; const seat = pin.pinner.color;
  if (after.turn() !== them) return null;
  for (const sq of attackedBy(after, pin.pinned.square)) {
    const u = after.get(sq);
    if (!u || u.color !== seat || u.type === 'k') continue;
    // An even trade the pinned side would want (a pawn for a pawn), never a
    // piece thrown on a guarded unit.
    const caps = after.moves({ verbose: true }).filter((x) => x.to === sq && x.from !== pin.pinned.square && x.piece !== 'k' && STRIKE_VALUE[x.piece] <= STRIKE_VALUE[u.type])
      .sort((a, b) => STRIKE_VALUE[a.piece] - STRIKE_VALUE[b.piece]);
    const c = caps[0];
    if (!c) continue;
    const b1 = new Chess(after.fen()); b1.move(c);
    const backs = b1.moves({ verbose: true }).filter((x) => x.to === sq && x.piece !== 'k').sort((a, b) => STRIKE_VALUE[a.piece] - STRIKE_VALUE[b.piece]);
    const r = backs[0];
    if (!r) continue;
    const b2 = new Chess(b1.fen()); b2.move(r);
    if (b2.moves({ verbose: true }).some((x) => x.to === sq)) continue;
    if (!b2.attackers(sq, them).includes(pin.pinned.square)) continue;
    return { capture: c.san, recapture: r.san, square: sq };
  }
  return null;
}

/** Every pin on the board held by `by`. */
export function pinsHeldBy(b: Chess, by: Color): PinRead[] {
  const out: PinRead[] = [];
  for (const row of b.board()) for (const p of row) if (p && p.color === by && 'brq'.includes(p.type)) out.push(...pinsBy(b, p.square));
  return out;
}

/** Squares the unit on `sq` attacks (by pseudo-legal geometry). */
function attackedBy(b: Chess, sq: Square): Square[] {
  const p = b.get(sq);
  if (!p) return [];
  const out: Square[] = [];
  for (const row of b.board()) for (const q of row) {
    if (!q || q.color === p.color) continue;
    if (b.attackers(q.square, p.color).includes(sq)) out.push(q.square);
  }
  return out;
}

/** The line from a to b is clear (exclusive), and a, b share a rank, file or diagonal. */
function lineThrough(a: Square, c: Square, through: Square): boolean {
  const fa = FILES.indexOf(a[0]); const ra = Number(a[1]);
  const fc = FILES.indexOf(c[0]); const rc = Number(c[1]);
  const df = Math.sign(fc - fa); const dr = Math.sign(rc - ra);
  if (!(fa === fc || ra === rc || Math.abs(fc - fa) === Math.abs(rc - ra))) return false;
  let sq = step(a, df, dr);
  while (sq && sq !== c) { if (sq === through) return true; sq = step(sq, df, dr); }
  return false;
}

/** What the striker nets over the window after move `i` (its balance after,
 *  less its balance before the move). */
function gainAfter(w: Walked, i: number, seat: Color): number {
  const end = settledEnd(w, i, Math.min(w.boards.length - 1, i + 1 + GAIN_WINDOW));
  return balance(w.boards[end], seat) - balance(w.boards[i], seat);
}

/** THE COUNT IS NEVER CUT INSIDE AN EXCHANGE (mirror -FRuDd_oXz4 #173). A fixed
 *  window can end between a capture and the take-back the same line plays a
 *  move or two later (Qg4 …d5 Qxg7 …Rf8 Bd3 …Nxc3 | a3 …Be7 bxc3): the count
 *  then showed a knight lost that the line wins straight back, and a true fork
 *  went unsaid when the engine's line put one quiet move in between. So where
 *  a unit that captured inside the window still stands on its capture square
 *  at the window's end and the walked line takes it there, the count runs on
 *  to that take-back — for either side, so a gain is not overstated either. */
function settledEnd(w: Walked, i: number, end: number): number {
  let e = end;
  for (let guard = 0; guard < 4; guard += 1) {
    let next = e;
    for (let j = i; j < e && j < w.moves.length; j += 1) {
      const m = w.moves[j];
      if (!m.captured) continue;
      const still = w.boards[e].get(m.to);
      if (!still || still.color !== m.color) continue;
      // Not moved since: no later move inside the window left that square.
      if (w.moves.slice(j + 1, e).some((x) => x.from === m.to || x.to === m.to)) continue;
      for (let k = e; k < w.moves.length; k += 1) {
        const x = w.moves[k];
        if (x.from === m.to) break;
        if (x.captured && x.to === m.to && x.color !== m.color) { next = Math.max(next, k + 1); break; }
      }
    }
    if (next === e) break;
    e = next;
  }
  return e;
}

/** The best piece the striker takes from move i on, inside the window. */
function bestTaken(w: Walked, i: number, seat: Color, among: readonly Square[] | null): StrikeUnit | null {
  let best: StrikeUnit | null = null;
  const end = Math.min(w.moves.length, i + 1 + GAIN_WINDOW);
  for (let j = i; j < end; j += 1) {
    const m = w.moves[j];
    if (m.color !== seat || !m.captured) continue;
    if (among && !among.includes(m.to)) continue;
    // A capture taken straight back by a unit worth no more than the capturer
    // is a trade, not a unit that falls (AtNlFBWBWPw#147: Ng5 "forks" f7 and
    // e6, but Nxe6 …Qxe6 is a knight for a bishop).
    const back = w.moves[j + 1];
    if (back && back.captured && back.to === m.to && STRIKE_VALUE[m.piece] >= STRIKE_VALUE[m.captured]) continue;
    const u: StrikeUnit = { piece: m.captured, square: m.to, color: other(seat) };
    if (!best || STRIKE_VALUE[u.piece] > STRIKE_VALUE[best.piece]) best = u;
  }
  return best;
}

const sansOf = (w: Walked, upto: number): string[] => w.moves.slice(0, upto + 1).map((m) => m.san);
const pathOf = (w: Walked, upto: number): string[] => w.moves.slice(0, upto + 1).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);

function mateStrike(w: Walked, lineMate: number | null): Strike | null {
  const last = w.boards[w.boards.length - 1];
  if (!last.isCheckmate()) return null;
  const n = w.moves.length;
  const seat = w.moves[n - 1].color;
  const first = w.moves.findIndex((m) => m.color === seat);
  if (first < 0) return null;
  const blocks: string[] = [];
  for (let j = first; j < n; j += 1) {
    const m = w.moves[j];
    if (m.color === seat) continue;
    const prior = w.boards[j];
    if (prior.inCheck() && m.piece !== 'k' && !m.captured) blocks.push(m.san);
  }
  const mateIn = lineMate !== null ? Math.abs(lineMate) : w.moves.slice(first).filter((m) => m.color === seat).length;
  const king = (() => { for (const row of last.board()) for (const p of row) if (p && p.type === 'k' && p.color !== seat) return p.square; return null; })();
  const lastMove = w.moves[n - 1];
  // A check that mates next move whatever the king does: every reply and the
  // mate after it.
  let routes: Array<{ reply: string; mate: string }> | undefined;
  const afterCheck = w.boards[first + 1];
  if (afterCheck && afterCheck.inCheck() && mateIn <= 2) {
    const rs: Array<{ reply: string; mate: string }> = [];
    let all = true;
    for (const r of afterCheck.moves({ verbose: true })) {
      const b1 = new Chess(afterCheck.fen());
      b1.move(r);
      const mt = b1.moves({ verbose: true }).find((x) => { const b2 = new Chess(b1.fen()); b2.move(x); return b2.isCheckmate(); });
      if (!mt) { all = false; break; }
      rs.push({ reply: r.san, mate: mt.san });
    }
    if (all && rs.length >= 2) routes = rs;
  }
  return {
    ...(routes ? { routes } : {}),
    motif: 'mate', seat, at: first, sans: sansOf(w, n - 1), path: pathOf(w, n - 1),
    striker: { piece: lastMove.piece, square: lastMove.to, color: seat },
    targets: king ? [{ piece: 'k', square: king, color: other(seat) }] : [], behind: null, uncovered: null,
    wins: null, check: true, mateIn, blocks,
  };
}

/** Every motif a line lands, in order, both seats. `mate`: the read's mate
 *  score (White's view), or null. */
export function strikesInLine(fen: string, uci: readonly string[], mate: number | null = null): Strike[] {
  const w = walk(fen, uci);
  if (!w) return [];
  const out: Strike[] = [];
  const mated = mateStrike(w, mate);
  for (let i = 0; i < w.moves.length; i += 1) {
    if (mated && i >= mated.at) break;
    const m = w.moves[i];
    const seat = m.color;
    const before = w.boards[i];
    const after = w.boards[i + 1];
    const check = after.inCheck();
    const base = { seat, at: i, check, mateIn: null, blocks: [] as string[] };
    // The Greek gift: Bxh7+ (Bxh2+) on the castled king, a knight check next.
    if (m.piece === 'b' && m.captured === 'p' && (m.to === 'h7' || m.to === 'h2') && check) {
      const n = w.moves[i + 2];
      if (n && n.color === seat && n.piece === 'n' && (n.to === 'g5' || n.to === 'g4') && /\+/.test(n.san)) {
        const upto = Math.min(w.moves.length - 1, i + 4);
        out.push({ ...base, motif: 'greek-gift', sans: sansOf(w, upto), path: pathOf(w, upto),
          striker: { piece: 'b', square: m.to, color: seat }, targets: [], behind: null, uncovered: null,
          wins: gainAfter(w, i, seat) >= 1 ? bestTaken(w, i + 1, seat, null) : null });
        continue;
      }
    }
    // THE STOCK SHOT ON F7 (his "Bxf7+ is a stock tactic", "after …dxe3 the
    // right move is Bxf7+"): the bishop takes the f-pawn with check against a
    // king still on its home square, and the line wins material for it.
    if (m.piece === 'b' && m.captured === 'p' && check && m.to === (seat === 'w' ? 'f7' : 'f2')) {
      const kHome = seat === 'w' ? 'e8' : 'e1';
      const k = before.get(kHome as Square);
      if (k && k.type === 'k' && k.color !== seat && gainAfter(w, i, seat) >= 2) {
        const upto = Math.min(w.moves.length - 1, i + 3);
        out.push({ ...base, motif: 'f7-shot', sans: sansOf(w, upto), path: pathOf(w, upto),
          striker: { piece: 'b', square: m.to, color: seat }, targets: [{ piece: 'k', square: kHome, color: other(seat) }], behind: null, uncovered: null,
          wins: bestTaken(w, i + 1, seat, null) });
        continue;
      }
    }
    const gain = gainAfter(w, i, seat);
    // A MOVE INTO A PIN: the moved piece lands on a line where a slider of
    // theirs now pins it to the king or to a bigger piece behind it (Nd6 with
    // their rook on d8 and your queen on d2). Said as the pinner's tactic.
    if (m.piece !== 'k' && m.piece !== 'p') {
      const pin = pinsHeldBy(after, other(seat)).find((p) => p.pinned.square === m.to);
      const was = pinsHeldBy(before, other(seat)).some((p) => p.pinned.square === m.from);
      if (pin && !was) {
        // …and the pinner's side piles on next: its next move in the line
        // attacks the pinned piece from a square it did not attack it from.
        const nx = w.moves[i + 1];
        const nb = w.boards[i + 2];
        const pile = nx && nb && nx.color === other(seat) && !nx.captured && nx.to !== pin.pinned.square
          && nb.attackers(pin.pinned.square, other(seat)).includes(nx.to as Square)
          && !after.attackers(pin.pinned.square, other(seat)).includes(nx.from as Square);
        out.push({ seat: other(seat), at: i, check: false, mateIn: null, blocks: [], motif: 'self-pin', sans: sansOf(w, pile ? i + 1 : i), path: pathOf(w, pile ? i + 1 : i),
          striker: pin.pinner, targets: [pin.pinned], behind: pin.behind, uncovered: null, wins: null, ...(pile ? { pileOn: nx.san } : {}) });
      }
    }
    // THE DECOY (mirror 26ZXZEiudhA #142): the move starts the trades, their
    // king takes back and lands on a square where the next move of the
    // striker checks it, and the check buys the move for a promotion.
    if (m.captured) {
      const said = (x: Move): string => `${x.color === 'b' ? '…' : ''}${x.san}`;
      for (let j = i + 1; j <= Math.min(w.moves.length - 2, i + 4); j += 1) {
        const k = w.moves[j];
        if (!k.captured && k.color !== seat) break;
        if (k.color === seat || k.piece !== 'k' || !k.captured) continue;
        const chk = w.moves[j + 1];
        const pro = w.moves.slice(j + 2, j + 5).find((x) => x.color === seat && !!x.promotion);
        if (chk && chk.color === seat && /\+/.test(chk.san) && pro) {
          const upto = w.moves.indexOf(pro);
          out.push({ ...base, motif: 'decoy', sans: sansOf(w, upto), path: pathOf(w, upto), striker: { piece: m.piece, square: m.to, color: seat },
            targets: [{ piece: 'k', square: k.to as Square, color: other(seat) }], behind: null, uncovered: null, wins: null,
            decoy: { take: said(k), check: said(chk), promotes: said(pro) } });
        }
        break;
      }
    }
    // TWO PIECES FOR A ROOK: the move gives a rook for a minor piece, and
    // the trades that follow collect a second minor (…Rxf4 Nxf4 …Qxf4).
    if (m.piece === 'r' && m.captured && (m.captured === 'b' || m.captured === 'n')) {
      const end = Math.min(w.moves.length, i + 5);
      const got: StrikeUnit[] = [];
      let lostRooks = 0; let lostOther = 0; let last = i;
      for (let j = i; j < end; j += 1) {
        const x = w.moves[j];
        if (!x.captured) break;
        if (x.color === seat) { if (x.captured === 'b' || x.captured === 'n') { got.push({ piece: x.captured, square: x.to, color: other(seat) }); last = j; } else break; }
        else if (x.captured === 'r') lostRooks += 1; else lostOther += 1;
      }
      if (got.length >= 2 && lostRooks === 1 && lostOther === 0) {
        out.push({ ...base, motif: 'two-for-rook', sans: sansOf(w, last), path: pathOf(w, last), striker: { piece: 'r', square: m.to, color: seat },
          targets: got, behind: null, uncovered: null, wins: null });
        continue;
      }
    }
    // A DOUBLE CHECK: two units check the king at once, so it must move, and
    // the line collects what the check uncovered.
    if (check) {
      const kSq = ((): Square | null => { for (const row of after.board()) for (const p of row) if (p && p.type === 'k' && p.color !== seat) return p.square; return null; })();
      const checkers = kSq ? after.attackers(kSq, seat) : [];
      if (kSq && checkers.length >= 2) {
        const upto = Math.min(w.moves.length - 1, i + 2);
        out.push({ ...base, motif: 'double-check', sans: sansOf(w, upto), path: pathOf(w, upto),
          striker: { piece: m.piece, square: m.to, color: seat },
          targets: [{ piece: 'k', square: kSq, color: other(seat) }], behind: null,
          uncovered: checkers.map((sq) => unitAt(after, sq) as StrikeUnit).find((u) => u.square !== m.to) ?? null,
          wins: gain >= 2 ? bestTaken(w, i + 1, seat, null) : null });
        continue;
      }
    }
    // A TRAPPED PIECE: the move leaves a piece of theirs that the one
    // trapped-piece computer (`trappedPiece.trappedAt`) calls trapped, and the
    // line takes it (`lineTakesPiece`). A queen the moved unit hits with one
    // or two safe squares left is HUNTED (`queenNet.pieceCornered`).
    if (!check) {
      let trapped: StrikeUnit | null = null;
      const rest = w.moves.slice(i + 1).map((x) => `${x.from}${x.to}${x.promotion ?? ''}`);
      for (const row of after.board()) {
        for (const p of row) {
          if (!p || p.color === seat || p.type === 'p' || p.type === 'k') continue;
          // Trapped by the one computer (`trappedAt`: no move of the side
          // saves it), or with no safe square of its own (`pieceSafeSquares`)
          // and hit by a cheaper unit — the line then proves the loss.
          const noSquare = (b: Chess): boolean => { const ss = pieceSafeSquares(b.fen(), p.square); return !!ss && ss.length === 0 && b.attackers(p.square, seat).some((a) => STRIKE_VALUE[(b.get(a) as { type: PieceSymbol }).type] < STRIKE_VALUE[p.type]); };
          if (!(trappedAt(after.fen(), p.square) || noSquare(after)) || trappedAt(before.fen(), p.square) || noSquare(before)) continue;
          // The line takes it — where it stands (`lineTakesPiece`), or after
          // it runs and is caught (the queen gives itself up on f4).
          const caughtAnywhere = w.moves.slice(i + 1, i + 1 + GAIN_WINDOW).some((x) => x.color === seat && x.captured === p.type);
          if (!lineTakesPiece(after.fen(), p.square, rest) && !caughtAnywhere) continue;
          if (!trapped || STRIKE_VALUE[p.type] > STRIKE_VALUE[trapped.piece]) trapped = { piece: p.type, square: p.square, color: p.color };
        }
      }
      if (trapped) {
        const caught = w.moves.slice(i + 1, i + 1 + GAIN_WINDOW).find((x) => x.color === seat && x.captured === trapped!.piece);
        out.push({ ...base, motif: 'trapped', sans: sansOf(w, Math.min(w.moves.length - 1, i + 2)), path: pathOf(w, Math.min(w.moves.length - 1, i + 2)), striker: { piece: m.piece, square: m.to, color: seat },
          targets: [trapped], behind: null, uncovered: null, wins: caught ? { piece: trapped.piece, square: caught.to, color: trapped.color } : null, safe: [] });
        continue;
      }
      if (i === 0) {
        const hunted = pieceCornered(after.fen()).find((x) => x.piece === 'q' && x.side !== seat && attackedBy(after, m.to).includes(x.square) && STRIKE_VALUE[m.piece] < STRIKE_VALUE.q);
        if (hunted) {
          out.push({ ...base, motif: 'hunted', sans: sansOf(w, i), path: pathOf(w, i), striker: { piece: m.piece, square: m.to, color: seat },
            targets: [{ piece: 'q', square: hunted.square, color: hunted.side }], behind: null, uncovered: null, wins: null, safe: hunted.safe });
        }
      }
    }
    // THE X-RAY ANSWERED: the move sets a slider of the mover behind its own
    // piece, aimed at their king (a discovered check ready), and the line's
    // reply takes the slider or the front piece off at once.
    {
      const nxt = w.moves[i + 1];
      if (nxt && nxt.captured) {
        const prior = new Set(xraysBy(before, seat).map((x) => `${x.slider.square}${x.mask.square}`));
        const xr = xraysBy(after, seat).find((x) => x.target.piece === 'k' && !prior.has(`${x.slider.square}${x.mask.square}`) && (nxt.to === x.slider.square || nxt.to === x.mask.square));
        if (xr) {
          out.push({ seat: other(seat), at: i + 1, check: w.boards[i + 2].inCheck(), mateIn: null, blocks: [], motif: 'xray-answer',
            sans: sansOf(w, i + 1), path: pathOf(w, i + 1), striker: { piece: nxt.piece, square: nxt.to, color: other(seat) },
            targets: [nxt.to === xr.slider.square ? xr.slider : xr.mask], behind: xr.target, uncovered: nxt.to === xr.slider.square ? xr.mask : xr.slider, wins: null });
        }
      }
    }
    // A fork.
    {
      const hit = attackedBy(after, m.to).map((sq) => unitAt(after, sq) as StrikeUnit)
        // A unit guarded only by a king in check counts as loose: the king
        // has to answer the check first.
        .filter((u) => u.piece === 'k' || STRIKE_VALUE[u.piece] > STRIKE_VALUE[m.piece] || !guardedBesides(after, u.square, u.color, check));
      const pieces = hit.filter((u) => u.piece !== 'k');
      // Two pieces each worth more than the forker: one of them is lost
      // unless the line shows otherwise (the striker never comes out behind).
      const bigTwo = pieces.filter((u) => STRIKE_VALUE[u.piece] > STRIKE_VALUE[m.piece]).length >= 2 && gain >= 0;
      if (hit.length >= 2 && pieces.length >= 1 && (gain >= 1 || bigTwo)) {
        // What the line takes on a target's square — or, where the targets
        // run and are caught later, at least a minor's worth over the window.
        const taken = bestTaken(w, i + 1, seat, pieces.map((u) => u.square));
        // THE DISCOVERY BEHIND THE FORK: the unit that falls is taken by a
        // slider the move uncovered (the knight checks and is taken, and the
        // queen behind it takes the queen it now hits). The forker did not
        // win it; the line the move opened did, so the motif is the
        // discovered attack.
        if (taken) {
          const by = w.moves.slice(i + 1, i + 1 + GAIN_WINDOW).find((x) => x.color === seat && x.to === taken.square && x.captured === taken.piece);
          const slider = by && 'brq'.includes(by.piece) && by.from !== m.to && lineThrough(by.from, taken.square, m.from) ? after.get(by.from) : null;
          if (by && slider && slider.color === seat && attackedBy(after, by.from).includes(taken.square)) {
            out.push({ ...base, motif: 'discovered', sans: sansOf(w, Math.min(w.moves.length - 1, i + 2)), path: pathOf(w, Math.min(w.moves.length - 1, i + 2)), striker: { piece: m.piece, square: m.to, color: seat },
              targets: [unitAt(after, taken.square) as StrikeUnit], behind: null, uncovered: { piece: slider.type, square: by.from, color: seat }, wins: taken });
            continue;
          }
        }
        if (taken || gain >= 2 || bigTwo) {
          out.push({ ...base, motif: 'fork', sans: sansOf(w, Math.min(w.moves.length - 1, i + 2)), path: pathOf(w, Math.min(w.moves.length - 1, i + 2)),
            striker: { piece: m.piece, square: m.to, color: seat }, targets: hit.sort((a, b) => STRIKE_VALUE[b.piece] - STRIKE_VALUE[a.piece]), behind: null, uncovered: null, wins: taken });
          continue;
        }
      }
    }
    // A pin the moved slider makes (new: the pinned piece was not pinned the
    // same way before the move).
    if ('brq'.includes(m.piece)) {
      const was = new Set(pinsHeldBy(before, seat).map((p) => `${p.pinned.square}${p.behind.square}`));
      const pin = pinsBy(after, m.to).find((p) => !was.has(`${p.pinned.square}${p.behind.square}`));
      if (pin) {
        const cut = pin.behind.piece === 'k' ? pinCutsTakeBack(after, pin) : null;
        out.push({ ...base, motif: 'pin', sans: sansOf(w, i), path: pathOf(w, i), striker: pin.pinner, targets: [pin.pinned], behind: pin.behind, uncovered: null,
          wins: gain >= 2 ? bestTaken(w, i + 1, seat, null) : null, ...(cut ? { cutTakeBack: cut } : {}) });
        continue;
      }
    }
    // A pin the move UNCOVERS: a slider of the mover's behind the moved
    // piece now pins (the rook leaves e6 and the bishop on c4 pins d5 to g8).
    {
      const was = new Set(pinsHeldBy(before, seat).map((p) => `${p.pinned.square}${p.behind.square}`));
      const pin = pinsHeldBy(after, seat).find((p) => p.pinner.square !== m.to && !was.has(`${p.pinned.square}${p.behind.square}`) && (lineThrough(p.pinner.square, p.pinned.square, m.from) || lineThrough(p.pinner.square, p.behind.square, m.from)));
      if (pin) {
        out.push({ ...base, motif: 'pin', sans: sansOf(w, i), path: pathOf(w, i), striker: pin.pinner, targets: [pin.pinned], behind: pin.behind, uncovered: { piece: m.piece, square: m.to, color: seat },
          wins: gain >= 2 ? bestTaken(w, i + 1, seat, null) : null });
        continue;
      }
    }
    // A pinned piece hit by a cheaper unit.
    {
      const pins = pinsHeldBy(after, seat);
      const hitSq = new Set(attackedBy(after, m.to));
      const pin = pins.find((p) => hitSq.has(p.pinned.square) && STRIKE_VALUE[m.piece] < STRIKE_VALUE[p.pinned.piece] && p.pinner.square !== m.to);
      if (pin) {
        out.push({ ...base, motif: 'pinned-hit', sans: sansOf(w, i), path: pathOf(w, i), striker: { piece: m.piece, square: m.to, color: seat }, targets: [pin.pinned], behind: pin.behind, uncovered: pin.pinner,
          wins: gain >= 1 ? bestTaken(w, i + 1, seat, null) : null });
        continue;
      }
    }
    // A discovered attack.
    {
      let found: { s: StrikeUnit; t: StrikeUnit } | null = null;
      for (const row of after.board()) {
        for (const p of row) {
          if (!p || p.color !== seat || !'brq'.includes(p.type) || p.square === m.to) continue;
          for (const tsq of attackedBy(after, p.square)) {
            if (!lineThrough(p.square, tsq, m.from)) continue;
            const t = unitAt(after, tsq) as StrikeUnit;
            if (t.piece !== 'k' && (STRIKE_VALUE[t.piece] < 3 || (guarded(after, tsq, t.color) && STRIKE_VALUE[t.piece] <= STRIKE_VALUE[p.type]))) continue;
            if (!found || STRIKE_VALUE[t.piece] > STRIKE_VALUE[found.t.piece]) found = { s: { piece: p.type, square: p.square, color: seat }, t };
          }
        }
      }
      if (found) {
        out.push({ ...base, motif: 'discovered', sans: sansOf(w, i), path: pathOf(w, i), striker: { piece: m.piece, square: m.to, color: seat }, targets: [found.t], behind: null, uncovered: found.s,
          wins: gain >= 2 ? bestTaken(w, i + 1, seat, null) : null });
        continue;
      }
    }
    // A loose piece taken later in a line.
    // Not a take-back (the piece taken just moved there to capture), and the
    // line nets the piece from its start.
    const recapture = i >= 1 && w.moves[i - 1].to === m.to;
    const net = balance(w.boards[Math.min(w.boards.length - 1, i + 1 + GAIN_WINDOW)], seat) - balance(w.boards[0], seat);
    // A piece worth more taken by a cheaper one: guarded or not, the
    // capturer is the cheaper side of the trade and the line nets it.
    if (!recapture && m.captured && m.captured !== 'k' && STRIKE_VALUE[m.captured] >= STRIKE_VALUE[m.piece] + 2 && guarded(before, m.to, other(seat)) && gain >= 3 && net >= 3) {
      out.push({ ...base, motif: 'outweighs', sans: sansOf(w, i), path: pathOf(w, i), striker: { piece: m.piece, square: m.to, color: seat }, targets: [{ piece: m.captured, square: m.to, color: other(seat) }], behind: null, uncovered: null,
        wins: { piece: m.captured, square: m.to, color: other(seat) } });
      continue;
    }
    if (i >= 1 && !recapture && m.captured && STRIKE_VALUE[m.captured] >= 3 && !guarded(before, m.to, other(seat)) && gain >= 3 && net >= 3) {
      out.push({ ...base, motif: 'loose', sans: sansOf(w, i), path: pathOf(w, i), striker: { piece: m.piece, square: m.to, color: seat }, targets: [{ piece: m.captured, square: m.to, color: other(seat) }], behind: null, uncovered: null,
        wins: { piece: m.captured, square: m.to, color: other(seat) } });
    }
  }
  if (mated) out.push(mated);
  return out.sort((a, b) => a.at - b.at);
}

/** A STANDING PIN A CHEAPER UNIT HITS (on the board as it stands): the pinned
 *  piece cannot move without losing what is behind it, and it is attacked. */
export interface HitPin extends PinRead { hitBy: StrikeUnit }
export function standingHitPins(fen: string): HitPin[] {
  let b: Chess;
  try { b = new Chess(fen); } catch { return []; }
  const out: HitPin[] = [];
  for (const by of ['w', 'b'] as const) {
    for (const pin of pinsHeldBy(b, by)) {
      const hitters = b.attackers(pin.pinned.square, by).map((sq) => unitAt(b, sq) as StrikeUnit)
        .filter((u) => u.square !== pin.pinner.square && STRIKE_VALUE[u.piece] < STRIKE_VALUE[pin.pinned.piece]);
      if (hitters.length > 0) out.push({ ...pin, hitBy: hitters.sort((a, c) => STRIKE_VALUE[a.piece] - STRIKE_VALUE[c.piece])[0] });
    }
  }
  return out;
}

/** The hit piece on `sq` (the defender to move) has a move to a square where
 *  the mover cannot win it: nothing of the mover hits it there, or every hitter
 *  is worth at least as much and the square is guarded. */
function hasSafeStep(b: Chess, sq: Square, mover: Color): boolean {
  const unit = b.get(sq);
  if (!unit || unit.color === mover) return false;
  for (const x of b.moves({ verbose: true })) {
    if (x.from !== sq) continue;
    // A pawn's push is a structural choice the trick's line already weighs
    // (6si_sctYAS0#116: a4 against b5, his own line); a pawn escapes only by
    // taking a piece (OMpuTbOzyoc#229: …b4 and a3 is met by …bxc3).
    if (unit.type === 'p') { if (x.captured && x.captured !== 'p') return true; continue; }
    const b1 = new Chess(b.fen());
    b1.move(x);
    const hitters = b1.attackers(x.to, mover).map((s) => (b1.get(s) as { type: PieceSymbol }).type);
    if (hitters.length === 0) return true;
    if (guarded(b1, x.to, other(mover)) && hitters.every((t) => t === 'k' ? false : STRIKE_VALUE[t] >= STRIKE_VALUE[unit.type])) return true;
  }
  return false;
}

/** THE TAKE-BACK THAT DROPS A PIECE: the move `san` on `fenBefore` hits a unit
 *  of theirs; their pawn move that guards it (`defence`) is met by the capture
 *  of the unit, and taking back with that pawn opens a line onto a loose piece
 *  of theirs worth three or more, which the mover then takes (`drop`). */
export interface DropRead { defence: string; capture: string; takeBack: string; drop: string; lost: StrikeUnit; mover: Color;
  /** Why the lost piece has no guard: its own minor still on its starting
   *  square, next along its back rank (6si_sctYAS0 #157, the bishop on c8
   *  that leaves the rook on a8 unguarded), or null. */
  cutOff: { piece: PieceSymbol; square: string } | null }
export function takeBackDrops(fenBefore: string, san: string): DropRead[] {
  let b: Chess;
  let m: Move;
  try { b = new Chess(fenBefore); m = b.move(san); } catch { return []; }
  const mover = m.color;
  const out: DropRead[] = [];
  const hit = attackedBy(b, m.to).filter((sq) => !guarded(b, sq, other(mover)) || STRIKE_VALUE[(b.get(sq) as { type: PieceSymbol }).type] >= STRIKE_VALUE[m.piece]);
  for (const target of hit) {
    // The lever WINS the unit only when the unit cannot simply step away: a
    // knight a3 hits that takes …Nxd5 (QVw89_6fh2Y#55, a3 at -3.5 against
    // Bc4's -2.8 at depth 20) was never lost, so the pawn defence is not forced.
    if (hasSafeStep(b, target, mover)) continue;
    for (const d of b.moves({ verbose: true })) {
      if (d.piece !== 'p' || d.captured) continue;
      const b1 = new Chess(b.fen());
      b1.move(d);
      if (!b1.attackers(target, other(mover)).includes(d.to)) continue;
      const cap = b1.moves({ verbose: true }).find((x) => x.from === m.to && x.to === target);
      if (!cap) continue;
      const b2 = new Chess(b1.fen());
      b2.move(cap);
      const tb = b2.moves({ verbose: true }).find((x) => x.from === d.to && x.to === target);
      if (!tb) continue;
      const b3 = new Chess(b2.fen());
      b3.move(tb);
      const drops = b3.moves({ verbose: true }).filter((x) => x.captured && STRIKE_VALUE[x.captured] >= 3
        && !guarded(b3, x.to, other(mover)) && lineThrough(x.from, x.to, d.from));
      const drop = drops.sort((x, y) => STRIKE_VALUE[y.captured as PieceSymbol] - STRIKE_VALUE[x.captured as PieceSymbol])[0];
      if (!drop) continue;
      out.push({ defence: d.san, capture: cap.san, takeBack: tb.san, drop: drop.san, lost: { piece: drop.captured as PieceSymbol, square: drop.to, color: other(mover) }, mover, cutOff: homeCutOff(b3, drop.to, other(mover)) });
    }
  }
  return out;
}

/** THE LEVER BEFORE THE GUARD (6si_sctYAS0#31, his "a4 has to come before
 *  …Bb7 guards a8"): the moves of theirs (not a pawn, not the king) that, played
 *  instead of letting the lever come now, would close this take-back trick — on
 *  the board after their move the same lever no longer drops the piece. Read on
 *  `fenBefore` with the turn passed to them. Empty when no such move exists. */
export function guardsInTime(fenBefore: string, san: string, d: DropRead): string[] {
  let b: Chess;
  try { b = new Chess(fenBefore); } catch { return []; }
  const them = other(d.mover);
  const t = withTurn(b, them);
  if (!t) return [];
  const out: string[] = [];
  for (const g of t.moves({ verbose: true })) {
    // A developing minor (his …Bb7 / …Bd7), never the dropped piece itself.
    if ((g.piece !== 'b' && g.piece !== 'n') || g.captured || g.from === d.lost.square) continue;
    const a = new Chess(t.fen());
    a.move(g);
    if (!a.attackers(d.lost.square as Square, them).length) continue;
    const back = withTurn(a, d.mover);
    if (!back) continue;
    let lever: Move;
    try { lever = new Chess(back.fen()).move(san); } catch { continue; }
    if (takeBackDrops(back.fen(), lever.san).some((x) => x.lost.square === d.lost.square)) continue;
    // …and their pawn defence is still there to play: it is what "would hold".
    const after = new Chess(back.fen()); after.move(lever.san);
    if (!after.moves().includes(d.defence)) continue;
    out.push(`${them === 'b' ? '…' : ''}${g.san}`);
  }
  return out;
}

/** The first piece along the back rank from `sq` toward the centre, when it
 *  is the side's own minor still on its starting square. */
function homeCutOff(b: Chess, sq: string, side: Color): { piece: PieceSymbol; square: string } | null {
  const back = side === 'w' ? '1' : '8';
  if (sq[1] !== back) return null;
  const HOME: Record<string, PieceSymbol> = { b: 'n', c: 'b', f: 'b', g: 'n' };
  const step = sq[0] <= 'd' ? 1 : -1;
  for (let f = sq.charCodeAt(0) + step; f >= 97 && f <= 104; f += step) {
    const at = `${String.fromCharCode(f)}${back}`;
    const p = b.get(at as Square);
    if (!p) continue;
    return p.color === side && HOME[at[0]] === p.type ? { piece: p.type, square: at } : null;
  }
  return null;
}

/** The read of one board: the move that reached it (`prior`, with the fan
 *  before it, `priorLines`), the engine's lines on it (`lines`, best first,
 *  White's view) and any tapped tries (`tries`). */
export interface LineTacticsInput {
  fen: string;
  prior: { fenBefore: string; san: string } | null;
  priorLines: readonly EngineLine[] | null;
  lines: readonly EngineLine[];
  tries: readonly EngineLine[] | null;
}

export type StrikeRole =
  /** The move played lands it. */
  | 'played'
  /** The board's best line for the side to move: the shot that is there. */
  | 'line'
  /** The move played let the other side's best line land it. */
  | 'walks-into'
  /** The mover's best move landed it and the move played did not. */
  | 'missed'
  /** A try of the side to move (a worse line in the fan, or a tapped try)
   *  that the other side punishes with it. */
  | 'try'
  /** The same shot punishes two or more of the side to move's tries: a
   *  threat standing on the board, said once (`count` tries), never once per
   *  try ("If …d5, Nxe6 forks…", "If …Rb8, Nxe6 forks…", …). */
  | 'standing';

/** `fen`: the board the strike's line starts on; `played`: the move played
 *  (SAN, marked), for the move that walks into it. */
/** WHY A TRY IS A REAL CANDIDATE (the decider's cap reads it; a try with no
 *  reason is never emitted): a capture or check that fails ('tempting'), a move
 *  within the margin of the best ('close'), level with it ('equal'), a move the
 *  human model picks at the student's level ('natural', the weighed
 *  candidates), a move played before ('played-before'). */
export type { CandidateWhy };
export interface LineTactic { role: StrikeRole; strike: Strike; fen: string; tryFirst: string | null; played: string | null; count?: number; tries?: readonly string[];
  /** REQUIRED on a try (role 'try'), null otherwise. */
  candidateWhy: CandidateWhy | null }

const uciOf = (fen: string, san: string): string | null => {
  try { const m = new Chess(fen).move(san); return `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; }
};

const seatScore = (l: EngineLine, c: Color): number => {
  if (l.mate !== null && l.mate !== undefined) return (l.mate > 0 ? 1 : -1) * (c === 'w' ? 1 : -1) * (100000 - Math.abs(l.mate));
  return (l.cp ?? 0) * (c === 'w' ? 1 : -1);
};

/** Worth naming: a mate, a pin to the king or queen, a fork that wins, a
 *  discovery on their king or a piece, a pinned piece hit, the Greek gift, a
 *  loose piece taken. */
const MOTIFS_FIRST: readonly StrikeMotif[] = ['mate', 'greek-gift', 'f7-shot', 'double-check', 'fork', 'trapped', 'pinned-hit', 'pin', 'discovered', 'xray-answer', 'two-for-rook', 'decoy', 'self-pin', 'hunted', 'outweighs', 'loose'];

/** How deep into a line a shot is still said: the move, the reply and the
 *  shot after it (his tries are two or three moves long). */
const MAX_AT = 3;

/** A try's shot is said only when the try costs this much against the best
 *  move (the standing rule: real stakes, never a technically-true aside). */
export const TRY_STAKES_CP = 100;
/** A shot a move stops is said only when passing would cost this much. */
export const STOP_STAKES_CP = 150;

/** A shot's identity across boards: the striking move, the motif and what it
 *  hits; a mate is one threat per seat however its line reorders. */
const shotSig = (s: Strike): string => (s.motif === 'mate' ? `mate:${s.seat}`
  : `${s.motif}:${s.seat}:${s.path[s.at] ?? ''}:${s.targets.map((u) => u.square).sort().join('-')}`);

/** The shots the board before the move already held, in any line the engine
 *  read there (either seat): a shot read again on this board is not news. */
function priorShots(i: LineTacticsInput): Set<string> {
  const out = new Set<string>();
  if (!i.prior || !i.priorLines) return out;
  const pu = uciOf(i.prior.fenBefore, i.prior.san);
  // A try that got played is this board's story (the trap walked into),
  // never a repeat: its line counts only when it was the best line.
  for (const [k, l] of i.priorLines.entries()) {
    if (k > 0 && l.moves[0] === pu) continue;
    for (const s of strikesInLine(i.prior.fenBefore, l.moves, l.mate)) {
      if (MOTIFS_FIRST.includes(s.motif) && s.at <= MAX_AT + 3) out.add(shotSig(s));
    }
  }
  return out;
}

/** SAID ONLY WHEN NEW OR CHANGED ON THIS BOARD (2026-12-08: "Bxf7+ is the
 *  stock shot" board after board, the Qd5+ fork read on five boards in a row
 *  while it was being played). A shot the line holds now (`line`), a try's
 *  punishment (`try`) and a standing threat (`standing`) are said only when
 *  the board before the move did not already hold the same shot — the same
 *  striking move, motif and targets — in its best line or in a try that was
 *  not the move played. The move played (`played`, `missed`,
 *  `walks-into`) is always this board's news. */
export function lineTactics(i: LineTacticsInput): LineTactic[] {
  const all = lineTacticsAll(i);
  if (rawFiring()) return all;
  const before = priorShots(i);
  if (before.size === 0) return all;
  // A read made on the board before the move, with the move (the shot the
  // played move sets up), is the move's own news.
  return all.filter((r) => r.role === 'played' || r.role === 'missed' || r.role === 'walks-into' || (i.prior !== null && r.fen === i.prior.fenBefore) || !before.has(shotSig(r.strike)));
}

/** A hit pin said only when it is new on this board: the board before the
 *  move (`priorFen`) did not already hold the same pin hit by the same unit. */
export function newHitPins(fen: string, priorFen: string | null): HitPin[] {
  const now = standingHitPins(fen);
  if (!priorFen || rawFiring()) return now;
  const sig = (p: HitPin): string => `${p.pinner.square}${p.pinned.square}${p.behind.square}${p.hitBy.square}`;
  const was = new Set(standingHitPins(priorFen).map(sig));
  return now.filter((p) => !was.has(sig(p)));
}

function lineTacticsAll(i: LineTacticsInput): LineTactic[] {
  const out: LineTactic[] = [];
  let toMove: Color;
  try { toMove = new Chess(i.fen).turn(); } catch { return out; }
  const best = i.lines[0] ?? null;
  // The move played, and the line it starts.
  if (i.prior) {
    const pu = uciOf(i.prior.fenBefore, i.prior.san);
    const mover = other(toMove);
    const own = i.priorLines?.find((l) => l.moves[0] === pu) ?? null;
    const line = own ? own.moves : pu && best ? [pu, ...best.moves] : pu ? [pu] : [];
    const played = strikesInLine(i.prior.fenBefore, line, own ? own.mate : best ? best.mate : null);
    const s = played.find((x) => x.seat === mover && (x.at === 0 || (x.motif === 'mate' && x.at === 0)));
    if (s) {
      out.push({ role: 'played', strike: s, fen: i.prior.fenBefore, tryFirst: null, played: null, candidateWhy: null });
      // The shot the move sets up, said with it: Bxf7+ …Kxf7 and then Nxe5+,
      // the double check that wins the bishop (the board after only repeats
      // what the move's own line held, so it is said here or not at all).
      const next = played.find((x) => x.seat === mover && x.at >= 1 && x.at <= MAX_AT && x !== s && MOTIFS_FIRST.includes(x.motif) && (x.wins !== null || x.motif === 'mate' || x.motif === 'double-check'));
      if (next) out.push({ role: 'line', strike: next, fen: i.prior.fenBefore, tryFirst: null, played: null, candidateWhy: null });
    }
    // The mover's best move was a shot, and the move played was not it.
    const top = i.priorLines?.[0];
    if (!s && top && top.moves[0] !== pu) {
      const t = strikesInLine(i.prior.fenBefore, top.moves, top.mate).find((x) => x.seat === mover && x.at === 0 && x.motif !== 'loose');
      if (t) out.push({ role: 'missed', strike: t, fen: i.prior.fenBefore, tryFirst: null, played: null, candidateWhy: null });
    }
  }
  // The shot the board holds now.
  if (best) {
    const s = strikesInLine(i.fen, best.moves, best.mate).filter((x) => MOTIFS_FIRST.includes(x.motif) && x.at <= MAX_AT)[0] ?? null;
    if (s) {
      let role: StrikeRole = 'line';
      if (i.prior && s.seat === toMove && s.at === 0 && i.priorLines?.[0]) {
        const mover = other(toMove);
        const cost = seatScore(i.priorLines[0], mover) - seatScore(best, mover);
        if (cost >= 150) role = 'walks-into';
      }
      out.push({ role, strike: s, fen: i.fen, tryFirst: null, played: role === 'walks-into' && i.prior ? `${new Chess(i.prior.fenBefore).turn() === 'b' ? '…' : ''}${i.prior.san}` : null, candidateWhy: null });
    }
    // The x-ray the best line has to answer at once (Qxe7+ before a
    // discovered check), said beside the line's first shot.
    const xa = strikesInLine(i.fen, best.moves, best.mate).find((x) => x.motif === 'xray-answer' && x.at <= MAX_AT + 3);
    if (xa && xa !== s && !(s && s.motif === 'xray-answer')) out.push({ role: 'line', strike: xa, fen: i.fen, tryFirst: null, played: null, candidateWhy: null });
  }
  // The side to move's tries the other side punishes.
  const tries = [...i.lines.slice(1), ...(i.tries ?? [])];
  const weighed = new Set((i.tries ?? []).map((t) => t.moves[0]));
  const whyOf = (t: EngineLine): CandidateWhy | null => {
    const gap = best ? seatScore(best, toMove) - seatScore(t, toMove) : 0;
    if (gap <= 10) return 'equal';
    if (gap <= 30) return 'close';
    const w0 = walk(i.fen, t.moves.slice(0, 1));
    if (w0 && (w0.moves[0].captured || w0.boards[1].inCheck())) return 'tempting';
    // The weighed candidates (the human model's pick) and the engine's own
    // top lines on this board are the moves a player weighs.
    if (weighed.has(t.moves[0]) || i.lines.slice(1).includes(t)) return 'natural';
    return null;
  };
  const seen = new Set<string>();
  const tryReads: LineTactic[] = [];
  for (const t of tries) {
    if (!t.moves[0] || seen.has(t.moves[0])) continue;
    seen.add(t.moves[0]);
    // A try with no reason to be weighed is not a candidate: nothing said.
    const why = whyOf(t);
    if (!why) continue;
    // A TRY WITH TEMPO: it hits a piece of theirs worth more than the mover
    // (or one they do not guard), and the line's reply moves that piece away.
    {
      const w = walk(i.fen, t.moves.slice(0, 2));
      if (w && w.moves.length === 2 && !w.boards[1].inCheck()) {
        const m0 = w.moves[0];
        const hit = attackedBy(w.boards[1], m0.to).map((sq) => unitAt(w.boards[1], sq) as StrikeUnit)
          .filter((u) => u.piece !== 'k' && u.piece !== 'p' && (STRIKE_VALUE[u.piece] > STRIKE_VALUE[m0.piece] || !guarded(w.boards[1], u.square, u.color)));
        const fled = hit.find((u) => w.moves[1].from === u.square && !w.moves[1].captured && (u.piece === 'q' || u.piece === 'r' || !guarded(w.boards[1], u.square, u.color)));
        const good = !best || seatScore(t, toMove) >= seatScore(best, toMove) - 30;
        if (fled && good && !lostWhereItStands(w.boards[1], m0.to)) {
          tryReads.push({ role: 'try', strike: { motif: 'tempo', seat: toMove, at: 0, sans: [m0.san, w.moves[1].san], path: t.moves.slice(0, 2), striker: { piece: m0.piece, square: m0.to, color: toMove },
            targets: [fled], behind: null, uncovered: null, wins: null, check: false, mateIn: null, blocks: [] }, fen: i.fen, tryFirst: t.moves[0], played: null, candidateWhy: why });
        }
      }
    }
    // BOTH DIRECTIONS ARE STAKES: a try that itself lands a shot winning
    // material (or mating) for the mover, good by the engine (within 30 of the
    // best), is said as the try's point — "Nd5 forks the queen and the rook".
    if (!best || seatScore(t, toMove) >= seatScore(best, toMove) - 30) {
      const own = strikesInLine(i.fen, t.moves, t.mate).find((x) => x.seat === toMove && x.at === 0 && MOTIFS_FIRST.includes(x.motif) && (x.motif === 'mate' || x.wins !== null));
      if (own && (!best || t.moves[0] !== best.moves[0])) tryReads.push({ role: 'try', strike: own, fen: i.fen, tryFirst: t.moves[0], played: null, candidateWhy: why });
    }
    // REAL STAKES: a refuted try is said only when it costs a pawn or more.
    if (best && seatScore(t, toMove) > seatScore(best, toMove) - TRY_STAKES_CP) continue;
    // The first shot within the move, the reply and the shot after it; the
    // next shot the same line lands is said beside it (…Ned5 Bc4, and later
    // Bxd5+ forks the king and the a8 rook).
    const strikes = strikesInLine(i.fen, t.moves, t.mate).filter((x) => x.seat !== toMove && (x.at >= 1 || x.motif === 'self-pin') && x.at <= MAX_AT + 2 && MOTIFS_FIRST.includes(x.motif));
    if (strikes.length === 0 || strikes[0].at > MAX_AT) continue;
    for (const s of strikes.slice(0, 2)) tryReads.push({ role: 'try', strike: s, fen: i.fen, tryFirst: t.moves[0], played: null, candidateWhy: why });
  }
  // A shot that punishes two or more tries is the board's threat, not any
  // one try's fault: said once, with how many tries run into it.
  // Keyed by the striking move alone: …Qxc4 that takes a bishop after some
  // tries and pins a knight after others is still one threat, said as what
  // it does after most of them.
  // A mate is the same threat when the same mating moves follow the try.
  const shotKey = (r: LineTactic): string | null => (r.strike.motif === 'greek-gift' ? null
    : r.strike.motif === 'mate' ? `mate:${r.strike.at}:${r.strike.path.slice(r.strike.at).join(',')}`
    : `${r.strike.at}:${r.strike.path[r.strike.at]}`);
  const groups = new Map<string, LineTactic[]>();
  for (const r of tryReads) { const k = shotKey(r); if (k) groups.set(k, [...(groups.get(k) ?? []), r]); }
  const said = new Set<string>();
  for (const r of tryReads) {
    const k = shotKey(r);
    const g = k ? groups.get(k)! : [r];
    if (new Set(g.map((x) => x.tryFirst)).size < 2) { out.push(r); continue; }
    if (said.has(k!)) continue;
    said.add(k!);
    // The reading most of the tries share (motif and targets), the first of it.
    const sig = (x: LineTactic): string => `${x.strike.motif}:${x.strike.targets.map((u) => u.square).join('-')}`;
    const tally = new Map<string, number>();
    for (const x of g) tally.set(sig(x), (tally.get(sig(x)) ?? 0) + 1);
    const [top, n] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    // No reading shared by two tries: each stays its own "if".
    if (n < 2) { out.push(...g); continue; }
    const lead = g.find((x) => sig(x) === top)!;
    const firsts = [...new Set(g.filter((x) => sig(x) === top).map((x) => x.tryFirst).filter((x): x is string => x !== null))];
    out.push({ role: 'standing', strike: lead.strike, fen: i.fen, tryFirst: null, played: null, count: firsts.length, tries: firsts, candidateWhy: null });
    // A try the same move punishes differently (it forks the queen there) keeps its own "if".
    out.push(...g.filter((x) => sig(x) !== top));
  }
  return out;
}

/** THE CAPTURE A GUARD MAKES WORK ("…Rxc3 works because the bishop controls
 *  c3"): the move takes a unit on a square the other side hits, and a unit of
 *  the mover guards that square, so no taker of theirs can take back without
 *  losing more: their king cannot take a guarded unit, and every other taker
 *  is worth more than the capturer. */
export interface GuardedCaptureRead { san: string; mover: Color; capturer: StrikeUnit; taken: StrikeUnit; guards: readonly StrikeUnit[]; deterred: readonly StrikeUnit[] }
export function guardedCapture(fenBefore: string, san: string): GuardedCaptureRead | null {
  let b: Chess;
  let m: Move;
  try { b = new Chess(fenBefore); m = b.move(san); } catch { return null; }
  if (!m.captured || m.captured === 'k' || STRIKE_VALUE[m.captured] >= STRIKE_VALUE[m.piece] || b.isCheckmate()) return null;
  const hitters = b.attackers(m.to, other(m.color)).map((sq) => unitAt(b, sq) as StrikeUnit);
  if (hitters.length === 0) return null;
  const guards = b.attackers(m.to, m.color).map((sq) => unitAt(b, sq) as StrikeUnit).filter((u) => u.piece !== 'k');
  if (guards.length === 0) return null;
  if (!hitters.every((h) => h.piece === 'k' || STRIKE_VALUE[h.piece] >= STRIKE_VALUE[m.piece])) return null;
  // REAL STAKES: the king is kept from taking back, or a taker would lose two
  // points or more.
  if (!hitters.some((h) => h.piece === 'k' || STRIKE_VALUE[h.piece] >= STRIKE_VALUE[m.piece] + 2)) return null;
  return { san: m.san, mover: m.color, capturer: { piece: m.piece, square: m.to, color: m.color }, taken: { piece: m.captured, square: m.to, color: other(m.color) }, guards, deterred: hitters };
}

/** WHAT A MOVE DOES TO THE TAKE-BACK TRICK (`takeBackDrops` seen from the
 *  other side): the move leaves a piece of the mover loose so that a pawn
 *  lever of theirs wins it through the take-back (`made`: …Qb6 and a4, …a6
 *  axb5 …axb5 Rxa8), or it guards a piece that trick used to win (`closed`:
 *  …Bd7 lets the queen guard the rook on a8). `guard`: the mover's unit that
 *  now guards the piece, for a closed trick. */
export type LeverDrop = DropRead & { lever: string };
/** A trick the move MADE, with what made it: `wasLoose` — the lost piece had
 *  no guard before the move either (6si_sctYAS0 ply 12: the c8 bishop already
 *  cut the rook on a8 off, so …b5 took no guard away, it gave the lever a
 *  target); `escapes` — the pawn the lever hits can step forward to a square
 *  the lever's side cannot take on (…b4 against a4), so the lever does not
 *  WIN the piece, it only wins it if they defend with the pawn. */
export type MadeDrop = LeverDrop & { wasLoose: boolean; escapes: boolean };
export interface DropShift { san: string; mover: Color; made: MadeDrop[]; closed: Array<LeverDrop & { guard: StrikeUnit | null }> }
/** The lever's target pawn, after the lever, can push to a square nothing of
 *  the lever's side hits. */
function targetPushesAway(fenAfterMove: string, d: LeverDrop): boolean {
  let b: Chess;
  try { b = new Chess(fenAfterMove); } catch { return false; }
  const lb = withTurn(b, d.mover);
  if (!lb) return false;
  let lever: Move;
  try { lever = lb.move(d.lever); } catch { return false; }
  const target = d.capture.match(/x([a-h][1-8])/)?.[1];
  if (!target || !lever) return false;
  const unit = lb.get(target as Square);
  if (!unit || unit.type !== 'p') return false;
  return lb.moves({ verbose: true }).some((x) => {
    if (x.from !== target || x.captured) return false;
    const a = new Chess(lb.fen());
    a.move(x);
    return a.attackers(x.to, d.mover).length === 0;
  });
}
function leverDrops(b: Chess, by: Color): LeverDrop[] {
  const t = withTurn(b, by);
  if (!t) return [];
  const out: LeverDrop[] = [];
  for (const m of t.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured) continue;
    for (const d of takeBackDrops(t.fen(), m.san)) out.push({ ...d, lever: m.san });
  }
  return out;
}
export function dropsShifted(fenBefore: string, san: string): DropShift | null {
  let b: Chess;
  let m: Move;
  try { b = new Chess(fenBefore); m = b.move(san); } catch { return null; }
  if (b.inCheck()) return null;
  const them = other(m.color);
  const sig = (d: DropRead): string => `${d.lost.square}${d.lost.piece}`;
  const before = leverDrops(new Chess(fenBefore), them);
  const after = leverDrops(b, them);
  const was = new Set(before.map(sig));
  const now = new Set(after.map(sig));
  const made = after.filter((d) => !was.has(sig(d)) && d.lost.square !== m.to)
    .map((d) => ({ ...d, wasLoose: !guarded(new Chess(fenBefore), d.lost.square as Square, them), escapes: targetPushesAway(b.fen(), d) }));
  const closed = before.filter((d) => !now.has(sig(d)) && b.get(d.lost.square)?.type === d.lost.piece && b.get(d.lost.square)?.color === m.color)
    .map((d) => {
      const g = b.attackers(d.lost.square, m.color).find((sq) => !new Chess(fenBefore).attackers(d.lost.square, m.color).includes(sq));
      return { ...d, guard: g ? unitAt(b, g) : null };
    });
  const one = <T extends DropRead>(xs: T[]): T[] => { const s = new Set<string>(); return xs.filter((d) => (s.has(sig(d)) ? false : (s.add(sig(d)), true))); };
  return made.length || closed.length ? { san: m.san, mover: m.color, made: one(made), closed: one(closed) } : null;
}

/** THE CHECK THAT ONLY LOOKS LIKE A FORK ("Bb5 does not hang a piece: …Qa5+
 *  is met by Nc3"): after the move, a check of theirs also hits a loose piece
 *  of the mover, and one reply both answers the check and leaves that piece
 *  guarded (or out of reach) — so the piece is not lost. */
export interface ForkAnswered { san: string; mover: Color; check: string; piece: StrikeUnit; reply: string; blocks: boolean }
export function forkAnswered(fenBefore: string, san: string): ForkAnswered | null {
  let b: Chess;
  let m: Move;
  try { b = new Chess(fenBefore); m = b.move(san); } catch { return null; }
  if (b.inCheck()) return null;
  for (const c of b.moves({ verbose: true })) {
    const b1 = new Chess(b.fen());
    b1.move(c);
    if (!b1.inCheck()) continue;
    const hit = attackedBy(b1, c.to).map((sq) => unitAt(b1, sq) as StrikeUnit)
      .filter((u) => u.color === m.color && u.piece !== 'k' && u.piece !== 'p' && !guarded(b1, u.square, m.color));
    if (hit.length === 0) continue;
    // The checker must not simply be taken (that is no fork at all).
    if (guarded(b1, c.to, m.color)) continue;
    const p = hit.sort((x, y) => STRIKE_VALUE[y.piece] - STRIKE_VALUE[x.piece])[0];
    for (const r of b1.moves({ verbose: true })) {
      if (r.piece === 'k') continue;
      const b2 = new Chess(b1.fen());
      b2.move(r);
      const at = r.from === p.square ? r.to : p.square;
      if (b2.attackers(at, other(m.color)).length === 0 || guarded(b2, at, m.color)) {
        return { san: m.san, mover: m.color, check: c.san, piece: p, reply: r.san, blocks: true };
      }
    }
  }
  return null;
}

/** THE SHOT A MOVE STOPS ("h3 stops …Bg4, which would pin the knight",
 *  "…Ng6 stops Bxh7", "Qe1 takes the sting out of …exd4"): a move of theirs
 *  the engine reads first on the board where the mover passes (`passLines`)
 *  that lands a shot — a pin, a fork, or a capture that wins (an unguarded
 *  unit, or one worth more than the capturer) — and that after the move is
 *  gone: illegal, losing its piece where it lands, or its target now guarded
 *  or moved. Pure: chess.js on the two boards. */
export type ShotKind = 'pin' | 'fork' | 'takes';
export type StopHow = 'gone' | 'covered' | 'guarded' | 'moved';
export interface ShotStopped { san: string; mover: Color; shot: string; kind: ShotKind; targets: readonly StrikeUnit[]; behind: StrikeUnit | null; how: StopHow; by: StrikeUnit | null }
function shotOf(b: Chess, y: Move): { kind: ShotKind; targets: StrikeUnit[]; behind: StrikeUnit | null } | null {
  const after = new Chess(b.fen());
  after.move(y);
  const me = y.color;
  if ('brq'.includes(y.piece)) {
    const pin = pinsBy(after, y.to as Square)[0];
    if (pin && !lostWhereItStands(after, y.to as Square)) return { kind: 'pin', targets: [pin.pinned], behind: pin.behind };
  }
  if (y.captured && y.captured !== 'k') {
    const u: StrikeUnit = { piece: y.captured, square: y.to as Square, color: other(me) };
    if (!guarded(after, y.to as Square, other(me)) || STRIKE_VALUE[y.captured] > STRIKE_VALUE[y.piece]) return { kind: 'takes', targets: [u], behind: null };
  }
  if (!lostWhereItStands(after, y.to as Square)) {
    const hit = attackedBy(after, y.to as Square).map((sq) => unitAt(after, sq) as StrikeUnit)
      .filter((u) => u.color !== me && (u.piece === 'k' || STRIKE_VALUE[u.piece] > STRIKE_VALUE[y.piece] || (u.piece !== 'p' && !guarded(after, u.square, u.color))));
    if (hit.length >= 2 && hit.some((u) => u.piece !== 'k')) return { kind: 'fork', targets: hit, behind: null };
  }
  return null;
}
export function shotsStopped(fenBefore: string, san: string, passLines: readonly EngineLine[], ownLines: readonly EngineLine[] = []): ShotStopped[] {
  let b: Chess;
  let m: Move;
  try { b = new Chess(fenBefore); m = b.move(san); } catch { return []; }
  const them = other(m.color);
  const pass = withTurn(new Chess(fenBefore), them);
  if (!pass || b.isGameOver()) return [];
  const out: ShotStopped[] = [];
  const seen = new Set<string>();
  // REAL STAKES: the shot is a threat only when passing would cost the mover
  // a pawn or more against the board's own best line.
  const top = passLines[0];
  if (!top) return [];
  // A fork stopped needs passing to cost STOP_STAKES_CP; a pin to the king or
  // queen is its own stake (the pinned piece is tied down).
  const passCosts = !ownLines[0] || seatScore(top, them) - seatScore(ownLines[0], them) >= STOP_STAKES_CP;
  for (const l of passLines.slice(0, 1)) {
    const u = l.moves[0];
    if (!u || seen.has(u)) continue;
    seen.add(u);
    let y: Move;
    try { y = new Chess(pass.fen()).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { continue; }
    const shot = shotOf(pass, y);
    // A plain capture the move guards against is the guard's own read
    // (`moveIntent`): only a pin or a fork stopped is this one.
    if (!shot || shot.kind === 'takes') continue;
    // REAL STAKES: a pin to the king or the queen is its own stake (the
    // pinned piece is tied down); a fork, their line from the pass board has
    // to win two points or mate.
    if (shot.kind === 'pin' && !(shot.behind && (shot.behind.piece === 'k' || shot.behind.piece === 'q'))) continue;
    if (shot.kind === 'fork') {
      if (!passCosts) continue;
      const wl = walk(pass.fen(), l.moves);
      const gainThem = wl ? balance(wl.boards[Math.min(wl.boards.length - 1, 5)], them) - balance(wl.boards[0], them) : 0;
      if (!(l.mate !== null && l.mate !== undefined && (l.mate > 0) === (them === 'w')) && gainThem < 2) continue;
    }
    // The same move on the board after the mover's move.
    let y2: Move | null = null;
    try { y2 = new Chess(b.fen()).move({ from: y.from, to: y.to, promotion: y.promotion }); } catch { y2 = null; }
    let how: StopHow | null = null;
    let by: StrikeUnit | null = null;
    const movedTarget = shot.targets.find((t) => t.piece !== 'k' && b.get(t.square)?.type !== t.piece);
    if (!y2) how = 'gone';
    else if (movedTarget) how = 'moved';
    else {
      const again = shotOf(b, y2);
      if (again && again.kind === shot.kind) continue;
      const a = new Chess(b.fen()); a.move(y2);
      if (lostWhereItStands(a, y2.to as Square)) {
        how = 'covered';
        const hitters = a.attackers(y2.to as Square, m.color).map((sq) => unitAt(a, sq) as StrikeUnit);
        by = hitters.find((h) => h.square === m.to) ?? hitters.sort((p, q) => STRIKE_VALUE[p.piece] - STRIKE_VALUE[q.piece])[0] ?? null;
      } else continue;
    }
    if (!how || how === 'moved') continue;
    // The move itself does the stopping: its piece covers, guards or blocks.
    if (((how as string) === 'covered' || (how as string) === 'guarded') && by && by.square !== m.to) continue;
    out.push({ san: m.san, mover: m.color, shot: y.san, kind: shot.kind, targets: shot.targets, behind: shot.behind, how, by });
  }
  return out;
}
