// Ignore their threat and ask what it costs them (Danya v4 26ZXZEiudhA game 0:
// …Nc3 hits the queen on d1, and gxf4 takes their queen first).
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const L = (ls: Array<{ evaluation: number; moves: string[] }>): AnalysisLine[] => ls.map((l, i) => ({ ...l, mate: null, rank: i + 1 }) as AnalysisLine);
const FEN = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1qN1/1PnB1NPP/2P2P2/R2Q2K1 w - - 1 24';
const before = L([
  { evaluation: 477, moves: ['g3f4', 'c3d1', 'g4e5', 'e7d5', 'a1d1', 'b6b5', 'd1e1', 'd5f4'] },
  { evaluation: 466, moves: ['g4h2', 'c3d1', 'g3f4', 'e7g6', 'a1d1', 'g6f4', 'e6e5', 'e8c6'] },
]);
const after = L([{ evaluation: 477, moves: ['c3d1', 'g4e5', 'e7d5', 'a1d1'] }]);

describe('what their threat costs them', () => {
  it('gxf4 ignores …Nc3 and the line nets you a knight for a pawn', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'gxf4', history: [], student: 'w', before, after }).find((x) => x.kind === 'threat-ignored');
    expect(m).toBeTruthy();
    expect(renderHabitMoment(m!, 'gxf4', 'k')).toMatch(/Ask what their threat costs them: the engine's line from gxf4 nets you a knight for a pawn\./);
  });
  it('a line that nets nothing says no cost (control)', () => {
    const flat = L([{ evaluation: 30, moves: ['g3f4', 'c3d1', 'g4h2'] }, { evaluation: 20, moves: ['g4h2'] }]);
    const m = habitMoments({ fenBefore: FEN, san: 'gxf4', history: [], student: 'w', before: flat, after }).find((x) => x.kind === 'threat-ignored');
    expect(m ? renderHabitMoment(m, 'gxf4', 'k') : '').not.toMatch(/costs them/);
  });
});

// Mirror v4 game 0 ply 48 (Black to move …Nxd1, the student is White): the
// 14-ply depth-12 read ends …Nxe6 Bxe6+, which a depth-18 read does not play.
// What the line nets is counted only as far as it can be followed.
describe('what ignoring your threat gains them, counted as far as it is heard', () => {
  const FEN48 = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1PN1/1PnB1N1P/2P2P2/R2Q2K1 b - - 0 24';
  const before48 = L([{ evaluation: 486, moves: ['c3d1', 'g4e5', 'e7d5', 'a1d1', 'b6b5', 'd1e1', 'd5f4', 'd3f5', 'f4e6', 'f5e6', 'g8f8', 'a4a5', 'd8d6', 'e6f5'] }]);
  const after48 = L([{ evaluation: 496, moves: ['g4e5', 'e7d5', 'a1d1', 'd5f4', 'e6e7', 'f4h3', 'g1f1', 'b6b5', 'd3f5', 'h3f4'] }]);
  it('never claims the far tail (no rook in the count)', () => {
    const m = habitMoments({ fenBefore: FEN48, san: 'Nxd1', history: [], student: 'w', before: before48, after: after48 }).find((x) => x.kind === 'threat-ignored');
    expect(m).toBeTruthy();
    const t = renderHabitMoment(m!, 'Nxd1', 'k');
    expect(t).not.toMatch(/a queen and a rook/);
    expect(t).toMatch(/Ignoring your threat pays them: the engine's line from Nxd1 nets them a queen/);
    expect(t).not.toMatch(/your threat costs you/);
  });
});
