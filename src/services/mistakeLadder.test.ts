import { describe, expect, it, vi } from 'vitest';

vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));

import { learnMistakeTurn, type LearnMistakeInput, type TurnRead } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
const GREY = { tagState: 'grey' as const, tagSeenThisGame: false };
import { cueUnasked, mistakeKind, namesAnswer, nextRung, rungOf, whereToLook } from './mistakeLadder';

const read = (evaluation: number, lines: string[][]): TurnRead => ({
  isMate: false, mateIn: null, evaluation, topLines: lines.map((moves) => ({ evaluation, mate: null, moves })),
});

// THE WORKED EXAMPLE (MISTAKE-LADDER.md, video 3's game, student Black):
// White's Ng5 joins the queen on b1 against h7; the student answers …Re4?,
// …g6 shuts the diagonal. Engine depth 18: …g6 +5.56, …Re4 +1.54.
const BEFORE_NG5 = 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23';
const AFTER_NG5 = 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23';
const re4 = (over: Partial<LearnMistakeInput> = {}): LearnMistakeInput => ({
  seat: 'you', fenBefore: AFTER_NG5, playedSan: 'Re4', moverColor: 'black',
  before: read(-556, [['g7g6', 'e1e8', 'a8e8'], ['c3e1'], ['e8e1']]),
  after: read(-136, [['g5e4', 'd5e4', 'b1e4']]),
  costCp: 402, bestSan: 'g6', priorMove: { fenBefore: BEFORE_NG5, san: 'Ng5' },
  theirReplySan: null, studentReplySan: null, holdOf: () => undefined, memory: NEW_GAME_MEMORY, ply: 46,
  seatLed: false, habitNeed: {}, ...over,
});

describe('the mistake ladder', () => {
  it('rung 3 on the worked example traces the b1–h7 diagonal and never names …g6', () => {
    const cue = whereToLook(AFTER_NG5, 'g6', ['g7g6']);
    expect(cue?.text).toMatch(/their queen on b1 to h7/);
    expect(cue?.text).toMatch(/pawn/);
    expect(namesAnswer(cue?.text ?? '', 'g6', AFTER_NG5)).toBe(false);
  });

  it('the correction turn says their move, what yours allowed, its kind and the habit — never the answer', () => {
    const out = learnMistakeTurn(re4());
    expect(out.ladder).not.toBeNull();
    const l = out.ladder!;
    expect(rungOf(l, 0)?.text).toMatch(/Ng5|knight/i);
    expect(out.text).not.toMatch(/\bg6\b/);
    expect(rungOf(l, 6)?.text).toBeTruthy();
    // Rung 1's contrast is the played move's own mechanism (the rook put where
    // the knight hits it), not the better move's job — the flight square is
    // the job only when the cause is about the king (comb fix 1). So rung 2
    // stays, and only the answer names …g6.
    expect(out.text).not.toMatch(/flight/);
    const r2 = nextRung(l, 1); const r3 = nextRung(l, 2); const r5 = nextRung(l, 3);
    expect(r2?.rung).toBe(2); expect(namesAnswer(r2!.text, 'g6', AFTER_NG5)).toBe(false);
    expect(r3?.rung).toBe(3); expect(r5?.rung).toBe(5);
    expect(namesAnswer(r3!.text, 'g6', AFTER_NG5)).toBe(false);
    expect(r5!.text).toMatch(/g6/);
  });

  it('names the kind of mistake from the board', () => {
    // A move the engine weighed and whose line fails deeper is a miscalculation.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: ['g5e4'], candidateUci: ['g7g6', 'e8e4'], causeKind: 'allowed-capture' })).toBe('miscalculated');
    // Played straight into the capture: hope chess.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: ['g5e4'], candidateUci: ['g7g6'], causeKind: 'allowed-capture' })).toBe('didnt-check');
    // The same rook, the right idea, the wrong square.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'Re7', bestLineUci: ['e8e7'], replyLineUci: [], candidateUci: [], causeKind: 'positional' })).toBe('wrong-order');
    // A chance walked past with no reply punishment: a pattern not known.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'h6', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: [], candidateUci: [], causeKind: 'missed-win' })).toBe('didnt-know');
  });

  it('after two corrections of one kind in a row, the third says the cue unasked', () => {
    expect(cueUnasked(['didnt-check'], 'didnt-check', GREY)).toBe(false);
    expect(cueUnasked(['didnt-check', 'didnt-check'], 'didnt-check', GREY)).toBe(true);
    expect(cueUnasked(['didnt-check', 'didnt-know'], 'didnt-check', GREY)).toBe(false);
    expect(cueUnasked(['didnt-know', 'didnt-know'], 'didnt-check', GREY)).toBe(false);
  });
});
