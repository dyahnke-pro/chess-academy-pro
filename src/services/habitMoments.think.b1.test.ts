// Equal scores on a board full of captures are not "no long think" (475QvJRimkI 16.Be3).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const L = (rows: Array<[number, string]>) => rows.map(([cp, u], k) => ({ rank: k + 1, evaluation: cp, mate: null, moves: u.split(' ') }));
it('475 16.Be3: complicated, worth a long think', () => {
  const fen = '2k1rrn1/ppqn1ppp/2pb4/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 w - - 9 16';
  const before = L([[228, 'g5e3 e8e7 a2a4 g8f6 a4a5 a7a6'], [217, 'g5d2 g8f6 a1e1 e8e7 g3g7 e5d4'], [215, 'a1f1 f7f6 g5e3 g7g5 g3h3 c8b8'], [212, 'b2b4 f7f6 g5e3 g7g5 a2a4 g8e7'], [207, 'a2a4 g8e7 c4d6 c7d6 g5e3 e7g6']]);
  const after = L([[205, 'e8e6 a1f1 e5d4 c4d6 c7d6 g3d6'], [224, 'e8e7 a1f1 f7f6 b2b4 g8h6 c4d6'], [227, 'g8f6 g3g7 e5d4 c4d6 c7d6 e3d4'], [233, 'f7f5 c4d6 c7d6 e4f5 g8f6 d3c4'], [243, 'g7g6 a1f1 f7f6 d3c2 a7a5 g3h3']]);
  const ms = habitMoments({ fenBefore: fen, san: 'Be3', history: [], student: 'w', before, after });
  const tb = ms.find((m) => m.kind === 'think-budget');
  expect(tb && 'band' in tb ? tb.band : null).toBe('complex');
  const text = ms.filter((m) => m.kind === 'think-budget').map((m) => renderHabitMoment(m, 'Be3', 'k')).join(' ');
  expect(text).not.toMatch(/does not need a long think/);
});

it('one claim per board: the eval reader says "hardly mattered" on a quiet board only, never on a loaded one', async () => {
  const { decisionWeightOf } = await import('./evalWords');
  const lines = (rows: Array<[number, string]>) => rows.map(([cp, u]) => ({ evaluation: cp, mate: null, moves: u.split(' ') }));
  // The 475 16.Be3 board: loaded, so the eval reader stays quiet and the habit owns it.
  const loaded = '2k1rrn1/ppqn1ppp/2pb4/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 w - - 9 16';
  expect(decisionWeightOf(loaded, lines([[228, 'g5e3'], [217, 'g5d2'], [215, 'a1f1']]), 'Be3')).toBeNull();
  // A quiet board (no captures at all): the eval reader owns it, and the habit has no "quick" band.
  const quiet = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10';
  const five: Array<[number, string]> = [[30, 'a2a3'], [29, 'f1e1'], [28, 'd1e2'], [27, 'c3b5'], [26, 'h2h3']];
  // Five quiet moves of the same kind are no decision worth saying.
  expect(decisionWeightOf(quiet, lines(five), 'Re1')).toBeNull();
  // A lever (e4 hits d5) among them makes it one: structure against a quiet move.
  const lever: Array<[number, string]> = [[30, 'a2a3'], [29, 'f1e1'], [28, 'e3e4'], [27, 'c3b5'], [26, 'h2h3']];
  expect(decisionWeightOf(quiet, lines(lever), 'Re1')?.moves.length).toBe(5);
  const ms = habitMoments({ fenBefore: quiet, san: 'Re1', history: [], student: 'w', before: L(five), after: L([[-29, 'c8d7']]) });
  expect(ms.some((m) => m.kind === 'think-budget')).toBe(false);
});
