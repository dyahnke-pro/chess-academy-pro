// Voice check 2026-12-17: master-game shares were still spoken in Review
// ("Nf6 is the main road: 73% of master games here go this way", "the Slav
// Defense (49% of master games)", "about 3% of master games there … only 16
// master games reach this board"). The earlier fix held the opening-theory
// read; the habit moments, the roads another move opens, the off-the-main-road
// frame and the open-trade counts ignored the flag. Every producer of a share
// now takes `statistics` and holds it where the surface does (`bookStatistics`).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setExplorerBookForTests } from './mastersContinuation';
import { readBoardAll } from './boardComputers';
import { renderAltMoveRoads, renderSituationLesson } from './teachingSentence';

const STAT = /% of master games|master games reach|% of their games|of master games there/;

function fenAfter(moves: readonly string[]): string {
  const c = new Chess();
  for (const m of moves) c.move(m);
  return c.fen();
}

const textsOf = (fs: ReadonlyArray<{ text?: string } | null>): string[] => fs.map((f) => f?.text ?? '').filter(Boolean);

describe('the book statistics are held by every producer where the surface holds them', () => {
  beforeAll(() => __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))));
  afterAll(() => __setLocalDbForTests(null));
  it('habit moments: the main-road share (1.d4 Nf6)', () => {
    const fenBefore = fenAfter(['d4']);
    const ctx = (statistics: boolean) => ({
      words: { fenBefore, san: 'Nf6', moverIsStudent: true, tense: 'past' as const, namesPlayedMove: true },
      student: 'b' as const, history: ['d4'], before: [], after: [], every: null, clock: null, statistics,
    });
    const on = textsOf(readBoardAll('habitMoments', ctx(true)));
    const off = textsOf(readBoardAll('habitMoments', ctx(false)));
    expect(on.some((t) => STAT.test(t)), on.join(' | ')).toBe(true);
    expect(off.filter((t) => STAT.test(t))).toEqual([]);
  });

  it('the off-the-main-road frame is a statistic, held when statistics are off (475QvJRimkI#83)', () => {
    __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')));
    try {
      const history = ['e4', 'c6', 'd4', 'd5', 'f3', 'dxe4', 'fxe4', 'e5', 'Nf3', 'Bg4', 'Bc4', 'Nd7', 'O-O', 'Ngf6', 'c3', 'Bh5'];
      const on = textsOf(readBoardAll('offMainRoad', { history, student: 'w', statistics: true }));
      expect(on.some((t) => STAT.test(t)), on.join(' | ')).toBe(true);
      expect(readBoardAll('offMainRoad', { history, student: 'w', statistics: false })).toEqual([]);
    } finally { __setExplorerBookForTests(null); }
  });

  it('the roads another move opens keep the roads and drop the shares', () => {
    const roads = [{ reply: '…d5', share: 0.49, name: 'Slav Defense' }];
    expect(renderAltMoveRoads({ altSaid: 'c4', altName: null, roads, shares: true })).toMatch(STAT);
    const off = renderAltMoveRoads({ altSaid: 'c4', altName: null, roads, shares: false });
    expect(off).not.toMatch(STAT);
    expect(off).toMatch(/Slav/);
  });
});

describe('no square count as the reason (voice check: "nine of them from there")', () => {
  it('the bishop on long diagonals is said without the count', () => {
    const t = renderSituationLesson({ id: 'bishop-reach', event: 'kept', owner: 'w', piece: { square: 'd3', piece: 'b' }, count: 9 } as never, 'w', 'k');
    expect(t).toMatch(/bishop on d3/);
    expect(t).not.toMatch(/nine|\b9\b|of them/);
  });
});
