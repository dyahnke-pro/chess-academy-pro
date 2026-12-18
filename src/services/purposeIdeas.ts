// purposeIdeas — WHAT A MOVE IS FOR, read off the board and the line after it
// (transcript gold, move-purpose and threat-made, 2026-12-06). The jobs a
// strong player names for a quiet move that the move's other computers miss:
//
//   · room    — the move clears a square, and the mover's next move in the line
//               lands on it or passes through it: a pawn that then guards an
//               attacked unit ("Ne2 clears c3 for the c-pawn, which guards
//               d4"), a piece that then bears on the enemy king's squares
//               ("Nde5 clears d3 for the bishop, aimed at h7");
//   · heads   — the moved piece's very next move in the line takes it to a
//               square bearing on the enemy king's squares ("Nd3 heads for e5");
//   · lineUp  — a rook, bishop or queen lands on a line to the enemy queen or
//               king with one or two pieces between (an x-ray);
//   · unpin   — the move takes the piece a pin was pinning to off the pin's
//               line, so the pinned piece is free;
//   · queenOut— the queen leaves its home square, past the opening, into play;
//   · pressure— the move adds an attacker so a unit is hit as often as it is
//               guarded, and losing any one guard would drop it (SEE);
//   · twoThreats — after the move, two forcing moves of the mover's each win
//               (the engine's read with the mover to move again, `passAfter`);
//   · kickSafe— a developed minor on a square the enemy knight could hit only
//               from squares the mover's pawns cover;
//   · handover— the move adds a guard to an attacked unit, and the mover's next
//               move in the line takes another guard of it away;
//   · room (no line) — the move clears a square that a bishop, rook or queen
//               of the mover can now step onto, safely, and from there it
//               bears on the enemy king's squares, where it could not before
//               ("Nde5 lets the bishop drop to d3, toward the king");
//   · wrongWing — the move clears the last square for long castling while
//               short castling is legal now and the engine rates it better by
//               WRONG_WING_CP or more ("long castling was the wrong plan");
//   · releasesTension — a pawn push that kicks a piece but lets go of the
//               enemy pawn it pressed ("provoking …c4": the c5-d4 tension is
//               gone);
//   · kingOffLine — the other side's best reply pins a unit to the mover's
//               king, and a king move of the fan before, as good as the move
//               played, takes the king off that line first.
//   · backsGuard — a rook or queen lands behind its own rook or queen on one
//               line, and that front piece guards an own unit the other side
//               hits at least as often as it is guarded: the back piece is
//               one more guard of it through the front one (his "Re1 defends
//               the e4 pawn", behind the queen on e2).
//   · seventh — with the queens off, a rook move whose next step up its file
//               is the other side's second rank (the mover's seventh): the
//               path is clear, the square is safe, the engine's read with the
//               mover to move again plays that very step and gains half a
//               pawn or more, and from there the rook checks or hits a loose
//               unit on that rank (a rook on the d-file eyeing d7).
//   · stopsPassers — the move guards an own pawn the other side attacks and
//               nothing else guarded, and that pawn is all that keeps two of
//               their pawns on neighbouring files from being passed: taken,
//               it would leave them two connected passed pawns (queens off).
//
// Every claim is checked on its own board with chess.js and the legal static
// exchange; the engine's reads come in as data. Computers return data; the
// sentences are `teachingSentence.renderPurposeIdea`.
import { noPawnCanChallenge } from './outpost';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { MATERIAL_VALUE } from './pieceValues';
import { findPins } from './pinGeometry';
import type { AnalysisLine } from '../types';
import { namedMovePrice } from './namedMovePrice';
import { occupant } from '../utils/occupant';
import { withMover } from '../utils/sideToMove';
import { seatCp } from './winChance';
import { CENTRAL_SQUARES } from './keySquares';
import { homeSquaresOf } from './development';

export type PurposeIdea =
  | { kind: 'room'; vacated: Square; follow: { san: string; piece: PieceSymbol; from: Square; to: Square }; next: boolean; point: { kind: 'guards'; square: Square; piece: PieceSymbol } | { kind: 'king'; square: Square } }
  | { kind: 'heads'; piece: PieceSymbol; to: Square; square: Square }
  | { kind: 'route'; piece: PieceSymbol; to: Square; target: { square: Square; piece: PieceSymbol } | null; outpost: boolean }
  | { kind: 'lineUp'; piece: PieceSymbol; target: { square: Square; piece: PieceSymbol }; between: ReadonlyArray<{ square: Square; piece: PieceSymbol; mine: boolean }> }
  | { kind: 'unpin'; piece: PieceSymbol; pinner: { square: Square; piece: PieceSymbol }; pinned: { square: Square; piece: PieceSymbol }; took?: boolean }
  | { kind: 'queenOut'; from: Square }
  /** A bishop or queen now hits the pawn in front of their castled king (his
   *  "Bd3 aims the bishop at the black king"). */
  | { kind: 'aimsKing'; piece: PieceSymbol; pawn: Square; king: Square }
  /** The move leaves the line between a long-range piece of its side and
   *  their queen or king, which now stares down it through one or two units
   *  (his "Ng3 strengthens the e-file x-ray"). */
  | { kind: 'clearsLine'; slider: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; between: ReadonlyArray<{ square: Square; piece: PieceSymbol; mine: boolean }> }
  | { kind: 'pressure'; target: { square: Square; piece: PieceSymbol }; attackers: number }
  | { kind: 'twoThreats'; threats: readonly string[] }
  /** THE PIECE SAVED, THEIRS LEFT HANGING (Danya v4 Nge5: your knight leaves
   *  g4, and their knights on d1 and e7 both still hang): the move takes a
   *  winnable piece of the mover's to a safe square, two or more of theirs
   *  stay winnable, and after their best reply one still is. */
  | { kind: 'savesLeavesTwo'; piece: PieceSymbol; from: Square; loose: ReadonlyArray<{ square: Square; piece: PieceSymbol }> }
  | { kind: 'kickSafe'; piece: PieceSymbol; square: Square; kicks: ReadonlyArray<{ san: string; to: Square; cover: Square }> }
  | { kind: 'handover'; target: { square: Square; piece: PieceSymbol }; by: { square: Square; piece: PieceSymbol }; leaver: { from: Square; to: Square; piece: PieceSymbol } }
  | { kind: 'otherRecapture'; alt: string; guards: { square: Square; piece: PieceSymbol }; by: { square: Square; piece: PieceSymbol } }
  | { kind: 'keepsGuard'; guard: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; attackers: ReadonlyArray<{ square: Square; piece: PieceSymbol }> }
  | { kind: 'closeButWeakens'; costCp: number; best: string; loose: Square }
  | { kind: 'tradesRouter'; knight: Square; route: readonly [Square, Square]; king: Square }
  | { kind: 'guardsRookFile'; rook: Square; enemy: { square: Square; piece: PieceSymbol }; file: string }
  | { kind: 'takesRetreat'; knight: Square; square: Square; kick: string; left: readonly Square[] }
  | { kind: 'wrongWing'; castle: string; costCp: number }
  | { kind: 'releasesTension'; kicked: { square: Square; piece: PieceSymbol }; released: Square }
  | { kind: 'kingOffLine'; reply: string; pinned: { square: Square; piece: PieceSymbol }; king: Square; kingMove: string; line: 'diagonal' | 'file' | 'rank' }
  /** The move's rook or queen stands behind its own rook or queen (`front`)
   *  on one line; the front piece guards `target`, which the other side hits
   *  `attackers` times and the mover guarded `guards` times before the move. */
  | { kind: 'backsGuard'; piece: PieceSymbol; front: { square: Square; piece: PieceSymbol }; target: { square: Square; piece: PieceSymbol }; attackers: number; guards: number }
  | { kind: 'stopsPassers'; pawn: Square; passers: readonly [Square, Square] }
  | { kind: 'seventh'; side: Color; step: string; to: Square; check: boolean; hits: ReadonlyArray<{ square: Square; piece: PieceSymbol }> };

/** One weighed candidate: the fan's own read of a move (a WeighRead or an AnalysisLine). */
export interface WeighLine { evaluation: number; mate?: number | null; moves: readonly string[] }

export interface PurposeInput {
  fenBefore: string;
  san: string;
  /** The lines that follow the move (SAN, the reply first): the surface's own
   *  line and the engine's line after the move. */
  lines: ReadonlyArray<readonly string[]>;
  /** The engine's reads (White's view, UCI): the fan before the move, the
   *  read after it, and the read with the mover to move again. Empty: unread. */
  before: readonly AnalysisLine[];
  after: readonly AnalysisLine[];
  passAfter: readonly AnalysisLine[];
  /** The candidates weighed on the board before the move, ONE search (the
   *  fan): where two moves are compared, both read here are like with like. */
  weigh?: ReadonlyArray<WeighLine>;
}

const SLIDE: Partial<Record<PieceSymbol, ReadonlyArray<readonly [number, number]>>> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]) - 1;
const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r + 1}` as Square;
const onBoard = (f: number, r: number): boolean => f >= 0 && f < 8 && r >= 0 && r < 8;
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function play(fen: string, san: string): { board: Chess; move: Move } | null {
  try { const b = new Chess(fen); const move = b.move(san); return { board: b, move }; } catch { return null; }
}
function playUci(fen: string, uci: string): { board: Chess; move: Move } | null {
  try { const b = new Chess(fen); const move = b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return { board: b, move }; } catch { return null; }
}
/** Squares strictly between two squares on a line, or null when not on one. */
function between(a: Square, b: Square): Square[] | null {
  const df = Math.sign(fileOf(b) - fileOf(a)); const dr = Math.sign(rankOf(b) - rankOf(a));
  const fd = Math.abs(fileOf(b) - fileOf(a)); const rd = Math.abs(rankOf(b) - rankOf(a));
  if (!(fd === 0 || rd === 0 || fd === rd)) return null;
  const out: Square[] = [];
  for (let f = fileOf(a) + df, r = rankOf(a) + dr; f !== fileOf(b) || r !== rankOf(b); f += df, r += dr) out.push(sq(f, r));
  return out;
}
function kingSquare(board: Chess, color: Color): Square | null {
  for (const row of board.board()) for (const c of row) if (c && c.type === 'k' && c.color === color) return c.square;
  return null;
}
/** The squares beside a king. */
function kingZone(board: Chess, color: Color): Square[] {
  const k = kingSquare(board, color);
  if (!k) return [];
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) {
    if (!df && !dr) continue;
    const f = fileOf(k) + df; const r = rankOf(k) + dr;
    if (onBoard(f, r)) out.push(sq(f, r));
  }
  return out;
}
/** The first square beside the enemy king the piece on `from` attacks. */
function kingAim(board: Chess, from: Square, color: Color): Square | null {
  for (const z of kingZone(board, other(color))) {
    const occ = board.get(z);
    if (occ && occ.color === color) continue;
    if (board.attackers(z, color).includes(from)) return z;
  }
  return null;
}
/** The same board with `color` to move (no en passant). */
function asMover(fen: string, color: Color): Chess | null {
  const pFen = withMover(fen, color) ?? '';
  try { return new Chess(pFen); } catch { return null; }
}
/** Value from `pov`'s side of a line (mate folded to a large number). */
function valueFor(l: AnalysisLine, pov: Color): number {
  // The mate distance folded in: a nearer mate is worth more.
  const white = seatCp(l, 'w') - (l.mate ?? 0);
  return pov === 'w' ? white : -white;
}

// ── room / heads ──────────────────────────────────────────────────────────
const ROOM_MOVES = 2;

function roomOrHeads(fenBefore: string, m: Move, after: Chess, line: readonly string[]): PurposeIdea | null {
  let board = after;
  let pieceAt: Square | null = m.to;
  for (let k = 1; k <= ROOM_MOVES; k += 1) {
    const replySan = line[2 * k - 2]; const nextSan = line[2 * k - 1];
    if (!replySan || !nextSan) return null;
    const r = play(board.fen(), replySan);
    if (!r) return null;
    // A move answering a check, or a piece the reply hit moving away, is
    // forced by the reply — never this move's purpose.
    if (r.board.inCheck()) return null;
    if (pieceAt && r.move.to === pieceAt) return null;
    const chased = pieceAt !== null && r.board.attackers(pieceAt, r.move.color).length > 0 && board.attackers(pieceAt, r.move.color).length === 0;
    const n = play(r.board.fen(), nextSan);
    if (!n || n.move.color !== m.color) return null;
    const nm = n.move;
    if (nm.from === pieceAt) {
      // THE PIECE GOES ON (his "Nd3 heads for e5"): its very next move, quiet,
      // not chased, to a square bearing on the enemy king that its square did
      // not bear on.
      if (k !== 1 || chased || nm.captured || nm.piece === 'p' || nm.piece === 'k' || n.board.inCheck()) return null;
      const aim = kingAim(n.board, nm.to, m.color);
      if (!aim || kingAim(r.board, m.to, m.color)) return null;
      return { kind: 'heads', piece: nm.piece, to: nm.to, square: aim };
    }
    // ROOM MADE: the follow-up lands on the square this move left, or passes
    // through it, and it could not have been played there before the move.
    const path = between(nm.from, nm.to) ?? [];
    const opened = r.board.get(m.from) === undefined || r.board.get(m.from) === null;
    if (opened && (nm.to === m.from || path.includes(m.from)) && !nm.captured) {
      const legalBefore = (() => { const b = asMover(fenBefore, m.color); return !!b && b.moves({ verbose: true }).some((x) => x.from === nm.from && x.to === nm.to); })();
      if (!legalBefore) {
        if (nm.piece === 'p') {
          // A pawn that then guards a unit of the mover's the other side attacks.
          const guarded = guardsNow(r.board, n.board, nm.to, m.color);
          if (guarded) return { kind: 'room', vacated: m.from, follow: { san: nm.san, piece: nm.piece, from: nm.from, to: nm.to }, next: k === 1, point: { kind: 'guards', ...guarded } };
        } else if (nm.piece !== 'k') {
          const aim = kingAim(n.board, nm.to, m.color);
          if (aim) return { kind: 'room', vacated: m.from, follow: { san: nm.san, piece: nm.piece, from: nm.from, to: nm.to }, next: k === 1, point: { kind: 'king', square: aim } };
        }
      }
    }
    if (nm.from === pieceAt) pieceAt = nm.to;
    board = n.board;
  }
  return null;
}

/** A unit of `color` the piece now on `at` newly guards, which the other side
 *  attacks — the dearest. */
function guardsNow(before: Chess, after: Chess, at: Square, color: Color): { square: Square; piece: PieceSymbol } | null {
  let best: { square: Square; piece: PieceSymbol } | null = null;
  for (const row of after.board()) for (const c of row) {
    if (!c || c.color !== color || c.type === 'k' || c.square === at) continue;
    if (!after.attackers(c.square, color).includes(at)) continue;
    if (before.attackers(c.square, other(color)).length === 0) continue;
    if (!best || MATERIAL_VALUE[c.type] > MATERIAL_VALUE[best.piece]) best = { square: c.square, piece: c.type };
  }
  return best;
}

// ── route (Danya purpose: "So the knight goes to a3" — on its way to c4) ──
/** The move is a WAYPOINT: the same piece's next own move in the line (its
 *  first or second, quiet, not chased, not answering a check) goes on to a
 *  square it could not reach from where it started, and from there it hits an
 *  enemy unit it did not hit before — loose, or worth more than the piece — or
 *  sits on a central square no enemy pawn can ever kick it from. */
const CENTRE_OUTPOSTS = CENTRAL_SQUARES as readonly Square[];
function route(m: Move, after: Chess, line: readonly string[]): PurposeIdea | null {
  if (m.captured || m.piece === 'p' || m.piece === 'k' || after.inCheck()) return null;
  let board = after;
  for (let k = 1; k <= ROOM_MOVES; k += 1) {
    const replySan = line[2 * k - 2]; const nextSan = line[2 * k - 1];
    if (!replySan || !nextSan) return null;
    const r = play(board.fen(), replySan);
    if (!r || r.board.inCheck()) return null;
    if (r.move.to === m.to || r.move.captured) return null;
    const n = play(r.board.fen(), nextSan);
    if (!n || n.move.color !== m.color) return null;
    const nm = n.move;
    if (nm.from !== m.to) { board = n.board; continue; }
    // Chased away is not a plan; a capture or a check is the line's tactic.
    if (r.board.attackers(m.to, r.move.color).length > 0 || nm.captured || n.board.inCheck()) return null;
    // A square the piece could have gone to straight away is no route.
    const direct = new Chess(asMoverFen(m.before, m.color));
    if (direct.moves({ square: m.from, verbose: true }).some((x) => x.to === nm.to)) return null;
    // Landing safe: the opponent wins nothing by taking it there.
    if (legalSeeGainFor(n.board.fen(), nm.to, other(m.color)) > 0) return null;
    const them = other(m.color);
    const hitNow = (b: Chess, from: Square): Square[] => {
      const probe = asMover(b.fen(), m.color);
      return probe ? probe.moves({ square: from, verbose: true }).filter((x) => x.captured).map((x) => x.to) : [];
    };
    const before = new Set(hitNow(r.board, m.to));
    let target: { square: Square; piece: PieceSymbol } | null = null;
    for (const sq of hitNow(n.board, nm.to)) {
      if (before.has(sq)) continue;
      const c = n.board.get(sq);
      if (!c || c.color !== them || c.type === 'k') continue;
      const loose = n.board.attackers(sq, them).length === 0;
      if (!loose && MATERIAL_VALUE[c.type] <= MATERIAL_VALUE[nm.piece]) continue;
      if (!target || MATERIAL_VALUE[c.type] > MATERIAL_VALUE[target.piece]) target = { square: sq, piece: c.type };
    }
    const outpost = (nm.piece === 'n' || nm.piece === 'b') && CENTRE_OUTPOSTS.includes(nm.to) && noPawnCanChallenge(n.board, nm.to, m.color);
    if (!target && !outpost) return null;
    return { kind: 'route', piece: nm.piece, to: nm.to, target, outpost };
  }
  return null;
}
function asMoverFen(fen: string, color: Color): string {
  const p = fen.split(' ');
  return p[1] === color ? fen : [p[0], color, p[2], '-', '0', p[5] ?? '1'].join(' ');
}

// ── aimsKing / clearsLine (Danya gold move-purpose) ──────────────────────
function aimsKing(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if ((m.piece !== 'b' && m.piece !== 'q') || m.captured) return null;
  const them = other(m.color);
  const k = kingSquare(after, them);
  if (!k || !'abcgh'.includes(k[0]) || k[1] !== (them === 'w' ? '1' : '8')) return null;
  for (const z of kingZone(after, them)) {
    const c = after.get(z);
    if (!c || c.type !== 'p' || c.color !== them) continue;
    if (!after.attackers(z, m.color).includes(m.to) || before.attackers(z, m.color).includes(m.from)) continue;
    // A bishop or queen it can simply take is no aim.
    if (after.attackers(m.to, them).length > 0 && after.attackers(m.to, m.color).length === 0) continue;
    return { kind: 'aimsKing', piece: m.piece, pawn: z, king: k };
  }
  return null;
}

function clearsLine(after: Chess, m: Move): PurposeIdea | null {
  if (m.piece === 'p' || m.piece === 'k' || m.captured) return null;
  const them = other(m.color);
  for (const row of after.board()) for (const c of row) {
    if (!c || c.color !== m.color || !['r', 'b', 'q'].includes(c.type) || c.square === m.to) continue;
    for (const t of [kingSquare(after, them), ...after.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === them && x.type === 'q').map((x) => x.square)]) {
      if (!t) continue;
      const line = between(c.square, t);
      if (!line || !line.includes(m.from) || line.includes(m.to)) continue;
      const diag = fileOf(c.square) !== fileOf(t) && rankOf(c.square) !== rankOf(t);
      if (diag ? c.type === 'r' : c.type === 'b') continue;
      const mid = line.flatMap((s2) => { const p = after.get(s2); return p ? [{ square: s2, piece: p.type, mine: p.color === m.color }] : []; });
      // One or two units between: an x-ray (none is a discovered attack, the tactic computers').
      if (mid.length < 1 || mid.length > 2) continue;
      const tp = occupant(after, t);
      if (tp.type === c.type) continue;
      return { kind: 'clearsLine', slider: { square: c.square, piece: c.type }, target: { square: t, piece: tp.type }, between: mid };
    }
  }
  return null;
}

// ── lineUp ────────────────────────────────────────────────────────────────
function lineUp(after: Chess, m: Move): PurposeIdea | null {
  const dirs = SLIDE[m.piece];
  if (!dirs || m.captured) return null;
  for (const [df, dr] of dirs) {
    const mid: Array<{ square: Square; piece: PieceSymbol; mine: boolean }> = [];
    for (let f = fileOf(m.to) + df, r = rankOf(m.to) + dr; onBoard(f, r); f += df, r += dr) {
      const s = sq(f, r); const c = after.get(s);
      if (!c) continue;
      if (c.color !== m.color && (c.type === 'q' || c.type === 'k') && mid.length >= 1 && mid.length <= 2 && c.type !== m.piece) {
        // A line the piece already stood on is no new x-ray.
        if (between(m.from, s)?.includes(m.to) || between(m.to, s)?.includes(m.from)) break;
        // A pawn of its own in front that cannot move off the line is no
        // x-ray, it is a wall: at least one piece between must be able to go.
        // One piece of theirs between is a pin, the pin computers' to say.
        if (mid.length === 1 && !mid[0].mine) break;
        // Pawns alone between is a wall, not an x-ray (Qe1 behind e4 and e5).
        if (mid.every((x) => x.piece === 'p')) break;
        return { kind: 'lineUp', piece: m.piece, target: { square: s, piece: c.type }, between: mid };
      }
      mid.push({ square: s, piece: c.type, mine: c.color === m.color });
      if (mid.length > 2) break;
    }
  }
  return null;
}

// ── unpin ─────────────────────────────────────────────────────────────────
export function unpin(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece === 'p') return null;
  const them = other(m.color);
  // THE PINNER TAKEN (merged from the fundamentals' "unpins", 2026-12-07 dedupe):
  // the move captures the piece that pinned one of the mover's to its king or
  // queen, read by the one pin finder.
  if (m.captured) {
    for (const p of findPins(before)) {
      const [pinner, pinnedSq, behindSq] = p.involvedSquares as Square[];
      if (pinner !== m.to || pinnedSq === m.from) continue;
      const pn = before.get(pinnedSq); const bh = before.get(behindSq); const pr = before.get(pinner);
      if (!pn || !bh || !pr || pn.color !== m.color || !['k', 'q'].includes(bh.type)) continue;
      return { kind: 'unpin', piece: m.piece, pinner: { square: pinner, piece: pr.type }, pinned: { square: pinnedSq, piece: pn.type }, took: true };
    }
  }
  for (const row of before.board()) for (const c of row) {
    if (!c || c.color !== them || !SLIDE[c.type]) continue;
    const line = between(c.square, m.from);
    if (!line || line.length === 0) continue;
    const pieces = line.map((s) => ({ s, p: before.get(s) })).filter((x) => x.p);
    if (pieces.length !== 1) continue;
    const pinned = pieces[0];
    if (!pinned.p || pinned.p.color !== m.color || pinned.p.type === 'p' || pinned.p.type === 'k') continue;
    // The slider must move along this line.
    const diag = Math.abs(fileOf(c.square) - fileOf(m.from)) === Math.abs(rankOf(c.square) - rankOf(m.from));
    if (c.type === 'b' && !diag) continue;
    if (c.type === 'r' && diag) continue;
    // A real pin: the piece behind is worth more than the pinned one.
    if (m.piece !== 'k' && MATERIAL_VALUE[m.piece] <= MATERIAL_VALUE[pinned.p.type]) continue;
    // After the move nothing of worth stands behind the pinned piece on that line.
    const df = Math.sign(fileOf(m.from) - fileOf(c.square)); const dr = Math.sign(rankOf(m.from) - rankOf(c.square));
    let behind: PieceSymbol | null = null;
    for (let f = fileOf(pinned.s) + df, r = rankOf(pinned.s) + dr; onBoard(f, r); f += df, r += dr) {
      const x = after.get(sq(f, r));
      if (x) { if (x.color === m.color) behind = x.type; break; }
    }
    if (behind && MATERIAL_VALUE[behind] > MATERIAL_VALUE[pinned.p.type] || behind === 'k') continue;
    return { kind: 'unpin', piece: m.piece, pinner: { square: c.square, piece: c.type }, pinned: { square: pinned.s, piece: pinned.p.type } };
  }
  return null;
}

// ── queenOut ──────────────────────────────────────────────────────────────
function queenReach(board: Chess, at: Square, color: Color): number {
  const b = asMover(board.fen(), color);
  if (!b) return 0;
  return b.moves({ verbose: true }).filter((x) => x.from === at).length;
}
function minorsHome(board: Chess, color: Color): number {
  const home: readonly string[] = [...homeSquaresOf('n', color), ...homeSquaresOf('b', color)];
  return home.filter((s) => { const c = board.get(s as Square); return !!c && c.color === color && (c.type === 'n' || c.type === 'b'); }).length;
}
function queenOut(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece !== 'q' || m.captured) return null;
  if (m.from !== (m.color === 'w' ? 'd1' : 'd8')) return null;
  // Past the opening: the minor pieces are out, so the queen comes last.
  if (minorsHome(before, m.color) > 0) return null;
  // Forward, off the back rank, and seeing more of the board than from home.
  if (m.to[1] === m.from[1] || queenReach(after, m.to, m.color) <= queenReach(before, m.from, m.color)) return null;
  return { kind: 'queenOut', from: m.from };
}

// ── pressure ──────────────────────────────────────────────────────────────
function pressure(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.captured || m.piece === 'k') return null;
  const them = other(m.color);
  let best: PurposeIdea | null = null;
  for (const row of after.board()) for (const c of row) {
    if (!c || c.color !== them || c.type === 'k') continue;
    if (!after.attackers(c.square, m.color).includes(m.to)) continue;
    const atk = after.attackers(c.square, m.color).length;
    const guards = after.attackers(c.square, them);
    if (atk < 2 || atk !== guards.length) continue;
    if (before.attackers(c.square, m.color).length >= atk) continue;
    // HELD ONLY WHILE EVERY GUARD STAYS: take any one guard away and the
    // legal exchange wins it (`legalSeeGainFor`). A king guard is not counted
    // as one that could leave.
    const fen = after.fen();
    const drops = guards.every((g) => {
      if (after.get(g)?.type === 'k') return true;
      const b = new Chess(fen);
      b.remove(g);
      try { return legalSeeGainFor(b.fen(), c.square, m.color) >= 1; } catch { return false; }
    });
    if (!drops) continue;
    if (!best || (best.kind === 'pressure' && MATERIAL_VALUE[c.type] > MATERIAL_VALUE[best.target.piece])) best = { kind: 'pressure', target: { square: c.square, piece: c.type }, attackers: atk };
  }
  return best;
}

// ── twoThreats ────────────────────────────────────────────────────────────
const THREAT_GAIN = 100;
const SECOND_THREAT_GAIN = 50;
function twoThreats(before: Chess, after: Chess, mover: Color, reads: { after: readonly AnalysisLine[]; passAfter: readonly AnalysisLine[] }): PurposeIdea | null {
  const a0 = reads.after[0];
  // A threat the move MADE: the same capture or check was not already on the
  // board before the move (same piece, same target square, same victim). Two
  // threats that both stood before are not the move's purpose.
  const stood = new Set<string>();
  for (const x of before.moves({ verbose: true })) {
    if (x.color !== mover) continue;
    if (!x.captured && !x.san.includes('+')) continue;
    stood.add(`${x.from}${x.to}${x.captured ?? ''}${x.san.includes('+') ? '+' : ''}`);
  }
  if (!a0 || reads.passAfter.length < 2) return null;
  const base = valueFor(a0, mover);
  const again = asMover(after.fen(), mover);
  if (!again || again.inCheck()) return null;
  const found: Array<{ san: string; gain: number; piece: Square; target: Square; isNew: boolean }> = [];
  for (const l of reads.passAfter) {
    const u = l.moves[0];
    if (!u) continue;
    const p = playUci(again.fen(), u);
    if (!p || !(p.move.captured || p.board.inCheck())) continue;
    const gain = valueFor(l, mover) - base;
    // Two threats are two TARGETS: both hitting one piece are met by moving
    // it (fxe5: exf6 and Bxf6 both go after the knight on f6).
    if (gain < SECOND_THREAT_GAIN || found.some((x) => x.piece === p.move.from || x.target === p.move.to)) continue;
    const isNew = !stood.has(`${p.move.from}${p.move.to}${p.move.captured ?? ''}${p.board.inCheck() ? '+' : ''}`);
    found.push({ san: p.move.san, gain, piece: p.move.from, target: p.move.to, isNew });
  }
  if (!found.some((x) => x.isNew)) return null;
  if (found.length < 2 || Math.max(...found.map((x) => x.gain)) < THREAT_GAIN) return null;
  // "ONE MOVE CANNOT MEET BOTH" IS A CLAIM ABOUT THEIR BEST REPLY (Danya v4,
  // …Qb4 against Bc4 and d4: b3 guards the bishop and d4 still holds three
  // guards, so one move meets both). After the engine's best reply a threat
  // still stands when the line's next move is that threat, or the capture is
  // still there and the legal exchange still wins on its square.
  const reply = a0.moves[0] ? playUci(after.fen(), a0.moves[0]) : null;
  if (!reply) return null;
  const nextMove = a0.moves[1] ?? '';
  const stillStands = found.some((x) => {
    if (nextMove.slice(0, 4) === `${x.piece}${x.target}`) return true;
    const cap = reply.board.get(x.target);
    const own = reply.board.get(x.piece);
    if (!cap || cap.color === mover || !own || own.color !== mover) return false;
    if (!reply.board.attackers(x.target, mover).includes(x.piece)) return false;
    try { return legalSeeGainFor(reply.board.fen(), x.target, mover) >= 1; } catch { return false; }
  });
  if (!stillStands) return null;
  found.sort((x, y) => y.gain - x.gain);
  return { kind: 'twoThreats', threats: found.slice(0, 2).map((x) => x.san) };
}

// ── savesLeavesTwo ────────────────────────────────────────────────────────
function savesLeavesTwo(before: Chess, after: Chess, m: Move, reads: { after: readonly AnalysisLine[] }): PurposeIdea | null {
  if (m.captured || m.piece === 'p' || m.piece === 'k' || after.inCheck()) return null;
  const them = other(m.color);
  const winnable = (b: Chess, sq: Square, by: Color): boolean => { try { return legalSeeGainFor(b.fen(), sq, by) >= 1; } catch { return false; } };
  // The piece was winnable where it stood, and is not where it went.
  if (!winnable(before, m.from, them) || winnable(after, m.to, them)) return null;
  const loose = after.board().flat().filter((c): c is NonNullable<typeof c> => !!c && c.color === them && c.type !== 'p' && c.type !== 'k')
    .filter((c) => winnable(after, c.square, m.color)).map((c) => ({ square: c.square, piece: c.type }));
  if (loose.length < 2) return null;
  // ONE MUST FALL: after their best reply, one of them can still be won.
  const u = reads.after[0]?.moves[0];
  const r = u ? playUci(after.fen(), u) : null;
  if (!r) return null;
  if (!loose.some((x) => { const c = r.board.get(x.square); return !!c && c.color === them && c.type === x.piece && winnable(r.board, x.square, m.color); })) return null;
  return { kind: 'savesLeavesTwo', piece: m.piece, from: m.from, loose };
}

// ── kickSafe ──────────────────────────────────────────────────────────────
function kickSafe(after: Chess, m: Move): PurposeIdea | null {
  if ((m.piece !== 'b' && m.piece !== 'n') || m.captured) return null;
  if (m.from[1] !== (m.color === 'w' ? '1' : '8')) return null;
  const them = other(m.color);
  const their = asMover(after.fen(), them);
  if (!their) return null;
  const kicks: Array<{ san: string; to: Square; cover: Square }> = [];
  for (const x of their.moves({ verbose: true })) {
    // A kick is a cheaper piece, or a knight on a bishop; a knight on a
    // knight is a trade offer, not a kick.
    if (x.captured || (x.piece !== 'n' && x.piece !== 'p') || x.piece === m.piece) continue;
    const t = new Chess(their.fen()); t.move(x.san);
    if (!t.attackers(m.to, them).includes(x.to)) continue;
    const cover = after.attackers(x.to, m.color).find((s) => after.get(s)?.type === 'p');
    // One kick the pawns do not cover and the square is not safe at all.
    if (!cover) return null;
    kicks.push({ san: x.san, to: x.to, cover });
  }
  if (kicks.length === 0) return null;
  return { kind: 'kickSafe', piece: m.piece, square: m.to, kicks };
}


// ── room, read off the board (no line) ────────────────────────────────────
/** The move empties `m.from`; a bishop, rook or queen of the mover that
 *  could not reach it before can step onto it now, the square is safe (no
 *  enemy attacker, or every attacker is worth at least the piece and the
 *  square is guarded), and from it the piece bears on a square beside the
 *  enemy king that it does not bear on from where it stands. */
function roomAim(fenBefore: string, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece === 'k' || m.captured || after.inCheck()) return null;
  const me = asMover(after.fen(), m.color);
  const was = asMover(fenBefore, m.color);
  if (!me || !was) return null;
  const legalBefore = new Set(was.moves({ verbose: true }).map((x) => `${x.from}${x.to}`));
  for (const x of me.moves({ verbose: true })) {
    // The moved piece stepping back to where it came from is no room made
    // (…Qe6 'clears e7 for their queen': Qe7 is just the queen going back).
    if (x.from === m.to || x.to !== m.from || x.captured || !'brq'.includes(x.piece) || legalBefore.has(`${x.from}${x.to}`)) continue;
    if (kingAim(me, x.from, m.color)) continue;
    const t = new Chess(me.fen()); t.move({ from: x.from, to: x.to });
    const hitters = t.attackers(x.to, other(m.color));
    const worth = MATERIAL_VALUE[x.piece];
    if (hitters.length && (t.attackers(x.to, m.color).length === 0 || hitters.some((h) => MATERIAL_VALUE[occupant(t, h).type] < worth))) continue;
    const aim = kingAim(t, x.to, m.color);
    if (!aim) continue;
    return { kind: 'room', vacated: m.from, follow: { san: x.san, piece: x.piece, from: x.from, to: x.to }, next: false, point: { kind: 'king', square: aim } };
  }
  return null;
}







// ── closeButWeakens ───────────────────────────────────────────────────────
const CLOSE_CP = 30;
/** A CLOSE TRY THAT LEAVES A WEAKNESS (his "…h5 might limit losses but is
 *  ugly"): a pawn push priced by the one named-move read within CLOSE_CP of
 *  the best move of the fan (candidateWhy 'close'), which takes the only pawn
 *  guard away from another pawn of the mover's. */
function closeButWeakens(fenBefore: string, before: Chess, after: Chess, m: Move, reads: { before: readonly AnalysisLine[] }): PurposeIdea | null {
  if (m.piece !== 'p' || m.captured || reads.before.length < 2) return null;
  const price = namedMovePrice(fenBefore, m.san, [reads.before]);
  const top = reads.before[0];
  if (!price || !top || top.moves[0] === price.uci) return null;
  const cost = valueFor(top, m.color) - price.moverCp;
  if (cost > CLOSE_CP) return null;
  const pawnGuards = (b: Chess, s: Square): number => b.attackers(s, m.color).filter((a) => b.get(a)?.type === 'p').length;
  for (const p of before.board().flat()) {
    if (!p || p.type !== 'p' || p.color !== m.color || p.square === m.from) continue;
    if (!before.attackers(p.square, m.color).includes(m.from)) continue;
    if (pawnGuards(before, p.square) === 1 && pawnGuards(after, p.square) === 0) {
      const best = new Chess(fenBefore).move({ from: top.moves[0].slice(0, 2), to: top.moves[0].slice(2, 4), promotion: top.moves[0][4] }).san;
      return { kind: 'closeButWeakens', costCp: Math.max(0, Math.round(cost)), best, loose: p.square };
    }
  }
  return null;
}

// ── tradesRouter ──────────────────────────────────────────────────────────
const KNIGHT_STEPS: ReadonlyArray<readonly [number, number]> = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
/** THE PROPHYLACTIC TRADE (his "Black took on f3 fearing Nh4-f5"): the move
 *  captures an enemy knight that, on the board before, had a two-jump route
 *  over empty squares to a square no pawn of the mover's hits, from which it
 *  would attack a square beside the mover's king it does not attack now. */
function tradesRouter(before: Chess, m: Move): PurposeIdea | null {
  if (m.captured !== 'n' || m.piece === 'k') return null;
  const king = kingSquare(before, m.color);
  if (!king) return null;
  const zone = new Set(kingZone(before, m.color));
  const n = m.to;
  const hits = (from: Square): Square[] => KNIGHT_STEPS.map(([df, dr]) => [fileOf(from) + df, rankOf(from) + dr] as const).filter(([f, r]) => onBoard(f, r)).map(([f, r]) => sq(f, r));
  const pawnHit = (s: Square): boolean => before.attackers(s, m.color).some((a) => before.get(a)?.type === 'p');
  if (hits(n).some((s) => zone.has(s))) return null;
  for (const a of hits(n)) {
    if (before.get(a) || pawnHit(a)) continue;
    for (const b of hits(a)) {
      if (b === n || before.get(b) || pawnHit(b)) continue;
      if (hits(b).some((s) => zone.has(s))) return { kind: 'tradesRouter', knight: n, route: [a, b], king };
    }
  }
  return null;
}

// ── guardsRookFile ────────────────────────────────────────────────────────
/** THE ROOK GUARDED BEFORE THE FILE OPENS (his "Bb7 would protect a8 so …a6
 *  works"): the moved piece newly guards a rook of the mover on its home
 *  rank, and down that rook's file an enemy rook or queen faces it with only
 *  pawns between, one of each side — a pawn trade opens the file onto it. */
function guardsRookFile(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece === 'k' || m.piece === 'p' || m.captured) return null;
  const home = m.color === 'w' ? 0 : 7;
  for (let f = 0; f < 8; f += 1) {
    const rs = sq(f, home); const rook = after.get(rs);
    if (!rook || rook.type !== 'r' || rook.color !== m.color) continue;
    if (!after.attackers(rs, m.color).includes(m.to) || before.attackers(rs, m.color).includes(m.from)) continue;
    if (before.attackers(rs, m.color).length > 0) continue;
    const d = m.color === 'w' ? 1 : -1;
    let mine = 0; let theirs = 0; let enemy: { square: Square; piece: PieceSymbol } | null = null;
    for (let r = home + d; r >= 0 && r < 8; r += d) {
      const p = after.get(sq(f, r));
      if (!p) continue;
      if (p.type === 'p') { if (p.color === m.color) mine += 1; else theirs += 1; continue; }
      if (p.color !== m.color && (p.type === 'r' || p.type === 'q')) enemy = { square: sq(f, r), piece: p.type };
      break;
    }
    if (enemy && mine === 1 && theirs === 1) return { kind: 'guardsRookFile', rook: rs, enemy, file: rs[0] };
  }
  return null;
}

// ── takesRetreat ──────────────────────────────────────────────────────────
const centreDist = (s: Square): number => Math.min(...['d4', 'e4', 'd5', 'e5'].map((c) => Math.max(Math.abs(fileOf(s) - fileOf(c)), Math.abs(rankOf(s) - rankOf(c)))));
/** A knight's square is stable when no enemy pawn hits it and none can with
 *  one push. */
function stableSquare(b: Chess, s: Square, color: Color): boolean {
  const them = other(color); const d = them === 'w' ? 1 : -1;
  for (const df of [-1, 1]) for (const back of [1, 2]) {
    const f = fileOf(s) + df; const r = rankOf(s) - d * back;
    if (!onBoard(f, r)) continue;
    const p = b.get(sq(f, r));
    if (!p || p.type !== 'p' || p.color !== them) continue;
    if (back === 1) return false;
    const mid = sq(f, r + d);
    if (!b.get(mid)) return false;
  }
  return true;
}
/** The knight's retreats after the kick: safe squares, best first (stable,
 *  then nearest the centre). */
function retreats(b: Chess, from: Square, color: Color): Square[] {
  const me = asMover(b.fen(), color);
  if (!me) return [];
  const out: Square[] = [];
  for (const x of me.moves({ verbose: true })) {
    if (x.from !== from || x.captured) continue;
    const t = new Chess(me.fen()); t.move({ from: x.from, to: x.to });
    if (t.attackers(x.to, other(color)).length) continue;
    out.push(x.to);
  }
  return out.sort((a, c) => Number(stableSquare(b, c, color)) - Number(stableSquare(b, a, color)) || centreDist(a) - centreDist(c));
}
/** THE RETREAT TAKEN (his "…d5 after c3 sends the knight to a worse square"):
 *  a quiet pawn move onto the best retreat of the mover's own central knight,
 *  when an enemy pawn push can then hit that knight — after the kick its best
 *  square is worse (unstable, or farther from the centre). A try's read. */
function takesRetreat(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece !== 'p' || m.captured) return null;
  const them = other(m.color);
  for (const n of after.board().flat()) {
    if (!n || n.type !== 'n' || n.color !== m.color || centreDist(n.square) > 0) continue;
    const t0 = asMover(after.fen(), them);
    if (!t0) return null;
    for (const k of t0.moves({ verbose: true })) {
      if (k.piece !== 'p' || k.captured) continue;
      const ka = new Chess(t0.fen()); ka.move({ from: k.from, to: k.to });
      if (!ka.attackers(n.square, them).includes(k.to)) continue;
      // The same kick without the pawn move: where the knight would go.
      const kb0 = asMover(before.fen(), them);
      if (!kb0) continue;
      let kb: Chess;
      try { kb = new Chess(kb0.fen()); kb.move({ from: k.from, to: k.to }); } catch { continue; }
      const was = retreats(kb, n.square, m.color);
      const now = retreats(ka, n.square, m.color);
      if (was[0] !== m.to || now.length === 0) continue;
      const q = (b: Chess, s: Square): [number, number] => [stableSquare(b, s, m.color) ? 0 : 1, centreDist(s)];
      const [a1, a2] = q(kb, m.to); const [b1, b2] = q(ka, now[0]);
      if (b1 < a1 || (b1 === a1 && b2 <= a2)) continue;
      const best = now.filter((s) => q(ka, s)[0] === b1 && q(ka, s)[1] === b2);
      return { kind: 'takesRetreat', knight: n.square, square: m.to, kick: k.san, left: best };
    }
  }
  return null;
}

// ── wrongWing ─────────────────────────────────────────────────────────────
const WRONG_WING_CP = 50;
/** The move makes long castling legal next (it was not before) while short
 *  castling is legal now, and the fan before rates short castling at least
 *  WRONG_WING_CP above the move played (its own line, or the read after it). */
function wrongWing(fenBefore: string, after: Chess, m: Move, reads: { before: readonly AnalysisLine[]; after: readonly AnalysisLine[]; weigh?: PurposeInput['weigh'] }): PurposeIdea | null {
  if (m.piece === 'k' || m.san.startsWith('O-O')) return null;
  const was = asMover(fenBefore, m.color); const now = asMover(after.fen(), m.color);
  if (!was || !now) return null;
  const long = (b: Chess): boolean => b.moves({ verbose: true }).some((x) => x.isQueensideCastle());
  const short = was.moves({ verbose: true }).find((x) => x.isKingsideCastle());
  if (!short || long(was) || !long(now)) return null;
  // Both moves in ONE search when the fan holds them (castling and the move
  // read side by side): two separate reads of a board differ by a few
  // centipawns, enough to cross the bar either way (475QvJRimkI#240, …Qc7:
  // 49 or 53 off the two reads after it, 97 in the fan). Else the fan before
  // and the read after the move.
  const at = (ls: ReadonlyArray<WeighLine>, from: string, to: string) => ls.find((l) => l.moves[0]?.slice(0, 4) === `${from}${to}`);
  const fanShort = reads.weigh ? at(reads.weigh, short.from, short.to) : undefined;
  const fanPlayed = reads.weigh ? at(reads.weigh, m.from, m.to) : undefined;
  const sl = fanShort && fanPlayed ? fanShort : at(reads.before, short.from, short.to);
  const played = fanShort && fanPlayed ? fanPlayed : (at(reads.before, m.from, m.to) ?? reads.after[0]);
  if (!sl || !played) return null;
  const cost = valueFor(sl as AnalysisLine, m.color) - valueFor(played as AnalysisLine, m.color);
  if (cost < WRONG_WING_CP) return null;
  return { kind: 'wrongWing', castle: short.san, costCp: cost };
}

// ── releasesTension ───────────────────────────────────────────────────────
function pawnHitsAt(b: Chess, at: Square, color: Color, want: (t: PieceSymbol) => boolean): Square | null {
  const d = color === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const f = fileOf(at) + df; const r = rankOf(at) + d;
    if (!onBoard(f, r)) continue;
    const t = b.get(sq(f, r));
    if (t && t.color !== color && want(t.type)) return sq(f, r);
  }
  return null;
}
/** A quiet pawn push that hits an enemy piece, where the pawn on its old
 *  square pressed an enemy pawn and on its new square presses none. */
function releasesTension(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.piece !== 'p' || m.captured || m.promotion) return null;
  const released = pawnHitsAt(before, m.from, m.color, (t) => t === 'p');
  if (!released || pawnHitsAt(after, m.to, m.color, (t) => t === 'p')) return null;
  const k = pawnHitsAt(after, m.to, m.color, (t) => t !== 'p' && t !== 'k');
  if (!k) return null;
  return { kind: 'releasesTension', kicked: { square: k, piece: occupant(after, k).type }, released };
}

// ── handover ──────────────────────────────────────────────────────────────
function handover(before: Chess, after: Chess, m: Move, line: readonly string[]): PurposeIdea | null {
  // A king step or castling is the king's own business, never a guard handed over.
  if (m.captured || m.piece === 'k' || line.length < 2) return null;
  const r = play(after.fen(), line[0]);
  if (!r || r.board.inCheck()) return null;
  const n = play(r.board.fen(), line[1]);
  if (!n || n.move.captured || n.move.from === m.to) return null;
  const leaver = n.move;
  const them = other(m.color);
  for (const row of r.board.board()) for (const c of row) {
    if (!c || c.color !== m.color || c.type === 'k') continue;
    const guards = r.board.attackers(c.square, m.color);
    if (!guards.includes(m.to) || !guards.includes(leaver.from) || before.attackers(c.square, m.color).includes(m.from)) continue;
    const atk = r.board.attackers(c.square, them).length;
    if (atk === 0) continue;
    // After the leaver goes, the unit is still held, and without the move's
    // guard it would be hit as often as it is guarded.
    const left = n.board.attackers(c.square, m.color).length;
    if (left < atk || left - 1 > atk) continue;
    return { kind: 'handover', target: { square: c.square, piece: c.type }, by: { square: r.board.attackers(c.square, them)[0], piece: occupant(r.board, r.board.attackers(c.square, them)[0]).type }, leaver: { from: leaver.from, to: leaver.to, piece: leaver.piece } };
  }
  return null;
}

// ── kingOffLine ───────────────────────────────────────────────────────────
const KING_STEP_GAP = 30;
function kingOffLine(fenBefore: string, after: Chess, m: Move, reads: { before: readonly AnalysisLine[]; after: readonly AnalysisLine[] }): PurposeIdea | null {
  if (m.piece === 'k') return null;
  const u = reads.after[0]?.moves[0];
  if (!u) return null;
  const r = playUci(after.fen(), u);
  if (!r || !SLIDE[r.move.piece] || r.move.captured || r.board.inCheck()) return null;
  const king = kingSquare(r.board, m.color);
  if (!king) return null;
  const ray = between(r.move.to, king);
  if (!ray) return null;
  const diag = Math.abs(fileOf(king) - fileOf(r.move.to)) === Math.abs(rankOf(king) - rankOf(r.move.to));
  if ((r.move.piece === 'b' && !diag) || (r.move.piece === 'r' && diag)) return null;
  const occ = ray.map((s) => ({ s, p: r.board.get(s) })).filter((x) => x.p);
  if (occ.length !== 1 || !occ[0].p || occ[0].p.color !== m.color) return null;
  const pinned = { square: occ[0].s, piece: occ[0].p.type };
  // A king move of the fan before, as good as the move played, off that line.
  const mover = m.color;
  // The move played is priced by its own line in the fan, or by the read
  // after it (the other side's best reply, same score).
  const played = reads.before.find((l) => l.moves[0]?.slice(0, 4) === `${m.from}${m.to}`) ?? reads.after[0];
  if (!played) return null;
  const pv = valueFor(played, mover);
  for (const l of reads.before) {
    const k = l.moves[0];
    if (!k || k.slice(0, 2) !== king) continue;
    if (valueFor(l, mover) < pv - KING_STEP_GAP) continue;
    if (sameRay(r.move.to, k.slice(2, 4) as Square, king)) continue;
    const km = playUci(fenBefore, k);
    if (!km) continue;
    const line: 'diagonal' | 'file' | 'rank' = diag ? 'diagonal' : fileOf(king) === fileOf(r.move.to) ? 'file' : 'rank';
    return { kind: 'kingOffLine', reply: r.move.san, pinned, king, kingMove: km.move.san, line };
  }
  return null;
}
function sameRay(from: Square, to: Square, king: Square): boolean {
  const b = between(from, to);
  return b !== null && (b.includes(king) || between(from, king)?.includes(to) === true);
}

// ── the alternatives of the same worth ──────────────────────────────────────
const SAME_WORTH_CP = 30;
/** The fan's moves within a whisker of the move played (the move's own line,
 *  or the read after it), each with the board it makes. */
function sameWorth(fenBefore: string, m: Move, reads: { before: readonly AnalysisLine[]; after: readonly AnalysisLine[] }): Array<{ uci: string; board: Chess; move: Move }> {
  const played = reads.before.find((l) => l.moves[0]?.slice(0, 4) === `${m.from}${m.to}`) ?? reads.after[0];
  if (!played) return [];
  const pv = valueFor(played, m.color);
  const out: Array<{ uci: string; board: Chess; move: Move }> = [];
  for (const l of reads.before) {
    const u = l.moves[0];
    if (!u || u.slice(0, 4) === `${m.from}${m.to}` || Math.abs(valueFor(l, m.color) - pv) > SAME_WORTH_CP) continue;
    const p = playUci(fenBefore, u);
    if (p) out.push({ uci: u, ...p });
  }
  return out;
}

/** THE OTHER RECAPTURE (his "gxf3 would reinforce e4"): a capture with a
 *  pawn capture on the same square as good, and that pawn would then guard a
 *  unit of the mover's the other side attacks, which the move played does not. */
function otherRecapture(fenBefore: string, after: Chess, m: Move, reads: { before: readonly AnalysisLine[]; after: readonly AnalysisLine[] }): PurposeIdea | null {
  if (!m.captured) return null;
  for (const alt of sameWorth(fenBefore, m, reads)) {
    if (alt.move.to !== m.to || !alt.move.captured || alt.move.piece !== 'p') continue;
    const them = other(m.color);
    for (const row of alt.board.board()) for (const c of row) {
      if (!c || c.color !== m.color || c.type === 'k' || c.square === m.to) continue;
      if (!alt.board.attackers(c.square, m.color).includes(m.to)) continue;
      const by = alt.board.attackers(c.square, them)[0];
      if (!by) continue;
      // The move played does not guard it from that square.
      if (after.attackers(c.square, m.color).includes(m.to)) continue;
      return { kind: 'otherRecapture', alt: alt.move.san, guards: { square: c.square, piece: c.type }, by: { square: by, piece: occupant(alt.board, by).type } };
    }
  }
  return null;
}

/** THE GUARD KEPT HOME (his "Re1 keeps the queen home guarding d4"): a move
 *  of the same worth would have moved a guard of an attacked unit off it and
 *  left that unit hit more often than guarded; the move played leaves it on
 *  guard. */
function keepsGuard(fenBefore: string, after: Chess, m: Move, reads: { before: readonly AnalysisLine[]; after: readonly AnalysisLine[] }): PurposeIdea | null {
  const them = other(m.color);
  for (const alt of sameWorth(fenBefore, m, reads)) {
    const g = alt.move.from;
    if (g === m.from || alt.move.captured) continue;
    for (const row of after.board()) for (const c of row) {
      if (!c || c.color !== m.color || c.type === 'k') continue;
      if (!after.attackers(c.square, m.color).includes(g)) continue;
      const atk = after.attackers(c.square, them);
      if (atk.length === 0 || atk.length > after.attackers(c.square, m.color).length) continue;
      if (alt.board.attackers(c.square, them).length <= alt.board.attackers(c.square, m.color).length) continue;
      // THE GUARD MUST STILL BE NEEDED: when the move played itself adds a
      // guard, the unit is held without this one — the move took the guard
      // over (the handover), it did not keep it home (1671V8LrEwk ply 36: …c6
      // guards d5, so the bishop on e6 is freed, not kept).
      if (after.attackers(c.square, m.color).length - 1 >= atk.length) continue;
      const guard = after.get(g);
      if (!guard) continue;
      return { kind: 'keepsGuard', guard: { square: g, piece: guard.type }, target: { square: c.square, piece: c.type }, attackers: atk.map((a) => ({ square: a, piece: occupant(after, a).type })) };
    }
  }
  return null;
}

/** A pawn of `color` on `at` is passed on `board`: no pawn of the other side
 *  stands ahead of it on its own file or a neighbouring one. */
function isPassed(board: Chess, at: Square, color: Color): boolean {
  const f = fileOf(at); const r = rankOf(at); const dir = color === 'w' ? 1 : -1;
  for (let df = -1; df <= 1; df += 1) {
    for (let rr = r + dir; rr >= 0 && rr < 8; rr += dir) {
      if (!onBoard(f + df, rr)) continue;
      const c = board.get(sq(f + df, rr));
      if (c && c.type === 'p' && c.color !== color) return false;
    }
  }
  return true;
}
/** THE PAWN THAT HOLDS BACK TWO PASSERS: the move guards an own pawn that the
 *  other side attacks and that had no other guard, and with that pawn gone two
 *  of their pawns on neighbouring files, neither passed now, would both be
 *  passed. Queens off. A capture, a pawn move or a pawn the moved piece
 *  already guarded is not this read. */
function stopsPassers(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.captured || m.piece === 'p' || m.piece === 'k') return null;
  // An ending's read: with queens on, a pawn's loss is told by the material and attack computers.
  if (after.board().some((row) => row.some((c) => c?.type === 'q'))) return null;
  const them = other(m.color);
  for (const row of after.board()) for (const c of row) {
    if (!c || c.type !== 'p' || c.color !== m.color) continue;
    const at = c.square;
    if (!after.attackers(at, m.color).includes(m.to) || before.attackers(at, m.color).includes(m.from)) continue;
    if (after.attackers(at, them).length === 0 || before.attackers(at, m.color).length > 0) continue;
    const gone = new Chess(after.fen());
    gone.remove(at);
    const freed: Square[] = [];
    for (const row2 of after.board()) for (const e of row2) {
      if (e && e.type === 'p' && e.color === them && !isPassed(after, e.square, them) && isPassed(gone, e.square, them)) freed.push(e.square);
    }
    for (const a of freed) for (const b of freed) {
      if (a < b && Math.abs(fileOf(a) - fileOf(b)) === 1) return { kind: 'stopsPassers', pawn: at, passers: [a, b] };
    }
  }
  return null;
}

/** THE GAIN the step to the seventh must be worth on the engine's reads. */
const SEVENTH_GAIN_CP = 50;
/** THE ROOK HEADED FOR THE SEVENTH:
 *  with the queens off, a rook move that puts the other side's second rank one
 *  clear step up the rook's file, where it could not get in one move before.
 *  Proven on the engine's reads: with the mover to move again, the best move is
 *  that step, worth SEVENTH_GAIN_CP more than the line where they answer; and
 *  the square is safe (nothing of theirs wins the rook there), where the rook
 *  checks or hits a unit on the rank that nothing guards. */
function seventh(after: Chess, m: Move, afterReads: readonly AnalysisLine[], passAfter: readonly AnalysisLine[]): PurposeIdea | null {
  if (m.piece !== 'r' || m.captured || after.inCheck()) return null;
  if (after.board().some((row) => row.some((c) => c?.type === 'q'))) return null;
  const them = other(m.color);
  const seventhRank = m.color === 'w' ? 6 : 1;
  if (rankOf(m.to) === seventhRank || rankOf(m.from) === seventhRank) return null;
  const to = sq(fileOf(m.to), seventhRank);
  const pass = passAfter[0]; const reply = afterReads[0];
  if (!pass || !reply || pass.moves[0] !== `${m.to}${to}`) return null;
  if (valueFor(pass, m.color) - valueFor(reply, m.color) < SEVENTH_GAIN_CP) return null;
  // Not a square the rook could reach straight away.
  const direct = asMover(m.before, m.color);
  if (!direct || direct.moves({ square: m.from, verbose: true }).some((x) => x.to === to)) return null;
  const probe = asMover(after.fen(), m.color);
  if (!probe) return null;
  let step: Move;
  try { step = probe.move({ from: m.to, to }); } catch { return null; }
  if (step.captured) return null;
  if (legalSeeGainFor(probe.fen(), to, them) > 0) return null;
  const check = probe.inCheck();
  const hits: Array<{ square: Square; piece: PieceSymbol }> = [];
  for (const df of [-1, 1]) {
    for (let f = fileOf(to) + df; f >= 0 && f < 8; f += df) {
      const at = sq(f, seventhRank);
      const c = probe.get(at);
      if (!c) continue;
      if (c.color === them && c.type !== 'k' && probe.attackers(at, them).length === 0) hits.push({ square: at, piece: c.type });
      break;
    }
  }
  if (!check && !hits.length) return null;
  return { kind: 'seventh', side: m.color, step: step.san, to, check, hits };
}

/** THE GUARD FROM BEHIND (his "Re1 defends the pawn more than the bishop"):
 *  a rook or queen moves onto a line behind its own rook or queen, the front
 *  piece guards an own unit along that same line, and the other side hits
 *  that unit at least as often as it was guarded — so the back piece is a
 *  guard that counts. A capture, or a unit the move already guarded from
 *  where it stood, is not this read. */
function backsGuard(before: Chess, after: Chess, m: Move): PurposeIdea | null {
  if (m.captured || (m.piece !== 'r' && m.piece !== 'q')) return null;
  const them = other(m.color);
  let best: PurposeIdea | null = null;
  for (const [df, dr] of SLIDE[m.piece] ?? []) {
    const straight = df === 0 || dr === 0;
    let f = fileOf(m.to) + df; let r = rankOf(m.to) + dr;
    let front: { square: Square; piece: PieceSymbol } | null = null;
    while (onBoard(f, r)) {
      const at = sq(f, r);
      const c = after.get(at);
      if (c) {
        if (!front) {
          if (c.color !== m.color || (straight ? c.type !== 'r' && c.type !== 'q' : c.type !== 'q')) break;
          front = { square: at, piece: c.type };
        } else {
          if (c.color !== m.color || c.type === 'k') break;
          const atk = after.attackers(at, them).length;
          const guards = before.attackers(at, m.color).filter((g) => g !== m.from).length;
          if (atk >= 1 && atk >= guards && guards >= 1 && !before.attackers(at, m.color).includes(m.from)) {
            if (!best || (best.kind === 'backsGuard' && MATERIAL_VALUE[c.type] > MATERIAL_VALUE[best.target.piece])) best = { kind: 'backsGuard', piece: m.piece, front, target: { square: at, piece: c.type }, attackers: atk, guards };
          }
          break;
        }
      }
      f += df; r += dr;
    }
  }
  return best;
}

/** Every purpose the board and the line prove for the move. */
export function purposeIdeas(i: PurposeInput): PurposeIdea[] {
  const p = play(i.fenBefore, i.san.replace(/[!?]+$/, ''));
  if (!p) return [];
  const before = new Chess(i.fenBefore);
  const m = p.move; const after = p.board;
  if (after.isGameOver()) return [];
  const out: PurposeIdea[] = [];
  const push = (x: PurposeIdea | null): void => { if (x && !out.some((o) => o.kind === x.kind)) out.push(x); };
  for (const l of i.lines) { push(roomOrHeads(i.fenBefore, m, after, l)); }
  // THE ROUTE reads every engine line whose reply the opponent would really
  // play (within half a pawn of their best), not the first line only: "the
  // knight goes to a3" is on its way to c4 in the line where they let it.
  {
    const theirBest = i.after[0] ? valueFor(i.after[0], other(m.color)) : null;
    const replyLines = i.after.slice(0, 3).filter((l) => theirBest !== null && valueFor(l, other(m.color)) >= theirBest - 50).flatMap((l) => {
      const c = new Chess(after.fen()); const sans: string[] = [];
      for (const u of l.moves.slice(0, 6)) { try { sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } }
      return sans.length >= 2 ? [sans] : [];
    });
    for (const l of [...i.lines, ...replyLines]) push(route(m, after, l));
  }
  push(roomAim(i.fenBefore, after, m));
  push(lineUp(after, m));
  push(unpin(before, after, m));
  push(queenOut(before, after, m));
  push(aimsKing(before, after, m));
  push(clearsLine(after, m));
  push(pressure(before, after, m));
  push(twoThreats(before, after, m.color, i));
  push(savesLeavesTwo(before, after, m, i));
  push(kickSafe(after, m));
  for (const l of i.lines) push(handover(before, after, m, l));
  push(wrongWing(i.fenBefore, after, m, i));
  push(takesRetreat(before, after, m));
  push(guardsRookFile(before, after, m));
  push(tradesRouter(before, m));
  push(closeButWeakens(i.fenBefore, before, after, m, i));
  push(releasesTension(before, after, m));
  push(kingOffLine(i.fenBefore, after, m, i));
  push(otherRecapture(i.fenBefore, after, m, i));
  push(keepsGuard(i.fenBefore, after, m, i));
  push(backsGuard(before, after, m));
  push(seventh(after, m, i.after, i.passAfter));
  push(stopsPassers(before, after, m));
  return out;
}

/** The squares a purpose is about (lit on the board). */
export function purposeSquares(x: PurposeIdea): string[] {
  switch (x.kind) {
    case 'room': return [x.vacated, x.follow.to, x.point.square];
    case 'heads': return [x.to, x.square];
    case 'route': return [x.to, ...(x.target ? [x.target.square] : [])];
    case 'lineUp': return [x.target.square, ...x.between.map((b) => b.square)];
    case 'unpin': return [x.pinner.square, x.pinned.square];
    case 'queenOut': return [x.from];
    case 'aimsKing': return [x.pawn, x.king];
    case 'clearsLine': return [x.slider.square, x.target.square, ...x.between.map((b) => b.square)];
    case 'pressure': return [x.target.square];
    case 'twoThreats': return [];
    case 'savesLeavesTwo': return [x.from, ...x.loose.map((l) => l.square)];
    case 'wrongWing': return [];
    case 'takesRetreat': return [x.knight, x.square, ...x.left];
    case 'guardsRookFile': return [x.rook, x.enemy.square];
    case 'tradesRouter': return [x.knight, ...x.route, x.king];
    case 'closeButWeakens': return [x.loose];
    case 'releasesTension': return [x.kicked.square, x.released];
    case 'kickSafe': return [x.square, ...x.kicks.flatMap((k) => [k.to, k.cover])];
    case 'handover': return [x.target.square, x.by.square, x.leaver.from, x.leaver.to];
    case 'kingOffLine': return [x.pinned.square, x.king];
    case 'otherRecapture': return [x.guards.square, x.by.square];
    case 'keepsGuard': return [x.guard.square, x.target.square, ...x.attackers.map((a) => a.square)];
    case 'backsGuard': return [x.front.square, x.target.square];
    case 'seventh': return [x.to, ...x.hits.map((h) => h.square)];
    case 'stopsPassers': return [x.pawn, ...x.passers];
  }
}
