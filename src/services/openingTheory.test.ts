// Gaps A2-A5 — opening theory calculated from the masters' games at a board.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { __setLocalDbForTests } from './masterPlayLookup';
import { openingTheoryFacts } from './openingTheory';
import { moveClaim } from './ideaKind';

const fenAfter = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ').filter(Boolean)) c.move(s); return c.fen(); };

beforeAll(() => {
  __setLocalDbForTests(JSON.parse(readFileSync(join(process.cwd(), 'public/data/openings-masters-db.json'), 'utf8')));
});

describe('openingTheoryFacts', () => {
  it('1.e4 is a main move, and the board says what else masters play and their aim', () => {
    const f = openingTheoryFacts(new Chess().fen(), 'e4', true);
    expect(f.find((x) => x.kind === 'book-standing')?.sentence ?? '').toMatch(/main move|main line/);
    // Every alternative named is a move masters play here and carries an aim.
    for (const a of f.filter((x) => x.kind === 'book-alternatives')) expect(a.sentence).toMatch(/^Masters also play \S+ here, which /);
  });
  it('a rare move is called a sideline and names the main move', () => {
    const f = openingTheoryFacts(fenAfter('e4 c6 d4 d5 e5 Bf5'), 'a3', true);
    const s = f.find((x) => x.kind === 'book-standing');
    if (s) expect(s.sentence).toMatch(/sideline|leave the masters' moves/);
  });
  it('the reply masters give is named with their dots', () => {
    // A split field (after 2…d5 White plays e5, Nc3, exd5 or Nd2) names no reply.
    expect(openingTheoryFacts(fenAfter('e4 c6 d4'), 'd5', false).some((x) => x.kind === 'book-reply')).toBe(false);
    expect(openingTheoryFacts(fenAfter('e4 e5'), 'Nf3', true).find((x) => x.kind === 'book-reply')?.sentence ?? '').toMatch(/^Masters \w+( \w+)? answer with …Nc6\.$/);
  });
  it('no master games, no theory', () => {
    expect(openingTheoryFacts(fenAfter('a3 h6 b4 h5'), 'Ra2', true)).toEqual([]);
  });
});

describe('an alternative with the same aim (voice gate, 2026-11-12)', () => {
  it('is said as "with the same idea", never the aim again', async () => {
    const { Chess } = await import('chess.js');
    const c = new Chess(); for (const m of ['e4', 'c5', 'Nf3']) c.move(m);
    const facts = openingTheoryFacts(c.fen(), 'd6', true);
    const alts = facts.filter((f) => f.kind === 'book-alternatives');
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) expect(a.sentence).not.toMatch(/which prepares e5/);
  });
});

describe('alternatives that want the same thing', () => {
  it('says them in ONE sentence, not the same sentence twice', () => {
    // The Caro Advance board of the decision baseline (gotham-jelena ply 5):
    // after 1.e4 c6 2.d4 d5 White plays e5, and Nc3 and Nd2 BOTH add a guard
    // to e4 — each used to get its own sentence, identical but for the move.
    const facts = openingTheoryFacts(fenAfter('e4 c6 d4 d5'), 'e5', true);
    const alts = facts.filter((f) => f.kind === 'book-alternatives');
    expect(alts.length, 'no alternatives at this board — the test would pass vacuously').toBeGreaterThan(0);
    const aims = alts.map((a) => a.sentence.replace(/^Masters also play .*? here, /, ''));
    expect(new Set(aims).size, `two alternatives say the same thing: ${aims.join(' | ')}`).toBe(aims.length);
  });
});

// ── THE MOVE'S JOB LEADS, THE STANDING FOLLOWS (WO-DANYA-BENCH-01 phase 2,
// 2026-12-04) ──
// MEASURED on the Danya bench: of the 305 of his ideas we reach but say
// without his point, 53 (17%) are about ORDER or about what the real decision
// is, and 9 of those we answered with a POPULARITY STATISTIC. On three of five
// boards checked by hand, `book-standing` was the ONLY theory fact we produced,
// so the statistic was the whole turn: "You play Nf6: it is the main move here
// — masters almost always play it", where he says "the first step is a knight
// to f6, of course".
//
// The job was computed the whole time — `aimOf` sits in this file — and spent
// only on deduping the ALTERNATIVES' aims. Reason 5 of the benchmark's five
// ("nothing reads it"), not a missing computer.
describe('the move\'s job leads the standing', () => {
  const after = (sans: readonly string[]): string => {
    const c = new Chess();
    for (const m of sans) c.move(m);
    return c.fen();
  };
  const standing = (sans: readonly string[], san: string): string | null =>
    openingTheoryFacts(after(sans), san, true).find((f) => f.kind === 'book-standing')?.clause ?? null;

  it('says what the move does before where it stands in theory', () => {
    // The Morphy Defence. The job is the point; "the main move here" is the tag.
    const a6 = standing(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'a6');
    expect(a6).toMatch(/^attacks their bishop on b5/);
    expect(a6).toMatch(/the main move here$/);
    // And it never reads as a statistic once it has a job to lead with.
    expect(a6).not.toMatch(/masters/);
  });

  /** 🔴 A SHARE IS THE WRONG SHAPE OF STATEMENT FOR A BOARD WITH ONE MOVE ON
   *  IT. After 4.g3 in this Accelerated Dragon, …Bg7 is 98% of 89 master games
   *  and the entire field behind it is one move at 2% — the fianchetto is the
   *  setup's own next step, which is why he teaches it as making sense
   *  "independent of what Sicilian you play". We said "masters almost always
   *  play it": true, and a statement about a population where the board itself
   *  had the stronger one. */
  it('says there is nothing else where theory leaves no real choice', () => {
    const bg7 = standing(['e4', 'c5', 'Nf3', 'Nc6', 'Nc3', 'g6', 'g3'], 'Bg7');
    expect(bg7).toMatch(/really nothing else here$/);
    expect(bg7).not.toMatch(/almost always|usually|main move here$/);
  });

  /** The share STAYS, as the fallback for a board whose move has no computable
   *  job: a thin statement beats a silent turn. What it no longer does is
   *  outrank one. (1.e4 c5 — a first move has no job to compute.) */
  it('falls back on the share when the move has no computable job', () => {
    const c5 = standing(['e4'], 'c5');
    expect(c5).toMatch(/is the main move here/);
    expect(c5).toMatch(/masters/);
  });

  /** ONE IDEA A SENTENCE. A job clause can carry its own elaboration —
   *  "prepares e5: after it, your pawn can come to e5 and hold there" — and
   *  gluing the standing on after that made a three-clause sentence out of a
   *  lead, with a colon read aloud. The standing rides the job's HEAD. */
  it('rides the job\'s head, so the lead is never a dash chain', () => {
    const d6 = standing(['e4', 'c5', 'Nf3'], 'd6');
    expect(d6).toBe('prepares e5 — the main move here');
    expect(d6).not.toMatch(/:/);
  });
});

/** 🔴 A BORROWED CLAUSE CARRIES ITS LENDER'S KEYS (2026-12-04). The moment the
 *  standing leads with the move's JOB it makes the same claim the move-job
 *  fact makes, and the turn said it twice — "Brings your bishop out and clears
 *  the way to castle next move. Your bishop to g2 clears the way to castle."
 *  `moveThoughtFacts.test.ts` already pins that incident for two producers
 *  ("one claim, two computers, two keys"); this arrived from a third and its
 *  test caught it. So the fact carries the ONE key `thoughtReads` derives for
 *  that claim, and the single say-once ledger collapses them — rather than a
 *  fourth producer earning its own private fix. */
describe('a borrowed job carries the job\'s say-once key', () => {
  it('claims castle-prep when the job it leads with preps castling', () => {
    // The bench's Bg2 board (src/test/fixtures/castle-prep-bg2.json).
    const facts = openingTheoryFacts('r1bqkbnr/pp1ppppp/2n5/2p5/8/5NP1/PPPPPP1P/RNBQKB1R w KQkq - 1 3', 'Bg2', true);
    const st = facts.find((f) => f.kind === 'book-standing');
    expect(st, 'Bg2 has a book standing on this board').toBeTruthy();
    expect(st!.clause).toMatch(/castle/);
    // The key is the one `castlePrepClaim(from, to)` builds, never a second
    // spelling of it: f1 -> g2.
    expect(st!.claims ?? []).toContain('move:f1g2:castle-prep');
  });

  // 🔴 CORRECTED 2026-12-04. This asserted `claims` was EMPTY here, under the
  // title "borrows no key where the job makes no claim of its own" — and the
  // premise was false: the job DOES make a claim of its own (an attack on b5),
  // and the castle-prep key was simply the only one the borrow passed through.
  // So the test pinned the defect: a standing that leads with an attack
  // borrowed the CLAUSE and left the CLAIM behind, and the turn said one claim
  // twice ("attacks their bishop on f5" … "also kicks their bishop off f5").
  // Rewritten to the contract, not deleted — the borrow is still gated on the
  // job having a claim at all.
  it('borrows the job\'s own claim, whatever the job is', () => {
    const c = new Chess();
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']) c.move(m);
    const st = openingTheoryFacts(c.fen(), 'a6', true).find((f) => f.kind === 'book-standing');
    expect(st!.clause).toMatch(/attacks their bishop/);
    // The one key `moveClaim` builds for the move-job fact's own idea on its
    // own squares (a7 -> a6, the bishop on b5), never a second spelling here.
    expect(st!.claims ?? []).toContain(moveClaim('a7', 'a6', 'threat', ['b5']));
  });
});
