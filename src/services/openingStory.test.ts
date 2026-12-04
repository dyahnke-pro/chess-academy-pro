// The opening story on REAL lines (chess.js-validated), with REAL master counts
// (the fixture is the live masters explorer, built by
// scripts/build-opening-story-fixture.mjs — never authored).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { openingStoryAt, prefetchOpeningStory, BEAT_GROUNDS, BEAT_ORDER, type StoryBeat, type StoryBeatFact } from './openingStory';
import { threadKey } from './gameStory';
import { setOpeningIdentity } from './openingIdentity';
import { oppositeWingsRace } from './planRace';
import { Chess } from 'chess.js';
import type { MovesAt } from './mastersPlanRead';
import type { LocalDbMove } from './masterPlayLookup';
import type { MasterPlayResult } from './masterPlayTypes';

const fixture = JSON.parse(readFileSync('src/services/__fixtures__/opening-story-masters.json', 'utf8')) as { positions: Record<string, LocalDbMove[]> };
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const movesAt: MovesAt = (fen) => fixture.positions[key(fen)] ?? null;

const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5'.split(' ');
const SMITH_MORRA = 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O Nf6 Qe2 Be7 Rd1 e5 Be3'.split(' ');
const LARSEN = 'b3 e5 Bb2 Nc6 e3 d5 Bb5 Bd6 f4 Qh4+ g3 Qe7 Nf3 f6'.split(' ');

const story = (line: string[], plies: number, student: 'w' | 'b', namesStudentMoves = false): StoryBeatFact[] => openingStoryAt({ theory: true, history: line.slice(0, plies), student, namesStudentMoves, movesAt });
const beat = (facts: StoryBeatFact[], b: StoryBeat): StoryBeatFact | undefined => facts.find((f) => f.storyBeat === b);

beforeAll(() => { setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8'))); });

describe('openingStory — Najdorf, English Attack (student Black)', () => {
  it('THE PLANS EVERYWHERE, THE STATISTICS WHERE THE SURFACE ASKS (David 2026-11-12, option B)', () => {
    const at = (theory: boolean) => openingStoryAt({ theory, history: NAJDORF.slice(0, 9), student: 'b', namesStudentMoves: false, movesAt });
    // The crossroads is a plan the masters take: every surface says it, the
    // Review walk included (David 2026-11-12, option B).
    expect(beat(at(true), 'fork')).toBeDefined();
    expect(beat(at(false), 'fork')).toBeDefined();
    // What the walk hears never rests on the book's statistics.
    expect(at(false).every((f) => (BEAT_GROUNDS[f.storyBeat] as readonly string[]).some((g) => g !== 'theory'))).toBe(true);
    // The board's own story stays: …e5's built-in cost at move 12.
    const cost = openingStoryAt({ theory: false, history: NAJDORF.slice(0, 12), student: 'b', namesStudentMoves: false, movesAt });
    expect(beat(cost, 'structure-cost')?.text).toMatch(/price of …e5/);
  });
  it('the identity\'s theory clauses wait for theory; what the opening IS speaks in the walk (Review audit 2026-11-09)', () => {
    // The audit's Ruy Lopez as White, after 3…a6: the walk said "The usual
    // answer is the pawn to a6 … 11 moves of master theory" — the book reply
    // and an opening stat, the Theory button's. With nothing else to say, the
    // walk says no identity at all.
    const RUY = 'e4 e5 Nf3 Nc6 Bb5 a6'.split(' ');
    const at = (theory: boolean) => openingStoryAt({ theory, history: RUY, student: 'w', namesStudentMoves: false, movesAt });
    expect(beat(at(true), 'identity')?.text).toMatch(/usual answer is the pawn to a6.*master theory/);
    expect(beat(at(false), 'identity')).toBeUndefined();
    // The Smith-Morra offers a pawn — what it is, said in the walk too.
    const SMITH = 'e4 c5 d4 cxd4 c3'.split(' ');
    const sm = (theory: boolean) => openingStoryAt({ theory, history: SMITH, student: 'w', namesStudentMoves: false, movesAt });
    expect(beat(sm(false), 'identity')?.text).toMatch(/offers a pawn/);
    expect(beat(sm(false), 'identity')?.text ?? '').not.toMatch(/main line|master theory|top level/);
  });
  it('names the families at the student\'s fork, by name, never by move', () => {
    const f = beat(story(NAJDORF, 9, 'b'), 'fork');
    expect(f?.text).toMatch(/^A real crossroads: from here master games split into the Najdorf Variation, the Classical Variation and the Dragon Variation/);
    expect(f?.text).not.toMatch(/\ba6\b|Nc6|g6/);
  });
  it('explains the branch chosen against the main alternative, by what each road allows', () => {
    // What each road ALLOWS, never "a different kind of position" (lead 2026-10-20).
    expect(beat(story(NAJDORF, 10, 'b'), 'branch-choice')?.text).toBe('You chose the Najdorf Variation: …a6 takes b5 away from their knights on d4 and c3, and their bishop on f1.');
  });
  it('the road not taken is never described alone (prod 2026-10-20: "The Moscow is a position built around a locked centre.")', () => {
    // 3.d4: White's road has no computed aim and no reason — no beat, not half a comparison.
    expect(beat(story(NAJDORF, 5, 'w'), 'branch-choice')).toBeUndefined();
  });
  it('their fork is not named by family: after Nc3 a6, White\'s choice is theirs', () => {
    expect(beat(story(NAJDORF, 10, 'b'), 'fork')).toBeUndefined();
  });
  it('the identity never names the student\'s reply before it is played, and drops a clause the board made false', () => {
    // 6.Be3: "the usual answer is …e5" is the student's next move — the line waits.
    expect(beat(story(NAJDORF, 11, 'b'), 'identity')).toBeUndefined();
    // 7.Nb3: their knight left d4, so "…e5 putting the question to their knight on d4" is no longer true.
    expect(beat(story(NAJDORF, 13, 'b'), 'identity')?.text ?? '').not.toMatch(/knight on d4/);
  });
  it('Scandinavian as Black: the trade is said only once you have taken back (OS-3 review)', () => {
    const SCAN = 'e4 d5 exd5 Qxd5 Nc3 Qa5'.split(' ');
    expect(beat(story(SCAN, 3, 'b'), 'identity')).toBeUndefined(); // …Qxd5 still to come
    expect(beat(story(SCAN, 5, 'b'), 'identity')?.text).toMatch(/you take back with the queen\. The queen is out early, so they gain time hitting it with the knight to c3/);
    expect(beat(story(SCAN, 6, 'b'), 'identity')).toBeUndefined(); // the queen left d5
  });
  it('Modern as Black: "you put the bishop on g7" waits for …Bg7', () => {
    const MOD = 'e4 g6 d4 Bg7 Nc3'.split(' ');
    expect(beat(story(MOD, 3, 'b'), 'identity')).toBeUndefined();
    expect(beat(story(MOD, 5, 'b'), 'identity')?.text).toMatch(/You put the bishop on g7/);
  });
  it('Alekhine as Black: their e5 is a prediction, never held on the student\'s own legal …e5', () => {
    expect(beat(story('e4 Nf6 Nc3'.split(' '), 3, 'b'), 'identity')?.text).toMatch(/they almost always answer with the pawn to e5/);
    expect(beat(story('e4 Nf6 Nc3'.split(' '), 3, 'b'), 'identity')?.text ?? '').not.toMatch(/locks the centre/); // not locked on this board
  });
  it('the student\'s own move is read one ply back, after the coach\'s reply (OS-3 review: these beats never fired in Learn)', () => {
    // 12…e5 13.Nb3: the cost of …e5 is said over the board after the reply.
    expect(beat(story(NAJDORF, 13, 'b'), 'structure-cost')?.text).toMatch(/That's the price of …e5/);
    // 14…Be6 15.f3: …Be6 pays it.
    expect(beat(story(NAJDORF, 15, 'b'), 'structure-paid')?.text).toBe('…Be6 pays that price: your bishop now guards d5.');
  });
  it('…e5 names its built-in cost, and …Be6 pays it', () => {
    expect(beat(story(NAJDORF, 12, 'b'), 'structure-cost')?.text).toBe("That's the price of …e5: no pawn of yours can cover d5 again. Their knight on c3 is one move from it. From there it would hit your knight on f6. Keeping that square guarded is part of this structure from here.");
    expect(beat(story(NAJDORF, 14, 'b'), 'structure-paid')?.text).toBe('…Be6 pays that price: your bishop now guards d5.');
  });
  it('before the race arrives, master games say their king goes to the other wing', () => {
    const c = beat(story(NAJDORF, 18, 'b'), 'character');
    expect(c?.text).toBe('Master games from here almost always put their king on the other wing — expect opposite-side castling, which makes it a race of pawn storms.');
    expect(c?.namesStudentMove).toBe(false);
  });
  it('the story is told in the baseline order: identity before cost', () => {
    const beats = story(NAJDORF, 12, 'b').map((f) => f.storyBeat);
    expect([...beats].sort((a, b) => BEAT_ORDER[a] - BEAT_ORDER[b])).toEqual(beats);
  });
  it('master games race in the English Attack and never agree on …d5 — no key break is invented', () => {
    for (let n = 12; n <= NAJDORF.length; n += 1) expect(beat(story(NAJDORF, n, 'b'), 'key-break')).toBeUndefined();
  });
  it('opposite-side castling is NOT the story\'s to say: the race has one owner (OS-11 item 6a)', () => {
    for (const n of [19, 20, 21]) {
      expect(beat(story(NAJDORF, n, 'b'), 'character')).toBeUndefined();
      const c = new Chess(); for (const m of NAJDORF.slice(0, n)) c.move(m);
      expect(oppositeWingsRace(c.fen(), 'b', 'live')?.text).toMatch(/^The kings are on opposite wings, so it is a race: your pawns go after their king on the queenside/);
    }
  });
});

describe('openingStory — Smith-Morra (student White)', () => {
  it('a hole their move gives away is a consequence, and the knight jump to it is held', () => {
    // The jump (Nc3–d5) is the student's to play now: a surface that may name
    // the student's next move gets the beat, marked as naming it…
    const c = beat(story(SMITH_MORRA, 18, 'w', true), 'consequence');
    expect(c?.text).toBe('…e5 has a cost for them: no pawn of theirs can cover d5 again. Your knight on c3 is one move from it. From there it would hit their bishop on e7 and knight on f6.');
    expect(c?.namesStudentMove).toBe(true);
    // …and Learn's live board, which may not, never receives it (OS-10).
    expect(beat(story(SMITH_MORRA, 18, 'w'), 'consequence')).toBeUndefined();
  });
});

describe('openingStory — Smith-Morra key move', () => {
  it('a key move the student can play right now is never said as an idea (the bishop to c4 is development)', () => {
    for (const n of [6, 7, 8, 9]) expect(beat(story(SMITH_MORRA, n, 'w'), 'key-break')).toBeUndefined();
  });
  it('a piece route that still needs preparing is the key idea: the rook to d1, behind the queen', () => {
    const k = beat(story(SMITH_MORRA, 14, 'w'), 'key-break');
    expect(k?.text).toBe('The key piece in this structure is your rook on f1: master games from here almost always bring it to d1.');
    // The rook cannot reach d1 yet, so the idea names no move of the student's.
    expect(k?.namesStudentMove).toBe(false);
  });
});

describe('openingStory — past the masters horizon', () => {
  /** 🔴 THE PIN MOVED, AND THE THREAD WAS THE REAL FINDING (2026-12-04).
   *  This read "seize the open c-file" / `plan-aim:file:c` — DELETED rather
   *  than annotated (the Lake Butler rule), because the board's best plan
   *  genuinely changed and both claims cannot be true at once.
   *
   *  `leftBehindPawns` (b31d50b9) reads d6 on this board: the c-pawn is gone
   *  and the e-pawn has walked to e5, so no pawn of theirs can ever defend it.
   *  A concrete target outranks the file that is only the means of reaching it,
   *  and the besiege plan is the sharper teaching — so the TEXT change is
   *  correct and this pin follows it.
   *
   *  What was NOT correct, and is what this test caught: the aim key was a
   *  hand-written if-chain that never named `weak-pawn`, so the beat lost its
   *  thread entirely (`{none:'local'}`) and the plan stopped being carried turn
   *  to turn. Fixed at `PLAN_AIM` (`planAimEveryKind.test.ts`); the structural
   *  half of this test is therefore kept exactly as it was — a horizon plan is
   *  announced under the plan thread's own aim key, whichever plan wins. */
  it('when master games thin out in the middlegame, the board plan takes over under the plan thread\'s aim key', () => {
    const h = beat(story(SMITH_MORRA, 19, 'w'), 'horizon-plan');
    expect(h?.text).toBe('The master games run out here, so the board sets the plan: win their weak pawn on d6.');
    expect(h?.claims[1]).toBe('plan-aim:weak-pawn:d');
    expect(h?.thread).toEqual(threadKey('student', 'plan-aim:weak-pawn:d'));
    expect(beat(story(SMITH_MORRA, 19, 'w'), 'key-break')).toBeUndefined();
  });
  it('past the horizon in the opening, the plan is development: no structural plan (1.b3 line)', () => {
    expect(beat(story(LARSEN, LARSEN.length, 'w'), 'horizon-plan')).toBeUndefined();
  });
  it('unknown is never the horizon: no masters data in memory says nothing', () => {
    const facts = openingStoryAt({ theory: true, history: LARSEN, student: 'w', namesStudentMoves: false, movesAt: () => null });
    expect(beat(facts, 'horizon-plan')).toBeUndefined();
  });
});

describe('prefetchOpeningStory', () => {
  it('looks up the book two plies ahead and the plan tree, through the given lookup', async () => {
    const seen = new Set<string>();
    const lookup = async (fen: string): Promise<MasterPlayResult> => {
      seen.add(key(fen));
      const moves = (movesAt(fen) ?? []).map((m) => ({ san: m.san, games: m.games, white: 0, draws: 0, black: 0, whitePct: 0, drawPct: 0, blackPct: 0 }));
      return { fen, totalGames: moves.reduce((n, m) => n + m.games, 0), source: moves.length ? 'lichess-live' : 'none', moves };
    };
    await prefetchOpeningStory('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'test', lookup);
    expect(seen.size).toBeGreaterThan(3);
    expect(seen.size).toBeLessThanOrEqual(120);
  });
});

describe('openingStory — the branch says YOUR road (lead 2026-10-20, Learn Scandinavian walk)', () => {
  // Real master counts (openings-masters-db) at the Scandinavian's forks.
  const db = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as { positions: Record<string, LocalDbMove[]> };
  const realMoves: MovesAt = (fen) => db.positions[key(fen)] ?? null;
  const SCANDI = 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6'.split(' ');
  const branch = (n: number): string => openingStoryAt({ theory: true, history: SCANDI.slice(0, n), student: 'b', namesStudentMoves: false, movesAt: realMoves })
    .filter((f) => f.storyBeat === 'branch-choice').map((f) => f.text).join(' ');
  it('…Qxd5: what the student\'s road invites, never the other road\'s idea', () => {
    expect(branch(4)).toBe('You chose the Mieses-Kotroc Variation: …Qxd5 invites Nc3, which attacks your queen on d5.');
  }, 60_000);
  it('no line built on the road not taken, on any move of the line', () => {
    for (let n = 2; n <= SCANDI.length; n += 1) expect(branch(n)).not.toMatch(/is a position built around|other main road|mostly met by/);
  }, 60_000);
  it('a move that only falls back to a name the board already had chose nothing (student White)', () => {
    const SICI = 'e4 c5 Nf3 d6 d4'.split(' ');
    for (let n = 3; n <= SICI.length; n += 1) {
      const t = openingStoryAt({ theory: true, history: SICI.slice(0, n), student: 'w', namesStudentMoves: false, movesAt: realMoves }).filter((f) => f.storyBeat === 'branch-choice').map((f) => f.text).join(' ');
      expect(t).not.toMatch(/You chose the Sicilian Defense\b/);
    }
  }, 60_000);
});

describe('openingStory — the OS-11 Learn games (2026-10-20, lead\'s report @learn-audit-black)', () => {
  const db = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as { positions: Record<string, LocalDbMove[]> };
  const realMoves: MovesAt = (fen) => db.positions[key(fen)] ?? null;
  const beats = (line: string[], student: 'w' | 'b', b: StoryBeat): Array<{ n: number; text: string }> => {
    const out: Array<{ n: number; text: string }> = [];
    for (let n = 1; n <= line.length; n += 1) for (const f of openingStoryAt({ theory: true, history: line.slice(0, n), student, namesStudentMoves: false, movesAt: realMoves })) if (f.storyBeat === b) out.push({ n, text: f.text });
    return out;
  };
  it('their setup is said without the name the announcement already said (Ruy Lopez 3…Qf6)', () => {
    const setup = beats('e4 e5 Nf3 Nc6 Bb5 Qf6'.split(' '), 'b', 'their-setup');
    expect(setup.length).toBeGreaterThan(0);
    for (const s of setup) expect(s.text).not.toMatch(/Ruy Lopez|They've gone for/);
  }, 60_000);
  it('a price is paid only where it was named, while fresh, by a minor piece (Smith-Morra replay, student White)', () => {
    const SM = 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 d6 Bc4 Nc6 Nf3 g6 O-O Bg7 Bxf7+ Kxf7 Ng5+ Ke8 Bf4 Nf6 Re1 Qa5 Qb3 Rf8 Rad1 Ng4 Rd5 Qb4 Bg3 Be5 Nxh7 Bxg3 hxg3 Rxf2 Rg5 Qxb3 axb3 Rxb2 Rxg6 Kf7 Rg5 Rf2 Nd5 Bd7 Rxg4 Rxg2+ Kxg2 Bxg4 Rf1+ Kg8 Nhf6+ exf6 Nxf6+ Kf8 Nxg4+ Ke7 Nf6 Kf7 g4 Nd4 g5 Nxb3 Nd5+ Kg7 Rf6 Nc5 Kf3 Rf8 Rxf8 Kxf8 g6 a5 Nc3 Nb3 Kf4'.split(' ');
    for (const p of beats(SM, 'w', 'structure-paid')) expect(p.text).not.toMatch(/your (?:rook|queen|king)/);
    // …and the real one stays: the Najdorf's …Be6 answers the …e5 it follows.
    expect(beats(NAJDORF.slice(0, 14), 'b', 'structure-paid').map((x) => x.text)).toContain('…Be6 pays that price: your bishop now guards d5.');
  }, 120_000);
});


// Review tape 2026-10-21 (Firouzja–Carlsen, student White): "A real crossroads:
// from here master games split into the Normal Variation, Rare Defenses, the
// Normal Variation, Standard Development and the Sämisch Variation" — two roads'
// sub-names read as five roads, one named twice.
describe('openingStory — the King\'s Indian crossroads, as said', () => {
  const KID = 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'.split(' ');
  const c = new Chess(); KID.forEach((m) => c.move(m));
  const at: MovesAt = (fen) => (key(fen) === key(c.fen())
    ? [{ san: 'Nf3', games: 9000 }, { san: 'Be2', games: 6000 }, { san: 'f3', games: 4000 }] as LocalDbMove[]
    : null);
  it('roads that share a variation are counted under it', () => {
    const f = openingStoryAt({ theory: true, history: KID, student: 'w', namesStudentMoves: false, movesAt: at }).find((x) => x.storyBeat === 'fork');
    expect(f?.text).toBe('A real crossroads: from here master games split into two lines of the Normal Variation and the Sämisch Variation — each its own kind of position.');
  });
});
