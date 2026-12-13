import { describe, it, expect } from 'vitest';
import { sanitizeForTTS, detectSanitizerLeak } from './voiceService';

/**
 * Regression coverage for the TTS sanitizer — the last line of defense
 * before narration reaches the speech engine. Covers every piece-letter
 * shorthand shape we've seen the LLM emit in real sessions plus the
 * common-English false-positive cases we explicitly DON'T want to
 * mangle ("Plan B", "R.I.P.", "Dr. P").
 */
describe('sanitizeForTTS', () => {
  describe('piece-letter shorthand — should expand', () => {
    const expandCases: [string, string][] = [
      ['hanging P on f3', 'hanging pawn on f3'],
      ['hanging P', 'hanging pawn'],
      ['hanging Q', 'hanging queen'],
      ['the N on c3', 'the knight on c3'],
      ["Your hanging P on f3", 'Your hanging pawn on f3'],
      ['P is hanging', 'pawn is hanging'],
      ['P on f3', 'pawn on f3'],
      ['Q to d1', 'queen to d1'],
      ['N from b1 to c3', 'knight from b1 to c3'],
      ["Black's P on f3", "Black's pawn on f3"],
      ['weak P on f3', 'weak pawn on f3'],
      ['protect P', 'protect pawn'],
      ['save P', 'save pawn'],
      ['lose P', 'lose pawn'],
      ['hang P', 'hang pawn'],
      ['Watch the P.', 'Watch the pawn.'],
      ['Grab the P!', 'Grab the pawn!'],
      ['the B attacks the R', 'the bishop attacks the rook'],
      ['the piece at f3 (P) is hanging', 'the piece at f3 (pawn) is hanging'],
    ];
    for (const [input, expected] of expandCases) {
      it(`${JSON.stringify(input)} → ${JSON.stringify(expected)}`, () => {
        expect(sanitizeForTTS(input)).toBe(expected);
      });
    }
    // Smart-apostrophe regression: the LLM sometimes emits RIGHT SINGLE
    // QUOTATION MARK (U+2019) in "white's" / "black's" / "opponent's"
    // instead of ASCII '. normalizePieceShorthand now normalises these
    // to ASCII before the regexes run, so the piece letter still expands.
    // Same for smart double quotes and en/em dashes.
    it('white’s R expands via smart-apostrophe normalisation', () => {
      expect(sanitizeForTTS("white’s R is active")).toBe("white's rook is active");
    });
    it('black’s N expands via smart-apostrophe normalisation', () => {
      expect(sanitizeForTTS("black’s N to c6")).toBe("black's knight to c6");
    });
    it('opponent’s Q expands via smart-apostrophe normalisation', () => {
      expect(sanitizeForTTS("opponent’s Q on d5")).toBe("opponent's queen on d5");
    });
  });

  describe('bracketed / arrowed piece-on-square shorthand', () => {
    it('"P(f3)" is expanded to "pawn on f3"', () => {
      // We accept the trailing ")" left behind — downstream TTS handles it fine.
      expect(sanitizeForTTS('The P(f3) is hanging')).toContain('pawn on f3');
    });
    it('arrow shorthand "P → f3" → "pawn on f3"', () => {
      expect(sanitizeForTTS('P → f3')).toBe('pawn on f3');
    });
    it('dashed shorthand "P-f3" → "pawn on f3"', () => {
      expect(sanitizeForTTS('see P-f3')).toContain('pawn on f3');
    });
    it('parenthesized "(on f3)" form still expands', () => {
      expect(sanitizeForTTS('P (on f3)')).toContain('pawn on f3');
    });
  });

  describe('SAN moves', () => {
    it('"Nxf7" → "knight takes f7"', () => {
      expect(sanitizeForTTS('Nxf7 is the move')).toBe('Knight takes f7 is the move');
    });
    it('"Bc4" → "bishop to c4"', () => {
      expect(sanitizeForTTS('play Bc4')).toBe('play bishop to c4');
    });
    it('disambiguated "Rad8" → "a-rook to d8"', () => {
      expect(sanitizeForTTS('Rad8 centralises the rook')).toBe('A-rook to d8 centralises the rook');
    });
    it('disambiguated capture "Nbxd2" → "b-knight takes d2"', () => {
      expect(sanitizeForTTS('then Nbxd2')).toBe('then b-knight takes d2');
    });
    it('rank-disambiguated "R1e2" → "rook from the first rank to e2"', () => {
      expect(sanitizeForTTS('R1e2 holds')).toBe('Rook from the first rank to e2 holds');
    });
    it('natural disambiguation does not trip the sanitizer-leak detector', () => {
      // "knight b to d2" (old form) had a lone "b to" the leak detector
      // flagged; "b-knight to d2" must not.
      expect(detectSanitizerLeak(sanitizeForTTS('then Nbd2'))).toBe(false);
    });
    it('pawn capture "exd5" → "e-pawn takes d5"', () => {
      expect(sanitizeForTTS('exd5 opens the center')).toBe('E-pawn takes d5 opens the center');
    });
    it('strips move-number prefixes so Polly never reads "1." as "one"', () => {
      // White counters: "1.d4 and 2.c4" → "d4 and c4" (plain pawn pushes
      // pass through the SAN pass untouched).
      expect(sanitizeForTTS('Magnus plays 1.d4 and 2.c4')).toBe('Magnus plays d4 and c4');
    });
    it('strips a move-number prefix in front of a piece move', () => {
      expect(sanitizeForTTS('then 2.Nc3 develops')).toBe('then knight to c3 develops');
    });
    it('strips a black-move ellipsis counter "1...d5"', () => {
      expect(sanitizeForTTS('reply 1...d5 equalises')).toBe('reply d5 equalises');
    });
    it('does NOT strip ordinary numbers with a trailing space', () => {
      expect(sanitizeForTTS('step 1. develop your pieces')).toBe('step 1. develop your pieces');
    });
    it('does NOT strip a decimal like a price or eval', () => {
      expect(sanitizeForTTS('about 1.50 better')).toBe('about 1.50 better');
    });
    it('castling "O-O" → "castle kingside"', () => {
      expect(sanitizeForTTS('then O-O')).toBe('then castle kingside');
    });
    it('castling "O-O-O" → "castle queenside"', () => {
      expect(sanitizeForTTS('then O-O-O')).toBe('then castle queenside');
    });
  });

  describe('general-English false-positive guards', () => {
    const noChangeCases = [
      'Plan B',
      'Plan B.',
      'Section R',
      'part Q',
      'Dr. P',
      'R.I.P.',
      'Q and A',
      'Option B',
      'Table 1: P vs Q matchup',
    ];
    for (const input of noChangeCases) {
      it(`${JSON.stringify(input)} is left unchanged`, () => {
        expect(sanitizeForTTS(input)).toBe(input);
      });
    }
  });

  describe('detectSanitizerLeak (defense-in-depth)', () => {
    // Should flag — piece-letter shorthand in a chess context
    const shouldLeak = [
      'hanging P on f3',
      'the Q attacks',
      'your R is pinned',
      'save the B',
      'N hangs',
      'P to d4',
      "Black's P on d5",
    ];
    for (const t of shouldLeak) {
      it(`flags ${JSON.stringify(t)}`, () => {
        expect(detectSanitizerLeak(t)).toBe(true);
      });
    }

    // Should NOT flag — sanitized output or general English
    const shouldNotLeak = [
      'hanging pawn on f3',
      'the queen attacks',
      "white's rook is active",
      "black's knight to c6",
      "opponent's queen on d5",
      'Plan B',
      'Section R',
      'Q and A',
      'Dr. P',
      'R.I.P.',
      'This is just normal narration without chess shorthand.',
      // A FILE letter naming a pawn or a file is not a piece letter (prod
      // sanitizer-leak alerts 2026-11-23..25, every one of them these words).
      'it would be kicked by their b-pawn',
      'it concedes an isolated pawn on the b-file of your own',
      'White lines the rook up on the b-file behind the b4-pawn',
      'Their b-pawn looks loose',
      'From there it would hit their knight and their b-pawn.',
      'So b-knight to d2 starts a classic tour',
      'The Réti — knight to f3 and c4 with a kingside fianchetto',
      '',
    ];
    for (const t of shouldNotLeak) {
      it(`passes ${JSON.stringify(t)}`, () => {
        expect(detectSanitizerLeak(t)).toBe(false);
      });
    }
  });

  describe('edge cases', () => {
    it('handles empty string', () => {
      expect(sanitizeForTTS('')).toBe('');
    });
    it('handles plain prose without chess notation', () => {
      const text = 'This is a normal sentence without any chess shorthand.';
      expect(sanitizeForTTS(text)).toBe(text);
    });
    it('handles already-expanded narration', () => {
      const text = 'The knight on f3 is hanging.';
      expect(sanitizeForTTS(text)).toBe(text);
    });
    it('handles mixed shapes in one sentence', () => {
      // "a B" via AFTER_CONTEXT + "Q to d8" via ISOLATED → both expanded
      expect(sanitizeForTTS('Trade a B for Q to d8')).toBe('Trade a bishop for queen to d8');
    });
  });

  describe('directive markup strip — defense-in-depth (audit 6459def+)', () => {
    it('strips a leading [VOICE: ...] marker so Polly never speaks it verbatim', () => {
      const input = "[VOICE: Let's walk through where it all came apart.] Now to your move.";
      // Markup removed, surrounding prose preserved (whitespace tolerant).
      expect(sanitizeForTTS(input)).not.toContain('[VOICE');
      expect(sanitizeForTTS(input)).toContain('Now to your move.');
    });
    it('strips an [[ACTION:play_move {...}]] marker that leaked into a narration string', () => {
      const input = 'Looking up the line. [[ACTION:play_move {"san":"exd5"}]] Then we develop.';
      const out = sanitizeForTTS(input);
      expect(out).not.toContain('[[ACTION');
      expect(out).not.toContain(']]');
      expect(out).toContain('Looking up the line.');
      expect(out).toContain('Then we develop.');
    });
    it('strips multiple sibling markers (BOARD + VOICE on the same line)', () => {
      const input = '[BOARD: arrow:c4:green]\n\n[VOICE: Knight goes to c3.]';
      const out = sanitizeForTTS(input);
      expect(out).not.toContain('[BOARD');
      expect(out).not.toContain('[VOICE');
    });
    it('does not break unrelated bracketed prose like "[the position]"', () => {
      // sanitizeForTTS itself substitutes FENs into "[the position]" —
      // that placeholder must survive since it has no DIRECTIVE: prefix.
      expect(sanitizeForTTS('Look at [the position]')).toContain('[the position]');
    });
  });
});

// Found by reading a PostHog transcript of a MUTED prod audit run
// (spoken-mskw3dj4, 2026-08-08): every narrated walkthrough beat reached the
// voice with its stage direction still attached.
describe('a multi-word directive tag is still a directive', () => {
  it('THE REGRESSION: strips [ARROWS ON THE BOARD: …] before it can be spoken', () => {
    // `openingGenerator` tags each ply with the arrows already drawn, so the
    // reword model can name them. The tag name has SPACES, and the legacy
    // single-bracket pattern required `[A-Z][A-Z0-9_]+:` with none — so this
    // marker sailed through the function that documents itself as "the
    // chokepoint that catches every caller". Live on prod, the voice opened
    // every move with its own stage direction read aloud.
    expect(sanitizeForTTS("[ARROWS ON THE BOARD: e7-e5] There's the gambit.")).toBe(
      "There's the gambit.",
    );
  });

  it('leaves ordinary bracketed prose alone', () => {
    // The rule is ALL-CAPS-then-colon inside brackets, which is a directive by
    // construction. Lowercase asides and bare references are prose.
    expect(sanitizeForTTS('The rook lifts to [the third rank] and swings over.')).toBe(
      'The rook lifts to [the third rank] and swings over.',
    );
    expect(sanitizeForTTS('He said [A] was better.')).toBe('He said [A] was better.');
  });
});

// ── CHECK AND MATE ARE WORDS ──────────────────────────────────────────────
// David's phone transcript, 2026-08-11 00:30:12, pulled from PostHog: the app
// spoke "bishop to h7+ was a blunder" — Ruth reads that as "h seven plus". The
// SAN patterns stop at the destination square, so the suffix, which is the most
// important thing about the move, was the one part handed over raw.
describe('check and mate suffixes are spoken, not punctuated', () => {
  it('expands a checking piece move (the exact line from his game)', () => {
    expect(sanitizeForTTS('Bh7+ was a blunder.')).toBe('Bishop to h7 with check was a blunder.');
  });

  it('expands mate', () => {
    expect(sanitizeForTTS('Rd8#')).toBe('Rook to d8, checkmate');
  });

  it('a mid-clause check is said "with check", never a comma that splits the sentence (Smith-Morra replay 2026-10-19)', () => {
    expect(sanitizeForTTS('Your Ng5+ eyes e6.')).toBe('Your knight to g5 with check eyes e6.');
    expect(sanitizeForTTS('Your Qxf7# ends it.')).toBe('Your queen taking on f7 with checkmate ends it.');
  });

  it('a check that closes a clause keeps its own beat', () => {
    expect(sanitizeForTTS('Play Ng5+.')).toBe('Play knight to g5, check.');
    expect(sanitizeForTTS('Ng5+ and Nxe6 wins.')).toBe('Knight to g5, check and knight takes e6 wins.');
    expect(sanitizeForTTS('Ng5+ — the king must move.')).toBe('Knight to g5, check — the king must move.');
  });

  it('a clause that already says check is not told twice', () => {
    expect(sanitizeForTTS('then jump Nd6+ with check — a dominant outpost')).toBe('then jump knight to d6 with check — a dominant outpost');
    expect(sanitizeForTTS('…Qh4+ checks and strips the king.')).toBe('Queen to h4 checks and strips the king.');
  });

  it('a move list keeps its beat after a check', () => {
    expect(sanitizeForTTS('Bxf7+ Ke7 Nd5# — the Sea-Cadet Mate.')).toBe('Bishop takes f7, check, king to e7 knight to d5, checkmate — the Sea-Cadet Mate.');
  });

  it('expands a checking capture', () => {
    expect(sanitizeForTTS('Nxe5+')).toBe('Knight takes e5, check');
  });

  it('expands a checking pawn capture', () => {
    expect(sanitizeForTTS('exd5+')).toBe('E-pawn takes d5, check');
  });

  it('expands a checking castle', () => {
    expect(sanitizeForTTS('O-O-O+')).toBe('Castle queenside, check');
  });

  it('leaves ordinary prose punctuation alone', () => {
    expect(sanitizeForTTS('You are up 2+ pawns.')).toBe('You are up 2+ pawns.');
    expect(sanitizeForTTS('Use the #1 plan.')).toBe('Use the #1 plan.');
  });
});

describe('a file name is never read as a piece (hand walk 2026-09-24)', () => {
  it('"the b-file" stays the b-file — not "the bishop-file"', () => {
    expect(sanitizeForTTS('if they take, the b-file opens toward their king.')).toBe('if they take, the b-file opens toward their king.');
  });
  it('NEGATIVE CONTROL: "the B" on its own is still the bishop', () => {
    expect(sanitizeForTTS('save the B now')).toContain('the bishop');
  });
});

describe('a name that starts with a piece letter stays a name (Learn walk 2026-10-01)', () => {
  it('"the Kádas Opening" is not read as "the kingádas Opening"', () => {
    expect(sanitizeForTTS('This game is the Kádas Opening.')).toBe('This game is the Kádas Opening.');
  });
  it('a real piece letter after "the" still expands', () => {
    expect(sanitizeForTTS('the K is exposed')).toBe('the king is exposed');
  });
});

describe('a move that opens a sentence opens it capitalised (2026-10-13)', () => {
  it('capitalises an expanded move at the start and after a full stop', async () => {
    const { sanitizeForTTS } = await import('./voiceService');
    expect(sanitizeForTTS('Nc6 follows a rule worth keeping.')).toMatch(/^Knight to c6 follows/);
    expect(sanitizeForTTS('Good. exd5 opens the file.')).toMatch(/Good\. E-pawn takes d5 opens/);
  });
  it('NEGATIVE CONTROL: a move mid-sentence stays lower case', async () => {
    const { sanitizeForTTS } = await import('./voiceService');
    expect(sanitizeForTTS('Then Nc6 develops.')).toMatch(/Then knight to c6 develops/);
  });
});

describe('a bare Black-move ellipsis is not read aloud (2026-10-13)', () => {
  it('drops the "…" before a move and keeps the move', async () => {
    const { sanitizeForTTS } = await import('./voiceService');
    expect(sanitizeForTTS('…Nd4 heads for their king — …Ne2+ next.')).toBe('Knight to d4 heads for their king — knight to e2, check next.');
  });
  it('NEGATIVE CONTROL: an ellipsis in prose stays', async () => {
    const { sanitizeForTTS } = await import('./voiceService');
    expect(sanitizeForTTS('Wait… then it lands.')).toBe('Wait… then it lands.');
  });
});

describe('sanitizeForTTS — a promotion is said as words (prod Learn audit 2026-10-20)', () => {
  it('a pawn capture that promotes takes the square and makes the piece', () => {
    const out = sanitizeForTTS('gxh8=N wins your rook for their pawn.');
    expect(out).toContain('takes h8, making a knight');
    expect(out).not.toMatch(/=/);
  });
  it('a promotion push, with its check said after it', () => {
    const out = sanitizeForTTS('Then e8=Q+.');
    expect(out).toBe('Then e8, making a queen, check.');
  });
});
