import { describe, it, expect, vi } from 'vitest';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { NO_PROOF } from './proof';
import { LANE_PHASE, laneOutOfPhase, LEARN_MOMENT_LOCK } from './learnTurnDoor';
import { decideTurn } from '../test/learnDoorFixtures';
// The door's mechanics, over every lane: which lanes speak in Learn is
// the slot rules' own table (turnSlots.lanes.test.ts).
vi.mock('./turnSlots', async (orig) => ({ ...(await orig<typeof import('./turnSlots')>()), laneMaySpeak: () => true }));


// David's Smith-Morra, after 34.Kf3 (2026-10-19): a knight-and-rook ending.
const ENDING = '5r2/pp4k1/3p1R2/2nN2P1/4P3/5K2/8/8 b - - 0 34';
const MIDDLEGAME = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

describe('the ending is narrated as an ending (David 2026-10-19: endgame narrations not targeted)', () => {
  it('opening, castling and king-attack lanes are held in an ending, with the reason', () => {
    const d = decideTurn([
      { lane: 'kingSafety', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your king is still in the centre and castling is ready.', fen: ENDING },
      { lane: 'openingIdea', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Master games from here go for the c5 break.', fen: ENDING },
      { lane: 'pawnEnding', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your g-pawn is two squares from queening and their king cannot catch it.', fen: ENDING, squares: ['g5', 'g7'] },
    ]);
    expect(d.spoke).toEqual(['pawnEnding']);
    expect(d.held).toEqual(expect.arrayContaining(['kingSafety', 'openingIdea']));
  });

  it('the same lanes still speak before the ending', () => {
    expect(laneOutOfPhase('kingSafety', MIDDLEGAME)).toBe(false);
    expect(laneOutOfPhase('kingSafety', ENDING)).toBe(true);
  });

  it('danger, the verdict and the move\'s own reason are never phase-held', () => {
    for (const l of ['threat', 'dangerLevels', 'threatAnswer', 'mistake', 'drawback', 'moveIntent', 'movePoint', 'tactic', 'planArc'] as const) {
      expect(LANE_PHASE[l]).toBe('any');
    }
  });
});

describe('a tactic alert is heard (David 2026-10-19: "i also never heard a tactic alert")', () => {
  const FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  it('a staked tactic speaks on a verdict turn; the same tactic unstaked was held', async () => {
    const { costStakes, mateStakes } = await import('./factStakes');
    const verdict = { lane: 'mistake' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Nf6 was a mistake — it cost a point and a half.', fen: FEN, stakes: costStakes(150) ?? undefined };
    const tactic = { lane: 'tactic' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'There is a forced mate here.', fen: FEN, squares: ['f7'] };
    expect(decideTurn([verdict, tactic]).spoke).not.toContain('tactic');
    expect(decideTurn([verdict, { ...tactic, stakes: mateStakes('you', 1, true) }]).spoke).toContain('tactic');
  });

  it('the page marks the alert said only after the door spoke it, and stakes it', async () => {
    const { readFileSync } = await import('node:fs');
    const code = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    expect(code).toMatch(/spoke\.includes\('tactic'\)\) markTacticSaid\?\.\(\)/);
    expect(code).toMatch(/lane: 'tactic' as const, [^\n]*stakes: tacticStakes/);
    // The say-once memory is written only inside the deferred mark.
    const writes = code.match(/lastTacticKey = /g) ?? [];
    expect(writes.length).toBe(1);
    expect(code).toMatch(/markTacticSaid = \(\) => \{\s*learnMemRef\.current\.lastTacticKey = saidKey/);
    // A mate already said is not said again while it runs (2026-11-14).
    expect(code).toMatch(/mateRunContinues\(learnMemRef\.current\.lastTacticKey, tacticKey\)/);
  });
});

describe('a mate turn stays on the mate across both waves (replay 2026-10-19, 48.d6)', () => {
  const FEN = '8/8/3P1k2/6R1/p7/1P6/5K2/8 b - - 0 48';
  it('the late wave holds a plan when the instant wave spoke a forced mate', async () => {
    const { mateStakes } = await import('./factStakes');
    const instant = decideTurn([{ lane: 'tactic', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "There's a forced mate here — mate in 2.", fen: FEN, squares: ['d8'], stakes: mateStakes('you', 3, true) }]);
    expect(instant.lead?.mateTurn).toBe(true);
    const plan = { lane: 'planArc' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "The plan changes here — now it's to get your passed pawn on d6 promoting.", fen: FEN, squares: ['d6', 'd8'] };
    const late = decideTurn([plan], instant.pkg.spoken, undefined, instant.lead);
    expect(late.spoke).not.toContain('planArc');
    expect(decideTurn([plan], '', undefined, { lane: 'tactic', squares: ['d8'] }).spoke).toContain('planArc');
  });
});

describe('a costly move is a verdict turn in every wave (replay 2026-10-19, 8.Bxf7+)', () => {
  const FEN = 'r1bq2nr/pp2pkbp/2np2p1/8/4P3/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 9';
  it('a plan waits when the move cost three points, whichever lane gave the grade', () => {
    const plan = { lane: 'planArc' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'So the plan: put a rook on the open c-file.', fen: FEN, squares: ['a1', 'c1'] };
    // BOTH STATES OF THE MOMENT LOCK, as `learnMoment.test.ts` holds them: the
    // hold IS the moment rule (`speaksOnMoment`), and David switched that off
    // on 2026-12-02 ("remove the lock on narrations so we know it works"). The
    // commit that flipped it updated three test files and missed this one, so
    // these two assertions failed for a rule that is deliberately not running.
    const planOn = (slipCp: number | null): readonly string[] => decideTurn([plan], '', undefined, null, null, false, { kind: 'late', ply: 15, slipCp, priceSettled: true, price: null, midExchange: null, decision: null }).spoke;
    // The costly turn holds it either way — that is the VERDICT-turn hold,
    // not the moment rule.
    expect(planOn(300)).not.toContain('planArc');
    // A calm move says no plan of the student's own (David 2026-11-18: Learn
    // speaks on an error, a real decision, their new plan or a phase change)
    // — and THAT one is the moment rule, so it holds only while the lock is on.
    if (LEARN_MOMENT_LOCK) expect(planOn(null)).not.toContain('planArc');
    else expect(planOn(null)).toContain('planArc');
  });
});

describe('a warning that costs nothing yet waits behind a costly move (OS-1 replay 2026-10-19, 22.Rxa5)', () => {
  // The blunder turn spoke "No rush yet — …" for twenty seconds and the
  // verdict queued behind it was never heard.
  const notYet = { lane: 'threat' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'No rush yet — keep an eye on the long diagonal.', fen: MIDDLEGAME, squares: ['a1', 'h8'] };
  it('is held on a verdict turn and said on a calm one', () => {
    // The moment rule again (see above): held only while the lock is on.
    const threatOn = (slipCp: number | null): readonly string[] => decideTurn([notYet], '', undefined, null, null, false, { kind: 'instant', ply: 43, slipCp, priceSettled: true, price: null, midExchange: null, decision: null }).spoke;
    // The verdict turn holds it either way; the calm turn is the moment rule.
    expect(threatOn(450)).not.toContain('threat');
    // …and on a calm move too: their threat is said at the miss, never before
    // the move (David 2026-11-18).
    if (LEARN_MOMENT_LOCK) expect(threatOn(null)).not.toContain('threat');
    else expect(threatOn(null)).toContain('threat');
  });
  it('a danger that costs something now still speaks on the verdict turn', () => {
    const now = { ...notYet, text: 'Watch out — your rook is attacked.', stakes: { points: 5, plies: 1 } };
    expect(decideTurn([now], '', undefined, null, null, false, { kind: 'instant', ply: 43, slipCp: 450, priceSettled: true, price: null, midExchange: null, decision: null }).spoke).toContain('threat');
  });
});

describe('a trade in progress is a now turn (Learn walk 2026-10-19, 12…Nxb3 / 13…Bxg3)', () => {
  const plan = { lane: 'planArc' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'So the plan: break open with the pawn push that is ready now.', fen: MIDDLEGAME, squares: ['d4', 'd5'] };
  const tactic = { lane: 'tactic' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'There is a tactic on f7 for you.', fen: MIDDLEGAME, squares: ['f7'], stakes: { points: 3, plies: 1 } };
  it('a tactic still speaks while the recapture is owed; a plan waits', () => {
    // A calm or reinforced move says no plan at all now (the moment rule); the
    // trade's own hold is left for the correction turn, where a tactic worth
    // more than the slip still speaks mid-trade.
    const c = decideTurn([plan, tactic], '', undefined, null, null, false, { kind: 'instant', ply: 23, slipCp: 120, priceSettled: true, price: null, midExchange: 'b3', decision: null });
    expect(c.spoke).toContain('tactic');
    expect(c.spoke).not.toContain('planArc');
  });
  it('a costly-move hold is reported as a verdict turn, never as a mate turn', async () => {
    const { onLearnTurn } = await import('./coachDecisionEvents');
    const rows: Array<{ heldWhy?: Record<string, string> }> = [];
    const off = onLearnTurn((r) => rows.push(r as { heldWhy?: Record<string, string> }));
    try {
      decideTurn([plan], '', undefined, null, null, false, { kind: 'late', ply: 15, slipCp: 300, priceSettled: true, price: null, midExchange: null, decision: null });
      // FIX A: a plan is no slot of a correction, so it is held as not-in-slot
      // (it was held by the verdict rule when every fact could speak there).
      expect(rows.at(-1)?.heldWhy?.planArc).toBe('not-in-slot');
    } finally { off(); }
  });
});

describe('the student\'s own move keeps its reason on a shared claim (V6, 2026-10-20)', () => {
  const FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  it('a board read of the same squares does not subsume what the move did', () => {
    const own = { lane: 'movePoint' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your knight on f3 now hits e5, the pawn their knight on c6 guards.', fen: FEN, squares: ['f3', 'e5', 'c6'] };
    const read = { lane: 'countMethod' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Count before you take on e5: one attacker, one defender.', fen: FEN, squares: ['f3', 'e5', 'c6'] };
    // FIX C: a decision's why is the why unit's; the shared-claim rule is read
    // on an open turn (no moment).
    const d = decideTurn([own, read], '', undefined, null, null, false, null);
    expect(d.spoke).toContain('movePoint');
  });
});
