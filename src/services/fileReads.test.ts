import { describe, it, expect } from 'vitest';
import { fileLocked } from './fileReads';
describe('fileLocked — a pawn that shuts the file on an enemy rook (Dj_hLEdDpAg#73)', () => {
  it('…c4 blocks c3 for good, with their rook on c1 behind it', () => {
    expect(fileLocked('r3k2r/pp2bppp/2q1p3/2ppPn1b/3P4/2P1BN1P/PP1N1PP1/2RQ1RK1 b kq - 2 12', 'c4'))
      .toEqual({ mover: 'b', pawn: 'c4', blocked: 'c3', rook: 'c1', file: 'c' });
  });
  it('no rook behind the pawn, no lock', () => {
    expect(fileLocked('r3k2r/pp2bppp/2q1p3/2ppPn1b/3P4/2P1BN1P/PP1N1PP1/R2Q1RK1 b kq - 2 12', 'c4')).toBeNull();
  });
});
