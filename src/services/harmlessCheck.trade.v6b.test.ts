// v6b #51 (Sicilian ply 20): …a6 asks the bishop on b5 to move or to trade
// itself off with Bxd7, giving up the bishop pair.
import { describe, it, expect } from 'vitest';
import { harmlessAttack } from './harmlessCheck';
import { renderHarmlessAttack } from './teachingSentence';

describe('the harmless attack names the trade way out', () => {
  it('…a6: Bxd7 trades the bishop off, giving up their bishop pair', () => {
    const h = harmlessAttack('r1b2rk1/ppqnbppp/3ppn2/1B6/P2QP3/2N2N1P/1PP2PP1/R1BR2K1 b - - 0 10', 'a6', []);
    expect(h?.trades).toEqual(['Bxd7']);
    expect(h?.givesPair).toBe(true);
    const t = renderHarmlessAttack({ mine: false, moveSan: '…a6', target: h!.target, targetPiece: 'bishop', steps: h!.steps, trade: 'Bxd7', givesPair: true });
    expect(t).toMatch(/Or they trade it off with Bxd7, giving up their bishop pair\.$/);
  });
  it('control: with no dark bishop of theirs, the trade gives up no pair', () => {
    const h = harmlessAttack('r1b2rk1/ppqnbppp/3ppn2/1B6/P2QP3/2N2N1P/1PP2PP1/R2R2K1 b - - 0 10', 'a6', []);
    expect(h?.givesPair).toBe(false);
  });
});
