// THE GUARD BEHIND A RECAPTURE THAT LOSES (mirror -FRuDd_oXz4 #311): after …Rxg1+ Ke2 …Rxc1 Rxc1, taking back
// with …Qxc1 drops their queen, because your queen on f4 guards c1 — the guard is named with the loss.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import type { WeighRead } from './weighedMoves';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

describe('the guard behind a recapture that loses', () => {
  it('…Rxg1+ Ke2 …Rxc1 Rxc1 …Qxc1: your queen on f4 guards c1', () => {
    const fen = 'r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q2/3B4/P1P2P2/R1R2KNq b - - 2 26';
    const t = said(fen, [
      [292, ['g5g1', 'f1e2', 'g1c1', 'a1c1', 'h1h5', 'e2d2', 'd6e5', 'f4e4']],
      [410, ['h1g1', 'f1e2', 'g5e5', 'e2d2', 'g1g5', 'f4g5', 'e5g5', 'c1h1']],
      [477, ['h7h6', 'f1e2', 'd6e5', 'f4f3', 'h1h4', 'f3h3']],
    ], 'w');
    expect(t).toContain('If …Rxg1+ Ke2 …Rxc1 Rxc1, taking back with …Qxc1 drops their queen on c1 to Qxc1. Your queen on f4 guards c1.');
  });
  it('control: a loss on another square than the recapture (…a6 axb5 …axb5 Rxa8) names no guard', () => {
    const R = JSON.parse(readFileSync('src/test/fixtures/try-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
    const fen = 'r1b1kbnr/p4ppp/1qn1p3/1p1pP3/P1pP4/1P3N2/2P1BPPP/RNBQK2R b KQkq - 0 8';
    const t = tryLines({ fen, reads: R[fen], rating: 1500, played: null }).map((x) => renderTryLine(x, 'b', 0)).filter((x): x is string => !!x);
    const s = t.find((x) => x.startsWith('If …a6 axb5, taking back with …axb5'));
    expect(s).toBe('If …a6 axb5, taking back with …axb5 drops your rook on a8 to Rxa8.');
  });
});
