// The develop plan names ONE square a piece (mirror of -FRuDd_oXz4, 2026-12-15):
// with the firing rules off it listed every square a bishop could reach as a
// sequence ("Be2 first, then Bd3, Bc4 and Bb5").
import { describe, it, expect, vi } from 'vitest';
vi.mock('./firingSwitch', () => ({ rawFiring: () => true }));
import { Chess } from 'chess.js';
import { developNextOf, planIdeas } from './planIdeas';

// After 1.e4: the best line starts with a pawn move, so the plan fell to the raw path
// and read "…Nc6 first, then …Na6, …Nh6 and …Nf6".
const AFTER_NC3 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const lines = [
  { rank: 1, evaluation: -30, mate: null, moves: ['e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6'] },
  { rank: 2, evaluation: -35, mate: null, moves: ['c7c5', 'g1f3', 'd7d6', 'd2d4'] },
] as never;

describe('develop plan: one square a piece', () => {
  it('never names two moves of the same piece', () => {
    {
      const ideas = planIdeas({ fen: AFTER_NC3, lines } as never).filter((p) => p.kind === 'develop-next');
      expect(ideas.length).toBeGreaterThan(0);
      for (const p of ideas) {
        if (p.kind !== 'develop-next') continue;
        const side = p.side;
        const froms: string[] = [];
        for (const san of p.moves) {
          if (san.startsWith('O-O')) continue;
          const c = new Chess(AFTER_NC3.replace(/ [wb] /, ` ${side} `));
          const m = c.moves({ verbose: true }).find((x) => x.san === san);
          expect(m, `${san} is a legal first move for ${side}`).toBeTruthy();
          froms.push(m!.from);
        }
        expect(new Set(froms).size, `${p.moves.join(' ')}`).toBe(froms.length);
      }
    }
  });
  it('with no engine lines it says nothing', () => {
    expect(developNextOf(AFTER_NC3, 'w', [])).toEqual([]);
  });
});
