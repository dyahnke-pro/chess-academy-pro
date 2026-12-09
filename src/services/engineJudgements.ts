// engineJudgements — HIS PLAIN JUDGEMENT WORDS, FROM THE ENGINE'S NUMBERS
// (Danya build, Builder b19 r3, work-b19: games 31–34). "This sacrifice is
// dubious", "White has things under control", "material is equal, but the king
// is the problem": each a reading of the engine's score against what the board
// counts — never a word typed for one board.
//
//  - sacrifice: one side two or more points down in material (not a capture
//    about to be taken back), with compensation (its engine score beats the
//    material count by half a pawn or more); dubious when the engine still has
//    it a pawn or more worse, sound when it is better (OMpu #95/#100).
//  - under-control: one side winning (five pawns or a forced mate) against a
//    side with no queen left (OMpu #172).
//  - king-problem: material level (within a pawn), the engine two pawns or
//    more for one side, and the other side's castled king with one pawn or none
//    on the three squares in front (OMpu #272).
//
// Pure: chess.js, the material count and the engine's line after the move
// (handed in — in the app the read after the move every surface already makes).
import { Chess, type Color, type Square } from 'chess.js';
import { materialBalance } from './pieceValues';
import { seatCp, type LineScore } from './winChance';
import { legalSeeGainFor } from './positionReadingService';

export type EngineJudgement =
  | { kind: 'sacrifice'; verdict: 'dubious' | 'sound'; side: Color; down: number; cp: number }
  | { kind: 'under-control'; side: Color; mate: boolean }
  | { kind: 'king-problem'; side: Color; king: Square; shield: Square[] }
  /** Two or more pieces (the queen among them) bear on the other king's squares, yet the engine finds no mate
   *  and does not have the attacker clearly better: attacking chances, mate nowhere near (OMpu #296). */
  | { kind: 'attack-no-mate'; side: Color; attackers: Square[]; king: Square }
  /** HOW MUCH THE CHOICE ON A BOARD MATTERS, read off its MultiPV (Builder b19 r5): `many-good` — every one
   *  of five or more moves keeps `side` clearly better (1.5 pawns or more, under five, the spread within 2.5; OMpu #119);
   *  `defend` — their queen within three squares of `side`'s king, and four or more moves within 0.4 of the
   *  best, none losing (QVw8 #231); `any-move` — move ≤ 15, the board level within a pawn, five or more
   *  moves within 0.12 (QVw8 #165). `moves`: the moves, best first. */
  | { kind: 'choice'; verdict: 'many-good' | 'defend' | 'any-move' | 'dicey' | 'straightforward' | 'not-quietly' | 'both-captures'; side: Color; moves: string[] };

interface ChoiceLine { evaluation: number; mate?: number | null; moves: readonly string[] }
/** The choice judgement for the side to move on `fen`, off its MultiPV `lines` (best first). */
export function choiceJudgement(fen: string, lines: readonly ChoiceLine[]): EngineJudgement | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const side = c.turn();
  const seen = new Set<string>();
  const ls = lines.filter((l) => l.moves[0] && !seen.has(l.moves[0]) && (seen.add(l.moves[0]), true));
  if (ls.length < 4 || ls.some((l) => l.mate != null)) return null;
  const cps = ls.map((l) => seatCp(l, side)).sort((a, b) => b - a);
  const sans = (n: number): string[] => ls.slice(0, n).map((l) => {
    try { const d = new Chess(fen); return d.move({ from: l.moves[0].slice(0, 2), to: l.moves[0].slice(2, 4), promotion: l.moves[0][4] }).san; } catch { return ''; }
  }).filter(Boolean);
  const best = cps[0];
  const king = (() => { for (const row of c.board()) for (const x of row) if (x && x.type === 'k' && x.color === side) return x.square; return null; })();
  const queen = (() => { for (const row of c.board()) for (const x of row) if (x && x.type === 'q' && x.color !== side) return x.square; return null; })();
  const dist = (a: Square, b: Square): number => Math.max(Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])), Math.abs(+a[1] - +b[1]));
  const near = cps.filter((x) => best - x <= 40).length;
  if (king && queen && dist(king, queen) <= 3 && near >= 4 && cps[3] >= -100) return { kind: 'choice', verdict: 'defend', side, moves: sans(near) };
  if (cps.length >= 5 && cps.every((x) => x >= 150) && best - cps[cps.length - 1] <= 250 && best < 500) {
    const n = cps.length;
    return { kind: 'choice', verdict: 'many-good', side, moves: sans(n) };
  }
  // both captures win: the two best moves are captures, both winning by three pawns or more and within 0.3 of
  // each other, the third a pawn below them (Nd2 #139: "both recaptures are obviously winning")
  {
    const two = sans(2);
    if (two.length === 2 && two.every((x) => x.includes('x')) && cps[1] >= 300 && best - cps[1] <= 30 && cps[2] <= best - 100) return { kind: 'choice', verdict: 'both-captures', side, moves: two };
  }
  // dicey: only one move keeps it close to level (the side a little worse or level, every other move a pawn worse)
  if (best <= 20 && best >= -120 && cps[1] <= best - 100) return { kind: 'choice', verdict: 'dicey', side, moves: sans(1) };
  // straightforward: the best move wins clearly and the rest do not
  if (best >= 250 && cps[1] <= best - 200 && cps[1] < 150) return { kind: 'choice', verdict: 'straightforward', side, moves: sans(1) };
  // not going quietly: the losing side's best three moves all strike (a check or a capture)
  if (best <= -300) {
    const top = sans(3);
    if (top.length === 3 && top.every((x) => /[+x]/.test(x))) return { kind: 'choice', verdict: 'not-quietly', side, moves: top };
  }
  if (c.moveNumber() <= 15 && Math.abs(best) < 100 && cps.filter((x) => best - x <= 12).length >= 5) return { kind: 'choice', verdict: 'any-move', side, moves: sans(cps.filter((x) => best - x <= 12).length) };
  return null;
}

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';

/** The judgements the board after `san` earns, read off `after` (the engine's best line there). */
export function engineJudgements(fenBefore: string, san: string, after: LineScore | null | undefined): EngineJudgement[] {
  if (!after) return [];
  let c: Chess; let m: ReturnType<Chess['move']> | null = null;
  try { c = new Chess(fenBefore); m = c.move(san); if (!m) return []; } catch { return []; }
  const fen = c.fen();
  const out: EngineJudgement[] = [];
  const bal = materialBalance(fen);
  const wCp = seatCp(after, 'w');
  const mate = after.mate != null;
  // A capture about to be taken back is no material deficit yet.
  const transient = !!m.captured && legalSeeGainFor(fen, m.to as Square, c.turn()) > 0;

  // sacrifice
  if (!transient && Math.abs(bal) >= 2 && !mate) {
    const side: Color = bal < 0 ? 'w' : 'b';
    const down = Math.abs(bal);
    const cp = seatCp(after, side);
    const compensation = cp / 100 + down;
    if (compensation >= 0.5) {
      if (cp <= -100) out.push({ kind: 'sacrifice', verdict: 'dubious', side, down, cp });
      else if (cp >= 50) out.push({ kind: 'sacrifice', verdict: 'sound', side, down, cp });
    }
  }

  // under-control
  for (const side of ['w', 'b'] as Color[]) {
    const cp = seatCp(after, side);
    const foeQueen = c.board().flat().some((x) => x && x.color === other(side) && x.type === 'q');
    if ((cp >= 500 || (mate && cp > 0)) && !foeQueen) out.push({ kind: 'under-control', side, mate: mate && cp > 0 });
  }

  // king-problem
  if (Math.abs(bal) < 1 && Math.abs(wCp) >= 200 && !mate) {
    const side: Color = wCp > 0 ? 'b' : 'w';
    const king = c.board().flat().find((x) => x && x.color === side && x.type === 'k');
    if (king) {
      const home = side === 'w' ? 1 : 8;
      const f = FILES.indexOf(king.square[0]);
      if (Number(king.square[1]) === home && (f <= 2 || f >= 5)) {
        const front = home + (side === 'w' ? 1 : -1);
        const shield = [f - 1, f, f + 1].filter((x) => x >= 0 && x <= 7).map((x) => `${FILES[x]}${front}` as Square);
        const pawns = shield.filter((s) => { const p = c.get(s); return !!p && p.type === 'p' && p.color === side; });
        if (pawns.length <= 1) out.push({ kind: 'king-problem', side, king: king.square, shield: pawns });
      }
    }
  }
  // attack-no-mate
  if (!mate) {
    for (const side of ['w', 'b'] as Color[]) {
      const foe = other(side);
      const k = c.board().flat().find((x) => x && x.color === foe && x.type === 'k');
      if (!k) continue;
      const ring: Square[] = [];
      const f0 = FILES.indexOf(k.square[0]); const r0 = Number(k.square[1]);
      for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) { const f = f0 + df; const r = r0 + dr; if ((df || dr) && f >= 0 && f <= 7 && r >= 1 && r <= 8) ring.push(`${FILES[f]}${r}` as Square); }
      const attackers = [...new Set(ring.flatMap((sq) => c.attackers(sq, side)).filter((a) => { const p = c.get(a); return !!p && p.type !== 'p' && p.type !== 'k'; }))];
      const hasQueen = attackers.some((a) => c.get(a)?.type === 'q');
      if (attackers.length >= 2 && hasQueen && seatCp(after, side) <= 200) out.push({ kind: 'attack-no-mate', side, attackers, king: k.square });
    }
  }
  return out;
}
