// REVIEW ONTO THE SAME WHY (PLAN-WHY-DECIDER.md fix A, the Review line). Every
// move Review covers opens with the why unit Learn builds — past tense, the
// better move named — and the deep dive follows; the unit's claims are said
// once. The boards are whyUnit.boards.test's: four corrections and three
// decisions, read by Stockfish and saved there (no engine at test time), plus a
// quiet book move that has no unit and whose Review is unchanged.
// WHY_PRINT=1 writes each board's Review text to audit-reports/persona-why-print.txt
// (appended under its own heading).
import { describe, expect, it, vi } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Chess } from 'chess.js';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { buildReviewSegmentsForTests, type ReviewMoveInput, type ReviewMoveSegment } from './coachFeatureService';
import { bookDepartureWhy } from './whyUnit';
import { theoryBookAt } from './openingSlip';

type Cls = ReviewMoveInput['classification'];
interface Board { name: string; fen: string; san: string; ply: number; cls: Cls; best: string[]; after: string[]; pre: number; post: number; cost: number; weighed?: Array<{ ev: number; moves: string[] }> }
const sp = (s: string): string[] => s.split(' ');
// White's view, as the record carries it.
const CORRECTIONS: Board[] = [
  { name: '…Re4 (video 3)', fen: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', san: 'Re4', ply: 46, cls: 'blunder', best: sp('g7g6 e1e8 a8e8'), after: sp('g5e4 d5e4 b1e4'), pre: -556, post: -136, cost: 402 },
  { name: 'Scandinavian …Bg4??', fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', san: 'Bg4', ply: 6, cls: 'blunder', best: sp('d5a5 d2d4 g8f6'), after: sp('c3d5 b8a6 f2f3'), pre: -40, post: 900, cost: 900 },
  { name: '…Qg5?? walked past (d4)', fen: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', san: 'd4', ply: 5, cls: 'blunder', best: sp('f3g5 f8e7 g5f3'), after: sp('g5g6 f1d3'), pre: 900, post: 40, cost: 860 },
  { name: '9.Bxf6 (approved reference)', fen: 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9', san: 'Bxf6', ply: 17, cls: 'mistake', best: sp('g5c1 f6d7 c1b2 e7f6 f3f4 e8g8'), after: sp('e7f6 c2c3 c6e7 d1d3 e8g8 b1d2'), pre: 30, post: -42, cost: 72 },
];
const fan = (rows: string, toMove: 'w' | 'b') => rows.trim().split('\n').map((r) => { const [v, ...m] = r.trim().split(' '); return { ev: (toMove === 'w' ? 1 : -1) * Number(v), moves: m }; });
const QG5 = fan(`741 f3g5 f7f6 b1c3 f6g5 c3d5 e8d8 d2d4 c7c6
217 d2d4 g5g6 d4e5 b8c6 b1c3 f8b4 f1d3 b4c3
201 b1c3 g5e7 c3d5 e7d8 f3e5 d7d6 e5f3 g8f6`, 'w');
const TWO_KNIGHTS = fan(`23 d7d5 e4d5 b7b5 c4b5 d8d5 b1c3 d5g2 d1f3
-118 f8c5 c4f7 e8e7 f7c4 h8f8 e1g1 d7d6 c2c3
-119 f6e4 c4f7 e8e7 d2d4 h7h6 g5e4 e7f7 d4d5
-171 d8e7 c4f7 e8d8 f7b3 d8e8 d2d3 c6d4 e1g1
-263 c6a5 c4f7 e8e7 d2d4 d7d6 d4d5 c7c6 b1c3
-282 b7b5 c4f7 e8e7 f7b3 d7d5 b1c3 h7h6 c3d5`, 'b');
const QUIET = fan(`26 e1g1 g8f6 f1e1 f6g4 d2d4 e5d4 c1g5 f7f6
17 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 h2h3 a7a5
15 b1c3 g8f6 d2d3 h7h6 e1g1 e8g8 h2h3 a7a6`, 'w');
const decisionBoard = (name: string, fen: string, san: string, ply: number, w: Array<{ ev: number; moves: string[] }>): Board =>
  ({ name, fen, san, ply, cls: 'good', best: w[0].moves, after: w[0].moves.slice(1), pre: w[0].ev, post: w[0].ev, cost: 0, weighed: w });
const DECISIONS: Board[] = [
  decisionBoard('Nxg5 (Qg5 board)', 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'Nxg5', 5, QG5),
  decisionBoard('…d5 (Two Knights, Ng5)', 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', 'd5', 8, TWO_KNIGHTS),
  decisionBoard('O-O (quiet Italian)', 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'O-O', 7, QUIET),
];
const BOOK: Board = { name: '1.e4 (book)', fen: new Chess().fen(), san: 'e4', ply: 1, cls: 'book', best: sp('e2e4 e7e5 g1f3'), after: sp('e7e5 g1f3'), pre: 30, post: 30, cost: 0 };

function review(b: Board): ReviewMoveSegment {
  const c = new Chess(b.fen);
  const m = c.move(b.san);
  const input: ReviewMoveInput = {
    ply: b.ply, san: b.san, fenBefore: b.fen, isCoachMove: false, classification: b.cls, evaluation: b.post, preMoveEval: b.pre,
    bestMove: b.best[0], fenAfter: c.fen(), pv: { afterBest: b.best.slice(1), afterPlayed: b.after, depth: 16 }, costCp: b.cost, bestMoveEval: b.pre,
    ...(b.weighed ? { weighed: { depth: 16, reads: b.weighed.map((r) => ({ moves: r.moves, evaluation: r.ev, mate: null })) } } : {}),
  };
  const seg = buildReviewSegmentsForTests([input], m.color === 'w' ? 'white' : 'black', null, true, 1200)[0];
  if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## REVIEW — ${b.name}  [whyUnit: ${seg.whyUnit ?? '—'}]\n${seg.narration ?? '(silent)'}\n\n`);
  return seg;
}
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;

describe('Review opens each correction with the why unit, naming the better move', { timeout: 30_000 }, () => {
  for (const b of CORRECTIONS) {
    it(b.name, () => {
      const seg = review(b);
      const n = seg.narration ?? '';
      const best = seg.bestMoveSan!;
      expect(seg.whyUnit).toBe('built');
      // The unit leads: the move, its grade, one cause, the better move named.
      // (A cause another computer proved is said in its own words, as Learn
      // says it: "Your last dark-squared bishop held d4.")
      const lead = `Your ${b.san} was ${b.cls === 'mistake' ? 'a mistake' : 'a blunder'}. `;
      expect(n.startsWith(`${lead}It `) || n.startsWith(`${lead}Your `)).toBe(true);
      // A contrast that is the played move's own mechanism ("You put your rook on a
      // square their knight hits.") comes before the better move is named.
      const unit = n.split(/(?<=\.)\s+/).slice(0, 4).join(' ');
      expect(unit).toContain(best);
      // Said once: the error computer's verdict and the line comparison, whose
      // claims the unit already says, step aside.
      expect(n).not.toMatch(/costing (?:one|two|three|five|a)/);
      expect(count(n, 'was the better move')).toBeLessThanOrEqual(1);
      expect(count(n, `${b.san} was ${b.cls === 'mistake' ? 'a mistake' : 'a blunder'}`)).toBe(1);
    });
  }
});

describe('the unit\'s claims are said once on its move', { timeout: 30_000 }, () => {
  it('Bg4: the try reader no longer says the queen taken on d5 again', () => {
    const n = review(CORRECTIONS[1]).narration ?? '';
    expect(n).not.toMatch(/Nxd5 takes your queen on d5\. …Qa5 moves it away first/);
    expect(n).not.toMatch(/Nxd5 wins your queen on d5 for them/);
  });
  it('d4: the queen getting away is said once', () => {
    expect(review(CORRECTIONS[2]).narration ?? '').not.toMatch(/gets away with …Qg6/);
  });
  it('Nxg5: the queen getting away after Nc3 is said once', () => {
    expect(review(DECISIONS[0]).narration ?? '').not.toMatch(/gets away with …Qe7/);
  });
});

describe('Review opens each decision with the why unit, when the board refutes the tempting move', { timeout: 30_000 }, () => {
  it('Nxg5: the queen won, and the developing move a 1200 weighs lets it go', () => {
    const seg = review(DECISIONS[0]);
    expect(seg.whyUnit).toBe('built');
    // Process praise first (a real decision, the candidates compared), then the why.
    expect(seg.narration).toMatch(/^[^.]*candidates[^.]*\. Your Nxg5 won their queen\. \S+ would have let their queen get away\./);
  });
  it('…d5: the quiet move a 1200 weighs lets Bxf7+ and the king loses castling', () => {
    const seg = review(DECISIONS[1]);
    expect(seg.whyUnit).toBe('built');
    expect(seg.narration).toMatch(/^[^.]*candidates[^.]*\. Your d5 kept your king able to castle\. \S+ would have let their bishop take on f7 with check, and your king loses castling\./);
  });
  it('O-O: no tempting move is refuted — the reason is recorded and the deep dive is said as before', () => {
    const seg = review(DECISIONS[2]);
    expect(seg.whyUnit === undefined || seg.whyUnit === 'no-cause').toBe(true);
    expect(seg.narration ?? '').not.toMatch(/^Your O-O /);
  });
});

describe('a quiet book move has no unit, and Review is unchanged', { timeout: 30_000 }, () => {
  it('1.e4', () => {
    const seg = review(BOOK);
    expect(seg.whyUnit).toBeUndefined();
    expect(seg.narration ?? '').not.toMatch(/^Your e4 /);
  });
});

// THE BOOK IN THE WHY (David 2026-12-17: "this left the book early, and it's
// not as good because…"). A game from move one, so the book is read at the
// board the student left it.
function game(sans: string[], last: Partial<ReviewMoveInput>): ReviewMoveSegment {
  const c = new Chess();
  const inputs: ReviewMoveInput[] = sans.map((san, k) => {
    const fenBefore = c.fen();
    c.move(san);
    const isLast = k === sans.length - 1;
    return { ply: k + 1, san, ...(k === 0 ? { fenBefore } : {}), isCoachMove: false, classification: isLast ? null : 'book', evaluation: null, preMoveEval: null, bestMove: null, fenAfter: c.fen(), ...(isLast ? last : {}) } as ReviewMoveInput;
  });
  const seg = buildReviewSegmentsForTests(inputs, sans.length % 2 === 1 ? 'white' : 'black', null, true, 1200).at(-1)!;
  if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## REVIEW (book) — ${sans.join(' ')}  [whyUnit: ${seg.whyUnit ?? '—'}]\n${seg.narration ?? '(silent)'}\n\n`);
  return seg;
}
const SCANDI = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'];

describe('the book in the why', { timeout: 30_000 }, () => {
  it('an early departure the engine calls worse: the book move is the contrast, the cause proved', () => {
    const seg = game([...SCANDI, 'Bg4'], { classification: 'blunder', bestMove: 'd5a5', pv: { afterBest: ['d2d4', 'g8f6'], afterPlayed: ['c3d5', 'b8a6', 'f2f3'], depth: 16 }, costCp: 900, preMoveEval: -40, evaluation: 900, bestMoveEval: -40 });
    expect(seg.narration).toMatch(/^You left the book here, and it costs you\. Your Bg4 let their knight take your queen on d5\. Qa5 was the book move/);
  });
  it('a playable departure: no correction, the book move\'s idea as a fact', () => {
    // Stockfish 16, depth 16: 3…a6 81cp, the book 3…Nf6 22cp — an inaccuracy, playable.
    const seg = game(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'a6'], { classification: 'inaccuracy', bestMove: 'g8f6', pv: { afterBest: ['d2d3', 'f8c5', 'e1g1'], afterPlayed: ['d2d4', 'd7d6', 'c2c3'], depth: 16 }, costCp: 59, preMoveEval: 22, evaluation: 81, bestMoveEval: 22 });
    const n = seg.narration ?? '';
    expect(n).toMatch(/^a6 leaves the book, and it is playable\. \S+ was the book move/);
    expect(n).not.toMatch(/was an inaccuracy|was a mistake|costs you/);
  });
  it('an opening the student has a lesson for: the contrast names the line from their lesson, never their record', () => {
    const fen = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
    const w = bookDepartureWhy({ fenBefore: fen, playedSan: 'Bg4', book: theoryBookAt(SCANDI), worse: true, replyLineUci: ['c3d5', 'b8a6', 'f2f3'], bookLineUci: ['d5a5', 'd2d4', 'g8f6'], namesMoves: true, lesson: true, costCp: null })!;
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## BOOK WHY with a lesson — …Bg4 (Review)\n${w.text}\n\n`);
    expect(w.text).toMatch(/Qa5 was the book move, the line from your lesson/);
    expect(w.text).not.toMatch(/before|again|last time/);
    // Learn never names it: the job is said instead.
    const learn = bookDepartureWhy({ fenBefore: fen, playedSan: 'Bg4', book: theoryBookAt(SCANDI), worse: true, replyLineUci: ['c3d5', 'b8a6', 'f2f3'], bookLineUci: ['d5a5', 'd2d4', 'g8f6'], namesMoves: false, lesson: true, costCp: null })!;
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## BOOK WHY with a lesson — …Bg4 (Learn wording)\n${learn.text}\n\n`);
    expect(learn.text).not.toMatch(/Qa5/);
    // A sentence, never a fragment: the book move is the subject (comb 17.7).
    expect(learn.text).toMatch(/The book move from your lesson takes /);
    expect(learn.text).not.toMatch(/The book move, the line from your lesson:/);
  });
});

// ONE UNIT, ONE CAUSE ON EVERY SURFACE (comb 17.2): Review's Bxf6 says the
// cause Learn says — the positional reader's proven one (the last dark-squared
// bishop held d4), never the line's softer bishop-pair difference.
describe('Bxf6: Review says the cause Learn says', { timeout: 30_000 }, () => {
  it('the d4 guard, not the bishop pair, and no hope-chess kind for a guard given up', () => {
    const n = review(CORRECTIONS[3]).narration ?? '';
    expect(n).toMatch(/^Your Bxf6 was a mistake\. Your last dark-squared bishop held d4\. Now nothing guards it\. Bc1 was the better move\./);
    expect(n).not.toMatch(/That was hope chess/);
  });
});
