// Mirror build 6, -FRuDd_oXz4 #228/#229: the capture that uncovers an x-ray is
// worth calculating — and the line is worked out to the end.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const run = (fen: string, san: string) =>
  habitMoments({ fenBefore: fen, san, history: [], student: 'w', before: [], after: [], every: null, clock: null }).find((x) => x.kind === 'undefended' && x.how === 'xray');

describe('undefended x-ray — the uncovering capture', () => {
  it('his line …f5: the knight on f3 can step off with Nxe5, opening the queen onto h5', () => {
    const m = run('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13', 'f5');
    expect(m).toMatchObject({ kind: 'undefended', how: 'xray', uncover: { san: 'Nxe5', takes: 'p' } });
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toMatch(/ A capture that uncovers an x-ray is always worth calculating: Nxe5 takes a pawn and opens the line\. Work it out to the end, and do not stop at the first count of material\.$/);
  });
  it('control: the front piece has no capture — the x-ray sentence stands alone', () => {
    // The same board without the pawn on e5: the knight on f3 has nothing to take.
    const m = run('r1b2rk1/p1p1qppp/1p1p2n1/3P3n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13', 'f5');
    expect(m).toMatchObject({ kind: 'undefended', how: 'xray', uncover: null });
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).not.toMatch(/worth calculating/);
  });
});
