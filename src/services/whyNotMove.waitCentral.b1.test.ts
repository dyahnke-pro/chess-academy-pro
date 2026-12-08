// Two why-not reasons from his gold (b1, 2026-12-08), on the bench's own reads.
import { it, expect } from 'vitest';
import fs from 'node:fs';
import { whyNotMove } from './whyNotMove';
import { renderWhyNot } from './teachingSentence';
import { lineStory } from './futures';
import { namedMovePrice } from './namedMovePrice';

const k = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const fan = (fen: string) => {
  for (const l of fs.readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n')) {
    if (!l) continue;
    const r = JSON.parse(l) as { fen: string; fan: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
    if (k(r.fen) === k(fen)) return r.fan.filter((x) => x.uci.length).map((x) => ({ evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }))
      .sort((a, b) => (fen.split(' ')[1] === 'w' ? b.evaluation - a.evaluation : a.evaluation - b.evaluation));
  }
  throw new Error('no read');
};
const say = (fen: string, student: 'w' | 'b', san: string): string => {
  const w = whyNotMove({ fen, student, rating: 1500, reads: fan(fen), played: null, priorMove: null }).find((x) => x.san === san);
  expect(w?.candidateWhy).toBeTruthy();
  return renderWhyNot({ name: w!.mover === 'b' ? `…${w!.san}` : w!.san, alsoNames: [], mine: w!.mover === student, played: false, reason: w!.reason, best: w!.best, bestName: w!.best, costCp: w!.costCp, engineBest: w!.engineBest, stem: 0 });
};

it('26ZX 17.Nc5: hits d7 and b7, …Bc8 steps back, nothing won — no need to rush it', () => {
  expect(say('r2r2k1/1ppb1ppp/p1n1p2q/3n4/P1BPN3/1P3N1P/2P2PP1/R2QR1K1 w - - 6 17', 'w', 'Nc5')).toMatch(/Nc5 hits their bishop on d7 and their pawn on b7, but …Bc8 just steps back .*no need to rush it/);
});

it('6si 7…: …Bd7 is a shade better than …Bb7 — the bishop is more central on d7', () => {
  expect(say('r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7', 'w', 'Bb7')).toMatch(/…Bd7 .*d7.*b7/);
});

it('the one named-move price reads the move from the reads in hand', () => {
  const fen = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7';
  const p = namedMovePrice(fen, 'Bb7', [fan(fen)]);
  expect(p).toMatchObject({ uci: 'c8b7', moverCp: -71 });
  expect(namedMovePrice(fen, 'Kd7', [[]])).toBeNull();
});

it('a forcing try whose trades end level only draws', () => {
  const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  expect(lineStory(fen, ['e4d5', 'd8d5'], 'their', 10)).toMatchObject({ kind: 'onlyDraws' });
  expect(lineStory(fen, ['e4d5', 'd8d5'], 'their', 200)).toBeNull();
});
