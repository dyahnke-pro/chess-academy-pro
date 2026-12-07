import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';
import { planOwnsItsClaims } from './moveThoughtFacts';

// The French Advance with Black's chain b5-c4-d5-e6 (review gold board).
const WHITE_TO_MOVE = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/5N2/PPP1BPPP/RNBQK2R w KQkq - 0 7';
const BLACK_TO_MOVE = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/2P2N2/PP2BPPP/RNBQK2R b KQkq - 0 7';

describe('planIdeas owns the structure plan — one owner per claim', () => {
  it('the board plan leaves a chain lever to planIdeas, and keeps its other plans', () => {
    const plans = (owns: boolean) => readBoardAll('boardPlans', { fen: WHITE_TO_MOVE, student: 'w', withTrump: true, planOwnsBreaks: owns }).map((f) => f.text).join(' ');
    expect(plans(false)).toMatch(/break with a4 to hit their pawn on b5/);
    expect(plans(true)).not.toMatch(/break with a4/);
    expect(plans(true)).toMatch(/bring your other knight/);
    const lever = readBoardAll('planIdeas', { fen: WHITE_TO_MOVE, prior: null, lines: [], priorLines: [], student: 'w' }).map((f) => f.text).join(' ');
    expect(lever).toMatch(/a4 hits their pawn on b5/);
  });

  it('their counterplay push that planIdeas says as a chain lever is said once, by the plan', () => {
    const plan = readBoardAll('planIdeas', { fen: WHITE_TO_MOVE, prior: null, lines: [], priorLines: [], student: 'b' });
    const cp = (state: string, to: string) => ({ computer: 'pictureCounterplay', fen: WHITE_TO_MOVE, seat: 'opponent', claims: [`counterplay:b2${to}:${state}`], squares: ['b2', to, 'c4'], text: 'x' });
    const out = planOwnsItsClaims([...plan, cp('alive', 'b3'), cp('dead', 'b3')] as never, []) as unknown as Array<{ computer: string; claims: string[] }>;
    expect(out.filter((f) => f.computer === 'pictureCounterplay').map((f) => f.claims[0])).toEqual(['counterplay:b2b3:dead']);
    expect(out.some((f) => f.claims[0]?.startsWith('plan-idea:chain-lever:w:'))).toBe(true);
  });

  it('their strongest try that is their development next is said once, by the plan', () => {
    const lines = [{ moves: ['g8e7', 'e1g1', 'e7f5'], cp: -20, mate: null }];
    const plan = readBoardAll('planIdeas', { fen: BLACK_TO_MOVE, prior: null, lines, priorLines: [], student: 'w' });
    const intent = readBoardAll('opponentIntent', { fen: BLACK_TO_MOVE, topLines: [{ rank: 1, moves: lines[0].moves, evaluation: -20, mate: null, depth: 10 }] as never, student: 'w' });
    expect(intent.map((f) => f.text)).toEqual(["keep an eye on the opponent's …Nge7 — that's their strongest try here."]);
    const out = planOwnsItsClaims([...plan, ...intent] as never, lines) as unknown as Array<{ computer: string; text: string }>;
    expect(out.some((f) => f.computer === 'buildOpponentIntent')).toBe(false);
    expect(out.some((f) => /Their plan is development: …Nge7/.test(f.text))).toBe(true);
    // A different first move is a different claim: kept.
    const other = readBoardAll('opponentIntent', { fen: BLACK_TO_MOVE, topLines: [{ rank: 1, moves: ['a7a5'], evaluation: -20, mate: null, depth: 10 }] as never, student: 'w' });
    expect((planOwnsItsClaims([...plan, ...other] as never, lines) as unknown as Array<{ computer: string }>).some((f) => f.computer === 'buildOpponentIntent')).toBe(true);
  });
});
