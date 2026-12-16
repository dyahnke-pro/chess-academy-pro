// Mirror build 15, 6si_sctYAS0 #157: …a6 fails because nothing guards the
// rook on a8 — the bishop on c8 is still at home.
import { describe, it, expect } from 'vitest';
import { takeBackDrops } from './lineTactics';
import { renderDropCutOff } from './teachingSentence';

describe('takeBackDrops — why the dropped piece has no guard', () => {
  it('a4 after …Qb6: the bishop on c8 still at home cuts the a8 rook off', () => {
    const d = takeBackDrops('r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'a4');
    expect(d.map((x) => renderDropCutOff(x, 'w'))).toContain('Nothing guards their rook on a8: their bishop on c8 is still at home, cutting it off along the back rank.');
  });
  it('control: the bishop developed to d7 with the queen still on b6 — the drop stays, no home bishop named', () => {
    const d = takeBackDrops('r3kbnr/p2b1ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'a4');
    expect(d.length).toBeGreaterThan(0);
    expect(d.map((x) => renderDropCutOff(x, 'w')).every((t) => t === null)).toBe(true);
  });
});
