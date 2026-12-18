import { describe, it, expect } from 'vitest';
import {
  buildCriticalMomentQuestion,
  judgeCriticalMomentPick,
  reviewSteerBoards,
  NO_STEER,
  type TurningPointSegmentLike,
  type CriticalMomentRead,
} from './reviewTurningPoint';
import { rankTurns } from './turningPoints';
import { readCriticalMoment, type CriticalFanLine } from './criticalMoment';

// The end-of-review "where did this game turn?" question (David 2026-07-11).
// Candidates + the answer are COMPUTED from the eval record — the student
// self-assesses, the board grades (G0).


describe('the critical moment, asked — review’s second register', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const seg = (over: Partial<TurningPointSegmentLike> = {}): TurningPointSegmentLike => ({
    ply: 21, moveNumber: 11, san: 'e4', playerColor: 'white',
    evalBefore: 0, evalAfter: 0, classification: 'good', fenBefore: START, ...over,
  });
  /** A fan the computer resolves to `count` holding moves at the default band. */
  const fanFor = (count: 1 | 2 | 3, gap = 400): CriticalFanLine[] => {
    const cps = count === 1 ? [0, -gap, -900] : count === 2 ? [0, -10, -900] : [0, -10, -20];
    return cps.map((evaluation, i) => ({ rank: i + 1, evaluation, mate: null, bound: null, moves: ['e2e4'] }));
  };
  const readAt = (count: 1 | 2 | 3, gap = 400): CriticalMomentRead =>
    readCriticalMoment({ topLines: fanFor(count, gap), moverColor: 'w', fen: START })!;

  it('asks at a ply the SWING card can never reach — a found only-move costs nothing', () => {
    const segments = [seg()];                     // evalBefore === evalAfter → zero swing
    expect(rankTurns(segments)).toHaveLength(0);
    const q = buildCriticalMomentQuestion(segments, new Map([[21, readAt(1)]]), 'white', NO_STEER);
    expect(q?.ply).toBe(21);
    expect(q?.found).toBe(true);
    expect(q?.register).toBe('credit');
    expect(q?.reveal).toContain('You found it over the board');
  });

  it('NEVER asks a student to find a move they played (\u00a7G4.5.2)', () => {
    const credit = buildCriticalMomentQuestion([seg({ san: 'e4' })], new Map([[21, readAt(1)]]), 'white', NO_STEER);
    expect(credit?.register).toBe('credit');
    expect(credit?.question).toBeNull();
  });

  it('withholds the move in the question and names it only in the reveal', () => {
    const q = buildCriticalMomentQuestion([seg({ san: 'd4' })], new Map([[21, readAt(1)]]), 'white', NO_STEER);
    expect(q?.register).toBe('ask');
    expect(q?.question).toContain('?');
    expect(q?.question).not.toContain('e4');
    expect(q?.reveal).toContain('e4');
    expect(q?.reveal).toContain('Only one move kept');   // the COUNT, retrospective
  });

  it('names what they actually played when their move did not hold', () => {
    const q = buildCriticalMomentQuestion([seg({ san: 'd4' })], new Map([[21, readAt(1)]]), 'white', NO_STEER);
    expect(q?.found).toBe(false);
    expect(q?.reveal).toContain('You played d4');
    expect(q?.reveal).toContain('Only one move kept you level here, and it was e4');
  });

  it('selects by CRITICALITY — one-move before two-move, then the widest gap', () => {
    const segs = [seg({ ply: 11 }), seg({ ply: 21 }), seg({ ply: 31 })];
    const reads = new Map([[11, readAt(2)], [21, readAt(1, 300)], [31, readAt(1, 900)]]);
    expect(buildCriticalMomentQuestion(segs, reads, 'white', NO_STEER)?.ply).toBe(31);
    // Drop the widest one-move ply → the other one-move ply still beats the fork.
    reads.delete(31);
    expect(buildCriticalMomentQuestion(segs, reads, 'white', NO_STEER)?.ply).toBe(21);
  });

  it('never asks about the OPPONENT’s decision', () => {
    const q = buildCriticalMomentQuestion([seg({ playerColor: 'black' })], new Map([[21, readAt(1)]]), 'white', NO_STEER);
    expect(q).toBeNull();
  });

  it('NEGATIVE CONTROL — an unresolved read asks nothing, and no reads asks nothing', () => {
    expect(buildCriticalMomentQuestion([seg()], new Map([[21, readAt(3)]]), 'white', NO_STEER)).toBeNull();
    expect(buildCriticalMomentQuestion([seg()], new Map(), 'white', NO_STEER)).toBeNull();
    expect(buildCriticalMomentQuestion([], new Map([[21, readAt(1)]]), 'white', NO_STEER)).toBeNull();
  });

  it('grades a pick against the moves that actually held', () => {
    const q = buildCriticalMomentQuestion([seg()], new Map([[21, readAt(1)]]), 'white', NO_STEER)!;
    expect(judgeCriticalMomentPick(q, 'e4')).toBe(true);
    expect(judgeCriticalMomentPick(q, 'Nf3')).toBe(false);
  });

});

describe('the critical moment — the three registers', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const mk = (cps: number[], moves: string[]): CriticalFanLine[] =>
    cps.map((evaluation, i) => ({ rank: i + 1, evaluation, mate: null, bound: null, moves: [moves[i]] }));
  const seg = (san: string): TurningPointSegmentLike => ({
    ply: 21, moveNumber: 11, san, playerColor: 'white',
    evalBefore: 0, evalAfter: 0, classification: 'good', fenBefore: START,
  });
  const readOne = readCriticalMoment({
    topLines: mk([0, -400, -900], ['e2e4', 'd2d4', 'g1f3']), moverColor: 'w', fen: START,
  })!;
  const readTwo = readCriticalMoment({
    topLines: mk([0, -10, -900], ['e2e4', 'd2d4', 'g1f3']), moverColor: 'w', fen: START,
  })!;

  it('the discards are real engine lines, kept apart from the holders', () => {
    expect(readOne.holdingSans).toEqual(['e4']);
    expect(readOne.discardedSans).toEqual(['d4', 'Nf3']);
    expect(readTwo.holdingSans).toEqual(['e4', 'd4']);
    expect(readTwo.discardedSans).toEqual(['Nf3']);
  });

  it('CREDIT — they held it: stated, never asked, no chips', () => {
    const q = buildCriticalMomentQuestion([seg('e4')], new Map([[21, readOne]]), 'white', NO_STEER)!;
    expect(q.register).toBe('credit');
    expect(q.question).toBeNull();
    expect(q.choices).toEqual([]);
  });

  it('ASK — they missed the ONLY move: a real question, chips from the fan itself', () => {
    const q = buildCriticalMomentQuestion([seg('d4')], new Map([[21, readOne]]), 'white', NO_STEER)!;
    expect(q.register).toBe('ask');
    expect(q.question).toBeTruthy();
    expect([...q.choices].sort()).toEqual(['Nf3', 'd4', 'e4']);
    // Exactly ONE chip is right — a question with two right answers is not one.
    expect(q.choices.filter((c) => judgeCriticalMomentPick(q, c))).toEqual(['e4']);
  });

  it('ASK — the chip order rotates on the ply, so the answer is not always first', () => {
    const at = (ply: number): readonly string[] =>
      buildCriticalMomentQuestion([{ ...seg('d4'), ply }], new Map([[ply, readOne]]), 'white', NO_STEER)!.choices;
    const orders = new Set([at(21).join(), at(22).join(), at(23).join()]);
    expect(orders.size).toBeGreaterThan(1);
    expect(at(21)).toEqual(at(21));   // deterministic, never Math.random
  });

  it('NOTE — they missed a TWO-move fork: stated, because two right chips is not a question', () => {
    const q = buildCriticalMomentQuestion([seg('Nf3')], new Map([[21, readTwo]]), 'white', NO_STEER)!;
    expect(q.register).toBe('note');
    expect(q.question).toBeNull();
    expect(q.choices).toEqual([]);
    expect(q.reveal).toContain('You played Nf3');
    expect(q.reveal).toContain('Two moves kept you level here — e4 and d4');
  });

  it('the chips always include what they actually played, even off the fan', () => {
    const q = buildCriticalMomentQuestion([seg('h3')], new Map([[21, readOne]]), 'white', NO_STEER)!;
    expect([...q.choices].sort()).toEqual(['Nf3', 'd4', 'e4', 'h3']);
  });
});

// COACH-PERSONA §6b (David 2026-12-17): Review asks first about the game's
// biggest slip OF THE KIND THE RECORD SHOWS MOST. The record steers which
// moment is asked; it is never read back.
describe('the record steers the first question', () => {
  const A = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const B = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  const fan = (gap: number): CriticalMomentRead =>
    readCriticalMoment({ topLines: [0, -gap, -900].map((evaluation, i) => ({ rank: i + 1, evaluation, mate: null, bound: null, moves: ['g1f3'] })), moverColor: 'w', fen: B })!;
  const segs: TurningPointSegmentLike[] = [
    { ply: 3, moveNumber: 2, san: 'a3', playerColor: 'white', evalBefore: 0, evalAfter: -300, classification: 'mistake', fenBefore: B },
    { ply: 5, moveNumber: 3, san: 'h3', playerColor: 'white', evalBefore: 0, evalAfter: -500, classification: 'blunder', fenBefore: B.replace(' 0 2', ' 0 3') },
  ];
  const reads = new Map([[3, fan(300)], [5, fan(600)]]);
  const record = [
    { tag: 'hanging-piece', fen: A, sourceGameId: 'old1' },
    { tag: 'hanging-piece', fen: A, sourceGameId: 'old2' },
    { tag: 'hanging-piece', fen: B, sourceGameId: 'g' },
    { tag: 'missed-tactic', fen: B.replace(' 0 2', ' 0 3'), sourceGameId: 'g' },
  ];
  it('picks the kind the record shows most, across games, and returns this game\'s boards of it', () => {
    const steer = reviewSteerBoards(record, 'g');
    expect([...steer]).toEqual([B.split(' ').slice(0, 4).join(' ')]);
    expect(reviewSteerBoards([], 'g')).toBe(NO_STEER);
    expect(reviewSteerBoards([{ tag: 'other', fen: A, sourceGameId: 'g' }], 'g').size).toBe(0);
  });
  it('the steered slip is asked first, ahead of a wider gap elsewhere', () => {
    const plain = buildCriticalMomentQuestion(segs, reads, 'white', NO_STEER);
    expect(plain?.ply).toBe(5);                  // no record: the widest gap
    const s3 = { ...segs[0], fenBefore: A.replace(' b ', ' w ') };
    const steered = buildCriticalMomentQuestion([s3, segs[1]], new Map([[3, fan(300)], [5, fan(600)]]), 'white', new Set([A.replace(' b ', ' w ').split(' ').slice(0, 4).join(' ')]));
    expect(steered?.ply).toBe(3);                // the record's kind is asked first
    expect(steered?.register).toBe('ask');       // still a question, before any reveal
    expect(steered?.question).toBeTruthy();
    expect(steered?.reveal.startsWith('You played a3.')).toBe(true);
  });
});
