// A push into a head-on locked pair closes the centre — the board teacher never says
// "opens lines" there; the locked-centre habit owns the claim (2Mys0GRUgM4 7.d5).
import { it, expect } from 'vitest';
import { buildReviewMoveTeaching } from './reviewMoveTeaching';

it('KID Sämisch 7.d5: no "opens lines"', () => {
  const fen = 'rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N1BP2/PP4PP/R2QKBNR w KQ - 0 7';
  expect(buildReviewMoveTeaching(fen, 'd5', true) ?? '').not.toMatch(/opens lines/);
});
it('a free central push still stakes the centre', () => {
  expect(buildReviewMoveTeaching('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4', true) ?? '').toMatch(/center|centre/i);
});
