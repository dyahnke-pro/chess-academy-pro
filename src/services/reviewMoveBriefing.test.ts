import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { buildReviewMoveBriefing } from './reviewMoveBriefing';
import { NO_PREV_CAPTURE, prevCaptureOf } from './pvPlayback';
import { introWithGerund, introWithPredicate } from '../utils/moveIntro';
import { introGerundHead } from '../test/introPattern';

/** Hanging knight on d4 — White's Qxd4 wins it clean. */
const HANGING_KNIGHT = '4k3/8/8/8/3n4/8/8/3QK3 w - - 0 1';

describe('buildReviewMoveBriefing — total board awareness, ranked', () => {
  it('names the piece won on a winning capture (never a bare "wins material")', () => {
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: true });
    expect(out).toMatch(/winning a knight/);
    expect(out).not.toMatch(/wins material/);
    expect(out).toMatch(new RegExp(`^${introGerundHead('student', 'Qxd4', 'past')}`));
  });

  it('states the concrete THREAT a move creates ("what it threatens")', () => {
    // A move that develops AND creates a threat should say the threat, not just
    // "bears down on the center". Scholar's-mate shape: after 1.e4 e5 2.Bc4 Nc6
    // 3.Qh5, White threatens Qxf7#.
    const c = new Chess();
    for (const m of ['e4', 'e5', 'Bc4', 'Nc6']) c.move(m);
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: c.fen(), san: 'Qh5', moverIsStudent: true });
    expect(out).toMatch(/threaten/i);
  });

  it('leads with the criticality line when the moment was critical, then the facts', () => {
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: true, criticalMoment: true });
    expect(out).toMatch(/^This was the moment to slow down\. /);
    expect(out).toMatch(/winning a knight/); // facts still follow
  });

  it('teach register phrases the criticality lead present-tense', () => {
    const review = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: true, criticalMoment: true, register: 'review' });
    const teach = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: true, criticalMoment: true, register: 'teach' });
    expect(review).toMatch(/^This was the moment to slow down\./);
    expect(teach).toMatch(/^This is the critical moment\./);
    // same computed facts either way
    expect(teach).toMatch(/winning a knight/);
  });

  it('uses the locked perspective — "you" for the student, "they" for the opponent', () => {
    const yours = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: true });
    const theirs = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: HANGING_KNIGHT, san: 'Qxd4', moverIsStudent: false });
    expect(yours).toMatch(/^You(?:r)? /);
    expect(theirs).toMatch(/^The(?:y|ir) /);
    // Never "we/our" (perspective gate).
    expect(yours).not.toMatch(/\b(we|our|us)\b/i);
  });

  it('a quiet developing move still teaches its idea (never silent filler)', () => {
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: new Chess().fen(), san: 'Nf3', moverIsStudent: true });
    expect(out).toBeTruthy();
    expect(out).toMatch(/Nf3/);
  });

  it('names checkmate and stops', () => {
    const c = new Chess();
    for (const m of ['f3', 'e5', 'g4']) c.move(m);
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: c.fen(), san: 'Qh4#', moverIsStudent: false });
    expect(out).toMatch(/checkmate/i);
  });

  // THE LONG HORIZON, said as the move's own fact (round 4): a pawn never
  // moves back, and a file opened stays a road for the rooks.
  it('a move that loosens its own king\'s cover says it is for good; an opened file says what it is for', async () => {
    const { moveAspects } = await import('./reviewMoveBriefing');
    const { NO_PREV_CAPTURE } = await import('./captureRun');
    const cover = moveAspects({ fenBefore: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7', san: 'g4', prev: NO_PREV_CAPTURE, moverIsStudent: true, follow: [] })?.aspects.find((a) => a.kind === 'aspect-own-king-cover');
    expect(`${cover?.verb}${cover?.horizon}`).toBe("loosens your own king's cover, and a pawn never moves back");
    const file = moveAspects({ fenBefore: 'rnbqkbnr/ppp2ppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', san: 'exd5', prev: NO_PREV_CAPTURE, moverIsStudent: true, follow: [] })?.aspects.find((a) => a.kind === 'aspect-opens-file');
    expect(`${file?.verb}${file?.horizon}`).toBe('opens the e-file, a road for the rooks from now on');
  });

  it('never throws on a malformed input', () => {
    expect(buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: 'bad', san: 'Nf3' })).toBeNull();
  });

  it('states the eval VERDICT + WHY when the assessment is news, and the delta', () => {
    // A winning capture that swings the eval: expect the verdict + why + delta.
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null,
      phrases: null,
      fenBefore: HANGING_KNIGHT, san: 'Qxd4', prev: NO_PREV_CAPTURE, moverIsStudent: true,
      studentSwingCp: 300, evalAfterWhiteCp: 320, evalBeforeWhiteCp: 20, studentColorWB: 'w',
    });
    expect(out).toMatch(/winning|better/i);   // an eval verdict is present
    expect(out).toMatch(/up a|piece|pawn/i);  // a WHY (material) is present
    expect(out).toMatch(/winning a knight/); // the move mechanic still there
  });

  it('PRINT: sample briefings', () => {
    const samples: Array<[string, string, boolean, number, boolean, number, number]> = [
      ['r1bqkb1r/pp2pppp/2np1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6', 'Ndb5', true, 40, false, 30, 10],
      ['rnbqkb1r/ppp1pppp/5n2/3p4/3P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 0 3', 'Bg5', true, 20, false, 25, 15],
      [HANGING_KNIGHT, 'Qxd4', true, 300, true, 320, 20],
      ['rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', 'Nf3', true, 5, false, 30, 28],
    ];
    for (const [fen, san, isStudent, swing, crit, evA, evB] of samples) {
      const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, prev: NO_PREV_CAPTURE, fenBefore: fen, san, moverIsStudent: isStudent, studentSwingCp: swing, criticalMoment: crit, evalAfterWhiteCp: evA, evalBeforeWhiteCp: evB, studentColorWB: 'w' });
      console.log(`  ${san}: ${out}`);
    }
    expect(true).toBe(true);
  });
});

describe('the one "what a move does" sentence (census group 6, 2026-10-07)', () => {
  // Real Giuoco Pianissimo line from repertoire.json.
  const line = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a5 h3 h6 Nbd2 Be6 Bb5 Qb8 Nf1 Qa7 Be3 Bxe3 Nxe3'.split(' ');
  const at = (n: number): { fen: string; prev: ReturnType<typeof prevCaptureOf> } => {
    const c = new Chess(); const fens: string[] = [];
    for (let i = 0; i < n; i += 1) { fens.push(c.fen()); c.move(line[i]); }
    return { fen: c.fen(), prev: n === 0 ? NO_PREV_CAPTURE : prevCaptureOf(fens[n - 1], line[n - 1]) };
  };
  const brief = (n: number, student: boolean): string => {
    const { fen, prev } = at(n);
    return buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, fenBefore: fen, san: line[n], prev, moverIsStudent: student, register: 'teach' }) ?? '';
  };
  it('1.e4 does not loosen a king still on e1', () => {
    expect(brief(0, true)).not.toMatch(/king's cover/);
    expect(brief(0, true)).toBe(`${introWithPredicate('student', 'e4', 'stakes a claim in the center and opens lines for the pieces', 'past')}.`);
  });
  // THE QUIET-MOVE RULE (WO-DECIDER-02): a take-back or an even trade with no
  // consequence is the board read back — on a quiet move it says nothing, and
  // never a bishop "raking toward squares" in its place (census group 6).
  it('a quiet recapture says nothing', () => {
    expect(brief(24, true)).toBe('');
  });
  it('a quiet even trade says nothing', () => {
    expect(brief(23, false)).toBe('');
  });
  it('at a critical moment the recapture is the move the line hangs on — taking back, never winning', () => {
    const { fen, prev } = at(24);
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, fenBefore: fen, san: line[24], prev, moverIsStudent: true, register: 'teach', criticalMoment: true }) ?? '';
    expect(out).toBe(`This is the critical moment. ${introWithGerund('student', 'Nxe3', 'completing the trade', 'past')}.`);
  });
  it('a pawn, a rook lift and a retreat are never said to "develop"', () => {
    for (const n of [8, 12, 20]) expect(brief(n, n % 2 === 0)).not.toMatch(/develops/);
  });
});

describe('the DNA template on a whole lesson (David 2026-10-07: "teach me x has a lot of repeated phrases")', () => {
  it('teaches an idea in full once, then refers to it — and never says a sentence twice', async () => {
    const { newLessonVoice } = await import('./reviewMoveBriefing');
    const { lessonThought } = await import('./moveThoughtFacts');
    const line = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a5 h3 h6 Nbd2 Be6 Bb5 Qb8 Nf1 Qa7 Be3 Bxe3 Nxe3 Ne7 a4 Ng6 d4'.split(' ');
    const voice = newLessonVoice();
    const c = new Chess(); const fens: string[] = []; const said: string[] = [];
    line.forEach((san, i) => {
      fens.push(c.fen());
      said.push(lessonThought({ studentRating: 400, register: 'live', namesPlayedMove: true, poolDepth: false, story: false, theory: true, line: null, theirLast: null, history: line.slice(0, i), fenBefore: c.fen(), san, prev: i === 0 ? NO_PREV_CAPTURE : prevCaptureOf(fens[i - 1], line[i - 1]), moverIsStudent: i % 2 === 0, reads: null, costCp: null }, voice, null));
      c.move(san);
    });
    const all = said.join(' ');
    // Before: "fighting for the center" on every developing move.
    expect(all.match(/fighting for the center/g)?.length ?? 0).toBeLessThanOrEqual(1);
    // The centre's stock phrase is said in full once (whichever computer leads it).
    expect(all.match(/stakes (?:a claim in|out) the center/g)?.length ?? 0).toBe(1);
    const spoken = said.filter(Boolean);
    expect(new Set(spoken).size).toBe(spoken.length);
    // The move names its piece once: never "You play Nf3 — the knight …".
    expect(all).not.toMatch(/play N\w+ — the knight|play B\w+ — the bishop/);
    // A whole cold 29-move lesson with its module graph: ~4 s on a desktop
    // (profiled 2026-11-04 — the move's job, its aspects and the fundamentals
    // lead; the stop is now read once a board). The 5 s default timed out on
    // main; the budget is the work, not a hidden slowdown (PLAN P1-13 perf row).
  }, 20000);
});

describe('a forced loss says so, never the squares a doomed piece "covers" (review depth eval 2026-10-28)', () => {
  it('…Qxe5 after Be5+ hit the king and the queen: the queen for the bishop is the least loss', () => {
    const out = buildReviewMoveBriefing({ plainThreatsSeen: false, line: null, theirLast: null, phrases: null, fenBefore: '8/6k1/p5p1/4Bp2/4p2P/5NP1/Pq3P2/7K b - - 2 36', san: 'Qxe5', prev: NO_PREV_CAPTURE, moverIsStudent: true }) ?? '';
    expect(out).toBe(`${introWithGerund('student', 'Qxe5', 'giving up the queen for the bishop — every other move loses more', 'past')}.`);
    expect(out).not.toMatch(/covers|a square no pawn/);
  });
});

describe('a teaching sentence that names whose piece keeps its subject (2026-11-08)', () => {
  it('"Their knight joins the fight" after "They play Nc6" is "it joins", never "it their knight joins"', async () => {
    const { toClause, joinReview } = await import('./reviewMoveBriefing');
    const c = toClause('Their knight joins the fight for e5, backing their e-pawn\'s push there.');
    expect(c).toBe('their knight joins the fight for e5, backing their e-pawn\'s push there');
    expect(joinReview([c], false, 'Nc6', 'past')).toBe(`${introWithPredicate('opponent', 'Nc6', 'joins the fight for e5, backing their e-pawn\'s push there', 'past')}.`);
    expect(joinReview([toClause('Your pawn joins the fight for d4.')], true, 'c3', 'past')).toBe(`${introWithPredicate('student', 'c3', 'joins the fight for d4', 'past')}.`);
  });

  it('a sentence led by its own clause keeps it — never "dxc3: it once you take back" (baseline 2026-11-21)', async () => {
    const { toClause, joinReview } = await import('./reviewMoveBriefing');
    const c = toClause('Once you take back, your c-pawn is isolated — a target with no neighbor to defend it.');
    expect(c).toBe('once you take back, your c-pawn is isolated — a target with no neighbor to defend it');
    expect(joinReview([c], false, 'dxc3', 'now')).not.toMatch(/\bit once\b/);
  });
});
