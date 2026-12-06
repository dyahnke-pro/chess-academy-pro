// A Learn game's review is prepared when the game is saved, in the background
// (David 2026-12-06: "If a user goes to review a learn game it should review
// instantly because we cache the game").
import { describe, it, expect, vi } from 'vitest';

const prepared: Array<{ id: string; reason: string; opts: unknown }> = [];
vi.mock('./gameAnalysisService', () => ({
  prepareReview: (id: string, reason: string, opts: unknown) => { prepared.push({ id, reason, opts }); return Promise.resolve(); },
}));
vi.mock('./autoAnalyzeGame', () => ({ recordFinishedGame: () => undefined }));

import { db } from '../db/schema';
import { saveLearnGame } from './learnGameRecord';
import { buildGameRecord, buildUserProfile } from '../test/factories';

describe('saveLearnGame', () => {
  it('prepares the review in the background', async () => {
    await db.delete(); await db.open();
    const rec = buildGameRecord({ id: 'teach-x', source: 'coach' });
    await saveLearnGame(rec, buildUserProfile());
    await vi.waitFor(() => expect(prepared).toHaveLength(1));
    expect(prepared[0]).toEqual({ id: 'teach-x', reason: 'learn-end', opts: { background: true } });
  });
});
