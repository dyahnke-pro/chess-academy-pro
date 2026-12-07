// habitMoments on real boards from the transcript gold (saved Stockfish reads,
// depth 14, MultiPV 5): each trigger fires where his rule belongs and stays
// quiet where it does not.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { habitMoments, type HabitMoment } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { __setLocalDbForTests } from './masterPlayLookup';
import type { AnalysisLine } from '../types';

interface Fx { fenBefore: string; san: string; history: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[] }
const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8')) as Record<string, Fx>;
const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
const run = (key: string, student: 'w' | 'b'): HabitMoment[] => {
  const f = fx[key];
  return habitMoments({ fenBefore: f.fenBefore, san: f.san, history: f.history, student, before: lines(f.before), after: lines(f.after) });
};
const kinds = (ms: HabitMoment[]): string[] => ms.map((m) => m.kind);

beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))); });

describe('habitMoments', () => {
  it('two pawns up, won a few moves ago: the ahead-check names the loose b7 pawn', () => {
    const m = run('1671V8LrEwk:31', 'b').find((x) => x.kind === 'ahead-check');
    expect(m).toMatchObject({ lead: 2, loose: [{ square: 'b7', piece: 'p' }] });
    expect(renderHabitMoment(m!, 'b6', 'k')).toMatch(/pawn on b7 is loose/);
  });
  it('the same board from the side that is behind says nothing about being ahead', () => {
    expect(kinds(run('1671V8LrEwk:31', 'w'))).not.toContain('ahead-check');
  });
  it('a sound pawn grab gets the fork scan, with no fork for them', () => {
    expect(run('1671V8LrEwk:19', 'b').find((x) => x.kind === 'fork-scan')).toMatchObject({ grab: 'Nxd4', forks: [] });
  });
  it('the knight recapture is as good as the pawn recapture that threatens', () => {
    expect(run('2Mys0GRUgM4:20', 'w').find((x) => x.kind === 'threat-bias')).toMatchObject({ threatSan: 'cxb5', quietSan: 'Nxb5', hit: { square: 'c6', piece: 'n' } });
  });
  it('e5 in the French closes the centre; a book move with tension does not', () => {
    expect(run('6si_sctYAS0:4', 'w').find((x) => x.kind === 'centre-locked')).toMatchObject({ white: 'e5', black: 'e6' });
    expect(kinds(run('1671V8LrEwk:3', 'b'))).not.toContain('centre-locked');
  });
  it('…Bd6 moves the bishop twice with the centre closed; …Nc6 is a first move', () => {
    expect(run('lLkqjBOGgek:11', 'b').find((x) => x.kind === 'second-move')).toMatchObject({ piece: 'b', to: 'd6' });
    expect(kinds(run('1671V8LrEwk:3', 'b'))).not.toContain('second-move');
  });
  it('…b5 props up the c4 pawn that b3 will hit', () => {
    expect(run('6si_sctYAS0:11', 'w').find((x) => x.kind === 'chain-defence')).toMatchObject({ pawn: 'c4', lever: 'b3', mine: false });
  });
  it('…Ke7 walks the king out with queens on; castling is never a walk', () => {
    expect(run('6si_sctYAS0:29', 'w').find((x) => x.kind === 'king-walk')).toMatchObject({ king: 'e7', mine: false });
    expect(kinds(run('475QvJRimkI:25', 'w'))).not.toContain('king-walk');
  });
  it('a piece up and newly winning: the assets', () => {
    expect(run('Y-a6cV08zDM:33', 'b').find((x) => x.kind === 'assets')).toMatchObject({ material: 'an extra piece', passers: ['d3'], bishopPair: true });
  });
  it('a won ending, queens off: the order of the plan', () => {
    expect(run('Y-a6cV08zDM:51', 'b').find((x) => x.kind === 'won-ending')).toMatchObject({ wing: 'queenside' });
    expect(kinds(run('Y-a6cV08zDM:51', 'w'))).not.toContain('won-ending');
  });
  it('master practice: d4 is the main road, e5 a respected line, …Nxe4 is no sideline (26%)', () => {
    expect(run('475QvJRimkI:2', 'w').find((x) => x.kind === 'book-standing')).toMatchObject({ band: 'main' });
    expect(run('Y-a6cV08zDM:1', 'b').find((x) => x.kind === 'book-standing')).toMatchObject({ band: 'respected' });
    expect(run('1671V8LrEwk:13', 'b').find((x) => x.kind === 'book-standing')).toMatchObject({ band: 'respected', pct: 26 });
  });
});
describe('habitMoments — the move that wins the most', () => {
  it('gxf4 wins the queen; Nge5 only keeps an edge', () => {
    expect(run('26ZXwin', 'w').find((x) => x.kind === 'win-most')).toMatchObject({ best: 'gxf4', next: 'Nge5' });
    expect(kinds(run('26ZXwin', 'b'))).not.toContain('win-most');
  });
});
