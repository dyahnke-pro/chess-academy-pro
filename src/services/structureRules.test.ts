import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { structureRules } from './structureRules';

const after = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };

describe('structureRules', () => {
  it('names the isolated pawn coming, and the tempo rule while the f8 bishop is home', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3'), 'w');
    expect(r.map((x) => x.key)).toEqual(['iqp-coming', 'iqp-tempo']);
    expect(r[1].text).toMatch(/No rush to take on c5: their bishop on f8/);
  });
  it('drops the tempo rule once the bishop has moved', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7'), 'w');
    expect(r.map((x) => x.key)).toEqual(['iqp-coming']);
  });
  it('reads the isolated pawn for both seats once it stands alone', () => {
    const r = structureRules(after('e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7 dxc5'), 'w');
    expect(r.map((x) => x.key)).toEqual(['iqp-against', 'iqp-owner']);
    expect(r[0].text).toMatch(/Their pawn on d5 is isolated\. Trades favour you/);
    expect(r[0].text).toMatch(/d4, the square in front/);
    expect(r[1].text).toMatch(/^They want the opposite/);
  });
  it('names a passed pawn for each seat, with the rule that fits it', () => {
    const r = structureRules('4k3/8/1P6/8/8/8/p7/4K3 w - - 0 1', 'w');
    expect(r.find((x) => x.squares[0] === 'b6')?.text).toMatch(/^Your pawn on b6 is passed/);
    expect(r.find((x) => x.squares[0] === 'a2')?.text).toMatch(/^Their pawn on a2 is passed\. The rule against a passer: blockade it/);
  });
  it('says nothing on a board with no such structure', () => {
    expect(structureRules(new Chess().fen(), 'w')).toEqual([]);
  });
});
