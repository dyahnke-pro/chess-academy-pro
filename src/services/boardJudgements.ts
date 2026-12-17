// boardJudgements — THE JUDGEMENTS A STRONG PLAYER SAYS ABOUT A POSITION, READ
// OFF THE BOARD (Danya gold, 2026-12-06: development and time, passivity, a
// healthy structure, a safe king, a threat the engine proves decisive, pressure
// on a wing — each one cut earlier as "a judgement, not a board fact").
//
// Pure chess.js reads plus the engine's reads handed in as data; no words —
// `teachingSentence` writes the sentence. Every read is general (geometry and
// counts, the engine's numbers), and every one is gated to the move that makes
// it NEWS: the move that brings a piece to the lagging king's file, the king
// walk that gives up castling, the capture that opens the position, the move
// that answers a piece at the king, the third step back. A standing state that
// did not change this move is never said.
//
//   developmentLag   a side whose king is still in the middle with pieces at
//                    home, the engine a clear plus for the other side: the move
//                    that brings a heavy piece onto that king's file ("it is
//                    costing them") or the king walk that gives up castling
//                    ("no time to finish developing")
//   wingAtHome       the side well ahead checks while three pieces of one wing
//                    have not moved: work is left
//   passiveTurn      two of the mover's last three moves stepped a minor piece
//                    back, and its minors now crowd its back two ranks
//   soundStructure   a capture that accepts a pawn's offer of tension, with the
//                    capturer's pawns free of any isolated, doubled or backward
//                    pawn afterwards
//   kingSafe         a move that kicks the one enemy minor piece reaching a
//                    square next to the mover's king (their queen still on),
//                    after which no other enemy piece reaches those squares, no rook or queen of theirs looks down
//                    a file at the king, and the engine's best line gives the other
//                    side no check
//   decisiveThreat   the move's threat (the null-move line) starts with a
//                    capture and the engine's line after it is decisive
//   wingPressure     the move adds an attacker on the other side's pawns on one
//                    wing: three or more units hit two or more of them
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { findWeakPawns, findPieceQuality, legalSeeGainFor } from './positionReadingService';
import type { AnalysisLine } from '../types';
import { castleCover } from './kingAttackReads';
import { branchesAt } from './openingBranches';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]);
const relRank = (s: string, side: Color): number => (side === 'w' ? rankOf(s) : 9 - rankOf(s));
const sq = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${String.fromCharCode(97 + f)}${r}` as Square) : null);

/** A score at least this big for one side reads as clearly better. */
export const CLEAR_EDGE_CP = 200;
/** A score at least this big (four pawns) is decisive. */
export const DECISIVE_CP = 400;

function played(fenBefore: string, san: string): { before: Chess; after: Chess; m: ReturnType<Chess['move']> } | null {
  try {
    const before = new Chess(fenBefore);
    const after = new Chess(fenBefore);
    const m = after.move(san);
    return m ? { before, after, m } : null;
  } catch { return null; }
}

function cells(board: Chess): Array<{ square: Square; type: PieceSymbol; color: Color }> {
  return board.board().flat().filter((c): c is NonNullable<typeof c> => !!c);
}

function kingOf(board: Chess, side: Color): Square | null {
  return cells(board).find((c) => c.type === 'k' && c.color === side)?.square ?? null;
}

/** The engine's score in centipawns for `side`, mate as ±10000, or null. */
export function scoreFor(line: AnalysisLine | undefined, side: Color): number | null {
  if (!line) return null;
  const white = line.mate !== null && line.mate !== undefined ? (line.mate > 0 ? 10000 : -10000) : line.evaluation;
  if (typeof white !== 'number' || Number.isNaN(white)) return null;
  return side === 'w' ? white : -white;
}

/** `side`'s pieces still on their starting squares: minors on b/c/f/g of the
 *  back rank and, while the king has not castled, the rooks in the corners. */
function homePieces(board: Chess, side: Color, castled: boolean): Square[] {
  const r = side === 'w' ? 1 : 8;
  const want: Array<[string, PieceSymbol]> = [['b', 'n'], ['g', 'n'], ['c', 'b'], ['f', 'b']];
  if (!castled) want.push(['a', 'r'], ['h', 'r']);
  const out: Square[] = [];
  for (const [f, t] of want) {
    const s = `${f}${r}` as Square;
    const p = board.get(s);
    if (p && p.type === t && p.color === side) out.push(s);
  }
  return out.sort();
}

/** A king that has not castled: on the d-, e- or f-file of its first two ranks. */
const inMiddle = (king: Square, side: Color): boolean => fileOf(king) >= 3 && fileOf(king) <= 5 && relRank(king, side) <= 2;

const canCastle = (board: Chess, side: Color): boolean => {
  const rights = board.fen().split(' ')[2];
  return side === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
};

// ─────────────────────────────── developmentLag ───────────────────────────────
export interface DevelopmentLagRead {
  kind: 'costing' | 'no-time' | 'queen-out' | 'opens';
  /** The side that is behind. */
  side: Color;
  king: Square;
  home: Square[];
  /** 'costing': the heavy piece the move brought onto the king's file. */
  heavy: { square: Square; piece: PieceSymbol; file: string; open: 'open' | 'half-open' } | null;
  /** The engine's score for the other side, in pawns rounded down. */
  edgePawns: number;
  /** 'queen-out': the lagging side's queen, out early while its pieces wait. */
  queen?: Square;
  /** 'opens': the lagging side's own central pawn break (SAN). */
  breakSan?: string;
  /** 'opens': the isolated pawns of each side after the move, when the lagging
   *  side has more — the open centre's second count (6si_sctYAS0#53, his "more
   *  developed and fewer pawn weaknesses"). */
  isolated?: { lag: Square[]; ahead: Square[] };
}

/** Pawns of `side` with no pawn of their own on a file beside them. */
function isolatedPawns(board: Chess, side: Color): Square[] {
  const files = new Set<number>();
  const own: Square[] = [];
  for (const row of board.board()) for (const c of row) if (c && c.type === 'p' && c.color === side) { files.add(fileOf(c.square)); own.push(c.square); }
  return own.filter((s) => !files.has(fileOf(s) - 1) && !files.has(fileOf(s) + 1));
}

/** 'queen-out' speaks only where the engine already favours the developed
 *  side by this much: the principle (develop before the queen goes hunting)
 *  is said where the board agrees with it, never against the engine. */
export const QUEEN_OUT_EDGE_CP = 30;
/** …and the other side has this many more pieces out. */
export const QUEEN_OUT_LEAD = 2;

/** A king's file with no pawn of its own side is open toward it. */
function fileState(board: Chess, file: number, side: Color): 'open' | 'half-open' | null {
  let own = false; let theirs = false;
  for (let r = 1; r <= 8; r += 1) {
    const p = board.get(sq(file, r) as Square);
    if (p?.type === 'p') { if (p.color === side) own = true; else theirs = true; }
  }
  if (own) return null;
  return theirs ? 'half-open' : 'open';
}

export function developmentLag(fenBefore: string, san: string, after: AnalysisLine | undefined): DevelopmentLagRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const mover = p.m.color;
  const make = (side: Color, kind: DevelopmentLagRead['kind'], heavy: DevelopmentLagRead['heavy']): DevelopmentLagRead | null => {
    const king = kingOf(p.after, side);
    if (!king || !inMiddle(king, side)) return null;
    const home = homePieces(p.after, side, false);
    if (home.length < 2 || !home.some((s) => p.after.get(s)?.type !== 'r')) return null;
    const edge = scoreFor(after, other(side));
    if (edge === null || edge < CLEAR_EDGE_CP) return null;
    return { kind, side, king, home, heavy, edgePawns: Math.floor(Math.min(edge, 9900) / 100) };
  };
  // The move brings a rook or queen onto the file of the lagging king.
  if ((p.m.piece === 'r' || p.m.piece === 'q') && !p.m.captured) {
    const king = kingOf(p.after, other(mover));
    if (king && fileOf(p.m.to) === fileOf(king) && fileOf(p.m.from) !== fileOf(king)) {
      const open = fileState(p.after, fileOf(king), mover);
      if (open) return make(other(mover), 'costing', { square: p.m.to as Square, piece: p.m.piece, file: p.m.to[0], open });
    }
  }
  // The lagging side's own king walk that gives up castling.
  if (p.m.piece === 'k' && !p.m.flags.includes('k') && !p.m.flags.includes('q') && canCastle(p.before, mover) && !canCastle(p.after, mover)) {
    return make(mover, 'no-time', null);
  }
  // THE CENTRE OPENED BY THE SIDE BEHIND (6si_sctYAS0 #51/#53, his "…f6
  // opens the centre while Black is behind in development"): the lagging
  // side's own pawn move strikes a centre pawn (takes one or hits one), its
  // king still in the middle with pieces at home, the other king castled —
  // said only where the engine has the other side clearly ahead after it.
  if (p.m.piece === 'p') {
    const CENTRE = ['d4', 'd5', 'e4', 'e5'];
    const hitsCentre = (p.m.captured && CENTRE.includes(p.m.to))
      || CENTRE.some((c) => { const x = p.after.get(c as Square); return !!x && x.type === 'p' && x.color !== mover && p.after.attackers(c as Square, mover).includes(p.m.to as Square); });
    const theirKing = kingOf(p.after, other(mover));
    const castled = !!theirKing && relRank(theirKing, other(mover)) === 1 && 'abcgh'.includes(theirKing[0]);
    if (hitsCentre && castled) {
      const r = make(mover, 'opens', null);
      const lagIso = isolatedPawns(p.after, mover); const aheadIso = isolatedPawns(p.after, other(mover));
      if (r) return { ...r, breakSan: p.m.san, ...(lagIso.length > aheadIso.length ? { isolated: { lag: lagIso, ahead: aheadIso } } : {}) };
    }
  }
  // THE QUEEN OUT, THE PIECES AT HOME (his "a centralised queen plus an
  // undeveloped side means tactics are coming", "you cannot survive as Black
  // without developing"): after any move, a side whose queen has left its
  // back rank while its king is still in the middle and two or more of its
  // minor pieces have not moved, with the engine already a pawn up for the
  // other side.
  for (const side of [other(mover), mover]) {
    const king = kingOf(p.after, side);
    if (!king || !inMiddle(king, side)) continue;
    const back = side === 'w' ? '1' : '8';
    const queen = p.after.board().flat().find((x) => x?.type === 'q' && x.color === side);
    if (!queen || queen.square[1] === back) continue;
    const home = homePieces(p.after, side, false);
    const homeMinors = home.filter((s) => p.after.get(s)?.type !== 'r').length;
    if (homeMinors < 2) continue;
    // THE LEAD IS REAL: the other side has two more pieces out (a castled
    // king counts as one), so the board shows who developed, not an opening
    // whose queen comes out early by design.
    const theirKing = kingOf(p.after, other(side));
    const theirOut = 4 - homePieces(p.after, other(side), true).length + (theirKing && !inMiddle(theirKing, other(side)) ? 1 : 0);
    if (theirOut - (4 - homeMinors) < QUEEN_OUT_LEAD) continue;
    const edge = scoreFor(after, other(side));
    if (edge === null || edge < QUEEN_OUT_EDGE_CP) continue;
    return { kind: 'queen-out', side, king, home, heavy: null, edgePawns: Math.floor(Math.min(edge, 9900) / 100), queen: queen.square };
  }
  return null;
}

// ──────────────────────────────── wingAtHome ─────────────────────────────────
export interface WingAtHomeRead { side: Color; wing: 'queenside' | 'kingside'; home: Square[]; edgePawns: number }

/** The checking side well ahead with three pieces of one wing never moved. */
export function wingAtHome(fenBefore: string, san: string, after: AnalysisLine | undefined): WingAtHomeRead | null {
  const p = played(fenBefore, san);
  if (!p || !p.after.inCheck()) return null;
  const mover = p.m.color;
  if (Number(fenBefore.split(' ')[5]) < 12) return null;
  const edge = scoreFor(after, mover);
  if (edge === null || edge < 300) return null;
  const r = mover === 'w' ? 1 : 8;
  for (const [wing, files] of [['queenside', 'abc'], ['kingside', 'fgh']] as const) {
    const home: Square[] = [];
    for (const f of files) {
      const s = `${f}${r}` as Square;
      const piece = p.after.get(s);
      const want: PieceSymbol = f === 'a' || f === 'h' ? 'r' : f === 'b' || f === 'g' ? 'n' : 'b';
      if (piece && piece.color === mover && piece.type === want) home.push(s);
    }
    if (home.length === 3) return { side: mover, wing, home, edgePawns: Math.floor(Math.min(edge, 9900) / 100) };
  }
  return null;
}

// ──────────────────────────────── passiveTurn ────────────────────────────────
export interface PassiveTurnRead { side: Color; retreats: string[]; back: Square[] }

/** The board `history` reaches, or null when it does not replay to `fenBefore`. */
function replay(history: readonly string[], fenBefore: string): Chess | null {
  try {
    const c = new Chess();
    for (const s of history) c.move(s);
    return c.fen().split(' ')[0] === fenBefore.split(' ')[0] ? c : null;
  } catch { return null; }
}

export function passiveTurn(history: readonly string[], fenBefore: string, san: string): PassiveTurnRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.captured) return null;
  // `history` ends on the board before the move, or on the move itself.
  const game = replay(history, fenBefore) ?? (history.length > 0 ? replay(history.slice(0, -1), fenBefore) : null);
  if (!game) return null;
  const mover = p.m.color;
  const moves = [...game.history({ verbose: true }).filter((m) => m.color === mover).slice(-2), p.m];
  if (moves.length < 3) return null;
  const retreats = moves.filter((m) => (m.piece === 'n' || m.piece === 'b') && !m.captured && relRank(m.to, mover) < relRank(m.from, mover));
  if (retreats.length < 2) return null;
  // Every one of the last three moves stays at home: nothing went forward.
  if (moves.some((m) => m.piece !== 'p' && relRank(m.to, mover) > relRank(m.from, mover))) return null;
  const back = cells(p.after).filter((c) => c.color === mover && (c.type === 'n' || c.type === 'b') && relRank(c.square, mover) <= 2).map((c) => c.square);
  if (back.length < 2 || !retreats.every((m) => back.includes(m.to as Square))) return null;
  return { side: mover, retreats: retreats.map((m) => m.san), back: back.sort() };
}

// ─────────────────────────────── soundStructure ──────────────────────────────
export interface SoundStructureRead { side: Color; pawn: Square; captured: Square }

/** A capture of a pawn that stood in tension with the capturer's own pawn,
 *  leaving the capturer's pawns with no isolated, doubled or backward pawn. */
export function soundStructure(fenBefore: string, san: string): SoundStructureRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.captured !== 'p') return null;
  const mover = p.m.color;
  // The pawn taken was hitting one of the capturer's pawns.
  const hit = cells(p.before).filter((c) => c.color === mover && c.type === 'p' && p.before.attackers(c.square, other(mover)).includes(p.m.to as Square));
  if (hit.length === 0) return null;
  const pawns = cells(p.after).filter((c) => c.color === mover && c.type === 'p');
  if (pawns.length < 5) return null;
  const weak = findWeakPawns(p.after.fen(), mover);
  if (weak.isolated.length + weak.doubled.length + weak.backward.length + weak.leftBehind.length > 0) return null;
  return { side: mover, pawn: hit[0].square, captured: p.m.to as Square };
}

// ──────────────────────────────── ruinedStructure ─────────────────────────────
export interface RuinedStructureRead { side: Color; doubled: string[]; isolated: Square[] }

/** A RUINED PAWN STRUCTURE (Builder b2, r4, his "Black's pawn structure is
 *  somewhat ruined here"): queens off, after the move one side has three or
 *  more weak pawns — isolated pawns, and doubled pawns counted once a file —
 *  while the other side has at most one (`findWeakPawns`, the one reader). */
export function ruinedStructure(fenBefore: string, san: string): RuinedStructureRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const all = cells(p.after);
  if (all.some((c) => c.type === 'q')) return null;
  const weakOf = (side: Color): { doubled: string[]; isolated: Square[]; n: number } => {
    const w = findWeakPawns(p.after.fen(), side);
    const doubled = [...new Set(w.doubled.map((s) => s[0]))].sort();
    const isolated = [...new Set(w.isolated)].filter((s) => !doubled.includes(s[0])).sort() as Square[];
    return { doubled, isolated, n: doubled.length + isolated.length };
  };
  for (const side of ['w', 'b'] as const) {
    const mine = weakOf(side); const theirs = weakOf(other(side));
    if (mine.n >= 3 && theirs.n <= 1) return { side, doubled: mine.doubled, isolated: mine.isolated };
  }
  return null;
}

// ───────────────────────────────── kingSafe ──────────────────────────────────
export interface KingSafeRead { side: Color; king: Square; door: Square; near: Square[] }

const zoneOf = (king: Square): Square[] => {
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) {
    if (!df && !dr) continue;
    const s = sq(fileOf(king) + df, rankOf(king) + dr);
    if (s) out.push(s);
  }
  return out;
};

function zoneAttackers(board: Chess, king: Square, by: Color): Square[] {
  const out = new Set<Square>();
  for (const s of zoneOf(king)) for (const a of board.attackers(s, by)) if (board.get(a)?.type !== 'k' && board.get(a)?.type !== 'p') out.add(a);
  return [...out].sort();
}

/** Does any engine line give `by` a check in its first `plies` plies? */
function lineChecks(fen: string, lines: readonly AnalysisLine[], by: Color, plies: number): boolean {
  for (const l of lines) {
    try {
      const c = new Chess(fen);
      for (const u of l.moves.slice(0, plies)) {
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        if (!m) break;
        if (m.color === by && c.inCheck()) return true;
      }
    } catch { /* a line that does not replay says nothing */ }
  }
  return false;
}

export function kingSafe(fenBefore: string, san: string, after: readonly AnalysisLine[]): KingSafeRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece === 'k' || p.after.inCheck() || after.length === 0) return null;
  const mover = p.m.color;
  const king = kingOf(p.after, mover);
  if (!king || relRank(king, mover) !== 1 || inMiddle(king, mover)) return null;
  // The move answers an enemy minor piece at the king's door: it attacks it.
  const door = zoneAttackers(p.before, king, other(mover));
  if (door.length !== 1 || !['n', 'b'].includes(p.before.get(door[0])?.type ?? '') || p.m.captured) return null;
  if (!p.after.attackers(door[0], mover).includes(p.m.to as Square)) return null;
  // A middlegame king: their queen is still on the board.
  if (!cells(p.after).some((c) => c.color !== mover && c.type === 'q')) return null;
  const near = zoneAttackers(p.after, king, other(mover));
  if (near.some((s) => s !== door[0])) return null;
  // No rook or queen of theirs looks down the king's file or a file beside
  // it: the first piece met walking up from the king's rank is not theirs.
  const dir = mover === 'w' ? 1 : -1;
  for (let df = -1; df <= 1; df += 1) {
    const f = fileOf(king) + df;
    if (f < 0 || f > 7) continue;
    for (let r = rankOf(king) + (df === 0 ? dir : 0); r >= 1 && r <= 8; r += dir) {
      const pc = p.after.get(sq(f, r) as Square);
      if (!pc) continue;
      if (pc.color !== mover && (pc.type === 'r' || pc.type === 'q')) return null;
      break;
    }
  }
  if (lineChecks(p.after.fen(), after.slice(0, 1), other(mover), 8)) return null;
  const edge = scoreFor(after[0], mover);
  if (edge === null || edge < 0) return null;
  return { side: mover, king, door: door[0], near };
}

// ─────────────────────────────── decisiveThreat ──────────────────────────────
/** `desperado`: the move is a capture by a piece that stood attacked, and the threat is a discovery that still lands if they take that piece back (8O4U #147, Qxa8 with Bxg6 behind it). */
export interface DecisiveThreatRead { side: Color; san: string; target: Square; captured: PieceSymbol; mateIn: number | null; edgePawns: number; desperado?: { piece: PieceSymbol; recapture: string } }

export function decisiveThreat(fenBefore: string, san: string, after: AnalysisLine | undefined, passAfter: AnalysisLine | undefined): DecisiveThreatRead | null {
  const p = played(fenBefore, san);
  if (!p || p.after.inCheck() || !passAfter || passAfter.moves.length === 0) return null;
  const mover = p.m.color;
  let threat: ReturnType<Chess['move']>;
  try {
    const parts = p.after.fen().split(' ');
    const pass = new Chess([parts[0], mover, parts[2], '-', '0', parts[5]].join(' '));
    const u = passAfter.moves[0];
    threat = pass.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  } catch { return null; }
  if (!threat || !threat.captured) return null;
  const passCp = scoreFor(passAfter, mover);
  const nowCp = scoreFor(after, mover);
  if (passCp === null || nowCp === null || passCp < DECISIVE_CP || passCp - nowCp < 150) return null;
  const mateIn = passAfter.mate !== null && passAfter.mate !== undefined && (mover === 'w' ? passAfter.mate > 0 : passAfter.mate < 0) ? Math.abs(passAfter.mate) : null;
  // A DESPERADO: the capturing piece stood attacked before it moved, the
  // threat comes from another piece (a discovery), and if they take the
  // capturer back the threat still takes.
  const desperado = ((): DecisiveThreatRead['desperado'] => {
    if (!p.m.captured || threat.from === p.m.to || p.before.attackers(p.m.from as Square, other(mover)).length === 0) return undefined;
    for (const r of p.after.moves({ verbose: true })) {
      if (r.to !== p.m.to) continue;
      const b = new Chess(p.after.fen()); b.move(r.san);
      try { if (b.move({ from: threat.from, to: threat.to, promotion: threat.promotion })?.captured) return { piece: p.m.piece, recapture: `${mover === 'w' ? '…' : ''}${r.san}` }; } catch { /* not legal then */ }
    }
    return undefined;
  })();
  return { side: mover, san: threat.san, target: threat.to as Square, captured: threat.captured, mateIn, edgePawns: Math.floor(Math.min(passCp, 9900) / 100), ...(desperado ? { desperado } : {}) };
}

// ──────────────────────────────── wingPressure ───────────────────────────────
export interface WingPressureRead { side: Color; wing: 'queenside' | 'kingside'; attackers: Square[]; targets: Square[] }

export function wingPressure(fenBefore: string, san: string): WingPressureRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.captured) return null;
  const mover = p.m.color;
  for (const [wing, lo, hi] of [['queenside', 0, 2], ['kingside', 5, 7]] as const) {
    const read = (board: Chess): { attackers: Set<Square>; targets: Square[] } => {
      const attackers = new Set<Square>(); const targets: Square[] = [];
      for (const c of cells(board)) {
        if (c.color === mover || c.type !== 'p' || fileOf(c.square) < lo || fileOf(c.square) > hi) continue;
        const by = board.attackers(c.square, mover).filter((a) => board.get(a)?.type !== 'k');
        if (by.length === 0) continue;
        targets.push(c.square);
        for (const a of by) attackers.add(a);
      }
      return { attackers, targets: targets.sort() };
    };
    const now = read(p.after);
    if (now.attackers.size < 3 || now.targets.length < 2 || !now.attackers.has(p.m.to as Square)) continue;
    const was = read(p.before);
    if (was.attackers.size >= now.attackers.size) continue;
    return { side: mover, wing, attackers: [...now.attackers].sort(), targets: now.targets };
  }
  return null;
}

// ─────────────────────────────── castleHard ──────────────────────────────────
// (Danya gold DqBi8Zt412s#60) A side that still has the right to castle on a
// wing whose crossing square a piece of the other side covers: castling there
// will be hard, even with its own piece still in the way (the knight on g8).
export interface CastleHardRead { side: Color; wing: 'kingside' | 'queenside'; square: Square; by: Square; byPiece: PieceSymbol }

export function castleHard(fenBefore: string, san: string): CastleHardRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  for (const side of [other(p.m.color), p.m.color]) {
    const c = castleCover(p.after.fen(), side)[0];
    if (c) return { side, wing: c.wing === 'k' ? 'kingside' : 'queenside', square: c.square, by: c.by, byPiece: c.byPiece };
  }
  return null;
}

// ────────────────────────────── kingLeftCentre ───────────────────────────────
// (Danya gold DqBi8Zt412s#61) A king step that gives up castling for good with
// both queens on: the king stays in the centre, a weakness for later. `ahead`:
// the engine has the mover level or better (so it is the side with the play).
export interface KingLeftCentreRead { side: Color; king: Square; ahead: boolean }

export function kingLeftCentre(fenBefore: string, san: string, after: AnalysisLine | undefined): KingLeftCentreRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece !== 'k' || p.m.flags.includes('k') || p.m.flags.includes('q')) return null;
  const mover = p.m.color;
  if (!canCastle(p.before, mover) || canCastle(p.after, mover)) return null;
  if (!inMiddle(p.m.to as Square, mover)) return null;
  if (!(['w', 'b'] as const).every((side) => cells(p.after).some((c) => c.type === 'q' && c.color === side))) return null;
  const edge = scoreFor(after, mover);
  return { side: mover, king: p.m.to as Square, ahead: edge !== null && edge >= 0 };
}

// ─────────────────────────────── kingUnderFire ───────────────────────────────
// (Danya gold 91lZ8sfu-XU#63/#79/#151) A castled king two or more enemy pieces
// already hit the squares around, with the engine favouring the attackers by
// half a pawn: that king is under pressure. `locked`: two or more pawn pairs
// stand head to head on the other wing, so the play is all on this one.
export interface KingUnderFireRead { side: Color; king: Square; attackers: Square[]; locked: boolean }

/** Half a pawn for the attackers: the pressure is the engine's, not a count. */
export const UNDER_FIRE_CP = 50;

export function kingUnderFire(fenBefore: string, san: string, after: AnalysisLine | undefined): KingUnderFireRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  let best: KingUnderFireRead | null = null;
  for (const side of ['w', 'b'] as const) {
    const king = kingOf(p.after, side);
    if (!king || inMiddle(king, side) || relRank(king, side) > 2) continue;
    const attackers = zoneAttackers(p.after, king, other(side));
    if (attackers.length < 2) continue;
    const edge = scoreFor(after, other(side));
    if (edge === null || edge < UNDER_FIRE_CP) continue;
    const kingWing = fileOf(king) >= 4 ? [4, 7] : [0, 3];
    const otherWing = kingWing[0] === 4 ? [0, 3] : [4, 7];
    let pairs = 0;
    for (let f = otherWing[0]; f <= otherWing[1]; f += 1) {
      for (let r = 2; r <= 7; r += 1) {
        const lo = p.after.get(sq(f, r) as Square); const hi = p.after.get(sq(f, r + 1) as Square);
        if (lo?.type === 'p' && hi?.type === 'p' && lo.color === 'w' && hi.color === 'b') pairs += 1;
      }
    }
    if (!best || attackers.length > best.attackers.length) best = { side, king, attackers, locked: pairs >= 2 };
  }
  return best;
}

// ─────────────────────────────── kingGuarded ─────────────────────────────────
// (Danya gold DqBi8Zt412s#118) A king that has given up castling and stays in
// the centre, with three or more of its own pieces covering the squares
// around it and no piece of the other side reaching them, the engine level or
// better for it: the pieces stand around the king and keep it safe.
export interface KingGuardedRead { side: Color; king: Square; guards: Square[] }

export function kingGuarded(fenBefore: string, san: string, after: AnalysisLine | undefined): KingGuardedRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  for (const side of [p.m.color, other(p.m.color)]) {
    const king = kingOf(p.after, side);
    if (!king || !inMiddle(king, side) || canCastle(p.after, side)) continue;
    // The other side still has the pieces to attack with: two or more.
    if (cells(p.after).filter((c) => c.color !== side && c.type !== 'p' && c.type !== 'k').length < 2) continue;
    if (zoneAttackers(p.after, king, other(side)).length > 0) continue;
    const guards = new Set<Square>();
    for (const s of zoneOf(king)) for (const a of p.after.attackers(s, side)) if (p.after.get(a)?.type !== 'k' && p.after.get(a)?.type !== 'p') guards.add(a);
    if (guards.size < 3) continue;
    const edge = scoreFor(after, side);
    if (edge === null || edge < 0) continue;
    return { side, king, guards: [...guards].sort() };
  }
  return null;
}

// ─────────────────────────────── castlesToo ──────────────────────────────────
// (Danya gold 91lZ8sfu-XU#34) The move castles to the wing where the other
// king already sits castled: both kings on the same wing.
export interface CastlesTooRead { side: Color; wing: 'kingside' | 'queenside'; king: Square; theirKing: Square }

export function castlesToo(fenBefore: string, san: string): CastlesTooRead | null {
  const p = played(fenBefore, san);
  if (!p || (!p.m.flags.includes('k') && !p.m.flags.includes('q'))) return null;
  const mover = p.m.color;
  const short = p.m.flags.includes('k');
  const theirs = kingOf(p.after, other(mover));
  if (!theirs || relRank(theirs, other(mover)) !== 1 || canCastle(p.after, other(mover))) return null;
  if (short ? fileOf(theirs) < 6 : fileOf(theirs) > 2) return null;
  return { side: mover, wing: short ? 'kingside' : 'queenside', king: p.m.to as Square, theirKing: theirs };
}

// ───────────────────────────── tensionOpensFile ──────────────────────────────
// (Danya gold 91lZ8sfu-XU#74) The side to move can take a pawn with a pawn,
// the other side takes back with a pawn from the capturer's own file, and that
// file is left with no pawn on it: the trade on the board would open it.
export interface TensionOpensFileRead { side: Color; capture: string; recapture: string; square: Square; file: string }

const pawnsOnFile = (board: Chess, f: number): number => {
  let n = 0;
  for (let r = 1; r <= 8; r += 1) if (board.get(sq(f, r) as Square)?.type === 'p') n += 1;
  return n;
};

export function tensionOpensFile(fenBefore: string, san: string): TensionOpensFileRead | null {
  const p = played(fenBefore, san);
  if (!p || p.after.isGameOver()) return null;
  const side = p.after.turn();
  for (const m of p.after.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured !== 'p' || m.flags.includes('e')) continue;
    const t = new Chess(p.after.fen());
    t.move(m.san);
    const back = t.moves({ verbose: true }).find((r) => r.piece === 'p' && r.to === m.to && fileOf(r.from) === fileOf(m.from));
    if (!back) continue;
    t.move(back.san);
    const f = fileOf(m.from);
    if (pawnsOnFile(p.after, f) < 2 || pawnsOnFile(t, f) > 0) continue;
    return { side, capture: m.san, recapture: back.san, square: m.to as Square, file: m.from[0] };
  }
  return null;
}

// ───────────────────────────── fianchettoBlunted ─────────────────────────────
// (Danya gold Mre1JH64oWs#13) A knight-pawn step that empties the fianchetto
// square for the bishop still at home, where the bishop's long diagonal from
// that square first meets a pawn of the other side that is guarded: the
// bishop would bite on it.
export interface FianchettoBluntedRead { side: Color; bishop: Square; square: Square; blocker: Square; guards: Square[] }

export function fianchettoBlunted(fenBefore: string, san: string): FianchettoBluntedRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece !== 'p' || p.m.captured) return null;
  const mover = p.m.color;
  const home = mover === 'w' ? 2 : 7;
  if (rankOf(p.m.from) !== home || (p.m.from[0] !== 'b' && p.m.from[0] !== 'g')) return null;
  const square = p.m.from as Square;
  const bishop = sq(p.m.from[0] === 'b' ? 2 : 5, mover === 'w' ? 1 : 8) as Square;
  const b = p.after.get(bishop);
  if (!b || b.type !== 'b' || b.color !== mover || p.after.get(square)) return null;
  const df = p.m.from[0] === 'b' ? 1 : -1;
  const dr = mover === 'w' ? 1 : -1;
  for (let f = fileOf(square) + df, r = rankOf(square) + dr; sq(f, r); f += df, r += dr) {
    const s = sq(f, r) as Square;
    const x = p.after.get(s);
    if (!x) continue;
    if (x.type !== 'p' || x.color === mover) return null;
    const guards = p.after.attackers(s, other(mover)).sort();
    if (guards.length === 0) return null;
    return { side: mover, bishop, square, blocker: s, guards };
  }
  return null;
}

// ─────────────────────────── fianchettoNoVeto ──────────────────────────────
// (bc8, QVw89_6fh2Y#121, his "just because they fianchetto doesn't mean you
// can't play …e5"): a centre pawn (d/e file) steps onto the long diagonal of
// the other side's fianchettoed bishop (b2/g2, b7/g7), it cannot be won there
// (the exchange on it gains them nothing), and the engine's read after the
// move has the mover no worse than level (−50 or better). On the gold's own
// board, where …e5 simply drops the pawn (+2.4 for White at depth 18), it is
// not said. `blockers`: units between the bishop and the pawn.
export interface FianchettoNoVetoRead { side: Color; pawn: Square; bishop: Square; guards: Square[]; blockers: Square[] }

const FIANCHETTO: Record<Color, Square[]> = { w: ['b2', 'g2'], b: ['b7', 'g7'] };

export function fianchettoNoVeto(fenBefore: string, san: string, line: AnalysisLine | undefined): FianchettoNoVetoRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece !== 'p' || p.m.captured || !'de'.includes(p.m.to[0])) return null;
  const mover = p.m.color;
  const them = other(mover);
  const to = p.m.to as Square;
  const cp = scoreFor(line, mover);
  if (cp === null || cp < -50 || cp >= 5000) return null;
  if (legalSeeGainFor(p.after.fen(), to, them) > 0) return null;
  for (const bishop of FIANCHETTO[them]) {
    const b = p.after.get(bishop);
    if (!b || b.type !== 'b' || b.color !== them) continue;
    const df = Math.sign(fileOf(to) - fileOf(bishop)); const dr = Math.sign(rankOf(to) - rankOf(bishop));
    if (Math.abs(fileOf(to) - fileOf(bishop)) !== Math.abs(rankOf(to) - rankOf(bishop)) || df === 0) continue;
    // the LONG diagonal: b2/g7 on a1–h8, g2/b7 on h1–a8
    const long = (bishop === 'b2' || bishop === 'g7') ? fileOf(to) - rankOf(to) === -1 : fileOf(to) + rankOf(to) === 8;
    if (!long) continue;
    const blockers: Square[] = [];
    for (let f = fileOf(bishop) + df, r = rankOf(bishop) + dr; f !== fileOf(to); f += df, r += dr) {
      const s = sq(f, r);
      if (s && p.after.get(s)) blockers.push(s);
    }
    const guards = p.after.attackers(to, mover).sort();
    // said as "their own" pieces in the way: only when every blocker is theirs
    const own = blockers.every((x) => p.after.get(x)?.color === them);
    return { side: mover, pawn: to, bishop, guards, blockers: own ? blockers : [] };
  }
  return null;
}

// ─────────────────────────────── bishopBoxed ─────────────────────────────────
// (Danya gold Mre1JH64oWs#33) From move 10 on, a bishop whose every diagonal
// step is taken by its own men (or the board's edge): it has no square, its
// own pawns and pieces block it in. Read on the board after the move, both
// sides, the student's first.
// Before move 10 only the bishop still at home that its own QUEEN shuts in
// (gaps-r7, QJ3Y #76: "the queen on e7 blocks the bishop's development"): an
// early queen move in front of a home bishop costs that bishop its game.
export interface BishopBoxedRead { side: Color; bishop: Square; blockers: Square[]; queen: Square | null }

export function bishopBoxed(fenBefore: string, san: string, student: Color): BishopBoxedRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const early = Number(p.after.fen().split(' ')[5]) < 10;
  for (const side of [student, other(student)]) {
    for (const c of cells(p.after)) {
      if (c.color !== side || c.type !== 'b') continue;
      if (early && c.square !== (side === 'w' ? 'c1' : 'c8') && c.square !== (side === 'w' ? 'f1' : 'f8')) continue;
      const blockers: Square[] = [];
      let free = false;
      for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const s = sq(fileOf(c.square) + df, rankOf(c.square) + dr);
        if (!s) continue;
        const x = p.after.get(s);
        if (x && x.color === side) blockers.push(s); else free = true;
      }
      // The pawn-hemmed bad bishop is the shared finder's claim
      // (findPieceQuality 'bad-bishop', 2026-12-08 dedupe): this read keeps only
      // the case it misses, a bishop with no square at all.
      const queen = blockers.find((b) => p.after.get(b)?.type === 'q') ?? null;
      if (early && !queen) continue;
      if (!free && blockers.length > 0 && !findPieceQuality(p.after.fen()).some((q) => q.square === c.square && q.kind === 'bad-bishop')) return { side, bishop: c.square, blockers: blockers.sort(), queen };
    }
  }
  return null;
}

/** A queen's line shut by its own minor piece (358seoKegqA #15, #26): the
 *  first piece on a queen line is its own knight or bishop, and the next
 *  piece past it, on a central square, is one nothing guards: an enemy unit
 *  the queen would hit, or an own unit the queen would guard. */
export interface QueenLineShutRead {
  side: Color;
  queen: Square;
  blocker: Square;
  blockerPiece: 'n' | 'b';
  target: Square;
  targetPiece: PieceSymbol;
  /** The unit past the blocker is the queen's own side's (it would guard it). */
  ownTarget: boolean;
  /** 'file' | 'rank' | 'diagonal' — the line the blocker shuts. */
  line: 'file' | 'rank' | 'diagonal';
}

const CENTRE_ZONE = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5', 'c6', 'd6', 'e6', 'f6']);

export function queenLineShut(fenBefore: string, san: string): QueenLineShutRead[] {
  const p = played(fenBefore, san);
  if (!p || p.after.isCheck()) return [];
  const out: QueenLineShutRead[] = [];
  for (const q of cells(p.after)) {
    if (q.type !== 'q') continue;
    const side = q.color;
    for (const [df, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      let f = fileOf(q.square) + df; let r = rankOf(q.square) + dr;
      let blocker: { square: Square; type: PieceSymbol; color: Color } | null = null;
      let target: { square: Square; type: PieceSymbol; color: Color } | null = null;
      for (let s = sq(f, r); s; f += df, r += dr, s = sq(f, r)) {
        const x = p.after.get(s);
        if (!x) continue;
        if (!blocker) { blocker = { square: s, type: x.type, color: x.color }; continue; }
        target = { square: s, type: x.type, color: x.color };
        break;
      }
      if (!blocker || !target) continue;
      if (blocker.color !== side || (blocker.type !== 'n' && blocker.type !== 'b')) continue;
      if (target.type === 'k' || target.type === 'q' || !CENTRE_ZONE.has(target.square)) continue;
      // Mid-exchange: the unit just captured there, a take-back is the story.
      if (p.m.captured && p.m.to === target.square) continue;
      // Loose: nothing of its own side guards it, so the queen's reach matters.
      if (p.after.attackers(target.square, target.color).length > 0) continue;
      out.push({ side, queen: q.square, blocker: blocker.square, blockerPiece: blocker.type as 'n' | 'b', target: target.square, targetPiece: target.type,
        ownTarget: target.color === side, line: df === 0 ? 'file' : dr === 0 ? 'rank' : 'diagonal' });
    }
  }
  return out;
}

/** A move that takes the mover's guard off a pawn next to its own king,
 *  leaving the king its only guard, while an enemy long piece aims at it
 *  through one of the mover's own pieces (358seoKegqA #103: Re1 and the pawn on f2). */
export interface GuardPulledRead {
  side: Color;
  piece: PieceSymbol;
  from: Square;
  unit: Square;
  unitPiece: PieceSymbol;
  king: Square;
  /** The enemy long piece lined up on the unit, and the one piece between. */
  aim: { square: Square; piece: PieceSymbol; through: Square; throughPiece: PieceSymbol; throughOwn: boolean };
}

export function guardPulled(fenBefore: string, san: string): GuardPulledRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece === 'k' || p.m.piece === 'p' || p.m.captured || p.m.flags.includes('k') || p.m.flags.includes('q')) return null;
  const side = p.m.color; const them = other(side);
  const king = kingOf(p.after, side);
  if (!king) return null;
  for (const c of cells(p.before)) {
    if (c.color !== side || c.type !== 'p') continue;
    if (Math.max(Math.abs(fileOf(c.square) - fileOf(king)), Math.abs(rankOf(c.square) - rankOf(king))) !== 1) continue;
    if (!p.before.attackers(c.square, side).includes(p.m.from as Square)) continue;
    const guards = p.after.attackers(c.square, side);
    if (guards.length !== 1 || guards[0] !== king) continue;
    // An enemy rook, bishop or queen lined up on it through exactly one piece.
    for (const [df, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      let f = fileOf(c.square) + df; let r = rankOf(c.square) + dr;
      const seen: Array<{ square: Square; type: PieceSymbol; color: Color }> = [];
      for (let s = sq(f, r); s && seen.length < 2; f += df, r += dr, s = sq(f, r)) {
        const x = p.after.get(s);
        if (x) seen.push({ square: s, type: x.type, color: x.color });
      }
      if (seen.length !== 2) continue;
      const [mid, far] = seen;
      const diag = df !== 0 && dr !== 0;
      if (far.color !== them || !(far.type === 'q' || (diag ? far.type === 'b' : far.type === 'r'))) continue;
      // Through one of the mover's own pieces, which may yet step aside.
      if (mid.type === 'k' || mid.type === 'p' || mid.color !== side) continue;
      return { side, piece: p.m.piece, from: p.m.from as Square, unit: c.square, unitPiece: c.type, king,
        aim: { square: far.square, piece: far.type, through: mid.square, throughPiece: mid.type, throughOwn: mid.color === side } };
    }
  }
  return null;
}

/** A check given and taken back (358seoKegqA #24, #25): within the last six
 *  plies a piece gave check, the other side blocked it with a piece, and the
 *  checking piece then stepped back without a capture. The block is what the
 *  trip leaves on the board, while the blocker still stands there. */
export interface CheckTripRead {
  side: Color;
  piece: PieceSymbol;
  from: Square;
  check: Square;
  back: Square;
  blocker: Square;
  blockerPiece: PieceSymbol;
}

export function checkTrip(history: readonly string[], fenBefore: string, san: string): CheckTripRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const game = replay(history, fenBefore) ?? (history.length > 0 ? replay(history.slice(0, -1), fenBefore) : null);
  if (!game) return null;
  const moves = [...game.history({ verbose: true }), p.m].slice(-6);
  for (let k = 0; k + 2 < moves.length; k += 1) {
    const a = moves[k]; const b = moves[k + 1];
    if (!a.san.includes('+') || a.piece === 'p' || a.piece === 'k' || a.captured) continue;
    if (b.captured || b.piece === 'k' || b.color === a.color) continue;
    // The block stands on the line between the checker and the king.
    const king = kingOf(new Chess(b.before), b.color);
    if (!king) continue;
    const df = Math.sign(fileOf(king) - fileOf(a.to)); const dr = Math.sign(rankOf(king) - rankOf(a.to));
    let between = false;
    for (let f = fileOf(a.to) + df, r = rankOf(a.to) + dr, s = sq(f, r); s && s !== king; f += df, r += dr, s = sq(f, r)) if (s === b.to) between = true;
    if (!between) continue;
    // The same piece steps back next, with no capture.
    const c = moves.slice(k + 2).find((m) => m.color === a.color);
    if (!c || c.from !== a.to || c.captured || relRank(c.to, a.color) >= relRank(a.to, a.color)) continue;
    // Both still stand where the trip left them.
    const blockNow = p.after.get(b.to as Square); const backNow = p.after.get(c.to as Square);
    if (!blockNow || blockNow.color !== b.color || blockNow.type !== b.piece) continue;
    if (!backNow || backNow.color !== a.color || backNow.type !== a.piece) continue;
    return { side: a.color, piece: a.piece, from: a.from as Square, check: a.to as Square, back: c.to as Square, blocker: b.to as Square, blockerPiece: b.piece };
  }
  return null;
}

/** A pawn capture that trades away the mover's last centre pawn (358seoKegqA
 *  #47): the mover's d- or e-pawn takes, the engine's best reply takes back on
 *  that square, and after it the mover has no pawn on the d- or e-file.
 *  `theyKeep`: the other side still has one there. */
export interface CentreGivenUpRead { side: Color; capture: string; recapture: string; pawn: Square; theyKeep: Square[] }

export function centreGivenUp(fenBefore: string, san: string, best: AnalysisLine | undefined): CentreGivenUpRead | null {
  const p = played(fenBefore, san);
  if (!p || p.m.piece !== 'p' || !p.m.captured || !'de'.includes(p.m.from[0])) return null;
  const reply = best?.moves[0];
  if (!reply || reply.slice(2, 4) !== p.m.to) return null;
  const after = new Chess(p.after.fen());
  let r: ReturnType<Chess['move']> | null = null;
  try { r = after.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] }); } catch { return null; }
  if (!r || !r.captured) return null;
  const side = p.m.color;
  const centre = (c: Color): Square[] => cells(after).filter((x) => x.color === c && x.type === 'p' && 'de'.includes(x.square[0])).map((x) => x.square).sort();
  if (centre(side).length > 0) return null;
  return { side, capture: p.m.san, recapture: r.san, pawn: p.m.from as Square, theyKeep: centre(other(side)) };
}

/** A named gambit of the other side that the move steps around (358seoKegqA
 *  #8): in the opening database, after the main road from this board (`main`,
 *  the mover's move with the most named lines under it) the other side's reply
 *  `reply` starts a named gambit (`name`); the move played is another road,
 *  and against it that reply is not even a legal move, and no named line
 *  under the move played reaches that gambit. */
export interface GambitSidesteppedRead { side: Color; main: string; reply: string; name: string }

const gambitBase = (name: string): string | null => {
  const tail = name.includes(':') ? name.split(':')[1].trim() : name.trim();
  const base = tail.split(',')[0].trim();
  return /\bGambit\b/.test(base) ? base : null;
};

/** The gambit's own name, up to its word "Gambit": "Evans Gambit Accepted" → "Evans Gambit". */
const gambitRoot = (base: string): string => base.slice(0, base.indexOf('Gambit') + 'Gambit'.length);

export function gambitSidestepped(history: readonly string[], fenBefore: string, san: string): GambitSidesteppedRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const game = replay(history, fenBefore) ?? (history.length > 0 ? replay(history.slice(0, -1), fenBefore) : null);
  if (!game) return null;
  const h = game.history();
  const roads = branchesAt(h);
  const main = roads.find((b) => b.san !== p.m.san);
  if (!main || roads[0] !== main) return null;
  // the named lines still reachable down the move played
  const reachable = new Set(branchesAt([...h, p.m.san]).map((b) => gambitBase(b.name)).filter((x): x is string => !!x));
  // a gambit the main road itself starts is the mover's own, not theirs
  const own = gambitBase(main.name);
  for (const r of branchesAt([...h, main.san])) {
    const name = gambitBase(r.name);
    // "Evans Gambit Accepted" under the main road "Evans Gambit" is the same gambit, the mover's own
    if (!name || reachable.has(name) || (own !== null && gambitRoot(name) === gambitRoot(own))) continue;
    // the gambit move is the other side's reply, and after the move played it is not legal
    const after = new Chess(p.after.fen());
    let legal = true;
    try { after.move(r.san); } catch { legal = false; }
    if (legal) continue;
    return { side: p.m.color, main: main.san, reply: r.san, name };
  }
  return null;
}

export interface BoardJudgements {
  lag: DevelopmentLagRead | null;
  wingHome: WingAtHomeRead | null;
  passive: PassiveTurnRead | null;
  sound: SoundStructureRead | null;
  safe: KingSafeRead | null;
  threat: DecisiveThreatRead | null;
  pressure: WingPressureRead | null;
  castleHard: CastleHardRead | null;
  leftCentre: KingLeftCentreRead | null;
  underFire: KingUnderFireRead | null;
  guarded: KingGuardedRead | null;
  castlesToo: CastlesTooRead | null;
  opensFile: TensionOpensFileRead | null;
  blunted: FianchettoBluntedRead | null;
  noVeto: FianchettoNoVetoRead | null;
  boxed: BishopBoxedRead | null;
  ruined: RuinedStructureRead | null;
  queenShut: QueenLineShutRead[];
  guardPulled: GuardPulledRead | null;
  checkTrip: CheckTripRead | null;
  centreGivenUp: CentreGivenUpRead | null;
  gambitSidestepped: GambitSidesteppedRead | null;
}

export function boardJudgements(fenBefore: string, san: string, history: readonly string[], after: readonly AnalysisLine[] | null, passAfter: readonly AnalysisLine[] | null, student?: Color): BoardJudgements {
  const a = after ?? [];
  const lag = developmentLag(fenBefore, san, a[0]);
  return {
    lag,
    wingHome: wingAtHome(fenBefore, san, a[0]),
    passive: passiveTurn(history, fenBefore, san),
    sound: soundStructure(fenBefore, san),
    safe: kingSafe(fenBefore, san, a),
    threat: decisiveThreat(fenBefore, san, a[0], passAfter?.[0]),
    pressure: wingPressure(fenBefore, san),
    castleHard: castleHard(fenBefore, san),
    // The king walk the lag already reads as "no time to develop" is said once.
    leftCentre: lag?.kind === 'no-time' ? null : kingLeftCentre(fenBefore, san, a[0]),
    underFire: kingUnderFire(fenBefore, san, a[0]),
    guarded: kingGuarded(fenBefore, san, a[0]),
    castlesToo: castlesToo(fenBefore, san),
    opensFile: tensionOpensFile(fenBefore, san),
    blunted: fianchettoBlunted(fenBefore, san),
    noVeto: fianchettoNoVeto(fenBefore, san, a[0]),
    boxed: student ? bishopBoxed(fenBefore, san, student) : null,
    ruined: ruinedStructure(fenBefore, san),
    queenShut: queenLineShut(fenBefore, san),
    guardPulled: guardPulled(fenBefore, san),
    checkTrip: checkTrip(history, fenBefore, san),
    centreGivenUp: centreGivenUp(fenBefore, san, a[0]),
    gambitSidestepped: gambitSidestepped(history, fenBefore, san),
  };
}
