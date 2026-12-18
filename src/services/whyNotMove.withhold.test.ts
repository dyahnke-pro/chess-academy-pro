// Hand walk 2026-12-17, R1: Review's walk said "The engine prefers e-pawn
// takes d5" on the board before the student's move, a breath before the find
// card asked for that very move. A try read BEFORE the student's move keeps
// the engine's best unnamed when the game's move missed it (advantageWasMissed).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readBoardAll } from './boardComputers';
import type { WeighRead } from './weighedMoves';

const R = JSON.parse(readFileSync('src/test/fixtures/whynot-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
const FEN = 'r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11';
const texts = (student: 'w' | 'b', next: string | null): string[] =>
  readBoardAll('whyNotMove', { fen: FEN, student, rating: 1500, reads: R[FEN] ?? null, played: null, priorMove: null, next }).map((f) => f.text);

describe('a try before the student\'s move never names the move they had to find', () => {
  it('the student went on with …Bc5 (not the best): the engine\'s best stays unnamed', () => {
    const t = texts('b', 'Bc5');
    expect(t.some((x) => x.includes('Nde4 hits your bishop on c5'))).toBe(true);
    expect(t.some((x) => x.includes('The engine prefers …Bxc3'))).toBe(false);
  });
  it('the student played the best: naming it hands nothing over', () => {
    expect(texts('b', 'Bxc3')).toContain('After …Bc5, Nde4 hits your bishop on c5, and they gain a tempo. The engine prefers …Bxc3.');
  });
  it('their move: no withholding (it is not the student\'s find)', () => {
    expect(texts('w', 'Bc5').some((x) => x.includes('The engine prefers …Bxc3'))).toBe(true);
  });
  it('no game move known (a lesson, chat): said as before', () => {
    expect(texts('b', null)).toContain('After …Bc5, Nde4 hits your bishop on c5, and they gain a tempo. The engine prefers …Bxc3.');
  });
});
