import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { structureRules } from './structureRules';
import { renderIqpRule } from './teachingSentence';

const after = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };
const words = (r: ReturnType<typeof structureRules>[number], student: 'w' | 'b'): string => renderIqpRule({
  key: r.key, ownerWhose: r.owner === student ? 'your' : 'their', ownerWho: r.owner === student ? 'you' : 'they',
  otherWho: r.owner === student ? 'they' : 'you', pawn: r.pawn, cPawn: r.cPawn, home: r.home,
});

describe('structureRules', () => {
  it('the isolated pawn coming, and the tempo rule while the f8 bishop is home (his Alapin)', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3'));
    expect(r.map((x) => x.key)).toEqual(['iqp-coming', 'iqp-tempo']);
    expect(words(r[1], 'w')).toMatch(/^No rush to take on c5: their bishop on f8 would take back in one move/);
  });
  it('no tempo rule once the bishop has moved', () => {
    expect(structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7')).map((x) => x.key)).toEqual(['iqp-coming']);
  });
  it('once the pawn stands alone: the rule for its owner', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7 dxc5'));
    expect(r.map((x) => x.key)).toEqual(['iqp-owner']);
    expect(words(r[0], 'w')).toMatch(/^They want to keep the pieces on/);
  });
  it('nothing on a board with no such structure', () => {
    expect(structureRules(new Chess().fen())).toEqual([]);
  });
  it('two pieces against a rook, rooks still on: the extra pair helps the pieces (his Alapin, after …Rxe5)', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7 dxc5 Bxc5 Re1+ Ne4 Qxd5 Bxf2+ Kf1 Bxe1 Qxe4+ Qe7 Qxe7+ Kxe7 Kxe1 Rhe8 Be3 Kf8 Kf2 Ne5 Nxe5 Rxe5'));
    const pair = r.find((x) => x.key === 'rook-pair');
    expect(pair?.owner).toBe('w');
    expect(words(pair!, 'w')).toMatch(/^With two pieces against a rook, keep the other pair of rooks on/);
    expect(words(pair!, 'b')).toMatch(/^With a rook against their two pieces, trading the other pair of rooks helps you/);
  });
});
