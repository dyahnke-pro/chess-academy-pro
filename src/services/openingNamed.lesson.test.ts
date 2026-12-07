import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { moveThoughtFacts } from './moveThoughtFacts';
import { setOpeningPositions } from './openingPositions';
import { Chess } from 'chess.js';

const fenAt = (h: string[]): string => { const c = new Chess(); for (const s of h) c.move(s); return c.fen(); };

it('a lesson names the opening on the move that makes it', () => {
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
  const named = (history: string[], san: string): string[] => moveThoughtFacts({
    studentRating: 400, soundPlies: new Set<number>(), unpricedCredit: 'refused', register: 'live', moveReads: true, namesPlayedMove: true, poolDepth: true, plainThreatsSeen: false, theory: true, story: true, namesOpening: true, tense: 'now',
    fenBefore: fenAt(history), san, history, theirLast: null, phrases: null, reads: null, costCp: null, line: [],
  } as never).filter((f) => f.claims.some((c) => c.startsWith('opening-name:'))).map((f) => f.text);
  expect(named(['e4'], 'c6').join(' ')).toMatch(/Caro-Kann/);
  expect(named(['e4', 'c6', 'd4'], 'd5')).toEqual([]);
  expect(named(['e4', 'c6', 'd4', 'd5'], 'f3').join(' ')).toMatch(/Fantasy/);
});
