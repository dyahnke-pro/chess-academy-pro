// develop-next with the target after it (Danya gold plan, 6si_sctYAS0 12:
// "finish development before going after c4").
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const FEN = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R w KQkq - 0 12';
const lines = (fen: string) => {
  const k = fen.split(' ').slice(0, 4).join(' ');
  for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) {
    try { const r = JSON.parse(l); if (r.fen.split(' ').slice(0, 4).join(' ') === k) return r.lines.map((x: { uci: string[]; cp: number; mate: number | null }) => ({ moves: x.uci, cp: x.cp, mate: x.mate })); } catch { /* */ }
  }
  return [];
};
describe('develop-next: before the target', () => {
  it('White: O-O, then Nbd2, before going after the pawn on c4', () => {
    const p = planIdeas({ fen: FEN, prior: null, lines: lines(FEN) }).find((x) => x.kind === 'develop-next' && x.side === 'w');
    expect(p).toMatchObject({ then: 'c4' });
    expect(renderPlanIdea(p!, 'w', 'k')).toMatch(/^Finish development before going after their pawn on c4: O-O, then Nbd2 first\.$/);
  });
});
