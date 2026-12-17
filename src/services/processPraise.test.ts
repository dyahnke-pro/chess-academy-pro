import { describe, expect, it } from 'vitest';
import { processPraise } from './processPraise';
import { dnaPass } from './dnaRules';

// 1.e4 d5 2.exd5 Qxd5 3.Nc3 — the knight hits the queen.
const NC3_BEFORE = 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3';
const NC3_AFTER = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
// 1.e4 e5 2.Nf3 Qg5?? — the queen is loose to the knight.
const QG5_BEFORE = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const QG5_AFTER = 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

describe('process praise', () => {
  it('names the threat check when the move answers their threat', () => {
    const p = processPraise({ prior: { fenBefore: NC3_BEFORE, san: 'Nc3' }, fenBefore: NC3_AFTER, san: 'Qa5', reason: 'clear-best', rot: 0 });
    expect(p?.kind).toBe('checked-threat');
    expect(p?.text).toMatch(/threat/);
  });
  it('names the punishment when the move takes what they left loose', () => {
    const p = processPraise({ prior: { fenBefore: QG5_BEFORE, san: 'Qg5' }, fenBefore: QG5_AFTER, san: 'Nxg5', reason: 'clear-best', rot: 0 });
    expect(p?.kind).toBe('punished');
  });
  it('a move that leaves their threat standing earns no threat praise', () => {
    const p = processPraise({ prior: { fenBefore: NC3_BEFORE, san: 'Nc3' }, fenBefore: NC3_AFTER, san: 'Bg4', reason: null, rot: 0 });
    expect(p).toBeNull();
  });
  it('never praises the person', () => {
    const p = processPraise({ prior: null, fenBefore: NC3_AFTER, san: 'Qa5', reason: 'only-move', rot: 1 });
    expect(p?.kind).toBe('compared');
    expect(p?.text).not.toMatch(/talent|smart|genius|you are/i);
    // The DNA lets every process line through whole.
    expect(dnaPass(p!.text).text).toBe(p!.text);
  });
});
