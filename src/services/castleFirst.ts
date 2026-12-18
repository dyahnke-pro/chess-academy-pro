// CASTLE FIRST (his "castle first to avoid annoying checks on b4"): the side
// to move can castle now, and the other side has safe checks against the king
// where it stands (a check whose piece the legal exchange does not win) that
// castling takes away. Castling now removes them; any other move leaves them
// on the board. Pure (chess.js and the legal exchange read). Data only;
// `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';
import { seatCp } from './winChance';

export interface CastleFirst {
  side: Color;
  /** The castling move ('O-O' or 'O-O-O'). */
  castle: string;
  /** Their safe checks now that castling takes away. */
  checks: string[];
}

/** The other side's checks on `fen` (as if `checker` were to move) whose
 *  checking piece the defender's legal exchange does not win. */
function safeChecks(fen: string, checker: Color): Array<{ san: string; to: string }> {
  const asIf = asIfToMove(fen, checker);
  if (!asIf) return [];
  let c: Chess;
  try { c = new Chess(asIf); } catch { return []; }
  const defender: Color = checker === 'w' ? 'b' : 'w';
  const out: Array<{ san: string; to: string }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (!m.san.includes('+')) continue;
    const after = new Chess(asIf);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, defender) > 0) continue;
    out.push({ san: m.san, to: m.to });
  }
  return out;
}

export function castleFirst(fen: string): CastleFirst | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const castles = c.moves().filter((m) => m === 'O-O' || m === 'O-O-O');
  if (castles.length === 0) return null;
  const now = safeChecks(fen, them);
  if (now.length === 0) return null;
  for (const castle of castles) {
    const after = new Chess(fen);
    after.move(castle);
    const later = new Set(safeChecks(after.fen(), them).map((x) => x.to));
    const gone = now.filter((x) => !later.has(x.to));
    if (gone.length > 0) return { side, castle, checks: gone.map((x) => x.san) };
  }
  return null;
}

/** THE KING TUCKED AWAY (his "…Kb8 was needed at some point after castling
 *  long"): the side to move has castled long (king on c1 / c8), the king step
 *  to b1 / b8 is legal, and it takes something away from the other side: safe
 *  checks against the king on c1 / c8, or a capture that wins material on the
 *  rook's-pawn side (a2/b2, a7/b7) that the king then guards. */
export interface KingTuck { side: Color; step: string; checks: string[]; guards: string[] }

/** The squares (of `side`'s units) where the other side's capture wins material. */
function winnableAt(fen: string, side: Color, squares: readonly string[]): string[] {
  const them: Color = side === 'w' ? 'b' : 'w';
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  return squares.filter((s) => {
    const p = c.get(s as Parameters<Chess['get']>[0]);
    return !!p && p.color === side && legalSeeGainFor(fen, s as Parameters<Chess['get']>[0], them) > 0;
  });
}

export function kingTuck(fen: string): KingTuck | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const from = side === 'w' ? 'c1' : 'c8';
  const to = side === 'w' ? 'b1' : 'b8';
  const k = c.get(from);
  if (!k || k.type !== 'k' || k.color !== side) return null;
  const step = c.moves({ verbose: true }).find((m) => m.from === from && m.to === to);
  if (!step) return null;
  const after = new Chess(fen);
  after.move(step.san);
  const now = safeChecks(fen, them);
  const later = new Set(safeChecks(after.fen(), them).map((x) => x.san));
  const checks = now.filter((x) => !later.has(x.san)).map((x) => x.san);
  const wing = side === 'w' ? ['a2', 'b2'] : ['a7', 'b7'];
  const loose = winnableAt(fen, side, wing);
  const stillLoose = new Set(winnableAt(after.fen(), side, wing));
  const guards = loose.filter((s) => !stillLoose.has(s));
  if (checks.length === 0 && guards.length === 0) return null;
  return { side, step: step.san, checks, guards };
}

/** THE KING STILL IN THE MIDDLE, A TARGET (his "look for something concrete
 *  since White's king is uncastled", "…Qe7+ targets the uncastled king"): the
 *  side to move faces a king on its home square (e1 / e8) and has safe checks
 *  against it. Past move eight: early on every king is at home. */
export interface KingTarget { side: Color; king: string; checks: string[] }

/** A check said as where to start must not throw the game away: with the
 *  engine's lines in hand, only a check among them within this of the best
 *  (mirror 6si #5: "checks first — Qc6+" at +4, where Qc6+ …Kf7 is +0.6). */
const CHECK_KEEPS_CP = 100;

export function uncastledTarget(
  fen: string,
  /** REQUIRED: the engine's top lines on `fen` (White's view, UCI), or null
   *  where the surface has none (then the board's safe checks stand). */
  lines: ReadonlyArray<{ moves: readonly string[]; cp: number | null; mate: number | null }> | null,
): KingTarget | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  if (Number(fen.split(' ')[5] ?? '0') < 9) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const home = them === 'w' ? 'e1' : 'e8';
  const k = c.get(home);
  if (!k || k.type !== 'k' || k.color !== them) return null;
  let checks = safeChecks(fen, side).map((x) => x.san);
  if (lines && lines.length) {
    const score = (l: { cp: number | null; mate: number | null }): number => seatCp({ evaluation: l.cp ?? 0, mate: l.mate }, side);
    const best = Math.max(...lines.map(score));
    const kept = new Set<string>();
    for (const l of lines) {
      const u = l.moves[0];
      if (!u || best - score(l) > CHECK_KEEPS_CP) continue;
      try { const m = new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (m) kept.add(m.san); } catch { /* not a move here */ }
    }
    checks = checks.filter((s) => kept.has(s));
  }
  if (checks.length === 0) return null;
  return { side, king: home, checks };
}
