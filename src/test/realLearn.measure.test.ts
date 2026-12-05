// THE REAL LEARN on one game, beside the real Review (realReview.measure):
// Learn's lane after each move, written out for reading beside his
// transcript. Off by default:
// REAL_LEARN_FILE=<game.json> npx vitest run src/test/realLearn.measure.test.ts
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { describe, it } from 'vitest';
import { learnSource, type FixtureGame } from './replaySources';

const FILE = process.env.REAL_LEARN_FILE;
describe.skipIf(!FILE)('the real Learn on one game', () => {
  it('writes every narrated move', async () => {
    const g = JSON.parse(readFileSync(FILE as string, 'utf8')) as FixtureGame;
    const { setOpeningIdentity } = await import('../services/openingIdentity');
    const { setOpeningPositions } = await import('../services/openingPositions');
    const { __setLocalDbForTests } = await import('../services/masterPlayLookup');
    setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
    setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    const r = await learnSource(g);
    mkdirSync('audit-reports', { recursive: true });
    writeFileSync(`audit-reports/real-learn-${g.id}.txt`, r.spoken.join('\n') + '\n');
  }, 600000);
});
