/**
 * THE COACH TALKS LIKE A PERSON (David 2026-11-08: "I want all narrations to
 * follow this pattern"). Every spoken line of the decision baseline — four
 * real games through Review, Learn, chat and the lessons — is scored for the
 * robotic patterns in `scripts/voice/robotic-marks.mjs`. The count per
 * surface may only fall: a rise fails here, and a fall must lower its ceiling
 * in `humanVoice.baseline.json` in the same commit, so the next robotic line
 * cannot spend the headroom.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { roboticMarks } from '../../scripts/voice/robotic-marks.mjs';

const baseline = JSON.parse(readFileSync('src/test/fixtures/decision-baseline.json', 'utf8')) as Record<string, { spoken: string[] }>;
const ceiling = JSON.parse(readFileSync('src/test/humanVoice.baseline.json', 'utf8')) as Record<string, number>;

const counts: Record<string, number> = {};
for (const [key, rec] of Object.entries(baseline)) {
  const surface = key.split(':')[0];
  counts[surface] ??= 0;
  for (const raw of rec.spoken) counts[surface] += roboticMarks(raw.replace(/^\d+:\s*/, '')).length;
}

describe('the robotic patterns only fall', () => {
  it.each(Object.keys(ceiling))('%s', (surface) => {
    const n = counts[surface] ?? 0;
    expect(n, `${surface}: ${n} robotic marks against a ceiling of ${ceiling[surface]} — fix the producer (node scripts/voice/robotic-count.mjs names the lines)`).toBeLessThanOrEqual(ceiling[surface]);
    expect(n, `${surface} fell to ${n}: lower its ceiling in src/test/humanVoice.baseline.json`).toBe(ceiling[surface]);
  });

  it('every surface is held', () => {
    expect(Object.keys(counts).sort()).toEqual(Object.keys(ceiling).sort());
  });

  // A word said twice back to back ("four pawns against two and and that
  // pawn") is a broken splice, never a style: no spoken line may carry one.
  it('no spoken line repeats a word back to back', () => {
    const doubled = /\b(\w+) \1\b/i;
    const hits = Object.entries(baseline).flatMap(([key, rec]) => rec.spoken.filter((l) => doubled.test(l)).map((l) => `${key} ${l}`));
    expect(hits).toEqual([]);
    expect(doubled.test('four pawns against two and and that pawn')).toBe(true);
  });

  /** 🔴 A SQUARE IS NAMED AS OFTEN AS A PERSON NAMES IT (David 2026-12-04:
   *  "Mirror how ppl talk" → "Not our short hand notes, but the YouTube video
   *  dump"). The old rule was a flat "three times in one line" and it fired 26
   *  times on the baseline — ZERO of them three in one sentence, 21 of 26
   *  spread over three sentences or more.
   *
   *  The budget is his p90 over 2,145,230 words of his ACTUAL SPEECH (273 raw
   *  transcripts), not the distilled notes — a first pass used the notes and
   *  came out one mention too generous at every length. In his real speech a
   *  repeat is ordinary (38.5% of his 60-word spans say one square twice) and
   *  piling up is not (three inside 60 words is his top 8%). Table in
   *  `robotic-marks.mjs`.
   *
   *  These controls are what stop a looser rule passing vacuously: the short
   *  turn rule 3 was written for is still caught, the long deep dive is not,
   *  and the crammed sentence is caught at any length. */
  it('the square budget is his, and still catches what rule 3 was written for', () => {
    const marks = (t: string): string[] => roboticMarks(t).map((m) => m.mark);
    // SHORT turn, three mentions — his top 2% at 30 words: still robotic.
    expect(marks('You play Nbd2 — it prepares e4: after it your pawn comes to e4, and e4 holds there.')).toContain('square-repeat');
    // A PAIR in a short turn — 17.9% of his 30-word spans: how people talk.
    expect(marks('You play Nbd2 — it prepares e4, where your pawn can hold.')).not.toContain('square-repeat');
    // A LONG deep dive naming its subject three times — 19.3% of his 100-word
    // spans, so ordinary at this length and silent here.
    const deep = `Nxc5 is the obvious try, but …Nd4 is the answer. Then their queen pins your knight against your queen. `
      + `If your knight moves, your queen is open to theirs, and the whole position gets a lot harder to hold. `
      + `Count the attackers and defenders on their bishop on c5: two attack it and nothing guards it, so it falls. `
      + `Their taking on c5 released the tension too early, and you take back with the knight, which frees your queen. `
      + `Their bishop reached c5 by way of e7, and the direct way works now that the defender has gone for good.`;
    expect(deep.split(/\s+/).length).toBeGreaterThanOrEqual(100);
    expect((deep.match(/\bc5\b/g) ?? []).length).toBe(3);
    expect(marks(deep)).not.toContain('square-repeat');
    // THE SAME THREE INSIDE SIXTY WORDS — his top 8%: robotic.
    const tight = `Count the attackers and defenders on their bishop on c5: two attack it and nothing guards it, so it falls. `
      + `Their taking on c5 released the tension too early, and you take back with the knight. `
      + `Their bishop reaches c5 by way of e7.`;
    expect(tight.split(/\s+/).length).toBeLessThan(100);
    expect(marks(tight)).toContain('square-repeat');
    // THREE IN ONE BREATH — 1.0% of the corpus notes, robotic at any length.
    expect(marks(`${deep} Their bishop on c5 is loose on c5, and c5 is the target.`)).toContain('square-repeat');
  });

  it('negative control: the robotic patterns are found', () => {
    expect(roboticMarks('The plan is to break with a4; put a rook on the d file; improve your rook on a1.').map((m) => m.mark)).toContain('semicolon');
    expect(roboticMarks('Their Nxe5 was a mistake — the stronger move was f6 — it would guard e5.').map((m) => m.mark)).toContain('dash-chain');
    expect(roboticMarks('Your bishop on d3 is hanging: their knight and queen both hit it.')).toEqual([]);
    // A sentence that opens on a pawn move is its own sentence; a genuinely
    // long one is still caught.
    expect(roboticMarks('Your e5 was a mistake, costing more than a point. g3 was stronger: it would give your king luft, a flight square off the back rank, before anything else happens on the board.')).toEqual([]);
    expect(roboticMarks('Your e5 was a mistake costing more than a point because g3 was stronger and it would give your king luft and a flight square off the back rank before anything else happens on the board here.').map((m) => m.mark)).toContain('long-sentence');
  });
});
