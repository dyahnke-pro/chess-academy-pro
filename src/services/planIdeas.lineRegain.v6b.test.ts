// v6b F23/F24 (Sicilian line board after Bf4 …e5 Nxe5): the regain is said
// with the moves before it — never "After …dxe5, Bxf6" skipping Bxe5 …Qa5.
import { describe, it, expect } from 'vitest';
import { planIdeas, type PlanIdea } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const FEN = 'r4rk1/1pqbbppp/p2p1n2/4N3/P2QPB2/2N4P/1PP2PP1/R2R2K1 b - - 0 13';

describe('line-regain says the whole line to the regain', () => {
  it('the third move of the line comes with the two before it', () => {
    const ps = planIdeas({ fen: FEN, prior: null, lines: [{ moves: ['d6e5', 'f4e5', 'c7a5', 'e5f6', 'e7f6'], cp: 300, mate: null }] });
    const p = ps.find((x) => x.kind === 'line-regain') as Extract<PlanIdea, { kind: 'line-regain' }> | undefined;
    expect(p).toMatchObject({ after: 'dxe5', between: ['Bxe5', 'Qa5'], regain: 'Bxf6' });
    const t = renderPlanIdea(p!, 'b', 'k');
    expect(t).toContain('After …dxe5 Bxe5 …Qa5, Bxf6 wins');
  });
});
