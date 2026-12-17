// The hole, and the other side of the ledger: the mover's pieces still cover
// it, and a pawn behind it can step onto it later (Danya v4 26ZXZEiudhA game
// 1, …d5 leaves e5: the bishop on g7 covers it, …e5 can come later).
import { it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { holeReason } from './whyNotMove';
import { renderWhyNot } from './teachingSentence';

const FEN = 'rnbq2k1/ppp1prb1/3p2pp/8/3PN3/2P2N1P/PP3PP1/R1BQK2R b KQ - 0 9';
const reasonOf = (fen: string, san: string) => holeReason(fen, new Chess(fen).move(san));
const say = (reason: NonNullable<ReturnType<typeof holeReason>>, name: string) =>
  renderWhyNot({ name, alsoNames: [], mine: true, played: false, reason, best: '…b6', bestName: '…b6', costCp: 0, engineBest: '…b6', stem: 0 } as never);

it('…d5: e5 is a hole, but the bishop on g7 still covers it and the e7-pawn can fill it later', () => {
  const r = reasonOf(FEN, 'd5');
  expect(r).toMatchObject({ kind: 'hole', square: 'e5', cover: [{ piece: 'bishop', square: 'g7' }], fill: 'e7' });
  expect(say(r!, '…d5')).toMatch(/Your bishop on g7 still covers e5, though, and your pawn on e7 can still step up to e5 later to fill it/);
});

it('a hole with no piece covering it and no pawn behind it says no reassurance (control)', () => {
  const fen = 'r1b2rk1/p1p1qppp/3p4/2pPp2P/2P1Pn2/3B2P1/P1P2P1K/R2Q1RN1 w - - 0 18';
  const r = reasonOf(fen, 'g4');
  expect(r).toMatchObject({ kind: 'hole', cover: [], fill: null });
  expect(say(r!, 'g4')).not.toMatch(/though/);
});
