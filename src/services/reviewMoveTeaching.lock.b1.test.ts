// A push into a head-on ram closes the centre — never "opens lines" (2Mys0GRUgM4 7.d5).
import { it, expect } from 'vitest';
import { buildReviewMoveTeaching } from './reviewMoveTeaching';

it('KID Sämisch 7.d5 closes the centre', () => {
  const fen = 'rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N1BP2/PP4PP/R2QKBNR w KQ - 0 7';
  const out = buildReviewMoveTeaching(fen, 'd5', true) ?? '';
  expect(out).toMatch(/(Closes|Locks) the centre/);
  expect(out).not.toMatch(/opens lines/);
});
it('a free central push is not a lock', () => {
  expect(buildReviewMoveTeaching('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4', true) ?? '').not.toMatch(/(Closes|Locks) the centre/);
});
