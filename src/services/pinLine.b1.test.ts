// Two pieces on one line: look for the pin (475QvJRimkI 19…Bxe5: rooks e7 and f8 on a3–f8).
import { it, expect } from 'vitest';
import { findPinLines } from './pinPressure';
import { renderPinLine } from './teachingSentence';

it('after …Bxe5 the e7 and f8 rooks share the a3–f8 diagonal and Be3 can reach c5', () => {
  const fen = '2k2rn1/ppqnr2p/2p2pp1/4b3/2N1P3/2PBBR1Q/PP4PP/5RK1 w - - 0 20';
  const ls = findPinLines(fen).filter((l) => l.front.square === 'e7');
  expect(ls).toHaveLength(1);
  expect(ls[0]).toMatchObject({ side: 'b', back: { square: 'f8', piece: 'r' }, shape: 'diagonal' });
  expect(ls[0].pinSquares).toContain('c5');
  expect(renderPinLine({ mine: false, front: { square: 'e7', piece: 'rook' }, back: { square: 'f8', piece: 'rook' }, shape: 'diagonal', slider: 'bishop or queen' }))
    .toBe('Their rooks on e7 and f8 stand on one diagonal: a bishop or queen of yours landing on it would pin the rook to the rook. Look for the pin.');
});
it('with the d6 bishop still between, there is no line yet', () => {
  expect(findPinLines('2k2rn1/ppqnr2p/2pb1pp1/4P3/2N1P3/2PBBR1Q/PP4PP/5RK1 b - - 0 19').filter((l) => l.front.square === 'e7')).toHaveLength(0);
});
