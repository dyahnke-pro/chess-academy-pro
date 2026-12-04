import { describe, it, expect } from 'vitest';
// @ts-expect-error — plain .mjs audit helper, no types.
import { isWhy, planTally, isTeachingLine } from '../../scripts/audit-lib/why-count.mjs';

const isWhyFn = isWhy as (s: string) => boolean;

/** Real reasons from the 2026-10-14 walks that the counter used to miss. */
const EFFECT_WHYS = [
  'f4 is tempting here, but it fails: they play a2, you answer king to h2 and they play a1, making a queen.',
  'You played rook to d7, check — it forces the king to react, seizing the initiative for a move.',
  'Your opponent seizes the open b-file with the rook. Contest the file or your own rooks stay passive.',
  'Watch where their moves are going: getting the rook to a2, by way of b8 and b2, to take the bishop when it arrives there.',
  'Careful — their pawn on b4 hits your queen on a5, and a guard does not help: the pawn is worth less than your queen.',
  'Their queen going to b2 lifts the pressure: your pawn on h7 is safe now, and this move is yours to spend.',
  'A piece that far from home takes moves to come back.',
  'Your knight to b6 saves the knight from their knight on c3.',
  'Your bishop to e5 saves it from their knight on b5.',
  'The pawn takes b6 away from their knight on d7.',
  'The plan here: take the half-open g-file, where the rook belongs — a rook needs an open file to reach their camp.',
  'You could take on d4 right now, but the threat is stronger than carrying it out.',
  'Nothing has to happen yet — a useful waiting move is enough, and it makes them commit first.',
  'Bishop takes c3, check is a good trade — it removes a defender of their king.',
  'One knight move here answers no, whatever they reply. After Bd2, your bishop on c3 can be taken.',
  'So Bc3 was the right square — it was the move played. The next best, Be3, costs about a point.',
  "They're eyeing knight takes a7, check — your pawn on a7 has no defender.",
  "Watch what they're building — left alone, their idea starts with b-pawn takes c5, and it leaves them a passed pawn on c5.",
  "You're now threatening knight to c2, check — it forks the king and rook on a1.",
  'Their a3 costs them b3: no pawn of theirs can ever guard it again.',
  'Here is what you build toward: the g-file — a rook on an open file reaches their camp.',
  'Your plan from here: pushing the passed pawn on the d-file — every push brings it closer to promotion.',
  'That was a critical moment. Only one move kept you on top here, and it was knight takes e2.',
  'You plant an outpost on d5, where no pawn of theirs can chase it.',
  'That line still comes out behind, by a little.',
  'Your pawn reached f5 first — their f5 can never come now, so f5 is yours.',
  'Your queen to b3 takes the open b-file.',
  'Here is what you build toward: getting the queen to c3 — c3 is a square no pawn of theirs can cover.',
  'Your bishop to g6 lands on the g6 outpost, a square none of their pawns can attack.',
  'Attacks your pawn on e4, and it needs an answer this move.',
  'Brings their bishop out and clears the way to castle next move.',
  'The difference between b3 and Be3: b3 keeps your pawn on b2 defended, and Be3 leaves it with no guard.',
  'Qxd4 would put the queen on d4, where …Nc6 hits it.',
  'Here, king to g1, not d2 — on d2 their knight checks on e4 and wins time.',
  'Qf3 brings your queen into the attack on their king — 2 of your pieces on it against 1 defender.',
  'Takes their bishop out of reach of your pawn on a6.',
  'Your b5 kicks their bishop off a4, gaining time.',
  'You still have two minor pieces at home — bring them out before anything else; a piece at home cannot join the fight.',
  '…hxg4 rips open the h-file next to their king.',
  "The game is on the masters' main line: it adds one guard to their pawn on e5, which your knight on f3 attacks.",
  "Your bishop to a4 steps out of the pawn's reach and keeps the pressure on their knight on c6.",
  'Their knight on c6 is out of play while it shields the king on e8 — it cannot move until the pin is broken.',
  'Moving the knight would let your bishop take the queen on d8.',
  // prod Learn 2026-10-29 — each a consequence that names what it acts on.
  'Good defence. Your move keeps your queen on e5 safe.',
  'Knight to f6 unpins your pawn on g7.',
  'Their pawn joins the fight for f5, holding back your f-pawn.',
  'Their knight bears down on f5, keeping your queen off it.',
  'Their e-pawn takes d5 opens the e-file for the rooks, toward your king.',
  'Before your move, checks, captures, threats: your pawn on h7 could be taken.',
  'Anything else, like queen takes g4, loses material in the line that follows.',
  'Good defence. Your knight steps out of the attack.',
  'Your king to b8 let them play rook to h3, which lines up an x-ray at your rook on h8.',
  'Their b4 makes a5 an outpost for the bishop — no enemy pawn can ever challenge it.',
  // THE COUNTER'S OWN BLIND SPOTS (2026-12-04): 448 of the 464 facts the
  // counter called whyless over the 16 masterclass main lines said their
  // reason in one of these forms. Each names what it acts on; the bare form of
  // each is in DESCRIPTIONS_NOT_WHY below.
  'The plan from here: break with c4 to hit their pawn on b5.',
  'Bring your rook on e1 to d2, on the d-file, with no pawn of its own in the way.',
  'Both kings are on the kingside, so there is no pawn race.',
  'Pushing the pawns in front of your own king only weakens it.',
  'You still have two minor pieces at home. Bring them out before anything else: a piece at home can\'t join the fight.',
  'They keep pushing the pawns in front of their own king — two so far, and every push leaves a hole beside it.',
  'Your queen on e2 is the glue — it alone holds b5 and d2. Move it or trade it and both come loose.',
  'Give your knight on f6 a second guard — one defender is one capture away from losing it.',
  'Overprotect it: a second guard means it can never be traded off cheaply.',
  'Your queen looks through their knight on c3 at their bishop and their king behind it — once their knight moves, the bishop is pinned.',
  'Their bishop looks through your knight on f3 at your queen behind it — move the knight and the knight is pinned.',
  'Their bishop on e3 is a bad piece — hemmed in behind its own pawns, with almost nowhere to go.',
  'Both of their checks give the checking piece away, while you still have Qa5+.',
  'Their …d6 shuts in their own bishop on e7 — the pawn now sits on its colour.',
  'Their Kxf1 gives up castling — the king has to find safety by hand now.',
  'Each bishop rules squares the other can never contest.',
  'Trade pieces, keep the pawns, and keep it simple — every trade makes your extra pawn count for more.',
  'Make that knight on f6 the boss of the board — from there it presses on everything around it.',
  "Don't drift into the endgame where it's a target.",
  'Double your rooks on it, so nothing can challenge them.',
  'Aim for the seventh rank, where a rook attacks their pawns from behind.',
  'The isolani gives you open files, but every trade makes it weaker.',
  'Their passed pawn on a2 is a long-term trump — still five pushes from queening.',
  // The review walk's own forms (2026-12-04), each naming what it acts on.
  'Your b4 grabs space on the queenside, taking a5 and c5 away from their pieces.',
  'Their worst piece is the knight on h5: it is stuck on the rim.',
  'Their worst piece is the bishop on g7: it has one square to go to.',
  'On h5 their knight reaches only four squares, against eight in the centre.',
  'Their rooks are still cut off: the bishop on c8 and the queen on e8 stand between them.',
  'With the queen off d1, your rooks are connected. Each one guards the other.',
  'Your Bb5 goes after their knight on c6, the only piece guarding the pawn on e5.',
  'Your move leaves your d-pawn with no guard, where h3 would have kept it defended.',
  'Bb3 plugs your own rook\'s b-file. Be4 keeps it open.',
  'The position had a plan and this move serves none of it. Be4 does.',
  'The bishop stood on a4, the square the pawn needs. Now it is out of the way.',
  'Castling gets your king to safety — a king left in the middle gets caught the moment the centre opens.',
  'After that line, their king faces one of your pieces, and three more are a move away.',
  'Their knight and their queen cover every square it could run to, and they threaten Qh1, checkmate.',
  'There it is — your bishop on h4. That was your plan: getting the bishop to h4, by way of g5.',
  'd5 freezes their d6 pawn on a dark square, where your bishop can go after it.',
  'Master games from here usually put their king on the other wing — expect opposite-side castling, which makes it a race of pawn storms.',
];

/** NEGATIVE CONTROL: descriptions with no reason. If the counter ever counts
 *  one of these, it is rewarding wording, not teaching. */
const DESCRIPTIONS_NOT_WHY = [
  'The pawn now covers b4 in their half.',
  'Your knight on c6 now eyes their pawn on e5 and their pawn on d4.',
  'The bishop rakes toward d3 and e4.',
  'They answer a4.',
  'The line so far is the Sicilian Defense: Alapin Variation.',
  'Your knight on c6 now touches eight squares, up from three on b8.',
  "Here's the stronger line — d5.",
  'Your rook stands on the b-file.',
  'c3 is a dark square in front of their pawns.',
  'Their queen on c8 pins your bishop on c4 against your queen on c3.',
  'Your knight lands on d5, where the bishop was.',
  'Your queen now has 2 of its squares on the d-file.',
  'Their bishop goes to b5.',
  'The h-file is half-open.',
  // The bare forms of the 2026-10-29 wordings stay descriptions.
  'Their pawn takes d5 and opens the e-file.',
  'The knight unpins.',
  'Your knight steps to f6.',
  'Their rook keeps the file.',
  'The rook lines up on the h-file.',
  // The bare forms of the 2026-11-11 wordings stay descriptions.
  'Their pawn reaches a1.',
  'You give check.',
  'Your rooks are on the back rank.',
  'Their rook goes to a2.',
  // The bare forms of the 2026-12-04 wordings stay descriptions — each new
  // pattern needs its object or its consequence named, so the stripped
  // sentence it came from must still read as a description.
  'Break with c4.',
  'Your rook on e1 goes to d2, on the d-file.',
  'Both kings are on the kingside.',
  'You push the pawns in front of your own king.',
  'You still have two minor pieces at home.',
  'Your queen on e2 holds b5 and d2.',
  'Your knight on f6 has one defender.',
  'Their knight on c3 moves.',
  'Their bishop looks through your knight on f3 at your queen behind it.',
  'Their bishop on e3 is hemmed in behind its own pawns.',
  'They have two checks, and you have Qa5+.',
  'Their …d6 puts a pawn on its own colour.',
  'Their Kxf1 moves the king off e1.',
  'The bishops are on opposite colours.',
  'Trade pieces and keep the pawns.',
  'You are a pawn up.',
  'Your knight stands on f6.',
  'The endgame is coming.',
  'You double your rooks on the e-file.',
  'A rook reaches the seventh rank.',
  'You trade a pair of pieces.',
  'Their passed pawn is on a2.',
  // The bare forms of the 2026-12-04 review wordings.
  'Your b4 advances the pawn to b4.',
  'Their knight is on h5.',
  'Their bishop is on g7.',
  'Their rooks are on a8 and f8.',
  'Your rooks are on a1 and e1.',
  'Their knight on c6 guards the pawn on e5.',
  'Your move puts the pawn on d4.',
  'Bb3 puts the bishop on b3.',
  'The position had a plan.',
  'The bishop stood on a4.',
  'You castle short.',
  'After that line, their king is on g8.',
  'Their knight and their queen are near your king.',
  'Your bishop is on h4.',
  'd5 puts your pawn next to their d6 pawn.',
  'Master games from here usually put their king on the other wing.',
];

describe('the why-counter (David 2026-10-14: consequence wordings count when they name what they act on)', () => {
  it.each(EFFECT_WHYS)('counts %s', (s) => expect(isWhyFn(s)).toBe(true));
  it.each(DESCRIPTIONS_NOT_WHY)('does not count %s', (s) => expect(isWhyFn(s)).toBe(false));
});

describe('turn length is an average over TEACHING turns (David 2026-10-15)', () => {
  it('filler lines never pull the average down', async () => {
    // @ts-expect-error — plain .mjs audit helper, no types.
    const { turnLength } = await import('../../scripts/audit-lib/why-count.mjs');
    const long = Array.from({ length: 100 }, () => 'idea').join(' ') + ' because it attacks your knight on c6.';
    const r = (turnLength as (l: string[]) => { turns: number; avg: number })([long, 'e4 — your move.', 'e5 — your move.', 'Nf3 — your move.']);
    expect(r.turns).toBe(1);
    expect(r.avg).toBeGreaterThan(100);
  });
});

describe('plan teaching tally (2026-10-15)', () => {
  it('a plan stated without its why fails; with the method and the why it passes', () => {
    expect(planTally(['The plan from here is to seize the open c-file. Here\'s how: put a rook on it.']).everyPlanHasWhy).toBe(false);
    expect(planTally(['The plan from here is to seize the open c-file.']).methodAsked).toBe(false);
    const ok = planTally(['How do you find a plan? Ask three things.', 'So: the plan from here is to win their weak pawn on d5. Why this one first? No pawn of theirs can protect it.']);
    expect(ok.everyPlanHasWhy && ok.methodAsked).toBe(true);
  });
  it('a passed pawn or extra material to convert is not owed the method (planThread.methodOwns)', () => {
    expect(planTally(["The plan changes here — now it's to get your passed pawn on e6 promoting. Why this one first? Nothing stops it."]).methodAsked).toBe(true);
    expect(planTally(['The plan from here is to convert your extra material. Why it matters: trades favour you.']).methodAsked).toBe(true);
  });
});

describe('prompts and menus are not teaching lines (prod Learn 2026-10-17)', () => {
  const isTeaching = isTeachingLine as (s: string) => boolean;
  it('a question-led find prompt and the session menu are not measured', () => {
    expect(isTeaching('Are you safe? Find each of your pieces that is in danger.')).toBe(false);
    expect(isTeaching("Your games are mapped. The two patterns hurting you most are ignoring a threat and same piece twice. Want a lesson on one of them — or the full set?")).toBe(false);
  });
  it('the review intro is setup in every form — in, against, or no opening (prod Review 2026-10-20)', () => {
    expect(isTeaching("Here's your game against the Sicilian Defense: Najdorf Variation, Zagreb Variation — you had White and it ended in a win.")).toBe(false);
    expect(isTeaching("Here's your game in the Vienna Game — you had White and it ended in a loss.")).toBe(false);
    expect(isTeaching("Here's your game — you had Black and it ended in a draw.")).toBe(false);
  });
  it('the focus\'s fixed line before every game is setup (prod Learn 2026-10-29)', () => {
    expect(isTeaching("Today's focus is tactics, finding and preventing them! You will have at least one chance this game for a winning tactic, but your opponent will also be trying to set up its own tactics. Stay vigilant!")).toBe(false);
  });
  it('NEGATIVE CONTROL: a question followed by a lesson is still teaching', () => {
    expect(isTeaching('Why this one first? A rook on an open file reaches their camp.')).toBe(true);
  });
});
