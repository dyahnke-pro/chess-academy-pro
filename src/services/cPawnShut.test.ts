// THE KNIGHT IN FRONT OF ITS C-PAWN (`cPawnShut`, bot B, video 6 PmStO #11).
import { describe, it, expect } from 'vitest';
import { cPawnShut } from './cPawnShut';
import { readBoardAll } from './boardComputers';

const words = (fenBefore: string, san: string, moverIsStudent: boolean) => ({ fenBefore, san, moverIsStudent, tense: 'past' as const, namesPlayedMove: true });

describe('cPawnShut', () => {
  it('Nc3 in the Moscow (c-pawn and d-pawn at home, …c5 on the board) rules out c3-and-d4', () => {
    const fen = 'r1bqkb1r/pp1npppp/3p1n2/1Bp5/P3P3/5N2/1PPP1PPP/RNBQK2R w KQkq - 1 5';
    expect(cPawnShut(fen, 'Nc3')).toMatchObject({ knight: 'c3', pawn: 'c2', push: 'd4', contester: 'c5' });
    const f = readBoardAll('cPawnShut', { words: words(fen, 'Nc3', false) });
    expect(f).toHaveLength(1);
    expect(f[0].text).toMatch(/Nc3/);
    expect(f[0].text).toMatch(/rules out the set-up with c3 and d4/);
    expect(f[0].text).toMatch(/their pawn on c2 can no longer come to c3 to back up d4 against your pawn on c5/);
  });
  it('silent where the d-pawn has already moved (Queen\'s Gambit Nc3) or nothing bears on d4', () => {
    expect(cPawnShut('rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3', 'Nc3')).toBeNull();
    expect(cPawnShut('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1', 'Nc6')).toBeNull();
    expect(readBoardAll('cPawnShut', { words: words('rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3', 'Nc3', true) })).toHaveLength(0);
  });
});
