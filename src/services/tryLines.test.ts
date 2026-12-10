// tryLines: what a try leads to, on real boards of the Danya transcript gold
// (engine reads: src/test/fixtures/try-gold-reads.json, Stockfish depth 12).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { tryLines, type TryLine } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { WeighRead } from './weighedMoves';

const R = JSON.parse(readFileSync('src/test/fixtures/try-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
const on = (fen: string): TryLine[] => tryLines({ fen, reads: R[fen], rating: 1500, played: null });
const said = (fen: string, student: 'w' | 'b'): string[] => on(fen).map((t) => renderTryLine(t, student, 0));

// 475QvJRimkI: White to move, their bishop has just taken on f3.
const AFTER_BXF3 = 'r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP3/2P2b2/PP4PP/RNB1QRK1 w kq - 0 10';
// 6si_sctYAS0: Black to move after a4 hits b5 (their rook on a8 unguarded).
const AFTER_A4 = 'r1b1kbnr/p4ppp/1qn1p3/1p1pP3/P1pP4/1P3N2/2P1BPPP/RNBQK2R b KQkq - 0 8';
// 475QvJRimkI: White to move before Nd2 (…exd4 cxd4 would hand White d4+e4).
const BEFORE_ND2_AFTER = 'r3k2r/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 b kq - 4 12';

function boardAt(fen: string, path: readonly string[]): Chess {
  const c = new Chess(fen);
  for (const u of path) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c;
}

describe('tryLines', () => {
  it('gxf3: the pawn guards e4 and gets f4 ready against e5', () => {
    const s = said(AFTER_BXF3, 'w');
    expect(s).toContain('gxf3 puts a pawn where it guards your pawn on e4.');
    expect(s).toContain('gxf3 also gets the pawn ready for f4, hitting their pawn on e5.');
    // A recapture is winning the piece back, never winning it.
    expect(s).toContain('If gxf3, you win back their bishop on f3.');
    expect(s.some((x) => x.startsWith('If gxf3, you win their bishop'))).toBe(false);
  });

  it('…a6: taking back on b5 with the pawn drops the a8 rook, and …Bb7 guards it', () => {
    const s = said(AFTER_A4, 'b');
    expect(s).toContain('If …a6 axb5, taking back with …axb5 drops your rook on a8 to Rxa8.');
    expect(s).toContain('…Bb7 guards a8, and then …a6 holds: the line no longer wins your rook on a8.');
  });

  it('…exd4 cxd4 gives White two free centre pawns', () => {
    expect(said(BEFORE_ND2_AFTER, 'w').some((x) => x.includes('…exd4 cxd4') && x.includes('two pawns side by side in the centre, on d4 and e4'))).toBe(true);
  });

  it('every claim is true on its own board', () => {
    let checked = 0;
    for (const fen of Object.keys(R)) {
      for (const t of on(fen)) {
        const c = t.claim;
        if (c.kind === 'hits') {
          const b = boardAt(fen, [t.uci]);
          for (const u of c.targets) { expect(b.get(u.square)?.type).toBe(u.piece); expect(b.attackers(u.square, t.mover)).toContain(t.uci.slice(2, 4) as Square); checked += 1; }
        }
        if (c.kind === 'new-guard') {
          const b = boardAt(fen, [t.uci]);
          expect(b.attackers(c.guarded.square, t.mover)).toContain(c.guard.square);
          expect(new Chess(fen).attackers(c.guarded.square, t.mover)).toHaveLength(0);
          checked += 1;
        }
        if (c.kind === 'centre') {
          const b = boardAt(fen, t.pathUci);
          for (const s of c.squares) expect(b.get(s)).toEqual({ type: 'p', color: c.side });
          checked += 1;
        }
        if (c.kind === 'stuck' || c.kind === 'route') {
          const b = boardAt(fen, t.pathUci);
          const sq = c.kind === 'stuck' ? c.unit.square : c.to;
          expect(b.get(sq)).toBeTruthy();
          checked += 1;
        }
        if (c.kind === 'double-hit') {
          const b = boardAt(fen, t.pathUci);
          for (const u of c.targets) expect(b.get(u.square)?.color).toBe(u.color);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  }, 600_000);

  it('a quiet try with nothing in its line wins nothing', () => {
    // Qe1 (475QvJRimkI, Black's bishop pins the f3 knight): an unpin, no material.
    const fen = 'r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9';
    const qe1 = on(fen).filter((t) => t.name === 'Qe1');
    expect(qe1.some((t) => t.claim.kind === 'unpin')).toBe(true);
    expect(qe1.some((t) => t.claim.kind === 'wins')).toBe(false);
  });
});

// -FRuDd_oXz4 (Four Knights, after …Nf6): the line d4 …exd4 Nd5 gambits the
// pawn by choice; Nxd4 takes it straight back. A pawn the other side can take
// back at once is not won (the Review walk said "d4 …exd4 wins your pawn on
// d4 for them").
describe('tryLines: a capture the other side takes straight back wins nothing', () => {
  const FOUR_KNIGHTS = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4';
  const reads: WeighRead[] = [
    { evaluation: 10, mate: null, moves: ['f1b5', 'f8b4', 'e1g1', 'e8g8', 'b5c6', 'd7c6'], earlier: null },
    { evaluation: 0, mate: null, moves: ['d2d4', 'e5d4', 'c3d5', 'f8e7', 'f1c4', 'e8g8', 'e1g1'], earlier: null },
  ];
  it('d4 …exd4 is not said to win the pawn on d4', () => {
    const ts = tryLines({ fen: FOUR_KNIGHTS, reads, rating: 1500, played: null });
    expect(ts.some((t) => t.uci === 'd2d4' && t.claim.kind === 'wins' && !t.claim.back)).toBe(false);
    expect(ts.map((t) => renderTryLine(t, 'w', 0)).some((x) => /wins your pawn on d4|win your pawn on d4/.test(x))).toBe(false);
  });
});

describe('tryLines: a win back lost again at once, and en passant squares', () => {
  it('…Nxd5 cxd5 …Bxa1 wins nothing while bxa5 takes the knight', () => {
    // 0ipLPOAN_m8: Black's knight on a5 is hit by b4; …Bxa1 regains the rook
    // but bxa5 wins the knight back at once (depth 18: −231 for Black).
    const fen = 'r1bq1rk1/ppp1ppbp/3p1np1/n2P4/2P5/N4NP1/PP2PPBP/R1BQ1RK1 b - - 2 8';
    const reads: WeighRead[] = [
      { evaluation: 30, mate: null, moves: ['c7c6', 'd5c6', 'b7c6', 'f1d1', 'c8e6', 'c1d2'], earlier: null },
      { evaluation: 230, mate: null, moves: ['c8g4', 'b2b4', 'f6d5', 'c4d5', 'g7a1', 'c1g5', 'f8e8', 'd1d2'], earlier: null },
    ];
    const ts = tryLines({ fen, reads, rating: 1500, played: null }).filter((t) => t.uci === 'c8g4');
    expect(ts.some((t) => t.claim.kind === 'wins' && t.claim.gainer === 'b')).toBe(false);
  });
  it('an en passant capture names the square the pawn stood on', () => {
    // …f5 exf6: the pawn taken stood on f5, never f6.
    const fen = 'rnbqk2r/pppp1p1p/8/4P3/8/5Q2/PPPP1PPP/RNB1KBNR b KQkq - 0 5';
    const reads: WeighRead[] = [
      { evaluation: 300, mate: null, moves: ['f7f5', 'e5f6', 'd7d6', 'f1b5', 'c7c6', 'b5d3', 'b8d7'], earlier: null },
      { evaluation: 200, mate: null, moves: ['d7d6', 'e5d6', 'c7d6', 'f1b5', 'b8c6', 'g1e2'], earlier: null },
    ];
    const won = tryLines({ fen, reads, rating: 1500, played: null }).filter((t) => t.uci === 'f7f5' && (t.claim.kind === 'wins' || t.claim.kind === 'safe-grab'));
    expect(won.length).toBeGreaterThan(0);
    for (const t of won) if (t.claim.kind === 'wins' || t.claim.kind === 'safe-grab') expect(t.claim.unit.square).toBe('f5');
  });
});
