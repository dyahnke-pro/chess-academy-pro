// guardRemoval — REMOVE THE GUARD, read from either seat (David 2026-10-13:
// "Make sure the coach can also identify when a removal of guard can work for
// the user as well. All computers MUST work both ways.").
//
// A piece held by ONE defender falls the moment that defender is gone. Two
// ways to make it go, both computed here:
//   • CAPTURE the guard (the tactic detector's `removal_of_guard`);
//   • CHASE it — attack the guard with a cheaper piece (or attack an
//     undefended guard), so it must move and leave its post. Game A of the loop
//     audit (nHdi6Qpx, 17…Qf5): the bishop on d3 was held by the queen alone,
//     Rc5 hit the queen, and the bishop fell — and no computer named it, so the
//     mistake reached the record unnamed.
//
// DUAL-USE, like `pinPressure`: with `holder` the student it is the chance
// ("their bishop on d3 has one guard, and it can be chased"); with `holder`
// the opponent it is the threat the student walked into. One computer, one
// answer, read from either seat.
//
// HONEST BY CONSTRUCTION: a removal is claimed only when, after the removing
// move, EVERY legal reply still leaves the target winnable (legal SEE) — a
// target that can step away, a guard that can retreat to another square still
// guarding it, or a reply with a bigger threat makes it silent. The removing
// move itself must not just lose the piece that makes it. PURE: chess.js + SEE.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor, pressureCount } from './positionReadingService';
import { CAPTURE_VALUE as VALUE } from './pieceValues';
import { withMover } from '../utils/sideToMove';

type GuardRemovalKind = 'capture' | 'chase';

export interface GuardRemovalMove {
  san: string;
  from: Square;
  to: Square;
  kind: GuardRemovalKind;
}

export interface GuardRemoval {
  /** The side that removes the guard (and is to move). */
  side: Color;
  /** The piece that falls, and its only defender. */
  target: Square;
  targetPiece: PieceSymbol;
  guard: Square;
  guardPiece: PieceSymbol;
  /** Every move that removes the guard and wins the target, captures first. */
  moves: GuardRemovalMove[];
}

/** The principle, in the coach's words (rotated by the caller). */
export const GUARD_REMOVAL_PRINCIPLE = [
  'A piece with one guard is only as safe as that guard — take it or chase it, and what it guarded falls.',
  'Removing the guard: when one piece holds another, attack the holder.',
] as const;

/** …and said against the student (rotated by the caller). */
export const GUARD_REMOVAL_WARNING = [
  'A piece with a single guard is a target — if they can chase the guard, give it a second defender or move it.',
  'Count your guards: a piece held by one defender falls the moment that defender is chased away.',
] as const;


/** Material of `me` minus material of the other side. */
function balance(c: Chess, me: Color): number {
  let n = 0;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type === 'k') continue;
    n += p.color === me ? VALUE[p.type] : -VALUE[p.type];
  }
  return n;
}

/** A "piece" in the net: a minor for a pawn is +2. */
const LOSES_A_PIECE = 2;

/** After `m`, does EVERY legal reply lose them a piece — counting what `m`
 *  already took? A guard that runs must leave its target to fall; a guard that
 *  stands must itself fall (the chase hits it); a target that runs must leave
 *  the guard to fall, or have paid for it already (the capture form). Any reply
 *  that saves both — a retreat still guarding, a new defender, a check — and
 *  the removal is not claimed. */
function everyReplyLosesAPiece(fen: string, m: Move, target: Square, guard: Square, me: Color): boolean {
  const start = balance(new Chess(fen), me);
  const after = new Chess(fen);
  try { after.move(m.san); } catch { return false; }
  if (after.isGameOver()) return false;
  const replies = after.moves({ verbose: true });
  if (replies.length === 0) return false;
  const guardNow: Square | null = m.to === guard ? null : guard;
  for (const r of replies) {
    const b = new Chess(after.fen());
    try { b.move(r.san); } catch { return false; }
    if (b.inCheck()) return false;                                  // a check answers first — not proven
    const theirs = (sq: Square | null): boolean => { const p = sq ? b.get(sq) : null; return !!p && p.color !== me; };
    const gain = (sq: Square | null): number => (sq && theirs(sq) ? Math.max(0, legalSeeGainFor(b.fen(), sq, me)) : 0);
    const net = balance(b, me) - start;
    // The guard ran: the removal is proven only if what it held now falls.
    if (guardNow && r.from === guardNow) {
      if (!theirs(target) || net + gain(target) < LOSES_A_PIECE) return false;
      continue;
    }
    if (net + Math.max(gain(target), gain(guardNow)) < LOSES_A_PIECE) return false;
  }
  return true;
}

/**
 * Every guard `holder` can remove to win a piece; [] when none. Defaults to
 * the side to move; a non-moving holder is read with a null move (the threat
 * view, as `findPinPressure` does).
 */
export function findGuardRemovals(fen: string, holder?: Color): GuardRemoval[] {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return []; }
  if (holder && chess.turn() !== holder) {
    const f = withMover(fen, holder);
    if (!f) return [];
    try { chess = new Chess(f); } catch { return []; }
    if (chess.inCheck()) return [];
    fen = chess.fen();
  }
  if (chess.inCheck()) return [];
  const me = chess.turn();
  const them: Color = me === 'w' ? 'b' : 'w';
  const out: GuardRemoval[] = [];
  const mine = chess.moves({ verbose: true });
  for (const row of chess.board()) {
    for (const t of row) {
      if (!t || t.color !== them || t.type === 'k' || VALUE[t.type] < 3) continue;
      const target = t.square;
      // We bear on it, and exactly one piece of theirs (not the king) guards it.
      if (chess.attackers(target, me).length === 0) continue;
      const guards = chess.attackers(target, them);
      if (guards.length !== 1) continue;
      const guard = guards[0];
      const g = chess.get(guard);
      if (!g || g.type === 'k') continue;
      // Already winnable as it stands — that is a hanging piece, not a removal.
      if (legalSeeGainFor(fen, target, me) >= VALUE[t.type]) continue;
      const moves: GuardRemovalMove[] = [];
      for (const m of mine) {
        if (m.to === target) continue;                                   // taking the target is not removing its guard
        let kind: GuardRemovalKind | null = null;
        if (m.to === guard) kind = 'capture';
        else {
          const a = new Chess(fen);
          try { a.move(m.san); } catch { continue; }
          const hitsGuard = a.attackers(guard, me).includes(m.to);
          if (!hitsGuard) continue;
          // A chase forces the guard away only when standing still costs it:
          // a cheaper attacker, or no defender of the guard.
          const guardDefended = a.attackers(guard, them).length > 0;
          if (VALUE[m.piece] >= VALUE[g.type] && guardDefended) continue;
          // The chaser is not just lost where it lands.
          if (legalSeeGainFor(a.fen(), m.to, them) >= VALUE[m.piece] && VALUE[m.piece] >= 3) continue;
          kind = 'chase';
        }
        if (kind === 'capture') {
          // Taking a guard that is recaptured must not cost more than it wins.
          const net = legalSeeGainFor(fen, guard, me);
          if (net < 0) continue;
        }
        if (!everyReplyLosesAPiece(fen, m, target, guard, me)) continue;
        moves.push({ san: m.san, from: m.from, to: m.to, kind });
      }
      if (moves.length === 0) continue;
      moves.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'capture' ? -1 : 1));
      out.push({ side: me, target, targetPiece: t.type, guard, guardPiece: g.type, moves });
    }
  }
  return out;
}

/** Whether a played move removes a guard on this board — by COORDINATES. */
export function isGuardRemovalMove(fen: string, from: string, to: string): boolean {
  return findGuardRemovals(fen).some((r) => r.moves.some((m) => m.from === from && m.to === to));
}

// ── THE GUARD REMOVED BY THE MOVE PLAYED, and the guard capture on offer ──
// The same claim read at the move (dedupe 2026-12-09: three lesson copies —
// situationLesson 'guard-off', boardIdeaLessons 'removes-defender' and
// 'dislodge-guard' — now read here; the lessons only word it).

const UNIT_VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const otherSide = (c: Color): Color => (c === 'w' ? 'b' : 'w');
function unitsOf(c: Chess, col: Color): Array<{ square: Square; piece: PieceSymbol }> {
  const out: Array<{ square: Square; piece: PieceSymbol }> = [];
  for (const row of c.board()) for (const p of row) if (p && p.color === col) out.push({ square: p.square, piece: p.type });
  return out;
}
/** Units of `by` bearing on `sq`, batteries counted (the one count). */
function bearers(c: Chess, sq: Square, by: Color): Array<{ square: Square; piece: PieceSymbol }> {
  const pc = pressureCount(c.fen(), sq, { layered: true });
  if (!pc) return [];
  return (by === pc.color ? pc.defenderSquares : pc.attackerSquares).map((s) => ({ square: s, piece: c.get(s)!.type }));
}

/** The move played CAPTURES a guard (not a pawn) of a unit the mover already
 *  hit, the unit safe before, and after their cheapest recapture (when the
 *  recapturer does not take over the guard) the unit is lost by the exchange. */
export function guardTakenBy(fenBefore: string, san: string): { owner: Color; guard: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; recapture: string | null } | null {
  const before = new Chess(fenBefore);
  let m: Move;
  try { m = before.move(san); } catch { return null; }
  if (!m || !m.captured || m.captured === 'p') return null;
  const owner = m.color; const foe = otherSide(owner);
  const b0 = new Chess(fenBefore);
  for (const y of unitsOf(b0, foe)) {
    if (y.piece === 'k' || y.square === m.to) continue;
    if (!b0.attackers(y.square, foe).includes(m.to as Square)) continue;
    if (!b0.attackers(y.square, owner).length) continue;
    if (legalSeeGainFor(fenBefore, y.square, owner) > 0) continue;
    const after = new Chess(before.fen());
    const recs = after.moves({ verbose: true }).filter((r) => r.to === m.to && r.captured);
    let rec: string | null = null; let board = after;
    if (recs.length) {
      const r = recs.sort((x, z) => UNIT_VAL[x.piece] - UNIT_VAL[z.piece])[0];
      const d = new Chess(after.fen()); d.move(r.san); rec = r.san; board = d;
      if (board.attackers(y.square, foe).includes(r.to as Square)) continue;
    }
    if (legalSeeGainFor(board.fen(), y.square, owner) <= 0) continue;
    return { owner, guard: { square: m.to as Square, piece: m.captured }, target: { square: y.square, piece: y.piece }, recapture: rec };
  }
  return null;
}

/** The move played CHASES the lone guard (the king included, by check) of an
 *  enemy piece the mover already hits and cannot yet win, and every legal
 *  reply leaves that piece lost by two or more. */
export function guardChasedBy(fenBefore: string, san: string): { owner: Color; guard: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; take: string } | null {
  const c = new Chess(fenBefore);
  let m: Move;
  try { m = c.move(san); } catch { return null; }
  if (!m) return null;
  const owner = m.color; const foe = otherSide(owner);
  const b0 = new Chess(fenBefore);
  for (const y of unitsOf(b0, foe)) {
    if (y.piece === 'k' || y.piece === 'p') continue;
    const guards = b0.attackers(y.square, foe);
    if (guards.length !== 1 || !b0.attackers(y.square, owner).length) continue;
    if (legalSeeGainFor(fenBefore, y.square, owner) > 0) continue;
    const g = guards[0];
    if (!c.attackers(g, owner).includes(m.to as Square)) continue;
    const replies = c.moves({ verbose: true });
    if (!replies.length) continue;
    let all = true; let take = '';
    for (const r of replies) {
      const d = new Chess(c.fen()); d.move(r.san);
      const at = d.get(y.square);
      if (!at || at.color !== foe || legalSeeGainFor(d.fen(), y.square, owner) < 2) { all = false; break; }
      if (!take) { const t = d.moves({ verbose: true }).filter((x) => x.to === y.square).sort((a, z) => UNIT_VAL[a.piece] - UNIT_VAL[z.piece])[0]; if (t) take = t.san; }
    }
    if (!all || !take) continue;
    return { owner, guard: { square: g, piece: b0.get(g)!.type }, target: { square: y.square, piece: y.piece }, take };
  }
  return null;
}

/** THE GUARD CAPTURE ON OFFER (side to move on `fen`, other than `played`): a
 *  capture of a guard (not a pawn) of a unit the mover hits, after which (and
 *  their cheapest recapture) the unit is outnumbered by more than before and
 *  is won by the exchange. */
export interface GuardCapture { owner: Color; take: string; from: Square; guard: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; retake: string | null; next: string; nextFrom: Square; attackers: number; defenders: number; gainPawns: number }
export function guardCaptureOn(fen: string, played: { from: string; to: string } | null): GuardCapture | null {
  const pre = new Chess(fen);
  const mover = pre.turn(); const foe = otherSide(mover);
  for (const x of pre.moves({ verbose: true })) {
    if (!x.captured || x.captured === 'p' || x.piece === 'k') continue;
    if (played && x.from === played.from && x.to === played.to) continue;
    const guard = { square: x.to as Square, piece: x.captured };
    for (const t of unitsOf(pre, foe)) {
      if (t.piece === 'k' || t.square === x.to) continue;
      if (!pre.attackers(t.square, foe).includes(x.to as Square)) continue;
      const a0 = bearers(pre, t.square, mover).filter((u) => u.piece !== 'k').length;
      const d0 = bearers(pre, t.square, foe).length;
      if (a0 === 0) continue;
      const b = new Chess(fen); b.move(x.san);
      const re = b.moves({ verbose: true }).filter((r) => r.to === x.to && r.captured).sort((p, q) => UNIT_VAL[p.piece] - UNIT_VAL[q.piece])[0];
      if (re) b.move(re.san);
      else { const ps = withMover(b.fen(), mover); if (!ps) continue; b.load(ps); }
      if (b.turn() !== mover) continue;
      const a1 = bearers(b, t.square, mover).filter((u) => u.piece !== 'k');
      const d1 = bearers(b, t.square, foe);
      if (a1.length <= d1.length || a1.length - d1.length <= a0 - d0) continue;
      if (legalSeeGainFor(b.fen(), t.square, mover) <= 0) continue;
      const nx = b.moves({ verbose: true }).filter((r) => r.to === t.square && r.captured).sort((p, q) => UNIT_VAL[p.piece] - UNIT_VAL[q.piece])[0];
      if (!nx) continue;
      return { owner: mover, take: x.san, from: x.from as Square, guard, target: t, retake: re ? re.san : null, next: nx.san, nextFrom: nx.from as Square, attackers: a1.length, defenders: d1.length, gainPawns: (re ? 0 : UNIT_VAL[x.captured]) + legalSeeGainFor(b.fen(), t.square, mover) };
    }
  }
  return null;
}
