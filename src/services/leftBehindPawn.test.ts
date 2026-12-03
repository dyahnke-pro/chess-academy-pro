/** LEFT BEHIND FOR GOOD — the pawn whose neighbour advanced past the rank
 *  that would defend it, so no pawn of its own can ever defend it again.
 *
 *  Found reading his IQP speedrun against Review's own tape (2026-12-03). On
 *  13…bxc6 the isolated pawn on d5 stopped being isolated and every structure
 *  reading went blank at once: `isolatedPawns` named a7, `isolaniStructure`
 *  returned null, `namedStructureFormed` returned null, and the walk's whole
 *  line for the move was "They take on c6 — taking back would cost you more
 *  than the bishop." His teaching there is the game's sharpest structural
 *  point — "c6 is now essentially isolated, since d5 can't go backwards to
 *  defend it" — and he goes on to win that very pawn.
 *
 *  Every assertion below fails on the pre-2026-12-03 code.
 */
import { describe, it, expect } from 'vitest';
import { describeStructure } from './boardStructure';
import { findWeakPawns } from './positionReadingService';
import { isolaniStructure, deriveNextPlanFacts } from './nextPlans';

/** His board one ply before and one ply after 13…bxc6 (vc-Q0CTfDwnd3A-29/30). */
const BEFORE = 'r2q1rk1/pp1b1ppp/1bn2n2/1B1p2B1/3N4/2P2N2/PP3PPP/R2Q1RK1 w - - 10 13';
const AFTER = 'r2q1rk1/p2b1ppp/1bp2n2/3p2B1/3N4/2P2N2/PP3PPP/R2Q1RK1 w - - 0 14';

describe('left behind for good', () => {
  it('names c6 after the recapture, and nothing before it', () => {
    // Before: d5 is the isolani and every black pawn still has a neighbour
    // that can come to its aid, so there is nothing left behind.
    expect(describeStructure(BEFORE)?.pawns.leftBehindPawns.b).toEqual([]);
    expect(describeStructure(BEFORE)?.pawns.isolatedPawns.b).toEqual(['d5']);
    // After: d5 has a c-pawn beside it so it is no longer isolated, and c6
    // can never be pawn-defended again — b7 is gone and d5 cannot go back to d7.
    expect(describeStructure(AFTER)?.pawns.leftBehindPawns.b).toEqual(['c6']);
    expect(describeStructure(AFTER)?.pawns.isolatedPawns.b).not.toContain('c6');
    expect(isolaniStructure(AFTER, 'w'), 'the isolani reading correctly stops; something else must speak').toBeNull();
  });

  it('the weak-pawn reading carries it, and the old lists do not', () => {
    const wp = findWeakPawns(AFTER, 'b');
    expect(wp.leftBehind).toEqual(['c6']);
    // The point of the new list: no existing one covers c6. `backward` also
    // demands the push square be held by an enemy pawn, and c6 can still
    // advance to c5, so it never qualified.
    expect(wp.isolated).not.toContain('c6');
    expect(wp.backward).not.toContain('c6');
    expect(wp.doubled).not.toContain('c6');
  });

  it('the besiege plan can now target it — his own plan in that game', () => {
    const facts = deriveNextPlanFacts(AFTER, 'w', { namesStudentMoves: true });
    const weakPawn = facts.filter((f) => f.kind === 'weak-pawn');
    expect(weakPawn.length, 'no weak-pawn plan at all — the test would prove nothing').toBeGreaterThan(0);
    expect(weakPawn.some((f) => f.squares.includes('c6')), `the plan named ${JSON.stringify(weakPawn.map((f) => f.squares))} instead of c6`).toBe(true);
  });

  it('a central isolani still wins the plan slot', () => {
    // The board before the recapture: d5 is isolated AND central, so the plan
    // is exactly what it was — the reading only decides boards the old one
    // had no central candidate for.
    const facts = deriveNextPlanFacts(BEFORE, 'w', { namesStudentMoves: true });
    const weakPawn = facts.filter((f) => f.kind === 'weak-pawn');
    expect(weakPawn.length, 'no weak-pawn plan before the recapture either — the test would prove nothing').toBeGreaterThan(0);
    expect(weakPawn.some((f) => f.squares.includes('d5'))).toBe(true);
  });

  it('an edge pawn is read, but is never a siege target — those pawns walk', () => {
    // After g3 and h3 White's h-pawn can never be pawn-defended again, and
    // the reading says so. But besieging it is not a plan, and worse, such a
    // pawn WALKS: with h3 admitted, his real game planned "win their weak
    // pawn on h3" and then said "their pawn moved from h3 to h4, so it is no
    // longer the weak pawn you were besieging" the moment it stepped — the
    // plan churn `reviewOneClaimOnce` exists to stop. The siege reading is
    // therefore held to the c–f files, the same judgement the plan's existing
    // preference already encodes.
    const fen = 'rnbqkb1r/pppppppp/5n2/8/8/6PP/PPPPPP2/RNBQKBNR b KQkq - 0 2';
    expect(describeStructure(fen)?.pawns.leftBehindPawns.w, 'the reading itself must still see it').toContain('h3');
    const facts = deriveNextPlanFacts(fen, 'b', { namesStudentMoves: true });
    expect(facts.filter((f) => f.kind === 'weak-pawn').some((f) => f.squares.includes('h3'))).toBe(false);
  });

  it('a pawn on its home rank is never left behind, however its neighbours ran', () => {
    // No pawn can ever stand behind a home-rank pawn to defend it either, but
    // it sits behind its own wall and is no target. Including it read 97.3% of
    // 23,320 boards from David's games — vacuous; excluding it, 51.4%.
    const s = describeStructure('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
    expect(s?.pawns.leftBehindPawns.b).toEqual([]);
    expect(s?.pawns.leftBehindPawns.w).toEqual([]);
  });

  it('reads both seats, and a pawn whose help is only level is NOT left behind', () => {
    // Black a5+b5 abreast in a rook ending: neither can defend the other, and
    // both are off the home rank — both are left behind.
    const ending = describeStructure('8/1k6/6RP/pp1p4/7r/8/PPP5/1K4R1 w - - 0 39');
    expect(ending?.pawns.leftBehindPawns.b).toEqual(expect.arrayContaining(['a5', 'b5']));
    // White's own a2/b2/c2 are home-rank and connected: nothing left behind.
    expect(ending?.pawns.leftBehindPawns.w).toEqual([]);
  });
});
