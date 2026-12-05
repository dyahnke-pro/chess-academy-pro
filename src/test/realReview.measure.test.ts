// The REAL Review walk (`reviewSegments`, the app's own path) on one game
// file, written out for reading beside his transcript. Off by default:
// REAL_REVIEW_FILE=<game.json> npx vitest run src/test/realReview.measure.test.ts
import { describe, it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { reviewSource, type FixtureGame } from './replaySources';
import { setAlwaysSpeak } from '../services/hisMoments';

const FILE = process.env.REAL_REVIEW_FILE;
describe.skipIf(!FILE)('the real Review on one game', () => {
  it('writes every narrated move', async () => {
    const g = JSON.parse(readFileSync(FILE as string, 'utf8')) as FixtureGame;
    const quiet = process.env.REAL_REVIEW_QUIET === '1';
    setAlwaysSpeak(!quiet);
    const r = await reviewSource(g);
    mkdirSync('audit-reports', { recursive: true });
    writeFileSync(`audit-reports/real-review-${g.id}${quiet ? '-quiet' : ''}.txt`, r.spoken.join('\n') + '\n');
  }, 1_800_000);
});
