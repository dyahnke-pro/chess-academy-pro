import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DECIDER_WEIGHTS, deciderScores, type DeciderBoard, type DeciderWeights, type FactView } from './danyaDecider';

interface ParityRow { board: DeciderBoard; facts: FactView[]; scores: number[] }
const fixture = JSON.parse(readFileSync('src/test/fixtures/danya-decider-parity.json', 'utf8')) as { weights: DeciderWeights; rows: ParityRow[] };

describe('the learned decider', () => {
  it('scores every recorded row exactly as the trainer does (the features match one for one)', () => {
    expect(fixture.rows.length).toBeGreaterThan(0);
    for (const row of fixture.rows) {
      const got = deciderScores(row.facts, row.board, fixture.weights);
      got.forEach((s, i) => expect(s).toBeCloseTo(row.scores[i], 9));
    }
  });

  it('is deterministic: the same board scores the same twice', () => {
    const row = fixture.rows[0];
    expect(deciderScores(row.facts, row.board, fixture.weights)).toEqual(deciderScores(row.facts, row.board, fixture.weights));
  });

  // HIS WORDS NEVER SHIP: the weights file holds feature names and numbers only.
  it('the shipped weights carry no prose — every key is a feature name', () => {
    for (const k of Object.keys(DECIDER_WEIGHTS.w)) expect(k).toMatch(/^[a-z*]+(=[A-Za-z0-9_\-:/.*]+)?$/);
    expect(typeof DECIDER_WEIGHTS.bias).toBe('number');
  });

  it('the parity fixture carries no text of any fact', () => {
    const raw = readFileSync('src/test/fixtures/danya-decider-parity.json', 'utf8');
    expect(raw).not.toMatch(/"(text|alsoText|danyaText|idea_text)"/);
  });
});
