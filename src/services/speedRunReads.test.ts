import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  keepTension, anyMoveFine, uglyButRight, castleSide, provokes, threatStronger, heldByTactic,
  secureFirst, mutualPins, overprotect, positionOpened, awkwardBlock, speedRunReads,
  playAnyway, skipMiddleman, usefulWaiting, keepSquareForKnight, rightPieceForHole,
  finishStarted, goodInEveryBranch, takeTheSting, retreatKeepsBreak, bestCasePlan, rejectedMoveLater,
  forceConcession, flexibleFirst, queenGlue,
  preparationOf,
} from './speedRunReads';

const fenAt = (sans: string): string => { const c = new Chess(); for (const m of sans.split(' ')) c.move(m); return c.fen(); };
const line = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });

describe('his habits of thought, computed (each checked against the existing computers)', () => {
  it('keep the tension: exd5 is there, the engine develops instead', () => {
    const fen = fenAt('e4 e5 Nf3 d5');
    // the student could take on d5; the engine prefers a quiet move
    expect(keepTension(fen, 'w', 'Nc3')?.text).toMatch(/Keep the tension/);
    expect(keepTension(fen, 'w', 'exd5')).toBeNull();
    // en passant is not tension
    expect(keepTension('3r1rk1/1pp3pp/p7/4Pp1n/5P2/2N5/PP4PP/2R2R1K w - f6 0 20', 'w', 'Rcd1')).toBeNull();
  });
  it('any move is fine: three moves inside an inaccuracy of each other', () => {
    const fen = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 8';
    // 🔴 IT PICKS ONE NOW (ranking, WO-DANYA-BENCH-01 phase 2, 2026-12-04).
    // It used to say "Several moves are equally good … Not every move is a big
    // decision", which is true and left the student still having to choose;
    // Danya always picks ("Nf3 is more flexible than the other Alapin move").
    // The honest tie line below still speaks when the board does not separate
    // them — see the `['b3','b4']` case in flexRanking.test.ts.
    const ranked = anyMoveFine(fen, [line(['c1g5'], 30), line(['b1c3'], 25), line(['c2c3'], 20)])?.text ?? '';
    expect(ranked).toMatch(/all sound here/);
    expect(ranked).toMatch(/keeps the most open/);
    // The reason is the board's own difference, not a count said as a reason —
    // here a real one the square-only first cut was silent on: c3 supports the
    // d4 break and Nc3 sits on the square the c-pawn needs for it.
    expect(ranked).toMatch(/after it you still have the d4 break, which Nc3 gives up/);
    expect(anyMoveFine(fen, [line(['c1g5'], 120), line(['b1c3'], 25), line(['c2c3'], 20)])).toBeNull();
  });
  it('the ugly move that is correct: the engine doubles your own pawns', () => {
    // bxc3 doubles the c-pawns (c3 and c2)
    const fen = '4k3/8/8/8/8/2n5/1PP5/4K3 w - - 0 1';
    expect(uglyButRight(fen, 'bxc3')?.text).toMatch(/looks ugly — it doubles your own pawns/);
    expect(uglyButRight(fen, 'Kd1')).toBeNull();
    // No held idea: "an ugly pawn move — it doubles your own pawns" picks out
    // bxc3 (Smith-Morra walk 2026-10-19, ply 35, next move axb3).
    expect(uglyButRight(fen, 'bxc3')?.idea).toBeUndefined();
    expect(uglyButRight(fen, 'bxc3')?.namesMove).toBe(true);
  });
  it('which side to castle: the intact wing', () => {
    expect(castleSide('r3k2r/pppppppp/8/8/8/8/P4PPP/R3K2R w KQkq - 0 1', 'w')?.text).toMatch(/[Cc]astle short/);
    expect(castleSide('r3k2r/pppppppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1', 'w')).toBeNull();
  });
  it('provoke the commitment: the reply is a pawn advance into your half', () => {
    const fen = '4k3/8/8/2p5/8/8/8/4KB2 w - - 0 1';
    expect(provokes(fen, [line(['f1e2', 'c5c4'], 10)])?.text).toMatch(/invites .* fixed/);
    expect(provokes(fen, [line(['f1e2', 'e8d7'], 10)])).toBeNull();
  });
  it('the threat is stronger than the execution', () => {
    // Nxd5 wins a pawn now, but the engine prefers Bc4 by a margin
    const fen = '4k3/8/8/3p4/8/2N5/8/4KB2 w - - 0 1';
    expect(threatStronger(fen, 'w', [line(['f1c4', 'e8e7'], 200), line(['c3d5'], 100)])?.text).toMatch(/threat is stronger|threat is the stronger|Don't cash in/);
    expect(threatStronger(fen, 'w', [line(['c3d5'], 200)])).toBeNull();
    // "The material will keep" must be TRUE: after ...d4 the pawn has walked
    // away (and hits the knight), so the read stays silent.
    expect(threatStronger(fen, 'w', [line(['f1c4', 'd5d4'], 200), line(['c3d5'], 100)])).toBeNull();
    // Once a game: the read carries its claim.
    expect(threatStronger(fen, 'w', [line(['f1c4', 'e8e7'], 200), line(['c3d5'], 100)])?.claim).toBe('srr:threat-stronger');
    // The pawn walks away later in the line (Korchnoi's board, 2026-11-18:
    // a3 a5 Qf3 b4): the material did not keep, so nothing is said.
    const korchnoi = 'r2q2k1/p4pbp/6r1/1p1P1bPQ/2p2P2/2N1B3/PP5P/R4RK1 w - - 0 21';
    expect(threatStronger(korchnoi, 'w', [line(['a2a3', 'a7a5', 'h5f3', 'b5b4', 'a3b4', 'a5b4', 'a1a8', 'd8a8', 'c3b5', 'g7b2'], -130)])).toBeNull();
  });
  it('a piece held only by a tactic: outnumbered, yet taking it loses', () => {
    // the knight on e5 is hit by the rook on a5 and the queen on e7, guarded once by d4 — and Rxe5 dxe5 loses for them
    expect(heldByTactic('6k1/4q3/8/r3N3/3P4/8/8/6K1 w - - 0 1', 'w')?.text).toMatch(/safe only because of a tactic|survives on a tactic|only a tactic holds it/);
    // one attacker, one defender: not outnumbered
    expect(heldByTactic('6k1/4q3/8/4N3/3P4/8/8/6K1 w - - 0 1', 'w')).toBeNull();
  });
  it('a piece the check leaves hanging is not "held by a tactic" (his Scotch Gambit after 7.Qd5+)', () => {
    // Black is in check; the queen on d5 hits the bishop on c5, and it falls
    // to Qxc5+ next move (Stockfish d18). The raw read, taken with Black in
    // check, was 0 — read as "taking it loses for them".
    expect(heldByTactic('r1bq2nr/pppp1kpp/2n5/2bQ4/4P3/2p2N2/PP3PPP/RNB1K2R b KQ - 1 7', 'b')).toBeNull();
  });
  it('secure the loose piece before collecting', () => {
    // Rxa7 is there, but the bishop on c4 is loose and hit by the queen on c8; the engine retreats it first
    const fen = '2q1k3/p7/8/8/2B5/8/8/R3K3 w - - 0 1';
    expect(secureFirst(fen, 'w', [line(['c4b3'], 50)])?.text).toMatch(/loose and under fire — (secure it first|tidy that up|safety first)/);
    expect(secureFirst(fen, 'w', [line(['a1a7'], 50)])).toBeNull();
    // Scandinavian 3.Nc3: the queen is hit, but every capture on offer loses — nothing to collect
    expect(secureFirst('rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', 'b', [line(['d5a5'], 0)])).toBeNull();
  });
  it('mutual pins', () => {
    // Bb5 pins the d7 knight to e8; …Bb4 pins the d2 knight to e1
    expect(mutualPins('4k3/3n4/8/1B6/1b6/8/3N4/4K3 w - - 0 1')?.text).toMatch(/Both sides are pinned/);
    // only one side pinned
    expect(mutualPins('4k3/3n4/8/1B6/8/8/3N4/2bK4 w - - 0 1')).toBeNull();
  });
  it('overprotection: the outpost knight with a single guard', () => {
    const fen = '4k3/8/8/4N3/3P4/8/8/4K3 w - - 0 1';
    expect(overprotect(fen, 'w')?.text).toMatch(/overprotect it|second guard/);
  });
  it('overprotection keeps ONE claim across the rotated stems (Black walk 2026-10-19: d5 said on moves 13 and 14)', () => {
    const m13 = overprotect('4k3/8/8/4N3/3P4/8/8/4K3 w - - 0 13', 'w');
    const m14 = overprotect('4k3/8/8/4N3/3P4/8/8/4K3 w - - 0 14', 'w');
    expect(m13?.text).not.toBe(m14?.text);
    expect(m13?.claim).toBe('srr:overprotect:e5');
    expect(m14?.claim).toBe(m13?.claim);
  });
  it('the position opened: their knight steps off your bishop\'s diagonal, and you have a capture', () => {
    // …Nf5 opens the a1 bishop onto their queen on f6
    const r = positionOpened({ fenBefore: '6k1/8/5q2/8/3n4/8/8/B5K1 b - - 0 1', san: 'Nf5' }, 'w', 'Bxf6');
    expect(r?.text).toMatch(/hit the gas/);
    expect(positionOpened({ fenBefore: '6k1/8/5q2/8/3n4/8/8/B5K1 b - - 0 1', san: 'Nf5' }, 'w', 'Kg2')).toBeNull();
  });
  it('the forcing count is said in words, both halves (Smith-Morra replay 2026-10-19: "one check and 2 captures")', () => {
    const r = positionOpened({ fenBefore: '6k1/4r3/5q2/8/3n4/8/7p/B3R2K b - - 0 1', san: 'Nf5' }, 'w', 'Bxf6');
    expect(r?.text).toMatch(/one check and three captures/);
    expect(r?.text).not.toMatch(/\d/);
  });
  it('a promotion is one move to look at, and a big count is still words', () => {
    const r = positionOpened({ fenBefore: 'r1b2nk1/1P2r3/5q2/8/3n4/8/7p/B3R2K b - - 0 1', san: 'Nf5' }, 'w', 'Bxf6');
    expect(r?.text).not.toMatch(/\d/);
  });
  it('the awkward block: Bb5+ forces …Bd7, pinned with almost nowhere to go', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1';
    expect(awkwardBlock(fen, [line(['f1b5', 'c8d7'], 30)])?.text).toMatch(/stuck/);
    expect(awkwardBlock(fen, [line(['g1f3', 'g8f6'], 30)])).toBeNull();
  });
  it('play it anyway: Bc4 allows …Nxe4 and the line still holds', () => {
    const fen = fenAt('e4 e5 Nf3 Nf6');
    expect(playAnyway(fen, [line(['f1c4', 'f6e4'], 40)])?.text).toMatch(/allows a capture .* play it anyway/);
    expect(playAnyway(fen, [line(['f1c4', 'f6e4'], -80)])).toBeNull();
    expect(playAnyway(fen, [line(['f1c4', 'f8c5'], 40)])).toBeNull();
    // a plain recapture is not scary: Nxe5 Nxe5 trades evenly
    expect(playAnyway(fenAt('e4 e5 Nf3 Nc6 d4 Nxd4'), [line(['f3d4', 'e5d4'], 40)])).toBeNull();
  });
  it('skip the middleman: c4 hits d5 now (and survives the exchange) — no need to prepare it', () => {
    const fen = fenAt('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5');
    expect(skipMiddleman(fen, 'c4')?.text).toMatch(/break is ready now/);
    // The held form names neither the pawn nor its target (prod 2026-10-20: LEARN NAMES NO MOVE UNASKED).
    expect(skipMiddleman(fen, 'c4')?.idea).toMatch(/A pawn break is ready now — find it/);
    expect(skipMiddleman(fen, 'c4')?.idea).not.toMatch(/c-pawn|d5|c4/);
    expect(skipMiddleman(fen, 'O-O')).toBeNull();
  });
  it('the useful waiting move: nothing matters much and the engine plays h3', () => {
    const fen = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 8';
    expect(usefulWaiting(fen, [line(['h2h3'], 30), line(['b1c3'], 25), line(['c2c3'], 20)])?.text).toMatch(/useful waiting move/);
    expect(usefulWaiting(fen, [line(['b1c3'], 30), line(['h2h3'], 25), line(['c2c3'], 20)])).toBeNull();
  });
  // Danya, the double attack #1: g6 kicks the queen on f5 — "Black must act
  // immediately", never "nothing has to happen yet".
  it('a pawn step that hits a piece is never the useful waiting move', () => {
    const fen = '3r2k1/pppq1ppp/4r3/n2p1Q2/3PPB2/P1P2P2/5P1P/R5RK b - - 0 18';
    expect(usefulWaiting(fen, [line(['g7g6'], 12), line(['a5c6'], 18), line(['e6a6'], 21)])).toBeNull();
  });
  it('keep a square vacant: the knight on b1 goes through d2, never through c3 where the d4-pawn takes it', () => {
    // The route walks only through safe squares (WO-DEPTH-01): c3 is hit by
    // the pawn on d4, so the knight's road to an outpost runs b1–d2–c4.
    const fen = '4k3/8/8/2p1p3/3pP3/3P4/2P5/1NB1K3 w - - 0 1';
    expect(keepSquareForKnight(fen, 'w', 'Ke2')?.text).toMatch(/Keep d2 empty — your knight needs it on the way to c4|Don't park a piece on d2 — it's the first stop for your knight on the way to c4/);
    expect(keepSquareForKnight(fen, 'w', 'Bd2')).toBeNull();
  });
  it('the right piece for the hole: the bishop on d5 sits where the knight belongs', () => {
    const fen = '4k3/8/3p4/3B4/4P3/8/8/4KN2 w - - 0 1';
    expect(rightPieceForHole(fen, 'w')?.text).toMatch(/belongs to a knight/);
    expect(rightPieceForHole('4k3/8/3p4/3B4/4P3/8/8/4K3 w - - 0 1', 'w')).toBeNull();
  });
  it('finish what you started: c4 began the break, cxd5 carries it on', () => {
    const before = fenAt('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5');
    const fen = fenAt('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c4 Nc6');
    expect(finishStarted({ fenBefore: before, san: 'c4' }, fen, 'cxd5')?.text).toMatch(/finish it/);
    expect(finishStarted({ fenBefore: before, san: 'c4' }, fen, 'O-O')).toBeNull();
  });
  it('good in every branch: Ke2 leaves nothing to take, Ne4 drops the knight to …dxe4', () => {
    const fen = '4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1';
    expect(goodInEveryBranch(fen, 'w', [line(['e1e2'], 0), line(['c3e4'], -300)])?.text).toMatch(/works whatever they answer.*e4/);
    expect(goodInEveryBranch(fen, 'w', [line(['e1e2'], 0), line(['e1d2'], 0)])).toBeNull();
    // An even trade is not a loss (Alekhine walk 2026-10-19): after 4…d6 the next-best
    // exd6 is recaptured pawn for pawn — "leaves your pawn on d6 to be taken" was false.
    const alekhine = new Chess(); for (const m of ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6']) alekhine.move(m);
    expect(goodInEveryBranch(alekhine.fen(), 'w', [line(['c2c4'], 30), line(['e5d6'], 0)])).toBeNull();
  });
  it('take the sting out: Ne5 blocks the rook — the bishop is neither moved nor guarded', () => {
    const fen = '4r1k1/8/8/8/4B3/5N2/8/6K1 w - - 0 1';
    expect(takeTheSting(fen, 'w', 'Ne5')?.text).toMatch(/takes the sting out/);
    expect(takeTheSting(fen, 'w', 'Bd3')).toBeNull();
  });
  it('a check is not the sting taken out: it stops the capture for one move only', () => {
    // The bishop on e4 is hit by the rook on e8. Qb3+ neither moves it nor
    // guards it — it checks, so …Rxe4 waits one move, and then it takes.
    expect(takeTheSting('4r1k1/8/8/8/4B3/8/8/3Q2K1 w - - 0 1', 'w', 'Qb3+')).toBeNull();
  });
  it('the retreat that keeps your break: Nf3 clears d4 for the d-pawn', () => {
    const fen = '4k3/8/8/2p5/3N4/3PP3/8/4K3 w - - 0 1';
    expect(retreatKeepsBreak(fen, 'w', 'Nf3')?.text).toMatch(/clears d4 so your pawn on d3/);
    expect(retreatKeepsBreak(fen, 'w', 'Nb5')).toBeNull();
  });
  it('the best-case plan test: the slow a3–b3–c3 plan ends level at best', () => {
    const fen = fenAt('e4 e5');
    expect(bestCasePlan(fen, [line(['g1f3'], 200), line(['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3'], 0)])?.text).toMatch(/best case/);
    expect(bestCasePlan(fen, [line(['g1f3'], 200), line(['d2d4', 'e5d4'], 0)])).toBeNull();
  });
  it('a move that loses is not a slow plan that "only gets you level" (his Najdorf, 34.Rh5 after …Rh8+)', () => {
    // Stockfish d16: Kg2 −897; the block Rh5 drops the rook (Rxh5+, mate in
    // 20). Learn said "Rh5? That drops the rook on h5" and then "Test the slow
    // plan with Rh5 by its best case: even if everything goes right, it only
    // gets you level". Level is a claim about the score: the line must be level.
    const lost = '7r/3r1pk1/1q1p2P1/1p1bpR2/p3P3/2P5/PP1N4/5R1K w - - 1 34';
    expect(bestCasePlan(lost, [
      line(['h1g2', 'b6e3', 'f5f7', 'g7g6', 'f7f6', 'g6g7', 'e4d5', 'e3e2'], -897),
      line(['f5h5', 'h8h5', 'h1g2', 'b6e3', 'd2f3', 'e3e4', 'b2b3', 'e4g4'], -4799),
    ])).toBeNull();
    // A slow line that loses a pawn's worth is not "level" either.
    expect(bestCasePlan(fenAt('e4 e5'), [line(['g1f3'], 200), line(['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3'], -150)])).toBeNull();
  });
  it('the rejected move works later: exd5 now is worse, and it comes back in the main line after Nc3', () => {
    const fen = fenAt('e4 d5');
    expect(rejectedMoveLater(fen, [line(['b1c3', 'g8f6', 'e4d5'], 50), line(['e4d5'], -100)])?.text).toMatch(/exd5 doesn't work yet — but it does after Nc3/);
    // a quiet move is not a temptation: silent
    expect(rejectedMoveLater(fenAt('e4 e5'), [line(['g1f3', 'b8c6', 'f1c4'], 50), line(['f1c4'], -100)])).toBeNull();
  });
  it('force a concession: Bb5+ Ke7 costs them castling', () => {
    const fen = 'rnbqkbnr/pp3ppp/8/2ppp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1';
    expect(forceConcession(fen, [line(['f1b5', 'e8e7'], 50)])?.text).toMatch(/loses the right to castle/);
    expect(forceConcession(fen, [line(['f1b5', 'c8d7'], 50)])).toBeNull();
  });
  it('flexible moves first: Nf3 and d4 are equal — the knight first', () => {
    const fen = fenAt('e4 e5');
    expect(flexibleFirst(fen, [line(['g1f3'], 30), line(['d2d4'], 20)])?.text).toMatch(/flexible move first/);
    expect(flexibleFirst(fen, [line(['d2d4'], 30), line(['g1f3'], 20)])).toBeNull();
  });
  it('a held idea never names a move (hard-question walk 2026-10-11: "c4 will still be there")', () => {
    const fen = fenAt('e4 e5');
    for (let i = 0; i < 3; i += 1) {
      const r = flexibleFirst(fen.replace(/ 0 \d+$/, ` 0 ${2 + i}`), [line(['g1f3'], 30), line(['d2d4'], 20)]);
      expect(r?.idea).toBeDefined();
      expect(r?.idea).not.toMatch(/\bd4\b|\bNf3\b/);
    }
    const rej = rejectedMoveLater(fenAt('e4 d5'), [line(['b1c3', 'g8f6', 'e4d5'], 50), line(['e4d5'], -100)]);
    if (rej?.idea) expect(rej.idea).not.toMatch(/exd5|Nc3/);
  });
  it('the queen as the glue: the d2 queen alone holds c3 and e3', () => {
    expect(queenGlue('4k3/8/8/8/1b4n1/2N1B3/3Q4/4K3 w - - 0 1', 'w')?.text).toMatch(/queen on d2 is the glue/);
    expect(queenGlue('4k3/8/8/8/1b4n1/2N1B3/1P1Q4/4K3 w - - 0 1', 'w')).toBeNull();
  });
  it('every read the list returns carries a stake for the ranker', () => {
    const glue = speedRunReads({ fen: '4k3/8/8/8/1b4n1/2N1B3/3Q4/4K3 w - - 0 1', me: 'w', lines: [], inTheory: false });
    expect(glue.find((r) => /glue/.test(r.text))?.stakes).toEqual({ points: 3, plies: 2 });
    const quiet = speedRunReads({ fen: fenAt('e4 e5'), me: 'w', lines: [line(['g1f3'], 30), line(['d2d4'], 20)], inTheory: false });
    expect(quiet.length).toBeGreaterThan(0);
    for (const r of quiet) expect(r.stakes?.points).toBeGreaterThan(0);
    const sting = takeTheSting('4r1k1/8/8/8/4B3/5N2/8/6K1 w - - 0 1', 'w', 'Ne5');
    expect(sting?.stakes).toEqual({ points: 3, plies: 1 });
  });
  it('a move-naming read carries its idea, spoken where the move is held', () => {
    const r = anyMoveFine('r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 8', [line(['c1g5'], 30), line(['b1c3'], 25), line(['c2c3'], 20)]);
    // The held form carries the RANKING now, not "it is not a big decision".
    expect(r?.idea).toMatch(/keeps more open|commits to less|keeps the most open/);
    // It names WHICH move it means — it sits beside the verdict on the last one.
    expect(r?.idea).toMatch(/next move/);
    // 🔒 AND IT STILL NAMES NO CANDIDATE. Learn's locked rule (LEARN NAMES NO
    // MOVE UNASKED) governs the held form, so the ranking's point is said
    // there with the move withheld — the student still has to find which one.
    // The first cut of the ranking named the leader here and this caught it.
    expect(r?.idea).not.toMatch(/Bg5|Nc3|c3/);
    expect(anyMoveFine(fenAt('e4 e5'), [line(['g1f3'], 30), line(['b1c3'], 25), line(['f1c4'], 20)])).toBeNull();
  });
  it('each idea names the piece, never the square it goes to (the guided-find rule)', () => {
    const fc = forceConcession('rnbqkbnr/pp3ppp/8/2ppp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', [line(['f1b5', 'e8e7'], 50)]);
    expect(fc?.idea).toMatch(/Your bishop has a forcing move that costs their king the right to castle/);
    expect(fc?.idea).not.toMatch(/b5|Bb5/);
    const pa = playAnyway(fenAt('e4 e5 Nf3 Nf6'), [line(['f1c4', 'f6e4'], 40)]);
    expect(pa?.idea).toMatch(/strongest bishop move lets them take your pawn on e4/);
    expect(pa?.idea).not.toMatch(/c4/);
    // The flexible-move idea is a principle with no piece in it (OS-10,
    // David's record ply 13: "Commit the pawn last — a knight move now").
    const ff = flexibleFirst(fenAt('e4 e5'), [line(['g1f3'], 30), line(['d2d4'], 20)]);
    expect(ff?.idea).toMatch(/pawn/);
    expect(ff?.idea).not.toMatch(/knight|f3|d4/);
    const castle = flexibleFirst('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', [line(['e1g1'], 30), line(['d2d3'], 20)]);
    expect(castle?.idea).not.toMatch(/castl/);
  });
  it('scale-replay defects stay fixed (20 of his games)', () => {
    // play it anyway: the knight lands where they take it — never name that square
    const pa = playAnyway('r3rbk1/p4ppp/P1q1p3/1p1n2B1/4N3/2P3Q1/1P3PPP/R3R1K1 w - - 2 23', [line(['e4f6', 'g7f6'], 300)]);
    if (pa) expect(pa.idea).not.toMatch(/f6/);
    // forcing concession: no "weak pawn on d5" on move one
    expect(forceConcession('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', [line(['c7c5', 'g1f3'], 30)])).toBeNull();
    // 1…d5 2.exd5 doubles the d-pawns — and …Qxd5 takes one back: no concession
    expect(forceConcession('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', [line(['d7d5', 'e4d5', 'd8d5'], 30)])).toBeNull();
  });
  it('phrasing rotates on the move number, never at random', () => {
    const at = (n: number) => `r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 ${n}`;
    const L = [line(['c1g5'], 30), line(['b1c3'], 25), line(['c2c3'], 20)];
    expect(anyMoveFine(at(9), L)?.idea).toBe(anyMoveFine(at(9), L)?.idea);
    expect(anyMoveFine(at(9), L)?.idea).not.toBe(anyMoveFine(at(10), L)?.idea);
  });
  it('the reads list never throws on any opening position (smoke over a real game)', () => {
    const c = new Chess();
    for (const m of 'e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 O-O Bc5 d3 Qh4 Nd2 c6 Bc4 d6 Nf3 Qh5'.split(' ')) {
      c.move(m);
      expect(() => speedRunReads({ fen: c.fen(), me: 'w', lines: [], inTheory: false })).not.toThrow();
    }
  });
});

describe('the reads go quiet on strategy while a piece hangs (relevance)', () => {
  it('a hanging knight: no slow-plan or threat-is-stronger read, only safety', () => {
    // their bishop on b4 hits your undefended knight on c3; a pawn grab on d5 is also there
    const fen = '4k3/8/8/3p4/1b6/2N5/8/4KB2 w - - 0 1';
    const reads = speedRunReads({ fen, me: 'w', lines: [{ moves: ['f1c4'], evaluation: 200, mate: null }, { moves: ['c3d5'], evaluation: 100, mate: null }], inTheory: false });
    expect(reads.some((r) => /threat is stronger|cash in|isn't going anywhere/.test(r.text))).toBe(false);
  });
});

describe('preparationOf — the held "doesn\'t work yet" says what the preparation does (Learn tape 2026-10-06)', () => {
  // Ruy Lopez after 3…a6: Nxe5 drops the knight to …Nxe5, but after Bxc6 dxc6
  // the e5-pawn has lost its defender.
  const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
  it('names a removed defender', () => {
    expect(preparationOf(RUY, 'Nxe5', ['b5c6', 'd7c6'])).toBe('take away a defender of e5 first');
  });
  it('NEGATIVE CONTROL: nothing changed about the square → nothing to say', () => {
    expect(preparationOf(RUY, 'Nxe5', ['d2d3', 'd7d6'])).toBeNull();
  });
});

describe('one criticality: "any move is fine" and "good in every branch" never share a board (OS-11 #9)', () => {
  // g3 after 8…Re8, real depth-16 evals for d3 / a3 / Nh3: three moves inside a
  // hair. Old code said both "no big decision here" and "one pawn move answers
  // no — the next-best leaves your pawn on b3 to be taken".
  const FEN = 'r1bqr1k1/1ppp1ppp/p2b1n2/n3p3/2P5/1P2P3/PBNPBPPP/R2QK1NR w KQ - 3 9';
  const lines = [
    { moves: ['d2d3'], evaluation: -8, mate: null },
    { moves: ['a2a3'], evaluation: -20, mate: null },
    { moves: ['g1h3'], evaluation: -30, mate: null },
  ];
  it('the quiet board says only that nothing hinges on the move', () => {
    expect(anyMoveFine(FEN, lines)).not.toBeNull();
    expect(goodInEveryBranch(FEN, 'w', lines)).toBeNull();
  });
  it('a next-best that really costs still earns the every-branch read', () => {
    const costly = [lines[0], { ...lines[1], evaluation: -250 }, { ...lines[2], evaluation: -260 }];
    expect(goodInEveryBranch(FEN, 'w', costly)?.claim).toBe('srr:every-branch');
    expect(anyMoveFine(FEN, costly)).toBeNull();
  });
});
