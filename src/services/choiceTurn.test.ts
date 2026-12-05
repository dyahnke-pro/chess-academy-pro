import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { replayPlies, linesOf, type ReplayGame } from '../test/replayGame';
import { lineCompare, playedEarly } from './choiceTurn';
import { renderLineCompare, renderMoveOrder } from './teachingSentence';

// His own speedrun games, with the engine reads saved beside them.
const game = (f: string): ReplayGame => JSON.parse(readFileSync(`src/test/fixtures/${f}`, 'utf8')) as ReplayGame;
const ply = (g: ReplayGame, n: number) => replayPlies(g)[n - 1];
const uciOf = (fen: string, san: string): string => { const m = new Chess(fen).move(san); return `${m.from}${m.to}${m.promotion ?? ''}`; };

describe('lineCompare — the lines compared (his Rossolimo speedrun)', () => {
  it('30…Bf6: after Qxe6+ the line gives up a knight and a pawn; Ne5 keeps it', () => {
    const p = ply(game('choice-rossolimoDanya.json'), 30);
    const r = lineCompare(p.fenBefore, p.san, linesOf(p.before), [uciOf(p.fenBefore, p.san), ...(linesOf(p.after)[0]?.moves ?? [])], p.costCp);
    expect(r).not.toBeNull();
    expect(r!.best).toBe('Ne5');
    const text = renderLineCompare({ ...r!, who: 'they', whose: 'their' });
    expect(text).toMatch(/^After Bf6 Qxe6\+/);
    expect(text).toMatch(/Ne5 keeps it\.$/);
  });
  it('a move that costs under a point is never compared', () => {
    const p = ply(game('choice-rossolimoDanya.json'), 30);
    expect(lineCompare(p.fenBefore, p.san, linesOf(p.before), null, 40)).toBeNull();
  });
});

describe('playedEarly — not yet, first this', () => {
  it('41.Bxe5 played before the rook takes: first Rxe5', () => {
    const p = ply(game('choice-d_JyTKdxfD8no.json'), 41);
    const r = playedEarly(p.fenBefore, p.san, linesOf(p.before), p.costCp);
    expect(r?.first).toBe('Rxe5');
    expect(renderMoveOrder({ played: p.san, first: r!.first, cost: null })).toBe('Bxe5 is the right idea in the wrong order: first Rxe5, then Bxe5.');
  });
});
