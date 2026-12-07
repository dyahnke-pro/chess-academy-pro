// The composer's selector on real moves of his gold games
// (scripts/danya-gold/select-facts.jsonl: the lesson composer's own facts on
// a sample of the 7 gold games' moves, from composerGold.measure.test.ts).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { danyaPick, ownMove, selectKey, selectorFeatures, type SelectableFact } from './danyaSelect';

interface Row { id: string; san: string; fenBefore: string; facts: SelectableFact[] }
const ROWS = new Map<string, Row>(readFileSync('scripts/danya-gold/select-facts.jsonl', 'utf8').split('\n').filter(Boolean)
  .map((l) => JSON.parse(l) as Row).map((r) => [r.id, r]));
const SAMPLE = JSON.parse(readFileSync('scripts/danya-gold/select-features.sample.json', 'utf8')) as
  Array<{ id: string; prev: string | null; own: number; his: number[]; features: string[][] }>;

function squaresOf(r: Row): Set<string> {
  const m = new Chess(r.fenBefore).move(r.san);
  return new Set([m.from, m.to]);
}

describe('danyaSelect', () => {
  it('reads every fact the way the fitter does (the table means the same thing)', () => {
    for (const s of SAMPLE) {
      const r = ROWS.get(s.id);
      if (!r) throw new Error(s.id);
      const prev = s.prev ? new Set(ROWS.get(s.prev)?.facts.map(selectKey)) : null;
      expect(ownMove(r.facts) ? 1 : 0).toBe(s.own);
      r.facts.forEach((f, i) => expect(selectorFeatures(f, squaresOf(r), ownMove(r.facts), prev)).toEqual(s.features[i]));
    }
  });

  it('keeps his idea among the few facts it picks on most moves he talks about', () => {
    let moves = 0;
    let hit = 0;
    for (const s of SAMPLE.filter((x) => x.his.length > 0)) {
      const r = ROWS.get(s.id);
      if (!r) throw new Error(s.id);
      const prev = s.prev ? new Set(ROWS.get(s.prev)?.facts.filter((f) => f.text.trim()).map(selectKey)) : null;
      const { kept } = danyaPick(r.facts, squaresOf(r), prev);
      expect(kept.length).toBeLessThan(r.facts.length / 2);
      moves += 1;
      if (s.his.some((i) => kept.includes(r.facts[i]))) hit += 1;
    }
    // in-sample (the table was fitted on these games): his idea is among the
    // picks on well over a third of his moves; held out it is lower (README)
    expect(hit / moves).toBeGreaterThan(0.4);
  });

  it('says fewer facts on the opponent move than on the mover\'s own', () => {
    const own = [...ROWS.values()].find((r) => ownMove(r.facts) && r.facts.length > 10);
    const theirs = [...ROWS.values()].find((r) => !ownMove(r.facts) && r.facts.length > 10);
    if (!own || !theirs) throw new Error('rows');
    expect(danyaPick(theirs.facts, squaresOf(theirs), null).kept.length).toBeLessThan(danyaPick(own.facts, squaresOf(own), null).kept.length);
  });
});
