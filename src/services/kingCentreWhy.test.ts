// THE KING IN THE CENTRE SAYS ITS POINT (2026-12-04).
//
// 🔴 WHAT THIS CAUGHT. Over the 16 masterclass main lines the move's fact pool
// produced 3,127 facts; 464 of them carried neither a separate proof nor a why
// in their own words. Reading all 83 distinct sentences, 448 of the 464 DID
// state their reason and the counter had missed the wording — but this one did
// not: `kingInCentre` said "Their king is stuck in the centre with a central
// file open on it" and fired that same bare line 16 times, the largest block
// of genuinely whyless teaching in the pool. It named no square, no file and
// no consequence, and it claimed the open file was "on" the king when the
// read allows a king on c1 with the e-file open.
//
// The computer had every missing piece already and threw them away at its own
// boundary by returning a boolean. `enemyKingCentreRead` returns them; the
// boolean delegates, so there is still ONE computer and one set of rules for
// when a king counts as stuck.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { enemyKingCentreRead, enemyKingStuckInCenter } from './reviewSacrifice';
import { readBoardAll } from './boardComputers';

/** Past the opening, both d-pawns traded off, their king still on e8 and no
 *  castling rights left for either side. White (the student) to move. */
const D_OPEN = 'r1bqkbnr/ppp1pppp/2n5/8/8/2N5/PPP1PPPP/R1BQKBNR w - - 8 9';
/** The same board with their king walked onto d8, so the open file IS its own. */
const ON_KING_FILE = 'r2kqbnr/ppp1pppp/2n5/8/8/2N5/PPP1PPPP/R1BQKBNR w - - 8 9';

describe('the king-in-the-centre read', () => {
  it('reads the square, the open file and the lost castling off the board', () => {
    expect(new Chess(D_OPEN).fen()).toBe(D_OPEN);
    const r = enemyKingCentreRead(D_OPEN, 'w');
    expect(r).not.toBeNull();
    expect(r?.kingSquare).toBe('e8');
    expect(r?.files).toEqual(['d']);
    // The king is on e8 and the OPEN file is d — so the file is beside it, not
    // under it. The old sentence asserted "open on it" either way.
    expect(r?.onKingFile).toBe(false);
    expect(r?.castlingGone).toBe(true);
  });

  it('agrees with the boolean it replaced, in both directions', () => {
    expect(enemyKingStuckInCenter(D_OPEN, 'w')).toBe(true);
    // A fresh board: in the opening, nothing open, nobody stuck.
    const start = new Chess().fen();
    expect(enemyKingCentreRead(start, 'w')).toBeNull();
    expect(enemyKingStuckInCenter(start, 'w')).toBe(false);
  });

  /** 🔴 THE REGRESSION. Fails on the code before it: the fact's text was the
   *  bare "Their king is stuck in the centre with a central file open on it"
   *  — no square, no file, no consequence. */
  it('speaks the file, the square and what the file is for', () => {
    const facts = readBoardAll('kingInCentre', { fen: D_OPEN, student: 'w' } as never);
    expect(facts.length).toBe(1);
    const text = facts[0].text;
    expect(text).toMatch(/\be8\b/);
    expect(text).toMatch(/\bd-file\b/);
    // The consequence: what a heavy piece on that file does, and that there is
    // no castling left to escape by.
    expect(text).toMatch(/heavy pieces take to get at it/);
    expect(text).toMatch(/no shelter left to run to/);
    expect(text).not.toMatch(/a central file open on it/);
  });

  /** The claim follows the board, so the two cases cannot be said the same
   *  way: a file UNDER the king and a file BESIDE it are different facts, and
   *  the old single sentence asserted the first for both. */
  it('says under the king only when the open file is the king\'s own', () => {
    const beside = readBoardAll('kingInCentre', { fen: D_OPEN, student: 'w' } as never);
    expect(beside[0].text).not.toMatch(/right underneath it/);

    expect(enemyKingCentreRead(ON_KING_FILE, 'w')?.onKingFile).toBe(true);
    const under = readBoardAll('kingInCentre', { fen: ON_KING_FILE, student: 'w' } as never);
    expect(under.length).toBe(1);
    expect(under[0].text).toMatch(/stuck on d8 with the d-file open right underneath it/);
    expect(under[0].text).toMatch(/attacks the king down an empty line/);
  });

  /** The king's square is marked, so the words and the board agree (G8.5
   *  rule 3: no mark without words, and no words without the mark). */
  it('marks the king it is talking about', () => {
    const facts = readBoardAll('kingInCentre', { fen: D_OPEN, student: 'w' } as never);
    expect(facts[0].squares).toEqual(['e8']);
  });
});
