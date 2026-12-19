// FIX C — THE WHY UNIT ON REAL BOARDS (PLAN-WHY-DECIDER.md "THE WHY — WE DO
// NOT MESS IT UP"). Two good decisions with a tempting alternative, read by
// Stockfish 16 (MultiPV 6, depth 16, saved here: no engine at test time). The
// right why was written by hand first; the unit must match its cause and
// contrast. WHY_PRINT=1 writes every turn's lines, before and after, with the
// engine line under each why (audit-reports/persona-why-print.txt).
import { describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { learnMistakeTurns, learnMistakeTurn, turnDecisionWhy, type TurnRead, type LearnMistakeInput } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
import { decisionWhy, whyUnitState } from './whyUnit';

const whyWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { onLearnTurn, type LearnTurnRow, type WhyUnitState } from './coachDecisionEvents';
import { decideTurn, type LaneFixture } from '../test/learnDoorFixtures';

/** White's view, as the app's reads carry it. */
const lines = (rows: string, sideToMove: 'w' | 'b'): TurnRead => {
  const ls = rows.trim().split('\n').map((r) => { const [v, ...m] = r.trim().split(' '); return { evaluation: (sideToMove === 'w' ? 1 : -1) * Number(v), mate: null, moves: m }; });
  return { isMate: false, mateIn: null, evaluation: ls[0].evaluation, topLines: ls };
};
// Stockfish's own numbers (side to move's view).
const QG5 = { fen: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', played: 'Nxg5', read: lines(`741 f3g5 f7f6 b1c3 f6g5 c3d5 e8d8 d2d4 c7c6
217 d2d4 g5g6 d4e5 b8c6 b1c3 f8b4 f1d3 b4c3
201 b1c3 g5e7 c3d5 e7d8 f3e5 d7d6 e5f3 g8f6`, 'w') };
const TWO_KNIGHTS = { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', played: 'd5', read: lines(`23 d7d5 e4d5 b7b5 c4b5 d8d5 b1c3 d5g2 d1f3
-118 f8c5 c4f7 e8e7 f7c4 h8f8 e1g1 d7d6 c2c3
-119 f6e4 c4f7 e8e7 d2d4 h7h6 g5e4 e7f7 d4d5
-171 d8e7 c4f7 e8d8 f7b3 d8e8 d2d3 c6d4 e1g1
-263 c6a5 c4f7 e8e7 d2d4 d7d6 d4d5 c7c6 b1c3
-282 b7b5 c4f7 e8e7 f7b3 d7d5 b1c3 h7h6 c3d5`, 'b') };

const turns = (b: typeof QG5, decision: boolean) => learnMistakeTurns({
  pending: null, pendingOnBoard: false,
  yours: { fenBefore: b.fen, playedSan: b.played, moverColor: b.fen.split(' ')[1] === 'w' ? 'white' : 'black', before: b.read, after: b.read, costCp: 0, bestSan: b.played, priorMove: null, theirReplySan: null, ply: 6 },
  fenAfterReply: b.fen, student: b.fen.split(' ')[1] as 'w' | 'b', holdOf: () => undefined, memory: null, focusOwnsMove: false, habitNeed: {}, rating: 1200,
  decisionWhy: turnDecisionWhy({ decision, focusOwnsMove: false, fenBefore: b.fen, playedSan: b.played, before: b.read, bar: { rating: 1200, conversion: 'grey' }, prior: null }),
});
const QUIET_FEN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
/** Two king steps the same distance from the centre: nothing differs. */
const NO_DIFF_FEN = '8/8/4k3/8/8/4K3/8/8 w - - 0 1';
const NO_DIFF = lines(`0 e3d3 e6d6
0 e3f3 e6f6`, 'w');
const QUIET = lines(`26 e1g1 g8f6 f1e1 f6g4 d2d4 e5d4 c1g5 f7f6
17 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 h2h3 a7a5
15 b1c3 g8f6 d2d3 h7h6 e1g1 e8g8 h2h3 a7a6`, 'w');

describe('the decision\'s why unit, on two real boards', () => {
  it('Nxg5 takes the queen the student could have walked past: the contrast is the move a 1200 weighs', () => {
    const t = turns(QG5, true);
    const u = t.decisionWhy!.unit!;
    // Hand why: the queen on g5 stands free; the natural developing move lets it go.
    expect(u.cause).toMatchObject({ kind: 'material', direction: 'gain', piece: 'q', square: 'g5' });
    // Named by what was there to win (was 'motif:free-piece', "a free piece").
    expect(u.concept).toBe('board:free-queen');
    expect(t.yours).not.toContain('a free queen');   // the concept restates the cause: kept on the unit, not said
    expect(u.contrast.role).toBe('human');
    expect(u.contrast.san).not.toBe('Nxg5');
    expect(u.proof.sans).toEqual(['Nxg5']);
    expect(t.yours).toContain(u.contrast.san);
    expect(whyWords(t.yours!)).toBeLessThanOrEqual(30);
  });
  it('…d5 against the Fried Liver: the natural developing move lets their bishop take on f7 with check', () => {
    const t = turns(TWO_KNIGHTS, true);
    const u = t.decisionWhy!.unit!;
    // Hand why: any quiet move lets Bxf7+ and the king walks, losing castling.
    expect(u.cause).toMatchObject({ kind: 'king', direction: 'loss', square: 'f7', capture: true });
    expect(u.concept).toBe('board:king-safety');
    expect(u.contrast.role).toBe('human');
    expect(u.proof.sans).toEqual([u.contrast.san, 'Bxf7+', 'Ke7']);
    expect(t.yours).toMatch(/take on f7 with check/);
    expect(whyWords(t.yours!)).toBeLessThanOrEqual(30);
  });
  it('not a decision: no why unit is built', () => {
    expect(turns(QG5, false).decisionWhy).toBeNull();
  });
  // Found here: the best move at cost 0 was "corrected" (the ladder read the
  // chance off the best line itself). A move that is not a mistake has no ladder.
  it('the best move played is never corrected', () => {
    const t = turns(QG5, false);
    expect(t.ladder).toBeNull();
    expect(t.yours ?? '').not.toMatch(/let a chance slip/);
  });
  // THE WIRING SWEEP (2026-12-18): this board was 'no-cause' — no material, no
  // mate, so nothing said why castling beats the natural c3 / Nc3. The king
  // shelter computer (`kingSafetyRead`, via `whyCauses`) now proves it.
  it('a quiet opening board: castling gets the king out of the centre, the move a 1200 weighs leaves it there', () => {
    const r = decisionWhy({ fenBefore: QUIET_FEN, playedSan: 'O-O', lines: QUIET.topLines!, bar: { rating: 1200, conversion: 'grey' }, prior: null });
    const u = r.unit!;
    expect(u.cause.board?.reader).toBe('king-shelter');
    expect(u.concept).toBe('board:king-in-centre');
    expect(u.proof.sans).toEqual(['O-O']);
    expect(u.contrast.role).toBe('human');
    const text = (r as { text: string }).text;
    expect(text).toMatch(/^Your move gets your king out of the centre/);
    expect(text).toContain(`${u.contrast.san} would leave your king on e1 less sheltered`);
    expect(text).not.toMatch(/\d{2,}/);
  });
  it('a board with no difference between the two moves records its reason, never a number', () => {
    const r = decisionWhy({ fenBefore: NO_DIFF_FEN, playedSan: 'Kd3', lines: NO_DIFF.topLines!, bar: { rating: 1200, conversion: 'grey' }, prior: null });
    expect(r.unit).toBeNull();
    expect((r as { missing: string }).missing).toBe('no-cause');
  });
});

// FIX C (2026-12-17): A DECISION TURN WITH NO UNIT MUST NOT GO SILENT. The door
// held its own why lanes as 'why-unit' on every decision, so when the unit
// recorded a reason (here no-cause) nobody said the move's why. The door now
// holds them only when the unit was built, and the row records the unit.
describe('a decision whose why unit is missing still says its why', () => {
  const held: LaneFixture = { lane: 'heldMove', text: 'Your king gets off the e-file before their pieces arrive.', fen: QUIET_FEN, squares: [], namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, role: 'teach', ownMoveReason: true };
  const decide = (whyUnit: WhyUnitState | null) => {
    const rows: LearnTurnRow[] = [];
    const off = onLearnTurn((r) => rows.push(r));
    let spoke: string[] = [];
    try { spoke = decideTurn([held], '', undefined, null, null, false, { kind: 'late', ply: 7, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: 'clear-best', whyUnit }).spoke; } finally { off(); }
    return { spoke, row: rows.at(-1)! };
  };
  it('a board with no cause: no unit (no-cause), so the door\'s own why speaks and the row says why', () => {
    const r = turnDecisionWhy({ decision: true, focusOwnsMove: false, fenBefore: NO_DIFF_FEN, playedSan: 'Kd3', before: NO_DIFF, bar: { rating: 1200, conversion: 'grey' }, prior: null });
    expect(whyUnitState(r)).toBe('no-cause');
    const { spoke, row } = decide(whyUnitState(r));
    expect(spoke).toContain('heldMove');
    expect(row.whyUnit).toBe('no-cause');
    expect(row.slots?.why).toBe('filled:heldMove');
  });
  it('a built unit still owns the why: the door holds its own', () => {
    const { spoke, row } = decide('built');
    expect(spoke).not.toContain('heldMove');
    expect(row.heldWhy.heldMove).toBe('why-unit');
    expect(row.whyUnit).toBe('built');
  });
});

// THE PRINT — every turn's spoken lines before this fix (fix C step 2's print)
// and after it, the engine line under each why.
it('prints the whys for reading', () => {
  if (!process.env.WHY_PRINT) return;
  const out: string[] = ['# Fix C — the why unit, printed for reading (before → after, engine line under each why)', '',
    'BEFORE = fix C step 4 (a7bc23fa). AFTER = the concept is said only when it adds a name (a material concept restates its cause); rung 2 is skipped when the contrast already said the better move\'s job; a computed material cause is named by the piece its line shows.', ''];
  const read = (e: number, ls: string[][]): TurnRead => ({ isMate: false, mateIn: null, evaluation: e, topLines: ls.map((moves) => ({ evaluation: e, mate: null, moves })) });
  const base = { theirReplySan: null, studentReplySan: null, holdOf: () => undefined, memory: NEW_GAME_MEMORY, seatLed: false, habitNeed: {}, bar: { rating: 1200, conversion: 'grey' } } as const;
  const corr: Array<[string, LearnMistakeInput, string]> = [
    ['…Re4 (video 3)', { ...base, seat: 'you', fenBefore: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', playedSan: 'Re4', moverColor: 'black', before: read(-556, [['g7g6', 'e1e8', 'a8e8'], ['c3e1']]), after: read(-136, [['g5e4', 'd5e4', 'b1e4']]), costCp: 402, bestSan: 'g6', priorMove: { fenBefore: 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23', san: 'Ng5' }, ply: 46 },
      'Their knight move made a threat: their knight on g5 now hits your pawn on h7. Your move let their knight take your rook on e4: losing the exchange. The better move kept the material level. Blunder check before you let go of a piece: run CCT for them — what checks, captures and threats do they have once it lands?'],
    ['Scandinavian …Bg4??', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', playedSan: 'Bg4', moverColor: 'black', before: read(-40, [['d5a5', 'd2d4', 'g8f6']]), after: read(900, [['c3d5', 'b8a6', 'f2f3']]), costCp: 900, bestSan: 'Qa5', priorMove: { fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', san: 'Nc3' }, ply: 6 },
      'Their knight move made a threat: their knight on c3 now hits your queen on d5. Your move let their knight take your queen: a free piece. The better move kept your queen safe. Blunder check before you let go of a piece: run CCT for them — what checks, captures and threats do they have once it lands?'],
    ['…Qg5?? walked past (d4)', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', playedSan: 'd4', moverColor: 'white', before: read(900, [['f3g5', 'f8e7', 'g5f3']]), after: read(40, [['g5g6', 'f1d3']]), costCp: 860, bestSan: 'Nxg5', priorMove: { fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', san: 'Qg5' }, ply: 5 },
      'Your move let their queen get away: a free piece. The better move won their queen. The move you wanted was a forcing one. Start with checks, captures and threats before anything quiet.'],
    ['9.Bxf6 (approved reference)', { ...base, seat: 'you', fenBefore: 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9', playedSan: 'Bxf6', moverColor: 'white', before: read(30, [['g5c1', 'f6d7', 'c1b2', 'e7f6', 'f3f4', 'e8g8']]), after: read(-42, [['e7f6', 'c2c3', 'c6e7', 'd1d3', 'e8g8', 'b1d2']]), costCp: 72, bestSan: 'Bc1', priorMove: null, ply: 17 },
      'Your last dark-squared bishop held d4. Now nothing guards it — the better move kept the bishop. The habit that catches this: name two or three candidate moves before you pick one, then compare them.'],
  ];
  for (const [name, c, before] of corr) {
    const t = learnMistakeTurn(c);
    const w = t.ladder!.why;
    out.push(`## CORRECTION — ${name}`, `BEFORE: ${before}`, `AFTER:  ${t.text}`);
    if (w.unit) out.push(`  why: ${w.text}  [${whyWords(w.text)} words · concept ${w.unit.concept} · contrast ${w.unit.contrast.san}]`, `  engine line (proof, ${w.unit.proof.trust}): ${w.unit.proof.sans.join(' ')}`, `  rung 2: ${t.ladder!.rungs.find((r) => r.rung === 2)?.text ?? '(skipped — the contrast already said the better move\'s job)'}`);
    else out.push(`  why: none — ${w.missing}`);
    out.push('');
  }
  const QUIET_B = { fen: QUIET_FEN, played: 'O-O', read: QUIET };
  const decs: Array<[string, typeof QG5, string]> = [
    ['Nxg5 (Qg5 board)', QG5, 'Your move wins their queen: a free piece. Nc3 would let their queen get away.'],
    ['…d5 (Two Knights, Ng5)', TWO_KNIGHTS, 'Your move keeps your king able to castle: king safety. Bc5 would let their bishop take on f7 with check, and your king loses castling.'],
    ['O-O (quiet Italian)', QUIET_B, '(silent — the unit recorded no-cause and the door still held its own why as why-unit)'],
  ];
  for (const [name, b, before] of decs) {
    const now = turns(b, true);
    const w = now.decisionWhy!;
    out.push(`## DECISION — ${name}`, `BEFORE: ${before}`);
    if (w.unit) out.push(`AFTER:  ${now.yours}`, `  why: ${w.text}  [${whyWords(w.text)} words · concept ${w.unit.concept} · contrast ${w.unit.contrast.san} (humanMove @1200)]`, `  engine line (proof, ${w.unit.proof.trust}): ${w.unit.proof.sans.join(' ')}`);
    else {
      const held: LaneFixture = { lane: 'heldMove', text: 'Your king gets off the e-file before their pieces arrive.', fen: b.fen, squares: [], namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, role: 'teach', ownMoveReason: true };
      const rows: LearnTurnRow[] = [];
      const off = onLearnTurn((r) => rows.push(r));
      let said = '';
      try { said = decideTurn([held], '', undefined, null, null, false, { kind: 'late', ply: 7, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: 'clear-best', whyUnit: whyUnitState(w) }).pkg.spoken; } finally { off(); }
      out.push(`AFTER:  ${said || '(silent)'}   [the door's own why lane, e.g. heldMove; row whyUnit=${rows.at(-1)?.whyUnit}]`, `  why unit: none — ${w.missing}`);
    }
    out.push('');
  }
  writeFileSync('audit-reports/persona-why-print.txt', out.join('\n'));
});
