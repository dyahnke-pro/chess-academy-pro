// Builder 21 (video 1671V8LrEwk ply 50, mirror #83): with a lead, the luft that gives the castled king its
// first flight square is when players relax — the check-before-you-relax habit is said there too.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { __setLocalDbForTests } from './masterPlayLookup';
import type { AnalysisLine } from '../types';

const HISTORY = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Nxe4', 'Nc3', 'Nxd2', 'Nxd2', 'O-O', 'O-O', 'Nxd4', 'a3', 'Bxc3', 'bxc3', 'Nc6', 'Re1', 'd5', 'Bf1', 'Be6', 'Nf3', 'Qf6', 'Rb1', 'b6', 'Qb3', 'Na5', 'Qb5', 'c6', 'Qd3', 'Bf5', 'Qd1', 'Bxb1', 'Qxb1', 'Qxc3', 'a4', 'Rfe8', 'h3', 'Rxe1', 'Nxe1', 'Re8', 'Nf3'];
const L = (xs: Array<[number, string[]]>): AnalysisLine[] => xs.map(([evaluation, moves], i) => ({ evaluation, mate: null, moves, rank: i + 1 }) as unknown as AnalysisLine);
beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))); });

describe('check before you relax, at the luft', () => {
  it('…g6 with the exchange and three pawns up', () => {
    const ms = habitMoments({ fenBefore: '4r1k1/p4ppp/1pp5/n2p4/P7/2q2N1P/5PP1/1Q3BK1 b - - 2 25', san: 'g6', history: HISTORY, student: 'b',
      before: L([[-591, ['c3f6', 'f1d3', 'g7g6']], [-586, ['g7g6', 'f1a6', 'c3f6']], [-553, ['a5c4', 'b1f5', 'c3f6']]]),
      after: L([[-577, ['b1d1', 'c3f6', 'f1a6']], [-587, ['f1a6', 'h7h5', 'a6d3']]]) });
    const m = ms.find((x) => x.kind === 'ahead-check');
    expect(m).toMatchObject({ when: 'luft', leadWords: 'the exchange and three pawns' });
    expect(renderHabitMoment(m!, '…g6', 'k')).toMatch(/^With …g6 your king has its breathing square, and you are the exchange and three pawns up/);
  });
  it('control: a quiet move that is not luft says nothing of it', () => {
    const ms = habitMoments({ fenBefore: '4r1k1/p4ppp/1pp5/n2p4/P7/2q2N1P/5PP1/1Q3BK1 b - - 2 25', san: 'Qf6', history: HISTORY, student: 'b',
      before: L([[-591, ['c3f6', 'f1d3', 'g7g6']], [-586, ['g7g6', 'f1a6', 'c3f6']]]),
      after: L([[-591, ['f1d3', 'g7g6']]]) });
    expect(ms.some((x) => x.kind === 'ahead-check')).toBe(false);
  });
});
