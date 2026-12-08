// Recapture choice (census #8) on his own games.
import { describe, it, expect } from 'vitest';
import { recaptureChoice } from './recaptureChoice';
import fixture from './__fixtures__/recaptureChoice-his.json';

interface P { key: string; fen: string; san: string }
const at = (key: string): P => {
  const p = (fixture as P[]).find((x) => x.key === key);
  if (!p) throw new Error(key);
  return p;
};

describe('recaptureChoice — which piece takes back, and why', () => {
  it('knight, not queen: "a queen on d4 would be vulnerable to …c5"', () => {
    const p = at('IMBSR0A9nJs:11');
    const out = recaptureChoice(p.fen, p.san, null, false, 0, 'refused');
    expect(out).toMatch(/^The knight lands in the centre on d4\./);
    expect(out).not.toMatch(/Nxd4/); // the played move is the turn's to name (or Learn's never)
    expect(out).toMatch(/Qxd4 would put the queen on d4, where …c5 hits it/);
  });

  it('drops the tempo argument when their actual reply is that very move', () => {
    // They answered Nxd4 with …c5, which hits the knight too — so "a queen on
    // d4 would be hit by …c5" is no difference between the two recaptures.
    const p = at('IMBSR0A9nJs:11');
    expect(recaptureChoice(p.fen, p.san, 'c5', false, 0, 'refused') ?? '').not.toMatch(/c5 hits it/);
  });

  it('queen, not the pawn: "keeping the structure intact"', () => {
    const p = at('Dj_hLEdDpAg:12');
    expect(recaptureChoice(p.fen, p.san, null, false, 0, 'refused')).toBe('Not …bxc6, which would double your pawns on the c-file.');
    // Review and the lessons name the recapture played; Learn never does.
    expect(recaptureChoice(p.fen, p.san, null, true, 0, 'refused')).toBe('…Qxc6, not …bxc6, which would double your pawns on the c-file.');
  });

  it('never names a better recapture — a faulty one is the grade\'s to explain', () => {
    const p = at('CQFSXmfxMV8:47');
    expect(recaptureChoice(p.fen, p.san, null, false, 0, 'refused') ?? '').not.toMatch(/Better to take back/);
  });

  it('says nothing for a move that is not a capture', () => {
    expect(recaptureChoice('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4', null, false, 0, 'refused')).toBeNull();
  });

  it('says nothing when only one piece can take back', () => {
    // 1.e4 d5 2.exd5 — only the queen can take back on d5.
    expect(recaptureChoice('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2', 'Qxd5', null, false, 0, 'refused')).toBeNull();
  });
});

describe('recaptureChoice — only a difference is spoken', () => {
  it('two pawn recaptures that both double the c-pawns never blame just one', () => {
    // White pawns b2 c2 d2; Black's knight has taken on c3.
    const fen = '4k3/8/8/8/8/2n5/1PPP4/4K3 w - - 0 1';
    const line = recaptureChoice(fen, 'dxc3', null, false, 0, 'refused');
    expect(line ?? '').not.toMatch(/double/);
  });
});

describe('recaptureChoice — a placement alone is not a reason (Review noise walk 2026-10-20)', () => {
  it('…Nxe5 with no cost on the other recapture says nothing, not "the knight lands in the centre on e5"', () => {
    // 1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 e5?! … reduced: Black takes back on e5 with knight or d-pawn.
    const fen = 'r1bqkb1r/pp3ppp/2np1n2/4P3/8/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 6';
    const out = recaptureChoice(fen, 'Nxe5', null, false, 0, 'refused');
    // The placement speaks only against a cost of the other recapture: here
    // …dxe5 would open the d-file in front of the king on e8 (b1 2026-12-08).
    expect(out ?? '').toMatch(/dxe5 would open the d-file in front of your king/);
  });
});

// learn-mistakes-only bug 3: a recapture that cost something is never
// credited (g chesscom-1020779996 ply 63 Rxg2 at 217 cp: "Rxg2, not Qxg2").
describe('the praise rule', () => {
  it('a costly or unpriced recapture gets no line; a sound one does', () => {
    const p = at('Dj_hLEdDpAg:12');
    expect(recaptureChoice(p.fen, p.san, null, false, 0, 'refused')).not.toBeNull();
    expect(recaptureChoice(p.fen, p.san, null, false, 217, 'refused')).toBeNull();
    expect(recaptureChoice(p.fen, p.san, null, false, 50, 'refused')).toBeNull();
    expect(recaptureChoice(p.fen, p.san, null, false, null, 'refused')).toBeNull();
    // A lesson's taught line is credited when unpriced; priced, it obeys the rule.
    expect(recaptureChoice(p.fen, p.san, null, false, null, 'taught-line')).not.toBeNull();
    expect(recaptureChoice(p.fen, p.san, null, false, 217, 'taught-line')).toBeNull();
  });
});
