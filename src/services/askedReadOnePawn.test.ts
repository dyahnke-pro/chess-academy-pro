// ONE PAWN, ONE CLAIM in the asked read (decision baseline 2026-11-08, chat on
// the Closed Sicilian's ending, ply 57): the plan that wins their weak pawn on
// h2 and the positional read's "Their pawn on h2 is isolated — that is a
// long-term target worth playing against" were both said; the plan already
// says the pawn is weak.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computePositionFacts } from './positionFacts';
import { lastMoveIfOpponent, lastMoveIfStudent } from './lastMoveOfLine';
import { analysisOf, replayPlies, type ReplayGame } from '../test/replayGame';

interface FixtureGame extends ReplayGame { id: string; rating: number }

/** The asked read at one ply of the Closed Sicilian fixture. */
async function saidAt(ply: number): Promise<string> {
  const g = (JSON.parse(readFileSync('src/test/fixtures/learn-replay-games.json', 'utf8')) as { games: FixtureGame[] }).games
    .find((x) => x.id.startsWith('sicilianClosed1000')) as FixtureGame;
  const p = replayPlies(g).find((x) => x.ply === ply);
  if (!p) throw new Error(`no ply ${ply}`);
  const sans = g.sans.slice(0, p.ply);
  const lm = lastMoveIfStudent(sans, g.studentSide, p.fenAfter);
  const om = lastMoveIfOpponent(sans, g.studentSide, p.fenAfter);
  const r = await computePositionFacts({ theory: true, namesPlayedMove: true,
    boardComputers: 'composer', posture: 'asked', fen: p.fenAfter,
    moverColor: p.mover === 'w' ? 'b' : 'w', studentColor: g.studentSide === 'white' ? 'w' : 'b',
    analysis: analysisOf(p.after),
    ...(lm ? { lastMove: lm } : {}), ...(om ? { opponentLastMove: om } : {}), history: sans,
  });
  return r.clauses.map((c) => c.text).join(' ');
}

describe('the asked read says a weak pawn once', () => {
  /** 🔴 THE PAIR THE FIRST GUARD LEFT (2026-12-04, ply 55 of the same game).
   *  The guard above is plan-vs-read; this one is READ-vs-READ. At ply 55 the
   *  plan is about d3, so the plan's squares do not cover h2 and the guard
   *  correctly did not fire — but `priorityFirst` had already said "What's the
   *  priority here? ‖ Their pawn on h2 is isolated. No pawn beside it can
   *  defend it.", and the positional read added "Their pawn on h2 is isolated
   *  — that is a long-term target worth playing against" three sentences
   *  later. Subsumption cannot collapse them (different claim families since
   *  B12) and say-once is a memory across turns, not within one.
   *
   *  THE POSITIVE HALF IS LOAD-BEARING: the priority read must still speak. A
   *  guard that silenced the question instead of the thinner note would pass
   *  the count and delete the teaching. */
  it('the priority read keeps it; the structure note stands down (ply 55)', async () => {
    const said = await saidAt(55);
    expect(said).toMatch(/priority here/);
    expect((said.match(/h2 is isolated/g) ?? []).length).toBe(1);
    expect(said).not.toMatch(/Their pawn on h2 is isolated — that is a long-term target/);
  });

  it('the plan that wins it, not the read that it is a target too', async () => {
    const g = (JSON.parse(readFileSync('src/test/fixtures/learn-replay-games.json', 'utf8')) as { games: FixtureGame[] }).games
      .find((x) => x.id.startsWith('sicilianClosed1000')) as FixtureGame;
    const p = replayPlies(g).find((x) => x.ply === 57);
    expect(p).toBeTruthy();
    if (!p) return;
    const sans = g.sans.slice(0, p.ply);
    const lm = lastMoveIfStudent(sans, g.studentSide, p.fenAfter);
    const om = lastMoveIfOpponent(sans, g.studentSide, p.fenAfter);
    const r = await computePositionFacts({ theory: true, namesPlayedMove: true,
      boardComputers: 'composer', posture: 'asked', fen: p.fenAfter,
      moverColor: p.mover === 'w' ? 'b' : 'w', studentColor: g.studentSide === 'white' ? 'w' : 'b',
      analysis: analysisOf(p.after),
      ...(lm ? { lastMove: lm } : {}), ...(om ? { opponentLastMove: om } : {}), history: sans,
    });
    const said = r.clauses.map((c) => c.text).join(' ');
    expect(said).toMatch(/win their weak pawn on h2/);
    expect(said).not.toMatch(/Their pawn on h2 is isolated — that is a long-term target/);
  });
});
