// Clock reads on the benchmark games' own clocks (data/danya-build-benchmark/clocks.json),
// fed as the app's GameRecord fields.
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { clockReads, type GameClock } from './timeTroubleDetector';
import { renderClockRead } from './teachingSentence';

type G = { whiteElo: number; blackElo: number; timeControl: string; moves: Array<{ ply: number; fen: string; clock: number | null }> };
const games = JSON.parse(readFileSync('data/danya-build-benchmark/clocks.json', 'utf8')) as Record<string, G[]>;
const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
function at(video: string, fen: string): GameClock {
  const g = games[video][0];
  const m = g.moves.find((x) => key(x.fen) === key(fen))!;
  return { clockRemainingMs: g.moves.filter((x) => x.ply >= 1).map((x) => Math.round((x.clock ?? 0) * 1000)), timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: m.ply };
}
const kinds = (video: string, fen: string) => clockReads(at(video, fen), 'w').map((r) => r.kind);

it('26ZX move 31: 25 seconds left in a 5-minute game — low on the clock', () => {
  const r = clockReads(at('26ZXZEiudhA', 'r3k3/2pN2pp/pp6/3B1pNb/P2P1P2/1P5P/2P2P2/R5K1 b - - 0 31'), 'w');
  expect(r).toContainEqual({ kind: 'clock-low', mine: true, leftSec: 25, otherSec: 67 });
  expect(renderClockRead(r[0])).toMatch(/You are low on the clock, 25 seconds left/);
});
it('475 move 9: their 2½-minute think this early reads as out of book', () => {
  const r = clockReads(at('475QvJRimkI', 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNB1QRK1 b kq - 2 9'), 'w');
  const b = r.find((x) => x.kind === 'clock-they-burned')!;
  expect(b).toMatchObject({ spentSec: 146, move: 9 });
  expect(renderClockRead(b)).toMatch(/2 minutes on that move/);
  expect(renderClockRead(b)).not.toMatch(/preparation/);
});
it('475 moves 13–18: both sides burning the clock', () => {
  expect(kinds('475QvJRimkI', 'r3kr2/ppqn1ppp/2pb1n2/4p1B1/3PP3/2PB1R2/PP1N2PP/R3Q1K1 b q - 6 13')).toContain('clock-both-burning');
  expect(kinds('475QvJRimkI', '2k1rr2/ppqn1ppp/2pb1n2/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 b - - 10 15')).toContain('clock-both-burning');
  expect(kinds('475QvJRimkI', '2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 w - - 0 18')).toContain('clock-both-burning');
});
it('475 move 17: an instant reply while you are behind on the clock — speed up', () => {
  const r = clockReads(at('475QvJRimkI', '2k1rrn1/ppqn1p1p/2pb2p1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 b - - 1 17'), 'w').find((x) => x.kind === 'clock-instant')!;
  expect(renderClockRead(r)).toMatch(/behind on the clock\.$/);
});
it('the start: a weaker opponent gives no rating-gap read', () => {
  expect(kinds('475QvJRimkI', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).not.toContain('rating-gap');
});
it('a much stronger opponent: play your real main repertoire', () => {
  const r = clockReads({ clockRemainingMs: [], timeControl: null, whiteElo: 1500, blackElo: 1800, ply: 0 }, 'w');
  expect(r).toEqual([{ kind: 'rating-gap', theirs: 1800, yours: 1500 }]);
  expect(renderClockRead(r[0])).toMatch(/300 points above you\.$/);
});
