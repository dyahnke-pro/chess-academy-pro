import { describe, expect, it } from 'vitest';
import { findAllowedChain } from './causalChain';
import { renderCausalChain } from './causalChainVoice';

// THE COUNTS ARE SAID ONCE PER CHAIN, BY THE CAUSE — on every stance (review
// walk of David's own speedrun game, 2026-12-02, ply 26, 13…Nxd4):
//
//   "Your Nxd4 pulled the knight off c6, one of the guards on b4 — two pieces
//    attacked it and only one guarded it. They can win the bishop on b4 with
//    Bxb4 — two pieces attack it and only one guards it."
//
// One count about one square, twice, one sentence apart. The rule was already
// in `causalChainVoice` and scoped to the PLAYED branch only, so the `allowed`
// and `missed` chains — which is most of what a review turn is made of —
// repeated it.
const TO_PLY_26 = ['e4', 'c5', 'd4', 'cxd4', 'c3', 'Nf6', 'e5', 'Nd5', 'cxd4', 'd6', 'Nf3', 'Nc6',
  'Bd3', 'Bg4', 'Qb3', 'Bxf3', 'gxf3', 'e6', 'Be3', 'dxe5', 'Qxb7', 'Bb4+', 'Bd2', 'O-O', 'Rg1', 'Nxd4'];

describe('a causal chain states its count once', () => {
  it('ply 26: the guard-removal says the count, the capture does not repeat it', () => {
    const chain = findAllowedChain(TO_PLY_26, 26, 'b');
    expect(chain).not.toBeNull();
    const text = renderCausalChain(chain, { register: 'review', studentColor: 'b', rating: 900 }).join(' ');
    // The chain is about b4: the guard left c6 and the bishop can be won.
    expect(text).toMatch(/guards on b4|guarding b4/);
    const counts = text.match(/pieces attack(ed)? it and only one guard(ed|s) it/g) ?? [];
    expect(counts.length).toBeLessThanOrEqual(1);
  });
});
