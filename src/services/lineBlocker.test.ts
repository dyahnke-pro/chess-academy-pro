// Mirror PmStO-m1Eu4 #53: White's knight on c3 is tied there — it stands
// between Black's queen on c7 and the unguarded pawn on c2.
import { describe, it, expect } from 'vitest';
import { lineBlocker } from './lineBlocker';
import { renderLineBlocker } from './teachingSentence';

describe('lineBlocker', () => {
  it('ply 19: the c3 knight shuts the c-file between …Qc7 and c2', () => {
    const r = lineBlocker('r1b2rk1/ppqnbppp/3ppn2/1B6/P2QP3/2N2N1P/1PP2PP1/R1BR2K1 b - - 0 10', 'b');
    expect(r).toEqual({ side: 'b', slider: { piece: 'q', square: 'c7' }, blocker: { piece: 'n', square: 'c3' }, target: { piece: 'p', square: 'c2' } });
    expect(renderLineBlocker({ mine: true, blocker: 'knight', blockerSq: 'c3', slider: 'queen', sliderSq: 'c7', target: 'pawn', targetSq: 'c2' }))
      .toBe('Their knight on c3 is tied there: it stands between your queen on c7 and their pawn on c2, which can be won once it moves.');
  });
  it('with c2 guarded by a rook on c1 the knight is free', () => {
    expect(lineBlocker('r1b2rk1/ppqnbppp/3ppn2/1B6/P2QP3/2N2N1P/1PP2PP1/2RR2K1 b - - 0 10', 'b')).toBeNull();
  });
  it('a blocker that can take the slider is not tied', () => {
    expect(lineBlocker('r1b2rk1/pp3ppp/1n2p3/1Bp3q1/4N1Q1/3P4/PPP2PPP/R3K2R w KQ - 4 13', 'b')).toBeNull();
  });
});
