import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import * as S from './squareReads';
import { openingRoadsAhead, openingAnnouncementForGame, openingNameForBoard } from './openingAnnouncement';
import { detectOpeningByOrder } from './openingDetectionService';
import { setOpeningPositions } from './openingPositions';

// Boards from the transcript gold (five Naroditsky speed runs), each with a
// negative control on an ordinary board where the read must stay quiet.
const START = new Chess().fen();

describe('squareGuards', () => {
  it('Be6: a modest square that guards d5 and f7', () => {
    const r = S.squareGuards('r1bq1rk1/ppp2ppp/2n5/3p4/8/P1P5/3N1PPP/R2QRBK1 b - - 1 14', 'Be6');
    expect(r?.guards).toEqual(['d5', 'f7']);
    expect(r?.quieter?.square).toBe('f5');
  });
  it('Be3: drops back to guard d4, which the e-pawn hits', () => {
    const r = S.squareGuards('2k1rrn1/ppqn1ppp/2pb4/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 w - - 9 16', 'Be3');
    expect(r?.guards).toEqual(['d4']);
    expect(r?.retreat).toBe(true);
    expect(r?.hitBy.d4).toBe('e5');
  });
  it('quiet on a plain developing move', () => {
    expect(S.squareGuards(START, 'Nf3')).toBeNull();
    // A forward move guarding an attacked pawn says its own job, not this.
    expect(S.squareGuards('r1bqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Nc6')).toBeNull();
  });
});

describe('ownSquareTaken', () => {
  it('…Bd7 takes d7 from the b8 knight; …f6 takes f6 from g8', () => {
    expect(S.ownSquareTaken('rnbq1rk1/pp3pbp/2pp1np1/3Pp3/2P1P3/2N1BP2/PP1Q2PP/R3KBNR b KQ - 1 8', 'Bd7')).toMatchObject({ knight: 'b8', to: 'd7', left: ['a6'] });
    expect(S.ownSquareTaken('2k1rrn1/ppqn1p1p/2pb2p1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 b - - 1 17', 'f6')).toMatchObject({ knight: 'g8', left: ['e7', 'h6'] });
  });
  it('quiet when the knight keeps its best square', () => {
    expect(S.ownSquareTaken(START, 'e4')).toBeNull();
    expect(S.ownSquareTaken(START, 'd3')).toBeNull();
  });
});

describe('vacatedFor / rimSquare / knightReroute', () => {
  it('Bd3 clears c4 for the d2 knight, which goes there next', () => {
    expect(S.vacatedFor('r3kr2/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 w q - 3 13', 'Bd3', ['O-O-O', 'Nc4'])).toMatchObject({ square: 'c4', from: 'd2' });
    expect(S.vacatedFor('r3kr2/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 w q - 3 13', 'Bd3', ['O-O-O', 'h3'])).toBeNull();
  });
  it('…b6 hands the c6 knight a5, eyeing c4', () => {
    const r = S.rimSquare('r4rk1/ppp2ppp/2n1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 b - - 5 16', 'b6');
    expect(r).toMatchObject({ knight: 'c6', square: 'a5' });
    expect(r?.eyes).toContain('c4');
    expect(S.rimSquare(START, 'b3')).toBeNull();
  });
  it('Ne2 sees nothing ahead; g3 is the hop on', () => {
    expect(S.knightReroute('r1br2k1/1pp1bppp/p1nqpn2/6B1/P1BP4/2N2N1P/1PP2PP1/R2Q1RK1 w - - 1 11', 'Ne2')).toMatchObject({ at: 'e2', next: 'g3', eyes: ['f5', 'h5'] });
    expect(S.knightReroute(START, 'Nf3')).toBeNull();
  });
});

describe('board reads', () => {
  it('the b4 queen is stranded with three safe squares', () => {
    expect(S.queenAdrift('r1br2k1/1pp1bppp/p1n1p3/3n2B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 w - - 1 13', 'b')).toEqual({ side: 'b', queen: 'b4', safe: ['a5', 'b6', 'd6'] });
    expect(S.queenAdrift(START, 'w')).toBeNull();
  });
  it('luft: g6 not h6 when their only bishop covers h7', () => {
    expect(S.luftChoice('r4rk1/ppp2ppp/2n1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 b - - 5 16', 'b')).toMatchObject({ push: 'g6', instead: { push: 'h6', bishop: 'f1' }, weakened: 'dark' });
    // A minor still at home: not the last safety step yet.
    expect(S.luftChoice('r1bq1rk1/ppp2ppp/2n5/3p4/8/P1P5/3N1PPP/R2QRBK1 b - - 1 14', 'b')).toBeNull();
  });
  it('a king stuck in the middle, castling blocked by its bishop', () => {
    expect(S.kingStuck('r3kb1r/p5pp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 b kq - 1 14', 'b')).toMatchObject({ king: 'e8', blocksCastle: { square: 'f8', piece: 'b' } });
    expect(S.kingStuck(START, 'b')).toBeNull();
  });
});

describe('captures and pawn moves', () => {
  it('Rxf3 leaves the c4 bishop unopposed, bearing on f7', () => {
    expect(S.bishopLeft('r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP3/2P2b2/PP4PP/RNB1QRK1 w kq - 0 10', 'Rxf3')).toMatchObject({ kind: 'unopposed', bishop: 'c4', squares: ['f7'] });
  });
  it('Bxe7 leaves them the bad c8 bishop', () => {
    expect(S.bishopLeft('r1br2k1/1pp1bppp/p1n1p3/3n2B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 w - - 1 13', 'Bxe7')).toMatchObject({ kind: 'bad', bishop: 'c8' });
  });
  it('…f6 leaves e6 with no pawn guard; …b5 is overextended; …c4 relieves d4', () => {
    expect(S.guardLost('r2rb1k1/2p1nppp/pp2p2q/3nN3/P2P4/1P1B1N1P/2P2PP1/R2QR1K1 b - - 5 20', 'f6')).toMatchObject({ left: 'e6' });
    expect(S.overextended('r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/5N2/PPP1BPPP/RNBQK2R b KQkq - 1 6', 'b5')).toMatchObject({ pawn: 'b5', hitFrom: 'a4' });
    expect(S.chainRelief('r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/3B1N2/PPP2PPP/RNBQK2R b KQkq - 3 5', 'c4')).toMatchObject({ base: 'd4', head: 'e5' });
    expect(S.guardLost(START, 'e4')).toBeNull();
    expect(S.overextended(START, 'e4')).toBeNull();
    expect(S.chainRelief(START, 'e4')).toBeNull();
  });
});

describe('the opening named on the move', () => {
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
  const board = (h: string): string => { const c = new Chess(); for (const s of h.split(' ')) c.move(s); return c.fen(); };
  it('…g6 heads for a King\'s Indian or a Grünfeld', () => {
    expect(openingRoadsAhead('d4 Nf6 c4 g6'.split(' '), board('d4 Nf6 c4 g6'), null)).toEqual({ kind: 'families', names: ["King's Indian Defense", 'Grünfeld Defense'] });
  });
  it('f3 sets up the Sämisch, by another move order', () => {
    const h = 'd4 Nf6 c4 g6 Nc3 Bg7 e4 O-O f3';
    expect(openingRoadsAhead(h.split(' '), board(h), "King's Indian Defense: Normal Variation")).toEqual({ kind: 'sets-up', name: "King's Indian Defense: Sämisch Variation" });
    expect(openingRoadsAhead('e4 e5 Nf3 Nc6 Bb5'.split(' '), board('e4 e5 Nf3 Nc6 Bb5'), 'Ruy Lopez')).toBeNull();
  });
  it('…Qd6 names the Gubinsky-Melts Defense of the Scandinavian', () => {
    const after = 'e4 d5 exd5 Qxd5 Nc3 Qd6'.split(' ');
    const { det, transposed } = openingNameForBoard(detectOpeningByOrder(after), board(after.join(' ')), after.length);
    expect(openingAnnouncementForGame(det, after, 'Scandinavian Defense: Mieses-Kotroc Variation', 'w', transposed)).toBe("It's the Gubinsky-Melts Defense of the Scandinavian Defense.");
  });
});

describe('fileTarget', () => {
  it('…f6 under the doubled rooks: a pawn no pawn can guard', () => {
    expect(S.fileTarget('2k1rrn1/ppqn1p1p/2pb2p1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 b - - 1 17', 'f6')).toMatchObject({ pawn: 'f6', heavy: 'f3' });
    expect(S.fileTarget(START, 'f3')).toBeNull();
  });
});
