import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { WRITER, thoughtSettings } from './writerRegister';
import { NO_PREV_CAPTURE } from './captureRun';

const SANS = ['e4','c5','Nf3','d6','d4','cxd4','Nxd4','Nf6','Nc3','a6','Be3','e5','Nf3','Be7','Bc4','O-O','O-O','b5','a4','bxa4','Nxa4','Nbd7','Nb6','Nxb6','Bxb6','Qc7'];
const NEW = new Set(['speedRun','boardDepth']);
// ONLY AN UNAMBIGUOUS MOVE COUNTS. Learn may name SQUARES ("their pawn on d6",
// "plant a knight on b6" — the pointer rule governs those); what it may not do
// is name the student's MOVE. So a bare square is not a hit: a piece move
// (Nf3, Bxe4), a castle, a capture (exd5) or a promotion is.
const SAN_RE = /\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN]|O-O(?:-O)?)\b/g;

/** 🔴 LEARN NAMES NO MOVE UNASKED, INCLUDING THE COMPUTERS WIRED IN TODAY
 *  (David 2026-12-03: "Remember not to name any moves in learn").
 *
 *  Eleven computers reached Learn's fact pool on 2026-12-03, and one of them
 *  broke the locked rule: `boardPlans` hardcoded `namesStudentMove: false`, so
 *  "Then break with e5 to hit their pawn on d6" passed Learn's door untouched —
 *  the door holds facts that name the student's move and was being told there
 *  were none. The lie was the breach, not the door. (It predates the wire:
 *  Learn's door reads `boardPlans` through `positionFacts` too.)
 *
 *  This fails on the pre-fix code, and the second case is what stops the fix
 *  from being a mute button: Review and the lessons must still SAY the break. */
describe('Learn names no move unasked — the newly wired computers', () => {
  it('no new fact in Learn names a move while claiming it names none', () => {
    const bad: string[] = [];
    for (let n = 4; n < SANS.length; n++) {
      const c = new Chess(); for (let i=0;i<n;i++) c.move(SANS[i]);
      const prev = new Chess(); for (let i=0;i<n-1;i++) prev.move(SANS[i]);
      const facts = moveThoughtFacts({
        studentRating: 400, fenBefore: c.fen(), san: SANS[n], moverIsStudent: n % 2 === 0,
        prev: NO_PREV_CAPTURE, line: null, theirLast: { fenBefore: prev.fen(), san: SANS[n-1] },
        history: SANS.slice(0,n), phrases: null, reads: null, costCp: null, plainThreatsSeen: false,
        ...thoughtSettings(WRITER.learn), tense: WRITER.learn.tense,
      });
      for (const f of facts) {
        if (!NEW.has(f.source)) continue;
        // The renderer's own phrase for a break names a pawn move the square
        // pattern cannot see ("break with e5"), so it counts too.
        const sans = [...new Set([...(f.text.match(SAN_RE) ?? []), ...(f.text.match(/\bbreak with \S+/g) ?? [])])];
        if (sans.length > 0 && !f.namesStudentMove) bad.push(`[${f.source}/${f.kind}] names ${sans.join(',')} with namesStudentMove=false :: ${f.text}`);
      }
    }
    for (const b of bad) console.log('  ', b);
    console.log('total', bad.length);
    expect(bad, 'a newly wired Learn fact names a move while telling the door it names none').toEqual([]);
  }, 60_000);

  it('…and Review still says the break, flagged honestly so its door can let it through', () => {
    let breaks = 0, flagged = 0;
    for (let n = 4; n < SANS.length; n++) {
      const c = new Chess(); for (let i = 0; i < n; i++) c.move(SANS[i]);
      const prev = new Chess(); for (let i = 0; i < n - 1; i++) prev.move(SANS[i]);
      const facts = moveThoughtFacts({
        studentRating: 400, fenBefore: c.fen(), san: SANS[n], moverIsStudent: n % 2 === 0,
        prev: NO_PREV_CAPTURE, line: null, theirLast: { fenBefore: prev.fen(), san: SANS[n - 1] },
        history: SANS.slice(0, n), phrases: null, reads: null, costCp: null, plainThreatsSeen: false,
        ...thoughtSettings(WRITER.review), tense: WRITER.review.tense,
      });
      for (const f of facts) {
        if (!NEW.has(f.source) || !/\bbreak with \S/.test(f.text)) continue;
        breaks++;
        if (f.namesStudentMove) flagged++;
      }
    }
    expect(breaks, 'no plan named a break on this game — the check would prove nothing').toBeGreaterThan(0);
    expect(flagged, 'a break was said without telling the door it names a move').toBe(breaks);
  }, 60_000);
});

/** 🔴 AND THE HELD FORM NAMES THE GOAL, NOT NOTHING (David 2026-12-03:
 *  "instead of naming the move, we get creative and name the outcome or goal.
 *  Like a teacher would give hints to the answer by naming concepts general
 *  ideas"). A fact held outright teaches nothing; the teaching here IS the
 *  goal, so Learn must still hear it with the move taken out. */
describe('a plan that names a move carries its goal', () => {
  it('the break plan offers a held reading that names the target, not the break', () => {
    const found: Array<{ full: string; held: string }> = [];
    for (let n = 4; n < SANS.length; n++) {
      const c = new Chess(); for (let i = 0; i < n; i++) c.move(SANS[i]);
      const prev = new Chess(); for (let i = 0; i < n - 1; i++) prev.move(SANS[i]);
      const facts = moveThoughtFacts({
        studentRating: 400, fenBefore: c.fen(), san: SANS[n], moverIsStudent: n % 2 === 0,
        prev: NO_PREV_CAPTURE, line: null, theirLast: { fenBefore: prev.fen(), san: SANS[n - 1] },
        history: SANS.slice(0, n), phrases: null, reads: null, costCp: null, plainThreatsSeen: false,
        ...thoughtSettings(WRITER.review), tense: WRITER.review.tense,
      });
      for (const f of facts) {
        if (f.source !== 'boardDepth' || !/\bbreak with \S/.test(f.text)) continue;
        expect(f.heldForm, `a break-naming plan carried no goal wording: ${f.text}`).toBeTruthy();
        if (f.heldForm) found.push({ full: f.text, held: f.heldForm.text });
      }
    }
    expect(found.length, 'no break plan on this game — the check would prove nothing').toBeGreaterThan(0);
    for (const { full, held } of found) {
      // The goal names a concept and the target; the break square is the
      // answer and stays out of it.
      expect(held, `the held reading still names the break: ${held}`).not.toMatch(/\bbreak with \S/);
      expect(held.length, `the held reading is not a sentence: ${held}`).toBeGreaterThan(20);
      expect(held).not.toBe(full);
    }
    console.log('break plans with a goal wording:', found.length);
    for (const { full, held } of found.slice(0, 3)) console.log('  full:', full, '\n  held:', held);
  }, 60_000);
});

/** 🔴 THE MANEUVER READS REACH A TURN AT LAST (2026-12-03) — the one wire the
 *  sweep left: `findXrays`, `findKnightReroute`, `findRookLift`,
 *  `findFianchetto` and `findBlockades` existed for months and reached no
 *  teaching surface but chat, which said them as one private list of four
 *  ("Piece ideas: reroute your knight b1\u2013d2, lift your rook a1\u2013a3, \u2026").
 *
 *  MEASURED before shipping, because narrow is not thin and three of the five
 *  read ZERO over the replay games: over 310 real board-seats the rook lift
 *  fires 49 times and the fianchetto 39, while the x-ray, the knight reroute and
 *  the blockade are hard-gated ON PURPOSE (the readers say so: "that was the
 *  every-ply noise this avoids", "rim knight \u2192 central outpost is the honest,
 *  rare case") and fire on boards those games never reached. All five are
 *  correct; the two that fire are what this gate holds. It also caught a
 *  board-falsity in the first wording: `findFianchetto` reports a bishop ALREADY
 *  on its home with the diagonal open, so "a bishop on g2 WOULD rake the long
 *  diagonal" was false with the bishop standing there. */
describe('the piece maneuvers the board offers', () => {
  it('reach a turn on a board that poses one, on Review and on Learn alike', () => {
    // A real board from the replay games where the rook lift reads (White Re1,
    // the e-file clear to e3). The maneuvers are read on the board the move
    // MADE, so the test moves a piece that leaves the lift standing.
    const fen = 'r1bqrnk1/4bppp/p1n1p3/1p1pP1NN/3p4/2PB4/PP3PPP/R1BQR1K1 b - - 1 14';
    const seen: Record<string, { said: string[]; held: string[] }> = {};
    for (const surface of ['review', 'learn'] as const) {
      const out = { said: [] as string[], held: [] as string[] };
      for (const f of moveThoughtFacts({ studentRating: 400, fenBefore: fen, san: 'Bxg5', moverIsStudent: false,
        prev: NO_PREV_CAPTURE, line: null, theirLast: null, history: new Array(27).fill('e4'),
        phrases: null, reads: null, costCp: null, plainThreatsSeen: false,
        ...thoughtSettings(WRITER[surface]), tense: WRITER[surface].tense })) {
        if (f.computer !== 'findXrays') continue;
        out.said.push(f.text);
        if (f.heldForm) out.held.push(f.heldForm.text);
      }
      seen[surface] = out;
    }
    for (const surface of ['review', 'learn'] as const) {
      expect(seen[surface].said.length, `the maneuver reads never reached ${surface}`).toBeGreaterThan(0);
    }
    // Learn gets the same fact with a wording that names no move; Review says the route.
    expect(seen.learn.held.length, 'Learn got no goal wording for a maneuver').toBeGreaterThan(0);
    for (const h of seen.learn.held) expect(h).not.toMatch(/\blift to [a-h][1-8]/);
    // One idea a sentence: never the old "Piece ideas: a, b, c and d" list.
    for (const t of [...seen.review.said, ...seen.learn.said]) {
      expect(t, `a maneuver fact said a list: ${t}`).not.toMatch(/Piece ideas:/);
    }
    console.log('review:', seen.review.said[0]);
    console.log('learn held:', seen.learn.held[0]);
  }, 30_000);
});
