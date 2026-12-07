// habitMoments — HIS RULES OF THUMB, SAID ON THE MOVE THEY BELONG TO (Danya
// transcript gold, principle / habit / practical, 2026-12-06).
//
// A principle cannot be said every move. Each one here is a TRIGGERED read:
// a computable moment where the rule is the right lesson, read off the board,
// the game's own history and the engine's reads. The data says only what the
// board proves; the renderer words it (`teachingSentence.renderHabitMoment`).
//   · ahead-check — the student is ahead in material won in the last few
//     moves: the stretch where most players go wrong; what is loose now;
//   · fork-scan — the student grabs material: no knight of theirs can (or one
//     can) hit two units at once after the grab;
//   · threat-bias — a capture that threatens is no better than the quiet one;
//   · centre-locked — the move locks the centre: piece placement decides;
//   · second-move — a piece moves twice in the opening with the centre closed
//     and the engine does not punish it;
//   · chain-defence — a pawn props up an advanced chain their pawns will hit;
//   · open-centre — a pawn exchange opens the centre for the better-developed
//     side against a king still at home;
//   · king-walk — a king walks out with the queens on;
//   · assets — the student is newly winning: the list of assets to convert;
//   · won-ending — a won ending: the order of the plan, then play it fast;
//   · win-most — several moves win; the best wins the most.
//
// PURE: chess.js and the shared board readers.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { materialBalance, MATERIAL_VALUE } from './pieceValues';
import { legalSeeGainFor } from './positionReadingService';
import { lockedPawnPairs, isPassedPawnAt } from './boardStructure';
import type { AnalysisLine } from '../types';
import { mastersMovesSync } from './masterPlayLookup';

export interface Unit { square: string; piece: PieceSymbol }
export type HabitMoment =
  | { kind: 'ahead-check'; seat: 'student'; lead: number; loose: Unit[] }
  | { kind: 'fork-scan'; seat: 'student'; grab: string; forks: Array<{ knight: string; square: string; targets: Unit[] }> }
  | { kind: 'threat-bias'; seat: 'student'; threatSan: string; hit: Unit; quietSan: string; gapCp: number }
  | { kind: 'centre-locked'; mine: boolean; white: string; black: string }
  | { kind: 'second-move'; mine: boolean; piece: PieceSymbol; to: string; home: number }
  | { kind: 'chain-defence'; mine: boolean; pawn: string; lever: string; target: string }
  | { kind: 'open-centre'; mine: boolean; king: string }
  | { kind: 'king-walk'; mine: boolean; king: string }
  | { kind: 'assets'; material: string; passers: string[]; bishopPair: boolean; kingHome: string | null }
  | { kind: 'won-ending'; wing: 'queenside' | 'kingside' | null; passers: string[] }
  | { kind: 'win-most'; seat: 'student'; best: string; next: string; gapCp: number }
  | { kind: 'ahead-trade'; seat: 'student'; lead: number }
  | { kind: 'defender-back'; mine: boolean; piece: PieceSymbol; to: string; covers: string[] }
  | { kind: 'see-the-mate'; seat: 'student'; moves: number }
  | { kind: 'book-standing'; mine: boolean; band: 'main' | 'respected' | 'rare'; pct: number; games: number; total: number };

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const boardOf = (fen: string): Chess | null => { try { return new Chess(fen); } catch { return null; } };
const sign = (c: Color): number => (c === 'w' ? 1 : -1);
/** A read's score from `side`'s chair (mate as ±10000). */
function cpFor(l: AnalysisLine | undefined, side: Color): number | null {
  if (!l) return null;
  if (l.mate != null) return sign(side) * (l.mate > 0 ? 10000 : -10000);
  return l.evaluation == null ? null : sign(side) * l.evaluation;
}
const CENTRE_FILES = new Set(['c', 'd', 'e', 'f']);
const HOME: Record<string, readonly string[]> = { wn: ['b1', 'g1'], wb: ['c1', 'f1'], bn: ['b8', 'g8'], bb: ['c8', 'f8'] };
const minorsHome = (c: Chess, side: Color): number => (['n', 'b'] as const).reduce((n, t) => n + HOME[`${side}${t}`].filter((s) => { const p = c.get(s as Square); return p?.type === t && p.color === side; }).length, 0);
const kingSquare = (c: Chess, side: Color): string | null => { for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === side) return p.square; return null; };
const castled = (c: Chess, side: Color): boolean => { const k = kingSquare(c, side); return !!k && ['g', 'c', 'b', 'h'].includes(k[0]) && k[1] === (side === 'w' ? '1' : '8'); };
/** Minor pieces out plus one for a castled king. */
const development = (c: Chess, side: Color): number => 4 - minorsHome(c, side) + (castled(c, side) ? 1 : 0);

/** Material balance for `side` after each ply of `history`. */
function balances(history: readonly string[], side: Color): number[] | null {
  const c = new Chess();
  const out: number[] = [];
  try { for (const s of history) { c.move(s); out.push(sign(side) * materialBalance(c.fen())); } } catch { return null; }
  return out;
}
/** How many plies the run of `ok` balances at the end has lasted. */
function runLength(bals: readonly number[], ok: (b: number) => boolean): number {
  let n = 0;
  for (let i = bals.length - 1; i >= 0 && ok(bals[i]); i--) n++;
  return n;
}

/** Units of `side` the other side can win outright on `fen`. */
function looseUnits(fen: string, side: Color): Unit[] {
  const c = boardOf(fen);
  if (!c) return [];
  const out: Unit[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== side || p.type === 'k') continue;
    if (legalSeeGainFor(fen, p.square, other(side)) > 0) out.push({ square: p.square, piece: p.type });
  }
  return out;
}

/** Squares a knight on `sq` attacks. */
function knightReach(sq: string): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]);
  const out: string[] = [];
  for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
    const nf = f + df; const nr = r + dr;
    if (nf >= 97 && nf <= 104 && nr >= 1 && nr <= 8) out.push(`${String.fromCharCode(nf)}${nr}`);
  }
  return out;
}

/** Knight landings for `side` (to move on `fen`) that hit two of the other
 *  side's units worth a minor or more (the king counts). */
function knightForks(fen: string, side: Color): Array<{ knight: string; square: string; targets: Unit[] }> {
  const c = boardOf(fen);
  if (!c || c.turn() !== side) return [];
  const out: Array<{ knight: string; square: string; targets: Unit[] }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n') continue;
    const targets: Unit[] = [];
    for (const s of knightReach(m.to)) {
      const p = c.get(s as Square);
      if (p && p.color !== side && (p.type === 'k' || MATERIAL_VALUE[p.type] >= 3)) targets.push({ square: s, piece: p.type });
    }
    if (targets.length < 2) continue;
    // A landing the other side simply takes for free is not a fork.
    const after = boardOf(fen); if (!after) continue;
    after.move(m.san);
    if (legalSeeGainFor(after.fen(), m.to as Square, other(side)) >= 3) continue;
    out.push({ knight: m.from, square: m.to, targets });
  }
  return out;
}

/** The non-pawn enemy unit a move newly attacks (a threat), or null. */
function newThreat(fenBefore: string, san: string): Unit | null {
  const c = boardOf(fenBefore);
  if (!c) return null;
  let mv; try { mv = c.move(san); } catch { return null; }
  if (c.inCheck()) return null;
  const mover = mv.color;
  const fenAfter = c.fen();
  const asIf = fenAfter.split(' '); asIf[1] = mover; asIf[3] = '-';
  const probe = boardOf(asIf.join(' '));
  if (!probe) return null;
  for (const m of probe.moves({ verbose: true })) {
    if (m.from !== mv.to || !m.captured || m.captured === 'p' || m.captured === 'k') continue;
    // Newly hit: the piece on `from` before the move did not hit it.
    const v = MATERIAL_VALUE[m.captured] ?? 0;
    if (v > (MATERIAL_VALUE[mv.piece] ?? 0) || legalSeeGainFor(fenAfter, m.to as Square, mover) > 0) return { square: m.to, piece: m.captured };
  }
  return null;
}

const sanOf = (fen: string, uci: string | undefined): string | null => {
  if (!uci) return null;
  const c = boardOf(fen);
  try { return c ? c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san : null; } catch { return null; }
};

function passersOf(fen: string, side: Color): string[] {
  const c = boardOf(fen);
  if (!c) return [];
  const out: string[] = [];
  for (const row of c.board()) for (const p of row) if (p && p.type === 'p' && p.color === side && isPassedPawnAt(fen, p.square, side)) out.push(p.square);
  return out;
}

function materialWords(fen: string, side: Color): string | null {
  const c = boardOf(fen);
  if (!c) return null;
  const count = (col: Color, t: PieceSymbol): number => c.board().flat().filter((p) => p && p.color === col && p.type === t).length;
  const d = (t: PieceSymbol): number => count(side, t) - count(other(side), t);
  const bal = sign(side) * materialBalance(fen);
  if (d('q') > 0) return 'an extra queen';
  if (d('r') > 0 && d('n') + d('b') >= 0) return 'an extra rook';
  if (d('n') + d('b') > 0 && d('r') >= 0) return 'an extra piece';
  if (bal >= 2) return `${bal} extra pawns' worth of material`;
  return null;
}

export interface HabitInput {
  fenBefore: string;
  san: string;
  /** The moves before this one, from the start (empty when unknown). */
  history: readonly string[];
  student: Color;
  /** The engine's MultiPV before the move and after it (White's view). */
  before: readonly AnalysisLine[];
  after: readonly AnalysisLine[];
}

/** ≥ this lead (pawns) is material won. */
const LEAD = 2;
/** The stretch "right after" winning it, in plies. */
const JUST_WON_PLIES = 12;
const WINNING_CP = 300;
const SOUND_CP = 30;

/** No pawn on c–f can take a pawn on c–f, and a head-to-head pair stands there. */
function closedCentre(c: Chess, locked: number): boolean {
  if (locked === 0) return false;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type !== 'p' || !CENTRE_FILES.has(p.square[0])) continue;
    const dir = p.color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const s = `${String.fromCharCode(p.square.charCodeAt(0) + df)}${Number(p.square[1]) + dir}`;
      const q = /^[a-h][1-8]$/.test(s) ? c.get(s as Square) : undefined;
      if (q && q.type === 'p' && q.color !== p.color && CENTRE_FILES.has(s[0])) return false;
    }
  }
  return true;
}

export function habitMoments(i: HabitInput): HabitMoment[] {
  const out: HabitMoment[] = [];
  const before = boardOf(i.fenBefore);
  if (!before) return out;
  const mover = before.turn();
  const mine = mover === i.student;
  const c = boardOf(i.fenBefore);
  let mv; try { mv = c!.move(i.san); } catch { return out; }
  const after = c!;
  const fenAfter = after.fen();
  const moverBefore = cpFor(i.before[0], mover);
  const playedUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
  const playedLine = i.before.find((l) => l.moves[0] === playedUci);
  const moverAfter = cpFor(i.after[0], mover);
  const cost = moverBefore != null && moverAfter != null ? moverBefore - moverAfter : null;
  const studentAfter = cpFor(i.after[0], i.student);
  const bals = i.history.length > 0 ? balances(i.history, i.student) : null;

  // AHEAD — CHECK BEFORE YOU RELAX. The student, to move, is ahead by material
  // won in the last few moves, and the engine agrees it is a real edge.
  if (mine && bals && bals.length > 0) {
    const lead = sign(i.student) * materialBalance(i.fenBefore);
    const run = runLength(bals, (b) => b >= LEAD);
    if (lead >= LEAD && run > 0 && run <= JUST_WON_PLIES && moverBefore != null && moverBefore >= 150) {
      out.push({ kind: 'ahead-check', seat: 'student', lead, loose: looseUnits(i.fenBefore, i.student) });
    }
  }

  // THE GRAB — SCAN FOR FORKS. A sound capture that wins material for the student.
  if (mine && mv.captured && cost != null && cost <= 50) {
    const gain = sign(i.student) * (materialBalance(fenAfter) - materialBalance(i.fenBefore));
    if (gain > 0 && legalSeeGainFor(fenAfter, mv.to as Square, other(i.student)) <= 0) {
      out.push({ kind: 'fork-scan', seat: 'student', grab: mv.san, forks: knightForks(fenAfter, other(i.student)) });
    }
  }

  // A THREAT IS NOT BETTER FOR BEING A THREAT. The student's capture, and
  // another capture on the same square that hits a piece, rated no better.
  if (mine && mv.captured && playedLine && !newThreat(i.fenBefore, i.san)) {
    const playedCp = cpFor(playedLine, mover);
    for (const l of i.before) {
      if (l.moves[0] === playedUci || l.moves[0]?.slice(2, 4) !== mv.to) continue;
      const tSan = sanOf(i.fenBefore, l.moves[0]);
      const tCp = cpFor(l, mover);
      if (!tSan || tCp == null || playedCp == null || tCp - playedCp > SOUND_CP) continue;
      const hit = newThreat(i.fenBefore, tSan);
      if (hit) { out.push({ kind: 'threat-bias', seat: 'student', threatSan: tSan, hit, quietSan: mv.san, gapCp: playedCp - tCp }); break; }
    }
  }

  // THE CENTRE LOCKS. The move makes the first head-to-head pawn pair on c–f.
  const lockedBefore = lockedPawnPairs(before).filter((p) => CENTRE_FILES.has(p.white[0]));
  const lockedAfter = lockedPawnPairs(after).filter((p) => CENTRE_FILES.has(p.white[0]));
  if (mv.piece === 'p' && !closedCentre(before, lockedBefore.length) && closedCentre(after, lockedAfter.length)) {
    out.push({ kind: 'centre-locked', mine, white: lockedAfter[0].white, black: lockedAfter[0].black });
  }

  // THE SECOND MOVE OF A PIECE, AND THE CENTRE CLOSED. Opening; a minor that
  // already moved moves again, not to take, not to escape; pieces still at
  // home; the centre locked; the engine rates it within a third of a pawn.
  const fullmove = Number(i.fenBefore.split(' ')[5] ?? 99);
  if (fullmove <= 12 && (mv.piece === 'n' || mv.piece === 'b') && !mv.captured && !HOME[`${mover}${mv.piece}`].includes(mv.from)
    && legalSeeGainFor(i.fenBefore, mv.from as Square, other(mover)) <= 0 && lockedBefore.length > 0 && cost != null && cost <= SOUND_CP) {
    const home = minorsHome(after, mover);
    if (home > 0) out.push({ kind: 'second-move', mine, piece: mv.piece, to: mv.to, home });
  }

  // A CHAIN IS WORTH ITS DEFENCE. A pawn move guards an own pawn in the other
  // half, and the engine's line brings their pawn against that chain.
  if (mv.piece === 'p' && !mv.captured) {
    const dir = mover === 'w' ? 1 : -1;
    const guarded = [-1, 1].map((df) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dir}`)
      .filter((s) => /^[a-h][1-8]$/.test(s)).find((s) => { const p = after.get(s as Square); return p?.type === 'p' && p.color === mover && (mover === 'w' ? Number(s[1]) >= 5 : Number(s[1]) <= 4); });
    const line = i.after[0]?.moves ?? [];
    if (guarded) {
      const b = boardOf(fenAfter);
      for (let k = 0; b && k < Math.min(line.length, 4); k++) {
        let m; try { m = b.move({ from: line[k].slice(0, 2), to: line[k].slice(2, 4), promotion: line[k][4] }); } catch { break; }
        if (m.color === mover || m.piece !== 'p') continue;
        const hits = [-1, 1].map((df) => `${String.fromCharCode(m.to.charCodeAt(0) + df)}${Number(m.to[1]) - dir}`);
        const target = [guarded, mv.to].find((s) => hits.includes(s));
        if (target) { out.push({ kind: 'chain-defence', mine, pawn: guarded, lever: m.san, target }); break; }
      }
    }
  }

  // THE CENTRE OPENS FOR THE BETTER-DEVELOPED SIDE. A pawn capture on c–f by
  // the side further developed, against a king still on its home square.
  if (mv.piece === 'p' && mv.captured && CENTRE_FILES.has(mv.from[0])) {
    const theirKing = kingSquare(after, other(mover));
    const home = other(mover) === 'w' ? 'e1' : 'e8';
    if (theirKing === home && development(after, mover) - development(after, other(mover)) >= 1 && moverAfter != null && moverAfter >= 100) {
      out.push({ kind: 'open-centre', mine, king: home });
    }
  }

  // THE KING WALKS OUT with the queens on.
  if (mv.piece === 'k' && !mv.san.startsWith('O-O')) {
    const queens = ['w', 'b'].every((s) => after.board().flat().some((p) => p && p.type === 'q' && p.color === s));
    const backRank = mover === 'w' ? '1' : '8';
    if (queens && mv.to[1] !== backRank && CENTRE_FILES.has(mv.to[0])) {
      const shield = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => `${String.fromCharCode(mv.to.charCodeAt(0) + df)}${Number(mv.to[1]) + dr}`))
        .filter((s) => /^[a-h][1-8]$/.test(s) && after.get(s as Square)?.type === 'p' && after.get(s as Square)?.color === mover).length;
      if (shield <= 1) out.push({ kind: 'king-walk', mine, king: mv.to });
    }
  }

  // NEWLY WINNING — LIST THE ASSETS. The student's lead of a piece's worth
  // or more began in the last four plies and the engine says winning.
  if (bals && studentAfter != null && studentAfter >= WINNING_CP) {
    const all = [...bals, sign(i.student) * materialBalance(fenAfter)];
    const run = runLength(all, (b) => b >= 3);
    const words = materialWords(fenAfter, i.student);
    if (run > 0 && run <= 4 && words) {
      const bp = (s: Color): number => after.board().flat().filter((p) => p && p.color === s && p.type === 'b').length;
      const k = kingSquare(after, other(i.student));
      const kHome = k && ['d', 'e', 'f'].includes(k[0]) && k[1] === (i.student === 'w' ? '8' : '1') && !castled(after, other(i.student)) ? k : null;
      out.push({ kind: 'assets', material: words, passers: passersOf(fenAfter, i.student), bishopPair: bp(i.student) >= 2 && bp(other(i.student)) < 2, kingHome: kHome });
    }
  }

  // A WON ENDING — CHART THE ORDER. No queens, the student winning.
  const queensOff = !after.board().flat().some((p) => p && p.type === 'q');
  if (queensOff && studentAfter != null && studentAfter >= WINNING_CP) {
    const pawns = (s: Color, wing: 'q' | 'k'): number => after.board().flat().filter((p) => p && p.type === 'p' && p.color === s && (wing === 'q' ? p.square[0] <= 'd' : p.square[0] >= 'e')).length;
    const wing = pawns(i.student, 'q') > pawns(other(i.student), 'q') ? 'queenside' : pawns(i.student, 'k') > pawns(other(i.student), 'k') ? 'kingside' : null;
    out.push({ kind: 'won-ending', wing, passers: passersOf(fenAfter, i.student) });
  }

  // SEVERAL MOVES WIN — THE BEST WINS THE MOST.
  if (mine && playedLine === i.before[0]) {
    const a = cpFor(i.before[0], mover); const b = cpFor(i.before[1], mover);
    const nextSan = sanOf(i.fenBefore, i.before[1]?.moves[0]);
    if (a != null && b != null && nextSan && a >= 150 && b >= 40 && a - b >= 100 && a < 10000 && mv.captured) {
      out.push({ kind: 'win-most', seat: 'student', best: mv.san, next: nextSan, gapCp: a - b });
    }
  }
  // AHEAD — TRADE. The student, ahead by two pawns or more, trades like for like.
  if (mine && mv.captured && mv.captured !== 'p' && MATERIAL_VALUE[mv.captured] === MATERIAL_VALUE[mv.piece] && cost != null && cost <= 50) {
    const lead = sign(i.student) * materialBalance(i.fenBefore);
    if (lead >= LEAD) out.push({ kind: 'ahead-trade', seat: 'student', lead });
  }

  // A DEFENDER COMES HOME. A minor steps back to its own back rank, and the
  // engine has it among its best (within a fifth of a pawn).
  if ((mv.piece === 'n' || mv.piece === 'b') && !mv.captured && mv.to[1] === (mover === 'w' ? '1' : '8') && mv.from[1] !== mv.to[1] && cost != null && cost <= 20) {
    const probe = boardOf(fenAfter.replace(/ [wb] /, ` ${mover} `).replace(/ [a-h][36] /, ' - '));
    const covers = probe ? [...new Set(probe.moves({ verbose: true }).filter((m) => m.from === mv.to).map((m) => m.to))] : [];
    const front = covers.filter((sq) => { const p = after.get(sq as Square); return !p || p.color === mover; });
    if (front.length >= 2) out.push({ kind: 'defender-back', mine, piece: mv.piece, to: mv.to, covers: front });
  }

  // A FORCED MATE IS ON: see it whole before you move.
  if (mine && i.before[0]?.mate != null && sign(mover) * i.before[0].mate > 0 && Math.abs(i.before[0].mate) <= 6 && playedLine === i.before[0]) {
    out.push({ kind: 'see-the-mate', seat: 'student', moves: Math.abs(i.before[0].mate) });
  }

  // WHERE THE MOVE STANDS IN MASTER PRACTICE.
  const book = mastersMovesSync(i.fenBefore);
  if (book && book.length > 0) {
    const total = book.reduce((n, m) => n + m.games, 0);
    const hit = book.find((m) => m.san === mv.san);
    const top = [...book].sort((a, b) => b.games - a.games)[0];
    if (total >= 200) {
      const games = hit?.games ?? 0;
      const pct = Math.round((100 * games) / total);
      if (hit && hit === top && pct >= 45) out.push({ kind: 'book-standing', mine, band: 'main', pct, games, total });
      else if (hit && pct >= 10) out.push({ kind: 'book-standing', mine, band: 'respected', pct, games, total });
      else if (pct < 5 && cost != null && cost <= 50) out.push({ kind: 'book-standing', mine, band: 'rare', pct, games, total });
    }
  }
  return out;
}
