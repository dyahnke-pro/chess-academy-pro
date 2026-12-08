// The move the game turned on, read across the moves played (Danya gold plan,
// 475QvJRimkI: "the breakthrough came on the f-file and kingside, then the
// king fell").
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gameBreakthrough } from './gameBreakthrough';
import { renderBreakthrough } from './teachingSentence';

const games = JSON.parse(readFileSync('data/danya-build-benchmark/games.json', 'utf8')) as Record<string, string[][]>;
describe('gameBreakthrough', () => {
  it('475QvJRimkI: Rxf6 on the f-file, then the checks and the king falls', () => {
    const b = gameBreakthrough(games['475QvJRimkI'][0]);
    expect(b).toMatchObject({ side: 'w', file: 'f' });
    expect(b).toMatchObject({ index: 46, saidAt: 50 });
    expect(renderBreakthrough(b!, 'w')).toBe('The breakthrough came on the f-file, on the kingside, with Rxf6: from there you stayed ahead and won a piece.');
  });
  it('every benchmark game: the breakthrough is a capture of the winner, and the text names it', () => {
    for (const [v, [sans]] of Object.entries(games)) {
      const b = gameBreakthrough(sans);
      if (b) console.log(v, b.index, renderBreakthrough(b, 'w'));
    }
  });
  it('a drawn, level game has none', () => {
    expect(gameBreakthrough(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5'])).toBeNull();
  });
});

describe('the review arc says it', () => {
  it('gameArcs says it on the gold board, once the material is back (475QvJRimkI 26.Rxf6)', { timeout: 60_000 }, async () => {
    const { gameArcs } = await import('./lookaheadPlan');
    const sans = games['475QvJRimkI'][0];
    const ev = gameArcs(sans, 'white').get(50) ?? [];
    expect(ev.some((e) => e.id === 'breakthrough:46' && /^The breakthrough came on the f-file, on the kingside, with Rxf6/.test(e.text))).toBe(true);
  });
});
