// Mirror build 11 (-FRuDd_oXz4): two ideas the lesson path computed and Review
// could never say, each fixed at the input Review hands the one fact set.
//  - #280 the order "…Re8 before …Qg5+": the record now reads the swapped
//    order itself (`orderReads`), and `storedIntentReads` hands it over.
//  - #79 "h4 clears h3 for the knight on g1": `squareReads` reads the ENGINE's
//    line after the move (`engineLine`), never the game's continuation.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { storedIntentReads, type StoredMoveRead } from './moveIntent';
import { orderFollowUps } from './swappedOrder';
import { writerFor, thoughtSettings } from './writerRegister';
import { NO_PREV_CAPTURE } from './pvPlayback';
import type { AnalysisLine } from '../types';

const REVIEW = writerFor('review');
function reviewFacts(fenBefore: string, san: string, moverIsStudent: boolean, line: string[] | null, reads: ReturnType<typeof storedIntentReads>) {
  return moveThoughtFacts({ ...thoughtSettings(REVIEW), tense: REVIEW.tense, plainThreatsSeen: false, unpricedCredit: REVIEW.unpricedCredit, soundPlies: null, phrases: null,
    fenBefore, san, moverIsStudent, prev: NO_PREV_CAPTURE, line, theirLast: null, history: [], reads, costCp: 0 });
}

// Ply 38 → 39: White plays Qf3; Black's best is …Re8, and …Qg5+ comes after.
const B38 = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B4/P1P2PK1/R2Q1RN1 w - - 0 20';
const B39 = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
const QF3: StoredMoveRead = { bestMove: null, evaluation: 0 };
const qg5First = { moves: ['h4g5', 'g2h2', 'g5h4', 'g1h3', 'g7g5', 'h5g6', 'h7g6'], evaluation: 78, mate: null };
const f5 = (order: StoredMoveRead['orderReads']): StoredMoveRead => ({
  bestMove: 'f8e8', bestMoveEval: 0, evaluation: 180,
  pv: { afterPlayed: ['e4f5', 'c8f5', 'd3f5', 'f8f5'], afterBest: ['g1e2', 'h4g5', 'g2h2', 'g5h4'] },
  ...(order ? { orderReads: order } : {}),
});
const orderFacts = (fs: ReturnType<typeof reviewFacts>) => fs.filter((f) => f.source === 'moveOrder');

describe('#280 Review reads the swapped order off the record', () => {
  it('the record asks for the best line\'s follow-up played first on this board', () => {
    const ups = orderFollowUps(B39, 'f5', ['e4f5', 'c8f5'], null, ['f8e8', 'g1e2', 'h4g5', 'g2h2'], new Set());
    expect(ups).toContainEqual({ uci: 'h4g5', role: 'ahead', read: true });
    // a follow-up the weighing already read is not read again
    expect(orderFollowUps(B39, 'f5', null, null, ['f8e8', 'g1e2', 'h4g5'], new Set(['h4g5']))[0].read).toBe(false);
  });

  it('the stored read reaches moveThoughtFacts as nextFollowFirst, and moveOrder says the order', () => {
    const reads = storedIntentReads(B38, 'Qf3', QF3, { san: 'f5', rec: f5({ reads: [qg5First], gameNext: null }) });
    expect(reads?.nextFollowFirst?.uci).toBe('h4g5');
    const said = orderFacts(reviewFacts(B38, 'Qf3', true, ['f5', 'exf5'], reads)).map((f) => f.text);
    expect(said.some((t) => /Re8/.test(t) && /Qg5\+/.test(t))).toBe(true);
    // the order is still ahead of them (they went on to play …f5): never "they get it right"
    expect(said.some((t) => /get the order right/.test(t))).toBe(false);
  });

  it('control: without the stored read there is no swapped order to say', () => {
    const reads = storedIntentReads(B38, 'Qf3', QF3, { san: 'f5', rec: f5(undefined) });
    expect(reads?.nextFollowFirst).toBeUndefined();
    expect(orderFacts(reviewFacts(B38, 'Qf3', true, ['f5', 'exf5'], reads))).toHaveLength(0);
  });

  it('control: a swapped order the engine scores the same is no order lesson', () => {
    const reads = storedIntentReads(B38, 'Qf3', QF3, { san: 'f5', rec: f5({ reads: [{ ...qg5First, evaluation: 0 }], gameNext: null }) });
    expect(orderFacts(reviewFacts(B38, 'Qf3', true, ['f5', 'exf5'], reads)).filter((f) => /Qg5/.test(f.text))).toHaveLength(0);
  });

  it('the game\'s own next move, read played first, is the follow-up when the engine line gave none', () => {
    const rec: StoredMoveRead = { bestMove: 'f8e8', bestMoveEval: 0, evaluation: 0, pv: { afterPlayed: ['g1e2', 'b7b6'], afterBest: ['g1e2'] }, orderReads: { reads: [{ moves: ['h4g5', 'g2h2', 'g5h4'], evaluation: 78, mate: null }], gameNext: 'h4g5' } };
    const r = storedIntentReads(B39, 'Re8', rec, null);
    expect(r?.followFirst?.uci).toBe('h4g5');
  });
});

// Ply 28 → 29: White plays h4; the engine's line is …Nf4 Nh3, the game's …Nc5 h5.
const B28 = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
const L = (moves: string[], evaluation: number): AnalysisLine => ({ rank: 1, evaluation, mate: null, moves });
const GAME_LINE = ['Nc5', 'h5', 'Nf4', 'Bxc5', 'bxc5', 'gxf4', 'Qh4+', 'Kg2'];
const cleared = (fs: ReturnType<typeof reviewFacts>) => fs.filter((f) => f.computer === 'squareReads' && f.claims.some((c) => c.startsWith('square:cleared:h3')));

describe('#79 squareReads reads the engine\'s line after the move', () => {
  it('Review: h4 clears h3 for the knight the engine\'s line brings there next', () => {
    const reads = { before: [], after: [L(['g6f4', 'g1h3', 'f4d3', 'c2d3'], -48)], passBefore: [], passAfter: [] };
    const fs = cleared(reviewFacts(B28, 'h4', true, GAME_LINE, reads));
    expect(fs).toHaveLength(1);
    expect(fs[0].text).toMatch(/knight/);
    expect(fs[0].text).toMatch(/g1/);
    expect(fs[0].text).toMatch(/next/);
  });

  it('control: an engine line that never brings a piece there claims no arrival', () => {
    const reads = { before: [], after: [L(['f7f6', 'd1e2', 'd7c5', 'e3c5'], -18)], passBefore: [], passAfter: [] };
    for (const f of cleared(reviewFacts(B28, 'h4', true, GAME_LINE, reads))) expect(f.text).not.toMatch(/next/);
  });

  it('control: a move that clears no square says nothing of one', () => {
    const fen = new Chess().fen();
    const reads = { before: [], after: [L(['e7e5', 'g1f3'], 30)], passBefore: [], passAfter: [] };
    expect(reviewFacts(fen, 'e4', true, ['e5'], reads).filter((f) => f.computer === 'squareReads' && f.claims.some((c) => c.startsWith('square:cleared')))).toHaveLength(0);
  });
});
