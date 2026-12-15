// The develop plan with the firing rules off (mirror of -FRuDd_oXz4, 2026-12-15):
// it read "…Nc6 first, then …Na6, …Nh6 and …Nf6" — every legal square, as a
// sequence. It names each piece's squares as CHOICES and leaves out the
// obviously bad ones (David: no cap per piece; no obvious bad choices).
import { describe, it, expect, vi } from 'vitest';
vi.mock('./firingSwitch', () => ({ rawFiring: () => true }));
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const dev = (fen: string, lines: unknown[]) => planIdeas({ fen, lines } as never).filter((p) => p.kind === 'develop-next');

describe('develop plan: choices per piece, no obviously bad squares', () => {
  it('after 1.e4: Black knights to c6 and f6, never the rim', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const lines = [{ rank: 1, evaluation: -30, mate: null, moves: ['e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6'] }];
    const b = dev(fen, lines).find((p) => p.side === 'b');
    expect(b && b.kind === 'develop-next' && b.moves.sort()).toEqual(['Nc6', 'Nf6']);
    expect(b && b.kind === 'develop-next' && b.groups?.length).toBe(2);
  });
  it('several good squares for one piece are all named, as choices', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Nc3 Nf6, White to move; best line starts with d4.
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4';
    const lines = [{ rank: 1, evaluation: 20, mate: null, moves: ['d2d4', 'e5d4', 'f3d4', 'f8b4'] }];
    const w = dev(fen, lines).find((p) => p.side === 'w');
    if (!w || w.kind !== 'develop-next') throw new Error('no plan');
    expect(w.moves).toEqual(expect.arrayContaining(['Bc4', 'Bb5', 'Be2']));
    expect(w.moves).not.toContain('Bd3'); // shuts in the d2 pawn
    expect(w.moves).not.toContain('Ba6'); // simply lost
    expect(renderPlanIdea(w, 'w', 'k')).toMatch(/ or /);
    expect(renderPlanIdea(w, 'w', 'k')).not.toMatch(/first, then/);
  });
});
