// THE OPENINGS TAB, ONE COACH (PLAN-WHY-DECIDER.md fix P): a move off the
// taught line in Learn / Practice (PlayableLinePlayer) is told apart — engine-bad
// gets the why unit against the lesson's move; a sound move that only leaves
// the line is "playable", never a mistake. Stockfish 16 reads, saved here.
// Before: every wrong move said "Not quite — try to remember the correct move."
import { describe, expect, it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { offLineWhy } from './whyUnit';

const after = (fen: string, san: string): string => { const c = new Chess(fen); c.move(san); return c.fen().split(' ').slice(0, 4).join(' '); };
const analyser = (reads: Record<string, { moves: string[]; cpWhite: number }>) => (fen: string) => Promise.resolve(reads[fen.split(' ').slice(0, 4).join(' ')] ?? null);
const print = (name: string, text: string | undefined): void => { if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## OPENINGS Learn/Practice off the line — ${name}\nBEFORE: Not quite — try to remember the correct move.\nAFTER:  ${text}\n\n`); };

describe('a move off the lesson\'s line', () => {
  it('engine-bad (Scandinavian, …Bg4 for the lesson\'s …Qa5): the why unit, the lesson\'s move unnamed', async () => {
    const fen = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
    const r = (await offLineWhy({ fenBefore: fen, playedSan: 'Bg4', lineSan: 'Qa5', floorCp: 100, analyse: analyser({ [after(fen, 'Bg4')]: { moves: ['c3d5', 'b8a6', 'f2f3'], cpWhite: 900 }, [after(fen, 'Qa5')]: { moves: ['d2d4', 'g8f6'], cpWhite: -40 } }) }))!;
    print('…Bg4 (engine-bad)', r.text);
    expect(r.kind).toBe('worse');
    expect(r.text).toMatch(/^You left this lesson's line here, and it costs you\. Your move let their knight take your queen on d5\./);
    expect(r.text).not.toMatch(/Qa5/);
  });
  it('playable (Italian, …a6 for the lesson\'s …Nf6): no correction', async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const r = (await offLineWhy({ fenBefore: fen, playedSan: 'a6', lineSan: 'Nf6', floorCp: 100, analyse: analyser({ [after(fen, 'a6')]: { moves: ['d2d4', 'd7d6', 'c2c3'], cpWhite: 81 }, [after(fen, 'Nf6')]: { moves: ['d2d3', 'f8c5', 'e1g1'], cpWhite: 22 } }) }))!;
    print('…a6 (playable)', r.text);
    expect(r.kind).toBe('playable');
    expect(r.text).toMatch(/^Your move is playable, but it leaves this lesson's line\./);
    expect(r.text).not.toMatch(/mistake|inaccuracy|costs|Nf6/);
  });
});
