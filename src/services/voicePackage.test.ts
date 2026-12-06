// The package is the utterance. These are the properties that were lost when
// the phrasing model was removed from the live lane and the package went with
// it — David 2026-08-08: "We still need to be handing the phrase in a package.
// Deterministically… same rules apply, just now to Google voice."
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { buildVoicePackage, describeVoicePackage, spokenSentenceKeys, type VoiceFact, markableSquares, type VoiceFactKind } from './voicePackage';

/** Move 3 of the Pirc David played on prod — quiet, everything home. */
const PIRC_3 = 'rnbqkb1r/ppp1pppp/3p1n2/8/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 1 3';

const fact = (kind: VoiceFact['kind'], text: string, fen = PIRC_3): VoiceFact => ({ kind, text, fen });

describe('the voice package', () => {
  it('THE REGRESSION: refuses the three lines David actually heard', () => {
    // Each was spoken over this board announced as "the pin on the board".
    // None names a square, so the square-anchored grader alone cannot settle
    // them — the configuration check is what refuses them.
    const pkg = buildVoicePackage([
      fact('note', 'Doubled rooks on the open file x-ray the opposing rook behind a knight.'),
      fact('note', 'The passed pawn decides the game.'),
    ]);
    expect(pkg.spoken).toBe('');
    expect(pkg.kept).toEqual([]);
    expect(pkg.dropped.map((d) => d.reason)).toEqual(['board lacks doubled rooks', 'board lacks passed pawn']);
  });

  it('what is SPOKEN and what is LOGGED are one object', () => {
    // The divergence this file exists to end: the old code logged `factLines`
    // and spoke a separately-built string, so the audit could describe
    // something the student never heard.
    const pkg = buildVoicePackage([
      fact('computed', 'The knight on f6 is your most active piece.'),
      fact('threat', 'Their pawn on d4 is undefended.'),
    ]);
    expect(pkg.spoken).toBe(pkg.kept.map((f) => f.text).join(' '));
    expect(pkg.spoken).not.toBe('');
    expect(describeVoicePackage(pkg)).toContain('threat');
  });

  it('the filler lane can never displace teaching', () => {
    // `observation` exists because the positional read shared the note rank,
    // which let "your pawn on a2 is isolated" outrank a masterclass beat.
    const pkg = buildVoicePackage([
      fact('observation', 'Your pawn on a2 is isolated.'),
      fact('note', 'Fight for the centre early.'),
    ]);
    expect(pkg.kept.map((f) => f.kind)).toEqual(['note', 'observation']);
  });

  it('is deterministic — same facts in, same words out', () => {
    const facts = [fact('threat', 'Their pawn on d4 is undefended.'), fact('note', 'Fight for the centre early.')];
    expect(buildVoicePackage(facts).spoken).toBe(buildVoicePackage([...facts]).spoken);
  });

  it('judges each fact against ITS OWN board, not a shared one', () => {
    // Facts arrive from producers that ran at different moments — during an
    // animation the live FEN is not the FEN a fact was computed from, and
    // judging by the wrong board is the whole bug class. Same sentence, two
    // boards, opposite verdicts.
    const endgame = '8/8/8/3k4/8/8/4RR2/4K3 w - - 0 60';   // rooks doubled? no — e2/f2 are adjacent files
    const doubled = '8/8/8/3k4/8/8/4R3/4R1K1 w - - 0 60';   // e2 + e1, same file
    const claim = 'Doubled rooks decide it.';
    expect(buildVoicePackage([fact('computed', claim, endgame)]).spoken).toBe('');
    expect(buildVoicePackage([fact('computed', claim, doubled)]).spoken).toBe(claim);
  });

  it('a duplicate sentence is one sentence to the ear', () => {
    const pkg = buildVoicePackage([
      fact('computed', 'Their pawn on d4 is undefended.'),
      fact('note', 'their pawn on d4 is undefended'),
    ]);
    expect(pkg.kept).toHaveLength(1);
    expect(pkg.dropped[0]?.reason).toBe('duplicate');
  });

  it('NO BUDGET — every verified fact is spoken', () => {
    // David 2026-08-09: "No budget on the coach narrations! They should all be
    // free now!!" A 3-fact cap used to discard verified facts unheard; the
    // rationing existed for a per-call model cost that no longer exists.
    const board = new Chess(PIRC_3);
    expect(board.turn()).toBe('w');
    const pkg = buildVoicePackage([
      fact('mistake', 'One.'), fact('threat', 'Two.'), fact('opening', 'Three.'),
      fact('computed', 'Four.'), fact('note', 'Five.'), fact('observation', 'Six.'),
    ]);
    expect(pkg.kept).toHaveLength(6);
    expect(pkg.dropped).toEqual([]);
    // Rank still orders it, which is what makes an uncapped utterance safe: a
    // student who moves again mid-sentence only ever loses the tail.
    expect(pkg.kept.map((f) => f.kind))
      // NB the previous expectation listed an 'alert' kind that VoiceFactKind
      // has never had, so this ordering was never actually exercised. With a
      // real kind the ranker puts `threat` after `note`.
      .toEqual(['note', 'mistake', 'threat', 'opening', 'computed', 'observation']);
  });
});

// From David's live Vienna run, 2026-08-08.
describe('the join', () => {
  it('THE REGRESSION: a following fact starts a sentence, not a clause', () => {
    // He heard: "That takes your pawn. the knight on e4 sits on an outpost…"
    // and "There's a real pin here for you — look for it. the knight on e4…".
    // Each producer writes a standalone sentence; some open lowercase because
    // they were authored to be spliced mid-sentence. After a full stop that
    // lowercase reads as a mistake and HEARS as one — the voice drops pitch as
    // if continuing a clause.
    const fen = 'rnbqkb1r/ppp2ppp/8/3pP3/4n3/2N5/PPPP2PP/R1BQKBNR w KQkq - 0 5';
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'That takes your pawn.', fen },
      { kind: 'computed', text: 'the knight on e4 sits on an outpost no pawn can challenge.', fen },
    ]);
    expect(pkg.spoken).toBe('That takes your pawn. The knight on e4 sits on an outpost no pawn can challenge.');
  });

  it('capitalises the FIRST sentence too — the one it used to exempt', () => {
    // The guard read `isFirst || alreadyCapital ? leaveAlone : capitalise`,
    // which spared exactly the sentence that most needs a capital. David's
    // 2026-08-08 log opened a whole turn with "the knight on e4 sits on an
    // outpost no pawn can challenge." A sentence's POSITION has no bearing on
    // whether it starts with a capital.
    const fen = 'rnbqkb1r/ppp2ppp/8/3pP3/4n3/2N5/PPPP2PP/R1BQKBNR w KQkq - 0 5';
    const pkg = buildVoicePackage([
      { kind: 'computed', text: 'the knight on e4 sits on an outpost no pawn can challenge.', fen },
    ]);
    expect(pkg.spoken).toBe('The knight on e4 sits on an outpost no pawn can challenge.');
  });

  it('leaves a move name lowercase — capitalising a SAN would be wrong', () => {
    const fen = 'rnbqkb1r/ppp2ppp/8/3pP3/4n3/2N5/PPPP2PP/R1BQKBNR w KQkq - 0 5';
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'Careful.', fen },
      { kind: 'computed', text: 'dxe5 would open the file.', fen },
    ]);
    expect(pkg.spoken).toContain('dxe5');
    expect(pkg.spoken).not.toContain('Dxe5');
  });

  it('does not touch a first fact that is already a sentence', () => {
    const fen = 'rnbqkb1r/ppp2ppp/8/3pP3/4n3/2N5/PPPP2PP/R1BQKBNR w KQkq - 0 5';
    expect(buildVoicePackage([{ kind: 'threat', text: 'Careful here.', fen }]).spoken).toBe('Careful here.');
  });
});

describe('the corpus note is always first', () => {
  // David 2026-08-10, correcting a reading of his ordering that had put the
  // note fifth: "Corpus notes are always first. I was talking about after
  // corpus has ran out and we are on computer narrations."
  //
  // This is a gate rather than a comment because the mistake was easy to make
  // and invisible once made — everything still gets spoken, so nothing looks
  // broken; the student just hears the computed line where the taught one
  // should have led.
  const at = (kind: VoiceFactKind, text: string) => ({ kind, text, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' });

  it('leads with the note against every computed lane at once', () => {
    const pkg = buildVoicePackage([
      at('threat', 'Threat line.'),
      at('plan', 'Plan line.'),
      at('drawback', 'Drawback line.'),
      at('note', 'Note line.'),
    ]);
    expect(pkg.spoken.startsWith('Note line.'), `note did not lead: ${pkg.spoken}`).toBe(true);
  });

  it('orders the computed lanes backwards, forward, threat', () => {
    const pkg = buildVoicePackage([
      at('threat', 'Threat line.'),
      at('plan', 'Plan line.'),
      at('drawback', 'Drawback line.'),
    ]);
    const order = ['Drawback', 'Plan', 'Threat']
      .map((w) => pkg.spoken.indexOf(w));
    expect(order.every((i) => i >= 0), `a lane was dropped: ${pkg.spoken}`).toBe(true);
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1], `wrong order: ${pkg.spoken}`).toBeLessThan(order[i]);
    }
  });

});

// David 2026-08-10, having listened back to a live game: "I think I heard a
// double sentence." His iPhone transcript had five, all this shape.
describe('the same observation is never said twice with different morals', () => {
  const FEN = 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';

  it('THE REGRESSION: drops the second reading of the same loose piece', () => {
    // The alert lane and the running commentary both read the same undefended
    // knight off the same board, and both said so. Neither is wrong, and the
    // exact-match guard cannot see it because the sentences differ in their
    // TAILS — the observation is shared, the moral bolted to it is not.
    const pkg = buildVoicePackage([
      { kind: 'tactic', text: "Their knight on c3 is undefended — there's something to win here.", fen: FEN },
      { kind: 'observation', text: 'Their knight on c3 is undefended — an undefended piece is the seed of a tactic.', fen: FEN },
    ]);
    expect(pkg.kept.length, `heard twice: ${pkg.spoken}`).toBe(1);
    expect(pkg.dropped[0]?.reason).toContain('same observation');
  });

  it('keeps the FIRST one — the ranked lane wins, as everywhere else', () => {
    const pkg = buildVoicePackage([
      { kind: 'tactic', text: "Their knight on c3 is undefended — there's something to win here.", fen: FEN },
      { kind: 'observation', text: 'Their knight on c3 is undefended — an undefended piece is the seed of a tactic.', fen: FEN },
    ]);
    expect(pkg.spoken).toContain("something to win here");
  });

  it('does NOT collapse two different warnings that share an opener', () => {
    // "Watch out —" is an opener two genuinely different threats are entitled
    // to. Collapsing on it would silence real news, which is the opposite
    // failure and a worse one.
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'Watch out — the knight on c6 is attacked.', fen: FEN },
      { kind: 'tactic', text: 'Watch out — your bishop on c4 has no retreat.', fen: FEN },
    ]);
    expect(pkg.kept.length, 'a real second warning was swallowed').toBe(2);
  });

  it('does not collapse two facts about the same piece that say different things', () => {
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'Watch out — the knight on e4 is attacked and undefended.', fen: FEN },
      { kind: 'computed', text: 'The knight on e4 sits on an outpost no pawn can challenge.', fen: FEN },
    ]);
    expect(pkg.kept.length).toBe(2);
  });
});

describe('a note authored AT this board is untouched by the plan', () => {
  const FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6';

  it('never touches a note authored AT this board', () => {
    // The corpus note is always first (the 90/10 rule), and a routine plan
    // never displaces it.
    const pkg = buildVoicePackage([
      fact('note', 'The knight on c6 guards e5.', FEN),
      fact('plan', 'They want to win a pawn.', FEN),
    ]);
    expect(pkg.kept.map((f) => f.kind)).toEqual(['note', 'plan']);
  });
});

describe('the mistake callout leads, the coach\'s own sits behind it', () => {
  // David 2026-08-10: "Should be number two on the list, right behind the
  // mistake call out." A student hears their own move judged before they hear
  // anyone else's; the coach admitting its blunder lands second, not first.
  const FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6';
  const at = (kind: VoiceFact['kind'], text: string): VoiceFact => ({ kind, text, fen: FEN });

  it('puts the student\'s mistake ahead of every other computed lane', () => {
    const pkg = buildVoicePackage([
      at('threat', 'Careful here.'),
      at('plan', 'They want to win a pawn.'),
      at('drawback', 'That took your last defender off d5.'),
      at('mistake', 'a3 was a mistake. Bg5 was the move.'),
    ]);
    expect(pkg.kept[0]?.kind).toBe('mistake');
  });

  it('puts the coach\'s own admission immediately behind it', () => {
    const pkg = buildVoicePackage([
      at('drawback', 'That took your last defender off d5.'),
      at('coachMistake', 'That was a blunder from me.'),
      at('mistake', 'a3 was a mistake.'),
    ]);
    expect(pkg.kept.map((f) => f.kind)).toEqual(['mistake', 'coachMistake', 'drawback']);
  });

  it('still leaves the corpus note first — that rule is untouched', () => {
    const pkg = buildVoicePackage([
      at('mistake', 'a3 was a mistake.'),
      at('note', 'The knight on c6 guards e5.'),
    ]);
    expect(pkg.kept[0]?.kind).toBe('note');
  });

});

describe('the board is drawn from the package, not from the prose', () => {
  // David 2026-08-10: "It needs to be deterministic, handed in the package."
  //
  // Marks used to be coupled to speech by scanning the utterance for something
  // square-shaped — `said.includes('e5')`. That is a validator on text: it
  // passes on an accidental substring and fails on a square the sentence names
  // in words, and per G0 it is the shape to stop writing. The squares now come
  // in ON the fact, so a mark exists because its claim survived.
  const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  it('offers the squares of a fact that survived', () => {
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'Careful — that piece is under fire.', fen: FEN, squares: ['e5'] },
    ]);
    expect(pkg.kept.length).toBe(1);
    expect(markableSquares(pkg)).toEqual(['e5']);
  });

  it('marks a square the sentence never spells out', () => {
    // The exact case the substring check got wrong. "That piece is under fire"
    // names no square, and the mark is the whole point of saying it.
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'Careful — that piece is under fire.', fen: FEN, squares: ['c6'] },
    ]);
    expect(markableSquares(pkg)).toContain('c6');
  });

  it('takes the marks away with a claim it REFUSED', () => {
    // The coupling, in one line, for every lane at once: a dropped fact cannot
    // be drawn, because its squares left with it.
    const pkg = buildVoicePackage([
      { kind: 'threat', text: 'READING FACTS (GROUND TRUTH): e5', fen: FEN, squares: ['e5'] },
    ]);
    expect(pkg.kept.length, 'a directive was allowed into the package').toBe(0);
    expect(markableSquares(pkg)).toEqual([]);
  });

  it('never offers something that is not a square', () => {
    const pkg = buildVoicePackage([
      { kind: 'tactic', text: 'There is a loose piece here.', fen: FEN, squares: ['e5', 'z9', '', 'e5'] },
    ]);
    expect(markableSquares(pkg)).toEqual(['e5']);
  });

  it('is empty for a package whose facts carry no squares', () => {
    const pkg = buildVoicePackage([
      { kind: 'note', text: 'The bishop pin is the point of this opening.', fen: FEN },
    ]);
    expect(markableSquares(pkg)).toEqual([]);
  });
});

// ── ONE FACT, ONE UTTERANCE, ACROSS BOTH PACKAGES ─────────────────────────
// David's own game, 2026-08-11, read back from PostHog by session id. A turn
// speaks twice by design (instant + late) and every dedupe rule lived inside
// ONE assembly, so a fact both producers computed was spoken twice, seconds
// apart. Eleven times in a twenty-minute game. Each case below is a verbatim
// pair from that transcript.
describe('the late package does not repeat what the turn already said', () => {
  // Kings only: every claim here is squareless prose about plans, so board
  // grading has nothing to refuse and the dedupe is what is under test.
  const FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

  it('drops a fact the instant package already spoke verbatim (00:29:16 → 00:29:25)', () => {
    const said = 'They want to walk the rook round to d5, by way of d8. You want to walk the bishop round to d5, by way of e4.';
    const pkg = buildVoicePackage([{ kind: 'plan', text: said, fen: FEN }], said);
    expect(pkg.spoken).toBe('');
    expect(pkg.dropped[0]?.reason).toBe('already said this turn');
  });

  it('keeps the NEW half and drops the repeated half (00:32:14 → 00:32:32)', () => {
    // The late fact bolts one new sentence onto one already spoken. Dropping
    // the whole fact would lose the new half; keeping it repeats the old one.
    const instant = 'They want to walk the bishop round to e5, by way of c7, pull the pawns away from your king and prise open the h-file.';
    const late = `That let them land a skewer, swing pieces toward your king and trade off the bishop. ${instant}`;
    const pkg = buildVoicePackage([{ kind: 'drawback', text: late, fen: FEN }], instant);
    expect(pkg.spoken).toBe('That let them land a skewer, swing pieces toward your king and trade off the bishop.');
  });

  it('drops the event line without swallowing the teaching behind it (00:16:27 → 00:16:38)', () => {
    const teaching = "The d-file is half-open for you — that's where a rook wants to be.";
    const pkg = buildVoicePackage(
      [{ kind: 'observation', text: teaching, fen: FEN }],
      `That takes your pawn. ${teaching}`,
    );
    expect(pkg.spoken).toBe('');
  });

  it('a fact the turn has NOT said is untouched', () => {
    const pkg = buildVoicePackage(
      [{ kind: 'plan', text: 'You want to prise open the c-file.', fen: FEN }],
      'That takes your pawn. The d-file is half-open for you.',
    );
    expect(pkg.spoken).toBe('You want to prise open the c-file.');
  });

  it('with nothing said yet, behaves exactly as before', () => {
    const pkg = buildVoicePackage([{ kind: 'plan', text: 'You want to win a pawn.', fen: FEN }]);
    expect(pkg.spoken).toBe('You want to win a pawn.');
  });

  it("a refused fact takes its marks with it", () => {
    const said = 'You want to prise open the c-file.';
    const pkg = buildVoicePackage(
      [{ kind: 'plan', text: said, fen: FEN, squares: ['c4'] }],
      said,
    );
    expect(markableSquares(pkg)).toEqual([]);
  });
});

// David 2026-09-13: "don't let it repeat phrases … checking every turn for new
// and different teaching phrases. Same with all of the other calculators!!" The
// within-turn `alreadySaid` guard (above) only covers ONE turn's two packages;
// `priorKeys` is the CROSS-turn, cross-lane guarantee — an uncastled king is
// true for ten plies and must be said once, not ten times.
describe('cross-turn novelty (priorKeys) — no lane repeats a phrase all game', () => {
  const FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

  it('drops a phrase already spoken on an EARLIER turn (reason: duplicate, not "already said this turn")', () => {
    const line = 'You want to activate the king toward the centre.';
    const prior = new Set(spokenSentenceKeys({ kept: [{ kind: 'plan', text: line, fen: FEN }] }));
    const pkg = buildVoicePackage([{ kind: 'plan', text: line, fen: FEN }], undefined, prior);
    expect(pkg.spoken).toBe('');
    // 'duplicate' (an earlier turn), NOT 'already said this turn' (this turn) —
    // the two point at different bugs when a silent package is diagnosed.
    expect(pkg.dropped[0]?.reason).toBe('duplicate');
  });

  it('a DIFFERENT phrase is untouched by the prior-turn set', () => {
    const prior = new Set(spokenSentenceKeys({
      kept: [{ kind: 'plan', text: 'You want to activate the king toward the centre.', fen: FEN }],
    }));
    const pkg = buildVoicePackage([{ kind: 'plan', text: 'You want to win the exchange.', fen: FEN }], undefined, prior);
    expect(pkg.spoken).toBe('You want to win the exchange.');
  });

  it('spokenSentenceKeys returns one key per kept sentence, in a form priorKeys suppresses', () => {
    // Squareless plan prose so board-grading has nothing to refuse on the
    // kings-only board — the dedupe round-trip is what is under test.
    const line = 'You want to win a pawn. Then you activate the king.';
    const pkg = buildVoicePackage([{ kind: 'plan', text: line, fen: FEN }]);
    const keys = spokenSentenceKeys(pkg);
    expect(keys.length).toBe(2);
    // Round-trip: feeding those keys back as priorKeys silences the same fact.
    const next = buildVoicePackage([{ kind: 'plan', text: line, fen: FEN }], undefined, new Set(keys));
    expect(next.spoken).toBe('');
  });

  it('no priorKeys behaves exactly as before (backward-compatible)', () => {
    const pkg = buildVoicePackage([{ kind: 'plan', text: 'You want to win a pawn.', fen: FEN }]);
    expect(pkg.spoken).toBe('You want to win a pawn.');
  });
});

describe('a move question is never left bare (hand walk 2026-09-24)', () => {
  it('when the answer was already said, the question goes with it', () => {
    const pkg = buildVoicePackage(
      [fact('computed', 'gxf3? Then Nf4, and it falls apart. Rd2? Clearly worse here.')],
      'Then Nf4, and it falls apart.',
    );
    expect(pkg.spoken).not.toMatch(/gxf3\?(?! Then)/);
    expect(pkg.spoken).toContain('Rd2? Clearly worse here.');
  });
});

describe('"Here\'s how" never opens a line on its own (hand walk 2026-09-24)', () => {
  it('when the sentence it explains was already said, the method goes with it', () => {
    const pkg = buildVoicePackage(
      [fact('computed', "Watch what they threaten. Here's how: their move first, always.")],
      'Watch what they threaten.',
    );
    expect(pkg.spoken).not.toMatch(/^Here['’]s how/);
  });
});

describe('a frame is not part of the claim (hand walk 1380, move 25)', () => {
  it('"Watch out — X" and "X" are one claim', () => {
    const pin = 'their rook on f8 pins your bishop on f4 against your rook on f3.';
    const pkg = buildVoicePackage([
      { kind: 'computed', text: `Watch out — ${pin}` },
      { kind: 'computed', text: pin[0].toUpperCase() + pin.slice(1) },
    ] as Parameters<typeof buildVoicePackage>[0]);
    expect(pkg.spoken.match(/pins your bishop/g)?.length).toBe(1);
  });
  it('a bare "Check." still keys as itself', () => {
    const pkg = buildVoicePackage([{ kind: 'computed', text: 'Check.' }] as Parameters<typeof buildVoicePackage>[0]);
    expect(pkg.spoken).toBe('Check.');
  });
});

describe('"Remember —" is a frame too (walk 2340, move 28)', () => {
  it('the definition is said once', () => {
    const def = 'a discovered attack unveils a second attacker by moving the piece in front, so two threats land at once.';
    const pkg = buildVoicePackage([
      { kind: 'computed', text: `There's a discovered attack here for you — have a look. Remember — ${def}` },
      { kind: 'computed', text: def[0].toUpperCase() + def.slice(1) },
    ] as Parameters<typeof buildVoicePackage>[0]);
    expect(pkg.spoken.match(/unveils a second attacker/g)?.length).toBe(1);
  });
});

describe('one claim, however it is framed (1200 walk 2026-09-27)', () => {
  it('"You have a back-rank threat: the king on g8…" then "Their king on g8…" is one claim', () => {
    const first = 'You have a back-rank threat: the king on g8 has no escape square and the back rank can be invaded from d1.';
    const pkg = buildVoicePackage([{ text: 'Their king on g8 has no escape square and the back rank can be invaded from d1 — a back-rank weakness leaves the king boxed in.', rank: 'computed' } as never], first);
    expect(pkg.spoken).not.toMatch(/king on g8 has no escape/);
  });
  it('NEGATIVE CONTROL: a different claim about the same king still speaks', () => {
    const first = 'You have a back-rank threat: the king on g8 has no escape square and the back rank can be invaded from d1.';
    const pkg = buildVoicePackage([{ text: 'Their king on g8 is short of defenders on the dark squares.', rank: 'computed' } as never], first);
    expect(pkg.spoken).toMatch(/dark squares/);
  });
});

describe('the claim ledger — checked at speak time (1200 walk 2026-09-27, ply 37)', () => {
  const key = 'concept:back_rank:d1,d8,g8';
  const instant = buildVoicePackage([
    { kind: 'tactic', text: 'You have a back-rank threat: the king on g8 has no escape square.', claims: [key] },
  ] as never);
  const ledger = new Set(spokenSentenceKeys(instant));
  const late = (claims?: string[]) => buildVoicePackage([
    { kind: 'computed', text: 'Nxc5 was a blunder — Qxc5 was the move.' },
    { kind: 'computed', text: 'A boxed-in monarch on the eighth rank can be mated by a rook arriving on d8.', claims },
  ] as never, undefined, ledger);
  it('a claim the instant lane spoke is dropped from the late package — only that clause', () => {
    const pkg = late([key]);
    expect(pkg.spoken).toMatch(/Qxc5 was the move/);
    expect(pkg.spoken).not.toMatch(/boxed-in monarch/);
  });
  it('NEGATIVE CONTROL: the same words with no claim, or another claim, still speak', () => {
    expect(late(undefined).spoken).toMatch(/boxed-in monarch/);
    expect(late(['concept:pin:c6,c8,d8']).spoken).toMatch(/boxed-in monarch/);
  });
  it('within one package the second fact with the claim is dropped', () => {
    const pkg = buildVoicePackage([
      { kind: 'tactic', text: 'You have a back-rank threat on g8.', claims: [key] },
      { kind: 'computed', text: 'A boxed-in monarch on the eighth rank.', claims: [key] },
    ] as never);
    expect(pkg.spoken).toMatch(/back-rank threat/);
    expect(pkg.spoken).not.toMatch(/boxed-in/);
  });
});

describe('review door fixes (2026-09-30)', () => {
  const FEN0 = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  it('"Do not move the pawns…" is teaching, not a model instruction; shouted scaffolding still is', async () => {
    const { buildVoicePackage } = await import('./voicePackage');
    expect(buildVoicePackage([{ kind: 'computed', text: 'Do not move the pawns in front of your own king without a concrete reason.', fen: FEN0 }]).spoken).toMatch(/^Do not move/);
    expect(buildVoicePackage([{ kind: 'computed', text: 'DO NOT invent squares.', fen: FEN0 }]).spoken).toBe('');
  });
  it('a sentence true on the board BEFORE the move survives when altFen names it', async () => {
    const { buildVoicePackage } = await import('./voicePackage');
    const after = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1';
    const text = 'Your knight on g1 was still at home.';
    expect(buildVoicePackage([{ kind: 'computed', text, fen: after }]).spoken).toBe('');
    expect(buildVoicePackage([{ kind: 'computed', text, fen: after, altFen: FEN0 }]).spoken).toBe(text);
  });
});

describe('a sentence conditional on a move is graded on the board after it (scale replay 2026-10-06)', () => {
  const fen = '2kr1b1r/1p1q1ppp/1nn5/pN2N3/P1p5/2P4P/1PBP1PP1/R1BbR1K1 w - - 0 16';
  it('"Na7+? That drops the knight on a7." survives — it is true after Na7+', () => {
    expect(buildVoicePackage([{ kind: 'computed', text: 'Na7+? That drops the knight on a7.', fen }]).spoken).toBe('Na7+? That drops the knight on a7.');
  });
  it('a present-tense claim about the same square is still dropped', () => {
    expect(buildVoicePackage([{ kind: 'computed', text: 'Your knight on a7 is strong.', fen }]).spoken).toBe('');
  });
});

describe('a fact said with a line is graded along that line too (scale replay 2026-10-06)', () => {
  it('a claim true after the line speaks when the line is attached', () => {
    const fen = '2kr1b1r/1p1q1ppp/1nn5/pN2N3/P1p5/2P4P/1PBP1PP1/R1BbR1K1 w - - 0 16';
    const text = 'Your knight on a7 gives check.';
    expect(buildVoicePackage([{ kind: 'computed', text, fen }]).spoken).toBe('');
    expect(buildVoicePackage([{ kind: 'computed', text, fen, lines: [{ fen, sans: ['Na7+'] }] }]).spoken).toBe(text);
  });
});

describe('one sentence, one key (Alekhine walk 2026-10-19)', () => {
  it('"Your c4 …" and "c4 …" are the same sentence', () => {
    const pkg = buildVoicePackage([
      fact('computed', 'Your c4 takes space on the queenside and keeps an eye on d5.'),
      fact('computed', 'c4 takes space on the queenside and keeps an eye on d5.'),
    ]);
    expect(pkg.kept).toHaveLength(1);
  });
  it('NEGATIVE CONTROL: two different claims about the same move both speak', () => {
    const pkg = buildVoicePackage([
      fact('computed', 'Your c4 takes space on the queenside and keeps an eye on d5.'),
      fact('computed', 'c4 also opens a diagonal for the queen toward a4.'),
    ]);
    expect(pkg.kept).toHaveLength(2);
  });
});

describe('a question line ends its sentence INSIDE its closing mark (". ." at ply 17, Smith-Morra replay 2026-10-19)', () => {
  it('joinSpoken puts no bare "." after the mark — the answer and the closer were joined as ". ."', async () => {
    const { askThenAnswer, THINK_MARK, withoutTags } = await import('../utils/thinkPause');
    const { joinSpoken } = await import('./voicePackage');
    const said = joinSpoken([{ kind: 'point', text: askThenAnswer('Why this one first?', 'It wins a pawn.', () => null) } as never]);
    // Read the marks the way the voice did before the wordless-segment filter.
    const heard = withoutTags(said).split(THINK_MARK).map((s) => s.trim()).filter(Boolean).join(' ');
    expect(heard).toBe('Why this one first? It wins a pawn.');
    expect(said.endsWith(THINK_MARK)).toBe(true);
  });
  it('an answer with no full stop gets it inside the mark, never after it', async () => {
    const { askThenAnswer, THINK_MARK, withoutTags } = await import('../utils/thinkPause');
    const { joinSpoken } = await import('./voicePackage');
    const said = joinSpoken([{ kind: 'point', text: askThenAnswer('What is their knight doing?', 'heading for d4', () => null) } as never]);
    expect(withoutTags(said)).toBe(`What is their knight doing? ${THINK_MARK} heading for d4. ${THINK_MARK}`);
  });
});

describe('a trimmed fact keeps only the marks its words still state (marks sweep 2026-11-08)', () => {
  it('the square said only in the cut sentence goes with it', () => {
    const c = new Chess(); for (const s of ['e4', 'e5', 'Nf3', 'Nf6', 'Bc4']) c.move(s);
    const board = c.fen();
    const pkg = buildVoicePackage([
      { kind: 'note', text: 'Their knight on f6 is loose.', fen: board, squares: ['f6'] },
      { kind: 'note', text: 'Your bishop on c4 eyes f7. Their knight on f6 is loose.', fen: board, squares: ['c4', 'f7', 'f6'] },
    ]);
    const second = pkg.kept.find((f) => f.text.startsWith('Your bishop'));
    expect(second?.text).toBe('Your bishop on c4 eyes f7.');
    expect(second?.squares).toEqual(['c4', 'f7']);
  });
});

describe('nameOnce — a pawn said again keeps its file (prod Review 2026-11-21: "Their weak spot you can reach is the pawn")', () => {
  it('"their pawn on d4" again is "their d-pawn", never "their pawn"', async () => {
    const { nameOnce } = await import('./voicePackage');
    expect(nameOnce('You hit their pawn on d4. Their weak spot is their pawn on d4.')).toBe('You hit their pawn on d4. Their weak spot is their d-pawn.');
    expect(nameOnce('Hit your knight on f3. Then your knight on f3 moves.')).toBe('Hit your knight on f3. Then your knight moves.');
  });
});

describe('nameOnce — the full name once (human voice rule 3)', () => {
  it('a piece named again drops its square', async () => {
    const { nameOnce } = await import('./voicePackage');
    expect(nameOnce('It stops …Bh5, which would pin your knight on f3. It also unpins your knight on f3.'))
      .toBe('It stops …Bh5, which would pin your knight on f3. It also unpins your knight.');
  });
  it('two pieces of one kind keep their squares', async () => {
    const { nameOnce } = await import('./voicePackage');
    const t = 'It hits their knight on d5. Their knight on e4 is loose. And their knight on d5 falls.';
    expect(nameOnce(t)).toBe(t);
  });
  it('a pawn keeps its file instead: no other pawn shares it', async () => {
    const { nameOnce } = await import('./voicePackage');
    expect(nameOnce('It hits their pawn on d5. Their pawn on e4 is loose. And their pawn on d5 falls.'))
      .toBe('It hits their pawn on d5. Their pawn on e4 is loose. And their d-pawn falls.');
  });
  it('a pawn whose square was already said twice is said by its file (sicilianClosed 56)', async () => {
    const { nameOnce } = await import('./voicePackage');
    expect(nameOnce('Your rook hits c2. c2 holds d3. The worst is the pawn on c2.'))
      .toBe('Your rook hits c2. c2 holds d3. The worst is the c-pawn.');
  });
  it('the same piece named with "the" is the piece already named', async () => {
    const { nameOnce } = await import('./voicePackage');
    expect(nameOnce('The target is the bishop on c5. Count the attackers on their bishop on c5.'))
      .toBe('The target is the bishop on c5. Count the attackers on their bishop.');
    expect(nameOnce('Your knight on f3 is pinned. The knight on f3 cannot move.'))
      .toBe('Your knight on f3 is pinned. The knight cannot move.');
    // A piece said to move between the mentions keeps its full name after it.
    expect(nameOnce('Their knight can hit your rook on e8. But your …Re7 stops it. What works: the rook on e8.'))
      .toBe('Their knight can hit your rook on e8. But your …Re7 stops it. What works: the rook on e8.');
    // NEGATIVE CONTROL: a different square keeps its name.
    expect(nameOnce('Their bishop on c5 is loose. The bishop on e7 is not.')).toBe('Their bishop on c5 is loose. The bishop on e7 is not.');
  });
});

describe('a line that waits for the ask is never drawn (2026-12-06)', () => {
  it('keptLines skips onAsk lines', async () => {
    const { keptLines } = await import('./voicePackage');
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const f = { text: 'x', lines: [{ fen, sans: ['e4', 'e5'], onAsk: true }, { fen, sans: ['d4'] }] } as unknown as import('./voicePackage').VoiceFact;
    const out = keptLines({ kept: [f] }, 'w');
    expect(out).toHaveLength(1);
    expect(out[0].arrows[0].san).toBe('d4');
  });
});
