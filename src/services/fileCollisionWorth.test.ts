import { describe, expect, it } from 'vitest';
import { detectPlanRace, planRaceClause } from './planRace';

// A FILE IS CONTESTED ONLY WHEN A ROOK ON IT WOULD HAVE A JOB (review walk of
// David's own speedrun game, 2026-12-02, ply 14 — 7…Bg4, a move that pins the
// knight and costs 0 cp). The turn ended "You both wanted the open c-file and
// only your rook could take it — that was the moment to claim it", on move
// seven, with both kings uncastled and his own knight sitting on c6.
//
// Every clause was board-true and the PREMISE was invented: "both sides want
// it" came from nothing but an empty file both sides own a rook near, so the
// instruction that followed was handed out untested (G4.5.3). "Open" counts
// pawns only, so the file was open and blocked by his own knight — a rook on
// c8 would have seen nothing.
const BG4 = 'r2qkb1r/pp2pppp/2np4/3nP3/3P2b1/3B1N2/PP3PPP/RNBQK2R w KQkq - 4 8';

describe('the open-file collision needs a rook with a job', () => {
  it('7…Bg4: the c-file is blocked by his own knight on c6, so no race', () => {
    const race = detectPlanRace(BG4, 'b');
    expect(race?.kind === 'file-collision' && race.file === 'c').toBe(false);
    expect(planRaceClause(BG4, 'b', 'review') ?? '').not.toMatch(/c-file/);
  });

  it('with the blocker gone the file bears on their camp and the race is real', () => {
    // Same board, the c6 knight moved to a5: the c-file is now clear for Black.
    const clear = 'r2qkb1r/pp2pppp/3p4/n2nP3/3P2b1/3B1N2/PP3PPP/RNBQK2R w KQkq - 4 8';
    const race = detectPlanRace(clear, 'b');
    expect(race?.kind).toBe('file-collision');
    expect(race?.kind === 'file-collision' ? race.file : null).toBe('c');
  });
});

// AND THE PAST FORM MAKES NO UNTESTED REPROACH (review walk 2026-12-02, ply
// 26 — 13…Nxd4, which wins a pawn and threatens a fork). "that was the moment
// to claim it" told him to have played a rook move instead of the best move on
// the board, and nothing in this computer has the engine's answer to test that
// against (G4.5.3).
describe('the past form states the fact, not an instruction', () => {
  it('ply 26: no "that was the moment to claim it"', () => {
    const PLY26 = 'r2q1rk1/pQ3ppp/4p3/3np3/1b1n4/3B1P2/PP1B1P1P/RN2K1R1 w Q - 0 14';
    const clause = planRaceClause(PLY26, 'b', 'review') ?? '';
    expect(clause).not.toMatch(/the moment to claim it/);
  });
});
