// THE HARMLESS CHECK (his "…Qe4+ is a paper tiger: block with a bishop or
// move the king"): after a check, the side in check can block it with a
// knight or bishop that is safe there (the legal exchange does not win it),
// and no piece of the defender is left hanging to the checker after the block
// that the check also attacked. A block by a piece still at home develops it.
// Pure (chess.js and the legal exchange read). Data only; `teachingSentence`
// words it.
import { Chess, type Color } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { seatCp } from './winChance';
import type { ReplyLine } from './bothSaved';
import { MATERIAL_VALUE as VAL } from './pieceValues';
import { homeSquaresOf } from './development';

export interface HarmlessCheck {
  /** The side in check. */
  defender: Color;
  /** The checking piece's square. */
  checker: string;
  /** The safe blocks (SAN). */
  blocks: string[];
  /** The blocks that bring a piece off its starting square. */
  developing: string[];
  /** The blocks made by a piece that hung to the checking side before the
   *  check (his "the knight moves and answers the check at once"): the block
   *  saves it. Each: the block (SAN) and the square it left. */
  rescues: Array<{ san: string; from: string }>;
}

const HOME: Record<Color, ReadonlySet<string>> = {
  w: new Set([...homeSquaresOf('n', 'w'), ...homeSquaresOf('b', 'w')]),
  b: new Set([...homeSquaresOf('n', 'b'), ...homeSquaresOf('b', 'b')]),
};

/** `fen`: the board right after the check (the defender to move).
 *  `fenBefore`: the board the check was played on (the checker to move), when
 *  known — it says which blocking piece was hanging before the check. */
export function harmlessCheck(fen: string, fenBefore?: string | null): HarmlessCheck | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (!c.inCheck() || c.isGameOver()) return null;
  const defender = c.turn();
  const checker: Color = defender === 'w' ? 'b' : 'w';
  const king = c.board().flat().find((x) => x?.type === 'k' && x.color === defender)?.square;
  if (!king) return null;
  const checkers = c.attackers(king, checker);
  if (checkers.length !== 1) return null;
  const blocks: string[] = [];
  const developing: string[] = [];
  const rescues: Array<{ san: string; from: string }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n' && m.piece !== 'b') continue;
    if (m.captured || m.to === checkers[0]) continue;
    const after = new Chess(fen);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, checker) > 0) continue;
    // Nothing of the defender's is left for the checking side to win: a block
    // that leaves another piece hanging (…Nd7 while the knight on b5 still
    // hangs to the bishop) is no safe answer, whichever piece takes it.
    const loose = after.moves({ verbose: true }).some((r) => !!r.captured && legalSeeGainFor(after.fen(), r.to, checker) > 0);
    if (loose) continue;
    blocks.push(m.san);
    if (HOME[defender].has(m.from)) developing.push(m.san);
    if (fenBefore && legalSeeGainFor(fenBefore, m.from, checker) > 0) rescues.push({ san: m.san, from: m.from });
  }
  if (blocks.length === 0) return null;
  return { defender, checker: checkers[0], blocks, developing, rescues };
}

// THE HARMLESS ATTACK (his "…b4 is not a threat: the knight just steps
// away"), the check's sibling: the move puts a new attack on a piece of the
// other side that it would win if left (the legal exchange wins it), and that
// piece has a move to a square where it is safe, with nothing else of its
// side left for the attacker to win. Data only.
export interface HarmlessAttack {
  /** The side whose piece is hit. */
  defender: Color;
  /** The attacking piece's square and type. */
  attacker: string;
  attackerType: string;
  /** The hit piece's square and type. */
  target: string;
  targetType: string;
  /** The hit piece's safe moves (SAN). */
  steps: string[];
  /** The hit piece's captures that trade it off by the exchange count (SAN),
   *  and whether that trade gives up the defender's bishop pair (v6b #51). */
  trades: string[];
  givesPair: boolean;
}

/** A pawn or knight move of `mover` on `b` (mover to move) after which two or
 *  more units of `defender` stand where the legal exchange wins them: the move
 *  and the units it hits. */
function forkNext(b: Chess, defender: Color, mover: Color): { san: string; hits: Array<{ square: string; piece: string }> } | null {
  for (const q of b.moves({ verbose: true })) {
    if (q.piece !== 'p' && q.piece !== 'n') continue;
    const nb = new Chess(b.fen());
    try { nb.move(q.san); } catch { continue; }
    if (nb.inCheck()) continue;
    const fen = nb.fen();
    // A forker the defender wins on its square is no fork: taking it answers
    // both hits (…Nc2 into Qxc2, e7 into …Qxe7).
    if (legalSeeGainFor(fen, q.to, defender) > 0) continue;
    const hits: Array<{ square: string; piece: string }> = [];
    for (const x of nb.board().flat()) {
      if (!x || x.color !== defender || x.type === 'k' || x.type === 'p') continue;
      if (!nb.attackers(x.square, mover).includes(q.to)) continue;
      if (legalSeeGainFor(fen, x.square, mover) > 0) hits.push({ square: x.square, piece: x.type });
    }
    if (hits.length >= 2) return { san: q.san, hits };
  }
  return null;
}

interface KickRead {
  defender: Color; mover: Color; attacker: string; attackerType: string; target: string; targetType: string;
  steps: string[];
  /** Captures by the hit piece that trade it off by the exchange count. */
  trades: string[];
  /** Steps safe but for a pawn or knight fork next move: the step and the fork. */
  forked: Array<{ step: string; fork: { san: string; hits: Array<{ square: string; piece: string }> } }>;
}

/** The move's new attacks on pieces it would win left there, each with the
 *  hit piece's safe steps and the steps a fork next move refutes. */
function kickReads(fenBefore: string, san: string): KickRead[] {
  let c: Chess;
  let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return []; }
  // A capture already took something: the attack is not "all" it did.
  if (m.captured || c.inCheck() || c.isGameOver()) return [];
  const fen = c.fen();
  const mover = m.color;
  const defender: Color = mover === 'w' ? 'b' : 'w';
  // The squares the moved piece hit before: only its new targets count.
  const before = new Chess(fenBefore);
  const hitBefore = new Set(before.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === defender && x.type !== 'k')
    .filter((x) => before.attackers(x.square, mover).includes(m.from)).map((x) => x.square));
  const out: KickRead[] = [];
  for (const x of c.board().flat()) {
    if (!x || x.color !== defender || x.type === 'k' || x.type === 'p') continue;
    if (!c.attackers(x.square, mover).includes(m.to)) continue;
    if (hitBefore.has(x.square)) continue;
    // A real threat: left where it is, the attacker wins it.
    if (legalSeeGainFor(fen, x.square, mover) <= 0) continue;
    const steps: string[] = [];
    const trades: string[] = [];
    const forked: KickRead['forked'] = [];
    for (const r of c.moves({ square: x.square, verbose: true })) {
      if (r.captured) {
        // A capture that pays for the piece by the exchange count: a trade,
        // the other way out (his "give up the bishop pair, or move it").
        const tb = new Chess(fen);
        try { tb.move(r.san); } catch { continue; }
        if (!tb.inCheck() && legalSeeGainFor(tb.fen(), r.to, mover) - (VAL[r.captured] ?? 0) <= 0 && legalSeeGainFor(tb.fen(), r.to, mover) > 0) trades.push(r.san);
        continue;
      }
      const after = new Chess(fen);
      try { after.move(r.san); } catch { continue; }
      if (legalSeeGainFor(after.fen(), r.to, mover) > 0) continue;
      const loose = after.moves({ verbose: true }).some((q) => !!q.captured && legalSeeGainFor(after.fen(), q.to, mover) > 0);
      if (loose) continue;
      // The attacker to move after the step: a mate in one means the move
      // threatened more than the piece (25w #157, Rg7 with Qh7# behind it).
      if (after.moves().some((q) => q.endsWith('#'))) continue;
      // …or a pawn or knight move that then hits two units it would win
      // (AtNl #66: …c5 Nde2 …d4 forks the knight and the bishop).
      const fork = forkNext(after, defender, mover);
      if (fork) { forked.push({ step: r.san, fork }); continue; }
      steps.push(r.san);
    }
    out.push({ defender, mover, attacker: m.to, attackerType: m.piece, target: x.square, targetType: x.type, steps, trades, forked });
  }
  return out;
}

/** A step the engine prices this far below the defender's best answer is no
 *  "safe square": nothing hangs at once, but the line costs about a pawn
 *  (1671V8LrEwk ply 21: after a3, …Bd6 runs into Nde4 and is a pawn below …Be7). */
export const STEP_COST_CP = 80;

/** What a step costs the defender against its best answer, by the engine's
 *  lines on the board after the attack (White-POV cp, UCI moves): the step's
 *  own line, or — a full five-line read without it — at least the gap to the
 *  last line read. Null: the read cannot price it. */
function stepCost(fenAfter: string, step: string, defender: Color, replies: readonly ReplyLine[]): number | null {
  if (replies.length === 0) return null;
  let uci: string;
  try { const m = new Chess(fenAfter).move(step); uci = `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; }
  const valued = replies.filter((l) => l.moves.length > 0 && (l.cp !== null || l.mate !== null))
    .map((l) => ({ first: l.moves[0], v: seatCp({ evaluation: l.cp ?? 0, mate: l.mate }, defender) }));
  if (valued.length === 0) return null;
  const best = Math.max(...valued.map((x) => x.v));
  const own = valued.find((x) => x.first === uci);
  if (own) return best - own.v;
  return valued.length >= 5 ? best - Math.min(...valued.map((x) => x.v)) : null;
}

/** THE HARMLESS ATTACK: the move hits a piece it would win, and the piece has
 *  a safe square. `replies`: the engine's lines on the board after the move —
 *  a step it prices a pawn or so below the best answer is not offered as safe. */
export function harmlessAttack(fenBefore: string, san: string, replies: readonly ReplyLine[]): HarmlessAttack | null {
  let fenAfter: string;
  try { const c = new Chess(fenBefore); c.move(san); fenAfter = c.fen(); } catch { return null; }
  for (const k of kickReads(fenBefore, san)) {
    const steps = k.steps.filter((st) => { const cost = stepCost(fenAfter, st, k.defender, replies); return cost === null || cost < STEP_COST_CP; });
    const bishops = new Chess(fenAfter).board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === k.defender && x.type === 'b');
    const givesPair = k.targetType === 'b' && bishops.length === 2 && new Set(bishops.map((x) => ((x.square.charCodeAt(0) + Number(x.square[1])) % 2))).size === 2;
    if (steps.length > 0) return { defender: k.defender, attacker: k.attacker, attackerType: k.attackerType, target: k.target, targetType: k.targetType, steps, trades: k.trades, givesPair: givesPair && k.trades.length > 0 };
  }
  return null;
}

/** THE KICK THAT SETS UP A FORK (his "after …c5 and a knight move, the pawn
 *  push wins a piece to a fork"): the move hits a piece it would win, and every
 *  square the piece could otherwise step to safely runs into a pawn or knight
 *  fork next move. `step` / `fork` are one such answer and its fork. */
export interface KickFork { defender: Color; attacker: string; target: string; targetType: string; step: string; fork: string; hits: Array<{ square: string; piece: string }> }

export function kickFork(fenBefore: string, san: string): KickFork | null {
  const k = kickReads(fenBefore, san).find((r) => r.steps.length === 0 && r.forked.length > 0);
  if (!k) return null;
  const f = k.forked[0];
  return { defender: k.defender, attacker: k.attacker, target: k.target, targetType: k.targetType, step: f.step, fork: f.fork.san, hits: f.fork.hits };
}
