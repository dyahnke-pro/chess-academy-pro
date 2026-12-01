// BENCHMARK, question 1: do we CALCULATE it?
// For each idea taken from the reference transcript, call the app's own
// computers on the real board and print what they return. No engine runs
// (the research brief forbids them), so every computer is given reads=null /
// beaten=null — a legitimate "surface with no price" configuration, and the
// engine-dependent branches are reported as untested rather than as absent.
//
// Usage: npx tsx scripts/research/benchmark-run.ts
import { Chess } from 'chess.js';
import { squareChoice, squareIsSound } from '../../src/services/weighedMoves';
import { pawnHit, trappedAt, strandedAt } from '../../src/services/trappedPiece';
import { pawnKickNext, pinsAgainst } from '../../src/services/pawnKickNext';
import { minorMatchupOn } from '../../src/services/minorMatchup';
import { pieceCage } from '../../src/services/pieceCage';
import { findFrozenPieces } from '../../src/services/frozenPiece';
import { isOutpost, noPawnCanChallenge } from '../../src/services/outpost';
import { pieceWish } from '../../src/services/pieceWish';
import { squareForPiece } from '../../src/services/squareForPiece';
import { inaccessibleHole } from '../../src/services/inaccessibleHole';
import { readTrade } from '../../src/services/tradeQuality';
import { tradeJudgement } from '../../src/services/tradeJudgement';
import { exchangeIdeas } from '../../src/services/exchangeIdeas';
import { holeAccess } from '../../src/services/positionReadingService';
import { findWeakSquares, campHoles, holeTargets } from '../../src/services/positionReadingService';

const line = (sans: string[]) => { const c = new Chess(); for (const s of sans) c.move(s); return c; };
const J = (x: unknown) => JSON.stringify(x);

interface Probe { id: string; label: string; run: () => void }

const probes: Probe[] = [];

// ---------------------------------------------------------------- I1
// A bishop's square chosen by whether it will ATTACK an enemy piece after the
// coming central pawn exchange. Alapin: Bc4 hits the knight on d5, Bd3 does
// not, so Bd3 hands the tempo back. DB-anchored at B22 (…Nf3 Nc6 Bc4).
probes.push({
  id: 'I1', label: 'Alapin: why c4 and not d3 for the bishop (it hits Nd5)',
  run() {
    const before = line(['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'Nf3', 'Nc6']);
    const fen = before.fen();
    console.log('  fen            ', fen);
    for (const san of ['Bd3', 'Bc4']) {
      const sc = squareChoice({ fenBefore: fen, san, student: 'b', rating: 2100, reads: null, priorMove: null, beaten: null, namesStudentMoves: true });
      console.log(`  squareChoice(${san})`, sc ? J({ piece: sc.piece, to: sc.to, faults: sc.faults, text: sc.text }) : 'null');
      console.log(`  squareIsSound(${san})`, squareIsSound(fen, san));
    }
    // does ANY computer read "this square attacks their knight"?
    const after = new Chess(fen); after.move('Bc4');
    console.log('  Bc4 attacks d5?', after.moves({ verbose: true }).some((m) => m.from === 'c4' && m.to === 'd5') || after.attackers('d5', 'w').includes('c4'));
    console.log('  pieceWish(after Bd3, black)', (() => { const a = new Chess(fen); a.move('Bd3'); return J(pieceWish(a.fen(), 'b', 'd3')); })());
  },
});

// ---------------------------------------------------------------- I2 / I3
// The pawn that kicks the bishop WEAKENS what it left behind, so being kicked
// can be a gain: the bishop just steps back and the hole stays. DB-anchored:
// KID Gligoric, …Bg5 met by f6 (masters retreat 100% of 2,554 games).
probes.push({
  id: 'I2', label: 'the kick costs the kicker a square (KID Gligoric, Bg5 met by f6)',
  run() {
    const beforeKick = line(['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'Be3', 'Ng4', 'Bg5']);
    console.log('  fen before f6  ', beforeKick.fen());
    const mv = (() => { const c = new Chess(beforeKick.fen()); return c.move('f6'); })();
    const afterKick = new Chess(beforeKick.fen()); afterKick.move('f6');
    console.log('  fen after f6   ', afterKick.fen());
    console.log('  pawnHit(after f6)      ', J(pawnHit(afterKick.fen(), { piece: mv.piece, to: mv.to, color: mv.color, captured: mv.captured })));
    console.log('  trappedAt(g5)          ', J(trappedAt(afterKick.fen(), 'g5')));
    console.log('  strandedAt(g5)         ', J(strandedAt(afterKick.fen(), 'g5')));
    // the weakness f6 left: does any read see it?
    console.log('  findWeakSquares(after) ', J(findWeakSquares(afterKick.fen())).slice(0, 500));
    // campHoles/holeTargets(fen, owner, user): the holes in OWNER's camp that
    // USER could occupy. f6 was Black's move, so the holes it left are Black's
    // camp (owner 'b') for White to use (user 'w').
    console.log("  campHoles(owner=b,user=w)   ", J(campHoles(afterKick.fen(), 'b', 'w')));
    console.log("  holeTargets(owner=b,user=w) ", J(holeTargets(afterKick.fen(), 'b', 'w')));
    console.log("  holeTargets(b,w,'n')        ", J(holeTargets(afterKick.fen(), 'b', 'w', 'n')));
    console.log("  holeTargets(b,w,'b')        ", J(holeTargets(afterKick.fen(), 'b', 'w', 'b')));
    console.log('  squareForPiece(no reads)', J(squareForPiece(afterKick.fen(), [], 'b')));
    // THE JOIN: does any computer read the hole the KICKING pawn move left?
    console.log('  inaccessibleHole(f6, b) ', J(inaccessibleHole(beforeKick.fen(), 'f6', 'b')));
    console.log('  inaccessibleHole(f6, w) ', J(inaccessibleHole(beforeKick.fen(), 'f6', 'w')));
    console.log('  pieceCage(f6, theirs)  ', J(pieceCage(beforeKick.fen(), 'f6', false)));
  },
});

// ---------------------------------------------------------------- I4
// A bishop left with no square that does anything, and the pawn move that shuts it out.
probes.push({
  id: 'I4', label: 'a bishop with no square that does anything (frozen / caged reads)',
  run() {
    // DB-anchored: French Winawer Advance, the position the measurement found
    // masters take on 93.3% of 14,940 games.
    // DB-anchored: KID Mar del Plata, the locked centre after d5 (E97/E98).
    const c = line(['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7']);
    console.log('  fen            ', c.fen());
    console.log('  findFrozenPieces(w)', J(findFrozenPieces(c.fen(), 'w')).slice(0, 400));
    console.log('  findFrozenPieces(b)', J(findFrozenPieces(c.fen(), 'b')).slice(0, 400));
    console.log('  trappedAt(b4)      ', J(trappedAt(c.fen(), 'b4')));
    console.log('  minorMatchupOn     ', J(minorMatchupOn(c.fen())));
  },
});

// ---------------------------------------------------------------- I5
// A pawn whose job is to deny squares to the enemy knights: held on its own
// third rank so the two squares beside it stay shut to an enemy knight.
probes.push({
  id: 'I5', label: 'a pawn that restrains the enemy knights',
  run() {
    const c = line(['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'Nf3', 'Nc6']);
    console.log('  fen            ', c.fen());
    for (const sq of ['d4', 'b4']) {
      console.log(`  noPawnCanChallenge(${sq}, b)`, noPawnCanChallenge(new Chess(c.fen()), sq, 'b'));
      console.log(`  isOutpost(${sq}, b, true)   `, isOutpost(new Chess(c.fen()), sq, 'b', true));
    }
    console.log('  pinsAgainst(w) ', J(pinsAgainst(c.fen(), 'w')));
    const after = new Chess(c.fen()); const m = after.move('Bc4');
    console.log('  pawnKickNext(after Bc4)', J(pawnKickNext(after, m)));
  },
});

// ---------------------------------------------------------------- I6
// The knight supported by a pawn on an outpost after an exchange.
probes.push({
  id: 'I6', label: 'the knight on an outpost, pawn-supported',
  run() {
    const c = line(['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'Nf3', 'Nc6', 'Bc4', 'Nb6', 'Bb3']);
    console.log('  fen            ', c.fen());
    console.log('  isOutpost(d5,b,true) ', isOutpost(new Chess(c.fen()), 'd5', 'b', true));
    console.log('  isOutpost(d5,b,false)', isOutpost(new Chess(c.fen()), 'd5', 'b', false));
    console.log('  noPawnCanChallenge(d5,b)', noPawnCanChallenge(new Chess(c.fen()), 'd5', 'b'));
  },
});

// ---------------------------------------------------------------- I7
// The Ruy and the Nimzo: the two decisions the measurement is clearest on.
probes.push({
  id: 'I7', label: 'the two measured decisions: Ruy …a6 (retreat 91%) and Nimzo a3 (take 100%)',
  run() {
    for (const [lab, sans, san] of [
      ['ruy', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], 'Ba4'],
      ['ruy-take', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], 'Bxc6'],
      ['nimzo', ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3'], 'Bxc3+'],
    ] as Array<[string, string[], string]>) {
      const c = line(sans);
      const sc = squareChoice({ fenBefore: c.fen(), san, student: c.turn(), rating: 2100, reads: null, priorMove: null, beaten: null, namesStudentMoves: true });
      console.log(`  ${lab.padEnd(9)} squareChoice(${san})`, sc ? J({ to: sc.to, faults: sc.faults.map((f) => f.kind), text: sc.text }) : 'null');
      console.log(`  ${lab.padEnd(9)} minorMatchupOn      `, J(minorMatchupOn(c.fen())));
      console.log(`  ${lab.padEnd(9)} squareIsSound(${san})`, squareIsSound(c.fen(), san));
    }
  },
});

// ---------------------------------------------------------------- I8
// THE RESEARCH QUESTION ITSELF: does any computer judge "should I trade this
// bishop for that knight" on the board, BEFORE the move is played?
probes.push({
  id: 'I8', label: 'is the trade judged prospectively, from the board alone?',
  run() {
    for (const [lab, sans, san] of [
      ['ruy  Bxc6', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], 'Bxc6'],
      ['nimzo Bxc3', ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3'], 'Bxc3+'],
      ['french Bxf6', ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'h6'], 'Bxf6'],
    ] as Array<[string, string[], string]>) {
      const c = line(sans);
      const me = c.turn();
      const reply = (() => { const a = new Chess(c.fen()); const m = a.move(san); const r = a.moves({ verbose: true }).find((x) => x.to === m.to); return r ? r.san : null; })();
      // cpLoss null = "the surface has no price" (no engine runs here)
      console.log(`  ${lab}  readTrade(cp=null)   `, J(readTrade(c.fen(), san, me, null, null, true)));
      console.log(`  ${lab}  readTrade(cp=0)      `, J(readTrade(c.fen(), san, me, 0, null, true)));
      console.log(`  ${lab}  tradeJudgement(reply=${reply})`, J(tradeJudgement(c.fen(), san, reply, me, 0, undefined, null, true)));
      try { console.log(`  ${lab}  exchangeIdeas        `, J((exchangeIdeas as (f: string, s: 'w' | 'b') => unknown)(c.fen(), me)).slice(0, 300)); }
      catch (e) { console.log(`  ${lab}  exchangeIdeas        THREW/sig`, (e as Error).message.slice(0, 90)); }
    }
  },
});

for (const p of probes) {
  console.log(`\n===== ${p.id} — ${p.label}`);
  try { p.run(); } catch (e) { console.log('  THREW', (e as Error).message); }
}
