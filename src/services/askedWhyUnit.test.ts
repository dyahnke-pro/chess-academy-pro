// ONE COACH IN CHAT (PLAN-WHY-DECIDER.md fix P): "why is this the best move?"
// opens with the same why unit Learn and Review use — the move against the one
// a player at the student's rating weighs, proved on the lines. Stockfish 16
// reads of the Qg5 board, saved here (no engine at test time).
// WHY_PRINT=1 appends the answer to audit-reports/persona-why-print.txt.
import { describe, expect, it, vi } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const FEN = 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
const LINES: Array<[number, string]> = [
  [741, 'f3g5 f7f6 b1c3 f6g5 c3d5 e8d8 d2d4 c7c6'],
  [217, 'd2d4 g5g6 d4e5 b8c6 b1c3 f8b4 f1d3 b4c3'],
  [201, 'b1c3 g5e7 c3d5 e7d8 f3e5 d7d6 e5f3 g8f6'],
];
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const READS = new Map<string, Array<{ rank: number; evaluation: number; mate: null; moves: string[] }>>();
READS.set(key(FEN), LINES.map(([ev, m], k) => ({ rank: k + 1, evaluation: ev, mate: null, moves: m.split(' ') })));
for (const [ev, m] of LINES) {
  const [first, ...rest] = m.split(' ');
  const c = new Chess(FEN); c.move({ from: first.slice(0, 2), to: first.slice(2, 4) });
  READS.set(key(c.fen()), [{ rank: 1, evaluation: ev, mate: null, moves: rest }]);
}
vi.mock('./stockfishEngine', () => ({ stockfishEngine: { analyzeWithBudget: (fen: string) => Promise.resolve({ topLines: READS.get(fen.split(' ').slice(0, 4).join(' ')) ?? [] }) } }));
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { askedMoveThought } from './movePurposeEngine';

describe('chat: why is this the best move?', () => {
  it('Nxg5: the why unit leads, both moves named', async () => {
    const a = (await askedMoveThought('why-best-move', { fen: FEN, history: [], studentColor: 'white' }, 'Nxg5'))!;
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## CHAT "why is Nxg5 best?" — ${process.env.WHY_LABEL ?? 'AFTER'}\n${a.text}\n\n`);
    expect(a.text).toMatch(/^Nxg5 wins their queen\. (?:Nc3|d4) would let their queen get away\./);
  });
});
