// The book's depth and a line's trend (openingTheory), on real explorer
// counts: the Scandinavian …Qd6 (Danya's 26ZXZEiudhA) and a quiet line.
import { describe, it, expect, afterEach } from 'vitest';
import { Chess } from 'chess.js';
import { lineTrend, lineTrendFact, bookDepth, heavyTheory, heavyTheoryFacts, openingTheoryFacts, firmMainLine } from './openingTheory';
import { __setExplorerBookForTests, __setContinuationsForTests } from './mastersContinuation';
import { __setLocalDbForTests } from './masterPlayLookup';
import { renderLineTrend, shareFraction } from './teachingSentence';

const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const after = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };
const SCANDI = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'];
// The masters explorer's own counts at the board after 3.Nc3 (white+draws+black),
// through 2005 and since 2016.
const SCANDI_TREND = { Qa5: [4288, 1538], Qd6: [1212, 1527], Qd8: [338, 710], 'Qe5+': [22, 58] } as Record<string, [number, number]>;

afterEach(() => { __setExplorerBookForTests(null); __setContinuationsForTests(null); __setLocalDbForTests(null); });

describe('lineTrend', () => {
  it('reads …Qd6 as a line grown popular with masters', () => {
    __setExplorerBookForTests({ trend: { [key(after(SCANDI))]: SCANDI_TREND } });
    __setLocalDbForTests({ positions: { [key(after([...SCANDI, 'Qd6', 'd4']))]: [{ san: 'Nf6', games: 3000 }] } } as never);
    const t = lineTrend([...SCANDI, 'Qd6', 'd4', 'Nf6']);
    expect(t).not.toBeNull();
    expect(t!.san).toBe('Qd6');
    expect(t!.dir).toBe('rise');
    expect(t!.oldShare).toBeCloseTo(1212 / 5860, 3);
    const fact = lineTrendFact([...SCANDI, 'Qd6', 'd4', 'Nf6'], 'w');
    // Out of the book (nothing known at the board), the line is not said.
    __setLocalDbForTests(null);
    expect(lineTrend([...SCANDI, 'Qd6', 'd4', 'Nf6'])).toBeNull();
    expect(fact!.text).toBe('Their …Qd6 line has grown popular with masters: about a fifth of their games here chose it through 2005, about two in five since 2016.');
  });

  it('is silent on a move whose share held (…Qa5 fell, but under the fall bar)', () => {
    __setExplorerBookForTests({ trend: { [key(after(SCANDI))]: SCANDI_TREND } });
    __setLocalDbForTests({ positions: { [key(after(SCANDI))]: [{ san: 'Qa5', games: 3000 }] } } as never);
    // Qa5: 73% → 40%, a ratio of 0.55 — not out of fashion by the bar.
    expect(lineTrend([...SCANDI, 'Qa5'])).toBeNull();
  });

  it('needs enough games in both eras', () => {
    const thin = { Qa5: [40, 20], Qd6: [10, 60] } as Record<string, [number, number]>;
    __setExplorerBookForTests({ trend: { [key(after(SCANDI))]: thin } });
    expect(lineTrend([...SCANDI, 'Qd6'])).toBeNull();
  });

  it('is silent with no explorer book', () => {
    expect(lineTrend([...SCANDI, 'Qd6'])).toBeNull();
  });
});

describe('bookDepth', () => {
  it('follows the masters main line while their games reach it', () => {
    // A three-ply book: 1.e4 e5 2.Nf3 with ≥ 50 games, then nothing.
    const positions: Record<string, Array<{ san: string; games: number }>> = {
      [key(new Chess().fen())]: [{ san: 'e4', games: 900 }],
      [key(after(['e4']))]: [{ san: 'e5', games: 400 }, { san: 'c5', games: 300 }],
      [key(after(['e4', 'e5']))]: [{ san: 'Nf3', games: 60 }],
      [key(after(['e4', 'e5', 'Nf3']))]: [{ san: 'Nc6', games: 40 }],
    };
    __setLocalDbForTests({ positions } as never);
    expect(bookDepth(new Chess().fen())).toBe(3);
  });

});

describe('heavyTheory', () => {
  const ITALIAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'];
  it('reads d4 in the Giuoco Piano as heavy theory (the named lines run through it, not d3)', () => {
    const h = heavyTheory([...ITALIAN, 'd4']);
    expect(h).not.toBeNull();
    expect(h!.lines).toBeGreaterThanOrEqual(10);
    expect(heavyTheory([...ITALIAN, 'd3'])).toBeNull();
    expect(heavyTheoryFacts([...ITALIAN, 'd4'], 'b', null)[0].text).toMatch(/heavy theory: most of the book's named lines from here go through it\.|heavy-theory road/);
  });
  it('says the usual reply is the heavy road too (French Advance: …c5, met by c3)', () => {
    const positions = { [key(after(['e4', 'e6', 'd4', 'd5', 'e5', 'c5']))]: [{ san: 'c3', games: 900 }, { san: 'Nf3', games: 150 }] };
    __setLocalDbForTests({ positions } as never);
    const said = heavyTheoryFacts(['e4', 'e6', 'd4', 'd5', 'e5', 'c5'], 'w', 'Their …c5').map((f) => f.text);
    expect(said[0]).toMatch(/^Their …c5 walks into heavy theory/);
    expect(said[1]).toMatch(/^Their …c5 is usually met by your c3, and that walks into heavy theory/);
    // Without a firm masters' reply, only the move's own fact.
    __setLocalDbForTests(null);
    expect(heavyTheoryFacts(['e4', 'e6', 'd4', 'd5', 'e5', 'c5'], 'w', null)).toHaveLength(1);
  });
  it('is silent on a quiet move with few named lines (Scandinavian Nf3 after …Qd6)', () => {
    expect(heavyTheory(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3'])).toBeNull();
    expect(heavyTheory(['e4'])).toBeNull();
  });
});

describe('the standing and the line on', () => {
  // The QGD Exchange after 5.Bf4 c6 6.e3 — the explorer's counts (all eras).
  const QGD = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Be7', 'cxd5', 'exd5', 'Bf4', 'c6', 'e3'];
  it('says a move between a sideline and a main move is a known alternative', () => {
    __setLocalDbForTests({ positions: { [key(after(QGD))]: [{ san: 'Bf5', games: 758 }, { san: 'Bd6', games: 100 }, { san: 'Nf6', games: 73 }] } } as never);
    const st = openingTheoryFacts(after(QGD), 'Bd6', true).find((t) => t.kind === 'book-standing');
    expect(st!.sentence).toBe("It's a known alternative: masters choose it in about one in ten of their games here, and …Bf5 is the main move.");
    // At a fifth of the games (the explorer's real count) it is a main move beside …Bf5.
    __setLocalDbForTests({ positions: { [key(after(QGD))]: [{ san: 'Bf5', games: 758 }, { san: 'Bd6', games: 193 }, { san: 'Nf6', games: 73 }] } } as never);
    expect(openingTheoryFacts(after(QGD), 'Bd6', true).find((t) => t.kind === 'book-standing')!.sentence).toBe("It's one of the main moves here, beside …Bf5.");
  });
  it('says the main line on only where the masters agree each move', () => {
    const line = ['Bc4', 'Nd7', 'O-O', 'Ngf6'];
    const start = ['e4', 'c6', 'd4', 'd5', 'f3', 'dxe4', 'fxe4', 'e5', 'Nf3', 'Bg4'];
    const positions: Record<string, Array<{ san: string; games: number }>> = {};
    const c = new Chess(); for (const m of start) c.move(m);
    for (const m of line) { positions[key(c.fen())] = [{ san: m, games: 300 }, { san: 'h3', games: 50 }]; c.move(m); }
    __setLocalDbForTests({ positions } as never);
    expect(firmMainLine(after([...start, 'Bc4']), 3).map((m) => m.said)).toEqual(['…Nd7', 'O-O', '…Ngf6']);
    // A split board (no move with 45%) ends the line.
    positions[key(after([...start, 'Bc4', 'Nd7']))] = [{ san: 'O-O', games: 100 }, { san: 'c3', games: 100 }, { san: 'Nc3', games: 100 }];
    expect(firmMainLine(after([...start, 'Bc4']), 3)).toHaveLength(1);
  });
});

describe('the words', () => {
  it('says shares as players do', () => {
    expect(shareFraction(0.21)).toBe('about a fifth');
    expect(shareFraction(0.4)).toBe('about two in five');
    expect(renderLineTrend({ san: 'Qa5', mine: true, oldShare: 0.73, recentShare: 0.3, dir: 'fall' })).toMatch(/^Your Qa5 line has gone out of fashion/);
  });
});
