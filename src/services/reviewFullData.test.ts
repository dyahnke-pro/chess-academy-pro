import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { computeMoveFacets, NO_TEACHING_CONTEXT } from './reviewFullData';
import { pieceRef } from './pieceRef';
import { NO_SECOND_READ } from './inaccuracyCall';
import { facetLines, facetRecords } from '../test/reviewFacetLines';

/** FENs after each SAN (index i = position after ply i+1). */
function fensAfter(sans: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of sans) { c.move(s); out.push(c.fen()); }
  return out;
}

const SICILIAN_IQP = ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'd5', 'exd5', 'exd5', 'Be2', 'Be7', 'O-O', 'O-O', 'Bg5', 'Be6', 'Re1', 'Nc6', 'Nxc6', 'bxc6', 'Bf3', 'Qd6'];

describe('computeMoveFacets (David 2026-07-20 — uncapped full-data inventory)', () => {
  it('emits multiple board-true facets on one move (verdict, structure)', () => {
    const fens = fensAfter(SICILIAN_IQP);
    const ply = 19; // Re1 — White owns the open e-file, Black has the isolated d5
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2],
      fenAfter: fens[ply - 1],
      san: 'Re1',
      ply,
      moverColor: 'white',
      playerColor: 'white',
      studentColorWB: 'w',
      evaluation: 150,
      preMoveEval: 15, costCp: null, heardVerdict: null,
      classification: 'great',
      bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 },
      allSans: SICILIAN_IQP,
      forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    const all = facets.join(' ');
    expect(facets.length).toBeGreaterThanOrEqual(3);
    expect(all).toMatch(/\[verdict\]/);
    expect(all).toMatch(/clearly better/i);
    expect(all).toMatch(/\[structure\]/);
    expect(all).toMatch(/open files e/i);
    // The opening's NAME is the walk's announcement now (one namer with Learn,
    // `coachFeatureService.openingStory.test`), not a facet of this move.
  });

  it('THE RACE COMES OUT of the review surface as a [plan-race] facet', () => {
    // "A wire that does not fire is not a wire" — the planRace unit gate proves
    // the COMPUTER; this proves the facet actually emerges from the surface a
    // student hears. A king-and-pawn race: White's e5 and Black's d4 are both
    // passed and both three pushes from queening, and no piece can stop them
    // (a race counts only then, 2026-11-20).
    const FISCHER_BEFORE = '7k/6p1/8/4P3/3p4/8/6P1/6K1 b - - 0 26';
    const c = new Chess(FISCHER_BEFORE);
    const mv = c.move('Kg8');
    expect(mv).toBeTruthy();
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: FISCHER_BEFORE,
      fenAfter: c.fen(),
      san: 'Kg8',
      ply: 52,
      moverColor: 'black',
      playerColor: 'white',
      studentColorWB: 'w',
      evaluation: 60,
      preMoveEval: 55, costCp: null, heardVerdict: null,
      classification: 'good',
      bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 },
      allSans: [],
      forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    const race = facets.find((f) => f.startsWith('[plan-race]'));
    expect(race, `no [plan-race] in: ${facets.join(' | ')}`).toBeTruthy();
    // It is the RETROSPECTIVE register here — review, not a live board.
    expect(race).toMatch(/both sides had a runner/i); // cap()'d at the facet boundary
    expect(race).toMatch(/e5/);
    expect(race).toMatch(/d4/);
    // 🔴 AN EXPLICIT BUDGET, because vitest's DEFAULT 5s was never one. This
    // test builds ONE ply's whole facet inventory through every board computer
    // review runs, and it had drifted to 4974ms — 26ms of headroom, so the
    // next computer added to the surface trips it whichever one that is (the
    // line-end read, 2026-12-02, cost ~120ms and did). The assertion is
    // untouched; what changes is that the number is now chosen. If this ever
    // runs over THIS budget, the facet pass is genuinely too slow for a
    // 34-ply walk and the fix is the surface, not the number.
  }, 30_000);

  it('attributes a non-good OPPONENT move to the opponent, never the student (opera ply-14 bug)', () => {
    // A quiet opponent move (…Qe7) yields no [move] mechanics facet, so [quality]
    // is the only mover clue. It MUST carry "Your opponent:" — else the LLM credits
    // Black's move to the White student ("a great move from you"). David 2026-07-20.
    const fens = fensAfter(SICILIAN_IQP);
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[16], fenAfter: fens[17], san: 'Be6', ply: 18,
      moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 150, preMoveEval: 150, costCp: null, heardVerdict: null, classification: 'great', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    // A positive verdict is [praise] now (WO-TEACH-02) — same seat contract.
    const quality = facets.find((f) => f.startsWith('[praise]'));
    expect(quality).toBeDefined();
    expect(quality).toMatch(/Their Be6 was a great move/);
    expect(quality).not.toMatch(/^\[praise\] You:/);
  });

  it('attributes a non-good STUDENT move to the student', () => {
    const fens = fensAfter(SICILIAN_IQP);
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[18], fenAfter: fens[19], san: 'Nc6', ply: 20,
      moverColor: 'black', playerColor: 'black', studentColorWB: 'b',
      evaluation: 20, preMoveEval: 150, costCp: null, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: 'Nd7',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    const quality = facets.find((f) => f.startsWith('[quality]'));
    expect(quality).toMatch(/^\[quality\] Your Nc6 was an inaccuracy/);
  });

  it('does NOT grade the student\'s forced-mate move an inaccuracy (opera ply-29 bug)', () => {
    // 15.Bxd7+ starts the Opera forced mate (…Nxd7 Qb8+ Nxb8 Rd8#); a shallow
    // analysis mis-grades it "inaccuracy". Inside the student's own forced mate,
    // that negative [quality] must be suppressed — no [quality] facet at all.
    const OPERA = ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5', 'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7', 'Qb8+', 'Nxb8', 'Rd8#'];
    const fens = fensAfter(OPERA);
    const ply = 29; // 15.Bxd7+ (White, the student)
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: 'Bxd7+', ply,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 20, preMoveEval: 620, costCp: null, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: 'Qb8+',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: OPERA, forcedRunStartPly: 29, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    expect(facets.find((f) => f.startsWith('[quality]'))).toBeUndefined();
  });

  it('STILL grades a losing student move outside a forced mate (guard is scoped)', () => {
    const fens = fensAfter(SICILIAN_IQP);
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[18], fenAfter: fens[19], san: 'Nc6', ply: 20,
      moverColor: 'black', playerColor: 'black', studentColorWB: 'b',
      evaluation: 20, preMoveEval: 300, costCp: null, heardVerdict: null, classification: 'mistake', bestMoveSan: 'Nd7',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    expect(facets.find((f) => f.startsWith('[quality]'))).toBeDefined();
  });

  it('every facet is bracket-tagged prose (the inventory shape)', () => {
    const fens = fensAfter(SICILIAN_IQP);
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[16], fenAfter: fens[17], san: 'Be6', ply: 18,
      moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 150, preMoveEval: 150, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    for (const f of facets) expect(f).toMatch(/^\[[a-z-]+\]/);
  });

  // KEY-SQUARE HIGHLIGHTS (David 2026-09-13 "add highlights to all spoken key
  // squares" + "on review"): the optional outSquares map records the squares a
  // facet NAMED, coupled from the computer — so the review board can lead the
  // eye where the words point, never by scraping prose.
  it('records a facet\'s key squares in outSquares, and every one appears in that facet\'s text', () => {
    // A passed White a-pawn — the [passer] facet fires and records its square.
    const fenBefore = '4k3/8/8/P7/8/8/6K1/8 w - - 0 1';
    const c = new Chess(fenBefore); c.move('a6'); const fenAfter = c.fen();
    const out = new Map<string, readonly string[]>();
    const facets = ((m) => { const r = facetRecords(m); for (const [k, v] of r.squares) (out as Map<string, unknown>).set(k, v); return facetLines(m); })(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter, san: 'a6', ply: 1,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 200, preMoveEval: 200, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['a6'], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    // At least one facet recorded squares…
    expect(out.size).toBeGreaterThan(0);
    // …the coupling invariant: every key it recorded is a real facet that was
    // emitted, and every square it recorded is a valid token that OCCURS in that
    // facet's own text (marks match the words — never a mark without a word).
    for (const [facet, squares] of out) {
      expect(facets).toContain(facet);
      for (const sq of squares) {
        expect(sq).toMatch(/^[a-h][1-8]$/);
        expect(facet).toContain(sq);
      }
    }
  });

  it('never records a square a facet did not name (no phantom highlight)', () => {
    // SUPERSEDES an assertion that outSquares stays EMPTY on 1.e4. That was a
    // proxy for the real contract, and it stopped being true on 2026-09-16 when
    // `[delta]` began coupling its geometry — "it opens the diagonals for both
    // the queen on d1 and the bishop on f1" names d1 and f1, and recording them
    // is exactly right. The contract was never "no squares"; it is "no square
    // without a board-true square behind it" (G0), so assert THAT.
    const c = new Chess(); c.move('e4'); const fenAfter = c.fen();
    const out = new Map<string, readonly string[]>();
    const facets = ((m) => { const r = facetRecords(m); for (const [k, v] of r.squares) (out as Map<string, unknown>).set(k, v); return facetLines(m); })(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: new Chess().fen(), fenAfter, san: 'e4', ply: 1,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 20, preMoveEval: 0, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['e4'], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    for (const [facet, squares] of out) {
      expect(facets).toContain(facet);               // never a key nothing spoke
      expect(squares.length).toBeGreaterThan(0);     // never an empty record
      for (const sq of squares) expect(sq).toMatch(/^[a-h][1-8]$/);
      // …and every square it recorded is one the facet's own text names, or
      // holds a piece the text names the human way (David 2026-11-05: "your
      // queen", lit on d1, never read out — `pieceRef`).
      for (const sq of squares) {
        if (facet.includes(sq)) continue;
        const ref = pieceRef(fenAfter, sq, 'w');
        expect(ref, `${sq} in ${facet}`).not.toBeNull();
        expect(facet.toLowerCase()).toContain(ref!.words.replace(/^(your|their) /, ''));
      }
    }
    // A prose-only facet still records nothing.
    const opening = facets.find((f) => f.startsWith('[opening]'));
    if (opening) expect(out.has(opening)).toBe(false);
  });
});

describe('the empty opening verdict (David 2026-09-16, reading ply 1)', () => {
  it('does not spend a sentence saying the game starts level', () => {
    const c = new Chess(); c.move('e4'); const fenAfter = c.fen();
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: new Chess().fen(), fenAfter, san: 'e4', ply: 1,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 20, preMoveEval: 0, costCp: null, heardVerdict: null, classification: 'book', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['e4'], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    expect(facets.find((f) => /^\[verdict\].*balanced\.$/.test(f))).toBeUndefined();
  });

  it('but a verdict WITH a reason is teaching, and still speaks in the opening', () => {
    // An isolated pawn at ply 8 is a finding, not a definition.
    const c = new Chess();
    for (const m of ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4']) c.move(m);
    const fenBefore = c.fen(); const after = new Chess(fenBefore); after.move('cxd4');
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter: after.fen(), san: 'cxd4', ply: 9,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 15, preMoveEval: 15, costCp: null, heardVerdict: null, classification: 'book', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: [], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    const verdict = facets.find((f) => f.startsWith('[verdict]'));
    // Either it carries a reason, or it is correctly silent — never a bare one.
    if (verdict) expect(verdict).toMatch(/:/);
  });
});

describe('[sac] is judged from the MOVER\'s seat — D-4 (WO-STANDARD-01, 2026-09-22)', () => {
  // Opera: 10.Nxb5 is WHITE's sacrifice. Reviewed from BLACK's seat the eval is
  // +470 for Black (the sac lost), and the old caller handed that +470 to the
  // compensation computer as if it were White's — "the position holds up
  // completely" on a losing sac. Negative control: from White's seat with a
  // genuinely sound sac (+60) the facet still speaks.
  const OPERA = ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5'];
  const facetsFor = (studentColorWB: 'w' | 'b', evaluation: number): string[] => {
    const fens = fensAfter(OPERA);
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[OPERA.length - 2], fenAfter: fens[OPERA.length - 1], san: 'Nxb5', ply: OPERA.length,
      moverColor: 'white', playerColor: studentColorWB === 'w' ? 'white' : 'black', studentColorWB,
      evaluation, preMoveEval: 0, costCp: null, heardVerdict: null, classification: studentColorWB === 'w' ? 'good' : 'blunder', bestMoveSan: null,
      // The engine's best reply takes the knight — what makes it a sacrifice.
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: OPERA, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: 'cxb5', replyEvaluation: null,
    }));
  };
  it('the opponent\'s LOSING sac never gets a compensation facet from the student\'s eval', () => {
    // White-POV -470 → the student (Black) is +470; the mover (White) is -470.
    const sac = facetsFor('b', -470).filter((f) => f.startsWith('[sac]'));
    expect(sac).toEqual([]);
  });
  it('a sound sac still gets its compensation named from the mover\'s seat', () => {
    const sac = facetsFor('w', 60).filter((f) => f.startsWith('[sac]'));
    expect(sac.length).toBe(1);
    expect(sac[0]).toMatch(/compensation/);
  });
});

describe('D-8 (WO-STANDARD-01, 2026-09-22) — the [eval] facet needs a real shift, and the [loose] facet speaks only the delta', () => {
  const evalFacetsAt = (ply: number, evaluation: number): string[] => {
    // Bg5 hits a knight on f6 that nothing guards — a [does] facet of real
    // PRESSURE, so the eval shift has a concrete positional reason to attach
    // to. (Eyeing a defended knight is a description since 2026-10-14 and
    // gives the eval no reason.)
    const pre = '4k3/pp6/5n2/8/8/8/PP6/2B1K3 w - - 0 1';
    const c = new Chess(pre); c.move('Bg5');
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: pre, fenAfter: c.fen(), san: 'Bg5', ply,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation, preMoveEval: 15, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).filter((f) => f.startsWith('[eval]'));
  };
  it('a 0.4-pawn wobble on a quiet ply is engine noise, not a sentence ("ticks 0.4 your way" every ply)', () => {
    expect(evalFacetsAt(17, 55)).toEqual([]);
  });
  it('a real positional shift still speaks — and its stem ROTATES on the ply, never rolls', () => {
    const a = evalFacetsAt(17, 150);
    const b = evalFacetsAt(19, 150);
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
    expect(a[0]).not.toBe(b[0]);
    // Same ply, same sentence — resume-safe.
    expect(evalFacetsAt(17, 150)[0]).toBe(a[0]);
    expect(evalFacetsAt(20, 150)[0]).toBe(a[0]); // 20 ≡ 17 (mod 3)
  });

  // A knight on e5 that nobody attacks; d2-d4 attacks it and nothing defends
  // it. Then Black shuffles the king: the knight is STILL loose, and that is
  // standing state the student already heard.
  const A = '4k3/8/8/4n3/8/8/3P4/4K3 w - - 0 1';
  const cA = new Chess(A); cA.move('d4'); const B = cA.fen();
  const cB = new Chess(B); cB.move('Kd8'); const C = cB.fen();
  const loose = (fenBefore: string, fenAfter: string, san: string, ply: number, moverColor: 'white' | 'black'): string[] =>
    facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter, san, ply, moverColor, playerColor: 'white', studentColorWB: 'w',
      evaluation: 0, preMoveEval: 0, costCp: null, heardVerdict: null, classification: null, bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['d4', 'Kd8'], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).filter((f) => f.startsWith('[loose]'));
  it('names a piece the move LEFT undefended', () => {
    // The d4-pawn guards the e5-knight against the e8-rook; d5 walks away.
    const A2 = '4r2k/8/8/4N3/3P4/8/8/4K3 w - - 0 1';
    const c2 = new Chess(A2); c2.move('d5');
    const f = loose(A2, c2.fen(), 'd5', 1, 'white');
    expect(f.length).toBe(1);
    expect(f[0]).toMatch(/lost (its|their) last (guard|defender)|Nothing guards .* any more/);
    // The one hanging producer names the piece and its square, on every
    // surface (WO-DEPTH-01): a warning is specific.
    expect(f[0]).toMatch(/[Yy]our knight on e5/);
  });
  it('a piece the move ATTACKS is not "newly undefended" — the attack line owns it (review walk 2026-09-27)', () => {
    expect(loose(A, B, 'd4', 1, 'white')).toEqual([]);
  });
  it('NEGATIVE CONTROL: the same loose knight one ply later is standing state — silent', () => {
    // The old facet ("Undefended right now: …") fired here too, every ply.
    expect(loose(B, C, 'Kd8', 2, 'black')).toEqual([]);
  });
});

describe('[quality] names a "stronger move" only on a move that fell short (walk 2026-09-23)', () => {
  // Prod tape: "You: that was a great move — the stronger move was Kd7" on a
  // GREAT ply. The engine's top line can differ by a hair from a great move;
  // calling it "stronger" contradicts the verdict in the same sentence.
  const base = () => {
    const c = new Chess();
    const fenBefore = c.fen();
    c.move('e4');
    return { fenBefore, fenAfter: c.fen() };
  };
  const facetsFor = (classification: string) => {
    const { fenBefore, fenAfter } = base();
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter, san: 'e4', ply: 1, moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 30, preMoveEval: 20, costCp: null, heardVerdict: null, classification, bestMoveSan: 'd4',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['e4'], forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).join(' ');
  };
  it('GREAT / BEST carry no "stronger move" clause', () => {
    expect(facetsFor('great')).not.toMatch(/stronger move/);
    expect(facetsFor('best')).not.toMatch(/stronger move/);
  });
  it('a mistake never names a stronger move bare — no reason, no clause (52-errors #47)', () => {
    // This fixture's better move has no computed reason; the board's
    // better-move arrow and Show me carry it instead of a bare conclusion.
    expect(facetsFor('mistake')).not.toMatch(/the stronger move was d4(?! —)/i);
  });
});

describe('the [principle] facet teaches its HOW once per game (walk 5, R19)', () => {
  it('a second ply carrying the same fundamental gets the short stem, not the lecture', () => {
    const fens = fensAfter(SICILIAN_IQP);
    const seen = new Set<import('./principleAttribution').FundamentalId>();
    const fundamentals = [({ id: 'tempo-handed', facts: { target: 'rook on d5', kick: 'c4', played: 1 }, evidence: { moves: ['c4'], pvMoves: [] } }) as never];
    const at = (ply: number): string => facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, 
      seenFundamentals: seen, fundamentals, teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: SICILIAN_IQP[ply - 1], ply,
      moverColor: ply % 2 === 1 ? 'white' : 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 0, preMoveEval: 0, costCp: null, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SICILIAN_IQP, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).filter((f) => /^\[(principle|how)\]/.test(f)).join(' ');
    const first = at(17);
    const again = at(19);
    expect(first).toMatch(/Next time:/);
    expect(again).toMatch(/Another tempo handed over/);
    expect(again).not.toMatch(/Next time:/);
  });
});

// unify-the-coach B3 (parity with Learn's grade): a missed fork teaches the
// fork's rule once a game — the same say-once ledger as the principles.
describe('the missed pattern teaches its rule once (B3)', () => {
  const FEN = 'r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1';
  const run = (taught: ReadonlySet<string>): { facets: string[]; ids: Map<string, string> } => {
    const c = new Chess(FEN); c.move('a3');
    const ids = new Map<string, string>();
    const facets = ((m) => { const r = facetRecords(m); for (const [k, v] of r.identity) (ids as Map<string, unknown>).set(k, v); return facetLines(m); })(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: { ...NO_TEACHING_CONTEXT, principlesTaught: taught },
      fenBefore: FEN, fenAfter: c.fen(), san: 'a3', ply: 1, moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: 0, preMoveEval: 400, costCp: null, heardVerdict: null, classification: 'blunder', bestMoveSan: 'Nxc7+',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['a3'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: [], bestLineUci: ['d5c7', 'e8d7', 'c7a8', 'h8a8'], replyBestSan: null, replyEvaluation: null }));
    return { facets, ids };
  };
  it('names the fork\'s rule with a say-once identity', () => {
    const { facets, ids } = run(new Set());
    const rule = facets.find((f) => /^\[rule\] Remember — a fork/.test(f));
    expect(rule).toBeTruthy();
    expect(ids.get(rule ?? '')).toBe('rule:def:fork');
  });
  it('stays quiet once the fork has been taught this game', () => {
    expect(run(new Set(['def:fork'])).facets.some((f) => /Remember — a fork/.test(f))).toBe(false);
  });
});

// Review walk 2026-10-01 (game 174083521118, ply 38): 19…Bxc2?? was graded a
// blunder and then explained as a sacrifice — "You gave up the bishop, but …
// the attack rolls straight on". A failed sac gets no "why it works".
describe('no sacrifice rationale on a move graded a blunder', () => {
  it('19…Bxc2 carries no [sac-why]', () => {
    const fenBefore = 'r4r1k/pp4pp/3p2n1/1B2p3/4b1q1/1Q3P2/PPP3PP/2KR3R b - - 0 19';
    const c = new Chess(fenBefore); c.move('Bxc2');
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter: c.fen(), san: 'Bxc2', ply: 38, moverColor: 'black', playerColor: 'black', studentColorWB: 'b',
      evaluation: 100, preMoveEval: -400, costCp: null, heardVerdict: null, classification: 'blunder', bestMoveSan: 'Qg5+',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Bxc2'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: 'Qxc2', replyEvaluation: null }));
    expect(facets.filter((f) => f.startsWith('[sac-why]'))).toEqual([]);
  });
});

// Review walk 2026-10-01 (game 173903420240, ply 63): 32.Nxe5 was told "taking
// back would cost them more than the pawn" — the count says Rxe5 dxe5 drops the
// exchange, but dxe5 opens the d-file and …Rxd1+ wins it back. The engine
// graded Nxe5 a blunder; the trade read yields to it.
describe('the recapture read yields to the engine', () => {
  it('32.Nxe5 (a blunder) is "they can take back", not "taking back costs them more"', () => {
    const fenBefore = '6k1/3r1pp1/p1N2n1p/1p1rp3/3P4/P4R1P/1P3PP1/3R2K1 w - - 0 32';
    const c = new Chess(fenBefore); c.move('Nxe5');
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter: c.fen(), san: 'Nxe5', ply: 63, moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -300, preMoveEval: 40, costCp: null, heardVerdict: null, classification: 'blunder', bestMoveSan: 'Kf1',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Nxe5'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: ['d5e5', 'f3c3', 'e5e6', 'd1c1'], bestLineUci: [], replyBestSan: 'Rxe5', replyEvaluation: null }));
    const trade = facets.filter((f) => f.startsWith('[trade]')).join(' ');
    expect(trade).not.toMatch(/taking back would cost them more/);
    expect(trade).toMatch(/they can take back/);
    expect(trade).toMatch(/your knight for their pawn/);
  });
});

describe('a weak colour complex is said as what the computer counted (review walk 2026-10-01, game 1 ply 47)', () => {
  it('"no pawn or bishop of yours can cover", never "nothing covers" with a queen on f3', () => {
    const sans = 'h4 Nc6 c3 Nf6 f3 e5 g4 d5 b4 e4 h5 exf3 exf3 Bd6 Kf2 O-O d4 a5 b5 Ne7 a4 c5 g5 Nf5 gxf6 Qxf6 f4 cxd4 c4 dxc4 Bxc4 Bc5 Kf1 Be6 Bxe6 Qxe6 Qf3 Qc4+ Kg2 Qxc1 Ne2 Ne3+ Kg3 Qb2 Nbc3 dxc3 Rab1'.split(' ');
    const fens = fensAfter(sans);
    const ply = 47;
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: 'Rab1', ply,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -640, preMoveEval: -640, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: sans,
      forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    const complex = facets.filter((f) => f.startsWith('[complex] Your'));
    expect(complex.length).toBe(1);
    expect(complex[0]).not.toMatch(/nothing covers/);
    expect(complex[0]).toMatch(/no pawn or bishop of yours (can cover|to cover)/);
  });
});

describe('a clean move with no rule says what it is FOR — Learn\'s move point (review walk 2026-10-02, game 1 ply 7)', () => {
  it('7.g4 → "g4 prepares g5, which would kick their knight off f6"', () => {
    const sans = 'h4 Nc6 c3 Nf6 f3 e5 g4 d5'.split(' ');
    const fens = fensAfter(sans);
    const ply = 7;
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: 'g4', ply,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -230, preMoveEval: -220, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: sans,
      forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    // Two black knights: the kicked one keeps its square (David 2026-11-05).
    expect(facets.some((f) => f === '[point] g4 prepares g5, which would kick their knight.')).toBe(true);
  });
});

describe('a better move with no reason is not named bare — the grade says what the move let them do (review walk 2026-10-02, ply 85)', () => {
  it('Qg4?? → "it let them take your queen on g4", never a bare "the stronger move was exd5"', () => {
    const sans = 'e4 d5 Qg4'.split(' ');
    const fens = fensAfter(sans);
    const ply = 3;
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: 'Qg4', ply,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -900, preMoveEval: 0, costCp: null, heardVerdict: null, classification: 'blunder', bestMoveSan: 'exd5',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: sans,
      forcedRunStartPly: null, forcedRunFact: null, bestLineUci: [], playedLineEarlierUci: null, playedLineUci: ['c8g4', 'f1c4', 'd5c4', 'g1f3'], replyBestSan: 'Bxg4', replyEvaluation: null,
    }));
    const q = facets.find((f) => f.startsWith('[quality]')) ?? '';
    // The why names the lost queen — by its mechanism since 2026-10-10.
    expect(q).toMatch(/queen on g4/);
    expect(q).not.toMatch(/the stronger move was exd5\./i);
  });
});

describe('studentAnswer — their slip is your chance (clean-win review 2026-10-02)', () => {
  it('names the student answer with its point', async () => {
    const { studentAnswer } = await import('./reviewFullData');
    expect(studentAnswer('2r3k1/7p/p2r2p1/3P1p2/NpPR4/1P5P/P5P1/6K1 w - - 1 31', null, 'c5', null))
      .toBe('your answer was c5, which kicks their rook off d6, gaining time');
  });
  it('says nothing when the answer has no computed point (a queen trade)', async () => {
    const { studentAnswer } = await import('./reviewFullData');
    expect(studentAnswer('2r2rk1/7p/p5p1/2pP1p2/NpPq1Q2/1P5P/P5P1/4R1K1 w - - 5 28', null, 'Qxd4', null)).toBeNull();
    expect(studentAnswer('2r2rk1/7p/p5p1/2pP1p2/NpPq1Q2/1P5P/P5P1/4R1K1 w - - 5 28', null, null, null)).toBeNull();
  });
});

describe('the answer to their slip is held when the student then missed it (unity U8, walk #29)', () => {
  const facetsWithNext = (next: string): string => {
    const fenBefore = '2rr2k1/7p/p5p1/3P1p2/NpPR4/1P5P/P5P1/6K1 b - - 0 30';
    const fenAfter = '2r3k1/7p/p2r2p1/3P1p2/NpPR4/1P5P/P5P1/6K1 w - - 1 31';
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter, san: 'Rd6', ply: 2,
      moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 250, preMoveEval: 0, costCp: 250, heardVerdict: null, classification: 'mistake', bestMoveSan: 'Rd7',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Kg1', 'Rd6', next],
      forcedRunStartPly: null, forcedRunFact: null, bestLineUci: [], playedLineEarlierUci: null, playedLineUci: [], replyBestSan: 'c5', replyEvaluation: null,
    }));
    return facets.find((f) => f.startsWith('[quality]')) ?? '';
  };
  it('names it when they played it', () => {
    expect(facetsWithNext('c5')).toMatch(/[Yy]our answer was c5/);
  });
  it('holds it when they played something else — that move is the question', () => {
    expect(facetsWithNext('Kf2')).not.toMatch(/c5/);
  });
});

describe('Review says what THEIR move gave up — Learn\'s theirMoveCost (David 2026-10-02)', () => {
  it('…Kf8 gives up castling, said on the opponent ply', () => {
    const fenBefore = 'rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 5 4';
    const c = new Chess(fenBefore); c.move('Kf8');
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter: c.fen(), san: 'Kf8', ply: 8, moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 80, preMoveEval: 20, costCp: null, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: 'O-O',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Kf8'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null }));
    expect(facets.some((f) => f.startsWith('[their-cost] Their …Kf8 gives up castling'))).toBe(true);
  });
  it('is silent on the student\'s own move', () => {
    const fenBefore = 'rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 5 4';
    const c = new Chess(fenBefore); c.move('Kf1');
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore, fenAfter: c.fen(), san: 'Kf1', ply: 7, moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -50, preMoveEval: 20, costCp: null, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: 'O-O',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Kf1'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null }));
    expect(facets.some((f) => f.startsWith('[their-cost]'))).toBe(false);
  });
});

describe('the spoken cost is the one-search cost (review walk oct3b, game 2 ply 11)', () => {
  // 6.Qd3: two separate reads (before −1.70, after −3.00) said "costing about
  // 1.3 points"; Qd1 and Qd3 scored in one search sit 0.56 apart.
  const SANS = ['e4', 'c5', 'Bc4', 'e6', 'e5', 'Nc6', 'Qe2', 'a6', 'b3', 'Nd4', 'Qd3'];
  const ctxFor = (costCp: number | null) => {
    const fens = fensAfter(SANS);
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[9], fenAfter: fens[10], san: 'Qd3', ply: 11,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -300, preMoveEval: -170, costCp, heardVerdict: null, classification: 'inaccuracy', bestMoveSan: 'Qd1',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SANS, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).find((f) => f.startsWith('[quality]')) ?? '';
  };
  it('speaks the one-search cost when the analysis stored it', () => {
    expect(ctxFor(56)).toMatch(/costing about half a point/);
    expect(ctxFor(56)).not.toMatch(/more than a point/);
  });
  it('an annotation older than costCp still reads its eval delta — and a delta past the grade\'s band is not said (unity U2)', () => {
    // −1.70 → −3.00 is 1.3 pawns: a mistake's cost, never said beside "inaccuracy".
    expect(ctxFor(null)).toMatch(/inaccuracy/);
    expect(ctxFor(null)).not.toMatch(/costing/);
  });
});

describe('the engine line decides the take-back (review walk oct3b, g2 ply 49)', () => {
  // 25.gxh4 cost 1.6; the engine line answers …Qc7, not …gxh4. The review said
  // "You take on h4, and they can take back — you win the pawn".
  const SANS = 'e4 c5 Bc4 e6 e5 Nc6 Qe2 a6 b3 Nd4 Qd3 h6 c3 Nc6 Qf3 Nxe5 Qe2 Bd6 Nf3 Ng6 g3 Nf6 O-O b5 Bd3 Bb7 Bxg6 fxg6 Nh4 Kf7 Na3 Ne4 c4 Be5 Rb1 b4 Nc2 h5 Qf3+ Bf6 Qd3 g5 Nf3 g4 Nh4 g5 Ng2 h4 gxh4'.split(' ');
  const facet = (playedLineUci: string[]) => {
    const fens = fensAfter(SANS);
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT, playedLineEarlierUci: null,
      fenBefore: fens[47], fenAfter: fens[48], san: 'gxh4', ply: 49,
      moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
      evaluation: -273, preMoveEval: -108, costCp: 165, heardVerdict: null, classification: 'mistake', bestMoveSan: 'Nge3',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: SANS, forcedRunStartPly: null, forcedRunFact: null, playedLineUci, bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    })).find((f) => f.startsWith('[trade]') || f.startsWith('[delta] You take')) ?? '';
  };
  it('a costly capture the line declines to take back is said as the capture, no more', () => {
    const t = facet(['d8c7', 'f2f3', 'g4f3', 'd3f3']);
    expect(t).not.toMatch(/they can take back — you win/);
    expect(t).toMatch(/You take on h4/);
  });
  it('CONTROL: when the line takes back, it is a plain trade — the board, not said (lead 2026-10-20)', () => {
    expect(facet(['g5h4', 'g2e3', 'd8c7'])).not.toMatch(/You take on h4/);
  });
});

// DUAL-USE (2026-10-07): the computers Learn advises with also catch the
// moment in Review — the pin a quiet move would have stopped, the guard a
// move tied down.
describe('Review reads the new computers too', () => {
  // a3, not Be2: after Be2 the bishop stands between the knight and the queen,
  // and …Bg4 no longer pins anything (the speedrun fix below).
  const GAME = ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nc6', 'a3', 'Bg4'];
  const fens = fensAfter(GAME);
  const at = (ply: number, prev: string | null): string[] => facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, 
    seenFundamentals: new Set(), teaching: { ...NO_TEACHING_CONTEXT, prevFenBefore: prev },
    fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: GAME[ply - 1], ply,
    moverColor: ply % 2 === 1 ? 'white' : 'black', playerColor: 'white', studentColorWB: 'w',
    evaluation: 0, preMoveEval: 0, costCp: null, heardVerdict: null, classification: null, bestMoveSan: null,
    prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: GAME, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
  }));

  it('…Bg4 after a3 is the pin h3 would have stopped', () => {
    const f = at(10, fens[7]).find((x) => x.startsWith('[timing] That is the pin'));
    expect(f).toBe('[timing] That is the pin a quiet move would have stopped — Bg4 would pin your knight on f3, and after h3 the pawn covers g4.');
  });

  it('NEGATIVE CONTROL: without the student’s previous board there is nothing to compare', () => {
    expect(at(10, null).some((x) => x.startsWith('[timing] That is the pin'))).toBe(false);
  });
  // Danya speedrun hv0P9kotpJw 6…Bb4: the stop was for a pin on the bishop on
  // d2; after 6.Nc3 the bishop pins the KNIGHT instead.
  it('a pin that lands on a different piece is not the one a quiet move would have stopped', () => {
    const G = 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4'.split(' ');
    const fs = fensAfter(G);
    const lines = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ,
      seenFundamentals: new Set(), teaching: { ...NO_TEACHING_CONTEXT, prevFenBefore: fs[9] },
      fenBefore: fs[10], fenAfter: fs[11], san: 'Bb4', ply: 12,
      moverColor: 'black', playerColor: 'white', studentColorWB: 'w',
      evaluation: 0, preMoveEval: 0, costCp: null, heardVerdict: null, classification: null, bestMoveSan: null,
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: G, forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
    }));
    expect(lines.some((x) => /would pin your dark-squared bishop|would pin your bishop/.test(x))).toBe(false);
  });
});

describe('the punishing line is played out in review, as in Learn and chat (2026-10-11)', () => {
  it('…d5 → the grade carries the line\'s shape: its first move and what it wins (the board walks the rest)', () => {
    const sans = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5'.split(' ');
    const fens = fensAfter(sans);
    const ply = 16;
    const facets = facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: fens[ply - 2], fenAfter: fens[ply - 1], san: 'd5', ply,
      moverColor: 'black', playerColor: 'black', studentColorWB: 'b',
      evaluation: 120, preMoveEval: 20, costCp: null, heardVerdict: null, classification: 'mistake', bestMoveSan: 'd6',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: sans,
      forcedRunStartPly: null, forcedRunFact: null, bestLineUci: [], playedLineEarlierUci: null, playedLineUci: ['e4d5', 'f6d5', 'f3e5', 'c6e5', 'e1e5'], replyBestSan: 'exd5', replyEvaluation: null,
    }));
    const q = facets.find((f) => f.startsWith('[quality]')) ?? '';
    expect(q).toMatch(/win a pawn/);
    // THE NAMING RULE (WO-DECIDER-02, David 2026-10-28): the pawn lands five
    // plies on — three moves — so on the record's one read the line is HELD;
    // the review's deep read names it when a second read plays the same moves
    // (`costReason`, the punishment pass). What it allowed is still said.
    expect(q).not.toMatch(/The line starts with exd5/);
  });
});

describe('an influence line teaches only under real pressure (review audit 2026-10-14)', () => {
  it('eyeing a defended pawn is a description; eyeing a piece worth more teaches', async () => {
    const { describeMoveInfluence } = await import('./reviewFullData');
    // 1.e4 c6 2.Nc3 d5: the d5 pawn eyes e4, a pawn guarded by the knight on c3.
    const c = new Chess(); c.move('e4'); c.move('c6'); c.move('Nc3'); const before = c.fen(); c.move('d5');
    const shape = { hitsPiece: false };
    // Not pressure, so not said (David 2026-10-14: only pressure is named).
    expect(describeMoveInfluence(before, c.fen(), 'd5', [], shape) ?? '').not.toMatch(/(?:attacks|hits) the pawn on e4/);
    expect(shape.hitsPiece).toBe(false);
    // 4.Ng5 h6: the h6 pawn eyes the knight on g5 — worth more than the pawn.
    const d = new Chess(); for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6', 'Ng5']) d.move(m); const b2 = d.fen(); d.move('h6');
    const shape2 = { hitsPiece: false };
    expect(describeMoveInfluence(b2, d.fen(), 'h6', [], shape2)).toMatch(/(?:attacks|hits) the knight on g5/);
    expect(shape2.hitsPiece).toBe(true);
  });
});

describe('the loose tail is one pattern for the producer and the habit (2026-11-08)', () => {
  it('every rotation of the tail matches the pattern the walk strips, and the reason rides its attack', async () => {
    const { describeMoveInfluence, INFLUENCE_LOOSE_TAIL_RE } = await import('./reviewFullData');
    const seen = new Set<string>();
    for (let move = 1; move <= 6; move++) {
      const before = `4k3/8/8/2p5/8/8/8/N3K3 w - - 0 ${move}`;
      const after = `4k3/8/8/2p5/8/1N6/8/4K3 b - - 1 ${move}`;
      const text = describeMoveInfluence(before, after, 'Nb3') ?? '';
      const tail = INFLUENCE_LOOSE_TAIL_RE.exec(text)?.[0];
      expect(tail, text).toBeTruthy();
      seen.add(tail ?? '');
      expect(text.replace(INFLUENCE_LOOSE_TAIL_RE, '')).toMatch(/^The knight on b3 now (?:attacks|hits) the pawn on c5\.$/);
    }
    expect(seen.size).toBe(3);
    // A fight clause after the attack is its own sentence, so the reason
    // never lands on the square fought for.
    const b2 = '4k3/8/8/2p5/8/8/8/1N2K3 w - - 0 1';
    const a2 = '4k3/8/8/2p5/8/2N5/8/4K3 b - - 1 1';
    const t2 = describeMoveInfluence(b2, a2, 'Nc3') ?? '';
    if (/adds its weight|fights for|joins the fight/.test(t2) && /no guard|loose|nothing guards/.test(t2)) {
      expect(t2).toMatch(/(?:no guard|is loose|guards it)\. It also /);
    }
  });
});

describe('pressure says why it is pressure (review audit 2026-10-14)', () => {
  it('a knight hitting a loose pawn says nothing guards it', async () => {
    const { describeMoveInfluence } = await import('./reviewFullData');
    const before = '4k3/8/8/2p5/8/8/8/N3K3 w - - 0 1';
    const after = '4k3/8/8/2p5/8/1N6/8/4K3 b - - 1 1';
    expect(describeMoveInfluence(before, after, 'Nb3')).toBe('The knight on b3 now attacks the pawn on c5, and nothing guards it.');
    // d4 has no role on this board (no pawn of either side steps there, their
    // c5-pawn covers it, nothing of theirs wants it), so it is not named (2026-10-15).
  });
});

// Review tape 2026-10-15: "Threat: Their knight on c7 forks your rook on a8 and
// your king on e8 — the defender can't save everything." A label, and "the
// defender" is nobody. The fork coming is a sentence naming who loses a piece.
describe('a coming fork is a sentence that names who can save only one', () => {
  const FEN = 'r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1';
  const facetsFor = (studentColorWB: 'w' | 'b'): string[] => {
    const c = new Chess(FEN); c.move('Nxc7+');
    return facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
      fenBefore: FEN, fenAfter: c.fen(), san: 'Nxc7+', ply: 1, moverColor: 'white',
      playerColor: studentColorWB === 'w' ? 'white' : 'black', studentColorWB,
      evaluation: 400, preMoveEval: 400, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: 'Nxc7+',
      prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ['Nxc7+'], forcedRunStartPly: null, forcedRunFact: null,
      playedLineEarlierUci: null, playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null }));
  };
  it('the student\'s own fork: they can save only one', () => {
    const fork = facetsFor('w').find((f) => /forks/.test(f));
    expect(fork).toMatch(/they can save only one of them\.$/);
    expect(fork).not.toMatch(/Threat:|defender can't/);
  });
  it('their fork on the student: you can save only one', () => {
    const fork = facetsFor('b').find((f) => /forks/.test(f));
    expect(fork).toMatch(/you can save only one of them\.$/);
  });
});

// Review audit 2026-10-21 (Firouzja–Carlsen, ply 53): 27.Rb3 "let them win
// material, starting with Qg5+, and they missed it" — but 27…Qg6+ was played
// and won just as surely (+13.8 against +17.3), and the game ended there.
describe('"and they missed it" only when their reply let the win go', () => {
  const ALL = 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O h3 c5 d5 e6 Bd3 Nbd7 O-O e5 Be3 Nh5 a3 Nf4 b4 b6 Rb1 Nxd3 Qxd3 a6 Rfe1 h6 Qd2 Kh7 Na4 f5 bxc5 bxc5 Qc2 f4 Bd2 g5 Rb2 h5 Nb6 Nxb6 Ba5 g4 Bxb6 Qf6 Nh2 gxh3 gxh3 Bxh3 Rb3 Qg6+'.split(' ');
  const fenBefore = 'r4r2/6bk/pB1p1q2/2pPp2p/2P1Pp2/P6b/1RQ2P1N/4R1K1 w - - 0 27';
  const fenAfter = 'r4r2/6bk/pB1p1q2/2pPp2p/2P1Pp2/PR5b/2Q2P1N/4R1K1 b - - 1 27';
  const rb3 = (replyEvaluation: number | null): string[] => facetLines(computeMoveFacets({ secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
    fenBefore, fenAfter, san: 'Rb3', ply: 53, moverColor: 'white', playerColor: 'white', studentColorWB: 'w',
    evaluation: -1728, preMoveEval: -280, costCp: null, heardVerdict: null, classification: 'mistake', bestMoveSan: 'Kh1',
    prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: ALL, forcedRunStartPly: null, forcedRunFact: null,
    playedLineEarlierUci: null, playedLineUci: ['f6g5', 'b3g3', 'f4g3', 'f2f3', 'g3h2', 'g1h2', 'g5h4', 'b6a5', 'f8f3', 'h2g1', 'g7h6'], bestLineUci: [],
    replyBestSan: 'Qg5+', replyEvaluation }));

  it('their …Qg6+ still won, so they missed nothing', () => {
    const said = rb3(-1384).join(' ');
    expect(said).toMatch(/[Ii]t let them/);
    expect(said).not.toMatch(/they missed it/);
  });

  it('a reply that let the win go is still "missed"', () => {
    expect(rb3(-150).join(' ')).toMatch(/they missed it/);
  });
});

describe('a king attacks only what nothing guards (Danya Review tapes)', () => {
  it('Kf2 on the guarded f3 pawn is no pressure, and no pawn is "worth more than the king"', async () => {
    const { describeMoveInfluence } = await import('./reviewFullData');
    const a = describeMoveInfluence('rn1q1rk1/pp3pp1/2pb1n1p/4p3/6b1/1BN2p1N/PPPP2PP/R1BQKR2 w Q - 0 11', 'rn1q1rk1/pp3pp1/2pb1n1p/4p3/6b1/1BN2p1N/PPPP1KPP/R1BQ1R2 b - - 1 11', 'Kf2') ?? '';
    const b = describeMoveInfluence('rn1qk2r/pbpp1ppp/8/1p2p3/P3n3/B7/2Pb1PPP/R2QK1NR w KQkq - 0 9', 'rn1qk2r/pbpp1ppp/8/1p2p3/P3n3/B7/2PbKPPP/R2Q2NR b kq - 1 9', 'Ke2') ?? '';
    expect(`${a} ${b}`).not.toMatch(/worth more than the king/);
  }, 30_000);
});
