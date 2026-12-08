// Builder 5, Danya gold 475QvJRimkI#83: the practical frame of a sideline,
// read off the masters' real tables (the slices of this game's line).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { offMainRoad } from './openingTheory';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setExplorerBookForTests } from './mastersContinuation';

// The game to the gold board (White to play move 9, after 8…Bh5).
const LINE = ['e4', 'c6', 'd4', 'd5', 'f3', 'dxe4', 'fxe4', 'e5', 'Nf3', 'Bg4', 'Bc4', 'Nd7', 'O-O', 'Ngf6', 'c3', 'Bh5'];
const G83 = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9';
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

beforeAll(() => {
  const local = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')).positions as Record<string, unknown>;
  const book = JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')).positions as Record<string, unknown>;
  const a: Record<string, unknown> = {};
  const b: Record<string, unknown> = {};
  const c = new Chess();
  for (let i = 0; i <= LINE.length + 1; i += 1) {
    const k = key(c.fen());
    if (local[k]) a[k] = local[k];
    if (book[k]) b[k] = book[k];
    if (i < LINE.length) c.move(LINE[i]); else if (i === LINE.length) c.move('Qe1');
  }
  __setLocalDbForTests({ positions: a } as never);
  __setExplorerBookForTests({ positions: b } as never);
});
afterAll(() => { __setLocalDbForTests(null); __setExplorerBookForTests(null); });

describe('offMainRoad — 475QvJRimkI#83', () => {
  it('the gold board is the board after 8…Bh5', () => {
    const c = new Chess(); for (const s of LINE) c.move(s);
    expect(c.fen()).toBe(G83);
  });
  it('fires on his board: White\'s 3.f3 took the game off the main roads, and the book thins here with White to move', () => {
    const r = offMainRoad(LINE);
    expect(r).not.toBeNull();
    expect(r!.steerer).toBe('w');
    expect(r!.sideline).toMatchObject({ ply: 4, san: 'f3' });
    expect(r!.sideline.pct).toBeLessThan(5);
    expect(r!.main.san).toBe('e5');
    expect(r!.games).toBeLessThan(50);
    expect(r!.games).toBeGreaterThan(0);
  });
  it('fires once: silent on the board before (still deep) and on the board after (already thin)', () => {
    expect(offMainRoad(LINE.slice(0, -1))).toBeNull();
    expect(offMainRoad([...LINE, 'Qe1'])).toBeNull();
  });
});
