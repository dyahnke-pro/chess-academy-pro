// A guarded rook deep in their half also keeps safe squares as far forward
// (video 4 game 1: the rook on f4 is guarded by the queen on d6, and it can
// step to e4).
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';
import type { WeighRead } from './weighedMoves';

const r = (evaluation: number, uci: string): WeighRead => ({ evaluation, mate: null, moves: uci.split(' '), earlier: null });
const texts = (fen: string, reads: WeighRead[], played: string | null): string[] =>
  readBoardAll('whyNotMove', { fen, student: 'b', rating: 1500, reads, played, priorMove: null, next: null }).map((f) => f.text);

describe('the guarded piece far up the board', () => {
  const FEN = 'r5k1/p1p1p1b1/1pnq2pp/3p1b2/3P1r2/1NPQ1N1P/PP3PP1/2KR3R w - - 2 15';
  const READS = [
    r(-532, 'd3e2 f4e4 e2b5 f5d7 b3d2 e4e6 b5d3 a8f8'),
    r(-535, 'd3e3 f4e4 e3d3 a8f8 b3d2 e4e6 d3b5 c6d8'),
    r(-590, 'd3b5 f4f3 g2f3 g8h7 b3d2 a7a6 b5e2 h6h5'),
    r(-578, 'd3d2 f4f3 g2f3 g8h7 b3a1 h6h5 a1c2 a8f8'),
  ];
  it('Qd2 hits the rook on f4: guarded by the queen on d6, and e4 is there for it', () => {
    const t = texts(FEN, READS, 'Qd2');
    const line = t.find((x) => /Qd2 hits your rook on f4, but it is guarded/.test(x));
    expect(line).toBeTruthy();
    expect(line).toMatch(/Your rook can also step to [^.]*e4[^.]* and stay just as far up the board/);
  });
  it('control: Bg5 hits a knight on f6 in its own half — no forward squares said', () => {
    const fen = 'r2qk2r/pp1n1ppp/2pb1n2/4p3/2BPP3/2P2R2/PP4PP/RNB1Q1K1 w kq - 1 11';
    const t = readBoardAll('whyNotMove', { fen, student: 'b', rating: 1500, reads: [r(30, 'c1g5 h7h6'), r(20, 'b1d2 e8g8'), r(10, 'h2h3 e8g8')], played: 'Bg5', priorMove: null, next: null }).map((f) => f.text);
    expect(t.some((x) => /stay just as far up the board/.test(x))).toBe(false);
  });
});
