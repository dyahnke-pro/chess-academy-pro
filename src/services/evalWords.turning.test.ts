// WHERE THE GAME TURNED — the engine-true reading of his "the decisive
// mistake", on real gold boards (benchmark reads, depth 12 MultiPV 5):
// positive (a level board left clearly worse) and negative (a level board
// left level, a lost board made more lost).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveVerdictOf } from './evalWords';
import { renderMoveVerdict } from './teachingSentence';
import { linesOf, type EngineRead } from '../test/replayGame';

const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const READS = new Map<string, EngineRead[]>();
for (const l of readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n')) {
  if (!l) continue;
  const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
  READS.set(key(r.fen), r.lines.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
}
const verdictAt = (fenBefore: string, san: string) => {
  const c = new Chess(fenBefore); c.move(san);
  return moveVerdictOf(fenBefore, san, linesOf(READS.get(key(fenBefore)) ?? []), linesOf(READS.get(key(c.fen())) ?? []));
};

describe('the turning point', () => {
  it('KNw: …Bd6 took a level board to clearly worse for Black', () => {
    const v = verdictAt('rnb1kb1r/pp3ppp/4pn2/1N1q4/3p4/2P2N2/PP3PPP/R1BQKB1R b KQkq - 1 7', 'Bd6');
    expect(v?.turning).toEqual({ before: 'level', now: 'clearly' });
    const t = renderMoveVerdict({ ...v!, piece: 'b', costWords: 'about two pawns', gapWords: null }, '…Bd6', 'their', 'k');
    expect(t).toMatch(/turn/);
    expect(t).toMatch(/clearly worse/);
  });
  it('Y-a6: Ng5 is graded, but leaves White only slightly worse: not a turning point (engine-true, his "big mistake" overstates it)', () => {
    const fen = 'r1bq1k1r/pp1pbBpp/2p2n2/n4Q2/4P3/2Pp1N2/PP3PPP/RNB1K2R w KQ - 2 10';
    const v = verdictAt(fen, 'Ng5');
    expect(v?.turning ?? null).toBeNull();
  });
  it('a move that keeps the band never turns the game (6si …Qb6: level to slightly)', () => {
    const fen = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7';
    expect(verdictAt(fen, 'Qb6')?.turning ?? null).toBeNull();
  });
});
