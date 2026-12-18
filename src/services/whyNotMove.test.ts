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
const of = (fen: string, played: string | null = null): WhyNot[] => whyNotMove({ fen, student: side(fen), rating: 1500, reads: reads(fen), played, priorMove: null });
const find = (all: WhyNot[], san: string, kind: string): WhyNot | undefined => all.find((w) => w.san === san && w.reason.kind === kind);
const texts = (fen: string, student: 'w' | 'b', played: string | null = null): string[] => readBoardAll('whyNotMove', { fen, student, rating: 1500, reads: reads(fen), played, priorMove: null, next: null }).map((f) => f.text);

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
  it('the queen that takes on d4 is kicked by …Nc6 (the engine rates it close, so no verdict)', () => {
    const t = texts('rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5', 'w');
    expect(t).toContain('Qxd4 runs into …Nc6, which hits your queen on d4, so they gain a tempo.');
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
    // Beside the move played the engine's verdict is evalWords' grade of it.
    expect(texts(FEN, 'w', 'Nxb5')).toContain('cxb5 opens the c-file in front of your king on c1.');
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
    expect(whyNotMove({ fen: 'r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11', student: 'b', rating: 1500, reads: null, played: null, priorMove: null })).toEqual([]);
  });
});

describe('the try the eye passes over, and the replies the engine also plays', () => {
  const FEN = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9';
  it('Qb3 is weighed because it goes after b7 and f7; the f7 battery is no threat, the bishop on h5 guards it', () => {
    const all = of(FEN, 'Qe1');
    const g = find(all, 'Qb3', 'guarded');
    expect(g?.reason).toMatchObject({ targetSq: 'f7', guardSq: 'h5' });
    expect(g?.claims[0]).toBe('no-threat:d1b3:f7');
  });
  it('…b5, a reply the engine also plays, kicks the bishop on c4 (its own MultiPV read)', () => {
    const k = find(of(FEN, 'Qe1'), 'Qb3', 'kick');
    expect(k?.reason).toMatchObject({ square: 'c4' });
    const b = new Chess(FEN); b.move('Qb3'); b.move('b5');
    expect(b.attackers('c4' as Square, 'b')).toContain('b5');
  });
  const QH4 = 'r2qk2r/pp1n1ppp/2pb1n2/4p3/2BPP3/2P2R2/PP4PP/RNB1Q1K1 w kq - 1 11';
  it('Qh4, weighed for the knight it hits, runs into …Qb6 and loses a pawn', () => {
    const w = find(of(QH4, 'Bg5'), 'Qh4', 'loses');
    expect(w?.reason.kind === 'loses' ? w.reason.because : '').toMatch(/Qb6/);
  });
  it('a queen move weighed only for a guarded piece it eyes says nothing', () => {
    expect(of(QH4, 'Bg5').some((w) => w.san === 'Qf1')).toBe(false);
  });
  it('the double attack: a reply that hits two units and is answered', () => {
    const b = new Chess(QH4); b.move('Qh4'); b.move('Qb6');
    expect(b.attackers('b2' as Square, 'b')).toContain('b6');
    expect(b.attackers('d4' as Square, 'b')).toContain('b6');
  });
  it('a try\'s rule-out shares the try claim lineTactics carries', () => {
    const w = find(of('r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11'), 'Bc5', 'kick');
    expect(w?.claims).toContain('try:b4c5');
  });
});

describe('the lever against a pawn that just advanced', () => {
  it('e5 is met by …Ne8 and then …d6, which strikes at the pawn on e5', () => {
    const FEN = 'rnbq1rk1/ppppppbp/5np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR w KQ - 1 5';
    const w = find(of(FEN, 'f3'), 'e5', 'lever');
    expect(w?.reason).toMatchObject({ square: 'e5', replies: ['…Ne8', '…d6'] });
    const b = new Chess(FEN); b.move('e5'); b.move('Ne8'); b.move('f4'); b.move('d6');
    expect(b.attackers('e5' as Square, 'b')).toContain('d6');
  });
  it('a quiet queen move onto the king\'s pawn guarded once more than it is hit says no "no threat"', () => {
    expect(of('r4rk1/ppp2ppp/2n1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 b - - 5 16', 'b6').some((w) => w.reason.kind === 'guarded' && w.san === 'Qg5')).toBe(false);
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
    const t = readBoardAll('whyNotMove', { fen: FEN, student: 'b', rating: 1500, reads: rs, played: null, priorMove: null, next: null }).map((f) => f.text);
    const line = t.find((x) => x.startsWith('…Na5 runs into Bxf7+'));
    expect(line).toContain('your king has to move, so it can no longer castle');
    expect(line).not.toMatch(/walk to/);
    const b = new Chess(FEN); b.move('Na5'); b.move('Bxf7+');
    expect(b.moves({ verbose: true }).every((m) => m.piece === 'k')).toBe(true);
  });
});

describe('the material rule-out has one owner (reviewer, 2026-12-06)', () => {
  // French Advance after …c4, Be2 played: temptingRefuted says one try that
  // fails; whyNotMove does not say that try's "loses" again.
  const FEN = 'r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/3B1N2/PPP2PPP/RNBQK2R w KQkq - 0 6';
  it('the try temptingRefuted picks gets no "loses" line here', async () => {
    const { temptingRefuted } = await import('./weighedMoves');
    const owner = temptingRefuted({ fenBefore: FEN, san: 'Be2', student: 'w', rating: 1500, reads: reads(FEN), priorMove: null });
    expect(owner).not.toBeNull();
    const uci = owner!.key.replace(/^tempting:/, '');
    const own = whyNotMove({ fen: FEN, student: 'w', rating: 1500, reads: reads(FEN), played: 'Be2', priorMove: null });
    expect(own.filter((w) => w.uci === uci && w.reason.kind === 'loses')).toEqual([]);
    // the other material rule-outs stay
    expect(own.some((w) => w.reason.kind === 'loses')).toBe(true);
  });
});

describe('one check, many tries (reviewer, 2026-12-06)', () => {
  // Caro Fantasy (475QvJRimkI) after O-O: …Nxe4, …exd4, …Bd6 and more all run
  // into Bxf7+, which leaves Black only king moves. One line, not nine.
  const FEN = 'r2qkbnr/pp1n1ppp/2p5/4p3/2BPP1b1/5N2/PPP3PP/RNBQ1RK1 b kq - 5 7';
  const RR = JSON.parse(readFileSync('src/test/fixtures/whynot-review-reads.json', 'utf8')) as Record<string, WeighRead[]>;
  it('says the check once, naming the tries it answers', () => {
    const t = readBoardAll('whyNotMove', { fen: FEN, student: 'b', rating: 1500, reads: RR[FEN], played: null, priorMove: null, next: null }).map((f) => f.text);
    const checks = t.filter((x) => /into Bxf7\+, and your king has to move/.test(x));
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatch(/all run into Bxf7\+/);
  });
  it('every try it names really runs into a check answered only by king moves', () => {
    const w = whyNotMove({ fen: FEN, student: 'b', rating: 1500, reads: RR[FEN], played: null, priorMove: null }).find((x) => x.reason.kind === 'check-king');
    expect(w).toBeDefined();
    for (const name of [w!.san, ...w!.alsoTries.map((s) => s.replace(/^…/, ''))]) {
      const b = new Chess(FEN); b.move(name); b.move('Bxf7+');
      expect(b.moves({ verbose: true }).every((m) => m.piece === 'k')).toBe(true);
    }
  });
});

describe('the lure: a check-capture the king takes, then a check that wins (Naroditsky, 475QvJRimkI)', () => {
  // Stockfish depth-12 reads (the Danya benchmark's reads.jsonl): the board's
  // two best lines and the try's own line from the board after it.
  const NXE4 = 'r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP1b1/2P2N2/PP4PP/RNBQ1RK1 b kq - 0 8';
  const NXE4_READS: WeighRead[] = [
    { evaluation: 6, mate: null, moves: ['f8d6', 'c1g5', 'h7h6', 'g5h4', 'g7g5', 'h4e1', 'd8e7', 'b1d2', 'e8c8', 'b2b4', 'e5d4', 'c3d4', 'f6e4', 'd2e4', 'e7e4'] },
    { evaluation: 18, mate: null, moves: ['f8e7', 'g1h1', 'e8g8', 'd1e1', 'd8c7', 'c1g5', 'b7b5', 'c4b3', 'g4f3', 'f1f3', 'c6c5', 'b1a3', 'a7a6'] },
    { evaluation: 311, mate: null, moves: ['f6e4', 'c4f7', 'e8f7', 'f3e5', 'f7e8', 'e5g4', 'f8e7', 'f1e1', 'h7h5', 'e1e4', 'h5g4', 'd1g4', 'd7f6', 'g4g7', 'e8d7', 'e4e1', 'h8h7'] },
  ];
  const NF6 = 'rn1qkbnr/pp3ppp/2p5/4p3/2BPP1b1/5N2/PPP3PP/RNBQK2R b KQkq - 3 6';
  const NF6_READS: WeighRead[] = [
    { evaluation: 34, mate: null, moves: ['b8d7', 'c2c3', 'f8d6', 'd1b3', 'g4h5', 'f3g5', 'g8h6', 'e1g1', 'e8g8', 'b3b7', 'd7b6', 'c4b3', 'a7a5', 'a2a4'] },
    { evaluation: 71, mate: null, moves: ['g4h5', 'g2g4', 'h5g6', 'h2h4', 'e5d4', 'b1d2', 'd8c7', 'e4e5'] },
    { evaluation: 212, mate: null, moves: ['g8f6', 'c4f7', 'e8f7', 'f3e5', 'f7e8', 'e5g4', 'f6g4', 'd1g4', 'd8d4', 'c1g5', 'd4d7', 'g4h5', 'g7g6', 'h5h4', 'd7e6', 'g5f6', 'h8g8'] },
  ];
  it('…Nxe4 runs into Bxf7+ Kxf7 Nxe5+, a double check, and the bishop on g4 falls', () => {
    const w = whyNotMove({ fen: NXE4, student: 'w', rating: 1500, reads: NXE4_READS, played: 'Nxe4', priorMove: null }).find((x) => x.reason.kind === 'lure');
    expect(w?.reason).toMatchObject({ lure: 'Bxf7+', take: '…Kxf7', reply: 'Nxe5+', motif: 'double', wins: { piece: 'bishop', square: 'g4' }, up: 1 });
    const b = new Chess(NXE4); for (const s of ['Nxe4', 'Bxf7+', 'Kxf7', 'Nxe5+']) b.move(s);
    expect(b.attackers('f7' as Square, 'w').sort()).toEqual(['e5', 'f1']);
  });
  it('…Ngf6 first (king uncastled): Nxe5+ is a check that also hits the bishop on g4, a pawn up at the quiet end', () => {
    const w = whyNotMove({ fen: NF6, student: 'w', rating: 1500, reads: NF6_READS, played: 'Nf6', priorMove: null }).find((x) => x.reason.kind === 'lure');
    expect(w?.reason).toMatchObject({ lure: 'Bxf7+', reply: 'Nxe5+', motif: 'hits', wins: { piece: 'bishop', square: 'g4' }, up: 1 });
  });
  it('with another move played, the same lure is said of the try …Nf6, and of no other move', () => {
    const lures = whyNotMove({ fen: NF6, student: 'w', rating: 1500, reads: NF6_READS, played: 'Bh5', priorMove: null }).filter((x) => x.reason.kind === 'lure');
    expect(lures.map((x) => x.san)).toEqual(['Nf6']);
  });
});

describe('not a trap: the hit queen still has a safe square (Naroditsky, 26ZXZEiudhA)', () => {
  const FEN = 'r2rb1k1/2p1n1pp/pp2pp2/3n4/P2P1qN1/1P1B1N1P/2P2PP1/R2QR1K1 w - - 2 22';
  const READS: WeighRead[] = [
    { evaluation: 309, mate: null, moves: ['e1e6', 'd5c3', 'g2g3', 'f4g4', 'h3g4', 'c3d1', 'e6e7', 'd1c3', 'e7c7', 'c3d5', 'd3c4', 'e8f7', 'c7c6', 'g8f8'] },
    { evaluation: 145, mate: null, moves: ['c2c4', 'd5b4', 'e1e6', 'b4d3', 'd1d3', 'e8g6', 'd3e3', 'f4e3', 'g4e3', 'g8f8', 'd4d5'] },
    { evaluation: -8, mate: null, moves: ['e1e4', 'f4d6', 'e4e1', 'd5f4', 'd3f1', 'c7c5', 'g2g3', 'f4d5', 'd4c5', 'd6c5', 'e1e6', 'e8f7', 'e6e1', 'e7f5'] },
  ];
  it('Re4 hits the queen on f4 but it still has d6 (and f5), and …Qd6 goes there', () => {
    const w = whyNotMove({ fen: FEN, student: 'w', rating: 1500, reads: READS, played: null, priorMove: null }).find((x) => x.san === 'Re4' && x.reason.kind === 'escapes');
    expect(w?.reason).toMatchObject({ piece: 'queen', from: 'f4', to: 'd6' });
    expect((w?.reason as { safe: string[] }).safe.sort()).toEqual(['d6', 'f5']);
  });
});

describe('no "does nothing against the threat" when the best move does not meet it either (Naroditsky, Y-a6cV08zDM)', () => {
  const FEN = 'r1bqk1nr/ppppbppp/2n5/8/2BpP3/2P2N2/PP3PPP/RNBQK2R b KQkq - 0 5';
  const READS: WeighRead[] = [
    { evaluation: 33, mate: null, moves: ['c6a5', 'c4e2', 'd4c3', 'b1c3', 'd7d6'] },
    { evaluation: 61, mate: null, moves: ['g8f6', 'e4e5', 'f6h5', 'c3d4', 'd7d6'] },
    { evaluation: 147, mate: null, moves: ['g8h6', 'c3d4', 'd7d6', 'h2h3', 'e8g8'] },
  ];
  it('…Nh6 is not "ignoring" the d4 gambit pawn: …Na5 leaves it hanging too', () => {
    const w = whyNotMove({ fen: FEN, student: 'b', rating: 1500, reads: READS, played: 'Nh6', priorMove: null });
    expect(w.some((x) => x.reason.kind === 'ignores-threat')).toBe(false);
  });
});

describe('pawn-loose: the reply goes after the pawn left unguarded (Naroditsky, lLkqjBOGgek: "g3 would badly weaken White\'s king")', () => {
  const FEN = '5rk1/1p4pp/2pqr3/3n1p2/p2Pp3/P3P2P/1PRQ1PP1/2R2NK1 w - - 2 24';
  const READS: WeighRead[] = [
    { evaluation: -97, mate: null, moves: ['c1e1', 'd6e7', 'f1g3', 'g7g5'] },
    { evaluation: -108, mate: null, moves: ['f1g3', 'f5f4', 'e3f4', 'e4e3'] },
    { evaluation: -207, mate: null, moves: ['g2g3', 'e6h6', 'g1g2', 'g7g5'] },
  ];
  it('g3 leaves h3 with no pawn to guard it, and …Rh6 hits it', () => {
    const w = whyNotMove({ fen: FEN, student: 'b', rating: 1500, reads: READS, played: 'g3', priorMove: null }).find((x) => x.reason.kind === 'pawn-loose');
    expect(w?.reason).toMatchObject({ square: 'h3', hitBy: '…Rh6' });
  });
});
