// Mirror build 17, 6si_sctYAS0 #155: …c4 in the Advance French is a club
// sideline (4.4% of 217,329 club games, the fifth choice) that masters rarely
// play (5 of 229 games) — said as "about 1 game in 23", read off the data.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { __setLocalDbForTests } from './masterPlayLookup';

beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))); });
const FEN = 'r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/3B1N2/PPP2PPP/RNBQK2R b KQkq - 3 5';
const run = (san: string) => habitMoments({ fenBefore: FEN, san, history: [], student: 'w', before: [], after: [], every: null, clock: null })
  .filter((x) => x.kind === 'club-practice');

describe('club-practice met-in-practice — a club sideline the masters avoid', () => {
  it('…c4: about 1 game in 23 at club level, 2% of master games', () => {
    const m = run('c4').find((x) => x.kind === 'club-practice' && x.band === 'met-in-practice');
    expect(m).toBeDefined();
    expect(renderHabitMoment(m!, 'c4', 'k')).toBe('c4 comes up in practice: club players (1600–2000) choose it in about 1 game in 23 here, while masters play it in only 2% of theirs. You will meet it, so it pays to know the answer.');
  });
  it('controls: the club main moves (…Qb6 first, …cxd4 second, …Bd7 third) and a rare move (…a6, 1%) are not "met in practice"', () => {
    for (const san of ['Qb6', 'cxd4', 'Bd7', 'a6']) expect(run(san).some((x) => x.kind === 'club-practice' && x.band === 'met-in-practice')).toBe(false);
  });
});
