// ONE CLAIM, ONE LINE, on a real game (prod Review audit 2026-11-08,
// Carlsen–Caruana, the audit's own game, with its engine reads at depth 14 in
// `src/test/fixtures/carlsen-caruana-jYSkjcuG.json`). Each case was said twice
// in one turn by two producers of the same claim.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reviewSegments, type ReplayGame } from '../test/replayGame';

const game = JSON.parse(readFileSync('src/test/fixtures/carlsen-caruana-jYSkjcuG.json', 'utf8')) as ReplayGame & { rating: number };

describe('Review says each claim once a move (Carlsen–Caruana)', () => {
  const segs = reviewSegments(game, game.rating);
  const at = (ply: number): string => segs.find((s) => s.ply === ply)?.narration ?? '';

  // The WORDING moved (2026-12-04: "it goes after their knight on f4 —
  // nothing guards it"); what this guards is that the claim is made ONCE, so
  // the pattern follows the sentence and the count assertion stays.
  it('21.Bxg5: the attack on the loose knight on f4 is said once', () => {
    const say = at(41);
    expect(say).toMatch(/their knight on f4/);
    expect((say.match(/their knight on f4/g) ?? []).length).toBe(1);
  });

  /** 🔴 A SPOKEN SENTENCE OPENS WITH ITS CAPITAL, ON A LIVE WALK (2026-12-04).
   *  Found in this test's own output: "…nothing guards it. keep an eye on the
   *  opponent's Bxa1 — that's their strongest try here." A fact written as a
   *  clause, to follow other words, has to open its own sentence when it is
   *  spoken as one — `latentDanger` does; `opponentIntent` never did. The
   *  stored decision baseline CANNOT see this class (it has zero such starts,
   *  because it predates the pool wiring that puts these facts in the same
   *  turn), so the check belongs on a live walk, where this one already is.
   *  Notation is exempt: a pawn move ("e4 is a pawn break"), a capture
   *  ("dxe5 wins"), a file ("e-file") and an ellipsis move all start lower
   *  case on purpose. */
  it('no sentence in the walk starts lower case', () => {
    const BAD = /[.!?] (?![a-h](?:[1-8]|x[a-h])|[a-h]-(?:file|pawn)|…)([a-z]{2,}\b[^.?!]{0,50})/g;
    const hits = segs.flatMap((s) => [...(s.narration ?? '').matchAll(BAD)].map((m) => `ply ${s.ply}: "… ${m[1]}"`));
    expect(hits).toEqual([]);
  });

  it('34.gxf7+: the king\'s cover is said once — the king attack keeps it, not the briefing as well', () => {
    expect(at(67)).toMatch(/the cover is coming apart/);
    expect(at(67)).not.toMatch(/prises open their king's cover/);
  });

  it('26…Qd4: the rook to e4 hitting their queen is said once — by the verdict, not again as their favour', () => {
    expect(at(52)).toMatch(/It let you play Re4, which attacks the queen on d4/);
    expect(at(52)).not.toMatch(/gain of time/);
  });

  it('22…Nh5: the f4 their move allowed is said once — by the verdict, not again as their help', () => {
    expect(at(44)).toMatch(/It let you play f4/);
    expect(at(44)).not.toMatch(/helps you|does you a favour/);
  });

  it('26…Qd4: their queen on the loose d5 pawn is said once — by the reach, not again as a weak-pawn target', () => {
    // At most once, by whichever line carries the loose claim. Since every
    // verified find is said (2026-11-12), the f6 knight's loose e4 pawn at
    // move 4 is said too, so d5 is this side's third loose piece — quiet by
    // the loose-count rule (the first is said, the second names the habit).
    expect((at(52).match(/hits your d-pawn, which is loose|hits your pawn on d5, and nothing guards it/g) ?? []).length).toBeLessThanOrEqual(1);
    expect(at(52)).not.toMatch(/trains on your weak pawn on d5/);
  });

  it('3…a6: the pawn kicking the bishop is said once — the move\'s own sentence asks the answer, no second "Watch out"', () => {
    expect(at(6)).toMatch(/kicks your bishop off b5/);
    expect(at(6)).not.toMatch(/Watch out — that pawn attacks/);
  });

  it('Review has no think pause: no "‖" mark reaches the walk', () => {
    for (const s of segs) expect(s.narration ?? '').not.toMatch(/‖/);
  });
}, 600_000);
