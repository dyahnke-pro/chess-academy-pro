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
import { kingCover, countKingAttack } from './kingSafety';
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

// The choice read (how much the choice on a board matters, off its MultiPV)
// is the decision-weight computer's: `evalWords.choiceWeightOf` (split out
// 2026-12-09; one computer, one job).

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

  // king-problem: the one cover count (`kingSafety.kingCover`).
  if (Math.abs(bal) < 1 && Math.abs(wCp) >= 200 && !mate) {
    const side: Color = wCp > 0 ? 'b' : 'w';
    const cover = kingCover(c, side);
    if (cover) {
      const home = side === 'w' ? 1 : 8;
      const f = FILES.indexOf(cover.kingSquare[0]);
      if (Number(cover.kingSquare[1]) === home && (f <= 2 || f >= 5) && cover.front.length <= 1) out.push({ kind: 'king-problem', side, king: cover.kingSquare as Square, shield: cover.front as Square[] });
    }
  }
  // attack-no-mate: the one king-attack count (`kingSafety.countKingAttack`), pieces only.
  if (!mate) {
    for (const side of ['w', 'b'] as Color[]) {
      const ka = countKingAttack(c, side);
      if (!ka) continue;
      const attackers = [...ka.attackers].filter((a) => c.get(a as Square)?.type !== 'p') as Square[];
      const hasQueen = attackers.some((a) => c.get(a)?.type === 'q');
      if (attackers.length >= 2 && hasQueen && seatCp(after, side) <= 200) out.push({ kind: 'attack-no-mate', side, attackers, king: ka.king as Square });
    }
  }
  return out;
}
