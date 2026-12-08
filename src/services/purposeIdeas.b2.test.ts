// Danya gold move-purpose / plan (builder 2, 2026-12-08): the room a move
// makes for a piece aimed at the king, read off the board, and the king-aimed
// retreats of a piece the move kicks. Real boards from the transcript gold.
import { describe, it, expect } from 'vitest';
import { purposeIdeas } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';

const run = (fenBefore: string, san: string) => purposeIdeas({ fenBefore, san, lines: [], before: [], after: [], passAfter: [] });

describe('room read off the board', () => {
  it('Nde5 clears d3 for the bishop, which then bears on h7 (26ZXZEiudhA 19.Nde5)', () => {
    const r = run('r2r2k1/2pbnppp/pp2p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 w - - 2 19', 'Nde5').find((x) => x.kind === 'room');
    expect(r).toMatchObject({ kind: 'room', vacated: 'd3', follow: { san: 'Bd3', to: 'd3' }, point: { kind: 'king', square: 'h7' } });
    expect(renderPurposeIdea(r!, 'Nde5', true, 'k')).toMatch(/clears d3 for your bishop.*Bd3 can follow.*h7/);
  });
  it('no room when the freed square aims at nothing (1.e4 opens nothing for a king aim)', () => {
    expect(run('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4').some((x) => x.kind === 'room')).toBe(false);
  });
});

describe('kickRetreat', () => {
  it('…Na5 hits the bishop on c4, which drops back to d3 or a2 at the king on g8 (26ZXZEiudhA 12…Na5)', () => {
    const r = run('r1br2k1/1pp1bppp/p1n1pn2/6B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 b - - 0 12', 'Na5').find((x) => x.kind === 'kickRetreat');
    expect(r).toBeTruthy();
    if (r?.kind !== 'kickRetreat') return;
    expect(r.victim).toEqual({ square: 'c4', piece: 'b' });
    expect(r.to).toContain('d3');
    expect(renderPurposeIdea(r, '…Na5', false, 'k')).toMatch(/your bishop on c4.*d3.*their king on g8/);
  });
  it('…a6 on the Ruy bishop: only Bc4, aimed at f7, is named (a4 is blocked by the knight)', () => {
    const r = run('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'a6').find((x) => x.kind === 'kickRetreat');
    expect(r?.kind === 'kickRetreat' && r.to).toEqual(['c4']);
  });
  it('no kickRetreat when no retreat reaches the king (a3 on a far knight)', () => {
    expect(run('4k3/8/8/8/1n6/8/P7/4K3 w - - 0 1', 'a3').some((x) => x.kind === 'kickRetreat')).toBe(false);
  });
});
