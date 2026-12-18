// wingWithoutPieces — "BRING A PIECE BEFORE YOU OPEN THE FILE" (Danya have-check, 2026-11-19).
//
// Danya, "Mysterious GM Moves": after …b5 is prevented, White plays on the
// queenside with a4-a5-a6, "but to open the b-file White must bring a piece to
// the queenside — so the queen must leave h5". A pawn break opens lines; a
// line with none of your pieces near it is opened for the opponent. No
// computer compared where a side's pawn play is with where its pieces are.
//
// The read, chess.js only, on the move the caller asks about (the engine's
// best or the student's move):
//   - the move is a pawn push (not a capture) on a wing — the a- to c-file or
//     the f- to h-file — that advances past the pusher's third rank and is a
//     LEVER: in contact with an enemy pawn now or after its next step (a clamp
//     that opens nothing is not this);
//   - the pusher has at least two officers (knight, bishop, rook, queen), and
//     NONE of them stands on that wing (the three files of it);
//   - the WHY names the officers and where they stand.
import { rawFiring } from './firingSwitch';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { andList } from '../utils/andList';

export interface WingWithoutPieces {
  wing: 'queenside' | 'kingside';
  push: { from: Square; to: Square };
  officers: { square: Square; piece: PieceSymbol }[];
  text: string;
  squares: Square[];
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const PLURAL: Record<PieceSymbol, string> = { p: 'pawns', n: 'knights', b: 'bishops', r: 'rooks', q: 'queens', k: 'kings' };
const QUEENSIDE = 'abc';
const KINGSIDE = 'fgh';

function relRank(sq: string, c: Color): number {
  return c === 'w' ? Number(sq[1]) : 9 - Number(sq[1]);
}

function officerPhrase(officers: WingWithoutPieces['officers'], owner: 'your' | 'their'): string {
  const byType = new Map<PieceSymbol, Square[]>();
  for (const o of officers) byType.set(o.piece, [...(byType.get(o.piece) ?? []), o.square]);
  return andList([...byType].map(([t, sqs]) => (sqs.length === 1 ? `${owner} ${NAME[t]} on ${sqs[0]}` : `${owner} ${PLURAL[t]} on ${andList(sqs)}`)));
}

/** The pushed pawn is in contact with an enemy pawn now or after its next step — the push is a lever, not a clamp. */
function opensLines(c: Chess, at: Square, me: Color): boolean {
  const them: Color = me === 'w' ? 'b' : 'w';
  const pawnHits = (sq: Square, by: Color): boolean => c.attackers(sq, by).some((a) => c.get(a)?.type === 'p');
  const f = at.charCodeAt(0);
  const r = Number(at[1]) + (me === 'w' ? 1 : -1);
  for (const df of [-1, 1]) {
    const t = `${String.fromCharCode(f + df)}${r}`;
    if (f + df < 97 || f + df > 104 || r < 1 || r > 8) continue;
    const p = c.get(t as Square);
    if (p && p.type === 'p' && p.color === them) return true;
  }
  if (pawnHits(at, them)) return true;
  if (r < 1 || r > 8) return false;
  const next = `${at[0]}${r}` as Square;
  return !c.get(next) && pawnHits(next, them);
}

/** A wing pawn push made with every officer on the other side of the board, or null. Phrased for the mover. */
export function wingWithoutPieces(fen: string, san: string,
  /** REQUIRED: the student's seat — the pusher is "you" or "they". */
  student: Color): WingWithoutPieces | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me = c.turn();
  let m;
  try { m = c.move(san); } catch { return null; }
  if (m.piece !== 'p' || m.captured || m.promotion) return null;
  const file = m.from[0];
  const wing = QUEENSIDE.includes(file) ? 'queenside' : KINGSIDE.includes(file) ? 'kingside' : null;
  if (!wing || relRank(m.to, me) < 4) return null;
  if (!opensLines(c, m.to, me)) return null;
  const wingFiles = wing === 'queenside' ? QUEENSIDE : KINGSIDE;
  const officers: WingWithoutPieces['officers'] = [];
  let onWing = 0;
  for (const row of c.board()) {
    for (const p of row) {
      if (!p || p.color !== me || p.type === 'p' || p.type === 'k') continue;
      officers.push({ square: p.square, piece: p.type });
      if (wingFiles.includes(p.square[0])) onWing++;
    }
  }
  if (officers.length < 2 || onWing > 0) return null;
  const otherWing = officers.every((o) => (wing === 'queenside' ? KINGSIDE : QUEENSIDE).includes(o.square[0]));
  const where = otherWing ? `all on the ${wing === 'queenside' ? 'kingside' : 'queenside'}` : `all away from the ${wing}`;
  const text = me === student
    ? `The ${file}-pawn push starts play on the ${wing}, but ${officerPhrase(officers, 'your')} are ${where}. A file opened there with none of your pieces near it is opened for them — bring a piece over before the lines open.`
    : `Their ${file}-pawn push starts play on the ${wing}, but ${officerPhrase(officers, 'their')} are ${where}. A file opened there with none of their pieces near it is opened for you.`;
  return { wing, push: { from: m.from, to: m.to }, officers, text, squares: [m.from, m.to, ...officers.map((o) => o.square)] };
}

// ── THE DEAD WING (Danya gold 475QvJRimkI#117, 2026-12-08) ───────────────────
// Which wing the play belongs on, read off the board: a wing is DEAD when
// every one of its files is closed by a pawn of each side, no pawn there is in
// contact with an enemy pawn, and nothing on its files is attacked — even with
// a king standing there, nothing can happen on it soon. The play is where the
// side to move does attack something: the centre and the other wing.
// FIRES WHEN NEW (positional): on the board after a pawn move or a capture
// (the structure changed), or when the wing was not dead before the move.

export interface DeadWing {
  wing: 'queenside' | 'kingside';
  /** The kings standing on the dead wing. */
  kings: Square[];
  /** The side to move, and the enemy units it attacks off the dead wing — where the play is. */
  side: Color;
  action: Square[];
}

const WING_OF: Record<DeadWing['wing'], string> = { queenside: QUEENSIDE, kingside: KINGSIDE };

/** The dead wing on `fen`, read for the side to move, or null. */
export function deadWing(fen: string): DeadWing | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const me = c.turn();
  const them: Color = me === 'w' ? 'b' : 'w';
  const units = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  const action = units
    .filter((u) => u.color === them && u.type !== 'k' && c.attackers(u.square, me).length > 0)
    .map((u) => u.square);
  for (const wing of ['queenside', 'kingside'] as const) {
    const files = WING_OF[wing];
    const on = units.filter((u) => files.includes(u.square[0]));
    const kings = on.filter((u) => u.type === 'k').map((u) => u.square);
    if (kings.length === 0) continue;
    const closed = files.split('').every((f) => (['w', 'b'] as const).every((col) => on.some((u) => u.type === 'p' && u.color === col && u.square[0] === f)));
    if (!closed) continue;
    const contact = on.some((u) => u.type === 'p' && c.attackers(u.square, u.color === 'w' ? 'b' : 'w').some((a) => c.get(a)?.type === 'p'));
    if (contact) continue;
    const hit = on.some((u) => u.type !== 'k' && c.attackers(u.square, u.color === 'w' ? 'b' : 'w').length > 0);
    if (hit) continue;
    const elsewhere = action.filter((s) => !files.includes(s[0]));
    if (elsewhere.length === 0) continue;
    return { wing, kings, side: me, action: elsewhere.sort() };
  }
  return null;
}

/** The dead wing on the board after `san`, only on a CHANGE: the wing was
 *  not dead before the move, or the move was a pawn move or capture that gave
 *  the side to move a new target off the dead wing (the play there just
 *  sharpened, …f6 putting the f-pawn under the rook). A quiet move with the
 *  same wing dead and the same targets is not new. */
export function deadWingAfter(fenBefore: string, san: string): DeadWing | null {
  let c: Chess;
  let changed: boolean;
  try { c = new Chess(fenBefore); const m = c.move(san); if (!m) return null; changed = m.piece === 'p' || !!m.captured; } catch { return null; }
  const now = deadWing(c.fen());
  if (!now) return null;
  if (rawFiring()) return now;
  const side = now.side;
  const flipped = fenBefore.split(' ');
  flipped[1] = side; flipped[3] = '-';
  let before: DeadWing | null = null;
  try { before = deadWing(flipped.join(' ')); } catch { before = null; }
  if (!before || before.wing !== now.wing) return now;
  if (!changed) return null;
  const old = new Set(before.action);
  return now.action.some((s) => !old.has(s)) ? now : null;
}

// ── THE QUIET WING (mirror -FRuDd_oXz4 #56, corrected) ───────────────────────
// A wing neither king stands on, said as it really stands: no pawns touch
// there, the only units under fire are pawns a pawn guards, and both kings
// live on the other wing. It is not dead: the pawn pushes that would open it
// are named, each side's own.
export interface QuietWing {
  wing: 'queenside' | 'kingside';
  /** Pawns on the wing that are attacked and guarded by a pawn (nothing else there is attacked). */
  held: Array<{ square: Square; color: Color }>;
  /** One-move pawn pushes on the wing that would touch an enemy pawn, per side (SAN, bare). */
  pushes: { w: string[]; b: string[] };
}

export function quietWing(fen: string): QuietWing | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const units = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  const kings = units.filter((u) => u.type === 'k');
  for (const wing of ['queenside', 'kingside'] as const) {
    const files = WING_OF[wing];
    const otherFiles = WING_OF[wing === 'queenside' ? 'kingside' : 'queenside'];
    if (kings.length !== 2 || !kings.every((k) => otherFiles.includes(k.square[0]))) continue;
    const on = units.filter((u) => files.includes(u.square[0]));
    const foeOf = (col: Color): Color => (col === 'w' ? 'b' : 'w');
    const contact = on.some((u) => u.type === 'p' && c.attackers(u.square, foeOf(u.color)).some((a) => c.get(a)?.type === 'p'));
    if (contact) continue;
    const hit = on.filter((u) => c.attackers(u.square, foeOf(u.color)).length > 0);
    if (hit.some((u) => u.type !== 'p' || !c.attackers(u.square, u.color).some((g) => c.get(g)?.type === 'p'))) continue;
    const pushes: QuietWing['pushes'] = { w: [], b: [] };
    for (const side of ['w', 'b'] as const) {
      const parts = fen.split(' '); parts[1] = side; parts[3] = '-';
      let b: Chess;
      try { b = new Chess(parts.join(' ')); } catch { continue; }
      for (const m of b.moves({ verbose: true })) {
        if (m.piece !== 'p' || m.captured || m.promotion || !files.includes(m.to[0])) continue;
        const r = Number(m.to[1]) + (side === 'w' ? 1 : -1);
        const touches = [m.to.charCodeAt(0) - 1, m.to.charCodeAt(0) + 1].some((f) => { const p = f >= 97 && f <= 104 ? c.get(`${String.fromCharCode(f)}${r}` as Square) : null; return !!p && p.type === 'p' && p.color !== side; });
        if (touches) pushes[side].push(m.san);
      }
    }
    return { wing, held: hit.map((u) => ({ square: u.square, color: u.color })), pushes };
  }
  return null;
}

/** The quiet wing on the board after `san`, when the move changed the
 *  structure (a pawn move or a capture) and the wing is not the dead one. */
export function quietWingAfter(fenBefore: string, san: string): QuietWing | null {
  let c: Chess;
  let changed: boolean;
  try { c = new Chess(fenBefore); const m = c.move(san); if (!m) return null; changed = m.piece === 'p' || !!m.captured; } catch { return null; }
  if (!changed && !rawFiring()) return null;
  return quietWing(c.fen());
}
