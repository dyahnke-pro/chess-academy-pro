// FIX C STEP 5 (2026-12-17): the why says each thing once, the concept is named
// by its piece, and the ladder writes to and reads from the record
// (COACH-PERSONA §6b). Written failing on a7bc23fa.
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { db } from '../db/schema';
import { learnMistakeTurn, type LearnMistakeInput, type TurnRead } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
import { cueUnasked, ladderOutcome, nextRung } from './mistakeLadder';
import { correctionWhy } from './whyUnit';
import { CAUSE_CONCEPT, conceptAddsName } from './conceptNames';
import { ladderEvidenceArgs, recordLaneEvidence, getCapabilityProfile } from './capabilityEvidence';

const read = (evaluation: number, lines: string[][]): TurnRead => ({ isMate: false, mateIn: null, evaluation, topLines: lines.map((moves) => ({ evaluation, mate: null, moves })) });
const base = { theirReplySan: null, studentReplySan: null, holdOf: () => undefined, memory: NEW_GAME_MEMORY, seatLed: false, habitNeed: {} } as const;
const RE4: LearnMistakeInput = { ...base, seat: 'you', fenBefore: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', playedSan: 'Re4', moverColor: 'black',
  before: read(-556, [['g7g6', 'e1e8', 'a8e8'], ['c3e1']]), after: read(-136, [['g5e4', 'd5e4', 'b1e4']]), costCp: 402, bestSan: 'g6',
  priorMove: { fenBefore: 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23', san: 'Ng5' }, ply: 46 };
const SCANDI_FEN = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
const SCANDI: LearnMistakeInput = { ...base, seat: 'you', fenBefore: SCANDI_FEN, playedSan: 'Bg4', moverColor: 'black',
  before: read(-40, [['d5a5', 'd2d4', 'g8f6']]), after: read(900, [['c3d5', 'b8a6', 'f2f3']]), costCp: 900, bestSan: 'Qa5',
  priorMove: { fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', san: 'Nc3' }, ply: 6 };
const QG5: LearnMistakeInput = { ...base, seat: 'you', fenBefore: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', playedSan: 'd4', moverColor: 'white',
  before: read(900, [['f3g5', 'f8e7', 'g5f3']]), after: read(40, [['g5g6', 'f1d3']]), costCp: 860, bestSan: 'Nxg5',
  priorMove: { fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', san: 'Qg5' }, ply: 5 };

describe('the concept is said only when it adds a name', () => {
  it('a material concept restates its cause: kept on the unit, not said', () => {
    for (const c of [SCANDI, QG5]) {
      const t = learnMistakeTurn(c);
      const w = t.ladder!.why;
      expect(w.unit).not.toBeNull();
      expect(w.unit!.concept).toMatch(/^board:(hanging|free|winning)-queen$/);
      expect(t.text).not.toMatch(/: a (free|hanging) queen/);
    }
  });
  it('a name the cause does not say is still said (losing the exchange)', () => {
    expect(learnMistakeTurn(RE4).text).toContain('losing the exchange');
    expect(conceptAddsName('board:bishop-pair', 'Your move gave up your knight')).toBe(true);
    expect(conceptAddsName('board:free-queen', 'Your move wins their queen')).toBe(false);
  });
});

describe('rung 2 adds or is skipped', () => {
  it('Re4: the contrast said the flight square, so the Hint goes on past rung 2', () => {
    const l = learnMistakeTurn(RE4).ladder!;
    expect(l.rungs.find((r) => r.rung === 1)!.text).toMatch(/flight square/);
    expect(l.rungs.some((r) => r.rung === 2)).toBe(false);
    expect(nextRung(l, 1)?.rung).not.toBe(2);
    expect(l.slots.betterJob.empty).toBe('said-with-cause');
  });
  it('a contrast that is not the better move\'s job keeps rung 2', () => {
    const l = learnMistakeTurn(SCANDI).ladder!;
    expect(l.rungs.some((r) => r.rung === 2)).toBe(true);
  });
});

describe('a cause another computer proved is named by its piece', () => {
  it('no material cause names "a free piece": the kind carries a mark, the piece comes off the line', () => {
    expect(CAUSE_CONCEPT['left-hanging']).toBe('material:loss');
    expect(CAUSE_CONCEPT['allowed-capture']).toBe('material:loss');
    expect(CAUSE_CONCEPT['missed-win']).toBe('material:gain');
    expect(Object.values(CAUSE_CONCEPT)).not.toContain('motif:free-piece');
  });
  it('Bg4: the computed cause (no reply line) names the hanging queen off its own line', () => {
    const fenAfter = 'rn2kbnr/ppp1pppp/8/3q4/6b1/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4';
    const r = correctionWhy({ fenBefore: SCANDI_FEN, playedSan: 'Bg4', bestSan: 'Qa5', replyLineUci: [], bestLineUci: ['d5a5'], namedSquares: [],
      computedCause: { text: 'Your move left your queen on d5 hanging.', stakesCp: 900, concept: CAUSE_CONCEPT['left-hanging'], line: { fen: fenAfter, uci: ['c3d5'] } } });
    expect(r.unit?.concept).toBe('board:hanging-queen');
  });
});

describe('the ladder writes to the record (§6b)', () => {
  beforeEach(async () => { db.close(); await db.delete(); await db.open(); });
  it('found unaided = held; found after Hint, the cue or Try again = prompted; Show me or a second miss = a miss', () => {
    expect(ladderOutcome('found', 1, false)).toEqual({ outcome: 'held', prompted: false });
    expect(ladderOutcome('found', 2, false)).toEqual({ outcome: 'held', prompted: true });
    expect(ladderOutcome('found', 3, false)).toEqual({ outcome: 'held', prompted: true });
    expect(ladderOutcome('found', 1, true)).toEqual({ outcome: 'held', prompted: true });
    expect(ladderOutcome('shown', 5, false)).toEqual({ outcome: 'broken', prompted: false });
    expect(ladderOutcome('second-miss', 1, false)).toEqual({ outcome: 'broken', prompted: false });
  });
  it('the ladder carries its concept, and a miss row carries the KIND of mistake', async () => {
    const l = learnMistakeTurn(SCANDI).ladder!;
    expect(l.tag).not.toBeNull();
    const args = ladderEvidenceArgs({ tag: l.tag, fenBefore: SCANDI_FEN, playedSan: 'Bg4', studentSeat: 'black', outcome: 'broken', prompted: false, mistakeKind: l.kind, sourceGameId: 'g1' })!;
    expect(await recordLaneEvidence(args)).toBe(true);
    const rows = await db.capabilityEvidence.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tag: l.tag, outcome: 'broken', prompted: false, mistakeKind: l.kind, origin: 'learn' });
  });
  it('a prompted find counts neither way', async () => {
    const tag = learnMistakeTurn(SCANDI).ladder!.tag!;
    for (const g of ['g1', 'g2', 'g3']) await recordLaneEvidence(ladderEvidenceArgs({ tag, fenBefore: SCANDI_FEN, playedSan: 'Qa5', studentSeat: 'black', outcome: 'held', prompted: true, mistakeKind: 'didnt-check', sourceGameId: g })!);
    const e = (await getCapabilityProfile()).get(tag);
    expect(e?.hold?.posed ?? 0).toBe(0);
  });
});

describe('the ladder reads the record (§6b)', () => {
  it('a red concept gets the cue unasked on its first miss of a game, not again', () => {
    expect(cueUnasked([], 'didnt-check', { tagState: 'red', tagSeenThisGame: false })).toBe(true);
    expect(cueUnasked(['didnt-check'], 'didnt-check', { tagState: 'red', tagSeenThisGame: true })).toBe(false);
    expect(cueUnasked([], 'didnt-check', { tagState: 'short', tagSeenThisGame: false })).toBe(false);
    expect(cueUnasked([], 'didnt-check', { tagState: 'grey', tagSeenThisGame: false })).toBe(false);
  });
});
