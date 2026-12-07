// A piece worth more taken by a cheaper one (held-out Alapin, 2026-12-07):
// after …Kd8 the queen on d5 stays hit by the bishop on c4, guarded by the
// e6 pawn; Bxd5 wins the queen for the bishop (+7.8 at depth 14). Before this
// motif no read said it: 'loose' wants an unguarded piece and skips the
// line's first move.
import { describe, it, expect } from 'vitest';
import { lineTactics, strikesInLine } from './lineTactics';
import { readBoardAll } from './boardComputers';
import reads from './lineTactics.outweighs.reads.json';

const PRE = 'rnb1k2r/pp3ppp/3bpn2/1N1q4/2Bp4/2P2N2/PP3PPP/R1BQK2R b KQkq - 3 8';
const POST = 'rnbk3r/pp3ppp/3bpn2/1N1q4/2Bp4/2P2N2/PP3PPP/R1BQK2R w KQ - 4 9';
const R = reads as { pre: Array<{ moves: string[]; cp: number | null; mate: number | null }>; post: Array<{ moves: string[]; cp: number | null; mate: number | null }> };

describe('outweighs', () => {
  it('Bxd5 takes the guarded queen for the bishop, at the line\'s first move', () => {
    const s = strikesInLine(POST, R.post[0].moves, R.post[0].mate);
    expect(s[0]).toMatchObject({ motif: 'outweighs', at: 0, targets: [{ piece: 'q', square: 'd5' }] });
  });
  it('…Kd8 walks into it', () => {
    const t = lineTactics({ fen: POST, prior: { fenBefore: PRE, san: 'Kd8' }, lines: R.post, priorLines: R.pre });
    expect(t.some((x) => x.strike.motif === 'outweighs' && x.role === 'walks-into')).toBe(true);
    const said = readBoardAll('lineTactics', { fen: POST, prior: { fenBefore: PRE, san: 'Kd8' }, lines: R.post, priorLines: R.pre, student: 'w' } as never).map((f) => f.text);
    expect(said.some((x) => /…Kd8 walks into Bxd5, which takes their queen on d5 for your bishop/.test(x))).toBe(true);
  });
  it('a fair trade (a knight for a bishop) is not it', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6: a bishop for a knight.
    const s = strikesInLine('r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', ['b5c6', 'd7c6'], null);
    expect(s.some((x) => x.motif === 'outweighs')).toBe(false);
  });
});
