// "With your king on g2 still in the middle…" (-FRuDd_oXz4, plies 38-44): g2 is
// the wing. A wing king is exposed only with its pawns gone, and is said so.
import { describe, it, expect } from 'vitest';
import { keepQueens } from './keepQueens';
import { renderKeepQueens } from './teachingSentence';

describe('keepQueens: a king on the wing', () => {
  const G2 = 'r5k1/p1p3pp/3p4/2pP1r1P/2P2p1q/5Q2/P1P2PK1/R4RN1 w - - 0 23';
  it('g2 with one pawn left beside it: exposed, and never called the middle', () => {
    const r = keepQueens(G2);
    expect(r).toMatchObject({ exposed: 'w', king: 'g2' });
    for (const trade of [null, 'Qh3']) {
      const t = renderKeepQueens({ mine: true, king: 'g2', trade });
      expect(t).toMatch(/pawn cover/);
      expect(t).not.toMatch(/in the middle|never got castled/);
    }
    expect(renderKeepQueens({ mine: false, king: 'g7', trade: null })).not.toMatch(/in the middle|never got castled/);
  });
  it('control: a king on g2 behind f2, g3 and h2 is at home, nothing is said', () => {
    const HOME = 'r5k1/p1p3pp/3p4/2pP1r2/2P2p1q/5QP1/P1P2PKP/R4RN1 w - - 0 23';
    expect(keepQueens(HOME)).toBeNull();
  });
  it('control: a king in the centre keeps the old words', () => {
    expect(renderKeepQueens({ mine: true, king: 'e2', trade: null })).toMatch(/in the middle/);
  });
});
