// v6b F11 (Sicilian ply 44): an order point read from another top line is
// priced at the move's BEST line — after …Bxb4 the weak reply Rxd8 made
// …Bxb4 look two pawns better than …Qf6, the engine's best move.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { NO_PREV_CAPTURE } from './captureRun';
import { writerFor } from './writerRegister';
import { newLessonVoice } from './reviewMoveBriefing';

const FEN = 'bnBr1rk1/4bppp/1pq5/1N2pN2/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 6 22';
const uciOf = (fen: string, sans: string[]): string[] => { const c = new Chess(fen); return sans.map((s) => { const m = c.move(s); return `${m.from}${m.to}${m.promotion ?? ''}`; }); };
const after = (() => { const c = new Chess(FEN); c.move('Bxb4'); return c.fen(); })();
const qf6 = (() => { const c = new Chess(FEN); c.move('Qf6'); return c.fen(); })();
const facts = (bestCp: number) => {
  const reads = {
    before: [], passBefore: [], passAfter: [],
    after: [
      { rank: 1, evaluation: bestCp, mate: null, moves: uciOf(after, ['Nbd6', 'Rxd6', 'Ne7+', 'Kh8', 'Nxc6', 'Rxc6']) },
      { rank: 2, evaluation: 85, mate: null, moves: uciOf(after, ['Rd6', 'Qxe4', 'Qg5', 'Qxg2+', 'Qxg2', 'Bxg2']) },
      { rank: 3, evaluation: 75, mate: null, moves: uciOf(after, ['Rxd8', 'Rxd8', 'Qg5', 'Qf6', 'Nh6+', 'Kf8']) },
    ],
    followFirstMore: [{ uci: 'c6f6', line: { rank: 1, evaluation: 311, mate: null, moves: uciOf(qf6, ['Rxd8', 'Rxd8', 'Nxe7+', 'Qxe7', 'Bg4', 'Qxb4']) },
      xLine: { rank: 3, evaluation: 75, mate: null, moves: uciOf(after, ['Rxd8', 'Rxd8', 'Qg5', 'Qf6', 'Nh6+', 'Kf8']) } }],
  };
  return moveThoughtFacts({ register: 'review', soundPlies: new Set<number>(), unpricedCredit: 'refused', moveReads: writerFor('review').moveReads, namesPlayedMove: true, poolDepth: false, plainThreatsSeen: false, story: false, theory: true,
    fenBefore: FEN, san: 'Bxb4', prev: NO_PREV_CAPTURE, moverIsStudent: true, line: null, history: [], theirLast: null, reads, costCp: 0, tense: 'past', phrases: newLessonVoice().phrases } as never)
    .filter((f) => f.source === 'moveOrder').map((f) => f.text);
};

describe('the swapped order is priced at the move\'s best line', { timeout: 60000 }, () => {
  it('no "…Bxb4 first — …Qf6" when …Bxb4\'s best line is worse than …Qf6', () => {
    expect(facts(419).some((t) => /Bxb4 first|before …Qf6/.test(t))).toBe(false);
  });
  it('control: with …Bxb4 truly better (best line +0.50), the order is said', () => {
    expect(facts(50).some((t) => /Bxb4/.test(t) && /Qf6/.test(t))).toBe(true);
  });
});
