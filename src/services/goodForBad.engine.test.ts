// "No need for …Nxd3" was said on a board where the engine's best move was
// …Nxd3 (-FRuDd_oXz4, after Bxc5). A verdict on the trade needs the engine.
import { describe, it, expect } from 'vitest';
import { goodForBad, captureIsNoBargain } from './goodForBad';
import { readBoardAll } from './boardComputers';

const FEN = 'r1b2rk1/p1p1qppp/1p1p4/2BPp2P/2P1Pn2/3B2P1/P1P2P1K/R2Q1RN1 b - - 0 17';
const said = (lines: Array<{ moves: string[]; cp: number | null; mate: number | null }> | null): string[] =>
  readBoardAll('centralKingDanger', { fen: FEN, student: 'w', namesMoves: true, lines }).map((f) => f.text).filter((t) => /Nxd3/.test(t));

describe('goodForBad: the verdict waits for the engine', () => {
  it('the board reads as a good knight for a bad bishop', () => {
    expect(goodForBad(FEN)).toMatchObject({ knight: 'f4', bishop: 'd3', capture: 'Nxd3' });
  });
  it('the capture is the engine\'s own choice: nothing is said against it', () => {
    const reads = [{ moves: ['f4d3', 'c2d3'], cp: -20, mate: null }, { moves: ['b6c5', 'g3f4'], cp: 60, mate: null }];
    expect(captureIsNoBargain(FEN, { from: 'f4', to: 'd3' }, reads)).toBe(false);
    expect(said(reads)).toEqual([]);
  });
  it('no engine read: no verdict', () => {
    expect(said(null)).toEqual([]);
  });
  it('control: the engine has the capture well below its first choice, and the verdict is said', () => {
    const reads = [{ moves: ['b6c5', 'g3f4'], cp: -60, mate: null }, { moves: ['f4d3', 'c2d3'], cp: 40, mate: null }];
    expect(captureIsNoBargain(FEN, { from: 'f4', to: 'd3' }, reads)).toBe(true);
    expect(said(reads).length).toBe(1);
  });
});
