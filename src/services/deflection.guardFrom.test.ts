// The guard is named on its own square, never on the square it guards (Danya
// v4 26ZXZEiudhA game 1, 16…Nxe5: the queen stands on d6 and guards d5).
import { it, expect } from 'vitest';
import { deflectionOn } from './deflection';
import { renderDeflection } from './teachingSentence';

it('dxe5 pulls the queen on d6 away from guarding d5 — never "off d5"', () => {
  const d = deflectionOn('r5k1/2p1p1b1/1p1q2pp/p2pnb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R w - - 0 17');
  expect(d).toMatchObject({ move: 'dxe5', defender: { piece: 'q', from: 'd6' }, target: { square: 'd5' } });
  for (const stem of [0, 1]) {
    const s = renderDeflection({ mine: false, names: true, now: true, move: d!.move, defender: 'q', from: 'd6', target: d!.target.piece, square: 'd5', follow: d!.follow, stem });
    expect(s).toMatch(/queen on d6/);
    expect(s).not.toMatch(/queen off d5/);
  }
});
