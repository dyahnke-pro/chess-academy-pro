// Why not f4 (mirror -FRuDd_oXz4 #72–#76): it takes the pawn guard from the
// bishop on e3, which their queen on e7 is lined up on.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { pawnLooseReason } from './whyNotMove';
import { renderWhyNot } from './teachingSentence';

const reason = (fen: string, san: string) => { const m = new Chess(fen).move(san); return pawnLooseReason(fen, m); };
const say = (fen: string, san: string): string | null => {
  const r = reason(fen, san);
  return r ? renderWhyNot({ name: san, alsoNames: [], mine: true, played: false, reason: r, best: null, bestName: null, costCp: null, engineBest: false, stem: 1 }) : null;
};

describe('a push that takes the pawn guard from a piece in a line piece\'s sights', () => {
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
  it('f4 on the board before 15.h4', () => {
    expect(reason(FEN, 'f4')).toMatchObject({ kind: 'pawn-loose', square: 'e3', piece: { piece: 'bishop', by: { piece: 'queen', square: 'e7' }, through: ['e5', 'e4'], loose: true } });
    expect(say(FEN, 'f4')).toMatch(/^f4 takes the pawn guard away from your bishop on e3, and their queen on e7 is lined up on it with only the pawns on e5 and e4 between: once that line opens the bishop hangs\. The line opens with/);
  });
  it('their queen off the file: the old pawn reason (or none), never the bishop', () => {
    const r = reason('r1bq1rk1/p1pn1ppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15', 'f4');
    expect(r && r.kind === 'pawn-loose' ? r.piece : undefined).toBeUndefined();
  });
});

describe('how the line onto the piece opens, move by move (mirror -FRuDd_oXz4 #72, #365)', () => {
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
  it('f4: …exf4 gxf4 and then …f5; exf5 lets …Qxe3 take the bishop, and fxg6 takes the knight in return', () => {
    const r = reason(FEN, 'f4');
    expect(r && r.kind === 'pawn-loose' ? r.piece?.opens : null).toEqual({
      moves: ['…exf4', 'gxf4', '…f5'], take: 'exf5', wins: '…Qxe3', back: { san: 'fxg6', piece: 'knight', square: 'g6' },
    });
    expect(say(FEN, 'f4')).toContain('once that line opens the bishop hangs. The line opens with …exf4 gxf4 and then …f5: if you take with exf5, …Qxe3 takes the bishop, but fxg6 takes their knight on g6 in return, so it comes to a trade of pieces and not a lost bishop');
    expect(say(FEN, 'f4')).not.toContain('needs a guard first');
  });
  it('control: with no f-pawn of theirs nothing can step up beside e4, so no way to open is claimed', () => {
    const F6 = 'r1b2rk1/p1pnq1pp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
    const r = reason(F6, 'f4');
    expect(r && r.kind === 'pawn-loose' ? r.piece?.opens : undefined).toBeUndefined();
    expect(say(F6, 'f4') ?? '').not.toContain('The line opens with');
    expect(say(F6, 'f4') ?? '').toContain('so it needs a guard first');
  });
  it('control: the bishop guarded by the queen on d2 does not hang, so nothing is said about the line opening', () => {
    const QD2 = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1PQ1P1K/R4RN1 w - - 3 15';
    expect(say(QD2, 'f4') ?? '').not.toContain('The line opens with');
  });
});
