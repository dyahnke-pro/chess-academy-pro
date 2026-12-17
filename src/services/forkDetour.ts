// THE WAY ROUND A FORK (Danya video 6: the bishop g5–h4–g3, "so …e5 does not
// come with a fork"): a piece move the engine rates near the best whose own
// line takes the piece, a move or two later, onto the line (diagonal / file /
// rank) of a square it could have gone to at once — where going at once loses
// to a pawn push that hits the piece and a second piece together. Reads: the
// weighing fan (one engine read per candidate). The fork is checked on the
// board with chess.js: the push is legal, takes nothing, and attacks both.
// Both seats.
import { Chess, type Square } from 'chess.js';
import type { WeighRead } from './weighedMoves';

export interface ForkDetour {
  /** The move read (SAN) and the piece's squares on the way round. */
  san: string;
  uci: string;
  piece: string;
  route: string[];
  /** The square it could go to at once, and what goes wrong there. */
  direct: { san: string; square: string };
  push: { san: string; square: string };
  /** The second piece the push hits. */
  second: { piece: string; square: string };
  /** Mover's-view centipawns the direct move loses against the way round. */
  costCp: number;
  mover: 'w' | 'b';
}

const NEAR_BEST_CP = 50;
const DIRECT_LOSS_CP = 200;
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const mv = (c: Chess, u: string) => { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } };
const score = (r: WeighRead, sgn: number): number => (r.mate != null ? Math.sign(r.mate) * (10_000 - Math.abs(r.mate)) : r.evaluation) * sgn;

function pawnHits(sq: string, color: 'w' | 'b'): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
  if (r < 1 || r > 8) return [];
  return [f - 1, f + 1].filter((x) => x >= 97 && x <= 104).map((x) => `${String.fromCharCode(x)}${r}`);
}

/** Do `a` and `b` share a line the piece moves along? */
function sameLine(piece: string, a: string, b: string): boolean {
  const df = a.charCodeAt(0) - b.charCodeAt(0); const dr = Number(a[1]) - Number(b[1]);
  const diag = Math.abs(df) === Math.abs(dr) && df !== 0;
  const straight = (df === 0) !== (dr === 0);
  if (piece === 'b') return diag;
  if (piece === 'r') return straight;
  if (piece === 'q') return diag || straight;
  return a === b;
}

export function forkDetours(fen: string, reads: readonly WeighRead[] | null): ForkDetour[] {
  if (!reads || reads.length < 2) return [];
  const mover = new Chess(fen).turn();
  const them = mover === 'w' ? 'b' : 'w';
  const sgn = mover === 'w' ? 1 : -1;
  const best = Math.max(...reads.map((r) => score(r, sgn)));
  const byFirst = new Map(reads.filter((r) => r.moves.length > 0).map((r) => [r.moves[0], r] as const));
  const out: ForkDetour[] = [];
  for (const r of reads) {
    const u = r.moves[0];
    if (!u || r.mate != null || best - score(r, sgn) > NEAR_BEST_CP) continue;
    const c = new Chess(fen);
    const m = mv(c, u);
    if (!m || m.captured || !['b', 'r', 'q', 'n'].includes(m.piece)) continue;
    // The piece's squares along its own line (its moves only, while the line stays legal).
    const route = [m.to];
    let at = m.to;
    for (let k = 1; k < r.moves.length && route.length < 4; k += 1) {
      const step = mv(c, r.moves[k]);
      if (!step) break;
      if (step.color === mover && step.from === at) { route.push(step.to); at = step.to; }
      else if (step.color === them && step.to === at) break; // taken
    }
    if (route.length < 2) continue;
    // A square it could reach at once, on the line of where it ends up, whose read loses to a forking push.
    const start = new Chess(fen);
    for (const d of start.moves({ square: m.from as Square, verbose: true })) {
      if (d.to === m.to || d.captured) continue;
      const end = route[route.length - 1];
      if (!(d.to === end || (route.length >= 2 && sameLine(m.piece, d.to, end)))) continue;
      const dr = byFirst.get(`${d.from}${d.to}${d.promotion ?? ''}`);
      if (!dr || dr.mate != null) continue;
      const cost = score(r, sgn) - score(dr, sgn);
      if (cost < DIRECT_LOSS_CP) continue;
      const b = new Chess(fen);
      if (!mv(b, dr.moves[0])) continue;
      const reply = dr.moves[1];
      if (!reply) continue;
      const p = mv(b, reply);
      if (!p || p.piece !== 'p' || p.captured || p.color !== them) continue;
      const hits = pawnHits(p.to, them);
      if (!hits.includes(d.to)) continue;
      const second = hits.filter((s) => s !== d.to).map((s) => ({ s, x: b.get(s as Square) })).find((y) => y.x && y.x.color === mover && VALUE[y.x.type] >= 3);
      if (!second || !second.x) continue;
      out.push({ san: m.san, uci: u, piece: m.piece, route, direct: { san: d.san, square: d.to }, push: { san: p.san, square: p.to }, second: { piece: second.x.type, square: second.s }, costCp: cost, mover });
      break;
    }
  }
  return out;
}

export const forkDetourSquares = (x: ForkDetour): string[] => [...x.route, x.direct.square, x.push.square, x.second.square];
