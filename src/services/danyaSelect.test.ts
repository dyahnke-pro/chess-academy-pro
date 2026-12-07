// The composer's selector on real moves of his gold games
// (scripts/danya-gold/select-facts.jsonl, the lesson composer's own facts).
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

  it('keeps his idea among the few facts it picks on a move he talks about', () => {
    for (const s of SAMPLE.filter((x) => x.his.length > 0)) {
      const r = ROWS.get(s.id);
      if (!r) throw new Error(s.id);
      const prev = s.prev ? new Set(ROWS.get(s.prev)?.facts.map(selectKey)) : null;
      const { kept } = danyaPick(r.facts, squaresOf(r), prev);
      expect(kept.length).toBeLessThan(r.facts.length / 2);
      expect(s.his.some((i) => kept.includes(r.facts[i]))).toBe(true);
    }
  });

  it('says fewer facts on the opponent move than on the mover\'s own', () => {
    const own = [...ROWS.values()].find((r) => ownMove(r.facts) && r.facts.length > 10);
    const theirs = [...ROWS.values()].find((r) => !ownMove(r.facts) && r.facts.length > 10);
    if (!own || !theirs) throw new Error('rows');
    expect(danyaPick(theirs.facts, squaresOf(theirs), null).kept.length).toBeLessThan(danyaPick(own.facts, squaresOf(own), null).kept.length);
  });
});
