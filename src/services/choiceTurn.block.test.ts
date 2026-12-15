// The king on the square its own rook needs (mirror -FRuDd_oXz4 #356): after
// Ne6+ the king went to e7; on e8 the check that follows is blocked with …Re7.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import type { AnalysisLine } from '../types';
import { lineCompare } from './choiceTurn';
import { renderLineCompare } from './teachingSentence';

const FEN = '5k2/p1p2r2/3pN2p/2pP4/6R1/8/r4PK1/4R3 b - - 1 37';
const uci = (fen: string, sans: string[]): string[] => { const c = new Chess(fen); return sans.map((s) => { const m = c.move(s); return `${m.from}${m.to}${m.promotion ?? ''}`; }); };
const line = (sans: string[], cp: number): AnalysisLine => ({ moves: uci(FEN, sans), evaluation: cp, mate: null } as unknown as AnalysisLine);
// The engine's two reads of the board (depth 12), White's view.
const KE8 = line(['Ke8', 'Nxc5+', 'Kf8', 'Ne6+', 'Ke8', 'Ng5+', 'Re7', 'Ne4', 'Re5'], 332);
const KE7 = line(['Ke7', 'Ng5+', 'Kf8', 'Nxf7', 'Kxf7', 'Re3', 'Kf6'], 512);

describe('lineCompare: the king move that takes the blocking square', () => {
  it('…Ke7: on e8 the check is blocked with Re7', () => {
    const r = lineCompare(FEN, 'Ke7', [KE8, KE7], null, 180);
    expect(r?.block).toEqual({ square: 'e7', piece: 'r', check: 'Ng5+', by: 'Re7' });
    const text = renderLineCompare({ ...r!, who: 'they', whose: 'their' });
    expect(text).toBe('After Ke7 Ng5+ Kf8 Nxf7 Kxf7, they give up a rook for a knight. Ke8 keeps it. On e7 the king stands on the square their rook needs: after Ke8, the check Ng5+ is blocked with Re7.');
  });
  it('control: a best line with no block on e7 gives the comparison alone', () => {
    const noBlock = line(['Ke8', 'Nxc5+', 'Kf8', 'Ne6+', 'Ke8', 'Rg8+', 'Kd7'], 332);
    const r = lineCompare(FEN, 'Ke7', [noBlock, KE7], null, 180);
    expect(r).not.toBeNull();
    expect(r!.block).toBeUndefined();
    expect(renderLineCompare({ ...r!, who: 'they', whose: 'their' })).toMatch(/Ke8 keeps it\.$/);
  });
});
