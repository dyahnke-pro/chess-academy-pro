// THE OPENING ONE REPLY AWAY, AND THE SETUP BY ITS NAME (danya b3r6):
// · "After Nc3, …e5 would transpose into a Vienna" (Nd2NeAbF3k8#3): one of the
//   other side's top replies (the engine's read of the board after the move)
//   lands on a named DB position of another opening family.
// · "This setup is like the London System" (Lkxw7bVvnHs#96): the mover's
//   pieces and pawns stand in a named system's setup, either colour (a
//   reversed system named as such).
// Pure: the DB index (`openingAtPosition`) and chess.js.
import { Chess, type Color } from 'chess.js';
import { openingAtPosition } from './openingPositions';

const family = (name: string): string => name.split(':')[0].trim();

export interface ReplyTransposes { mover: Color; reply: string; into: string }
export function replyTransposes(fenBefore: string, san: string, replies: readonly (readonly string[])[], gameOpening: string | null = null): ReplyTransposes | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  const now = openingAtPosition(c.fen()) ?? openingAtPosition(fenBefore);
  for (const r of replies) {
    const u = r[0];
    if (!u) continue;
    const b = new Chess(c.fen());
    let mv;
    try { mv = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { continue; }
    const at = openingAtPosition(b.fen());
    if (!at) continue;
    if (now && family(now.name) === family(at.name)) continue;
    if (gameOpening && family(gameOpening) === family(at.name)) continue;
    return { mover: m.color, reply: mv.san, into: family(at.name) };
  }
  return null;
}

/** Named systems by the side's own squares (White's view; Black's is the mirror). */
const SYSTEMS: ReadonlyArray<{ name: string; has: Record<string, string> }> = [
  { name: 'London System', has: { d4: 'p', e3: 'p', f4: 'b', f3: 'n' } },
  { name: 'Stonewall', has: { d4: 'p', e3: 'p', f4: 'p', c3: 'p' } },
  { name: "King's Indian Attack", has: { e4: 'p', d3: 'p', f3: 'n', g3: 'p', g2: 'b' } },
  { name: 'Colle System', has: { d4: 'p', e3: 'p', f3: 'n', d3: 'b', c3: 'p' } },
];
const mirror = (sq: string): string => `${sq[0]}${9 - Number(sq[1])}`;

export interface SetupNamed { mover: Color; system: string; reversed: boolean; squares: string[]; /** Heading for it: the one move that completes it. */ next?: string }
/** The mover's move completes a named setup (it was not complete before). */
export function setupNamed(fenBefore: string, san: string, prevFen: string | null = null): SetupNamed | null {
  let before: Chess; let after: Chess; let m;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); m = after.move(san); } catch { return null; }
  // The other side's setup completed by their last move (`prevFen`: the board before it).
  if (prevFen) {
    let prev: Chess | null = null;
    try { prev = new Chess(prevFen); } catch { prev = null; }
    const them: Color = m.color === 'w' ? 'b' : 'w';
    if (prev) for (const s of SYSTEMS) {
      const fitsThem = (b: Chess): boolean => Object.entries(s.has).every(([sq, t]) => { const p = b.get((them === 'w' ? sq : mirror(sq)) as never) as { type: string; color: Color } | undefined; return !!p && p.type === t && p.color === them; });
      if (fitsThem(before) && !fitsThem(prev)) return { mover: them, system: s.name, reversed: them === 'b', squares: Object.keys(s.has).map((q) => (them === 'w' ? q : mirror(q))) };
    }
  }
  const fits = (b: Chess, s: { has: Record<string, string> }, col: Color): boolean =>
    Object.entries(s.has).every(([sq, t]) => { const p = b.get((col === 'w' ? sq : mirror(sq)) as never) as { type: string; color: Color } | undefined; return !!p && p.type === t && p.color === col; });
  for (const s of SYSTEMS) {
    if (fits(after, s, m.color) && !fits(before, s, m.color)) {
      return { mover: m.color, system: s.name, reversed: m.color === 'b', squares: Object.keys(s.has).map((q) => (m.color === 'w' ? q : mirror(q))) };
    }
  }
  // HEADING FOR IT (danya b3r6, "the setup Black will play"): the move puts all
  // but one unit of a system in place, the move made one of them, and one
  // legal move of the mover completes it.
  const toward = new Chess([after.fen().split(' ')[0], m.color, '-', '-', '0', '1'].join(' '));
  for (const s of SYSTEMS) {
    const sqs = Object.entries(s.has).map(([sq, t]) => [m.color === 'w' ? sq : mirror(sq), t] as const);
    const missing = sqs.filter(([sq, t]) => { const p = after.get(sq as never) as { type: string; color: Color } | undefined; return !(p && p.type === t && p.color === m.color); });
    if (missing.length !== 1 || !sqs.some(([sq]) => sq === m.to)) continue;
    const [sq, t] = missing[0];
    const mv = toward.moves({ verbose: true }).find((x) => x.to === sq && x.piece === t && !x.captured);
    if (mv) return { mover: m.color, system: s.name, reversed: m.color === 'b', squares: sqs.map(([q]) => q), next: mv.san };
  }
  return null;
}
