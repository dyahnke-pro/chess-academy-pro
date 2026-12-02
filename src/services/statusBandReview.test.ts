import { describe, expect, it } from 'vitest';
import { statusBandChange } from './statusBand';
import { FACET_RANK } from './reviewFacetRank';

// THE STANDING SPEAKS ON A CHANGE OF BAND, AND REVIEW'S WALK NEVER SAID IT
// (2026-12-02). `statusBand` was built, tested and wired to `positionFacts` —
// the TAPPED board read — so the walk, which runs `computeMoveFacets`, had no
// path to it. Measured on his own speedrun game: the band crosses twice
// (level → better, better → winning) and the walk said neither.
describe('the standing in Review', () => {
  it('has its own facet rank — it is not the eval swing', () => {
    // The general's read frames the ply; the swing is a detail of this move.
    expect(FACET_RANK.status).toBeGreaterThan(FACET_RANK.eval);
    expect(FACET_RANK.status).not.toBe(FACET_RANK.eval);
  });

  it('speaks the two crossings of his game and nothing between them', () => {
    // His own reads, student POV: 28 → 90 → 238 → 400 (`reads-0.jsonl`).
    expect(statusBandChange(90, 28)).toMatch(/better side/);
    expect(statusBandChange(400, 238)).toMatch(/winning/);
    // Inside a band it is silent — that is the "never the same band twice"
    // half of the rule, and it is why the walk says two lines, not thirty.
    expect(statusBandChange(238, 90)).toBe('');
    expect(statusBandChange(400, 380)).toBe('');
  });

  it('is directional both ways — a blunder across a band says so', () => {
    expect(statusBandChange(-400, 90)).toMatch(/slipped away/);
    expect(statusBandChange(-90, 90)).toMatch(/worse side/);
    expect(statusBandChange(0, -400)).toMatch(/clawed it back/);
  });
});
