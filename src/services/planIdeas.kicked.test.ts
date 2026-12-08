// if-kicked, the kick just played (Danya gold plan, 26ZXZEiudhA 12…Na5: "if
// …Na5, the bishop drops to d3 aiming at the king").
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const after = (fen: string, san: string): string => { const c = new Chess(fen); c.move(san); return c.fen(); };
describe('if-kicked after the kick', () => {
  it('…Na5 hits the bishop on c4, which can drop back to d3 (b3 blocks a2) at the king on g8', () => {
    const fb = 'r1br2k1/1pp1bppp/p1n1pn2/6B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 b - - 0 12';
    const all = planIdeas({ fen: after(fb, "Na5"), prior: { fenBefore: fb, san: "Na5" }, lines: [] }); const p = all.find((x) => x.kind === "if-kicked");
    expect(p).toMatchObject({ played: true, from: 'c4', king: 'g8' });
    expect(renderPlanIdea(p!, 'w', 'k')).toMatch(/^Their …Na5 hits your bishop on c4, but it can drop back to d3, aimed at their king on g8\.$/);
  });
  it('silent when no retreat reaches the king (a3 on a far knight)', () => {
    const fb = '4k3/8/8/8/1n6/8/P7/4K3 w - - 0 1';
    expect(planIdeas({ fen: after(fb, 'a3'), prior: { fenBefore: fb, san: 'a3' }, lines: [] }).some((x) => x.kind === 'if-kicked')).toBe(false);
  });
});
