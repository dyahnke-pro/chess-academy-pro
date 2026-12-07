import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { COMPUTER_CATALOG, FACT_GROUP, GROUP_STEP, stepOf, type ComputerName } from './coachFact';
import { moveThoughtFacts } from './moveThoughtFacts';
import { afterCapture, NO_PREV_CAPTURE, type PrevCaptureContext } from './captureRun';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import type { ThoughtFact } from './thoughtComposer';
import { writerFor } from './writerRegister';

/** Every move of Danya's notes, sampled (the Danya bench's positions, no reads
 *  needed): the board before the note's move, the move, the capture run, their
 *  last move and the taught line ahead — the lesson composer's own inputs. */
interface Note { id: string; lineSan: string[] }
function benchMoves(every: number): Array<{ fenBefore: string; san: string; prev: PrevCaptureContext; theirLast: { fenBefore: string; san: string } | null; line: string[]; own: boolean }> {
  const notes: Note[] = JSON.parse(readFileSync('public/data/voiced-teachings.json', 'utf8')).notes;
  const out: ReturnType<typeof benchMoves> = [];
  notes.forEach((n, k) => {
    if (k % every !== 0 || n.lineSan.length === 0) return;
    const c = new Chess();
    let prev: PrevCaptureContext = NO_PREV_CAPTURE;
    let theirLast: { fenBefore: string; san: string } | null = null;
    try {
      for (let i = 0; i < n.lineSan.length - 1; i++) {
        const fb = c.fen();
        const mv = c.move(n.lineSan[i]);
        prev = afterCapture(prev, mv);
        if (i === n.lineSan.length - 2) theirLast = { fenBefore: fb, san: mv.san };
      }
      const fenBefore = c.fen();
      const san = c.move(n.lineSan[n.lineSan.length - 1]).san;
      // Both seats: the same move as the student's and as the opponent's.
      out.push({ fenBefore, san, prev, theirLast, line: n.lineSan.slice(-BRIEFING_LINE_PLIES), own: k % 2 === 0 });
    } catch { /* an illegal note line is skipped, as the bench skips it */ }
  });
  return out;
}

/** The step every lesson fact carried before the one fact shape (`5e4b632`):
 *  the in-between move in `notYet`, every other fact in the mover's step. */
function stepBefore(f: ThoughtFact): string {
  // The move-order facts came after (orderByThreat, captureOrder): "not yet,
  // first this" too, said in that step by their kind.
  return f.source === 'notYet' || f.kind === 'move-order' ? 'notYet' : f.seat === 'student' ? 'yours' : 'theirs';
}

describe('CoachFact — the one fact shape (WO-STORY-MATRIX-01 P1-3)', () => {
  it('every lesson fact\'s derived step equals the step it carried, on the bench\'s positions', () => {
    // Every 250th note: ~30 moves here, both seats; the cross-commit identity
    // run walks every move of every 8th video (the P1-3 commit message).
    const moves = benchMoves(250);
    expect(moves.length).toBeGreaterThan(25);
    let facts = 0;
    const kinds = new Set<string>();
    for (const m of moves) {
      for (const f of moveThoughtFacts({ studentRating: 400, register: 'live', soundPlies: new Set<number>(), unpricedCredit: 'refused', moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, poolDepth: false, plainThreatsSeen: false, story: false, theory: true, tense: 'now', fenBefore: m.fenBefore, san: m.san, moverIsStudent: m.own, prev: m.prev, line: m.line, history: [], theirLast: m.theirLast, phrases: null, reads: null, costCp: null })) {
        facts += 1;
        kinds.add(f.kind);
        expect(f.group).toBe(FACT_GROUP[f.kind]);
        expect(f.step).toBe(GROUP_STEP[f.group](f.seat));
        // The moves a player weighs (2026-11-05) came after P1-3: a fact with
        // no step before it, said in the choices step its kind's group gives
        // (checked on the line above).
        // So did the teaching moves' new computers (2026-11-05, `teachingMove`)
        // and the club index's known slips (`knownSlip`, a choice the board
        // weighs: said in the choices step its kind's group gives).
        // And the move order read off the board (`orderByThreat`, gap B1,
        // 2026-11-12): "…Nf6 straight away would allow a3" is the thought's
        // "not yet, first this", the step its kind's group gives.
        // And the picture's conclusions (WO-PICTURE-01 P3, 2026-11-19): the
        // ledger is a read of the board, said in the board step its kind's
        // group gives — never the mover's step.
        // And the GRADE of their move (2026-12-03): `quality` reads the seat
        // now — theirs is a verdict, said in the verdict step, because Review
        // was opening five of his notes with the cost. Named here rather than
        // dropped, so every other kind's step stays frozen.
        const gradeOfTheirs = f.kind === 'quality' && f.seat === 'opponent';
        if (f.source !== 'weighed' && f.source !== 'teachingMove' && f.source !== 'knownSlip' && f.source !== 'picture' && f.kind !== 'move-order' && !gradeOfTheirs) expect(f.step).toBe(stepBefore(f));
        if (gradeOfTheirs) expect(f.step).toBe('verdict');
        expect(COMPUTER_CATALOG[f.computer]).toBeDefined();
      }
    }
    // Not vacuous: hundreds of facts, of many kinds, from both seats.
    expect(facts).toBeGreaterThan(60);
    expect(kinds.size).toBeGreaterThan(6);
  }, 120_000);

  it('a seat-free caller (moverIsStudent undefined) keeps the student\'s step', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const facts = moveThoughtFacts({ studentRating: 400, register: 'live', soundPlies: new Set<number>(), unpricedCredit: 'refused', moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, poolDepth: false, plainThreatsSeen: false, story: false, theory: true, tense: 'now', fenBefore: fen, san: 'Nf3', moverIsStudent: undefined, prev: NO_PREV_CAPTURE, line: null, history: [], theirLast: null, phrases: null, reads: null, costCp: null });
    expect(facts.length).toBeGreaterThan(0);
    for (const f of facts) expect(f.step).toBe('yours');
  });

  it('two groups read the seat — the move and the grade — and no others', () => {
    expect(stepOf('move-job', 'student')).toBe('yours');
    expect(stepOf('move-job', 'opponent')).toBe('theirs');
    // THE GRADE OF THEIR MOVE IS A VERDICT, the grade of yours is the lesson
    // (Danya bench, game 1, 2026-12-03 — the five notes Review opened with
    // the cost; the reason is on `GROUP_STEP.grade`).
    expect(stepOf('quality', 'student')).toBe('yours');
    expect(stepOf('quality', 'opponent')).toBe('verdict');
    const SEAT_AWARE = new Set(['move', 'grade']);
    for (const g of Object.keys(GROUP_STEP) as Array<keyof typeof GROUP_STEP>) {
      if (SEAT_AWARE.has(g)) continue;
      expect(GROUP_STEP[g]('student'), g).toBe(GROUP_STEP[g]('opponent'));
    }
  });

  it('every catalog row names a function its file really exports', async () => {
    for (const name of Object.keys(COMPUTER_CATALOG) as ComputerName[]) {
      const mod = (await import(/* @vite-ignore */ `../${COMPUTER_CATALOG[name].file.replace(/\.ts$/, '')}`)) as Record<string, unknown>;
      expect(typeof mod[name], `${name} in ${COMPUTER_CATALOG[name].file}`).toBe('function');
    }
  });
});

// COVERAGE IS TOTAL (WO-STORY-MATRIX-01 P1-10, stakes.md §5.2 rule 2): every
// fact answers its stakes — a gap, or its group's named reason for none. A
// bare null made stakes a switch in Build 4 (staked beat unstaked whatever the
// weights); the type forbids it now, and the reasons follow the design's table.
describe('every fact answers its stakes', async () => {
  const { FACT_GROUP, stakesOf } = await import('./coachFact');
  const { isStaked } = await import('./factStakes');
  it('a fact with no gap carries its group\'s reason', () => {
    const want: Record<string, string> = { name: 'identity', habit: 'closes', verdict: 'state', grade: 'state' };
    for (const [kind, group] of Object.entries(FACT_GROUP)) {
      const s = stakesOf(kind as keyof typeof FACT_GROUP, null);
      expect(isStaked(s), kind).toBe(false);
      expect('none' in s ? s.none : null, kind).toBe(want[group] ?? 'unmeasured');
    }
  });
  it('a measured gap, or a reason already recorded, is kept as it is', () => {
    expect(stakesOf('move-job', { points: 3, plies: 1 })).toEqual({ points: 3, plies: 1 });
    expect(stakesOf('move-job', { none: 'state' })).toEqual({ none: 'state' });
  });
});
