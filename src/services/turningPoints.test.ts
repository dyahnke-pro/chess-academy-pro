import { describe, expect, it } from 'vitest';
import { causeLine, selectTurningPoints, turningReveal, type TurningSegmentLike, type TurningTrace } from './turningPoints';
import { winChancePercent } from './winChance';
import { NO_SECOND_READ } from './inaccuracyCall';

// KID game (walkGames fixture, 2026-09-25), move 15: Black played Qh4 when Nxf1
// took a loose rook. Evals white-POV.
const FEN = 'r1b2rk1/pp1n1pbp/2pp1np1/q3p3/2PPP3/2N1BN1P/PPQ1BPP1/R4RK1 b - - 0 15';

function seg(over: Partial<TurningSegmentLike>): TurningSegmentLike {
  return { secondReads: NO_SECOND_READ, ply: 30, san: 'Qh4', fenBefore: FEN, classification: 'mistake', evalBefore: -217, evalAfter: -7, bestMoveUci: null, bestMoveSan: null, playerColor: 'black', ...over };
}

describe('turningPoints — the biggest few, the cause counted across the game', () => {
  it('ranks by winning chance and drops a swing inside a decided game', () => {
    const segs: TurningSegmentLike[] = [
      { secondReads: NO_SECOND_READ, ply: 10, san: 'a6', fenBefore: FEN, classification: 'mistake', evalBefore: 0, evalAfter: 150, bestMoveUci: 'e7e5', bestMoveSan: 'e5', playerColor: 'black' },
      // still clearly winning after it (+7 → +4 for black): not a turning point
      { secondReads: NO_SECOND_READ, ply: 12, san: 'h6', fenBefore: FEN, classification: 'mistake', evalBefore: -730, evalAfter: -412, bestMoveUci: 'e7e5', bestMoveSan: 'e5', playerColor: 'black' },
      { secondReads: NO_SECOND_READ, ply: 14, san: 'g5', fenBefore: FEN, classification: 'blunder', evalBefore: -100, evalAfter: 400, bestMoveUci: 'e7e5', bestMoveSan: 'e5', playerColor: 'black' },
    ];
    const tps = selectTurningPoints(segs, 'black');
    expect([...tps.keys()].sort()).toEqual([10, 14]);
    expect(winChancePercent(0)).toBeCloseTo(50, 5);
  });

  it('asks a classified mistake even when the swing is small, ranks by swing, and records why it skipped the rest', () => {
    // Prod KID review 2026-10-06 at depth 12: Qh4 over Nxf1, -199 → -90 (58 → 67 for black).
    const kid = seg({ evalBefore: -199, evalAfter: -90, bestMoveUci: 'g3f1', bestMoveSan: 'Nxf1' });
    const sameSwingInaccuracy = { ...kid, ply: 40, classification: 'inaccuracy' as const };
    const trace: TurningTrace[] = [];
    const tps = selectTurningPoints([kid, sameSwingInaccuracy], 'black', 3, trace);
    expect([...tps.keys()]).toEqual([30]);
    expect(trace.map((t) => [t.ply, t.skip])).toEqual([[30, null], [40, 'small-swing']]);
  });

  it('says the cause again in plain words, counted, with the drill where one exists', () => {
    const fork = { id: 'missed:fork:n', kind: 'missed' as const, tactic: 'fork', piece: 'n' as const };
    expect(causeLine(fork, 1)).toBe('You missed a knight fork.');
    expect(causeLine(fork, 2)).toBe("Again you missed a knight fork — that's two this game. Drill forks in Tactics.");
    const into = { id: 'into:fork:n', kind: 'walked-into' as const, tactic: 'fork', piece: 'n' as const };
    expect(causeLine(into, 2)).toMatch(/^Again you walked into a knight fork — that's two this game\. Before every move, check what their knight can reach\.$/);
  });

  it('one try: right gets the why in the present, wrong gets the move, the why and what it allowed', () => {
    const tp = { ply: 30, fenBefore: FEN, playedSan: 'Qd8', bestSan: 'Rab8', bestUci: 'a8b8', swing: 20, question: 'q', why: 'it would protect the pawn on b7', allowed: 'win a pawn', cause: null, causeCount: 0 };
    expect(turningReveal(tp, true)).toBe("That's it: Rab8 — it protects the pawn on b7.");
    expect(turningReveal(tp, false)).toBe('The move was Rab8 — it would protect the pawn on b7. Your Qd8 let them win a pawn.');
  });

  it('never asks without a best move, and never on the opponent\'s move', () => {
    const tps = selectTurningPoints([seg({ bestMoveSan: null }), seg({ ply: 31, playerColor: 'white', isCoachMove: true, bestMoveSan: 'Nxf1', bestMoveUci: 'g4f1' })], 'black');
    expect(tps.size).toBe(0);
  });
});

describe('one reason per move (unity U3, 52-error walk #20: the reveal and the verdict gave Bf5 two different reasons a line apart)', () => {
  it('the reveal says the reason the ply\'s own verdict already computed, never a second one', () => {
    const verdictReason = 'it would take your loose rook on f1';
    const tp = selectTurningPoints([seg({ bestMoveSan: 'Nxf1', bestMoveUci: 'd7f1', verdictReason })], 'black').get(30);
    expect(tp?.why).toBe(verdictReason);
    expect(turningReveal(tp!, false)).toContain(`The move was Nxf1 — ${verdictReason}.`);
  });
});

describe('a GUARDED piece that loses the exchange is never "left hanging" (task #8)', () => {
  // Nd5 lands on a square the c4-pawn guards and the e6-pawn attacks: it loses
  // the exchange (a knight for a pawn) but nothing about it is hanging.
  const seg = {
    ply: 1, san: 'Nd5', fenBefore: '4k3/8/4p3/8/2P5/2N5/8/4K3 w - - 0 1', classification: 'mistake',
    evalBefore: 0, evalAfter: -200, bestMoveUci: null, bestMoveSan: null, playerColor: 'white' as const, secondReads: NO_SECOND_READ,
  };
  it('the cause carries guarded, and the line counts instead of saying "hanging"', async () => {
    const { turningCause, causeLine, turningQuestion } = await import('./turningPoints');
    const cause = turningCause(seg, null);
    expect(cause).toMatchObject({ kind: 'hung', piece: 'n', guarded: true });
    const line = causeLine(cause!, 1);
    expect(line).not.toMatch(/hanging|still defended/);
    expect(line).toMatch(/loses material in the exchange/);
    expect(turningQuestion(cause)).not.toMatch(/hanging/);
  });
  it('an UNGUARDED piece is still left hanging (negative control)', async () => {
    const { turningCause, causeLine } = await import('./turningPoints');
    const cause = turningCause({ ...seg, fenBefore: '4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1' }, null);
    expect(cause?.guarded).toBeUndefined();
    expect(causeLine(cause!, 1)).toMatch(/left your knight hanging/);
  });
});

describe('the review question tells the truth about the game move (2026-12-05 measure)', () => {
  const base = {
    ply: 1, san: 'Nd5', fenBefore: '4k3/8/4p3/8/2P5/2N5/8/4K3 w - - 0 1', classification: 'mistake',
    evalBefore: 0, evalAfter: -200, bestMoveUci: null, bestMoveSan: null, playerColor: 'white' as const, secondReads: NO_SECOND_READ,
  };
  it('a piece is left hanging only when their reply takes it (Nd6 "still keeps you on top" was called hanging)', async () => {
    const { turningCause } = await import('./turningPoints');
    expect(turningCause({ ...base, replyLineUci: ['e6d5'] }, null)?.kind).toBe('hung');
    expect(turningCause({ ...base, replyLineUci: ['e8d7'] }, null)).toBeNull();
  });
  it('after a hung piece, the better move\'s why is its own job, not a far plan off the line (Ba6: "Nf3 heads on to g5")', () => {
    const tp = selectTurningPoints([{
      ply: 3, san: 'Ba6', fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', classification: 'blunder',
      evalBefore: 30, evalAfter: -320, bestMoveUci: 'g1f3', bestMoveSan: 'Nf3', playerColor: 'white', secondReads: NO_SECOND_READ,
      verdictReason: 'it would head on to g5', replyLineUci: ['b8a6'],
    }], 'white').get(3);
    expect(tp?.cause?.kind).toBe('hung');
    expect(tp?.why).toMatch(/develop/);
    expect(tp?.why).not.toMatch(/g5/);
  });
  it('a sacrifice is never explained by what it gives up alone (…Rxh2 "gives up the rook for the pawn")', () => {
    const tp = selectTurningPoints([{
      ply: 30, san: 'Ng4', fenBefore: 'r2qk2r/pp3pp1/3bbnn1/3p4/3Pp3/1PN1P1P1/PB1N2BP/2RQ1RK1 b kq - 0 15', classification: 'mistake',
      evalBefore: -250, evalAfter: -60, bestMoveUci: 'h8h2', bestMoveSan: 'Rxh2', playerColor: 'black', secondReads: NO_SECOND_READ,
    }], 'black').get(30);
    expect(tp).toBeDefined();
    expect(turningReveal(tp!, true)).not.toMatch(/gives up/);
  });
});

describe('the found reveal turns every verb present', () => {
  it('"it would head on to b6, and trade it" → "it heads on to b6, and trades it"', () => {
    const tp = { ply: 9, fenBefore: '', playedSan: 'Nxe5', bestSan: 'Na4', bestUci: 'c3a4', swing: 30, question: '', why: 'it would head on to b6, and trade it for the bishop when it arrives there', allowed: null, cause: null, causeCount: 0 };
    expect(turningReveal(tp, true)).toBe("That's it: Na4 — it heads on to b6, and trades it for the bishop when it arrives there.");
  });
});
