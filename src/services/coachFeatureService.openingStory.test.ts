// BACKLOG §6 (David: "in review, i do want the full theory and main idea of the
// opening explained as each move is being played. like Danya does in his post
// game analysis"). The review WALK reads the same openingStory beats Learn
// reads, on the move they belong to — sized by the student's own record.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { introHead, MOVE_HEAD } from '../test/introPattern';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { buildReviewSegmentsForTests, STORY_PROVEN_GAMES, type ReviewMoveInput } from './coachFeatureService';
import { setOpeningIdentity } from './openingIdentity';
import { __setLocalDbForTests, type LocalDbMove } from './masterPlayLookup';
import { coldStudent, type StudentNeedContext } from './needScore';

const fixture = JSON.parse(readFileSync('src/services/__fixtures__/opening-story-masters.json', 'utf8')) as { positions: Record<string, LocalDbMove[]> };
const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5'.split(' ');

function inputs(): ReviewMoveInput[] {
  const chess = new Chess();
  return NAJDORF.map((san, i) => {
    chess.move(san);
    return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
  });
}
const opening = (segs: ReturnType<typeof buildReviewSegmentsForTests>): string => segs.map((s) => s.narration ?? '').join(' ');

beforeAll(() => {
  setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  __setLocalDbForTests({ positions: fixture.positions } as never);
});
afterAll(() => { __setLocalDbForTests(null); });

describe('review walk — the opening explained as it is played', () => {
  it('the walk teaches the opening: the roads, the road chosen, the board\'s story (David 2026-11-12, option B)', () => {
    const segs = buildReviewSegmentsForTests(inputs(), 'black', 'Sicilian Defense: Najdorf Variation', true, 1400);
    // The plans and the roads masters take are the walk's ("Review: It should
    // describe the opening, the plans, the theory, the why behind move order").
    expect(opening(segs)).toMatch(/You chose the Najdorf Variation|A real crossroads/);
    // The structure's cost on …e5, and the move that pays it on …Be6.
    expect(segs[11].narration ?? '').toMatch(/That's the price of …e5: no pawn of yours can cover d5 again/);
    expect(segs[13].narration ?? '').toMatch(/…Be6 pays that price: your bishop now guards d5/);
    // ONE PRODUCER FOR WHAT THE OPENING IS: no sentence twice on one move (the
    // old [opening] name line carried the identity paragraph the story says).
    segs.forEach((s) => {
      const said = (s.narration ?? '').replace(/\[[a-z-]+\] /g, '').split(/(?<=[.!?])\s+/).filter((x) => x.length > 20);
      expect(new Set(said).size).toBe(said.length);
    });
  }, 30_000);

  it('a line the student has proven (played often, never left book) keeps only what the opening is', () => {
    const proven: StudentNeedContext = { ...coldStudent(), bookDepartures: [], openingGames: STORY_PROVEN_GAMES + 3 } as StudentNeedContext;
    const segs = buildReviewSegmentsForTests(inputs(), 'black', 'Sicilian Defense: Najdorf Variation', true, 1400, [], proven);
    expect(opening(segs)).not.toMatch(/You chose the Najdorf|A real crossroads|That's the price of …e5/);
  }, 30_000);
});

describe('review walk — each book move the student played, with its job', () => {
  it('the masters\' main move the student played is said with what it does (bookMoveWhy)', () => {
    const segs = buildReviewSegmentsForTests(inputs(), 'black', 'Sicilian Defense: Najdorf Variation', true, 1400);
    // …Be6, the masters' main move: what it does on the board.
    expect(segs[13].narration ?? '').toMatch(new RegExp(MOVE_HEAD + String.raw`prepares d5`));
    // A bare development job restates the board and stays quiet.
    expect(segs[19].narration ?? '').not.toMatch(new RegExp(MOVE_HEAD + String.raw`brings your knight out\.`));
    // THE POINT, NEVER THE MOVE (David: "You play the knight to b4 — redundant").
    segs.forEach((s) => { expect(s.narration ?? '').not.toMatch(/\b(?:You|They) play the\b/); });
  }, 30_000);
});

describe('review walk — one producer for what the opening is', () => {
  it('David\'s Fried Liver: no top-level game names on the walk — a game the student cannot open teaches nothing', () => {
    const chess = new Chess();
    const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5'.split(' ');
    const segs = buildReviewSegmentsForTests(line.map((san, i) => {
      chess.move(san);
      return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
    }), 'black', 'Italian Game: Two Knights Defense', true, 1400);
    const walk = segs.map((s) => s.narration ?? '').join(' ');
    expect(walk).not.toMatch(/It has been played at the top level/);
  }, 30_000);
});

describe('review walk — both seats, captures included (BACKLOG §6)', () => {
  it('David\'s Fried Liver: the trade, the fork, the recapture and the king walk each say their job', () => {
    const chess = new Chess();
    const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4'.split(' ');
    const segs = buildReviewSegmentsForTests(line.map((san, i) => {
      chess.move(san);
      return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
    }), 'black', 'Italian Game: Two Knights Defense', true, 1400);
    const at = (ply: number): string => segs[ply - 1].narration ?? '';
    // A plain trade restates the move (lead 2026-10-20): nothing on 5.exd5.
    expect(at(9)).not.toMatch(/and you can take back/);
    expect(at(11)).toMatch(new RegExp(MOVE_HEAD + String.raw`hits your queen on d8 and your rook on h8 at once\.`));
    expect(at(12)).toMatch(new RegExp(MOVE_HEAD + String.raw`gets you a knight for the pawn they took, but your king has left its back rank to do it, out in the open — that is what they gave the knight for\.`));
    // The count reads it (`secondAttacker`): the third attacker, the guards, the threat.
    expect(at(15)).toMatch(new RegExp(MOVE_HEAD + String.raw`adds a third attacker on your knight on d5\. That's three attackers, and the queen on d8 and the king guard it\. They threaten to take on d5 and win your knight, so it needs an answer this move\.`));
    // The pin was said with 7…Ke6's guard; 8…Nb4 says only its own guard.
    // 8…Nb4 hits c2 AND holds the pinned knight: both halves — the rule says
    // c2, the move's thought the guard (WO-ONE-COACH-01 Build 5).
    expect(at(16)).toMatch(/hits the pawn on c2/);
    expect(at(16)).toMatch(/Their Nc3 is aimed at your knight(?: on d5)?, and this covers it\./);
  }, 30_000);
});

describe('review walk — a move job is ranked by what the move changes', () => {
  const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6'.split(' ');
  const walk = (): string[] => { const chess = new Chess(); return buildReviewSegmentsForTests(line.map((san, i) => {
    chess.move(san);
    return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
  }), 'black', 'Italian Game: Two Knights Defense', true, 1400).map((s) => s.narration ?? ''); };
  it('4.Ng5: a new attack outranks a guard — the knight joins the c4 bishop against f7', () => {
    expect(walk()[6]).toMatch(new RegExp(MOVE_HEAD + String.raw`(?:joins the bishop on c4 against|adds a second attacker on) your pawn on f7.*only the king guards it\. They threaten to take on f7 and win a pawn, so it needs an answer this move\.`));
  }, 30_000);
  // The check is said first, in the move itself ("They play queen to f3,
  // check: …"), then what the move does.
  it('7.Qf3+: a check is always said, first', () => {
    expect(walk()[12]).toMatch(new RegExp(introHead('opponent', 'Qf3+', 'past') + String.raw`piles on your pinned knight on d5 — pinned to the king, it can't run, so it needs an answer this move\.`));
  }, 30_000);
  it('7…Ke6: a king says the square it holds first, then the escape', () => {
    expect(walk()[13]).toMatch(new RegExp(MOVE_HEAD + String.raw`adds a second guard to your knight on d5, which their light-squared bishop pins, and gets your king out of the check from their queen\.`));
  }, 30_000);
});

describe('review walk — said when it changes, never as a formula', () => {
  it('the book standing is the Theory button\'s — the walk never says it (David 2026-11-06)', () => {
    const walk = buildReviewSegmentsForTests(inputs(), 'black', 'Sicilian Defense: Najdorf Variation', true, 1400).map((s) => s.narration ?? '').join(' ');
    expect(walk).not.toMatch(/The masters' main move here|The game is on the masters' main line|A less common book move|A rare book move|The last book move|masters' file ends here/);
  }, 30_000);
  it('a pin is said once; the next guard of the same pinned knight says only the guard (Fried Liver)', () => {
    const chess = new Chess();
    const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4'.split(' ');
    const walk = buildReviewSegmentsForTests(line.map((san, i) => {
      chess.move(san);
      return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
    }), 'black', 'Italian Game: Two Knights Defense', true, 1400).map((s) => s.narration ?? '');
    expect(walk.join(' ').match(/which their (?:bishop on c4|light-squared bishop) pins/g)?.length).toBe(1);
    // The guard of the pinned knight, without the pin (the rule says c2).
    expect(walk[15]).toMatch(/Their Nc3 is aimed at your knight(?: on d5)?, and this covers it\./);
    expect(walk[15]).not.toMatch(/Their Nc3 is aimed at[^.]*pins/);
  }, 30_000);
});

describe('review walk — the Fried Liver tape, second pass (lead 2026-10-20)', () => {
  const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4'.split(' ');
  const walk = (): string[] => { const chess = new Chess(); return buildReviewSegmentsForTests(line.map((san, i) => {
    chess.move(san);
    return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
  }), 'black', 'Italian Game: Two Knights Defense', true, 1400).map((s) => s.narration ?? ''); };
  it('2.Nf3 says its attack on e5 — the fact 2…Nc6 answers', () => {
    expect(walk()[2]).toMatch(new RegExp(introHead('opponent', 'Nf3', 'past') + String.raw`develops into the game, [^.]*e5, attacking the pawn there, so it needs an answer this move\.`));
  }, 30_000);
  it('the opening is named as it is identified — the Fried Liver at 6.Nxf7', () => {
    expect(walk()[10]).toMatch(/It's the Fried Liver Attack of the Two Knights Defense\./);
  }, 30_000);
});

describe('review walk — the Fried Liver tape, third pass (lead 2026-10-20)', () => {
  const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4 O-O c6 d4 Qf6 Qe2 b5 Ne4'.split(' ');
  const walk = (): string[] => { const chess = new Chess(); return buildReviewSegmentsForTests(line.map((san, i) => {
    chess.move(san);
    return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
  }), 'black', 'Italian Game: Two Knights Defense', true, 1400).map((s) => s.narration ?? ''); };
  it('a name with nothing to teach is never announced — the Italian is the first name said', () => {
    const w = walk().join(' ');
    expect(w).not.toMatch(/King's Pawn Game|King's Knight Opening/);
    expect(w).toMatch(/Italian Game/);
  }, 30_000);
  it('a hole is a price only when a knight is two moves from it and would hit something there (12.Ne4, a5)', () => {
    expect(walk().join(' ')).not.toMatch(/price of …b5/);
  }, 30_000);
});

describe('review walk — a book move is taught by its reason, never by its standing', () => {
  // A masters file where 1…e5 has a third of the games and …a6 a sliver: the
  // walk says what the move does; how often masters play it is the Theory
  // button's (David 2026-11-06).
  const db = (blackReply: Record<string, number>) => {
    const c = new Chess(); const k = (f: string) => f.split(' ').slice(0, 4).join(' ');
    const start = k(c.fen()); c.move('e4'); const afterE4 = k(c.fen());
    const next: Record<string, unknown[]> = {};
    for (const r of Object.keys(blackReply)) { const d = new Chess(c.fen()); d.move(r); next[k(d.fen())] = [{ san: 'Nc3', games: 500, white: 0, draws: 0, black: 0 }]; }
    return { positions: { [start]: [{ san: 'e4', games: 1000, white: 400, draws: 300, black: 300 }], [afterE4]: Object.entries(blackReply).map(([san, games]) => ({ san, games, white: 0, draws: 0, black: 0 })), ...next } };
  };
  const walk = (reply: string): string => { const c = new Chess(); return buildReviewSegmentsForTests(['e4', reply, 'Nc3'].map((san, i) => { c.move(san); return { ply: i + 1, san, fenAfter: c.fen(), isCoachMove: i === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput; }), 'black', null, true, 1400)[1].narration ?? ''; };
  it('a rare book move says its reason and no standing', () => {
    __setLocalDbForTests(db({ c5: 600, e5: 300, a6: 30 }) as never);
    expect(walk('a6')).toMatch(new RegExp(introHead('student', 'a6', 'past') + String.raw`takes the b5 square away from their bishop\.`));
    expect(walk('a6')).not.toMatch(/rare|less common|main line|sideline|main move|answer with/);
  }, 30_000);
  afterAll(() => { __setLocalDbForTests({ positions: fixture.positions } as never); });
});

describe('review walk — one claim said once (lead 2026-10-20)', () => {
  // Masters counts at the Italian fork and after …Nf6: the branch line (and the
  // Ng5 it invites) is theory, the Theory button's — the walk says neither.
  const k = (sans: string[]): string => { const c = new Chess(); sans.forEach((m) => c.move(m)); return c.fen().split(' ').slice(0, 4).join(' '); };
  const ITALIAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
  beforeAll(() => {
    __setLocalDbForTests({ positions: { ...fixture.positions,
      [k(ITALIAN)]: [{ san: 'Bc5', games: 25481, white: 0, draws: 0, black: 0 }, { san: 'Nf6', games: 21370, white: 0, draws: 0, black: 0 }],
      [k([...ITALIAN, 'Nf6'])]: [{ san: 'd3', games: 15960, white: 0, draws: 0, black: 0 }, { san: 'Ng5', games: 3454, white: 0, draws: 0, black: 0 }],
    } } as never);
  });
  afterAll(() => { __setLocalDbForTests({ positions: fixture.positions } as never); });
  it('4.Ng5 says what it asks — f7 hit twice, guarded once; the road 3…Nf6 chose says what it invites', () => {
    const chess = new Chess();
    const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5'.split(' ');
    const walk = buildReviewSegmentsForTests(line.map((san, i) => {
      chess.move(san);
      return { ply: i + 1, san, fenAfter: chess.fen(), isCoachMove: i % 2 === 0, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput;
    }), 'black', 'Italian Game: Two Knights Defense', true, 1400).map((s) => s.narration ?? '');
    // What 3…Nf6 invites, read off master games, is the walk's (option B).
    expect(walk[5]).toMatch(/It invites Ng5, which joins their bishop on c4 against your pawn on f7/);
    // 4.Ng5 is named and says what it asks of the student.
    expect(walk[6]).toMatch(/Knight Attack of the Italian Game\. Now your pawn on f7 is attacked twice and guarded once, by your king — it needs an answer this move\./);
    expect(walk.join(' ').match(/joins their bishop on c4 against your pawn on f7/g)?.length).toBe(1);
  }, 30_000);
});

describe('review walk — their moves are said by what they ask (lead 2026-10-20, Najdorf Zagreb)', () => {
  const k = (sans: string[]): string => { const c = new Chess(); sans.forEach((m) => c.move(m)); return c.fen().split(' ').slice(0, 4).join(' '); };
  const row = (san: string, games: number): LocalDbMove => ({ san, games, white: 0, draws: 0, black: 0 } as LocalDbMove);
  const LINE = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2'.split(' ');
  const walk = (): string[] => {
    const c = new Chess();
    return buildReviewSegmentsForTests(LINE.map((san, i) => { c.move(san); return { ply: i + 1, san, fenAfter: c.fen(), isCoachMove: i % 2 === 1, classification: 'book', preMoveEval: 0, evaluation: 0, bestMove: null } as unknown as ReviewMoveInput; }), 'white', null, true, 1400).map((s) => s.narration ?? '');
  };
  beforeAll(() => {
    // The masters' file: book through 5.Nc3, where only …g6 is played — so
    // …a6 leaves the book.
    const positions: Record<string, LocalDbMove[]> = {};
    LINE.slice(0, 9).forEach((san, i) => { positions[k(LINE.slice(0, i))] = [row(san, 900 - i * 50)]; });
    positions[k(LINE.slice(0, 9))] = [row('g6', 400)];
    __setLocalDbForTests({ positions } as never);
  });
  afterAll(() => { __setLocalDbForTests({ positions: fixture.positions } as never); });
  it('…Nf6 hitting an unguarded e4 says what it asks, never bare', () => {
    const plies = walk();
    expect(plies[7]).toMatch(/e4, attacking the pawn there, so it needs an answer this move/i);
    expect(plies.join(' ')).not.toMatch(/Attacks your pawn on e4\./);
  }, 60_000);
  it('their departure with nothing to teach is held — no bare "They left the book"', () => {
    expect(walk()[9]).not.toMatch(/They left the book/);
  }, 60_000);
});

// THE NAME FOLLOWS WHAT IS SAID (David 2026-12-05: "Plz keep naming the
// opening"): the bare name steps aside for a story beat that names the opening
// only when that beat is SPOKEN. A beat that is computed but not said (here a
// proven line, whose story beats are held) leaves the name to be said.
describe('review walk — the opening is named whenever its story beat is not said', () => {
  it('control: a spoken story beat that names it is not doubled by the bare name on the same move', () => {
    const segs = buildReviewSegmentsForTests(inputs(), 'black', 'Sicilian Defense: Najdorf Variation', true, 1400);
    for (const s of segs) {
      const t = s.narration ?? '';
      if (/You chose the Najdorf/.test(t)) expect(t).not.toMatch(/It's the Najdorf|This game is the Sicilian Defense: Najdorf|the Najdorf Variation of the Sicilian/);
    }
  }, 30_000);
});
