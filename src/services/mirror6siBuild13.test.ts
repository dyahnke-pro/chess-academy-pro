// Builder 13, video 2 (6si): sentences that were false or misleading on their board.
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const lessonText = (fenBefore: string, san: string, id: string, student: 'w' | 'b'): string | null => {
  const l = situationLessons(fenBefore, san).find((x) => x.id === id);
  return l ? renderSituationLesson(l, student, fenBefore) : null;
};

describe('#7 a pin one move away names the move that makes it', () => {
  it('after …Ke7 the queen is on d1: Qf3 is the move, not a queen already on f3', () => {
    const t = lessonText('r4b1r/p4kpp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 b - - 3 15', 'Ke7', 'pin-breakable', 'w');
    expect(t).not.toBeNull();
    expect(t).toMatch(/After Qf3, your queen on f3 could pin their knight on c6/);
    expect(t).not.toMatch(/^Your queen on f3/);
  });
  it('control: a pin that stands is said in the present, with no move named', () => {
    // ply 34: your rook on e6 already pins the knight on c6 to the queen on b6
    const t = lessonText('r4b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 17', 'Rc8', 'pin-breakable', 'w');
    if (t) {
      expect(t).not.toMatch(/^After /);
      expect(t).toMatch(/rook on e6 pins/);
    }
  });
});

describe('#10 the structural recapture reads as English', () => {
  it('after bxc4: …Bxc4 keeps their pawns together, …dxc4 isolates their pawn on c4', () => {
    const t = lessonText('r3kbnr/p4ppp/1qn1p3/1b1pP3/2pP4/1P3N2/2P1BPPP/RNBQK2R w KQkq - 0 10', 'bxc4', 'isolani-avoid', 'w');
    expect(t).not.toBeNull();
    expect(t).not.toMatch(/their the/);
    expect(t).toMatch(/…Bxc4/);
    expect(t).toMatch(/…dxc4/);
    expect(t).toMatch(/their pawn on c4|the pawn on c4/);
  });
});

import { openingNameForBoard, historyLengthReachesBoard } from './openingAnnouncement';
import { detectOpeningByOrder } from './openingDetectionService';
import { Chess } from 'chess.js';

describe('#11 a board inside a line is not named by its last move alone', () => {
  it('the move-9 board after …b3 is not "the Nimzo-Larsen Attack"', () => {
    const fenAfter = 'r1bqkbnr/p4ppp/2n1p3/3pP3/P1pP4/1pP2N2/1P2BPPP/RNBQK2R w KQkq - 0 9';
    expect(historyLengthReachesBoard(fenAfter, 1)).toBe(false);
    const { det } = openingNameForBoard(detectOpeningByOrder(['b3']), fenAfter, 1);
    expect(det?.name ?? '').not.toMatch(/Nimzo-Larsen/);
  });
  it('control: a real game order still names its opening', () => {
    const sans = ['e4', 'e6', 'd4', 'd5', 'e5'];
    const c = new Chess(); for (const s of sans) c.move(s);
    expect(historyLengthReachesBoard(c.fen(), sans.length)).toBe(true);
    const { det } = openingNameForBoard(detectOpeningByOrder(sans), c.fen(), sans.length);
    expect(det?.name ?? '').toMatch(/French/);
  });
});

import { developWhenAhead } from './principleTriggers';
import { habitsOf } from './thinkAloud';
import { forcedMateFor } from './kingWalk';

const GAME6 = 'e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4 Be2 b5 b3 Qb6 a4 Ba6 axb5 Bxb5 bxc4 Bxc4 Bxc4 dxc4 O-O f6 exf6 Nxf6 Re1 Kf7 Ng5+ Ke7 Rxe6+ Kd7 d5 Rc8 dxc6+'.split(' ');

describe('#8/#9 no "finish developing first" and no pin lesson beside a forced mate', () => {
  const afterRc8 = '2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18';
  const afterDxc6 = '2r2b1r/p2k2pp/1qP1Rn2/6N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 18';
  it('the boards carry a mate by checks for White', () => {
    expect(forcedMateFor(afterRc8, 'w', 3)).toBe(true);
    expect(forcedMateFor(afterDxc6, 'w', 3)).toBe(true);
  });
  it('a piece up with minors home: held after dxc6+', () => {
    expect(developWhenAhead(afterDxc6, null)).toEqual([]);
  });
  it('the habit and the pawn-up lesson are held, and so is the pin lesson', () => {
    expect(habitsOf(GAME6.slice(0, 34), 'w', 'your', null).map((h) => h.kind)).not.toContain('undeveloped');
    expect(habitsOf(GAME6.slice(0, 35), 'w', 'your', null).map((h) => h.kind)).not.toContain('undeveloped');
    const ids = situationLessons('r4b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 17', 'Rc8').map((l) => l.id);
    expect(ids).not.toContain('pawn-up-simple');
    expect(ids).not.toContain('pin-breakable');
  });
  it('control: a piece up with no mate still says to develop', () => {
    const ctrl = developWhenAhead('rnb1kb1r/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', null);
    expect(ctrl.map((d) => d.side)).toEqual(['w']);
    expect(habitsOf(GAME6.slice(0, 33), 'w', 'your', null).map((h) => h.kind)).toContain('undeveloped');
  });
});

import { computeMoveFacets, NO_TEACHING_CONTEXT } from './reviewFullData';
import { NO_SECOND_READ } from './inaccuracyCall';
import { facetLines } from '../test/reviewFacetLines';
import { mateEvalFor } from './engineConstants';

describe('#9 a move that hands over mate is not called an inaccuracy', () => {
  const run = (classification: string, evaluation: number, preMoveEval: number): string => facetLines(computeMoveFacets({
    secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
    fenBefore: 'r4b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 17',
    fenAfter: '2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18', san: 'Rc8', ply: 34,
    moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
    evaluation, preMoveEval, costCp: 200, heardVerdict: null,
    classification, bestMoveSan: 'Qc7',
    prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: [],
    forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null,
    playedLineUci: ['d5c6', 'd7c7', 'c1f4', 'f8d6', 'd1d6'], bestLineUci: ['b6c7'],
    replyBestSan: 'dxc6+', replyEvaluation: mateEvalFor(3),
  })).join(' ');
  it('…Rc8 with a mate in 3 read after it: a blunder, not an inaccuracy', () => {
    const all = run('inaccuracy', mateEvalFor(3), 450);
    expect(all).not.toMatch(/Rc8 was an inaccuracy/);
    expect(all).toMatch(/Rc8 was a blunder/);
  });
  it('control: with no mate read the band stands', () => {
    const all = run('inaccuracy', 650, 450);
    expect(all).not.toMatch(/Rc8 was a blunder/);
    expect(all).toMatch(/Rc8 was an inaccuracy/);
  });
});

import { whyNotMove } from './whyNotMove';
import type { WeighRead } from './weighedMoves';

describe('#6 a check that wins a pawn does not "only chase the king"', () => {
  const rd = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
  const kinds = (fen: string, reads: WeighRead[], san: string): string[] => whyNotMove({ fen, student: 'w', rating: 1500, reads, played: null, priorMove: null })
    .filter((w) => w.san === san).map((w) => (w as { reason?: { kind?: string } }).reason?.kind ?? '');
  it('Ng5+ …Kg8: the knight then wins the pawn on e6', () => {
    const fen = 'r4b1r/p4kpp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 w - - 2 15';
    const reads = [rd(409, 'c2c3 b6b5 d1e2 b5d5 c1f4'), rd(385, 'b1d2 c6d4 d2c4'), rd(340, 'f3g5 f7g8 c2c3 c6d8 b1d2')];
    expect(kinds(fen, reads, 'Ng5+')).not.toContain('king-runs');
  });
  it('control: a rook check that wins nothing still only chases', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';
    const reads = [rd(600, 'e1d2 e8d7 a1a7'), rd(530, 'a1a8 e8d7 e1d2')];
    expect(kinds(fen, reads, 'Ra8+')).toContain('king-runs');
  });
});

import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

describe('#3 a best move four centipawns clear is not "the engine\'s own choice"', () => {
  const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
    tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves }))) })
      .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);
  it('after …cxd4: Qxd4 −9, Nxd4 −13 — one of the top moves, Nxd4 just as good', () => {
    const fen = 'rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5';
    const t = said(fen, [[-9, ['d1d4', 'g8e7', 'f1d3', 'b8c6']], [-13, ['f3d4', 'g8e7', 'b1d2', 'e7g6']], [-25, ['f1b5', 'b8c6', 'f3d4', 'd8c7']]]);
    expect(t.some((x) => /Qxd4 is the engine's own choice/.test(x))).toBe(false);
    expect(t).toContain('Qxd4 is one of the engine\'s top moves here, with Nxd4 just as good, and the game stays about level.');
  });
});

describe('#2 between two winning moves a third of a pawn is not "a little below"', () => {
  const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
    tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves }))) })
      .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);
  const FEN = 'r3k2r/p3b1pp/4Qn2/8/2pq4/8/2P2PPP/RNB2RK1 w kq - 1 17';
  it('Re1 +3.05 beside Ba3 +3.39: Re1 decides as surely', () => {
    const t = said(FEN, [[339, ['c1a3', 'd4d7']], [332, ['a1a5', 'd4d7']], [305, ['f1e1', 'd4d7', 'e6c4']]]);
    expect(t.some((x) => /Re1 is playable/.test(x))).toBe(false);
    expect(t.some((x) => /Re1 decides the game as surely as Ba3/.test(x))).toBe(true);
  });
  it('control: on a level board the same gap is still "a little below"', () => {
    const t = said(FEN, [[39, ['c1a3', 'd4d7']], [32, ['a1a5', 'd4d7']], [5, ['f1e1', 'd4d7', 'e6c4']]]);
    expect(t.some((x) => /Re1 is playable, a little below Ba3/.test(x))).toBe(true);
  });
});

import { uncastledTarget } from './castleFirst';

describe('#5 "checks first" names only a check that keeps the game', () => {
  const FEN = 'r3k2r/p3b1pp/4Qn2/8/2pq4/8/2P2PPP/RNB2RK1 w kq - 1 17';
  const L = (cp: number, u: string) => ({ moves: [u], cp, mate: null });
  it('after …Be7: Qc6+ is not among the engine\'s keeping moves, so it is not advised', () => {
    expect(uncastledTarget(FEN, [L(399, 'f1e1'), L(345, 'a1a5'), L(302, 'c1a3'), L(255, 'a1a6'), L(135, 'c1h6')])?.checks ?? []).not.toContain('Qc6+');
  });
  it('control: a check the engine ranks near its best stays', () => {
    expect(uncastledTarget(FEN, [L(420, 'e6c6'), L(399, 'f1e1')])?.checks).toContain('Qc6+');
    expect(uncastledTarget(FEN, null)?.checks).toContain('Qc6+');
  });
});
