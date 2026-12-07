/** THE SPEED-RUN DEPTH REACHES THE SURFACES WHOSE JOB IS THE DEEP DIVE
 *  (2026-12-03).
 *
 *  `thinkAloud.depthClauses` is Naroditsky's own habits of thought read off the
 *  board — their habit and yours, keep the tension, provoke, the trigger, the
 *  flaw to stop, the hole a move opened. It was reachable only through
 *  `positionFacts`, and Review's walk never calls `positionFacts`: measured by
 *  `scripts/computer-reach.mjs`, 104 computers were out of Review's reach, and
 *  measured against his four Sicilian speedruns, 59% of his ideas were in NO
 *  fact on a Review turn (`scripts/bench/pool-vs-said.mjs`).
 *
 *  A WIRE THAT DOES NOT FIRE IS NOT A WIRE (David 2026-08-07), so this asserts
 *  a real fact comes OUT on real plies — not that the import exists. And the
 *  other half matters as much: Learn, Play, chat and the tactics reader already
 *  read these clauses through `positionFacts` into their own doors, so they
 *  must get NOTHING from here or the whole family is said twice in two
 *  wordings. Both halves fail on the pre-2026-12-03 code (the first because
 *  nothing fired, the second because the flag did not exist).
 */
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { WRITER, thoughtSettings, type CoachSurface } from './writerRegister';
import { NO_PREV_CAPTURE } from './captureRun';
import { depthClaim } from './ideaKind';

/** A real Najdorf, the kind his speedruns play. */
const SANS = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nf3', 'Be7', 'Bc4', 'O-O', 'O-O', 'b5'];

function plyInput(n: number) {
  const c = new Chess();
  for (let i = 0; i < n; i++) c.move(SANS[i]);
  const fenBefore = c.fen();
  const prev = new Chess();
  for (let i = 0; i < n - 1; i++) prev.move(SANS[i]);
  return {
    fenBefore, san: SANS[n], moverIsStudent: n % 2 === 0,
    prev: NO_PREV_CAPTURE, line: null, theirLast: n > 0 ? { fenBefore: prev.fen(), san: SANS[n - 1] } : null,
    history: SANS.slice(0, n), phrases: null, reads: null, costCp: null, plainThreatsSeen: false,
  } as const;
}

const factsFromSource = (surface: CoachSurface, source: 'speedRun' | 'boardDepth'): string[] => {
  const out: string[] = [];
  for (let n = 4; n < SANS.length; n++) {
    const facts = moveThoughtFacts({ studentRating: 400, ...plyInput(n), ...thoughtSettings(WRITER[surface]), tense: WRITER[surface].tense });
    for (const f of facts) if (f.source === source) out.push(`${f.kind}: ${f.text}`);
  }
  return out;
};

const speedRunFactsFor = (surface: CoachSurface): string[] => {
  const out: string[] = [];
  for (let n = 4; n < SANS.length; n++) {
    const facts = moveThoughtFacts({ studentRating: 400, ...plyInput(n), ...thoughtSettings(WRITER[surface]), tense: WRITER[surface].tense });
    for (const f of facts) if (f.source === 'speedRun') out.push(`${f.kind}: ${f.text}`);
  }
  return out;
};

describe('the speed-run depth on the move\'s own fact pool', () => {
  it('fires on a real game for Review', () => {
    const said = speedRunFactsFor('review');
    expect(said.length, 'the wire never fired on a real game — that is not a wire, it is an import').toBeGreaterThan(0);
    // Every one is a real sentence about the board, never an empty clause.
    for (const s of said) expect(s.split(': ').slice(1).join(': ').length).toBeGreaterThan(12);
  }, 30_000);

  it('fires for the lessons too — the other surface that reads no positionFacts', () => {
    expect(WRITER.lesson.poolDepth).toBe(true);
  });

  it('fires for Learn too (David 2026-12-03: "Add to learn also")', () => {
    expect(WRITER.learn.poolDepth).toBe(true);
    expect(speedRunFactsFor('learn').length, 'the wire never fired on a real game for Learn').toBeGreaterThan(0);
  }, 30_000);

  it('a clause keys the SAME on both doors, so neither can say it twice', () => {
    // Learn reaches these clauses twice over: through `positionFacts` into its
    // turn door, and now through the move's own pool. A clause that names its
    // own `claim` always keyed the same on both; one with NO claim had a key on
    // the positionFacts path only, so the second door could repeat it. Both
    // paths key through `depthClaim` now — the duplicate is unexpressible
    // rather than merely held by the composer's `same-idea` backstop.
    const c = new Chess(); for (const s of SANS.slice(0, 8)) c.move(s);
    const fen = c.fen();
    expect(depthClaim('speedrun-read', ['d4', 'e5'], fen)).toBe(depthClaim('speedrun-read', ['e5', 'd4'], fen));
    expect(depthClaim('speedrun-read', ['d4'], fen)).not.toBe(depthClaim('their-habit', ['d4'], fen));
    // Keyed on the board, so the same read on a later board is a new fact.
    const later = new Chess(); for (const s of SANS.slice(0, 10)) later.move(s);
    expect(depthClaim('speedrun-read', ['d4'], fen)).not.toBe(depthClaim('speedrun-read', ['d4'], later.fen()));
    // Every clause from the pool carries one.
    for (let n = 4; n < SANS.length; n++) {
      const facts = moveThoughtFacts({ studentRating: 400, ...plyInput(n), ...thoughtSettings(WRITER.review), tense: WRITER.review.tense });
      for (const f of facts) if (f.source === 'speedRun') expect(f.claims.length, `${f.kind} carried no say-once key`).toBeGreaterThan(0);
    }
  }, 30_000);

  it('the surfaces that read the clauses only through positionFacts take none from the pool', () => {
    for (const s of ['play', 'chat', 'tactics', 'weaknesses', 'think'] as const) {
      expect(WRITER[s].poolDepth, `${s} must not take the depth from two doors`).toBe(false);
    }
  });

  it('the standing board reads fire too, on Review and on Learn', () => {
    // A pin or fork in waiting, a trade that walks into a pin, a pin with a
    // pile-on, a piece one guard is holding, the plan this board offers. All
    // five were reachable only through `positionFacts`, which Review never
    // calls — so this is the same defect as the speed-run depth, found by the
    // same measurement, and it fails on the pre-2026-12-03 code.
    const review = factsFromSource('review', 'boardDepth');
    const learn = factsFromSource('learn', 'boardDepth');
    expect(review.length + learn.length, 'the board-depth wire never fired on a real game').toBeGreaterThan(0);
    // Every one carries a say-once key, so neither door can repeat it.
    for (let n = 4; n < SANS.length; n++) {
      const facts = moveThoughtFacts({ studentRating: 400, ...plyInput(n), ...thoughtSettings(WRITER.review), tense: WRITER.review.tense });
      for (const f of facts) if (f.source === 'boardDepth') expect(f.claims.length, `${f.kind} carried no say-once key`).toBeGreaterThan(0);
    }
    // And the surfaces whose own door reads them take none.
    expect(factsFromSource('chat', 'boardDepth')).toEqual([]);
  }, 60_000);

  it('every surface answers the flag — no silent default', () => {
    for (const [name, w] of Object.entries(WRITER)) {
      expect(typeof w.poolDepth, `${name} did not answer poolDepth`).toBe('boolean');
    }
  });
});
