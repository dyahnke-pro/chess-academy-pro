// THE WHY MEASURE (the wiring sweep, 2026-12-18): on every why board, does the
// unit reach FULL — a cause, a contrast and its proof? A decision's contrast is
// the other move named with what it would do (built = full); a correction's is
// said only when the board shows how the better move does it (`contrast`).
// Opt-in: WHY_FULL=1 writes audit-reports/why-full.json. Uses only the why
// unit's public calls, so the same file runs on an older tree for the before.
import { it } from 'vitest';
import { NO_BOARD_CONTEXT } from './whyCauses';
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { decisionWhy, correctionWhy } from './whyUnit';
import { WHY_BOARDS } from './whyCauses.boards';

const san = (fen: string, u: string): string => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
// The why boards that came before the sweep (whyUnit.boards, mistakeLadder.boards).
const DECISIONS = [
  { name: 'Nxg5', fen: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', good: ['f3g5', 'f7f6', 'b1c3', 'f6g5', 'c3d5', 'e8d8', 'd2d4', 'c7c6'], others: [['d2d4', 'g5g6', 'd4e5', 'b8c6', 'b1c3', 'f8b4', 'f1d3', 'b4c3'], ['b1c3', 'g5e7', 'c3d5', 'e7d8', 'f3e5', 'd7d6', 'e5f3', 'g8f6']] },
  { name: 'O-O quiet Italian', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', good: ['e1g1', 'g8f6', 'f1e1', 'f6g4', 'd2d4', 'e5d4', 'c1g5', 'f7f6'], others: [['c2c3', 'g8f6', 'd2d3', 'd7d6', 'e1g1', 'e8g8', 'h2h3', 'a7a5'], ['b1c3', 'g8f6', 'd2d3', 'h7h6', 'e1g1', 'e8g8', 'h2h3', 'a7a6']] },
  ...WHY_BOARDS.map((b) => ({ name: b.name, fen: b.fen, good: b.good, others: [b.other] })),
];
const CORRECTIONS = [
  { name: '…Re4', fen: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', played: 'Re4', best: 'g6', reply: ['g5e4', 'd5e4', 'b1e4'], bestLine: ['g7g6', 'e1e8', 'a8e8'] },
  { name: '…Bg4??', fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', played: 'Bg4', best: 'Qa5', reply: ['c3d5', 'b8a6', 'f2f3'], bestLine: ['d5a5', 'd2d4', 'g8f6'] },
  { name: 'd4 walked past Qg5', fen: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', played: 'd4', best: 'Nxg5', reply: ['g5g6', 'f1d3'], bestLine: ['f3g5', 'f8e7', 'g5f3'] },
  { name: '9.Bxf6', fen: 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9', played: 'Bxf6', best: 'Bc1', reply: ['e7f6', 'c2c3', 'c6e7', 'd1d3', 'e8g8', 'b1d2'], bestLine: ['g5c1', 'f6d7', 'c1b2', 'e7f6', 'f3f4', 'e8g8'] },
  ...WHY_BOARDS.map((b) => ({ name: b.name, fen: b.fen, played: san(b.fen, b.other[0]), best: san(b.fen, b.good[0]), reply: b.other.slice(1), bestLine: b.good })),
];

it.runIf(process.env.WHY_FULL)('why units reaching full on the why boards', () => {
  const rows: Array<{ name: string; kind: string; state: string }> = [];
  for (const d of DECISIONS) {
    const r = decisionWhy({ fenBefore: d.fen, playedSan: san(d.fen, d.good[0]), bar: { rating: 1200, conversion: 'grey' }, lines: [{ evaluation: 0, moves: d.good }, ...d.others.map((m) => ({ evaluation: 0, moves: m }))], prior: null });
    rows.push({ name: d.name, kind: 'decision', state: r.unit ? 'full' : r.missing });
  }
  for (const c of CORRECTIONS) {
    const r = correctionWhy({ fenBefore: c.fen, playedSan: c.played, bestSan: c.best, replyLineUci: c.reply, bestLineUci: c.bestLine, namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    rows.push({ name: c.name, kind: 'correction', state: r.unit ? (r.contrast ? 'full' : 'cause-no-contrast') : r.missing });
  }
  const full = rows.filter((r) => r.state === 'full').length;
  console.log(`FULL ${full}/${rows.length}`);
  for (const r of rows) console.log(`${r.kind}\t${r.state}\t${r.name}`);
  writeFileSync(`audit-reports/why-full${process.env.WHY_FULL_TAG ?? ''}.json`, JSON.stringify({ full, total: rows.length, rows }, null, 2));
});
