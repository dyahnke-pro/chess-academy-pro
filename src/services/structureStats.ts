// THE STRUCTURE IN THE MASTERS' GAMES (mirror PmStO-m1Eu4 #33, #30, #32, #59,
// #229, #2): counts, never impressions. Every number is read from the
// population table `src/data/structure-stats.json`, built by
// `scripts/structure-stats/` from the model-game sample of master games
// (public/data/model-games, the games themselves replayed through the same
// structure rules the namer uses, `namedStructure`). A claim is said only with
// its count. Pure.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import STATS from '../data/structure-stats.json';
import { structureNamesOn, shapeNamesOn, type StructureName } from './namedStructure';
import { homeSquaresOf } from './development';

interface StructRow { games: number; firstMove: Record<string, number>; pieces: Record<string, number>; pawns: Record<string, number>; visits: Record<string, number> }
interface Stats { games: number; balances: Record<string, number>; structures: Record<string, StructRow>; shapes: Record<string, { games: number; firstMove: Record<string, number> }>; nd5: Record<string, [number, number]>; openSicilian: Record<string, [number, number]> }
const S = STATS as unknown as Stats;

const TITLE: Record<StructureName, string> = {
  carlsbad: 'the Carlsbad structure', 'french-chain': 'the French pawn chain', 'kid-chain': "the King's Indian pawn chain", maroczy: 'the Maróczy bind',
  stonewall: 'the Stonewall', hedgehog: 'the Hedgehog', benoni: 'the Benoni structure', scheveningen: 'the Scheveningen centre', dragon: 'the Dragon structure',
};
const HOME: Record<string, readonly string[]> = {
  wq: homeSquaresOf('q', 'w'), bq: homeSquaresOf('q', 'b'), wr: homeSquaresOf('r', 'w'), br: homeSquaresOf('r', 'b'),
  wb: homeSquaresOf('b', 'w'), bb: homeSquaresOf('b', 'b'), wn: homeSquaresOf('n', 'w'), bn: homeSquaresOf('n', 'b'),
};
const MIN_GAMES = 300;
const RARE = 0.05;

/** A piece on a square the structure's master games rarely put it on. */
export interface RarePiece {
  structure: StructureName; title: string; games: number;
  color: Color; piece: PieceSymbol; square: string; count: number;
  /** The piece of the same side that usually stands there, when one does (40%+). */
  usual: { piece: PieceSymbol; count: number } | null;
  /** The other side's pawn that usually covers the square by then (40%+), absent here. */
  cover: { square: string; count: number } | null;
}

const key = (c: Color, p: PieceSymbol, sq: string): string => `${c}${p.toUpperCase()}@${sq}`;

/** The rare pieces on `fen`, for each named structure standing on it. */
export function rarePieces(fen: string): RarePiece[] {
  let b: Chess;
  try { b = new Chess(fen); } catch { return []; }
  // the counts are of the boards just after the structure forms: read in the opening only
  if (Number(fen.split(' ')[5] ?? '99') > 15) return [];
  const out: RarePiece[] = [];
  for (const name of structureNamesOn(fen)) {
    const row = S.structures[name];
    if (!row || row.games < MIN_GAMES) continue;
    for (const rank of b.board()) for (const x of rank) {
      if (!x || x.type === 'k' || x.type === 'p') continue;
      if (HOME[`${x.color}${x.type}`]?.includes(x.square)) continue;
      const count = row.pieces[key(x.color, x.type, x.square)] ?? 0;
      if (count / row.games >= RARE) continue;
      // who usually stands there
      let usual: RarePiece['usual'] = null;
      for (const p of ['n', 'b', 'r', 'q'] as const) {
        if (p === x.type || HOME[`${x.color}${p}`]?.includes(x.square)) continue;
        const n = row.pieces[key(x.color, p, x.square)] ?? 0;
        if (n / row.games >= 0.4 && (!usual || n > usual.count)) usual = { piece: p, count: n };
      }
      // the other side's pawn that usually covers the square, and is not there now
      const them: Color = x.color === 'w' ? 'b' : 'w';
      const f = x.square.charCodeAt(0); const r = Number(x.square[1]) + (them === 'w' ? -1 : 1);
      let cover: RarePiece['cover'] = null;
      for (const df of [-1, 1]) {
        const sq = `${String.fromCharCode(f + df)}${r}`;
        // a pawn still on its first square covers by standing still: not a reason
        if (!/^[a-h][1-8]$/.test(sq) || sq[1] === (them === 'w' ? '2' : '7')) continue;
        const n = row.pawns[`${them}P@${sq}`] ?? 0;
        const here = b.get(sq as Square);
        if (here && here.type === 'p' && here.color === them) continue;
        if (n / row.games >= 0.4 && (!cover || n > cover.count)) cover = { square: sq, count: n };
      }
      if (!usual && !cover) continue;
      out.push({ structure: name, title: TITLE[name], games: row.games, color: x.color, piece: x.type, square: x.square, count, usual, cover });
    }
  }
  return out;
}

/** WHERE THE STRUCTURE COMES FROM: its master games by first move, e4 or another. */
export interface StructureOrigin { structure: StructureName; title: string; games: number; e4: number; notE4: number }
export function structureOrigin(name: StructureName): StructureOrigin | null {
  const row = S.structures[name];
  if (!row || row.games < MIN_GAMES) return null;
  const notE4 = row.games - (row.firstMove.e4 ?? 0);
  return { structure: name, title: TITLE[name], games: row.games, e4: row.firstMove.e4 ?? 0, notE4 };
}
/** The Hedgehog's shape with one of its needed pawns elsewhere (`namedShape`
 *  'elsewhere'): where the full structure usually comes from. */
export function shapeOrigin(fen: string): StructureOrigin | null {
  for (const s of shapeNamesOn(fen)) {
    if (s.kind !== 'elsewhere') continue;
    const o = structureOrigin(s.name);
    if (o) return o;
  }
  return null;
}

/** THE KNIGHT SACRIFICE ON d5 (White's Nc3-d5 into …exd5, Black's pawns on d6
 *  and e6, the c- and d-pawn traded): how often masters play it, by where
 *  White's c-pawn stands. Read on a board with White to move and the set-up on. */
export interface D5Sac { cpawn: string; seen: number; played: number; other: { cpawn: string; seen: number; played: number } }
export function d5Sacrifice(fen: string): D5Sac | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== 'w') return null;
  const at = (sq: string): string => { const p = b.get(sq as Square); return p ? `${p.color}${p.type}` : ''; };
  if (!(at('c3') === 'wn' && !at('d5') && at('e6') === 'bp' && at('d6') === 'bp' && at('e4') === 'wp')) return null;
  if (['c7', 'c6', 'c5', 'c4'].some((s) => at(s) === 'bp') || ['d2', 'd3', 'd4'].some((s) => at(s) === 'wp')) return null;
  const cp = ['c2', 'c3', 'c4', 'c5'].find((s) => at(s) === 'wp') ?? 'none';
  const here = S.nd5[cp]; const there = S.nd5[cp === 'c4' ? 'c2' : 'c4'];
  if (!here || !there || here[0] < 50 || there[0] < 50) return null;
  const rh = here[1] / here[0]; const rt = there[1] / there[0];
  // said only where one rate is at most 70% of the other
  if (!(rh <= rt * 0.7 || rt <= rh * 0.7)) return null;
  return { cpawn: cp, seen: here[0], played: here[1], other: { cpawn: cp === 'c4' ? 'c2' : 'c4', seen: there[0], played: there[1] } };
}

/** THE OPEN SICILIAN'S TRADE (White's d-pawn for Black's c-pawn, e4 standing):
 *  how often master games through the board after the move reach it, against
 *  the board after the masters' main move. */
export interface OpenTrade { games: number; opened: number; main: { san: string; games: number; opened: number } }
export function openSicilianTrade(fenBefore: string, san: string, mainSan: string): OpenTrade | null {
  if (san === mainSan) return null;
  const k = (f: string): string => f.split(' ').slice(0, 4).join(' ');
  const after = (s: string): string | null => { try { const c = new Chess(fenBefore); c.move(s); return c.fen(); } catch { return null; } };
  const a = after(san); const m = after(mainSan);
  if (!a || !m) return null;
  const ra = S.openSicilian[k(a)]; const rm = S.openSicilian[k(m)];
  if (!ra || !rm) return null;
  if (rm[1] / rm[0] < 0.9 || ra[1] / ra[0] > rm[1] / rm[0] - 0.15) return null;
  return { games: ra[0], opened: ra[1], main: { san: mainSan, games: rm[0], opened: rm[1] } };
}

/** A RARE MATERIAL BALANCE AT A LINE'S QUIET END (mirror PmStO-m1Eu4 #312,
 *  "pieces against rooks"): queens, rooks and minor pieces, one side's count
 *  minus the other's; said when it stands unchanged over the line's last four
 *  plies and the sample's games held it in 0.2% or fewer. */
export interface RareBalance {
  /** The line, in SAN, up to the move that makes the balance. */
  line: string[];
  /** Each side's surplus (positive counts), by the side. */
  surplus: Record<Color, { q: number; r: number; m: number }>;
  games: number; sample: number;
}
export function rareBalance(fen: string, lineUci: readonly string[]): RareBalance | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const cls = (f: string): [number, number, number] => {
    const m: Record<string, number> = {};
    for (const ch of f.split(' ')[0]) m[ch] = (m[ch] ?? 0) + 1;
    const g = (x: string): number => m[x] ?? 0;
    return [g('Q') - g('q'), g('R') - g('r'), g('B') + g('N') - g('b') - g('n')];
  };
  const sans: string[] = []; const classes: Array<[number, number, number]> = [cls(c.fen())];
  for (const u of lineUci) {
    try { sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
    classes.push(cls(c.fen()));
  }
  if (sans.length < 4) return null;
  const end = classes[classes.length - 1];
  if (end.every((x) => x === 0)) return null;
  const same = (a: number[], b: number[]): boolean => a.every((x, i) => x === b[i]);
  let from = classes.length - 1;
  while (from > 0 && same(classes[from - 1], end)) from -= 1;
  if (classes.length - 1 - from < 4 || from === 0) return null;
  const neg = end.map((x) => -x) as [number, number, number];
  // the key the table reads: the larger way round, compared term by term (as the build does)
  const firstDiff = end.findIndex((x, i) => x !== neg[i]);
  const big = end[firstDiff] > neg[firstDiff] ? end : neg;
  const k = `q${big[0]}r${big[1]}m${big[2]}`;
  const games = S.balances[k] ?? 0;
  if (games / S.games > 0.002) return null;
  const pos = (x: number): number => Math.max(0, x);
  // one side's pieces against the other's: both sides hold a surplus
  if (!end.some((x) => x > 0) || !end.some((x) => x < 0)) return null;
  return { line: sans.slice(0, from), surplus: { w: { q: pos(end[0]), r: pos(end[1]), m: pos(end[2]) }, b: { q: pos(-end[0]), r: pos(-end[1]), m: pos(-end[2]) } }, games, sample: S.games };
}

