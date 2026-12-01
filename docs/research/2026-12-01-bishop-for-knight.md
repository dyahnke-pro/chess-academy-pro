# The challenged bishop — when to trade it for a knight, when to retreat

Research for the "challenged bishop" computer. **No computer is built here**, and
no narration is authored. Three things are delivered: a measurement, a sourced
set of named cases (`data/research/bishop-trade-cases.json`), and a benchmark
that says which of a strong teacher's ideas the app already computes and says.

**The question.** When an enemy pawn attacks a bishop, when is taking a knight
right, when is retreating right, and why — per opening and per structure.

---

## 0. What is measured, what is sourced, and what is neither

Read this before using any number below.

| class | what it covers | how to treat it |
|---|---|---|
| **MEASURED** | every choice rate, count, sample size and bucket in §1–§4, and every `calculated`/`said` verdict in §6 | derived by running code over real games or over the app's own computers. Reproducible from the scripts in `scripts/research/`. |
| **SOURCED** | every *reason* — the "why" in §3 and in `reason` in the JSON | the established idea that fits the measured counts, each with `sources[]`. A source explains a rate; it does not prove one. |
| **NEITHER** | the four items in §5.3, and the two probes marked `untested` in §6 | named explicitly as open. Nothing else in this document is in this class. |

Three limits that apply throughout, each of which changed a conclusion:

1. **No engine was run** (the brief forbids it). So nothing here says whether a
   choice is *good* — only what strong players chose. Every "verdict" is a
   frequency verdict.
2. **No move sequence comes from recall.** Each case's `sanPath` was checked
   against `src/data/openings-lichess.json` and carries `dbPathVerified`. Two
   lines I wanted are **not** DB entries and are flagged in §3.
3. **The two full-game corpora are wins-only** (`pro-game-references.json` is
   the student side winning; `model-games.json` is hand-picked). They are used
   for *choice frequency* and never as outcome evidence. Outcomes come only
   from the two populations that carry W/D/L.

### The populations

| population | what it is | challenged-bishop decisions |
|---|---|---|
| `openings-masters-db.json` | 131,895 master positions, per-move game counts | 1,501 positions / 313,386 games |
| `masters-continuations.json` | 23,621 positions from 99,464 TWIC games ≥2500 Elo, with W/D/L | 313 positions / 5,090 games |
| `danya-play-db.json` | club-level positions with W/D/L | 233 positions / 8,544 games |
| `pro-game-references` + `model-games` | 2,851 full PGNs, 251,261 plies | **1,098 independent decisions** |
| lichess masters explorer (live, via the app proxy) | queried per named case | 18 cases |

A "decision" is: the side to move has a bishop an enemy pawn attacks, and that
bishop can capture a knight. 187,358 aggregate positions were scanned;
**2,047** such decisions were found in them, plus 1,098 in the full games.

---

## 1. 🚨 The weighting decides the answer — read this before any table

This is the most important methodological finding, and it reversed two of my own
headline conclusions.

The aggregate populations are keyed by position, and master game counts per
position are wildly unequal: **the Ruy Lopez Morphy position alone carries
115,755 of the 313,386 games** — 37% of the entire sample is one tabiya, where
masters retreat 91.2% of the time. So:

| bucket | games-weighted take% | position-weighted take% |
|---|---|---|
| doubling is **FORCED** | **27.7%** | **67.1%** |
| doubling is avoidable | 38.1% | 35.5% |
| centre locked | 66.5% | 46.3% |
| centre open | 47.7% | 42.5% |
| centre semi-blocked | 20.6% | 38.9% |

Games-weighted says *masters take less often when the doubling is forced* —
backwards from every book. Position-weighted says *forced doubling roughly
doubles the trade rate* — exactly what the books say. The games-weighted reading
was one famous position wearing a statistical costume.

Position-weighting has the opposite bias (a 1-game position shouts as loudly as
a 115,755-game one), so every table below uses a **floor of 20 games per
position**, which keeps 98.6% of the games (309,006 of 313,386) while dropping
1,086 noise positions. Sensitivity: at floors of 0 / 20 / 50 the overall
position-weighted take rate is 46.2% / 41.4% / 39.0%. Both weightings are
printed in `2026-12-01-bishop-measured-tables-min20.txt`.

**For the computer: never read a rule off games-weighted opening statistics
alone.** It will learn the Ruy and call it a law.

---

## 2. The measured rule, per bucket

Overall, across 415 positions / 309,006 games (masters, floor 20):
**take 32.6% games-weighted, 41.4% position-weighted; retreat 64.7% / 54.0%.**
Retreating is the default.

### 2.1 The one rule all three instruments agree on

| bucket | masters, games-wt | masters, position-wt | independent full games |
|---|---|---|---|
| no safe square **and** doubling forced | **83.9%** take (n=24,873 games / 22 posns) | **77.0%** take | **74.3%** take (n=35) |
| a safe square exists, doubling forced | 16.0% (n=129,576 / 42) | 66.0% | 22.1% (n=163) |
| no safe square, doubling avoidable | 19.1% (n=22,040 / 80) | 28.5% | 26.9% (n=119) |

**The rule: take when the doubling is forced AND no retreat square is safe from
another pawn — three independent instruments put it at 74–84%.** Either half
alone does not carry it: forced doubling with a safe square available, and a
harried bishop without forced doubling, both sit at 16–29%.

"No safe square" = every legal retreat is attacked by an enemy pawn now, or
reachable by one in a single pawn move. "Forced" = after BxN a pawn recapture
doubles them and **no non-pawn recapture exists**.

### 2.2 Forced versus avoidable doubling — the read the sources turn on

| doubling | posns | games | games-wt take% | position-wt take% |
|---|---|---|---|---|
| FORCED (only a pawn can take back) | 85 | 157,616 | 27.7 | **67.1** |
| avoidable (a piece can take back) | 279 | 134,608 | 38.1 | 35.5 |
| none | 51 | 16,782 | 34.7 | 30.8 |

This distinction is board-computable and the sources independently single it out:
the Trompowsky's 2...e6 and the Neo-Indian "avoid doubled pawns since the queen
can recapture". My read agrees with the sources case by case — Ruy ...a6 Bxc6 and
Nimzo a3 Bxc3+ are FORCED (`recaptureTypes: ["p"]`); French/Trompowsky/QGD Bg5xf6
are AVOIDABLE (`["q","p"]`).

### 2.3 Centre lock

| centre | posns | games | games-wt | position-wt | independent games |
|---|---|---|---|---|---|
| locked (≥2 blocked central pairs) | 26 | 31,476 | 66.5 | 46.3 | **54.5** (n=55) |
| open (0) | 230 | 83,687 | 47.7 | 42.5 | 36.4 (n=535) |
| semi (1) | 159 | 193,843 | 20.6 | 38.9 | 30.9 (n=508) |

The book rule (locked favours the knight, so trade for it) survives, but **much
weaker than the games-weighted gradient suggests**: 46.3% vs 42.5% vs 38.9%
position-weighted is a 7-point trend, not the 46-point gradient games-weighting
shows. The independent game sample is the strongest support (54.5% locked vs
30.9% semi).

### 2.4 The knight that guards a castled king

| | posns | games | games-wt take% | position-wt | hold% |
|---|---|---|---|---|---|
| knight guards its own castled king | 81 | 22,738 | **16.1** | 21.0 | 9.0–14.5 |
| it does not | 334 | 286,268 | 33.9 | 46.3 | 1.1–3.0 |

Both weightings agree: the trade rate roughly **halves** when the knight is a
king-zone defender, and `hold` rises sharply. This is the opposite of the
club-level instinct to grab that knight (§4).

### 2.5 The bad-bishop band — backwards from the book

| own fixed pawns on the bishop's colour | posns | games | games-wt | position-wt |
|---|---|---|---|---|
| free (0–1) | 365 | 261,670 | 32.2 | 42.7 |
| mid (2) | 50 | 47,336 | 34.7 | **32.0** |

The books say a bishop hemmed by its own fixed pawns is the one to trade. Across
positions masters trade it **less** (32.0% vs 42.7%). The independent game sample
agrees (29.2% at `mid` vs 35.2% at `free`, n=106/980). Small sample, and the band
is coarse — but it does not support the book direction. See §5.1.

### 2.6 The bishop pair cannot be measured this way

In 1,496 of 1,501 positions the side whose bishop is challenged still holds both
bishops. There is no variance, so "does trading break my pair" is unmeasurable
in the opening. The 5 positions without the pair are not a sample.

### 2.7 Masters do not pre-empt the challenge

Control family: a bishop a pawn *could* attack next move but has not yet.
**3,354 positions / 1,609,063 games: trade 7.8%, retreat 0.7%, play something
else 91.4%** (position-weighted 7.0 / 1.6 / 91.3). Masters wait to be asked.

**For the computer: say nothing until the pawn actually arrives.**

---

## 3. Per-opening findings

Full rows, with counts, structure buckets, verdicts and sources, are in
`data/research/bishop-trade-cases.json` (18 cases). Highlights:

| case | ECO | measured (masters explorer) | verdict |
|---|---|---|---|
| Ruy, 3...a6 | C70 | **Ba4 91.2%**, Bxc6 8.7% of 123,591 | retreat to a4 |
| Berlin, 3...Nf6 | C65 | Bxc6 **0.4%** of 35,191 | hold, castle |
| Berlin, after 4.O-O Nxe4 5.d4 Nd6 | C67 | Bxc6 **83.6%** of 11,401 | take |
| Rossolimo, 3...g6 | B31 | Bxc6 41.7%, O-O 54.3% of 20,042 | either, lean hold |
| Rossolimo, 3...e6 | — | Bxc6 29.6% of 9,946 | hold |
| Nimzo Sämisch, 4.a3 | E24 | **Bxc3+ 100.0%** of 1,971 | take |
| Nimzo Classical, 4.Qc2 O-O 5.a3 | E32 | **Bxc3+ 99.9%** of 11,075 | take |
| French Classical, 4.Bg5 h6 | C11 | Bxf6 **99.3%** of 141 | take |
| Trompowsky, 2...e6 3.e4 h6 | A45 | Bxf6 **100%** of 2,730 | take |
| KID Gligorić, Bg5 met by f6 | — | **100% retreat**; Bh4 72.0%, Bc1 27.3% of 2,554 | retreat to h4 |
| Closed Sicilian / KID Mar del Plata | B26 / — | no bishop challenged | locked-centre controls |

**The pattern cut is the strongest single predictor in the whole dataset** — more
than any structural bucket:

| pattern | masters posns | games-wt take% | position-wt | independent games |
|---|---|---|---|---|
| **Bb4xc3** | 97 | 75.0 | 65.9 | 58.5 (n=183) |
| Bb4xd2 | 10 | 60.2 | 61.2 | 38.7 (n=31) |
| Bg4xf3 | 91 | 47.3 | 46.6 | 47.2 (n=212) |
| Bg5xf6 | 172 | 26.3 | 23.9 | 25.6 (n=262) |
| Bb5xc6 | 27 | 9.6 | **51.4** | 19.2 (n=203) |
| Bb5xd7 | 11 | 27.8 | 29.1 | 13.3 (n=30) |

Where both weightings and the game sample agree, the rule is trustworthy: a
bishop on **b4** takes (58–75%); a bishop on **g5 or b5** retreats (73–77%
retreat); **g4** is a coin flip. `Bb5xc6` is the one pattern where the weightings
diverge — see §5.2.

### Two lines are not in the Lichess DB

Per G3, flagged rather than invented:

- `e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6` — the Exchange after the recapture is not an
  entry. Named Exchange entries start one move later (C68/C69); the case uses the
  position and says so.
- The Alapin line the benchmark's I1 comes from (`e4 c5 c3 Nf6 e5 Nd5 d4 cxd4
  cxd4 d6 Nf3 Nc6 Bc4`) is **not** a DB entry. The same Bc4-hits-Nd5 geometry is
  anchored at `e4 c5 c3 Nf6 e5 Nd5 Nf3 Nc6 Bc4` (B22, Stoltz Attack), which is.

---

## 4. Masters versus club

The club population (233 positions / 8,544 games) agrees on the main rule —
forced doubling raises the trade rate (position-weighted 61.3% vs 42.4%) — but
diverges in two places:

| bucket | club take% (games-wt / posn-wt) | masters take% (games-wt / posn-wt) |
|---|---|---|
| knight guards a castled king | **56.1 / 47.4** (n=328 / 10 posns) | 16.1 / 21.0 (n=22,738 / 81) |
| own fixed pawns on the bishop's colour = 2 | **56.3 / 44.9** (n=513 / 12) | 34.7 / 32.0 (n=47,336 / 50) |

Club players take the knight guarding a castled king at roughly **three times**
the master rate. The club samples are small (10 and 12 positions) — treat as a
signal to re-measure, not as a settled number. If it holds, it is exactly the
kind of hole the student model should carry.

---

## 5. 🔴 Where the data disagrees with the received wisdom

The most valuable section. Each item is a measured disagreement, stated with its
sample size and its confound.

### 5.1 "Trade off your bad bishop" — not supported

The books are explicit (`concept:end-bishop-vs-knight`: a bishop hemmed by its
own pawns is "a tall pawn"). Measured, masters trade the challenged bishop
**less** when their own pawns are fixed on its colour: 32.0% vs 42.7%
position-weighted (50 vs 365 positions), and the independent game sample agrees
(29.2% vs 35.2%). *Confound:* my band is coarse (2 fixed pawns = "mid") and the
decision happens early, when few pawns are fixed at all. But the direction is
wrong in two independent instruments.

### 5.2 "In the Ruy you retreat" is a fact about one position, not the geometry

Bb5xc6 games-weighted: take 9.6%. Position-weighted across the 27 distinct
Bb5xc6 positions: take **51.4%**. The 91.2%-retreat figure is the Morphy tabiya;
the b5/c6 geometry as such is a coin flip. A computer taught "Bb5 retreats"
from opening statistics will be wrong half the time off the main line.

### 5.3 Frequency and outcome do not line up — and nothing supports "take"

Score for the side whose bishop is challenged (the only two populations with
W/D/L):

| bucket | choice | games | score% |
|---|---|---|---|
| masters, centre semi | take | 757 | 44.6 |
| masters, centre semi | retreat | 2,019 | **52.4** |
| masters, no safe square | take | 414 | 45.3 |
| masters, no safe square | retreat | 1,245 | **52.3** |
| masters, doubling avoidable | take | 1,049 | 48.0 |
| masters, doubling avoidable | retreat | 2,435 | **53.0** |
| club, no doubling | take | 391 | 45.1 |
| club, no doubling | retreat | 933 | **58.4** |

**There is no bucket in either population where taking outscores retreating.**
Retreating leads by 1–13 points everywhere, including the harried/forced bucket
where §2.1's rule says take 74–84% of the time.

🚨 **This is selection, not causation, and must not be read as "taking is a
mistake".** The choice was not randomly assigned: players take in positions that
are already sharper or already worse. A 45.3-vs-52.3 gap says the positions
where someone took were worse positions. **The honest conclusion is narrower and
still useful: the game record gives the computer no outcome warrant for ever
saying "take here is better".** It can say what strong players choose. It cannot
say taking wins, and it must not imply it.

### 5.4 Doubling the pawns is not why the Nimzo bishop comes off

In the Nimzo Classical (4.Qc2 O-O 5.a3) the queen recaptures and **nothing is
doubled** — `recaptureTypes: ["p","q"]`, `doublingForced: false` — and masters
still take on c3 in **99.9% of 11,075 games**. The Trompowsky is the same shape:
the queen can recapture, nothing is doubled, Bxf6 is played in **100% of 2,730
games**. So the structural reason is absent in two of the most one-sided "take"
cases in the dataset.

What they share is that the bishop has nowhere worth going. In the Sämisch its
only pawn-safe squares are **e7 and f8** — safe and worthless. Which means:

### 5.5 "A safe retreat square exists" is the wrong board read

`retreatBand: clean` (some square no pawn can hit) is satisfied in both the Ruy
(where masters retreat 91%) and the Nimzo Sämisch (where they take 100%). It
cannot separate them. Adding mobility helps but does not fix it: the
`active-safe` / `safe-but-passive` split disagrees between weightings in the
Ruy-dominated bucket (16.0% vs 66.0%).

**The read the computer actually needs is "is there a square where the bishop
still does a job", and I could not build it from the board alone.** Mobility
(squares attacked) says e7 and f8 are comparable to b4. What makes b4 valuable
is the pin on c3 and the pressure on e4 — relations, not square counts.

---

## 6. 🎯 The benchmark — do we calculate it, do we say it

Reference material: one 2100-level speedrun transcript (Najdorf repertoire, with
a long Smith-Morra / Alapin passage on the bishop's square), held locally and
gitignored. **Reference only — nothing from it is quoted and nothing is stored
as narration.** It is used to source *which ideas a strong teacher states*, then
each idea is checked against the app by running the app's own computers on the
real board.

### 6.1 Transcript parsing — what could not be read

7,465 raw cues → **2,528** after collapsing the rolling auto-caption repetition.
The text is auto-translated from Russian, so it was normalised before anything
was scored: `elephant→bishop` (17 cues), `horse→knight` (24), `eats/ate/eating→
takes/took/taking` (60), plus `tower→rook` and `officer→bishop` (0 each).
**After normalisation 0 cues still contain an untranslated piece name.**

Could not be parsed, stated plainly:
- **1 cue** states a move as prose with no squares ("pawn takes pawn"), which
  cannot be resolved to a move. It is excluded.
- Moves arrive as prose throughout ("the C4 bishop", "knight beats D2", "queen
  take g5"), so **no position can be reconstructed from the captions
  mechanically**. Every position below was placed by hand from the named moves
  and then verified against the DB; where the moves are insufficient, the row
  says so and the probe is marked `untested`.
- 20 candidate passages matched the topic filters (a piece challenged by a pawn,
  a bishop-for-knight trade, a square chosen for a coming pawn). Of those, **8
  state a reusable idea**; the rest use "retreat" in a purely tactical sense
  (a queen retreating in a combination) and are out of scope.

### 6.2 The table

Raw computer output for every row: `2026-12-01-bishop-benchmark-computer-output.txt`.

| # | the idea | position | calc? | said? | if no, the exact reason |
|---|---|---|---|---|---|
| I1 | A bishop's square is chosen by whether it will **attack an enemy piece after the coming pawn exchange** (c4 hits the knight on d5, d3 does not, so d3 hands back a tempo) | Alapin, `e4 c5 c3 Nf6 e5 Nd5 Nf3 Nc6` (B22-anchored) | **NO** | NO | **A computer exists and gives a different answer.** `squareChoice` (`src/services/weighedMoves.ts:1524`) knows 4 faults — hangs, a pawn kicks it, it shuts in own piece, engine-refuted. "It does not attack their knight" is not among them. On the real board it returns **null for Bd3** and, for Bc4, *"On d3 it would block their d-pawn"* — true, but not the idea. The raw fact (Bc4 attacks d5) is one `attackers()` call away and no computer turns it into a tempo reason. |
| I1b | …and the student who plays the **worse** square should hear why | same | NO | NO | **Computed and by-design dropped.** `squareChoice` returns null when the alternative has no fault, so playing Bd3 is silent while playing Bc4 explains why d3 was worse. The asymmetry is in the function's own contract ("Null when no other square has a fault"). |
| I2 | **A pawn kick can be welcomed**: the kicking pawn gives up a square permanently, the bishop just steps back | KID Gligorić, `…Be3 Ng4 Bg5` then `f6` | **YES, in three pieces** | YES, but it says the **opposite** | **A computer exists and gives the wrong answer here.** All three halves fire: `trappedPiece.pawnHit` (`src/services/trappedPiece.ts:85`) → `{square:'g5', type:'b', trapped:false}`; `positionReadingService.campHoles` → `["e6","h6"]`; `inaccessibleHole` (`src/services/inaccessibleHole.ts:97`, registered at `boardComputers.ts:7418`, spoken via `moveThoughtFacts.ts:724` and `reviewFullData.ts:1464`) → *"Their pawn move leaves a weak square on e6 in their camp, but your nearest knight or bishop is five moves away, **so it does not matter**."* Its `INACCESSIBLE_MOVES = 4` bar dismisses exactly the weakness the idea is about, and **nothing joins the kick to the hole it left**. |
| I3 | The pawn advance that challenges is itself **weakening** | same as I2 | YES | partly | Same computers, same bar. `findWeakSquares` and `campHoles` name e6/h6; `holeTargets` returns `[]`, so it is never promoted to a square to aim at. |
| I4 | A bishop left with **no square that does anything**, and the pawn move that shuts it out | not placeable from the captions | — | — | **untested.** Probed on the locked KID Mar del Plata (E97-anchored): `findFrozenPieces` → `[]` both sides, `trappedAt` → null. The probe board does not instantiate the idea, so this is *not* evidence of absence. |
| I5 | A pawn whose job is to **restrain the enemy knights** ("keep the pawn on c3 to limit the knights") | Alapin, as I1 | **NO** | NO | **No computer exists.** `noPawnCanChallenge` answers the inverse (can a pawn cover this square); `isOutpost` is about occupying; `pawnKickNext` (`src/services/pawnKickNext.ts:46`) → null here. Nothing reads "my pawn on c3 denies d4 and b4 to their knights". |
| I6 | A knight **pawn-supported on an outpost** after an exchange | partly placeable | — | — | **untested.** `isOutpost(d5,'b',·)` → false on my probe board, which is correct there (White's c-pawn still challenges d5). The probe does not instantiate the idea. |
| I7 | The two measured decisions themselves: **Ruy ...a6 → retreat; Nimzo a3 → take** | C70 / E24 | **NO** | NO | **A computer exists and cannot tell them apart.** `squareChoice` returns null for both captures by contract (`played.captured` → null). `minorMatchupOn` → **null in all three** probes: its `shape()` gate (`src/services/minorMatchup.ts:61`) demands exactly one knight and **zero** bishops on one side versus one bishop and zero knights on the other, so the app's only locked-centre knight-vs-bishop computer **can never fire at the moment this decision is made**, when both sides still have both minors. |
| I8 | **The decision itself** — should this bishop come off for that knight, judged before the move | C70 / E24 / C11 | **NO** | NO | **Measured, and the sharpest result.** `readTrade` (`src/services/tradeQuality.ts:189`) with no engine price returns **null** for all three — the trade judge requires a cpLoss. Given a price, it hands the **identical sentence** to the two most opposite decisions in the dataset: Ruy Bxc6 *and* Nimzo Bxc3+ both → *"cuts both ways: taking back doubles their pawns, but it hands them the bishop pair"*, same `call: 'mixed'`, same key `trade:mixed:doubles:pair-handed` — for a move masters decline 91.2% of 123,591 games and one they play 100% of 1,971. French Bxf6 → **null** (99.3% played). `tradeJudgement` (`src/services/tradeJudgement.ts:32`) delegates to it and repeats the verdict; `exchangeIdeas` → `[]`. |

### 6.3 The count, and the build order

Of the **6 ideas that could be placed on a real board** (I4 and I6 are untested):

- **calculated: 2 of 6** — and both only in pieces (I2, I3), never as the idea.
- **said: 0 of 6.** The one that reaches speech (I2) says the opposite.

Grouped by cause, biggest first — this is the build order:

1. **No computer joins facts that exist separately (3 of 6: I1, I2, I3).**
   The board facts are all there — a pawn hits this bishop (`pawnHit`), this
   pawn move left that hole (`inaccessibleHole`, `campHoles`), this square
   attacks that piece (`attackers`). What is missing is the computer that reads
   them *together, from the challenged side's seat*. **This is the cheapest and
   largest win, and it is what the "challenged bishop" computer should be.**
2. **A gate dismisses the very thing the idea is about (1 of 6: I2).**
   `inaccessibleHole`'s 4-move accessibility bar turns the weakness into "so it
   does not matter". The gate is defensible for *planting a piece* and wrong for
   *what the kick cost*. Two questions, one bar.
3. **A computer's shape gate excludes the moment of decision (1 of 6: I7).**
   `minorMatchup` encodes the locked-centre rule and can only fire once one side
   has a lone knight and the other a lone bishop. The decision happens with all
   four minors on.
4. **The verdict requires an engine and then cannot distinguish (1 of 6: I8).**
   `readTrade` is null without a price and gives one sentence to opposite cases.
5. **No computer exists (1 of 6: I5).**

A dual-use note, per the capability-parity rule: `pawnHit` is written from the
**kicker's** seat ("d6 kicks their knight off e7, gaining time"). The whole of
this research is the **kicked** seat, and that direction has no computer at all.

---

## 7. What the computer will not be able to decide from the board alone

Named honestly so nobody builds toward them and then tunes a bar to fake them.

1. **Whether a safe square is a *good* square (§5.5).** Mobility says the
   Sämisch bishop's e7 and f8 are fine; what makes b4 worth keeping is the pin
   on c3 and the pressure on e4. Relations, not square counts. This is the
   single biggest gap, and it is the one that separates the Ruy from the Nimzo.
2. **Concrete, tactical reasons that override structure.** The clearest measured
   case: the same bishop and knight, same forced doubling, go from Bxc6 **0.4%**
   in the Berlin to **83.6%** four plies later in the l'Hermet — because there
   the trade recovers the e-pawn with tempo. No structural read will ever see
   that; it needs the engine.
3. **Which bishop the opponent has committed to.** Rossolimo Bxc6 is 41.7%
   against ...g6 and 29.6% against ...e6. Every bucket I compute reads those two
   boards identically.
4. **Whether taking is *better*.** Out of reach by construction: no engine was
   run, and §5.3 shows the game record cannot supply it either, because the
   choice is not randomly assigned.
5. **The bishop pair as a cost (§2.6).** Unmeasurable at this stage of the game —
   the pair is intact in 1,496 of 1,501 positions.

---

## 8. Reproducing this

```bash
node scripts/research/walk-aggregates.mjs  out.json      # POP=club to scope
node scripts/research/walk-games.mjs       games.json
node scripts/research/enrich-mobility.mjs  <file>         # adds the mobility reads
MIN_POS_GAMES=20 node scripts/research/analyse.mjs aggregates.json games.json
node scripts/research/query-cases.mjs      cases.json     # live explorer
node scripts/research/build-cases-json.mjs                # the deliverable
npx tsx scripts/research/benchmark-run.ts                 # §6, runs the app's computers
node scripts/research/extract-benchmark.mjs <vtt> out.json
```

Two bugs this research hit, both worth knowing because both reported success
while measuring nothing:

- **The club DB was silently skipped.** `danya-play-db.json` stores
  `{total, moves:[…]}` per FEN while the two master DBs store a bare array; an
  `Array.isArray` guard dropped all 31,842 club positions and the run still
  printed a clean summary. The walker now normalises both shapes and warns on an
  unrecognised one (`skippedShape`).
- **`campHoles(fen, owner, user)` takes three arguments.** Called with two it
  returned `[]`, which reads exactly like "the app does not compute this". It
  does. Any benchmark verdict of "we do not calculate it" must come from a call
  made with the right signature — I nearly filed a false negative on I2.
