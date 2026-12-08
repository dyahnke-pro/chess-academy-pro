// Danya gold move-purpose / plan (builder 2, 2026-12-08): the room a move
// makes for a piece aimed at the king, read off the board, and the king-aimed
// retreats of a piece the move kicks. Real boards from the transcript gold.
import { describe, it, expect } from 'vitest';
import { purposeIdeas } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';

const run = (fenBefore: string, san: string) => purposeIdeas({ fenBefore, san, lines: [], before: [], after: [], passAfter: [] });

describe('room read off the board', () => {
  it('Nde5 clears d3 for the bishop, which then bears on h7 (26ZXZEiudhA 19.Nde5)', () => {
    const r = run('r2r2k1/2pbnppp/pp2p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 w - - 2 19', 'Nde5').find((x) => x.kind === 'room');
    expect(r).toMatchObject({ kind: 'room', vacated: 'd3', follow: { san: 'Bd3', to: 'd3' }, point: { kind: 'king', square: 'h7' } });
    expect(renderPurposeIdea(r!, 'Nde5', true, 'k')).toMatch(/clears d3 for your bishop.*Bd3 can follow.*h7/);
  });
  it('no room when the freed square aims at nothing (1.e4 opens nothing for a king aim)', () => {
    expect(run('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4').some((x) => x.kind === 'room')).toBe(false);
  });
});

const line = (moves: string, evaluation: number) => ({ rank: 1, evaluation, mate: null, moves: moves.split(' ') });
describe('wrongWing', () => {
  // 475QvJRimkI 11…: the fan (depth 16) has …O-O at +0.60 and …Qc7 (heading for …O-O-O) at +1.27.
  const fen = 'r2qk2r/pp1n1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP4PP/RN2Q1K1 b kq - 2 11';
  it('…Qc7 clears d8 for long castling while …O-O is two-thirds of a pawn better', () => {
    const r = purposeIdeas({ fenBefore: fen, san: 'Qc7', lines: [], before: [line('d8b6 g5f6', 24), line('e8g8 b1d2', 60)], after: [line('b1d2 h7h6', 127)], passAfter: [] }).find((x) => x.kind === 'wrongWing');
    expect(r).toMatchObject({ kind: 'wrongWing', castle: 'O-O', costCp: 67 });
    expect(renderPurposeIdea(r!, '…Qc7', false, 'k')).toBe('…Qc7 gets ready to castle long, but the king belongs on the other wing: …O-O is better, by about two-thirds of a pawn.');
  });
  it('silent when long castling is as good', () => {
    expect(purposeIdeas({ fenBefore: fen, san: 'Qc7', lines: [], before: [line('e8g8 b1d2', 60)], after: [line('b1d2 h7h6', 80)], passAfter: [] }).some((x) => x.kind === 'wrongWing')).toBe(false);
  });
});

describe('releasesTension', () => {
  it('…c4 hits the bishop on d3 but lets go of d4 (6si_sctYAS0 5…c4, after Bd3)', () => {
    const r = run('r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/3B1N2/PPP2PPP/RNBQK2R b KQkq - 3 5', 'c4').find((x) => x.kind === 'releasesTension');
    expect(r).toMatchObject({ kicked: { square: 'd3', piece: 'b' }, released: 'd4' });
    expect(renderPurposeIdea(r!, '…c4', false, 'k')).toBe('…c4 hits your bishop on d3, but it lets go of your pawn on d4: the tension in the centre is gone.');
  });
  it('silent on a kick that keeps the tension (…a6 on Bb5)', () => {
    expect(run('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'a6').some((x) => x.kind === 'releasesTension')).toBe(false);
  });
});

describe('takesRetreat (26ZXZEiudhA 9.c3?, r1 #144: "…d5 after c3 sends the knight to a worse square")', () => {
  const FEN = 'rnbq2k1/ppp1prb1/3p2pp/8/3PN3/5N1P/PPP2PP1/R1BQK2R w KQ - 0 9';
  it('c3 takes c3 from the e4 knight: after …d5 its best square is worse', () => {
    const r = run(FEN, 'c3').find((x) => x.kind === 'takesRetreat');
    expect(r).toMatchObject({ knight: 'e4', square: 'c3', kick: 'd5' });
    expect(renderPurposeIdea(r!, 'c3', true, 'k')).toBe('c3 takes c3 from your knight on e4: after …d5 kicks it, its best square is g3 or d2, a worse one.');
  });
  it('a move that takes no retreat says nothing (a3)', () => {
    expect(run(FEN, 'a3').some((x) => x.kind === 'takesRetreat')).toBe(false);
  });
});

describe('guardsRookFile (6si_sctYAS0 r1#32: "Bb7 there would be played to protect a8 so …a6 works")', () => {
  const FEN = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7';
  it('…Bb7 guards the rook on a8 that faces Ra1 down the a-file', () => {
    const r = run(FEN, 'Bb7').find((x) => x.kind === 'guardsRookFile');
    expect(r).toMatchObject({ rook: 'a8', enemy: { square: 'a1', piece: 'r' }, file: 'a' });
    expect(renderPurposeIdea(r!, '…Bb7', false, 'k')).toBe('…Bb7 guards their rook on a8, which faces your rook on a1 down the a-file: once the pawns there trade, the file opens and the rook is not left hanging.');
  });
  it('…Bd7 does not guard a8: nothing', () => {
    expect(run(FEN, 'Bd7').some((x) => x.kind === 'guardsRookFile')).toBe(false);
  });
});

describe('tradesRouter (475QvJRimkI 9…Bxf3: "Black took on f3 fearing Nh4-f5")', () => {
  const FEN = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNB1QRK1 b kq - 2 9';
  it('…Bxf3 removes the knight before Nh4 and Nf5 bring it next to the king', () => {
    const r = run(FEN, 'Bxf3').find((x) => x.kind === 'tradesRouter');
    expect(r).toMatchObject({ knight: "f3", king: "e8", route: ["h4", "f5"] });
    expect(renderPurposeIdea(r!, '…Bxf3', false, 'k')).toMatch(/^…Bxf3 removes your knight before it can come \w\d and \w\d, next to their king on e8\.$/);
  });
  it('a capture of a far knight says nothing (1.e4 e5 2.Nf3 Nc6 3.Bb5 Nd4 4.Nxd4)', () => {
    expect(run('r1bqkbnr/pppp1ppp/8/1B2p3/3nP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'Nxd4').some((x) => x.kind === 'tradesRouter')).toBe(false);
  });
});

describe('closeButWeakens (475QvJRimkI 18…: "…h5 might limit losses but is ugly")', () => {
  const FEN = '2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBR1Q/PP4PP/5RK1 b - - 1 18';
  const fan = [line('c8b8 a2a4 g8e7', 215), line('f6f5 d3c2 e5d4', 217), line('h7h5 g1h1 c8b8', 220), line('h7h6 f3f2 c8b8', 242)];
  it('…h5 is close to …Kb8 but leaves g6 with no pawn guard (priced by namedMovePrice)', () => {
    const r = purposeIdeas({ fenBefore: FEN, san: 'h5', lines: [], before: fan, after: [], passAfter: [] }).find((x) => x.kind === 'closeButWeakens');
    expect(r).toMatchObject({ kind: 'closeButWeakens', costCp: 5, best: 'Kb8', loose: 'g6' });
    expect(renderPurposeIdea(r!, '…h5', false, 'k')).toBe('…h5 is about as good as …Kb8, but it leaves their pawn on g6 with no pawn to guard it.');
  });
  it('silent when the push is far from the best (…h6 at 85 cp off)', () => {
    const far = [line('c8b8 a2a4', 215), line('h7h6 f3f2', 300)];
    expect(purposeIdeas({ fenBefore: FEN, san: 'h6', lines: [], before: far, after: [], passAfter: [] }).some((x) => x.kind === 'closeButWeakens')).toBe(false);
  });
});
