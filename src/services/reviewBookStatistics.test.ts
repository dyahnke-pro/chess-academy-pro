import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { __setLocalDbForTests } from './masterPlayLookup';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { NO_PREV_CAPTURE } from './captureRun';
import { writerFor, thoughtSettings } from './writerRegister';

// Hand walk 2026-12-17 R3: Review's walk read the book's statistics on its own
// ("Masters usually answer with c5. Theory continues c5, knight to f3, d6." /
// "It's a sideline — masters rarely play it here"). They belong to the Theory
// button: the review writer's `storyTheory` is false.
const STAT = /^theory:(book-standing|book-reply|book-score|trend|heavy):/;

function facts(bookStatistics: boolean) {
  const fen = new Chess().fen();
  return moveThoughtFacts({
    ...thoughtSettings(writerFor('review')), bookStatistics,
    plainThreatsSeen: false, tense: 'past', unpricedCredit: 'refused', phrases: null,
    fenBefore: fen, san: 'e4', moverIsStudent: true, prev: NO_PREV_CAPTURE, line: null,
    history: [], theirLast: null, reads: null, costCp: 0, soundPlies: null,
  } as Parameters<typeof moveThoughtFacts>[0]);
}

describe('the Review walk says no book statistics', () => {
  beforeAll(() => __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))));
  afterAll(() => __setLocalDbForTests(null));
  it('the review writer turns them off', () => {
    expect(thoughtSettings(writerFor('review')).bookStatistics).toBe(false);
  });
  it('1.e4: the statistics are computed when allowed and held when not', () => {
    const on = facts(true).filter((f) => f.claims.some((c) => STAT.test(c)));
    expect(on.length).toBeGreaterThan(0);
    const off = facts(false).filter((f) => f.claims.some((c) => STAT.test(c)));
    expect(off).toEqual([]);
  });
});
