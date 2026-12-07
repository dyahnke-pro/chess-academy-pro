// A READ OF THE BOARD BEFORE A PLAYED MOVE SPEAKS OF THAT MOVE (transcript
// gold, 2026-12-06): "The break is ready now — c5" was read on the board
// before a lesson's move and named the engine's move, so on a turn whose move
// was another one the lesson advised a move that was never played.
import { describe, it, expect } from 'vitest';
import { speedRunReads } from './speedRunReads';
import { depthClauses } from './thinkAloud';
import type { AnalysisLine } from '../types';

// 1.e4 e6 2.d4 d5 3.e5: the c5 break is Black's move (engine first).
const FEN = 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3';
const LINES: AnalysisLine[] = [
  { rank: 1, evaluation: 20, mate: null, moves: ['c7c5', 'c2c3', 'b8c6', 'g1f3'] },
  { rank: 2, evaluation: 110, mate: null, moves: ['b8c6', 'g1f3', 'f7f6', 'f1b5'] },
  { rank: 3, evaluation: 120, mate: null, moves: ['g8e7', 'g1f3', 'b7b6', 'c2c3'] },
];
const breakRead = (played: string | null): boolean =>
  speedRunReads({ fen: FEN, me: 'b', lines: LINES, inTheory: null, played }).some((r) => r.claim === 'srr:break-ready:c5');

describe('speed-run reads on a played move', () => {
  it('the live board (no move played yet) says the break is ready', () => {
    expect(breakRead(null)).toBe(true);
  });
  it('on the move that played it, it is said of that move', () => {
    expect(breakRead('c5')).toBe(true);
  });
  it('on a turn whose move was another one, it is not said (failed before the fix)', () => {
    expect(breakRead('Nc6')).toBe(false);
  });
  it('the depth clauses for a lesson move hold every read naming the engine move', () => {
    const said = depthClauses({ fen: FEN, history: ['e4', 'e6', 'd4', 'd5', 'e5'], topLines: LINES, played: 'Nc6', studentColor: 'b', nameMove: true, theory: false, sound: null } as Parameters<typeof depthClauses>[0]);
    expect(said.some((c) => /\bc5\b/.test(c.text) && /ready now/.test(c.text))).toBe(false);
  });
});
