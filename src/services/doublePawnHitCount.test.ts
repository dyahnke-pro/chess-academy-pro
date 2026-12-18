import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

// Hand walk 2026-12-17 R4: 1.e4 d5 2.Nf3 dxe4 3.Ng5 — the knight hits f7,
// h7 and e4, and Review said "forks two pawns at once: f7, h7 and e4".
describe('double-pawn-hit counts what it names', () => {
  it('3.Ng5 says three pawns when it names three', () => {
    const c = new Chess();
    for (const m of ['e4', 'd5', 'Nf3', 'dxe4']) c.move(m);
    const l = situationLessons(c.fen(), 'Ng5', c.history()).find((x) => x.id === 'double-pawn-hit');
    expect(l).toBeTruthy();
    if (!l || l.id !== 'double-pawn-hit') return;
    const line = renderSituationLesson(l, 'w', c.fen());
    expect(l.pawns.length).toBe(3);
    expect(line).toContain('three pawns');
    expect(line).not.toContain('two pawns');
  });
});
