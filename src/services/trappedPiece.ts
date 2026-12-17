// trappedPiece — IS THIS PIECE TRAPPED? One computer for the question every
// "a pawn hits a piece" and "trapped" reading asks (contract 2026-10-10: b4
// trapped the knight on a5 — no safe square — and every surface said only
// "kicks their knight off a5, gaining time"). A leaf: chess.js and the legal
// static exchange, nothing that imports the coach.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainOn, signedLegalSeeFor, legalSeeGainFor } from './positionReadingService';
import { MATERIAL_VALUE } from './pieceValues';
import { sideToMoveAs } from './threatOut';
import { liteMoves, makeLite, undoLite } from './liteMoves';

const VAL = MATERIAL_VALUE;

/** After the owner's move, can the opponent still win the piece on `sq`? */
function stillWinnable(afterOppToMove: Chess, sq: string, side: Color, val: number): boolean {
  const cell = afterOppToMove.get(sq as Square);
  if (!cell || cell.color !== side) return false;
  const caps = liteMoves(afterOppToMove).filter((m) => m.to === sq && m.captured);
  if (caps.length === 0) return false;
  if (caps.some((m) => (VAL[afterOppToMove.get(m.from)?.type ?? 'k'] ?? 99) < val)) return true;
  return afterOppToMove.attackers(sq as Square, side).length === 0;
}

/**
 * The piece on `sq` is TRAPPED: attacked so that staying loses it, every move
 * of its own loses it, and no other move of its side saves it (capturing the
 * attacker, blocking, adding a guard). Board fact, read on `fen` whoever is to
 * move — the owner is handed the move to look for a way out. Null when it is
 * not trapped (or nothing stands there).
 */
export function trappedAt(fen: string, sq: string): { attackerSquare: string } | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const piece = chess.get(sq as Square);
  if (!piece || piece.type === 'k' || piece.type === 'p') return null;
  const side = piece.color;
  const enemy: Color = side === 'w' ? 'b' : 'w';
  const val = VAL[piece.type];
  const attackers = chess.attackers(sq as Square, enemy);
  if (attackers.length === 0) return null;
  const cheapAtk = attackers.find((a) => (VAL[chess.get(a)?.type ?? 'k'] ?? 99) < val);
  const defended = chess.attackers(sq as Square, side).length > 0;
  if (!cheapAtk && defended) return null;
  // The owner is handed the move by the one null-move rule (threatOut).
  const ownerFen = sideToMoveAs(chess.fen(), side);
  if (!ownerFen) return null;
  const probe = new Chess(ownerFen);
  if (probe.inCheck()) return null;
  // Every move played and taken back on the one board, without its notation
  // (`liteMoves`): the board after is the board `move()` leaves.
  const all = liteMoves(probe);
  for (const m of all) {
    if (m.from !== sq) continue;
    makeLite(probe, m);
    let escapes: boolean;
    if (m.captured) {
      escapes = legalSeeGainOn(probe, m.to) - (VAL[m.captured] ?? 0) < 1;
    } else {
      const atk = probe.attackers(m.to, enemy);
      const cheaper = atk.some((a) => (VAL[probe.get(a)?.type ?? 'k'] ?? 99) < val);
      escapes = atk.length === 0 || (!cheaper && probe.attackers(m.to, side).length > 0);
    }
    undoLite(probe);
    if (escapes) return null;
  }
  for (const m of all) {
    if (m.from === sq) continue;
    makeLite(probe, m);
    // A RESCUE THAT COSTS MORE THAN THE PIECE IS NO RESCUE (speedrun
    // _4xbS0Crtic, …g4 against Bf3: "kicks their bishop off f3, gaining time" —
    // Qxf7+ stops the capture for one move and throws the queen away).
    const tooDear = legalSeeGainOn(probe, m.to) - (m.captured ? VAL[m.captured] ?? 0 : 0) >= val;
    const rescues = !tooDear && !stillWinnable(probe, sq, side, val);
    undoLite(probe);
    if (rescues) return null;
  }
  return { attackerSquare: cheapAtk ?? attackers[0] };
}

/**
 * THE PIECE A PAWN MOVE HITS — and whether it is a kick (it has a safe square
 * to go to) or a trap (it has none). `fenAfter` is the board after the pawn
 * move. The most valuable minor or heavy piece the pawn now attacks.
 */
export function pawnHit(fenAfter: string, mv: { piece: string; to: string; color: Color; captured?: string }): { square: string; type: string; trapped: boolean } | null {
  if (mv.piece !== 'p') return null;
  let after: Chess;
  try { after = new Chess(fenAfter); } catch { return null; }
  // A PAWN THEY CAN SIMPLY TAKE KICKS NOTHING (task 172: "d6 kicks their
  // knight off e7, gaining time" with …cxd6 next; "cxb7 kicks their rook off
  // a8" with …Bxb7 next). When taking the pawn costs them nothing (the signed
  // legal count is not negative), the answer to the hit is the capture — unless
  // a pawn of the mover's takes back onto the same square, which hits the same
  // pieces again.
  // TAKEN EN PASSANT (3nyxVHwDCTY#239: …f5 "hits" the bishop on e4, but exf6
  // e.p. takes the hitter away): the pawn is simply taken, from behind.
  if (after.turn() !== mv.color && after.moves({ verbose: true }).some((m) => m.flags.includes('e'))) return null;
  if (after.turn() !== mv.color) {
    const takes = after.moves({ verbose: true }).filter((m) => m.to === mv.to && !!m.captured);
    if (takes.length > 0 && signedLegalSeeFor(fenAfter, mv.to as Square, after.turn()) >= 0) {
      takes.sort((a, b) => VAL[a.piece] - VAL[b.piece]);
      const taken = new Chess(fenAfter);
      taken.move(takes[0].san);
      if (!taken.moves({ verbose: true }).some((m) => m.to === mv.to && m.piece === 'p' && !!m.captured)) return null;
    }
  }
  const dir = mv.color === 'w' ? 1 : -1;
  const f = mv.to.charCodeAt(0);
  const r = Number(mv.to[1]) + dir;
  let hit: { square: string; type: string } | null = null;
  for (const df of [-1, 1]) {
    const file = String.fromCharCode(f + df);
    if (file < 'a' || file > 'h' || r < 1 || r > 8) continue;
    const square = `${file}${r}`;
    const c = after.get(square as Square);
    if (!c || c.color === mv.color || !['n', 'b', 'r', 'q'].includes(c.type)) continue;
    if (!hit || VAL[c.type] > VAL[hit.type]) hit = { square, type: c.type };
  }
  return hit ? { ...hit, trapped: !!trappedAt(fenAfter, hit.square) } : null;
}

/** Does the engine's line take the piece standing on `square`, following it
 *  wherever it runs? "Trapped — coming off the board" is an OUTCOME, so it is
 *  what the line does (WO-OUTCOME-01), never a mobility count alone. */
export function lineTakesPiece(fen: string, square: string, lineUci: readonly string[]): boolean {
  let c: Chess;
  try { c = new Chess(fen); } catch { return false; }
  const owner = c.get(square as Square)?.color;
  if (!owner) return false;
  let sq = square;
  for (const u of lineUci) {
    let mv;
    try { mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
    if (!mv) return false;
    if (mv.color === owner && mv.from === sq) sq = mv.to;
    else if (mv.color !== owner && mv.to === sq && mv.captured) return true;
  }
  return false;
}

/**
 * STRANDED — a knight or bishop deep in the other camp (on the other side's
 * first three ranks: an outpost on the fifth rank is a post, not a stranding)
 * with legal moves, every one of which loses it,
 * while it is not yet lost where it stands (Danya, the positional rook lift
 * #2: "White's bishop on h6 is stranded — every move loses it"). Not trapped
 * yet — nothing cheaper hits it — but one attack away: the squares it could
 * go to are the proof. Read on `fen` whoever is to move (the owner is handed
 * the move). Null otherwise.
 */
export function strandedAt(fen: string, sq: string): { squares: string[] } | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const piece = chess.get(sq as Square);
  if (!piece || (piece.type !== 'n' && piece.type !== 'b')) return null;
  const side = piece.color;
  const enemy: Color = side === 'w' ? 'b' : 'w';
  const rank = Number(sq[1]);
  if (side === 'w' ? rank < 6 : rank > 3) return null;
  const val = VAL[piece.type];
  // Lost where it stands is trapped (`trappedAt`) or hanging, not stranded.
  const atk = chess.attackers(sq as Square, enemy);
  if (atk.some((a) => (VAL[chess.get(a)?.type ?? 'k'] ?? 99) < val)) return null;
  if (atk.length > 0 && chess.attackers(sq as Square, side).length === 0) return null;
  const ownerFen = sideToMoveAs(chess.fen(), side);
  if (!ownerFen) return null;
  const probe = new Chess(ownerFen);
  if (probe.inCheck()) return null;
  const moves = liteMoves(probe, { square: sq as Square });
  if (moves.length === 0) return null;
  for (const m of moves) {
    makeLite(probe, m);
    let safe: boolean;
    if (m.captured) {
      safe = legalSeeGainOn(probe, m.to) - (VAL[m.captured] ?? 0) < 1;
    } else {
      const hit = probe.attackers(m.to, enemy);
      const cheaper = hit.some((a) => (VAL[probe.get(a)?.type ?? 'k'] ?? 99) < val);
      safe = hit.length === 0 || (!cheaper && probe.attackers(m.to, side).length > 0);
    }
    undoLite(probe);
    if (safe) return null;
  }
  return { squares: [...new Set(moves.map((m) => m.to))].sort() };
}

/**
 * THE SAFE SQUARES OF A PIECE — the one count every "almost trapped", "boxed
 * in" and "short of squares" reading asks (dedupe 2026-12-09: tryLines,
 * boxedPiece and situationLesson each had their own). The squares the unit on
 * `sq` can go to without being lost there by the exchange count, its owner
 * handed the move (the one null-move rule). `quiet`: captures are not counted
 * as squares to go to. `unattacked`: a square the other side hits at all is
 * not counted (a trade there is no square of its own — boxedPiece). Empty when nothing stands there; NULL when the owner
 * cannot be handed the move (the other king in check): unknown, never "no square" — a queen hit while the
 * other side is in check is not trapped (gate r7, QVw89_6fh2Y#153: "your queen on b3 has no way out").
 */
export function safeSquaresOf(fen: string, sq: string, opts: { quiet?: boolean; unattacked?: boolean } = {}): Square[] | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return []; }
  const piece = b.get(sq as Square);
  if (!piece) return [];
  const side = piece.color;
  const enemy: Color = side === 'w' ? 'b' : 'w';
  const ownerFen = b.turn() === side ? b.fen() : sideToMoveAs(b.fen(), side);
  if (!ownerFen) return null;
  const probe = new Chess(ownerFen);
  const out: Square[] = [];
  for (const m of probe.moves({ square: sq as Square, verbose: true })) {
    if (opts.quiet && m.captured) continue;
    const c = new Chess(ownerFen); c.move(m.san);
    // A capture is a way out when what it takes pays for what the exchange
    // count then loses there (v6b F0: Bxd7+ trades the trapped bishop for a
    // knight — the bishop is not lost). Same rule as `strandedAt`.
    const lost = legalSeeGainFor(c.fen(), m.to as Square, enemy) - (m.captured ? VAL[m.captured] ?? 0 : 0);
    if (opts.unattacked ? !c.isAttacked(m.to as Square, enemy) : lost <= 0) out.push(m.to as Square);
  }
  return [...new Set(out)];
}
