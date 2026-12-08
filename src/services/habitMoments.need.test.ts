// habitMoments, need 14-16 kinds (2026-12-08): each on a real board from his
// games (the benchmark's saved reads), a positive and a negative case.
import { describe, it, expect } from 'vitest';
import { habitMoments, type HabitMoment } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

/** Engine lines from [uci-line, cp White's view, mate?]. */
const L = (...ls: Array<[string, number, number?]>): AnalysisLine[] =>
  ls.map(([pv, cp, mate], k) => ({ rank: k + 1, evaluation: cp, mate: mate ?? null, moves: pv.split(' ') }) as AnalysisLine);
const kinds = (ms: HabitMoment[]): string[] => ms.map((m) => m.kind);

describe('not-the-recapture', () => {
  // 26ZXZEiudhA move 24: …Nxd1 takes White's queen; Rxd1 is the reflex, gxf4 takes theirs.
  const fenBefore = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1qN1/1PnB1NPP/2P2P2/R2Q2K1 b - - 0 24';
  const after = L(['g3f4 d1c3', 199], ['g4e5', 41], ['g4f6', -147]);
  it('fires when the best reply captures something bigger elsewhere', () => {
    const ms = habitMoments({ fenBefore, san: 'Nxd1', history: [], student: 'w', before: L(['c3d1', -400]), after });
    const m = ms.find((x) => x.kind === 'not-the-recapture');
    expect(m).toMatchObject({ recapture: 'Rxd1', best: 'gxf4', wins: { square: 'f4', piece: 'q' } });
    expect(renderHabitMoment(m!, 'Nxd1', fenBefore)).toMatch(/gxf4.*queen on f4/);
  });
  it('is silent when the engine takes back on the same square', () => {
    const ms = habitMoments({ fenBefore, san: 'Nxd1', history: [], student: 'w', before: L(['c3d1', -400]), after: L(['a1d1', 199], ['g3f4', 150]) });
    expect(kinds(ms)).not.toContain('not-the-recapture');
  });
});
