import { describe, it, expect } from 'vitest';
import { tempoCount } from './tempoCount';

describe('tempo — a piece walked back home (David 2026-12-06)', () => {
  it('2…Qxd5 3.Nc3 Qd8: the queen is home, the knight is out for free', () => {
    const t = tempoCount(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd8'], 'w');
    expect(t?.text).toMatch(/queen went all the way back home: two queen moves/);
    expect(t?.text).toMatch(/one minor piece out to their none\./);
    expect(t?.text).toMatch(/develop and castle/);
    expect(t?.squares).toEqual(['d8']);
  });

  it('one queen move is not counted, and a capture is never a wasted move', () => {
    expect(tempoCount(['e4', 'd5', 'exd5', 'Qxd5'], 'w')).toBeNull();
    expect(tempoCount(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'], 'w')).toBeNull();
  });

  it('the student must be ahead in development', () => {
    expect(tempoCount(['e4', 'd5', 'exd5', 'Qxd5', 'a3', 'Qd8'], 'w')).toBeNull();
  });
});
