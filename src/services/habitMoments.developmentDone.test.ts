// Mirror build 7, -FRuDd_oXz4 #35: development is done, so the plan starts,
// on the wing where the student's break is.
import { describe, it, expect, afterEach } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { setRawFiringForTests } from './firingSwitch';

// The game board before White's move 12 (Kh2 was played).
const FEN = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12';
const run = (fen: string, san: string, history: string[] = []) => habitMoments({ fenBefore: fen, san, history, student: 'w', before: [], after: [], every: null, clock: null }).find((x) => x.kind === 'development-done');
afterEach(() => { setRawFiringForTests(false); });

describe('development-done', () => {
  it('the row board (WHEN rules lifted): the plan starts on the kingside, f4 against e5, because c5 is held', () => {
    setRawFiringForTests(true);
    const m = run(FEN, 'Kh2');
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Kh2', 'k')).toBe('Your development is done: every minor piece is out and your king is castled. So the plan starts now, and it is on the kingside: c5 is held, so your pawn break is f4, against their pawn on e5.');
  });
  it('the first board with development done, from the game record: said without the switch', () => {
    const history = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'Nc3', 'd6', 'Be3', 'Bb6', 'O-O', 'O-O'];
    const fen = 'r1bq1rk1/ppp2ppp/1bnp1n2/4p3/2B1P3/2NPBN2/PPP2PPP/R2Q1RK1 w - - 4 8';
    const m = run(fen, 'h3', history);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'h3', 'k')).toBe('Your development is done: every minor piece is out and your king is castled. From here each move should serve a plan, not development.');
    // One move later it is no longer the first such board.
    expect(run('r1bq1rk1/ppp2pp1/1bnp1n1p/4p3/2B1P3/2NPBN1P/PPP2PP1/R2Q1RK1 w - - 0 9', 'Qd2', [...history, 'h3', 'h6'])).toBeUndefined();
  });
  it('control: a bishop still at home — not said', () => {
    setRawFiringForTests(true);
    expect(run('r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 w - - 2 12', 'Kh2')).toBeUndefined();
  });
  it('control: the king not castled — not said', () => {
    setRawFiringForTests(true);
    expect(run('r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2QK2R w KQ - 2 12', 'Qd2')).toBeUndefined();
  });
  it('control: no game record and the switch off — not said', () => {
    expect(run(FEN, 'Kh2')).toBeUndefined();
  });
});
