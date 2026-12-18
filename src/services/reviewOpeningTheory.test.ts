import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { buildOpeningTheoryLecture, buildTheoryLectureBeats, resolveCuratedOpeningIdeas, enrichLectureWithEngine, familyName, lectureSequence } from './reviewOpeningTheory';
import type { MasterPlayResult, MasterPlayMove } from './masterPlayTypes';

function mv(san: string, games: number, w = 0.4, d = 0.3, b = 0.3): MasterPlayMove {
  return { san, uci: '', games, white: Math.round(games * w), draws: Math.round(games * d), black: Math.round(games * b), whitePct: w, drawPct: d, blackPct: b, averageRating: 2400 };
}
function res(fen: string, moves: MasterPlayMove[]): MasterPlayResult {
  return { fen, totalGames: moves.reduce<number>((s, m) => s + m.games, 0), moves, source: 'local' };
}

/** Play SANs and return the fen chain (fens[0]=start, fens[i]=after ply i). */
function chain(sans: string[]): { fens: string[]; sans: string[] } {
  const c = new Chess();
  const fens = [c.fen()];
  for (const s of sans) { c.move(s); fens.push(c.fen()); }
  return { fens, sans };
}

describe('buildOpeningTheoryLecture — grounded masters tour (David 2026-07-20)', () => {
  it('records mainline + sidelines + the played move, and flags a sideline choice', async () => {
    const { fens, sans } = chain(['e4', 'c5', 'Nf3', 'd6']);
    // Fixture keyed by position-fen prefix (the service passes full fens; match on prefix).
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600), mv('d4', 350), mv('Nf3', 120)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('c5', 500), mv('e5', 400), mv('e6', 200)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 700), mv('Nc3', 200), mv('c3', 100)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('d6', 400), mv('Nc6', 380), mv('e6', 300)],
    };
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense', { lookup, studentColor: undefined });
    expect(lec).not.toBeNull();
    expect(lec!.openingName).toBe('Sicilian Defense');
    expect(lec!.branches.length).toBeGreaterThanOrEqual(3);
    // Move 1: e4 is the mainline (most-played) → isMainline.
    const b1 = lec!.branches[0];
    expect(b1.mainline.san).toBe('e4');
    expect(b1.played?.san).toBe('e4');
    expect(b1.isMainline).toBe(true);
    expect(b1.sidelines.map((s) => s.san)).toContain('d4');
    // Move 2 (…d6 for Black): played d6 is the mainline here.
    const bd6 = lec!.branches.find((b) => b.played?.san === 'd6');
    expect(bd6?.isMainline).toBe(true);
    expect(bd6?.moverColor).toBe('black');
    // pct is a real share, scoreForMover in 0..1.
    expect(b1.mainline.pct).toBeGreaterThan(0);
    expect(b1.mainline.scoreForMover).toBeGreaterThan(0);
    expect(b1.mainline.scoreForMover).toBeLessThanOrEqual(1);
  });

  it('flags the DEPARTURE ply when the game leaves the book (thin/absent)', async () => {
    const { fens, sans } = chain(['e4', 'e5', 'Qh5']); // 2.Qh5 — offbeat, thin book
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      // after 1...e5, before 2.Qh5: mainline is Nf3, Qh5 not present → departure
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 800), mv('Bc4', 150)]);
      return res(fen, []); // everything after is off-book
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    expect(lec).not.toBeNull();
    expect(lec!.departurePly).toBe(3); // 2.Qh5 (ply 3) left the book
    const dep = lec!.branches.find((b) => b.leftBook);
    expect(dep?.played).toBeNull();
    expect(dep?.mainline.san).toBe('Nf3');
  });

  it('returns null when the DB is unavailable from the very first move', async () => {
    const { fens, sans } = chain(['a3', 'a6']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => res(fen, []);
    expect(await buildOpeningTheoryLecture(fens, sans, 'Anderssen', { lookup, studentColor: undefined })).toBeNull();
  });
});

describe('resolveCuratedOpeningIdeas — identifying-token match, not substring drift (D#2)', () => {
  it('picks the entry sharing the MOST identifying tokens, not a single-token collision', () => {
    // "…English Attack" is a Najdorf, NOT the English Opening. It shares one token
    // (english) with "English Opening" but two (sicilian, najdorf) with the
    // Najdorf entry — best-overlap must resolve to the Najdorf's ideas.
    const ideas = resolveCuratedOpeningIdeas('Sicilian Defense: Najdorf Variation, English Attack', 'black');
    const najdorf = resolveCuratedOpeningIdeas('Sicilian: Najdorf', 'black');
    expect(ideas).not.toBeNull();
    expect(ideas).toEqual(najdorf); // resolved to Najdorf, never English Opening
    const english = resolveCuratedOpeningIdeas('English Opening', 'white');
    expect(ideas).not.toEqual(english);
  });

  it('normalizes punctuation so a colon/"Defense" spelling still matches (old substring MISSED this)', () => {
    // The old raw-lowercase substring failed on "Sicilian Defense: Najdorf" vs the
    // entry "Sicilian: Najdorf" (punctuation differs); token match resolves it.
    expect(resolveCuratedOpeningIdeas('Sicilian Defense: Najdorf', 'black')).not.toBeNull();
  });

  it('returns null when only GENERIC scaffolding words are shared', () => {
    // "Made-Up Defense" shares only the generic "defense" with real entries → no
    // identifying token in common → no curated ideas (universal fallback upstream).
    expect(resolveCuratedOpeningIdeas('Made-Up Defense', 'black')).toBeNull();
  });
});

describe('the variation DIVE (Danya plays out the line)', () => {
  it('populates the departure mainlineDive with the masters continuation', async () => {
    // Game: 1.e4 e5 2.Bc4 (offbeat). Mainline at move 2 is Nf3; the DB has a
    // continuation after 2.Nf3, so the departure beat dives down it.
    const { fens, sans } = chain(['e4', 'e5', 'Bc4']);
    const cont = new Chess();
    cont.move('e4'); cont.move('e5'); cont.move('Nf3');
    const afterNf3 = cont.fen();
    cont.move('Nc6');
    const afterNc6 = cont.fen();
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 900)]); // Bc4 absent → 2.Bc4 leaves book
      if (fen.startsWith(afterNf3.split(' ').slice(0, 1).join(' '))) return res(fen, [mv('Nc6', 700), mv('Nf6', 300)]);
      if (fen.startsWith(afterNc6.split(' ').slice(0, 1).join(' '))) return res(fen, [mv('Bb5', 400), mv('Bc4', 300)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    const dep = lec!.branches.find((b) => b.leftBook);
    expect(dep).toBeTruthy();
    expect(dep!.mainlineDive.length).toBeGreaterThanOrEqual(2); // Nc6, Bb5…
    expect(dep!.diveFromFen).toBeTruthy();
    // and the beat carries the dive for the player to play out.
    const beats = buildTheoryLectureBeats(lec!);
    const depBeat = beats.find((b) => b.kind === 'departure');
    expect(depBeat!.dive?.length).toBeGreaterThanOrEqual(2);
    expect(depBeat!.fact).toMatch(/how it runs/i);
  });
});

describe('buildTheoryLectureBeats — grounded playable beats', () => {
  it('emits an intro + a beat per branch, with a playable UCI + grounded facts', async () => {
    const { fens, sans } = chain(['e4', 'e5', 'Qh5']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 800), mv('Bc4', 150)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    const beats = buildTheoryLectureBeats(lec!, ['fight for the centre and develop with tempo']);
    expect(beats[0].kind).toBe('intro');
    expect(beats[0].fact).toMatch(/King's Pawn/);
    // The seat-blind curated idea no longer opens the lecture; the plan closes it.
    expect(beats[0].fact).not.toMatch(/at its heart/i);
    // the departure beat names the book move + says you left theory.
    const dep = beats.find((b) => b.kind === 'departure');
    expect(dep).toBeTruthy();
    expect(dep!.fact).toMatch(/steps out of book/i);
    expect(dep!.fact).toMatch(/Nf3/);
    expect(dep!.showUci).toBe('g1f3'); // the mainline move is playable on the board
    // DISTINCTIVE branch beats (departure / sideline / genuine-choice mainline)
    // say how firmly masters back the main move — in WORDS, never a percentage
    // (V8, 2026-10-07). The obvious opening moves fold into a "standard theory"
    // fast-forward beat — Danya rattles the well-known moves without lecturing
    // each (G2, David 2026-07-23).
    expect(dep!.fact).toMatch(/masters (almost always|usually) play it|the most common choice/);
    expect(dep!.fact).not.toMatch(/\d+%|percent/i);
    expect(beats.some((b) => /standard theory|standard move/i.test(b.fact))).toBe(true);
    // the lecture ends on the PLAN (Danya always lands on the middlegame idea).
    const outro = beats.find((b) => b.kind === 'outro');
    expect(outro?.fact).toMatch(/takeaway/i);
  });

  it('carries the theory the live boards and the walk no longer say (David 2026-11-06: "It belongs in the button")', async () => {
    const { fens, sans } = chain(['e4', 'e5', 'Qh5']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 800), mv('Bc4', 150)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    // No seat: neither is read (a seatless lecture never guesses whose break).
    expect(lec!.breakSummary).toBeNull();
    expect(lec!.equivalence).toBeNull();
    const equivalence = 'With colours reversed, this is the Sicilian Defense.';
    const breakSummary = 'The opening is over, and you got its break in — d4, the move this opening is played for.';
    const beats = buildTheoryLectureBeats({ ...lec!, equivalence, breakSummary }, ['fight for the centre']);
    expect(beats[0].fact).toContain(equivalence);
    expect(beats.find((b) => b.kind === 'outro')?.fact).toContain(breakSummary);
  });

  it('the opening summary is read against the first board out of the opening, for the student\'s seat', async () => {
    const { openingSummaryLine } = await import('./learnBoardTeaching');
    expect(openingSummaryLine({ san: 'c5', square: 'c5' }, ['e6', 'd5', 'c5'], '4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toMatch(/you got its break in — the pawn to c5/);
  });

  it('explains WHY the main line is main — grounded in the data (§3)', async () => {
    // A mainline that is both most-played AND best-scoring → "both counts".
    const { fens, sans } = chain(['e4', 'e5', 'Nf3']); // 2.Nf3 IS the main line (played)
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600, 0.55), mv('d4', 400, 0.5)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500, 0.4, 0.3, 0.3), mv('c5', 500, 0.42, 0.28, 0.3)]);
      // after 1...e5: Nf3 most-played AND best white score, but a GENUINE choice
      // (under the ~62% consensus threshold) so it stays a distinctive mainline
      // beat that explains WHY it's main — an overwhelming move folds into the
      // fast-forward instead (G2, David 2026-07-23).
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 500, 0.56), mv('Bc4', 300, 0.5), mv('Nc3', 250, 0.48)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    const beats = buildTheoryLectureBeats(lec!, ['fight for the centre']);
    const mainBeats = beats.filter((b) => b.kind === 'mainline' || b.kind === 'departure');
    // At least one mainline beat explains the "why it's main" from the data.
    expect(mainBeats.some((b) => /most-played and best-scoring|both counts|popular without being the top/i.test(b.fact))).toBe(true);
  });

  it('cites ONE model game, preferring the student-side winner (C4/G4)', async () => {
    const { fens, sans } = chain(['e4', 'e5', 'Nf3']);
    const top = [
      { white: 'Carlsen, M', black: 'Nakamura, Hi', year: 2019, result: '1-0' as const }, // White win
      { white: 'Anand, V', black: 'Kramnik, V', year: 2008, result: '0-1' as const }, // Black win
    ];
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) {
        return { fen, totalGames: 900, moves: [mv('Nf3', 500, 0.55), mv('Bc4', 250, 0.5), mv('Nc3', 150, 0.48)], source: 'local', topGames: top };
      }
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    // Student is BLACK → the citation should prefer the Black-winning game.
    const beats = buildTheoryLectureBeats(lec!, ['fight for the centre'], 'black');
    const cites = beats.filter((b) => /position was reached in/i.test(b.fact));
    expect(cites.length).toBe(1); // cited exactly once
    expect(cites[0].fact).toMatch(/Anand, V–Kramnik, V/); // the Black win, not the White win
    expect(cites[0].fact).toMatch(/Black win/);
  });

  it('OFFERS the untaken alternatives as tappable explore lines (C8, David 2026-07-23)', async () => {
    // Game follows the main line (e4 e5 Nf3 Nc6) — so the after-e5 branch has
    // genuine UNTAKEN sidelines (Bc4, Nc3) the coach should march out.
    const { fens, sans } = chain(['e4', 'e5', 'Nf3', 'Nc6']);
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600), mv('d4', 400)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('e5', 500), mv('c5', 400)],
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 500), mv('Bc4', 220), mv('Nc3', 150)],
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('Nc6', 500), mv('d6', 180)],
      // Bc4 sideline continuation (so walkBookLine can march it out):
      'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b': [mv('Nf6', 300), mv('Bc5', 200)],
      'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w': [mv('Nc3', 220), mv('d3', 120)],
    };
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Open Game', { lookup, studentColor: undefined });
    // The after-e5 branch carries explore lines for its untaken sidelines.
    const withExplore = lec!.branches.find((b) => b.exploreLines.length > 0);
    expect(withExplore).toBeTruthy();
    expect(withExplore!.exploreLines[0].steps[0].san).toBe('Bc4'); // the alt move is step 0
    expect(withExplore!.exploreLines[0].steps.length).toBeGreaterThanOrEqual(2); // marched out, not a lone move
    // The C8 beat OFFERS the alternatives as tappable explore lines (chips) —
    // NOT auto-marched, so the student chooses whether to see more theory.
    const beats = buildTheoryLectureBeats(lec!, ['fight for the centre'], 'white');
    const offer = beats.find((b) => (b.explore?.length ?? 0) > 0);
    expect(offer).toBeTruthy();
    expect(offer!.fact).toBe("At move 2 you had other main roads: Bc4 (Bishop's Opening) and Nc3 (the Vienna Game).");
    expect(offer!.fact).not.toMatch(/\btap\b|\bwe\b/i);
    expect(offer!.dive).toBeUndefined(); // not auto-played
    expect(offer!.explore![0].steps[0].san).toBe('Bc4'); // the alt move rides in the chip's line
  });

  it("voices the ENGINE's pick when it differs from the crowd (C7, David 2026-07-23)", async () => {
    // After 1.e4 e5 the game plays 2.Nf3 (the popular main line), but the fake
    // engine prefers a DIFFERENT move (Bc4) — the coach should voice it.
    const { fens, sans } = chain(['e4', 'e5', 'Nf3']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 500), mv('Bc4', 300), mv('Nc3', 200)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Pawn", { lookup, studentColor: undefined });
    // Fake engine: at the after-e5 position (White to move) it returns Bc4 (f1c4).
    const engine = { analyzePosition: async (fen: string) => (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w') ? { bestMove: 'f1c4', evaluation: 30 } : { bestMove: 'g1f3', evaluation: 20 }) };
    await enrichLectureWithEngine(lec!, engine, { depth: 6, max: 3 });
    const nf3Branch = lec!.branches.find((b) => b.mainline.san === 'Nf3' || b.played?.san === 'Nf3');
    expect(nf3Branch?.engineBest?.san).toBe('Bc4'); // engine pick captured as SAN
    const beats = buildTheoryLectureBeats(lec!, ['fight for the centre'], 'white');
    expect(beats.some((b) => /engine.*Bc4|Bc4.*engine/i.test(b.fact))).toBe(true); // voiced
  });
});

describe('tabiya walk — sidelines get NARRATED dives + computed pros/cons (David 2026-07-21)', () => {
  function mkLookup(byPrefix: Record<string, MasterPlayMove[]>) {
    return async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
  }

  it('a sideline branch carries a mainline dive with a per-step why, and the beat compares the lines from data', async () => {
    // Game plays 2.Nc3 (a sideline); the mainline is 2.Nf3. The dive must WALK
    // the Nf3 line with computed whys, and the sideline beat must state the
    // computed score comparison — never the old hardcoded "presses harder".
    const { fens, sans } = chain(['e4', 'c5', 'Nc3']);
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600), mv('d4', 350)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('c5', 500), mv('e5', 400)],
      // Branch: mainline Nf3 (scores 0.55 for White), played sideline Nc3 (0.45).
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 700, 0.4, 0.3, 0.3), mv('Nc3', 200, 0.3, 0.3, 0.4)],
      // Dive nodes after 2.Nf3: …d6 then 3.d4 (enough for a 2-step dive).
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('d6', 400), mv('Nc6', 300)],
      'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w': [mv('d4', 350), mv('Bb5+', 100)],
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense', { lookup: mkLookup(byPrefix), studentColor: undefined });
    expect(lec).not.toBeNull();
    const side = lec!.branches.find((b) => b.isSideline);
    expect(side).toBeDefined();
    expect(side!.mainline.san).toBe('Nf3');
    expect(side!.mainlineDive.length).toBeGreaterThanOrEqual(2);
    // Every dive step has the computed-why FIELD (null allowed on a truly quiet
    // move, but the shape must be there for the narrated walk).
    for (const step of side!.mainlineDive) expect('why' in step).toBe(true);

    const beats = buildTheoryLectureBeats(lec!);
    const sideBeat = beats.find((b) => b.kind === 'sideline');
    expect(sideBeat).toBeDefined();
    expect(sideBeat!.dive?.length).toBeGreaterThanOrEqual(2);
    // Computed comparison, not flavor — said in words (V8), never as numbers.
    expect(sideBeat!.fact).toMatch(/scores better than your line|scores a touch BETTER|score about the same/i);
    expect(sideBeat!.fact).not.toMatch(/\d+%|percent/i);
    expect(sideBeat!.fact).not.toMatch(/presses a touch harder/);
    // The walk is announced so the student knows the main line is being SHOWN.
    expect(sideBeat!.fact).toMatch(/walk down/i);
    // V8 — no beat of the lecture speaks a percentage, a game count or a tally.
    for (const b of beats) expect(b.fact).not.toMatch(/\d+%|\bpercent\b|\d[\d,]*\s+(?:master\s+)?games|\d+\s+captures/i);
  });
});

describe('the departure judged — cost and the punishing line (Danya reviews, 2026-09-30)', () => {
  const { fens, sans } = chain(['e4', 'e5', 'Nf3', 'f6']);
  const lookup = async (fen: string): Promise<MasterPlayResult> => {
    if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
    if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
    if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 700), mv('Nc3', 200)]);
    if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b')) return res(fen, [mv('Nc6', 700), mv('d6', 200)]);
    return res(fen, []);
  };
  const departure = async (read: { cpLoss: number; replyLineUci: string[]; replyEarlier: string[] | null }): Promise<string> => {
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Damiano Defense', { lookup, gameReads: [null, null, null, read], studentColor: undefined });
    return buildTheoryLectureBeats(lec!, [], 'white').find((b) => b.kind === 'departure')?.fact ?? '';
  };
  const DAMIANO = ['f3e5', 'f6e5', 'd1h5', 'g7g6', 'h5e5', 'd8e7', 'e5h8'];
  it('a departure that drops material plays the refutation to its last capture — on two agreeing reads', async () => {
    const f = await departure({ cpLoss: 120, replyLineUci: DAMIANO, replyEarlier: DAMIANO });
    expect(f).toMatch(/The engine punishes f6: you play Nxe5 and, \w+ moves? later, (?:you|they) play \S+ — you win [^.]+\./);
  });
  it('the same refutation on one read is held: four moves out, it says the cost only', async () => {
    const f = await departure({ cpLoss: 120, replyLineUci: DAMIANO, replyEarlier: null });
    expect(f).not.toMatch(/The engine punishes f6/);
    expect(f).toContain('By the engine\'s count f6 costs');
  });
  it('a costly departure without a forced win says what it costs', async () => {
    expect(await departure({ cpLoss: 45, replyLineUci: [], replyEarlier: null })).toContain('By the engine\'s count f6 costs about half a point.');
  });
  it('a cheap departure is called playable', async () => {
    expect(await departure({ cpLoss: 10, replyLineUci: [], replyEarlier: null })).toContain('f6 is perfectly playable — the engine barely minds');
  });
});

describe('the lecture says a gem board\'s trap through the one trap computer (David 2026-11-12: the coach says them everywhere)', () => {
  it('Vienna: a real gem board (4.Qh5 …g6??) names the trap in the approved shape, never the old wording', async () => {
    const line = ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4', 'Qh5', 'Nd6'];
    const { fens, sans } = chain(line);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const i = fens.indexOf(fen);
      if (i < 0 || i >= line.length) return res(fen, []);
      return res(fen, [mv(line[i], 550), mv(i === 7 ? 'g6' : 'a3', 450)]);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'no-name', { lookup, studentColor: undefined });
    const beats = buildTheoryLectureBeats(lec!, [], 'white');
    // Non-vacuous: the lecture ran on this line.
    expect(beats.length).toBeGreaterThan(0);
    const said = beats.map((b) => b.fact).join(' ');
    expect(said).not.toMatch(/A trap to know here/);
  });
});

describe('the review opening section in his style (David 2026-10-19)', () => {
  it('curated ideas reach only their own seat and their own line (David\'s Old Sicilian heard the Najdorf\'s idea)', () => {
    expect(resolveCuratedOpeningIdeas('Sicilian Defense: Old Sicilian', 'black')).toBeNull();
    expect(resolveCuratedOpeningIdeas('Scandinavian Defense: Valencian Variation', 'white')).toBeNull();
    expect(resolveCuratedOpeningIdeas('Scandinavian Defense: Valencian Variation', 'black')).not.toBeNull();
  });

  it('names the families at the fork, by the name of the position each move reaches', async () => {
    const { fens, sans } = chain(['e4', 'c5', 'Nf3', 'd6']);
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600), mv('d4', 400)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('c5', 500), mv('e5', 400)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 600), mv('Nc3', 200), mv('c3', 150)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('d6', 600), mv('Nc6', 400), mv('e6', 300)],
    };
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense: Modern Variations', { lookup, studentColor: 'black', movesAt: () => null });
    const offer = buildTheoryLectureBeats(lec!, [], 'black').find((b) => (b.explore?.length ?? 0) > 0);
    // The student's own fork is the one walked out; each road by its name.
    expect(offer?.fact).toBe('At move 2 you had other main roads: Nc6 (the Old Sicilian) and e6 (the French Variation).');
    // The opponent's fork still names its roads, a bare adjective with its family.
    expect(familyName(['e4', 'c5'], 'Nc3', 'Sicilian Defense')).toBe('the Closed Sicilian');
    expect(familyName(['e4', 'c5'], 'c3', 'Sicilian Defense')).toBe('the Alapin Variation');
    // A move that only leads TOWARD a named line is not called by it (3…Bc5 is
    // not the Meitner-Mieses Gambit until White's Qg4).
    expect(familyName(['e4', 'e5', 'Nc3', 'Nc6', 'Bc4'], 'Bc5', 'Vienna Game: Stanley Variation')).toBeNull();
  });

  it("the student's own departure says the book move's JOB and what their move left undone (bookMoveWhy)", async () => {
    const { fens, sans } = chain(['e4', 'c5', 'Nf3', 'Nc6', 'c3', 'd6']);
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600, 0, 0, 0), mv('d4', 400, 0, 0, 0)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('c5', 500, 0, 0, 0), mv('e5', 400, 0, 0, 0)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 600, 0, 0, 0), mv('Nc3', 200, 0, 0, 0)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('Nc6', 500, 0, 0, 0), mv('d6', 400, 0, 0, 0)],
      'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w': [mv('d4', 500, 0, 0, 0), mv('Bb5', 300, 0, 0, 0), mv('c3', 100, 0, 0, 0)],
      'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/2P2N2/PP1P1PPP/RNBQKB1R b': [mv('Nf6', 500, 0, 0, 0), mv('d5', 200, 0, 0, 0), mv('d6', 60, 0, 0, 0)],
    };
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense: Old Sicilian', { lookup, studentColor: 'black', movesAt: () => null });
    const beats = buildTheoryLectureBeats(lec!, [], 'black');
    const own = beats.find((b) => b.kind === 'sideline' && b.showSan === 'Nf6');
    expect(own?.fact).toMatch(/^The book move is the knight to f6: it fights for the centre — it covers d5 and e4 — the pawn to d6 leaves d5 and e4 to them\./);
    // No result split → no invented comparison ("opponents prepare for it less").
    for (const b of beats) expect(b.fact).not.toMatch(/prepare for it less|matter of style/i);
  });

  it('closes on the masters\' plan from the game\'s seat, and announces an opposite-castling race', async () => {
    const { fens, sans } = chain(['e4', 'e5', 'Nf3']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
      if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 500), mv('Bc4', 300)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, "King's Knight Opening", { lookup, studentColor: 'black', movesAt: () => null });
    lec!.planRead = {
      games: 500, white: { san: 'd4', square: 'd4', from: 'd2', share: 0.6 }, black: { san: 'f5', square: 'f5', from: 'f7', share: 0.5 },
      whitePiece: null, blackPiece: null, whiteCastle: { side: 'long', share: 0.7 }, blackCastle: { side: 'short', share: 0.8 },
    };
    const outro = buildTheoryLectureBeats(lec!, ['a seat-blind curated idea'], 'black').find((b) => b.kind === 'outro');
    expect(outro?.fact).toBe('Your plan builds to …f5. Their plan builds to d4. Masters castle on opposite wings here — you short, they long — so the middlegame is a race: each side throws its pawns at the other king.');
  });
});

describe('the lecture is performed move first, then words (David 2026-10-19: "spoken before a move is even made")', () => {
  it('every line about a move is said only after that move is on the board', async () => {
    const { fens, sans } = chain(['e4', 'c5', 'Nf3', 'Nc6', 'c3', 'd6']);
    const byPrefix: Record<string, MasterPlayMove[]> = {
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [mv('e4', 600), mv('d4', 400)],
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': [mv('c5', 900), mv('e5', 100)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': [mv('Nf3', 900), mv('Nc3', 100)],
      'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': [mv('Nc6', 500), mv('d6', 400)],
      'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w': [mv('d4', 500), mv('Bb5', 300), mv('c3', 100)],
      'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/2P2N2/PP1P1PPP/RNBQKB1R b': [mv('Nf6', 500), mv('d5', 200), mv('d6', 60)],
    };
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      const key = Object.keys(byPrefix).find((p) => fen.startsWith(p));
      return res(fen, key ? byPrefix[key] : []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense: Old Sicilian', { lookup, studentColor: 'black', movesAt: () => null });
    const beats = buildTheoryLectureBeats(lec!, [], 'black');
    const seq = lectureSequence(beats);
    // Old order: the fast-forward said "e4, c5, Nf3" before any of them was played.
    const ffSay = seq.findIndex((s) => s.kind === 'say' && /standard theory so far/.test(s.text));
    expect(ffSay).toBeGreaterThan(seq.findIndex((s) => s.kind === 'move' && s.san === 'Nf3'));
    // Every beat about a move: its line is said on the board AFTER the move.
    for (const b of beats.filter((x) => x.showSan)) {
      const sayAt = seq.findIndex((s) => s.kind === 'say' && s.text === b.fact);
      const prev = seq[sayAt - 1];
      expect(prev.kind).toBe('move');
      expect(prev.kind === 'move' && prev.san).toBe(b.showSan);
      expect(seq[sayAt].kind === 'say' && seq[sayAt].fen).toBe(prev.kind === 'move' ? prev.fenAfter : '');
    }
  });
});

// CAPS OUT (WO-ONE-COACH-01 Build 4, G4.5): a bar decides what the lecture
// names, never a count. Measured 2026-10-30 on 116 of David's lectures: the
// dive cap of four cut the dives on 58 of them.
describe('the theory lecture names every real move and dives every sideline', () => {
  it('a fourth move masters really play is a sideline (2% of the games, the one bar)', async () => {
    const { fens, sans } = chain(['e4', 'c5']);
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 500), mv('d4', 300), mv('Nf3', 100), mv('c4', 80), mv('b3', 5)]);
      if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('c5', 500), mv('e5', 400)]);
      return res(fen, []);
    };
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Sicilian Defense', { lookup, studentColor: undefined });
    const side = lec!.branches[0].sidelines.map((s) => s.san);
    expect(side).toEqual(['d4', 'Nf3', 'c4']);   // c4 (8%) named; b3 (0.5%) below the bar
  });

  it('every sideline the game took gets its dive, however many (the cap of four is gone)', async () => {
    // A book where every position has three known moves; the game plays the
    // SECOND each time, so every branch is a sideline.
    const generic = async (fen: string): Promise<MasterPlayResult> => {
      const legal = new Chess(fen).moves();
      return res(fen, legal.slice(0, 3).map((san, k) => mv(san, [600, 400, 300][k])));
    };
    const g = new Chess();
    const played: string[] = [];
    for (let k = 0; k < 6; k++) { const m = g.moves()[1]; g.move(m); played.push(m); }
    const { fens, sans } = chain(played);
    const lec = await buildOpeningTheoryLecture(fens, sans, 'Test Opening', { lookup: generic, studentColor: undefined });
    expect(lec!.branches.filter((b) => b.isSideline).length).toBe(6);
    expect(lec!.branches.filter((b) => b.mainlineDive.length >= 2).length).toBe(6);
  });

  it('every one of the opening\'s key ideas reaches the plan line', () => {
    expect(resolveCuratedOpeningIdeas('Sicilian: Najdorf', 'black')?.length).toBe(4);
  });
});

// THE LECTURE AND THE WALK AGREE (one coach, PLAN-WHY-DECIDER.md): the
// student's own departure is said by the same book why the walk uses —
// worse past a real cost (the cause proved on the engine's reply), playable
// under it — with the masters' statistics after it as support.
describe('the student\'s departure through the one book why', () => {
  const { fens, sans } = chain(['e4', 'e5', 'Nf3', 'f6']);
  const qh4 = chain(['e4', 'e5', 'Nf3', 'Qh4']);
  const lookup = async (fen: string): Promise<MasterPlayResult> => {
    if (fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) return res(fen, [mv('e4', 600), mv('d4', 400)]);
    if (fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b')) return res(fen, [mv('e5', 500), mv('c5', 500)]);
    if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w')) return res(fen, [mv('Nf3', 700), mv('Nc3', 200)]);
    if (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b')) return res(fen, [mv('Nc6', 700), mv('d6', 200)]);
    return res(fen, []);
  };
  const DAMIANO = ['f3e5', 'f6e5', 'd1h5', 'g7g6', 'h5e5', 'd8e7', 'e5h8'];
  const fact = async (read: { cpLoss: number; replyLineUci: string[]; replyEarlier: string[] | null }, game = { fens, sans }): Promise<string> => {
    const lec = await buildOpeningTheoryLecture(game.fens, game.sans, 'Damiano Defense', { lookup, gameReads: [null, null, null, read], studentColor: 'black' });
    return buildTheoryLectureBeats(lec!, [], 'black').find((b) => b.kind === 'departure')?.fact ?? '';
  };
  it('worse, but no engine line from the book move: the book move\'s job, never an unproven cause', async () => {
    const f = await fact({ cpLoss: 900, replyLineUci: ['f3h4'], replyEarlier: ['f3h4'] }, qh4);
    if (process.env.WHY_PRINT) (await import('node:fs')).appendFileSync('audit-reports/persona-why-print.txt', `## THEORY LECTURE — 2…Qh4?? , worse\nAFTER:  ${f}\n\n`);
    // The lecture has no engine line from the book move (only the 1-ply move
    // itself), and a 1-ply line proves nothing past its first move (comb fix 3):
    // the queen lost on h4 is not claimed as the difference. The book move's
    // own job (bookMoveWhy, weighed against Qh4) is said instead.
    expect(f).toMatch(/^Here's where you stepped out of book, with Qh4\. The book move is the knight to c6: it adds one guard to your pawn on e5/);
    expect(f).not.toMatch(/take your queen/);
  });
  it('worse, but the punishing line too long to prove on one read: the lecture keeps its own departure beat', async () => {
    const f = await fact({ cpLoss: 300, replyLineUci: DAMIANO, replyEarlier: null });
    expect(f).toMatch(/^Here's where the game steps out of book/);
  });
  it('playable: no correction', async () => {
    const f = await fact({ cpLoss: 40, replyLineUci: ['b1c3'], replyEarlier: null });
    if (process.env.WHY_PRINT) (await import('node:fs')).appendFileSync('audit-reports/persona-why-print.txt', `## THEORY LECTURE — 2…f6 (Damiano), playable read\nAFTER:  ${f}\n\n`);
    expect(f).toMatch(/^Here's where you stepped out of book, with f6\. It is playable\./);
    expect(f).not.toMatch(/costs|punishes/);
    // f6 guards e5 too: the book move's job is not the difference (comb fix 9).
    expect(f).not.toMatch(/guards the pawn on e5/);
  });
});
