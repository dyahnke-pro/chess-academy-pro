import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { situationLessons } from './situationLesson';
import { openingIdentityLine, setOpeningIdentity, type LiveIdentityBoard } from './openingIdentity';

// False lines met on the Danya build (builder B, 2026-12-15), each on the
// board it was said on. Both fail on the code before the fix.
const live = (sans: string[]): LiveIdentityBoard => {
  const b = new Chess(); for (const s of sans) b.move(s);
  const fen = b.fen();
  return {
    pieceAt: (sq) => { const x = b.get(sq as Square); return x ? { color: x.color, type: x.type } : null; },
    canPlay: (san, side) => { const p = fen.split(' '); p[1] = side; p[3] = '-'; try { return !!new Chess(p.join(' ')).move(san); } catch { return false; } },
  };
};

describe('false lines, builder B', () => {
  it('358s Bxd7+: a bishop on d7 beside their HOME pawn on c7 is not on a square that pawn "has gone past"', () => {
    const ls = situationLessons('rn1qkb1r/pppbpppp/5n2/1B1P4/8/8/PPPP1PPP/RNBQK1NR w KQkq - 3 4', 'Bxd7+');
    expect(ls.some((l) => l.id === 'square-behind-push')).toBe(false);
  });
  it('POSITIVE CONTROL (OMpu #214): …Nd5 beside the pawn that went to e5 still gets the lesson', () => {
    const ls = situationLessons('rn1qkb1r/1b2pppp/p4n2/1p2P3/8/2NB1N2/PP3PPP/R1BQK2R b KQkq - 0 9', 'Nd5');
    expect(ls.some((l) => l.id === 'square-behind-push')).toBe(true);
  });
  describe('the fianchetto is said only once the bishop stands there, either seat', () => {
    beforeAll(() => setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8'))));
    afterAll(() => setOpeningIdentity(null));
    it('358s Scandinavian Modern, the student White, their bishop still on f8', () => {
      const t = openingIdentityLine('Scandinavian Defense: Modern Variation', 'w', 'seat', live(['e4', 'd5', 'exd5', 'Nf6', 'Bb5+', 'Bd7']), true)?.text ?? '';
      expect(t).not.toMatch(/put the bishop on g7/);
    });
  });
});
