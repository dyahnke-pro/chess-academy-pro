// WHICH FILES OWE A FRESH SURFACE MAP (2026-12-04).
//
// 🔴 WHY THIS EXISTS. `surface-map.mjs --verify` is the context gate: it
// regenerates each changed surface's map and fails the push if it differs,
// which is how CLAUDE.md's §MAP-EVERY-SURFACE rule stops being a convention
// and becomes a gate. It decided its own scope with ONE predicate —
// `SURFACE_PATTERNS`, a hand-written prefix list over `src/services/` — and
// that predicate was answering two different questions at once:
//
//   1. which files are REQUIRED to have a map (a judgement about blast radius,
//      and a list is a defensible answer);
//   2. which EXISTING maps have to be kept fresh (not a judgement at all).
//
// Conflating them meant any file mapped by explicit path fell out of the
// verified set for good. Measured the day this was written: SEVEN maps were
// stale while `--verify` printed "all maps fresh", and `flexibleMove.ts`'s map
// read "489 lines · 2 importers" against a file of 620 lines with 5. A session
// read that map to learn the blast radius of a change and was handed the wrong
// one by the instrument built to prevent exactly that — the convention-rots
// failure inside the tool that exists to stop convention rotting.
//
// So the predicate split: the list says who MUST be mapped, an existing map
// file says who must be KEPT fresh. Map a file by path once and it can never
// drift back out of verification.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isSurface, hasMap, owesMap, slugFor, MAP_DIR, REPO } from './surface-scope.mjs';

describe('which files owe a fresh surface map', () => {
  it('requires a map of the coach spine, by the pattern list', () => {
    expect(isSurface('src/services/positionFacts.ts')).toBe(true);
    expect(isSurface('src/services/coachDecider.ts')).toBe(true);
    expect(isSurface('src/coach/questionThought.ts')).toBe(true);
    expect(isSurface('src/components/Coach/CoachTeachPage.tsx')).toBe(true);
  });

  it('requires no map of a test, a data file or a kid surface', () => {
    expect(isSurface('src/services/positionFacts.test.ts')).toBe(false);
    expect(isSurface('src/data/openings-lichess.json')).toBe(false);
    expect(isSurface('src/components/Kid/KidPiecePage.tsx')).toBe(false);
  });

  /** 🔴 THE REGRESSION. These two files are real fact producers on the
   *  teaching spine and neither matches the prefix list: `flexibleMove`
   *  (the option principle — what a move keeps open) and `speedRunReads`
   *  (803 lines, 8 importers, 3 audits, feeding `depthClauses` into
   *  `moveThoughtFacts`, the one composer Review reads). Both are MAPPED, so
   *  both owe freshness. On the old predicate `owesMap` was `isSurface`, so
   *  both answered false and their maps were never verified again. */
  it('keeps verifying a mapped file the pattern list does not name', () => {
    for (const f of ['src/services/flexibleMove.ts', 'src/services/speedRunReads.ts']) {
      expect(isSurface(f), `${f} is outside the pattern list`).toBe(false);
      expect(hasMap(f), `${f} has a map on disk`).toBe(true);
      expect(owesMap(f), `${f} owes a fresh map`).toBe(true);
    }
  });

  it('asks nothing of a file with no map and no pattern', () => {
    expect(owesMap('src/utils/andList.ts')).toBe(false);
  });

  /** The two questions are genuinely different, and the test says so in the
   *  one direction that matters: being required implies nothing about having a
   *  map (a new spine file owes one it does not yet have), and having one
   *  implies nothing about being required. */
  it('separates "must be mapped" from "must be kept fresh"', () => {
    const required = 'src/services/positionFacts.ts';
    expect(isSurface(required)).toBe(true);
    const mappedOnly = 'src/services/flexibleMove.ts';
    expect(isSurface(mappedOnly)).toBe(false);
    expect(owesMap(mappedOnly)).toBe(true);
  });

  it('names a map by the path it came from, so the slug round-trips', () => {
    expect(slugFor('src/services/flexibleMove.ts')).toBe('services__flexibleMove');
    expect(slugFor('src/coach/questionThought.ts')).toBe('coach__questionThought');
    expect(slugFor('src/components/Coach/CoachTeachPage.tsx')).toBe('components__Coach__CoachTeachPage');
    expect(existsSync(join(REPO, `${MAP_DIR}/${slugFor('src/services/flexibleMove.ts')}.md`))).toBe(true);
  });
});
