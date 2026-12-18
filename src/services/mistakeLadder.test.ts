import { describe, expect, it, vi } from 'vitest';

vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));

import { learnMistakeTurn, type LearnMistakeInput, type TurnRead } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
const GREY = { tagState: 'grey' as const, tagSeenThisGame: false };
import { betterMoveFallback, chanceSlipped, cueUnasked, mistakeKind, namesAnswer, nextRung, rungOf, whereToLook } from './mistakeLadder';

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
  seatLed: false, habitNeed: {}, bar: { rating: 1200, conversion: 'grey' }, ...over,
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
    // A move the engine weighed, at a small cost, whose line fails deeper is a miscalculation.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: [], candidateUci: ['g7g6', 'e8e4'], causeKind: 'positional', costCp: 80 })).toBe('miscalculated');
    // A candidate that hangs the rook at once is a check skipped, never a
    // miscalculation (comb 12): the reply takes it and the count stays down.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: ['g5e4'], candidateUci: ['g7g6', 'e8e4'], causeKind: 'allowed-capture', costCp: 500 })).toBe('didnt-check');
    // Played straight into the capture: hope chess.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: ['g5e4'], candidateUci: ['g7g6'], causeKind: 'allowed-capture', costCp: 500 })).toBe('didnt-check');
    // The same rook, the right idea, the wrong square.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'Re4', bestSan: 'Re7', bestLineUci: ['e8e7'], replyLineUci: [], candidateUci: [], causeKind: 'positional', costCp: 80 })).toBe('wrong-order');
    // A chance walked past with no reply punishment: a pattern not known.
    expect(mistakeKind({ fenBefore: AFTER_NG5, playedSan: 'h6', bestSan: 'g6', bestLineUci: ['g7g6'], replyLineUci: [], candidateUci: [], causeKind: 'missed-win', costCp: 150 })).toBe('didnt-know');
  });

  it('a knight dropped en prise is a check skipped, even when the same knight had a better square (comb 12)', () => {
    // 1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 e5: the knight on d4 must move; the
    // engine's best is Nb5 (depth 16, +0.49). 5.Ne6?? drops it to …dxe6
    // (depth 16: …dxe6 Qxd8+ Kxd8, −4.75). Before the fix this was "right
    // idea, wrong square" with the wrong-order habit.
    const FEN = 'r1bqkbnr/pp1p1ppp/2n5/4p3/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 0 5';
    const kind = mistakeKind({ fenBefore: FEN, playedSan: 'Ne6', bestSan: 'Nb5', bestLineUci: ['d4b5', 'd7d6', 'b1a3', 'g8f6'],
      replyLineUci: ['d7e6', 'd1d8', 'e8d8', 'c1e3', 'f7f5', 'f1b5', 'f5f4', 'e3d2'], candidateUci: ['d4b5', 'd4b3', 'd4c6', 'd4f3'], causeKind: 'positional', costCp: 524 });
    expect(kind).toBe('didnt-check');
    // Negative control: the same knight to a safe wrong square is still the
    // right idea on the wrong square.
    expect(mistakeKind({ fenBefore: FEN, playedSan: 'Nf5', bestSan: 'Nb5', bestLineUci: ['d4b5', 'd7d6'], replyLineUci: ['d7d5'], candidateUci: ['d4b5'], causeKind: 'positional', costCp: 60 })).toBe('wrong-order');
  });

  it('after two corrections of one kind in a row, the third says the cue unasked', () => {
    expect(cueUnasked(['didnt-check'], 'didnt-check', GREY)).toBe(false);
    expect(cueUnasked(['didnt-check', 'didnt-check'], 'didnt-check', GREY)).toBe(true);
    expect(cueUnasked(['didnt-check', 'didnt-know'], 'didnt-check', GREY)).toBe(false);
    expect(cueUnasked(['didnt-know', 'didnt-know'], 'didnt-check', GREY)).toBe(false);
  });

  it('a chance slipped is read on the settled count: a trade wins nothing, a won piece is named (comb 13)', () => {
    // 1.d4 Nf6 2.Bg5 g6: Bxf6 exf6 is a trade (depth 14, −0.03) — never "a knight to win".
    const TRADE = 'rnbqkb1r/pppppp1p/5np1/6B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq - 0 3';
    const trade = chanceSlipped(TRADE, ['g5f6', 'e7f6', 'e2e3', 'f8g7', 'h2h4', 'f6f5', 'h4h5', 'e8g8', 'g1h3', 'c7c6']);
    expect(trade ?? '').not.toMatch(/knight|bishop/);
    // 5.Ne6?? in the Sicilian: …dxe6 Qxd8+ Kxd8 nets the knight (queens trade).
    const HUNG = 'r1bqkbnr/pp1p1ppp/2n1N3/4p3/4P3/8/PPP2PPP/RNBQKB1R b KQkq - 1 5';
    expect(chanceSlipped(HUNG, ['d7e6', 'd1d8', 'e8d8', 'c1e3', 'f7f5', 'f1b5', 'f5f4', 'e3d2', 'c8d7', 'b5c6'])).toMatch(/a knight to win/);
  });

  it('rung 2 never calls a capture or a check calm (comb 14)', () => {
    // 1.e4 d5 2.Nc3 d4: the knight on c3 is attacked. 3.Nd5 is quiet; on the
    // board after 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4, Nxe5 is a capture and Bxf7+ a check.
    const QUIET = 'rnbqkbnr/ppp1pppp/8/8/3pP3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3';
    expect(betterMoveFallback('their-threat', QUIET, 'Nd5')).toMatch(/calm move/);
    const SHOT = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    expect(betterMoveFallback('their-threat', SHOT, 'Nxe5')).not.toMatch(/calm/);
    expect(betterMoveFallback('their-threat', SHOT, 'Bxf7+')).not.toMatch(/calm/);
  });
});

