// The REAL Review walk (`reviewSegments`, the app's own path) on one game
// file, written out for reading beside his transcript. Off by default:
// REAL_REVIEW_FILE=<game.json> npx vitest run src/test/realReview.measure.test.ts
import { describe, it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { reviewSource, type FixtureGame } from './replaySources';

const FILE = process.env.REAL_REVIEW_FILE;
describe.skipIf(!FILE)('the real Review on one game', () => {
  it('writes every narrated move', async () => {
    const g = JSON.parse(readFileSync(FILE as string, 'utf8')) as FixtureGame;
    // What the app loads at boot: the opening names by position and their identities.
    const { setOpeningIdentity } = await import('../services/openingIdentity');
    const { setOpeningPositions } = await import('../services/openingPositions');
    setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
    setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
    // The masters book the app fetches at boot (the opening story reads it).
    const { __setLocalDbForTests } = await import('../services/masterPlayLookup');
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    const quiet = false;
    const r = await reviewSource(g, true);
    mkdirSync('audit-reports', { recursive: true });
    writeFileSync(`audit-reports/real-review-${g.id}${quiet ? '-quiet' : ''}.txt`, r.spoken.join('\n') + '\n');
    if (process.env.REAL_REVIEW_ROWS) writeFileSync(`audit-reports/real-review-${g.id}-rows.json`, JSON.stringify(r.rows, null, 1));
  }, 1_800_000);
});
