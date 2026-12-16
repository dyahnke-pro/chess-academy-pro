import { describe, it, expect } from 'vitest';
import { leadUpWords } from './exchangeLedger';
import { renderSimplifyAhead } from './teachingSentence';
import { simplifyAhead } from './simplifyAhead';

// The lead a side holds is named from the pieces on the board, never from a
// point total (mirror 1671V8LrEwk: three pawns up was said as "a piece up",
// the exchange and three pawns as "a rook up").
describe('leadUpWords', () => {
  it('the exchange and three pawns (1671V8LrEwk ply 45)', () => {
    expect(leadUpWords('r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23', 'b')).toBe('the exchange and three pawns');
  });
  it('three pawns, not a piece (1671V8LrEwk, after …Qxc3 Rxb7 …Qxa3)', () => {
    expect(leadUpWords('r4rk1/pRp2ppp/2n1b3/3p4/8/q4N2/5PPP/3QRBK1 w - - 0 18', 'b')).toBe('three pawns');
  });
  it('a plain extra piece is named', () => {
    expect(leadUpWords('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1', 'w')).toBe('a knight');
  });
  it('a bishop for a knight cancels', () => {
    expect(leadUpWords('4k3/3n4/8/8/8/8/P7/2B1K3 w - - 0 1', 'w')).toBe('a pawn');
  });
  it('a mix that is not plainly extra is said in pawns\' worth', () => {
    expect(leadUpWords('4k3/pp6/8/8/8/8/8/2N1K3 w - - 0 1', 'w')).toBe("a pawn's worth");
  });
  it('nothing when the side is not ahead', () => {
    expect(leadUpWords('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1', 'b')).toBeNull();
  });
});

describe('trade when ahead says the real lead', () => {
  it('1671V8LrEwk ply 45: the exchange and three pawns, never "a rook up"', () => {
    const fen = 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N1P/5PP1/1Q2RBK1 b - - 0 23';
    const sa = simplifyAhead(fen);
    expect(sa).not.toBeNull();
    const text = renderSimplifyAhead({ mine: true, lead: sa!.lead, leadWords: sa!.leadWords, trades: sa!.trades.map((x) => `…${x}`), queenTrade: sa!.queenTrade });
    expect(text).toMatch(/the exchange and three pawns/i);
    expect(text).not.toMatch(/a rook up/);
  });
});

describe('the situation lesson names the exchange', () => {
  it('1671V8LrEwk ply 45: the exchange and three pawns, not "5 points of material"', async () => {
    const { leadWords } = await import('./situationLesson');
    const { Chess } = await import('chess.js');
    expect(leadWords(new Chess('r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23'), 'b', 5)).toBe('the exchange and three pawns');
    expect(leadWords(new Chess('4k3/pp6/8/8/8/8/8/2N1K3 w - - 0 1'), 'w', 1)).toBe('1 points of material');
  });
});
