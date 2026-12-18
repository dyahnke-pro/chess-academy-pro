// WHY NOT — THE MOVE PLAYED, WHEN IT IS AN ERROR (2026-12-07): the board's
// own reason a costly move falls short, on the Danya gold boards (engine reads
// from data/danya-build-benchmark/reads.jsonl).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { readBoardAll } from './boardComputers';
import { withPlayedRead } from './moveThoughtFacts';
import { linesOf, type EngineRead } from '../test/replayGame';
import type { WeighRead } from './weighedMoves';

const FILE = 'data/danya-build-benchmark/reads.jsonl';
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const reads = new Map<string, EngineRead[]>();
if (existsSync(FILE)) {
  for (const l of readFileSync(FILE, 'utf8').split('\n')) {
    if (!l) continue;
    const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
    reads.set(key(r.fen), r.lines.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
  }
}
const weigh = (fen: string): readonly WeighRead[] | null => {
  const ls = linesOf(reads.get(key(fen)) ?? []);
  return ls.length >= 2 ? ls.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves })) : null;
};
function texts(fen: string, san: string, student: 'w' | 'b'): string[] {
  const c = new Chess(fen); c.move(san);
  const after = linesOf(reads.get(key(c.fen())) ?? []);
  return readBoardAll('whyNotMove', { fen, student, rating: 400, reads: withPlayedRead(weigh(fen), fen, san, after[0] ?? null), played: san, priorMove: null, next: null }).map((f) => f.text);
}

describe.runIf(reads.size > 0)('whyNotMove: the move played, when it is an error', () => {
  it('Bf4 drops the bishop (KNwKz9Ssi8c, move 14)', () => {
    const t = texts('rnbr4/pp2kppp/5n2/4p3/2BNq3/2P1B3/PP3PPP/R2QR1K1 w - - 0 14', 'Bf4', 'w');
    expect(t.some((x) => /^Bf4 .*Qxf4/.test(x))).toBe(true);
  });
  it('the engine\'s own best played gets no error reason (Qxd4, French Advance)', () => {
    const t = texts('rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5', 'Qxd4', 'w');
    expect(t.filter((x) => x.startsWith('Qxd4'))).toEqual([]);
  });
  it('a sound move played gets no reason (Bg5 is the engine\'s own)', () => {
    const t = texts('rnbr4/pp2kppp/5n2/4p3/2BNq3/2P1B3/PP3PPP/R2QR1K1 w - - 0 14', 'Bg5', 'w');
    expect(t.filter((x) => x.startsWith('Bg5') && !/guarded/.test(x))).toEqual([]);
  });
  it('…d6 gives up e6 for good (Y-a6cV08zDM, the f-pawn gone)', () => {
    const t = texts('r1bq1k1r/pp1pbBp1/2p2n1p/n3PQN1/8/2Pp4/PP3PPP/RNB1K2R b KQ - 0 11', 'd6', 'w');
    expect(t.some((x) => /…d6.*cover e6|…d6 gives up the e6/.test(x))).toBe(true);
  });
  it('…b6 leaves c6 with no pawn guard (lLkqjBOGgek, the half-open c-file)', () => {
    const t = texts('r3k1nr/pp1n1ppp/2pq4/3p1b2/3P4/2N1PN2/PP2BPPP/R2Q1RK1 b kq - 4 10', 'b6', 'b');
    expect(t).toContain('…b6 leaves your pawn on c6 with no pawn to guard it, on a file open to their rooks.');
  });
  it('a check easily blocked by a developing piece (Bb5+ …Nc6)', () => {
    const fen = 'rnb1kbnr/ppp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR w KQkq - 1 5';
    const reads = [
      { evaluation: 50, mate: null, moves: ['g1f3', 'g8f6', 'f1d3'] },
      { evaluation: -20, mate: null, moves: ['f1b5', 'b8c6', 'g1f3'] },
    ];
    const t = readBoardAll('whyNotMove', { fen, student: 'w', rating: 400, reads, played: null, priorMove: null, next: null }).map((f) => f.text);
    expect(t.some((x) => /Bb5\+ is easily met: …Nc6 blocks the check and develops the knight|After Bb5\+, …Nc6 blocks it, and the knight comes out/.test(x))).toBe(true);
  });
});
