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
    expect(say(FEN, 'f4')).toMatch(/^f4 takes the pawn guard away from your bishop on e3, and their queen on e7 is lined up on it with only the pawns on e5 and e4 between: once that line opens the bishop hangs, so it needs a guard first/);
  });
  it('their queen off the file: the old pawn reason (or none), never the bishop', () => {
    const r = reason('r1bq1rk1/p1pn1ppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15', 'f4');
    expect(r && r.kind === 'pawn-loose' ? r.piece : undefined).toBeUndefined();
  });
});
