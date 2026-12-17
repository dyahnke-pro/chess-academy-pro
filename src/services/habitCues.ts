// HABIT CUES (mirror PmStO-m1Eu4, David 2026-12-17 10:36 AM CT: "keep" seven of his habit lines).
// Each habit is said in FIXED words (repetition builds the habit), and only on a board where its own
// check is true, with that check — the why — in the same sentence:
//   leaves-open   (#140) a piece is the one guard of an entry square (`entryGuard`)
//   all-weaknesses(#193) two or more of their pawns have no pawn guarding them and one is hit now
//   watched-hole  (#94)  a square they want for a knight is watched by two or more of your pieces (`outpostWatch`)
//   hold-chain    (#381) the hedgehog shape: your pawns on b- and d-files of your third rank take c and e
//   phase-reset   (#349) the move turns the game into an endgame (`phaseOfFen`)
//   flexible-mate (#209) your move can set up a mate threat, but the engine's best is no forced mate
//   no-fixation   (#380) a central pawn push that hits a piece costs a pawn against a piece move
// Pure: chess.js and the reads handed in.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { entryGuard } from './entryGuard';
import { outpostWatch } from './squareReads';
import { phaseOfFen } from './boardConcepts';
import { legalSeeGainFor } from './positionReadingService';
import { mateThreatsAgainst } from './threatOut';

export type HabitCue =
  | { kind: 'leaves-open'; mine: boolean; guard: { piece: PieceSymbol; square: Square }; piece: PieceSymbol; to: Square; san: string; target: { piece: PieceSymbol; square: Square } }
  | { kind: 'all-weaknesses'; pawns: Square[] }
  | { kind: 'watched-hole'; square: Square; watchers: Array<{ piece: PieceSymbol; square: Square }>; knight: Square }
  | { kind: 'hold-chain'; b: Square; d: Square; c: Square; e: Square }
  | { kind: 'phase-reset'; pieces: number }
  | { kind: 'flexible-mate'; threat: string; best: string }
  | { kind: 'no-fixation'; push: string; hits: { piece: PieceSymbol; square: Square }; best: string; costCp: number };

export interface HabitCueInput {
  fenBefore: string; san: string; student: Color;
  /** The move's cost for its mover (cp), and the engine's best move here (SAN), when read. */
  costCp: number | null; bestSan: string | null;
  /** The engine's best line on the board after the move: its score has a mate or not. */
  afterBest: { mate: number | null; moves: readonly string[] } | null;
}

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const board = (fen: string): Chess | null => { try { return new Chess(fen); } catch { return null; } };
const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r}` as Square;

/** Pawns of `side` with no pawn of `side` guarding them, off their home rank. */
function unguardedPawns(b: Chess, side: Color): Square[] {
  const out: Square[] = [];
  for (const row of b.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color !== side) continue;
    if (p.square[1] === (side === 'w' ? '2' : '7')) continue;
    if (!b.attackers(p.square, side).some((a) => b.get(a)?.type === 'p')) out.push(p.square);
  }
  return out;
}

export function habitCues(i: HabitCueInput): HabitCue[] {
  const out: HabitCue[] = [];
  const before = board(i.fenBefore);
  if (!before) return out;
  const c = board(i.fenBefore)!;
  let mv; try { mv = c.move(i.san); } catch { return out; }
  const after = c;
  const fenAfter = after.fen();
  const s = i.student; const them = other(s);
  const mine = mv.color === s;

  // leaves-open: on the board after the move, a piece of either side is the one guard of an entry square.
  for (const side of [after.turn(), other(after.turn())] as Color[]) {
    const eg = entryGuard(fenAfter, side);
    if (eg) { out.push({ kind: 'leaves-open', mine: side !== s, guard: eg.guard, piece: eg.piece, to: eg.to, san: side === 'b' ? `…${eg.san}` : eg.san, target: eg.target }); break; }
  }
  // all-weaknesses: the queens off, the student to move, two or more of their pawns with no pawn guard.
  const queensOff = !after.board().some((row) => row.some((p) => p?.type === 'q'));
  if (after.turn() === s && queensOff) {
    const weak = unguardedPawns(after, them);
    if (weak.length >= 2) out.push({ kind: 'all-weaknesses', pawns: weak });
  }
  // watched-hole: their knight eyes an outpost two or more of the student's pieces watch.
  const ow = outpostWatch(fenAfter, them);
  if (ow && ow.watcher && ow.alsoWatch.length >= 1) out.push({ kind: 'watched-hole', square: ow.square, knight: ow.knight, watchers: [ow.watcher, ...ow.alsoWatch] });
  // hold-chain: the hedgehog shape (a-, b-, d-, e-pawns on the student's third rank, the c-pawn gone).
  {
    const r = s === 'w' ? 3 : 6; const home = s === 'w' ? 2 : 7;
    const pawnAt = (f: number, rank: number): boolean => { const p = after.get(sq(f, rank)); return !!p && p.type === 'p' && p.color === s; };
    const cGone = ![2, 3, 4, 5, 6, 7].some((rank) => pawnAt(2, rank));
    if (cGone && pawnAt(1, r) && pawnAt(3, r) && (pawnAt(0, r) || pawnAt(0, home)) && pawnAt(4, r)) {
      const ahead = s === 'w' ? r + 1 : r - 1;
      out.push({ kind: 'hold-chain', b: sq(1, r), d: sq(3, r), c: sq(2, ahead), e: sq(4, ahead) });
    }
  }
  // phase-reset: the move ends a run of captures and leaves an ending (queens off, eight pieces or fewer) — the
  // app's own ending (situationLesson: queens off): the plan of the fight before no longer applies.
  {
    let n = 0; for (const row of after.board()) for (const p of row) if (p && p.type !== 'p' && p.type !== 'k') n += 1;
    const quiet = !after.moves({ verbose: true }).some((x) => x.captured && legalSeeGainFor(fenAfter, x.to as Square, after.turn()) > 0);
    if (queensOff && n <= 8 && mv.captured && quiet && phaseOfFen(fenAfter) !== 'opening') out.push({ kind: 'phase-reset', pieces: n });
  }
  // flexible-mate: the student to move after the move, a move of theirs sets up a mate threat, the best line no forced mate.
  if (after.turn() === s && i.afterBest && i.afterBest.mate === null && !after.inCheck()) {
    for (const m of after.moves({ verbose: true })) {
      if (m.captured || m.san.includes('+')) continue;
      const b2 = board(fenAfter)!; b2.move(m.san);
      if (b2.isGameOver()) continue;
      // the threat stands only if they cannot simply take the piece that made it
      if (b2.attackers(m.to as Square, them).length > b2.attackers(m.to as Square, s).length) continue;
      const parts = b2.fen().split(' '); parts[1] = s; parts[3] = '-';
      const t = mateThreatsAgainst(parts.join(' '), them);
      if (t.moves.length === 0) continue;
      const bestUci = i.afterBest.moves[0];
      let best = ''; try { const bb = board(fenAfter)!.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }); best = bb.san; } catch { continue; }
      if (best === m.san) break;
      out.push({ kind: 'flexible-mate', threat: `${s === 'b' ? '…' : ''}${m.san}`, best: `${s === 'b' ? '…' : ''}${best}` });
      break;
    }
  }
  // no-fixation: the student's central pawn push hits a piece, costs a pawn or more, and the best is a piece move.
  if (mine && mv.piece === 'p' && !mv.captured && 'cdef'.includes(mv.to[0]) && i.costCp !== null && i.costCp >= 75 && i.bestSan && !/^[a-h]/.test(i.bestSan) && i.bestSan !== mv.san) {
    const hit = after.moves({ square: mv.to, verbose: true } as never) as unknown as Array<{ captured?: PieceSymbol; to: Square }>;
    const parts = fenAfter.split(' '); parts[1] = s; parts[3] = '-';
    const again = board(parts.join(' '));
    const caps = again ? again.moves({ square: mv.to, verbose: true }).filter((x) => x.captured && x.captured !== 'p') : [];
    void hit;
    if (caps.length) {
      const t = caps[0];
      out.push({ kind: 'no-fixation', push: `${s === 'b' ? '…' : ''}${mv.san}`, hits: { piece: t.captured as PieceSymbol, square: t.to as Square }, best: `${s === 'b' ? '…' : ''}${i.bestSan}`, costCp: i.costCp });
    }
  }
  return out;
}
