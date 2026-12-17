// ONE COACH ON THE PUZZLE BOARDS (PLAN-WHY-DECIDER.md fix P): a wrong try on
// Tactics, My Mistakes, Deep run, Calculation, Setup and the endgame lessons
// (all through `refuteWrongTry`) opens with the same why unit Learn and Review
// use — what the try allowed, proved on the line — and never names the answer.
// WHY_PRINT=1 appends the line to audit-reports/persona-why-print.txt.
import { describe, expect, it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { refuteWrongTry } from './puzzleTeaching';

const BG4 = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
const RE4 = 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23';
const stub = (before: string, best: string[], reply: string[]) => (fen: string) => Promise.resolve({ moves: fen === before ? best : reply, cpWhite: null });

describe('a puzzle wrong try opens with the why unit', () => {
  it('…Bg4 with the queen hanging: what it allowed, the answer unnamed', async () => {
    const r = (await refuteWrongTry({ fenBefore: BG4, wrongSan: 'Bg4', analyse: stub(BG4, ['d5a5', 'd2d4', 'g8f6'], ['c3d5', 'b8a6', 'f2f3']) }))!;
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## PUZZLE wrong try — …Bg4 (Scandinavian)\nAFTER:  ${r.text}\n\n`);
    expect(r.text).toBe('Bg4? Your move let their knight take your queen on d5.');
    expect(r.text).not.toMatch(/Qa5/);
    expect(r.uci).toEqual(['c3d5']);
  });
  it('…Re4: losing the exchange, and the better move\'s job (a flight square) without its name', async () => {
    const r = (await refuteWrongTry({ fenBefore: RE4, wrongSan: 'Re4', analyse: stub(RE4, ['g7g6', 'e1e8', 'a8e8'], ['g5e4', 'd5e4', 'b1e4']) }))!;
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## PUZZLE wrong try — …Re4\nAFTER:  ${r.text}\n\n`);
    expect(r.text).toMatch(/^Re4\? Your move let their knight take your rook on e4: losing the exchange\./);
    expect(r.text).not.toMatch(/g6/);
  });
});
