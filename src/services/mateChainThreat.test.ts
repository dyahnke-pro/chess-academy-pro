// A check with ONE answer that leads into a check-then-mate net is a threat to be met now.
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';
import { checkChainMateAgainst } from './threatOut';

const say = (fenBefore: string, san: string): string[] =>
  situationLessons(fenBefore, san).filter((l) => l.id === 'mate-in-two-threat').map((l) => renderSituationLesson(l, 'w', 'k'));

describe('a forced chain of checks ending in mate is said as the threat', () => {
  it('the queen takes on g4 and the rook check on g8 is the threat', () => {
    const out = say('2Q1rk2/p1p2r2/3p2Rp/2pP4/2P2ppq/7N/P1P2P2/5K1R w - - 6 32', 'Qxg4');
    expect(out).toHaveLength(1);
    expect(out[0]).toBe('Your pieces threaten a forced mate, and it starts with the check on g8: your rook on g6 checks there, the only answer is …Ke7, and then your queen on g4 checks on e6 and every answer allows mate next move. A mate threat comes first, so it has to be answered now.');
  });
  it('the real board after the capture: the chain is found', () => {
    const t = checkChainMateAgainst('4rk2/p1p2r2/3p2Rp/2pP4/2P2pQq/7N/P1P2P2/5K1R b - - 0 32', 'b');
    expect(t?.first.san).toBe('Rg8+');
    expect(t?.only).toBe('Ke7');
  });
  it('no chain when the first check has two answers', () => {
    // the same board with their rook off e8: the king can also step to e8
    expect(checkChainMateAgainst('5k2/p1p2r2/3p2Rp/2pP4/2P2pQq/7N/P1P2P2/5K1R b - - 0 32', 'b')).toBeNull();
    expect(say('4rk2/p1p2r2/3p2Rp/2pP4/2P2pQq/7N/P1P2P2/5K1R b - - 0 32', 'a6')).toEqual([]);
  });
});
