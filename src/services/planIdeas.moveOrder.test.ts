// move-order (Danya gold plan, 2Mys0GRUgM4 r1#7: "treat it like a normal
// King's Indian, not as a special case" — Black castled before …d6).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';
import { setOpeningPositions } from './openingPositions';

beforeAll(() => setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8'))));
afterAll(() => setOpeningPositions(null));
describe('move-order', () => {
  it('…O-O before …d6: after f3 and …d6 it is the Sämisch King\'s Indian', () => {
    const fen = 'rnbq1rk1/ppppppbp/5np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR w KQ - 1 5';
    const prior = { fenBefore: 'rnbqk2r/ppppppbp/5np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR b KQkq - 0 4', san: 'O-O' };
    const p = planIdeas({ fen, prior, lines: [{ moves: ['h2h3', 'd7d6'], cp: 64, mate: null }] }).find((x) => x.kind === 'move-order');
    expect(p).toMatchObject({ side: 'b', reply: 'd6' });
    expect(renderPlanIdea(p!, 'w', 'k')).toMatch(/^Their last move only changes the move order: after \w+ and …d6 this is the King's Indian Defense/);
  });
  it('silent on a named book board (1.e4 e5)', () => {
    const prior = { fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', san: 'e5' };
    expect(planIdeas({ fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', prior, lines: [] }).some((x) => x.kind === 'move-order')).toBe(false);
  });
});
