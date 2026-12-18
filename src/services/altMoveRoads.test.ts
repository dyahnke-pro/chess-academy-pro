import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { __setLocalDbForTests } from './masterPlayLookup';
import { altMoveRoads } from './altMoveRoads';
import { renderAltMoveRoads, renderAltMoveRoadLater } from './teachingSentence';

// mirror PmStO-m1Eu4 #3 / #0: after 1.e4 c5 2.Nf3, Black (the student) plays …d6
const PLY3 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

describe('altMoveRoads', () => {
  beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as never); });
  it('names the roads …Nc6 opens: d4, the Open Sicilian, and Bb5, the Rossolimo; inside d4, …g6 makes the Accelerated Dragon', () => {
    const r = altMoveRoads(PLY3, 'd6', ['e4', 'c5', 'Nf3']);
    const nc6 = r.find((x) => x.alt === 'Nc6')!;
    expect(nc6.name).toBe('Sicilian Defense: Old Sicilian');
    expect(nc6.roads.map((x) => [x.reply, x.name])).toEqual([['d4', 'Sicilian Defense: Open'], ['Bb5', 'Sicilian Defense: Nyezhmetdinov-Rossolimo Attack']]);
    const text = renderAltMoveRoads({ altSaid: '…Nc6', altName: nc6.name, roads: nc6.roads.map((x) => ({ reply: x.reply, share: x.share, name: x.name })), shares: true });
    expect(text).toBe('With …Nc6 instead, the Old Sicilian, you would have to be ready for d4, the Open Sicilian (58% of master games) or Bb5, the Nyezhmetdinov-Rossolimo Attack (29% of master games): the move order decides which openings you meet.');
    const later = nc6.roads[0].later!;
    expect(later.run).toEqual(['cxd4', 'Nxd4']);
    expect(later.choices.map((c) => c.name)).toContain('Sicilian Defense: Accelerated Dragon');
    const t2 = renderAltMoveRoadLater({ altSaid: '…Nc6', reply: 'd4', run: ['…cxd4', 'Nxd4'], choices: later.choices.filter((c) => c.san === 'g6').map((c) => ({ saidSan: '…g6', share: c.share, name: c.name })), shares: true });
    expect(t2).toBe('…Nc6 alone does not decide the system: after d4 …cxd4 Nxd4, …g6 makes it the Accelerated Dragon (15% of master games there).');
  });
  it('is silent past the book and when no other move is a main road', () => {
    expect(altMoveRoads(PLY3, "d6", Array(13).fill("x"))).toEqual([]);
    // the first moves are every opening there is: no roads named
    expect(altMoveRoads("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e4", [])).toEqual([]);
    // after 1.e4 e5 2.Nf3: …Nc6 is the masters' move far ahead of every other
    expect(altMoveRoads('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Nc6', ['e4', 'e5', 'Nf3'])).toEqual([]);
  });
});
