// The file the trades open (mirror 26ZXZEiudhA #135): after …c4, gxf5 …cxb3
// a3 …Rh4 fxg6 …Rxh3 leaves Black as far ahead as before, and …cxb3 opens the
// c-file onto their pawn on c3. Control: a settle with no pawn capture opens nothing.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r5k1/4p3/1p3bpp/3R1b2/1rp3P1/1NP2P1P/PK6/4R3 w - - 0 26';

describe('settles-ahead names the file the trades open', () => {
  it('…cxb3 opens the c-file onto c3', () => {
    // The bench's engine read of the board (depth 12).
    const L = (cp: number, moves: string): { evaluation: number; mate: null; moves: string[]; earlier: null } => ({ evaluation: cp, mate: null, moves: moves.split(' '), earlier: null });
    const reads = [
      L(-522, 'g4f5 c4b3 a2a3 b4h4 f5g6 h4h3 e1e3 g8g7 d5b5 h3h2 b2b3 h2h1'),
      L(-549, 'e1e3 b4a4 a2a3 c4b3 g4f5 a4a3 f5g6'),
      L(-557, 'd5e5 c4b3 a2b3 b4f4 g4f5 f4f3 e1e3 f3f5 e5f5 g6f5 e3e6'),
    ];
    const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.claim.kind === 'settles-ahead');
    expect(t).toBeDefined();
    const text = renderTryLine(t!, 'b', 'k');
    expect(text).toMatch(/…cxb3 opens the c-file onto their pawn on c3/);
  });
  it('control: a second c-pawn of theirs (c7) keeps the file shut', () => {
    const F2 = 'r5k1/2p1p3/1p3bpp/3R1b2/1rp3P1/1NP2P1P/PK6/4R3 w - - 0 26';
    const L = (cp: number, moves: string): { evaluation: number; mate: null; moves: string[]; earlier: null } => ({ evaluation: cp, mate: null, moves: moves.split(' '), earlier: null });
    const reads = [L(-522, 'g4f5 c4b3 a2a3 b4h4 f5g6 h4h3 e1e3 g8g7 d5b5 h3h2 b2b3 h2h1'), L(-549, 'e1e3 b4a4 a2a3 c4b3 g4f5 a4a3 f5g6'), L(-557, 'd5e5 c4b3 a2b3 b4f4 g4f5 f4f3 e1e3 f3f5 e5f5 g6f5 e3e6')];
    const t = tryLines({ fen: F2, reads, rating: 1500, played: null }).find((x) => x.claim.kind === 'settles-ahead');
    expect(t && renderTryLine(t, 'b', 'k')).not.toMatch(/opens the c-file/);
  });
});
