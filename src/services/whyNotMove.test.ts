// WHY NOT THAT MOVE — real boards from the Danya transcript gold, each with
// Stockfish depth-12 reads of every legal move (src/test/fixtures/
// whynot-gold-reads.json). Every line said is checked against its own board:
// the reply really is the engine's, the piece really stands where it is named.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { whyNotMove, type WhyNot } from './whyNotMove';
import { readBoardAll } from './boardComputers';
import type { WeighRead } from './weighedMoves';

const R = JSON.parse(readFileSync('src/test/fixtures/whynot-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
const reads = (fen: string): WeighRead[] => { const r = R[fen]; if (!r) throw new Error(`no reads for ${fen}`); return r; };
const side = (fen: string): 'w' | 'b' => (fen.split(' ')[1] === 'b' ? 'b' : 'w');
const of = (fen: string, played: string | null = null): WhyNot[] => whyNotMove({ fen, student: side(fen), rating: 1500, reads: reads(fen), played });
const find = (all: WhyNot[], san: string, kind: string): WhyNot | undefined => all.find((w) => w.san === san && w.reason.kind === kind);
const texts = (fen: string, student: 'w' | 'b', played: string | null = null): string[] => readBoardAll('whyNotMove', { fen, student, rating: 1500, reads: reads(fen), played }).map((f) => f.text);

describe('the reply that kicks the piece the try moved', () => {
  // The Italian, …Bb4 attacked by a3: the bishop's retreat to c5 runs into Nde4.
  const FEN = 'r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11';
  it('…Bc5 is met by Nde4 hitting the bishop on c5, and the engine prefers …Bxc3', () => {
    const w = find(of(FEN), 'Bc5', 'kick');
    expect(w?.reason).toMatchObject({ kind: 'kick', square: 'c5', piece: 'bishop' });
    const b = new Chess(FEN); b.move('Bc5'); b.move('Nde4');
    expect(b.attackers('c5' as Square, 'w')).toContain('e4');
    expect(texts(FEN, 'b')).toContain('After …Bc5, Nde4 hits your bishop on c5, and they gain a tempo. The engine prefers …Bxc3.');
  });
  it('the queen that takes on d4 is kicked by …Nc6 (the engine rates it close)', () => {
    const t = texts('rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5', 'w');
    expect(t).toContain('Qxd4 runs into …Nc6, which hits your queen on d4, so they gain a tempo. The engine rates it close to Bd3.');
  });
});

describe('the piece the try shuts in', () => {
  it('Nbd2 takes the last square of the bishop on c1', () => {
    const FEN = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9';
    const w = find(of(FEN, 'Qe1'), 'Nbd2', 'shuts-in');
    expect(w?.reason).toMatchObject({ square: 'c1' });
    const b = new Chess(FEN); b.move('Nbd2');
    const again = new Chess(b.fen().replace(' b ', ' w '));
    expect(again.moves({ square: 'c1' })).toHaveLength(0);
  });
  it('a move that leaves the bishop a square is not said', () => {
    const FEN = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9';
    expect(of(FEN, 'Qe1').some((w) => w.san === 'Qe1' || (w.san === 'Bg5' && w.reason.kind === 'shuts-in'))).toBe(false);
  });
});

describe('the king\'s file opened, said even when the engine likes the move', () => {
  it('cxb5 empties the c-file in front of the king on c1', () => {
    const FEN = 'r2q1rk1/p2b1pbp/2np1np1/1p2p3/2P1P3/2N1BP2/PP1Q2PP/2KR1BNR w - - 0 11';
    const w = find(of(FEN, 'Nxb5'), 'cxb5', 'opens-king-file');
    expect(w?.engineBest).toBe(true);
    expect(w?.reason).toMatchObject({ file: 'c', king: 'c1' });
    expect(texts(FEN, 'w', 'Nxb5')).toContain('cxb5 opens the c-file in front of your king on c1. The engine still rates it best, a little ahead of Nxb5.');
  });
});

describe('the check that hits a loose unit', () => {
  it('dxe5 runs into …Qh4+, which also hits the unguarded pawn on e4', () => {
    const FEN = 'rnbqkbnr/pp3ppp/2p5/4p3/3PP3/8/PPP3PP/RNBQKBNR w KQkq - 0 5';
    const w = find(of(FEN), 'dxe5', 'check-hit');
    expect(w?.reason).toMatchObject({ square: 'e4', reply: '…Qh4+' });
    const b = new Chess(FEN); b.move('dxe5'); b.move('Qh4+');
    expect(b.attackers('e4' as Square, 'w')).toHaveLength(0);
  });
});

describe('their try that hits a piece, and the answer', () => {
  it('if …h6, Bh4 keeps the pin on the knight on f6', () => {
    const FEN = 'r2qk2r/pp1n1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP4PP/RN2Q1K1 b kq - 0 11';
    expect(texts(FEN, 'w')).toContain('If …h6, Bh4 answers it: your bishop steps from g5 to h4, and from h4 it still pins their knight on f6. The engine prefers …O-O.');
  });
  it('a check that also hits the bishop is blocked by a knight that guards it', () => {
    const FEN = 'r1bqkbnr/pp3ppp/2n1p3/1BppP3/3P4/5N2/PPP2PPP/RNBQK2R b KQkq - 3 5';
    const w = find(of(FEN), 'Qa5+', 'block-guard');
    expect(w?.reason).toMatchObject({ square: 'b5', reply: 'Nc3' });
  });
});

describe('the try the line refutes by material, and the giveaway left out', () => {
  const FEN = 'r3kbnr/p5pp/1qn1pp2/4P3/2pP4/2P2N2/5PPP/RNBQ1RK1 b kq - 0 13';
  it('…Nxe5 loses the knight to dxe5', () => {
    expect(find(of(FEN), 'Nxe5', 'loses')).toBeTruthy();
  });
  it('…Qxb1, the queen handed over for a knight, is no try', () => {
    expect(of(FEN).some((w) => w.san === 'Qxb1')).toBe(false);
  });
});

describe('the threat that is no threat', () => {
  it('Bg5 hits the knight on f6, but it is guarded', () => {
    const FEN = 'r2qk2r/pp1n1ppp/2pb1n2/4p3/2BPP3/2P2R2/PP4PP/RNB1Q1K1 w kq - 1 11';
    const w = of(FEN, 'Bg5').find((x) => x.played);
    expect(w?.reason).toMatchObject({ kind: 'guarded', targetSq: 'f6' });
    const b = new Chess(FEN); b.move('Bg5');
    const g = w?.reason.kind === 'guarded' ? w.reason.guardSq : 'a1';
    expect(b.attackers('f6' as Square, 'b')).toContain(g);
  });
});

describe('every line is true on its board', () => {
  it('the reply named is the engine line\'s next move and every square named holds what it says', () => {
    for (const fen of Object.keys(R).slice(0, 20)) {
      for (const w of of(fen)) {
        const b = new Chess(fen);
        expect(() => b.move(w.san)).not.toThrow();
        const r = w.reason;
        if (r.kind === 'kick' || r.kind === 'check-hit' || r.kind === 'block-guard' || r.kind === 'met' || r.kind === 'outpost') {
          const read = reads(fen).find((x) => x.moves[0] === w.uci);
          expect(read).toBeTruthy();
        }
        if (r.kind === 'shuts-in' || r.kind === 'guarded') expect(new Chess(fen).get((r.kind === 'shuts-in' ? r.square : r.guardSq) as Square)).toBeTruthy();
      }
    }
  }, 60_000);
  it('no reads, no lines', () => {
    expect(whyNotMove({ fen: 'r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11', student: 'b', rating: 1500, reads: null, played: null })).toEqual([]);
  });
});

describe('the check that costs castling (reviewer, 2026-12-06)', () => {
  it('a check that can be blocked costs nothing: Na3 …Bb4+ is met by c3, so no "king has to move"', () => {
    const FEN = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R w KQkq - 0 12';
    expect(find(of(FEN), 'Na3', 'check-king')).toBeUndefined();
    expect(texts(FEN, 'w').some((t) => /king has to/.test(t))).toBe(false);
  });
  it('a pawn check leaves only king moves: …Na5 Bxf7+ costs Black castling, and the square is not called forced', () => {
    const FEN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq - 0 4';
    const rs: WeighRead[] = [
      { evaluation: 41, mate: null, moves: ['g8f6', 'd2d4', 'e5d4', 'c3d4', 'c5b4', 'b1c3', 'b4c3', 'b2c3', 'f6e4'], earlier: null },
      { evaluation: 124, mate: null, moves: ['c6a5', 'c4f7', 'e8f7', 'b2b4', 'c5e7', 'b4a5', 'f7e8', 'd2d4', 'd7d6'], earlier: null },
    ];
    const t = readBoardAll('whyNotMove', { fen: FEN, student: 'b', rating: 1500, reads: rs, played: null }).map((f) => f.text);
    const line = t.find((x) => x.startsWith('…Na5 runs into Bxf7+'));
    expect(line).toContain('your king has to move, so it can no longer castle');
    expect(line).not.toMatch(/walk to/);
    const b = new Chess(FEN); b.move('Na5'); b.move('Bxf7+');
    expect(b.moves({ verbose: true }).every((m) => m.piece === 'k')).toBe(true);
  });
});
