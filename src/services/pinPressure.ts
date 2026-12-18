// pinPressure — "put pressure on the pinned piece" (David 2026-10-05: "Add PP
// on the PP to the coach's vocabulary … It's a principle, state it when it's
// relevant").
//
// A pinned piece cannot run, so the side holding the pin should attack it
// AGAIN — ideally with a pawn — and win it. This is the computer that knows
// when that is true on the board, and it is DUAL-USE: the same answer teaches
// the principle when the move is there, and names the miss when the student
// played something else.
//
// When it is relevant (and only then — "don't over use it"):
//   • the side to move holds a REAL pin (the tactic detector's own pin, which
//     already refuses pins the front piece can walk out of), and
//   • one of its legal moves adds an attacker to the pinned piece that WINS
//     it: a pawn now hits a piece (the pinned piece cannot step away), or the
//     extra attacker makes the capture win material by legal SEE; and
//   • the pressuring piece is not simply lost where it lands, and
//   • the pinned side cannot break the pin with tempo — a pawn hitting the
//     PINNER kicks it off the line before the pressure lands.
// No such move → null. A pin with nothing to pile on is not this principle.
//
// PURE: chess.js + the existing pin detector and SEE. Never decides by prose.
import { rawFiring } from './firingSwitch';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { detectTactics } from './tacticsDetector';
import { capturesWinMaterial } from './positionReadingService';
import { findPinBreaks } from './pinBreak';
import { pinBites } from './pinGeometry';
import { PIECE_NAMES } from '../types/tacticTypes';
import { withMover } from '../utils/sideToMove';
import { occupant } from '../utils/occupant';

export interface PinPressureMove {
  san: string;
  from: Square;
  to: Square;
  /** The piece that adds the pressure. */
  piece: PieceSymbol;
  /** A pawn attacking a pinned piece: the cleanest form of the principle. */
  byPawn: boolean;
}

export interface PinPressure {
  /** The side that holds the pin and is to move. */
  side: Color;
  /** The pinning piece, the pinned piece and what is behind it. */
  pinner: Square;
  pinned: Square;
  behind: Square;
  pinnedPiece: PieceSymbol;
  /** Every move that piles on and wins the pinned piece, pawn moves first. */
  moves: PinPressureMove[];
}

/** The principle, in the coach's words (one sentence, rotated by the caller). */
export const PIN_PRESSURE_PRINCIPLE = [
  'A pinned piece cannot run — put more pressure on it.',
  'Pile on the pinned piece: it is stuck, so attack it again.',
  'When a piece is pinned, attack it again — it has nowhere to go.',
] as const;

function attackersOf(fen: string, sq: Square, color: Color): number {
  try { return new Chess(fen).attackers(sq, color).length; } catch { return 0; }
}

/** With `color` to move on `fen`, would capturing on `sq` win material? */
function winsOnCapture(fen: string, sq: Square, color: Color): boolean {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  return capturesWinMaterial(parts.join(' '), sq, color);
}

/** Can `color` (to move on `fen`) hit the piece on `sq` with a PAWN move? */
function pawnCanKick(fen: string, sq: Square, color: Color): boolean {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return false; }
  if (chess.turn() !== color) return false;
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]);
  // A pawn of `color` on (f, r) attacks (f±1, r+1) for White, (f±1, r−1) for Black.
  const fromRank = color === 'w' ? rank - 1 : rank + 1;
  return chess.moves({ verbose: true }).some((m) => {
    if (m.piece !== 'p') return false;
    const f = m.to.charCodeAt(0) - 97;
    return Number(m.to[1]) === fromRank && Math.abs(f - file) === 1;
  });
}


/**
 * Every pin `holder` has where piling on wins the piece; [] when none.
 *
 * BOTH WAYS (David 2026-10-05: "for and against the opponent"): with `holder`
 * the student it is the opportunity ("pile on the pinned knight"); with
 * `holder` the opponent it is the threat against the student's pinned piece
 * ("they can pile on with e5 — break the pin or add a defender"). One
 * computer, one answer, read from either seat. Defaults to the side to move.
 */
export function findPinPressure(fen: string, holder?: Color): PinPressure[] {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return []; }
  if (holder && chess.turn() !== holder) {
    const f = withMover(fen, holder);
    if (!f) return [];
    try { chess = new Chess(f); } catch { return []; }
    fen = chess.fen();
  }
  const me = chess.turn();
  const them: Color = me === 'w' ? 'b' : 'w';
  const pins = detectTactics(fen).tactics.filter((t) => t.type === 'pin' && t.beneficiary === me);
  const out: PinPressure[] = [];
  for (const pin of pins) {
    const [pinner, pinned, behind] = pin.involvedSquares as Square[];
    const victim = chess.get(pinned);
    if (!victim || victim.color !== them || victim.type === 'k') continue;
    const before = attackersOf(fen, pinned, me);
    const moves: PinPressureMove[] = [];
    for (const m of chess.moves({ verbose: true })) {
      if (m.to === pinned || m.from === pinner) continue;   // taking it / moving the pinner is not piling on
      const after = new Chess(fen);
      try { after.move(m.san); } catch { continue; }
      const fenAfter = after.fen();
      if (attackersOf(fenAfter, pinned, me) <= before) continue;
      // The pin must still stand after the move.
      const stillPinned = detectTactics(fenAfter).tactics.some(
        (t) => t.type === 'pin' && t.beneficiary === me && t.involvedSquares[1] === pinned,
      );
      if (!stillPinned) continue;
      const byPawn = m.piece === 'p';
      const wins = byPawn ? victim.type !== 'p' : winsOnCapture(fenAfter, pinned, me);
      if (!wins) continue;
      // The new attacker must not just be lost where it lands.
      if (winsOnCapture(fenAfter, m.to, them)) continue;
      // THE PIN THAT BREAKS WITH TEMPO (David 2026-10-07; the reference coach's
      // ...h6 then ...g5): when the pinned side can hit the PINNER with a pawn,
      // it kicks it and the pin is gone before the pressure lands — piling on
      // wins nothing. Note 487's board (Bg5 pins Nf6, e5 "wins it") was said
      // as a won knight; after ...h6 Bh4 g5 Bg3 the knight walks away.
      if (pawnCanKick(fenAfter, pinner, them)) continue;
      // …and when the pinned piece itself can walk out with tempo (check, a
      // bigger threat, a discovery), the pile-on wins nothing either.
      if (findPinBreaks(fenAfter, them).some((b) => b.pinned === pinned)) continue;
      moves.push({ san: m.san, from: m.from, to: m.to, piece: m.piece, byPawn });
    }
    if (moves.length === 0) continue;
    moves.sort((a, b) => Number(b.byPawn) - Number(a.byPawn));
    out.push({ side: me, pinner, pinned, behind, pinnedPiece: victim.type, moves });
  }
  return out;
}

/** The principle, said AGAINST the student (rotated by the caller). */
export const PIN_PRESSURE_WARNING = [
  'Your pinned piece is a target — they can attack it again and it cannot run.',
  'A pinned piece is stuck: if they pile on, break the pin or add a defender first.',
] as const;

export function pieceName(t: PieceSymbol): string {
  return PIECE_NAMES[t] ?? 'piece';
}

// ───────────────── two pieces on one line: look for the pin ─────────────────

export interface PinLine {
  /** The side whose pieces stand on the line. */
  side: Color;
  front: { square: Square; piece: PieceSymbol };
  back: { square: Square; piece: PieceSymbol };
  /** 'diagonal' (a bishop's or queen's line) or 'straight' (a rook's or queen's). */
  shape: 'diagonal' | 'straight';
  /** The empty squares beyond the front piece, nearest first, where a slider
   *  of the other side would pin the front piece to the back one. */
  pinSquares: Square[];
}

const LINE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const sqOf = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 0 || r > 7 ? null : `${String.fromCharCode(97 + f)}${r + 1}` as Square);

/**
 * TWO PIECES ON ONE LINE (his "Black's e7 and f8 rooks line up on one
 * diagonal: look for pins"): two pieces of one side, nothing between them, on
 * a line the other side has a slider for — a bishop of that square colour or a
 * queen for a diagonal, a rook or queen for a file or rank — with the back
 * piece worth at least the front one (or the king), and empty squares beyond
 * the front piece where that slider would pin it. Not said when a slider of
 * the other side already stands on the line (that is the pin itself).
 */
export function findPinLines(fen: string): PinLine[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: PinLine[] = [];
  const at = (s: Square | null) => (s ? c.get(s) : undefined);
  for (const row of c.board()) for (const x of row) {
    // the front piece is a rook or queen: a pin on it costs material
    if (!x || (x.type !== 'r' && x.type !== 'q')) continue;
    const f0 = x.square.charCodeAt(0) - 97; const r0 = Number(x.square[1]) - 1;
    const enemy: Color = x.color === 'w' ? 'b' : 'w';
    for (const [shape, dirs] of [['diagonal', DIAG], ['straight', STRAIGHT]] as const) {
      const sliders = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p && p.color === enemy && (p.type === 'q' || (shape === 'diagonal' ? p.type === 'b' && ((p.square.charCodeAt(0) + Number(p.square[1])) % 2) === ((x.square.charCodeAt(0) + Number(x.square[1])) % 2) : p.type === 'r')));
      if (sliders.length === 0) continue;
      for (const [df, dr] of dirs) {
        // the back piece: the first piece behind, one of ours
        let f = f0 + df; let r = r0 + dr; let back: Square | null = null;
        for (let s = sqOf(f, r); s; f += df, r += dr, s = sqOf(f, r)) { if (at(s)) { back = s; break; } }
        const bp = back ? at(back) : undefined;
        if (!back || !bp || bp.color !== x.color || bp.type === 'p') continue;
        if (bp.type !== 'k' && LINE_VALUE[bp.type] < LINE_VALUE[x.type]) continue;
        // beyond the front piece: the empty squares, and no slider of theirs already there
        const pin: Square[] = [];
        let blockedBySlider = false;
        for (let g = f0 - df, q = r0 - dr, s = sqOf(g, q); s; g -= df, q -= dr, s = sqOf(g, q)) {
          const p = at(s);
          if (p) { if (p.color === enemy && sliders.some((y) => y.square === s)) blockedBySlider = true; break; }
          pin.push(s);
        }
        if (blockedBySlider || pin.length === 0) continue;
        // a slider of theirs can land on a pin square in one move
        const asEnemy = withMover(fen, enemy);
        // A slider of theirs lands on a pin square now, and the pin BITES there
        // — the one pin test (`pinGeometry.pinBites`, read on the board with
        // the slider moved in): the king or a dearer or loose piece behind.
        // A front piece that just takes the pinner (a queen; a rook on its own
        // line) is not pinned unless the pinner is cheaper and guarded.
        const frontRuns = x.type === 'q' || (x.type === 'r' && shape === 'straight');
        let bites = false;
        try {
          if (!asEnemy) throw new Error('no board');
          const e = new Chess(asEnemy);
          for (const m of e.moves({ verbose: true })) {
            if (!pin.includes(m.to) || !sliders.some((y) => y.square === m.from)) continue;
            const h = new Chess(asEnemy);
            h.move(m.san);
            if (frontRuns && (LINE_VALUE[m.piece] >= LINE_VALUE[x.type] || h.attackers(m.to, enemy).length === 0)) continue;
            if (pinBites(h, m.to, x.square, back)) { bites = true; break; }
          }
        } catch { bites = false; }
        if (!bites) continue;
        out.push({ side: x.color, front: { square: x.square, piece: x.type }, back: { square: back, piece: bp.type }, shape, pinSquares: pin });
      }
    }
  }
  return out;
}

// ── THE PINNED PIECE'S JOBS (Danya gold 475QvJRimkI#79, 2026-12-08) ──────────
// A pinned piece still guards on paper, but every guard it gives OFF the pin
// line costs what stands behind it. So a pin "strains" the units the pinned
// piece guards that the pin's side already attacks: Qh3 pins the d7 knight to
// the king on c8, and the knight's guard of e5 (hit by d4 and Nc4) and f6 (hit
// by Rf3) is gone. A unit the pin's side does not attack is not strained.

export interface PinnedDuties {
  /** The side that holds the pin. */
  holder: Color;
  pinner: Square;
  pinned: Square;
  behind: Square;
  pinnedPiece: PieceSymbol;
  /** What stands behind: the king (an absolute pin) or a bigger piece. */
  behindPiece: PieceSymbol;
  /** The pinned side's units the pinned piece guards, off the pin line, that
   *  the holder attacks — the jobs the pin takes away. */
  strained: Array<{ square: Square; piece: PieceSymbol }>;
}

const lineSquares = (a: Square, b: Square): Set<string> => {
  const out = new Set<string>([a, b]);
  const df = Math.sign(b.charCodeAt(0) - a.charCodeAt(0));
  const dr = Math.sign(Number(b[1]) - Number(a[1]));
  let f = a.charCodeAt(0) + df;
  let r = Number(a[1]) + dr;
  for (let g = 0; g < 8 && `${String.fromCharCode(f)}${r}` !== b; g += 1) {
    out.add(`${String.fromCharCode(f)}${r}`);
    f += df; r += dr;
  }
  return out;
};

/** Every pin `holder` holds on `fen` whose pinned piece guards a unit the
 *  holder attacks (the pinned piece's guard there is a guard it cannot give).
 *  Either side may be to move; [] when none. */
export function pinnedDuties(fen: string, holder: Color): PinnedDuties[] {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return []; }
  const them: Color = holder === 'w' ? 'b' : 'w';
  // The pin detector and the attack map read the board, not the move: read
  // it with the pinned side to move so its own legal pins are what count.
  const asThem = withMover(fen, them) ?? fen;
  const pins = detectTactics(asThem).tactics.filter((t) => t.type === 'pin' && t.beneficiary === holder);
  const holderPins = asThem === fen ? pins : [...pins, ...detectTactics(withMover(fen, holder) ?? fen).tactics.filter((t) => t.type === 'pin' && t.beneficiary === holder)];
  const seen = new Set<string>();
  const out: PinnedDuties[] = [];
  for (const pin of holderPins) {
    const [pinner, pinned, behind] = pin.involvedSquares as Square[];
    if (seen.has(pinned)) continue;
    seen.add(pinned);
    const victim = chess.get(pinned);
    const back = chess.get(behind);
    if (!victim || victim.color !== them || victim.type === 'k' || !back || back.color !== them) continue;
    const onLine = lineSquares(pinner, behind);
    const strained: PinnedDuties['strained'] = [];
    for (const row of chess.board()) {
      for (const u of row) {
        if (!u || u.color !== them || u.type === 'k' || onLine.has(u.square)) continue;
        if (!chess.attackers(u.square, them).includes(pinned)) continue;
        if (chess.attackers(u.square, holder).length === 0) continue;
        strained.push({ square: u.square, piece: u.type });
      }
    }
    if (strained.length === 0) continue;
    strained.sort((a, b) => a.square.localeCompare(b.square));
    out.push({ holder, pinner, pinned, behind, pinnedPiece: victim.type, behindPiece: back.type, strained });
  }
  return out;
}

/** FIRES WHEN NEW (positional): the strained pins the move `san` CREATED — a
 *  pin on the board after the move that was not there before it. */
export function pinStrain(fenBefore: string, san: string): PinnedDuties[] {
  let after: Chess;
  try { after = new Chess(fenBefore); if (!after.move(san)) return []; } catch { return []; }
  const holder: Color = after.turn() === 'w' ? 'b' : 'w';
  const before = new Set(pinnedDuties(fenBefore, holder).map((p) => `${p.pinner}${p.pinned}`));
  const beforePins = new Set(
    detectTactics(withMover(fenBefore, holder === 'w' ? 'b' : 'w') ?? fenBefore).tactics
      .filter((t) => t.type === 'pin' && t.beneficiary === holder).map((t) => `${t.involvedSquares[0]}${t.involvedSquares[1]}`),
  );
  if (rawFiring()) return pinnedDuties(after.fen(), holder);
  return pinnedDuties(after.fen(), holder).filter((p) => !before.has(`${p.pinner}${p.pinned}`) && !beforePins.has(`${p.pinner}${p.pinned}`));
}

// ── THE PIN THAT COMES ONCE THE PIECE MOVES (Danya gold 2Mys0GRUgM4#49) ──────
// The side to move has a piece hit by a pawn: it must step away. When every
// quiet, safe way out leaves the SAME reply for the other side — a quiet move
// that sets up a pin straining a guarded unit (Bg5 pinning the f6 knight to
// the queen, the d7 bishop losing its guard) — that move is coming whatever
// the piece does. Checks and losing retreats are not "the piece moves".

export interface PinComing {
  /** The side that will play the pin. */
  holder: Color;
  /** The piece that must move, and the pawn that hits it. */
  kicked: Square;
  kickedPiece: PieceSymbol;
  by: Square[];
  /** The quiet, safe retreats read. */
  retreats: string[];
  /** The holder's move that comes after each of them. */
  san: string;
  from: Square;
  to: Square;
  /** The pin and its strained jobs, read after the first retreat. */
  duties: PinnedDuties;
}

/** On `fen` (side to move = the one that must move a kicked piece). */
export function pinComing(fen: string, only?: Square): PinComing | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  if (chess.inCheck()) return null;
  const me = chess.turn();
  const holder: Color = me === 'w' ? 'b' : 'w';
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p || p.color !== me || p.type === 'p' || p.type === 'k') continue;
      if (only && p.square !== only) continue;
      const kickers = chess.attackers(p.square, holder).filter((a) => chess.get(a)?.type === 'p');
      if (kickers.length === 0) continue;
      const retreats = chess.moves({ square: p.square, verbose: true }).filter((m) => {
        if (m.captured || m.san.includes('+') || m.san.includes('#')) return false;
        const a = new Chess(fen); a.move(m.san);
        return !winsOnCapture(a.fen(), m.to, holder);
      });
      if (retreats.length === 0) continue;
      let common: Map<string, { m: { san: string; from: Square; to: Square }; d: PinnedDuties }> | null = null;
      for (const r of retreats) {
        const a = new Chess(fen); a.move(r.san);
        const here = new Map<string, { m: { san: string; from: Square; to: Square }; d: PinnedDuties }>();
        for (const x of a.moves({ verbose: true })) {
          // Only a slider can pin.
          if (x.captured || (x.piece !== 'b' && x.piece !== 'r' && x.piece !== 'q')) continue;
          const b = new Chess(a.fen()); b.move(x.san);
          if (winsOnCapture(b.fen(), x.to, me)) continue;
          const made = pinStrain(a.fen(), x.san).find((d) => d.pinner === x.to);
          if (made) here.set(x.san, { m: { san: x.san, from: x.from, to: x.to }, d: made });
        }
        const prev = common as typeof here | null;
        common = prev === null ? here : new Map(Array.from(prev.entries()).filter(([k]) => here.has(k)));
        if (common.size === 0) break;
      }
      if (!common || common.size === 0) continue;
      const [first] = [...common.values()];
      return {
        holder, kicked: p.square, kickedPiece: p.type, by: kickers,
        retreats: retreats.map((r) => r.san), san: first.m.san, from: first.m.from, to: first.m.to, duties: first.d,
      };
    }
  }
  return null;
}

/** FIRES WHEN NEW: the pin that comes, only on the board where the move `san`
 *  was the pawn push that kicked the piece (2Mys0GRUgM4#49: a3, then Bg5). */
export function pinComingAfter(fenBefore: string, san: string): PinComing | null {
  let after: Chess;
  let to: Square;
  try {
    after = new Chess(fenBefore);
    const m = after.move(san);
    if (!m) return null;
    if (rawFiring()) return pinComing(after.fen());
    if (m.piece !== 'p') return null;
    to = m.to;
  } catch { return null; }
  // Cheap first: the pushed pawn must hit an enemy piece (not a pawn or king).
  const ahead = Number(to[1]) + (after.turn() === 'w' ? -1 : 1);
  const hit = [-1, 1].map((d) => {
    const f = to.charCodeAt(0) + d;
    return f >= 97 && f <= 104 && ahead >= 1 && ahead <= 8 ? (`${String.fromCharCode(f)}${ahead}` as Square) : null;
  }).filter((x): x is Square => { if (!x) return false; const u = after.get(x); return !!u && u.color === after.turn() && u.type !== 'p' && u.type !== 'k'; });
  for (const sq of hit) {
    const read = pinComing(after.fen(), sq);
    if (read && read.by.includes(to)) return read;
  }
  return null;
}

// ── THE FROZEN PIN (Danya gold DqBi8Zt412s#33) ───────────────────────────────
// A piece pinned to its own king by a bishop, rook or queen of the other side
// that has no legal move at all: it cannot move (the knight on c3 pinned by
// the bishop on b4 to the king on e1). Read on the board as it stands, both
// sides; a side in check is skipped (its moves are shaped by the check).
export interface FrozenPin { holder: Color; pinner: Square; pinnerPiece: PieceSymbol; pinned: Square; pinnedPiece: PieceSymbol; king: Square }

const KING_LINES: ReadonlyArray<readonly [number, number, 'diagonal' | 'straight']> = [
  [1, 0, 'straight'], [-1, 0, 'straight'], [0, 1, 'straight'], [0, -1, 'straight'],
  [1, 1, 'diagonal'], [1, -1, 'diagonal'], [-1, 1, 'diagonal'], [-1, -1, 'diagonal'],
];

export function frozenPins(fen: string): FrozenPin[] {
  const out: FrozenPin[] = [];
  for (const side of ['w', 'b'] as const) {
    const f = withMover(fen, side);
    if (!f) continue;
    let c: Chess;
    try { c = new Chess(f); } catch { continue; }
    if (c.inCheck()) continue;
    const king = c.board().flat().find((x) => x?.type === 'k' && x.color === side)?.square;
    if (!king) continue;
    for (const [df, dr, shape] of KING_LINES) {
      let pinned: Square | null = null;
      for (let g = king.charCodeAt(0) - 97 + df, r = Number(king[1]) + dr; g >= 0 && g < 8 && r >= 1 && r <= 8; g += df, r += dr) {
        const s = `${String.fromCharCode(97 + g)}${r}` as Square;
        const x = c.get(s);
        if (!x) continue;
        if (!pinned) {
          if (x.color !== side) break;
          pinned = s;
          continue;
        }
        const slides = x.type === 'q' || (shape === 'diagonal' ? x.type === 'b' : x.type === 'r');
        if (x.color !== side && slides) {
          const piece = occupant(c, pinned);
          if (piece.type !== 'p' && c.moves({ square: pinned, verbose: true }).length === 0) {
            out.push({ holder: side === 'w' ? 'b' : 'w', pinner: s, pinnerPiece: x.type, pinned, pinnedPiece: piece.type, king });
          }
        }
        break;
      }
    }
  }
  return out;
}
