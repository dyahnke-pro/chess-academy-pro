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

describe('looks-scary', () => {
  // 2Mys0GRUgM4 move 27: Ka2, and their queen and both rooks bear on the king's squares; White is winning.
  const fenBefore = '1r4k1/5p1p/6p1/p1q4P/2PpP3/Pr1BbP2/1PQ1N1P1/KR5R w - - 3 27';
  it('fires when three of their pieces crowd the king and the engine says you are fine', () => {
    const ms = habitMoments({ fenBefore, san: 'Ka2', history: [], student: 'w', before: L(['a1a2', 380]), after: L(['h7g6', 367], ['b3d3', 370]) });
    const m = ms.find((x) => x.kind === 'looks-scary');
    expect(m).toMatchObject({ king: 'a2', winning: true });
    expect(renderHabitMoment(m!, 'Ka2', fenBefore)).toMatch(/queen on c5.*rook on b3.*rook on b8/);
  });
  it('is silent when the engine says the danger is real', () => {
    const ms = habitMoments({ fenBefore, san: 'Ka2', history: [], student: 'w', before: L(['a1a2', 380]), after: L(['c5c4', -50]) });
    expect(kinds(ms)).not.toContain('looks-scary');
  });
});

describe('plain-move', () => {
  // 475QvJRimkI move 34: Rd1 keeps White winning; the check Nd6+ is rated a pawn lower.
  const fenBefore = '4k3/1p1nnNrp/2p1Q1p1/P3P3/2B5/2P5/Pq4P1/5R1K w - - 3 34';
  const before = L(['e6d6', 839], ['f1d1', 789], ['f7d6', 650]);
  it('fires when the quiet move beats the flashy check', () => {
    const ms = habitMoments({ fenBefore, san: 'Rd1', history: [], student: 'w', before, after: L(['e8f8', 789]) });
    const m = ms.find((x) => x.kind === 'plain-move');
    expect(m).toMatchObject({ flashy: 'Nd6+', how: 'check' });
    expect(renderHabitMoment(m!, 'Rd1', fenBefore)).toMatch(/Nd6\+/);
  });
  it('is silent when the student is not winning', () => {
    const ms = habitMoments({ fenBefore, san: 'Rd1', history: [], student: 'w', before: L(['e6d6', 139], ['f1d1', 89], ['f7d6', -50]), after: L(['e8f8', 89]) });
    expect(kinds(ms)).not.toContain('plain-move');
  });
});

describe('grab-or-simple', () => {
  // 26ZXZEiudhA move 18: Nxa6 wins a pawn (engine best), the knight is hit by the a8 rook; Nxd7 is half a pawn less.
  const fenBefore = 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18';
  const before = L(['c5a6 h6f4', 98], ['c5d7 d8d7', 55], ['c5e4', 42]);
  it('fires on a sound pawn grab that leaves the piece attacked with a simpler move close by', () => {
    const ms = habitMoments({ fenBefore, san: 'Nxa6', history: [], student: 'w', before, after: L(['a8a7', 92]) });
    const m = ms.find((x) => x.kind === 'grab-or-simple');
    expect(m).toMatchObject({ square: 'a6', rim: true, alt: 'Nxd7', best: true });
    expect(renderHabitMoment(m!, 'Nxa6', fenBefore)).toMatch(/rim on a6.*Nxd7/);
  });
  it('is silent when the simpler move is far worse', () => {
    const ms = habitMoments({ fenBefore, san: 'Nxa6', history: [], student: 'w', before: L(['c5a6', 98], ['c5d7', -55]), after: L(['a8a7', 92]) });
    expect(kinds(ms)).not.toContain('grab-or-simple');
  });
});

describe('castling-opens', () => {
  // 475QvJRimkI move 11: …Qc7 leaves d8, and Black can castle long as well as short.
  const fenBefore = 'r2qk2r/pp1n1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP4PP/RN2Q1K1 b kq - 1 11';
  it('fires on the move that clears the last square between king and rook', () => {
    const ms = habitMoments({ fenBefore, san: 'Qc7', history: [], student: 'w', before: L(['d8b6', -26]), after: L(['g1h1', 40]) });
    const m = ms.find((x) => x.kind === 'castling-opens');
    expect(m).toMatchObject({ mine: false, wing: 'queenside', castle: 'O-O-O', both: true });
    expect(renderHabitMoment(m!, 'Qc7', fenBefore)).toMatch(/castle queenside now with O-O-O/);
  });
  it('is silent when the move does not touch the castling path', () => {
    const ms = habitMoments({ fenBefore, san: 'h6', history: [], student: 'w', before: L(['d8b6', -26]), after: L(['g5h4', 40]) });
    expect(kinds(ms)).not.toContain('castling-opens');
  });
});
