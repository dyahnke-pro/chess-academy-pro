// The opening's name is said once a game, on the move that makes it
// (reviewer, 2026-12-06): the Italian game of 1671V8LrEwk said "Center Attack"
// on d4 AND on …exd4, and the Greco Gambit on cxd4 AND on …Bb4+.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { lastSaidOpening } from './moveThoughtFacts';
import { openingNameForBoard } from './openingAnnouncement';
import { detectOpeningByOrder } from './openingDetectionService';
import { openingAnnouncementForGame } from './openingAnnouncement';
import { isWaypointOpening } from './openingIdentity';

const GAME = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'];
const nameAt = (k: number): string | null => { const c = new Chess(); for (const s of GAME.slice(0, k)) c.move(s); return openingNameForBoard(detectOpeningByOrder(GAME.slice(0, k)), c.fen(), k).det?.name ?? null; };

describe('lastSaidOpening', () => {
  it('each name is announced on one move only across the game', () => {
    const said: Array<[string, string]> = [];
    for (let k = 1; k <= GAME.length; k += 1) {
      const c = new Chess(); for (const s of GAME.slice(0, k)) c.move(s);
      const { det, transposed } = openingNameForBoard(detectOpeningByOrder(GAME.slice(0, k)), c.fen(), k);
      if (!det || isWaypointOpening(det.name)) continue;
      const t = openingAnnouncementForGame(det, GAME.slice(0, k), lastSaidOpening(GAME.slice(0, k - 1)), 'b', transposed);
      if (t) said.push([GAME[k - 1], t]);
    }
    const texts = said.map(([, t]) => t);
    expect(new Set(texts).size).toBe(texts.length);
    // the move after the one that named it says nothing
    for (const [i, [san]] of said.entries()) {
      const k = GAME.indexOf(san) + 1;
      if (i > 0) expect(nameAt(k)).not.toBe(nameAt(k - 1));
    }
  });
  it('the name already said is the board one ply back (not two)', () => {
    expect(lastSaidOpening(GAME.slice(0, 9))).toBe(nameAt(9));
  });
});
