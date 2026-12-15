// The mutual tie (mirror -FRuDd_oXz4 #64, #65): their queen aimed at a pawn and
// the piece that guards it tie each other down.
import { describe, it, expect } from 'vitest';
import type { CoachFact } from './coachFact';
import type { EngineLine } from './engineLineRead';
import { buildPicture } from './positionPicture';
import { counterplaysOf, counterplayText, mutualTie, type Counterplay } from './pictureLedger';

const fact = (id: string, computer: string, fen: string, squares: string[]): CoachFact =>
  ({ id, computer, fen, squares, claims: [], text: `${id}.` } as unknown as CoachFact);

describe('a resource and its guard tie each other', () => {
  // the game board after 13.g3: …Qd7 would hit h3 (their bishop on c8 behind it, so the king cannot take back); Ng1 guards it
  const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
  const lines: EngineLine[] = [{ moves: ['h5f6', 'f3g1', 'c8d7'], cp: 30, mate: null }];
  it('Ng1 stops …Qd7 against h3, and both pieces are then tied', () => {
    const r = counterplaysOf(buildPicture([fact('t:h3', 'attackerDefenderCount', FEN, ['h3'])]), FEN, lines, 'b').find((x) => x.from === 'e7' && x.to === 'd7');
    expect(r).toMatchObject({ state: 'dead', stoppedBy: 'f3g1', hits: ['h3'] });
    const t = counterplayText(r!, 'w', FEN, lines) ?? '';
    expect(t).toMatch(/But your Ng1 stops it\./);
    expect(t).toMatch(/If the queen comes to d7 anyway, both pieces are tied: your knight must stay on g1 to guard h3, and their queen must stay on d7 to keep it there\. Once the queen leaves, the knight is free again\.$/);
  });
  it('no tie when another piece guards the target too (a bishop on f1 takes back without the knight)', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/4BNPP/P1P2P1K/R2Q1B2 b - - 0 13';
    const c: Counterplay = { side: 'b', kind: 'piece', piece: 'q', from: 'e7', to: 'd7', hits: ['h3'], hitPieces: ['p'], state: 'dead', ply: 1, stoppedBy: 'f3g1', factIds: [] } as Counterplay;
    expect(mutualTie(c, fen, lines[0].moves)).toBeNull();
    expect(mutualTie({ ...c }, FEN, lines[0].moves)).toEqual({ guard: { square: 'g1', piece: 'n' } });
  });
});
