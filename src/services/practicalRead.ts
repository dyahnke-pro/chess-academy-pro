// PRACTICAL DIFFICULTY — his "engine says lost, but practically it is far from
// simple", "below about 1900 this position is very dangerous", "…f6 is hard to
// find because it looks awkward". The engine's number says what holds; the
// human model (`humanMove`, fitted on rated players) says how often a player
// at the rating would play it. A board is practically hard when only one or
// two moves keep the score (the one count, `readCriticalMoment`) and a player
// at the rating plays one of them less than PRACTICAL_HOLD_BAR of the time. Data only; `teachingSentence` words it.
import { Chess } from 'chess.js';
import { readCriticalMoment, type CriticalFanLine } from './criticalMoment';
import { humanMoveProbabilities } from './humanMove';

export type PracticalShape = 'hard-to-convert' | 'hard-to-hold' | 'hard-to-find';

export interface PracticalRead {
  shape: PracticalShape;
  mover: 'w' | 'b';
  bestSan: string;
  /** How often a player at `rating` plays a holding move (0–100), the human model's estimate. */
  findPct: number;
  /** The move a player at the rating plays most of those that do not hold. */
  naturalSan: string | null;
  /** What the natural move costs against the best, when the fan read it;
   *  `atLeast` when it fell outside the fan (it costs at least the last read). */
  naturalCostCp: number | null;
  atLeast: boolean;
  holding: number;
  bestCp: number;
  rating: number;
}

/** A player at the rating plays a holding move at least this often: not hard. */
export const PRACTICAL_HOLD_BAR = 0.6;
/** The best move must beat the runner-up by this much for its choice to matter. */
export const PRACTICAL_GAP_CP = 80;
/** Even with every unread move left out, the holding share stays under this. */
export const PRACTICAL_MOST_BAR = 0.8;

const uciOf = (m: { from: string; to: string; promotion?: string }): string => `${m.from}${m.to}${m.promotion ?? ''}`;

export function practicalRead(fen: string, topLines: readonly CriticalFanLine[] | undefined, rating: number): PracticalRead | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  if (board.isGameOver()) return null;
  const mover = board.turn();
  const lines = [...(topLines ?? [])].filter((l) => (l.moves?.length ?? 0) > 0);
  // Fewer than three moves read cannot say how few hold.
  if (lines.length < 3 || board.moves().length < 6) return null;
  const cm = readCriticalMoment({ topLines: lines, moverColor: mover });
  if (!cm || !cm.resolved || cm.count < 1 || cm.count > 2 || cm.gapCp < PRACTICAL_GAP_CP) return null;
  const sign = mover === 'w' ? 1 : -1;
  const cpOf = (l: CriticalFanLine): number => (l.mate != null ? (l.mate > 0 ? 2000 : -2000) : l.evaluation) * sign;
  const scored = lines.map((l) => ({ uci: l.moves?.[0] ?? '', cp: cpOf(l) })).sort((a, b) => b.cp - a.cp);
  const best = scored[0];
  const holdingUcis = new Set(scored.slice(0, cm.count).map((s) => s.uci));
  // HOW OFTEN IT IS PLAYED: the full model (the move's look AND its cost)
  // over every legal move. A move the fan did not read scores at most the
  // fan's last line; it is put half a pawn under it (the estimate), and the
  // share is also read with those moves left out (the most the best move can
  // have). Both must say "rarely": a mate in one or a free queen is easy.
  const clamp = (cp: number): number => Math.max(-1500, Math.min(1500, cp));
  const readUcis = new Set(scored.map((x) => x.uci));
  const floorCp = scored[scored.length - 1].cp - 50;
  const everyMove = [
    ...scored.map((x) => ({ uci: x.uci, cp: clamp(x.cp) })),
    ...board.moves({ verbose: true }).map(uciOf).filter((u) => !readUcis.has(u)).map((uci) => ({ uci, cp: clamp(floorCp) })),
  ];
  const holdShare = (ps: ReadonlyArray<{ uci: string; p: number }>): number => ps.filter((e) => holdingUcis.has(e.uci)).reduce((a, e) => a + e.p, 0);
  const probs = humanMoveProbabilities(fen, everyMove, rating);
  const pHold = holdShare(probs);
  const pHoldMost = holdShare(humanMoveProbabilities(fen, scored.map((x) => ({ uci: x.uci, cp: clamp(x.cp) })), rating));
  if (pHold >= PRACTICAL_HOLD_BAR || pHoldMost >= PRACTICAL_MOST_BAR) return null;
  const pBest = pHold;
  // THE LIKELY WRONG TURN: the move a player at the rating plays most of the
  // ones that do not hold.
  const natural = [...probs].filter((e) => !holdingUcis.has(e.uci)).sort((a, b) => b.p - a.p).at(0);
  if (!natural) return null;
  const legal = board.moves({ verbose: true });
  const sanOf = (uci: string): string | null => legal.find((m) => uciOf(m) === uci)?.san ?? null;
  const bestSan = sanOf(best.uci);
  const naturalSan = sanOf(natural.uci);
  if (!bestSan || !naturalSan) return null;
  const natRead = scored.find((s) => s.uci === natural.uci);
  const last = scored[scored.length - 1];
  const naturalCostCp = natRead ? best.cp - natRead.cp : best.cp - last.cp;
  if (naturalCostCp < PRACTICAL_GAP_CP) return null;
  const shape: PracticalShape = best.cp >= 300 ? 'hard-to-convert' : best.cp <= 100 ? 'hard-to-hold' : 'hard-to-find';
  return {
    shape, mover, bestSan, findPct: Math.max(1, Math.round(100 * pBest)), naturalSan,
    naturalCostCp, atLeast: !natRead, holding: cm.count, bestCp: best.cp, rating,
  };
}
