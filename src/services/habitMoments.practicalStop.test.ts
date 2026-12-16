// A plain move that stops their move, a little below the engine's best, is said
// as unpleasant to face with the engine's move beside it — not as autopilot
// (Danya v4, 26ZXZEiudhA game 0, h3 against …Bg4). Saved Stockfish reads.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { habitMoments, type HabitMoment } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

interface Fx { fenBefore: string; san: string; history: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[] }
const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8')) as Record<string, Fx>;
const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
const run = (f: Fx): HabitMoment[] => habitMoments({ fenBefore: f.fenBefore, san: f.san, history: f.history, student: 'w', before: lines(f.before), after: lines(f.after) });

describe('practical stop', () => {
  it('h3 stops …Bg4 and is unpleasant to face; the engine prefers d5', () => {
    const f = fx['26ZXZEiudhA:10'];
    const ms = run(f);
    expect(ms.map((m) => m.kind)).not.toContain('autopilot');
    const m = ms.find((x) => x.kind === 'practical-stop');
    expect(m).toBeTruthy();
    const text = renderHabitMoment(m!, f.san, 'k');
    expect(text).toMatch(/stops …Bg4, which would pin your knight on f3 against your queen/);
    expect(text).toMatch(/d5/);
  });
  it('a below-best move that stops nothing stays autopilot (control)', () => {
    const f = fx['26ZXZEiudhA:10'];
    // g3, below best, stops no pin, fork or kick.
    const ms = run({ ...f, san: 'g3', after: f.after });
    expect(ms.map((m) => m.kind)).not.toContain('practical-stop');
  });
});
