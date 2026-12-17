import { describe, it, expect } from 'vitest';
import { rarePieces, shapeOrigin, d5Sacrifice, openSicilianTrade, rareBalance } from './structureStats';
import { renderRarePiece, renderStructureOrigin, renderD5Sacrifice, renderOpenSicilianTrade, renderRareBalance } from './teachingSentence';

// mirror PmStO-m1Eu4: the game's boards (Black is the student)
const AFTER_OO = 'r1bq1rk1/pp1nbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1B2RK1 w - - 1 9'; // #33 #30
const AFTER_B6 = 'r1b2rk1/2qnbppp/pp1ppn2/8/P2QP3/2N2N1P/1PP2PP1/R1BR1BK1 w - - 0 12'; // #59 #229
const PLY4 = 'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3'; // #2
const PLY41 = 'bnBr1rk1/5ppp/1pqN1b2/1N2p3/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 4 21'; // #312

describe('structureStats (counts from the master-game sample)', () => {
  it('#33 #30: their bishop on b5 and queen on d4 are rare in the Scheveningen centre', () => {
    const r = rarePieces(AFTER_OO);
    const b5 = r.find((x) => x.square === 'b5')!;
    expect(renderRarePiece({ mine: false, ...b5 })).toBe('Their bishop on b5 is rare in the Scheveningen centre: a bishop stands there in only 37 of 3,170 master games with it, because your pawn usually stands on a6 by then (2,206 of them), covering b5.');
    const d4 = r.find((x) => x.square === 'd4')!;
    expect(renderRarePiece({ mine: false, ...d4 })).toBe('Their queen on d4 stands where a knight usually stands in the Scheveningen centre: a knight is on d4 in 1,950 of 3,170 master games with it, a queen in only 137.');
  });
  it('#59: where the Hedgehog comes from, by the count (the e4 openings, here)', () => {
    expect(renderStructureOrigin(shapeOrigin(AFTER_B6)!)).toBe('The Hedgehog itself comes from e4 openings more often than not: 257 of 425 master games that reach it began with e4.');
  });
  it('#229: with the c-pawn on c2 the d5 knight sacrifice is rarer', () => {
    const d = d5Sacrifice(AFTER_B6)!;
    expect(renderD5Sacrifice({ mine: false, ...d })).toBe('With their c-pawn on c2, the knight sacrifice on d5 against the pawn on e6 is rare: masters played Nd5 from this set-up in 82 of 2,089 games, against 45 of 729 with the pawn on c4, where the pawn backs d5.');
  });
  it('#2: Bb5+ sidesteps d4 but still reaches the open trade in most master games', () => {
    const t = openSicilianTrade(PLY4, 'Bb5+', 'd4')!;
    expect(renderOpenSicilianTrade({ moveSaid: 'Bb5+', mainSaid: 'd4', mine: false, whiteIsStudent: false, ...t })).toBe("Bb5+ sidesteps the open Sicilian's d4, but not for good: master games after it still reach the trade of their d-pawn for your c-pawn in 547 of 803, against 2,719 of 2,719 after d4.");
  });
  it('#312: three minor pieces against two rooks at the line\'s quiet end is rare', () => {
    const b = rareBalance(PLY41, 'd8c8 b5a7 c6c7 d6c8 f8c8 a7c8 c7c8 a4a5 b6a5 b4a5 b8c6 c2c3'.split(' '))!;
    expect(renderRareBalance({ lineSaid: '…Rxc8 Na7 …Qc7 Ndxc8 …Rxc8 Nxc8 …Qxc8', own: b.surplus.b, their: b.surplus.w, games: b.games, sample: b.sample })).toBe('After …Rxc8 Na7 …Qc7 Ndxc8 …Rxc8 Nxc8 …Qxc8, your three minor pieces stand against their two rooks: a rare balance, held for two moves in only 42 of 54,816 master games.');
  });
  it('is silent where nothing is rare or the structure is not there', () => {
    expect(rarePieces('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual([]);
    // past the opening the formation counts are not read
    expect(rarePieces(AFTER_OO.replace(/ 9$/, " 30"))).toEqual([]);
    expect(d5Sacrifice(AFTER_OO.replace(' w ', ' b '))).toBeNull();
    expect(openSicilianTrade(PLY4, 'd4', 'd4')).toBeNull();
    // an ordinary line ending level
    expect(rareBalance(PLY4, ['d2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3'])).toBeNull();
  });
});
