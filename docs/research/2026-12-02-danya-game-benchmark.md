# Benchmark — one of his games, Learn and Review (2026-12-02)

Per CLAUDE.md § A BENCHMARK ASKS TWO QUESTIONS. Source: his speedrun video
(transcript `bFLEuc7G7YA`, 2,528 cues, 858 sentences; reference only, never
quoted). Extraction done by hand, not by an agent.

## The game, rebuilt and chess.js-validated

34 plies, every move legal from the prior position, first try except one
reading error the validator caught (the bishop takes with check on move 15,
not the knight):

```
1.e4 c5 2.d4 cxd4 3.c3 Nf6 4.e5 Nd5 5.cxd4 d6 6.Nf3 Nc6 7.Bd3 Bg4
8.Qb3 Bxf3 9.gxf3 e6 10.Be3 dxe5 11.Qxb7 Bb4+ 12.Bd2 O-O 13.Rg1 Nxd4
14.Be4 Rb8 15.Qxa7 Bxd2+ 16.Nxd2 Rxb2 17.Rc1 Nc3  — White resigns
```

Smith-Morra declined into the Alapin; he is Black. Artifacts:
`audit-reports/bench/danya-bFLEuc7G7YA-{game.json,ideas.tsv,notes.json,bench.log}`.

## The ideas

**133 teaching ideas on this game's 25 commented plies** (`ideas.tsv`, one row
each, with the sentence numbers). Roughly 200 more sit in the post-game theory
half (S312–858) on *other* positions — the Qxd4 variation, the Maroczy bind,
the b5/a5/Ba6 sequence and its Scotch parallel, a 2012 game of his own, the
dxe5 Be6 line, the side options. Total in the video: 330+.

For scale: a previous agent-run extraction placed **6**. That is why the
extraction is done by hand.

## Measured, on the app's own computers and composers

Engine reads cached for all 25 positions, then the repo's own bench harness
(`danyaBench.measure.test.ts`, pointed at these notes) scored BUILT vs SAID
per idea kind.

| | any idea | his lead idea |
|---|---|---|
| **BUILT** (some computer produces it) | **86%** | 73% |
| lesson composer says | 86% | 64% |
| Review says | 68% | 45% |
| Review inventory | 64% | 32% |
| chat reason | 27% | 0% |

## Where it fails, grouped — this is the build order

**1. Computed and nothing says it (WIRING, the biggest bucket).** From the
reach table, facts built on these boards that reach a surface and are never
spoken, or reach nothing at all:

| computer | built on | reached / said |
|---|---|---|
| `boardStructure#describeStructure` | 25 of 25 | review 25 / **0** |
| `reviewPositionalAssessment#assessPositionalEdge` | 23 | review 23 / **0** |
| `deliberation#moveWhy` | 22 | **0 / 0** on every surface |
| `planRace#detectPlanRace` | 14 | review 14 / **0** |
| `threeFacts#theirTarget` | 13 | lesson 2 / **0** |
| `boardDelta` | 11 | review 11 / **0** |
| `deliberation#bestMoveReason` | 10 | **0 / 0** |
| `moveFundamentals#principleLine` | 8 | review 8 / **0** |

**2. No computer at all (BUILD), ~15 ideas.** `mate` — 4 ideas, **0% built**
(Bb5 and mate, the two-knight mating net, mate on g2, the linear mate after
f5). `structure` — 3 ideas, 0% (the wrecked pawn structure, the compact
kingside). Then one each at 0%: pin, skewer, break, trade, prevent,
king-safety, activity, endgame.

**3. Built, then the composer drops it.** `habit` — 6 ideas, 33% built,
**lesson says 0%**, review 17% (check the castling question first; general
factors never justify a move; don't play for the brilliancy; look for material
and not only mate; don't move the f-pawn; build the candidate list first).
`alternative` — 6 refuted tries, 33% built, **review says 0%**.

**4. The lines are the biggest category and the thinnest in Review.** 15
concrete lines: 80% built, lesson 60%, **Review 20%**.

## The sharpest finding — Learn would be nearly silent on this whole game

I graded all 14 of his moves against the engine reads. Every one costs
**0–16 cp**. Not one reaches Learn's error bar (a pawn at his rating), and the
near-best alternatives mean few are `only-move`/`clear-best` decisions either.

So by its own rule — speak on an error or a right move at a real decision,
quiet otherwise — **Learn says almost nothing across a game carrying 133
teaching ideas, because the student played well.** The 86% above is the
composer's build; it is not what a student hears while playing.

That is correct per § LEARN SPEAKS ON A MOMENT, and it is a behaviour question
for David, not a defect to fix quietly: it is the same gap as "the heart thinks
out loud *forward*, Learn only speaks *backward*". Review is where these ideas
can land today, and Review says 68% / 45%.

## Owed

- The live-surface walk. These numbers are the **composer** level (the bench's
  `lesson` / `review` columns). Driving `/coach/teach` and `/coach/review` by
  hand on this game, on David's record, is still owed, and it is what will
  confirm the Learn-silence number above end to end.
- The ~200 post-game theory ideas are catalogued only by section, not row by
  row; they sit on other positions and need their own reads.
