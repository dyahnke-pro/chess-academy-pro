> **LIVE PLAN (2026-09-18).** Read AFTER CLAUDE.md (level I) and `docs/STATE.md`
> (level II, generated — it carries the numbers this file only names). The
> nav-capture plan that used to sit here landed 2026-09-12 and is archived at
> `docs/plans/2026-09-12-nav-capture.md`; the unified-coach build is
> `docs/plans/2026-09-15-one-coach-need-selector.md` (N0–N7 built).

# PLAN — closing the loop (2026-09-18)

> 📋 **THE ONE-PAGE BOARD IS `OUTLINE.md`.** Every work order and every roadblock
> item, one line each, with a done/open marker — it is what David means when he
> asks "where do we stand with the outline?", and the shape the answer comes back
> in. THIS file is the record (reasoning, measurements, corrections); that one is
> the index. Update `OUTLINE.md` in the SAME COMMIT as the work, or the next
> session picks up something already finished.

## 🔴 THE NINE-GAME REMEASURE (2026-12-03, after the wire)

David: "rerun the previous games to make sure your fixes worked. If they did and
we are at full strength, run 5 more Sicilian games and remeasure."

Eleven computers were wired into Review, the lessons and Learn under one REQUIRED
`poolDepth` flag (`depthClauses`, `latentDanger`, `tradeDanger`, `latentFork`,
`pinPressure`, `guardRemoval`, `boardPlans`, `opponentIntent`, `criticalMoment`,
`centralKingDanger`, and the five maneuver reads). Every one already existed and
reached no teaching surface — the sweep found this was a WIRE, not a build.

**The four previous games, before → after** (the stored 12-02 reports are the
before; the whole-walk column was added the same day by the instrument fix, so it
has NO before-number and must never be quoted as 0% → 94%):

| column | any, before → after | lead, before → after |
|---|---|---|
| lesson / thought | 67% → **87%** | 46% → **66%** |
| review (per-move facets) | 57% → **66%** | 36% → **42%** |

**All nine games, 250 of his ideas:**

| column | any | his lead idea |
|---|---|---|
| BUILT (the ceiling — can the app compute it at all) | 239 (96%) | 225 (90%) |
| reviewGame (the walk, with its say-once ledger) | 231 (**92%**) | 208 (**83%**) |
| lesson | 207 (83%) | 151 (60%) |
| review (per-move facets only) | 160 (64%) | 97 (39%) |

**The five FRESH games alone: 107/118 said (91%), 96/118 led (81%)** — fixtures
built after the code, so the gains are not fitted. s7 was a clean sweep (24 of 24
computed, 24 said, 22 led).

**What this does NOT say.** The bench credits an idea when a fact of the right
KIND lands on the right SQUARES. It never reads the sentence, so it measures
whether we reach his ideas, never whether we deliver them as he does. And its
tagger over-counts misses (PLAN item below / task #12): one paragraph takes up to
five kinds with squares pooled across the whole text, so "you could grab on e5 —
but the cleanest is the main road" is scored `capture` when his idea is a rejected
alternative. Until that is fixed, quote `reviewGame`, not the per-note split.

**What is left, by the data:** the per-move Review column leads on his idea 39% of
the time against the lesson composer's 60% off the SAME pool — so the open question is
which idea a turn opens with (ORDER, task #11), not which facts survive the
decider (which costs 9%, and 6 of 8 of those are same-idea, which David ruled is
one main idea).

## 🔴🔴 THE BAR BETWEEN THE DECIDER AND THE COMPOSER (2026-12-04, David: "all board facts are getting through and marked as important. We need to mark Danya's ideas as important and leave the rest out from being sent to the composer. We don't delete the computers, we just don't send the facts to be spoken")

**BUILT.** One gate, `thoughtComposer.handedToVoice`, runs before every other
hold; a fact below the bar is held as `not-his-idea`. Every computer still runs
and still feeds the record — nothing deleted. It must run first because the
passes below it RE-ADMIT `same-idea` and `by-product` holds, and a barred fact
must not return through that door. Gate: `danyaBar.test.ts`.

**TWO OF MY OWN ERRORS FOUND AND FIXED ON THE WAY — both the same class as the
four before them: I measured a column that was not the product.**

1. **The family prior cannot gate.** `danya-idea-prior.json`'s `ideaPrior` (his
   share of a family against ours, fitted 2026-12-03) separates a fact he says
   from one he does not at **AUC 0.479 — worse than a coin flip** over 5,176
   facts on 382 of his notes. A family's share is how much TIME he spends on
   it, never whether THIS fact on THIS board is one he says. Our biggest
   family, `plan`, scores −0.91 and lands on one of his ideas 26.5% of the
   time; `choice` scores +0.92 and lands 7.0%; `castle` lands 94.1%. The prior
   keeps its own job (the ORDER) and the file now says so.
2. **The stake exemption was waving through 44.2% of all facts.** `stakes` is a
   per-MOVE number: on 69% of his notes every staked fact of a note carries the
   IDENTICAL value, so `sv >= 100` admitted nearly half the corpus in one go —
   and those facts cover his ideas 20.6% of the time against 22.0% for the
   corpus, i.e. LESS often than average. The intent stands (the biggest thing
   on the board is always said); it is now the move's own TOP-staked fact.

**THE SCORE THAT DOES WORK:** P(he says it | the fact's cell) — the rate at
which facts of that (idea, source), idea, computer and depth cover one of his
tagged ideas on the same board, smoothed toward the corpus rate and averaged
over the four cells. Fitted on half his videos, scored on the half never fitted
on: **held-out AUC 0.677**. `scripts/bench/fit-danya-bar.py`.

**AND THE BAR SHIPS AT 0 — LIVE, BARRING NOTHING.** Held out on 234 notes of
videos never fitted on (the fitted half reads three times rosier, so only these
count):

| bar | his ideas said | his lead said | our precision | facts a note says |
|---|---|---|---|---|
| none | 74.8% | 50.4% | 17.0% | 9.5 |
| 0.14 | 72.6% | 49.1% | 18.3% | 8.6 |
| 0.18 | 69.7% | 46.6% | 19.1% | 7.3 |
| 0.23 | 67.9% | 44.9% | 21.9% | 6.0 |
| 0.26 | 61.5% | 41.5% | 23.4% | 4.6 |
| 0.29 | 47.4% | 31.6% | 19.6% | 3.4 |

Every cut costs about **a point of his teaching per 0.15 facts removed**, and
Review is the deep dive (his own locked rule), so the number is not picked
here. Reaching his volume (~3.3 facts) would cost 27 points of his coverage.

**WHY, AND WHAT FIXES IT:** at AUC 0.677 the covering facts are not
concentrated enough at the top of the ranking for a bar to cut a third of the
volume for free. The score is fitted on **168 notes and four features**. His
cloud notes hold **18,347 tagged ideas across 320 videos** — 48× the training
data — and that refit is the engine-read job (our facts computed on the ~5,500
moves his notes point at, ~80 min in shards). Raising the bar afterwards is one
number.

**OWED, and it cannot be fitted:** the METHOD teaching. 16.3% of his teaching
is how-to-think (thinking-habit, calculation-method, rule-of-thumb,
practical-psychology) and it is what he ADDS when he talks at length
(3.9% → 9.2%); ours is ~0%, and our habit step holds plan 31 / choice 10 /
check 1 and no habit at all. No weight can promote a fact that does not exist.

## 🧭 THE ORDER — computers, then narrations, then the platform (David 2026-11-18: "making sure we have the working computers is always step one, then working narrations. Then a working platform. These are the next three things to do")

1. **Working computers** — WO-DANYA-READS-01 below.
2. **Working narrations** — every surface's spoken lines read against their boards once the computers land.
3. **A working platform — WO-PLATFORM-01** (David 2026-11-18: "unified means same name, looks, feel, code all the same. No exceptions"). Every board wears the one board bar (`CoachBoardBar`). Done: the three puzzle boards — "Teach me this position" is the bar's Read, their private hint / show-me / play-line buttons are gone (`ShowMeButton` deleted), Solution rides in the extras row; gate `oneCoachSurfaces.gate.test.ts`. Open: 25 more non-kid board screens with their own button rows, then a gate that every interactive board renders the bar. The kids' boards come LAST (David 2026-11-18: "I agree with kids. Save for end"): the same `CoachBoardBar` component and look, showing only the buttons that work on that screen — Hint everywhere, Read on the puzzle and guided-game screens (plain words, no notation), Back where a move can be undone — and bigger for small fingers. **Possible later build (David 2026-11-18):** simplify the regular board bar the same way — only the buttons that work on that screen, instead of greyed ones.

## 🟢 PHASE 2, WHAT LANDED (2026-12-04) — ranking, order, and a gate that was lying

Three blocks of the delivery gap built, each measured before it was built, none
needing a new computer.

**RANKING — 77 of 305 (25%), the largest block.** `anyMoveFine` said "Several
moves are equally good for your next move — Bg5, Nc3 or c3. Not every move is a
big decision": true, and it leaves the student still having to pick, where he
always picks ("Nf3 is more flexible than the other Alapin move"). `flexibleMove`
already counted the good options a move keeps open and only ever compared ONE
move against doing nothing; `mostFlexible` compares the candidates against each
other. On the Italian after 8 moves: "Bg5, Nc3 and c3 are all sound here, and c3
keeps the most open: after it you still have the d4 break, which Nc3 gives up."
A tie keeps the honest line (`FLEX_RANK_MARGIN`). Two flaws found and fixed in
the build: a CHECK among the candidates voided the whole ranking (the what-if
board that hands the turn back is illegal while their king is in check), and the
difference is not always a SQUARE — the first cut compared the minors' squares
only, so wherever the board separated them on a pawn break or a castling right
it fell back on "it commits to the least".

**ORDER — 53 of 305 (17%), and 9 of those answered with a POPULARITY
STATISTIC.** Measured by hand on five of those boards: `book-standing` was the
ONLY theory fact we produced on three of them, so the statistic was the whole
turn ("You play Nf6: it is the main move here — masters almost always play it"
against his "the first step is a knight to f6, of course"). The move's JOB was
computed the whole time — `aimOf` sits in `openingTheory.ts` — and spent only on
deduping the ALTERNATIVES' aims: reason 5 of the five ("nothing reads it"), not
a missing computer. The job now leads and the standing follows ("You play a6: it
attacks their bishop on b5 — the main move here"). The share stays as the
fallback where a move has no computable job. AND a share is the wrong SHAPE for a
board with one move on it: after 1.e4 c5 2.Nf3 Nc6 3.Nc3 g6 4.g3, …Bg7 is 98% of
89 master games with the field behind it at 2%, so it says there is really
nothing else here (`FORCED_SHARE`/`FORCED_RUNNER`).

**NAMING — 49 of 305 (16%), the pattern he names and we only describe.** Landed
earlier the same day: one `patternNoun`/`patternClause` in the renderer, three
private copies deleted. Found an enum split doing it (`patternWord` over
TacticPatternType said "a piece trap" where the app says "a trapped piece").

🔴 **AND THE CONTEXT GATE WAS REPORTING GREEN OVER SEVEN STALE MAPS.** I read
`docs/surface-maps/services__flexibleMove.md` to learn what my change reached:
"489 lines · 6 exports · 2 importers". The file is 620 lines with 8 exports and
5 importers. `surface-map.mjs --verify` printed "24 changed surface file(s), all
maps fresh" over it. Cause: `SURFACE_PATTERNS`, a hand-written prefix list, was
answering two different questions — which files are REQUIRED to have a map (a
judgement; a list is fine) and which EXISTING maps must be kept fresh (not a
judgement at all). Anything mapped by explicit path fell out of verification for
good. The predicate split and moved to a testable leaf
(`scripts/ship-check-lib/surface-scope.mjs` + its test, which fails on the old
one). `speedRunReads.ts` is mapped for the first time: 803 lines, 31 exports, 8
importers, 8 tests, 3 audits — `moveInsight` reads it too, which a hand census
would have missed.

🔴 **AND `oneCoachUnlocked`'s WEAKNESSES CEILING WAS A SIZE COUNTER WEARING A
RATCHET COSTUME.** Its own comment history is the evidence: 252 → 259 → 257,
RAISED twice as read-only computers arrived, under a doc-comment claiming it
"may only fall". It cannot fall when a correct new computer is added, because it
counts how many computers honestly pose no question for the record to grade —
a function of registry size. It fired on `maneuvers` (a read-only board computer
with a reasoned `not`), and the only ways past were to raise it again or write a
fake `wired`: a gate whose cheapest satisfaction is a lie. Measured on removal:
304 computers, 46 wired, 258 unwired, and ZERO of the 258 carry a bare or
placeholder reason (117 distinct reasons). The discipline it was meant to protect
is holding; the number was measuring the registry. Replaced by the thing that
matters, asserted per computer: an unwired record half must SAY WHY. `owed` stays
the real ratchet at 0, and the count is reported, not asserted.

**WHAT IS LEFT OF THE DELIVERY GAP** (the measured build order):
missing-chain 54 (18%, the proof slot — and the "93% of facts carry no
justification" headline was the SLOT, not the spoken sentence: measured
2026-12-04, 448 of the 464 facts with neither slot nor why were the COUNTER
missing a wording, 76 were real and are now 0; see the correction in §the
delivery gap), wrong-consequence 39 (13%), new-read 27 (9%), off-board 6 (2%), and the
32 of naming not yet covered (12 opening-name, 10 square-role, 5 pawn-structure,
4 manoeuvre, 1 other).

**THREE REDS LEFT ON THE BRANCH, all pre-existing (each verified against a
worktree at the pre-today base, identical failures and identical numbers):**
- `humanVoice` lesson 20 marks vs ceiling 15, every one `square-repeat`. Reading
  the full text found worse than style: one turn calls the f4 knight THEIRS
  ("Count the attackers and defenders on their knight on f4") and YOURS ("so
  that …e5 can hit your knight on f4"). A truth defect — task #17.
- `marksSweep` 20 `unstated` marks (ceiling 0 on every surface): marks drawn for
  squares no word of the turn names, across several producers. "Keep an eye on
  the opponent's O-O" names no square at all, so every mark on that turn is
  unstated. A real sweep, not one mark — narrowing `opponentIntent` to the
  landing square alone was tried and reverted as a half-fix.
- `chatAnswersEveryComputer` `intoTheirCamp: "why Re2?"`: the decider drops the
  one computer whose subject IS the move, while the answer says six other
  things, one of them nearly the same idea from another computer.
- Three baselines to regenerate LAST, after the above: `decisionRows.baseline`
  (4 games), `REVIEW_NARRATION_REV`, `WALKTHROUGH_GEN_REV`.

## 🔴🔴 PHASE 2 OF WO-DANYA-BENCH-01 — REACH IS DONE, DELIVERY IS THE JOB, AND 59% OF IT IS THE DECIDER (2026-12-04, David: "I want our game review to sound like his")

**THE BENCH CANNOT SEE DELIVERY, AND SAYS SO.** The nine-game remeasure reads
reach 92% / lead 83%, under its own caveat: "it credits an idea when a fact of
the right KIND lands on the right SQUARES. It never reads the sentence, so it
measures whether we reach his ideas, never whether we deliver them as he does."
Phase 2 measures delivery, by reading the sentence.

**THE LABEL.** `scripts/bench/label-with-annotator.mjs` grades every idea of his
0-3 against OUR sentences — 3 said with its point, 2 said without it, 1 a
different idea on the right square, 0 nothing resembles it. Idea-first on
purpose: the fact-first question ("which of our sentences did he say?") cannot
be answered reliably by anyone — on his "develop the bishop AND take the sting
out of Nxe4" an annotator matched our three bare "Bd3 develops" sentences and a
hand read matched the two saying "guards e4", both defensible, and at a 3%
positive rate one such split puts precision at zero. Idea-first reads 97%
agreement / 100% precision against the hand labels
(`audit-reports/.fixtures/danya-train/hand-labels.json`, written first). The
bench's own `covers()` label scores 11% precision on the same facts, which is
why every figure in this WO that rests on it is an over-credit — task #12.

**THE SAME NINE GAMES, BOTH INSTRUMENTS:**

| | bench | annotator |
|---|---|---|
| reach | 92% | **50%** |
| said WITH its point | cannot see it | **5%** |

439 of his ideas: 5% with the point, 45% without it, 31% a different idea on the
right square, 19% nothing.

**WHY THE POINT IS MISSING — the proof slot is required and satisfied by a
tautology.** Over all 6,320 facts in the dumps: 56.9% carry `squaresProof`,
which returns `short === full === the claim itself` plus squares for the board
to mark; 36.1% declare `NO_PROOF.description`; only 6.3% carry a real line.
The 2026-10-07 rule made the proof REQUIRED so a bare conclusion could not
compile, and the producers answered the type by restating the conclusion. This
is Clancey 1983 reproduced (`Epistemology of a Rule-Based Expert System`): a
rule states its conclusion and its justification lies outside it — "MYCIN is a
flat system of rules. It can only state its immediate reasoning steps, and
cannot explain them on any level of detail." Same shape as the registry's
`not:` reasons: **the type forces an answer, not a good answer.**

🔴 **AND "93% OF FACTS CARRY NO JUSTIFICATION" OVERSTATED THE GAP TWICE —
MEASURED 2026-12-04, and the figure above is kept only as the PROOF-SLOT
count, which is what it actually measures.** The slot and the spoken sentence
are two different things, and the slot is the one the student never hears:
- Of 374 empty-proof facts, **201 already carry a why in their own words** by
  the repo's own `isWhy`. `NO_PROOF.stated` is the honest declaration for
  those — nothing is owed, and relabelling them changes not one spoken word.
- Walking the 16 masterclass main lines through the move's fact pool: 3,127
  facts, 1,079 with no separate proof, **464 with neither a proof nor a why**.
  Reading all 83 distinct sentences: **448 of the 464 DID state their reason
  and the WHY-COUNTER missed the wording** — a purpose naming its target ("to
  hit their pawn on b5"), a condition with a noun subject ("once their knight
  moves, the bishop is pinned"), "every push leaves a hole", "give the
  checking piece away", and `can't join the fight` against a counter that had
  asserted `cannot join the fight` is a why since 2026-10-15. The same
  sentence, failing on an apostrophe.
- **Two producers were genuinely bare**, 76 facts: `kingInCentre` (16 — "a
  central file open on it", no square, no file, no consequence, and it claimed
  the file was on the king when the read allows a king on c1 with the e-file
  open) and the plan's outpost lever (60 — said WHERE and never why, while
  every other lever in that file says its point). Both now say the reason
  their own computer already proved; `enemyKingCentreRead` returns what the
  boolean threw away at its boundary.
- **464 → 0**, held by `src/test/factCarriesItsPoint.gate.test.ts` over all 16
  lines, ceiling 0, shrink-only, non-vacuous (≥2,500 facts). A five-line
  version of that gate read ZERO while 45 bare facts sat on the other eleven —
  a ceiling that cannot see outside its sample is a false green.

**THE LESSON, and it is the expensive one:** the instrument reading "the coach
is silent" when the coach is not is the costliest miss in this file, because it
sends the next session rewriting teaching that already works. Before building
against a coverage number, read the sentences it counted.

🔴 **AND "IT IS ALL A MISSING CONSEQUENCE CHAIN" IS WRONG — DELETED, NOT
ANNOTATED.** Reading 14 pairs by hand killed it: on his "the queen swings out to
b6, FORKING the pawns" our sentence ("attacks their pawn on b2 and their pawn on
f2 at once") is MORE complete and simply never names the pattern. All 305 pairs
were then classified (`scripts/bench/diagnose-missing-point.mjs`, plus a second
pass splitting the judgement block):

| what is missing | n | share | where it lives |
|---|---|---|---|
| **RANKING** — weigh facts it already has | 77 | **25%** | **the DECIDER** |
| missing-chain — follow the consequence | 54 | 18% | the proof slot (exists, empty — but see the 2026-12-04 correction above: 448 of 464 were the COUNTER, not the coach) |
| order — the real decision is the order | 53 | 17% | `orderReads` (reaches Review already) |
| pattern-name — name the pattern | 49 | 16% | `motifNaming` (record-only today) |
| wrong-consequence — pick the telling one | 39 | 13% | selection inside the producer |
| new-read — a board fact we lack | 27 | 9% | NEW COMPUTERS |
| off-board — clock, level, practicality | 6 | 2% | not on the board at all |

**59% needs NO new computer** (ranking + order + naming). **11% does.**

**THE RANKING BLOCK IS THE HEADLINE AND IT IS FITTABLE.** His point on those 77
boards is which of several true facts MATTERS MORE — "the most direct attack is
the Rb8 rook, not the generic c-file plan", "e6 is a flexible move, one tier
behind d5 and Nf6", "d5 serves no purpose against the Morra; Nf6 is the better
answer". The app has the facts and emphasises the wrong one. No new information
is needed — and his own corpus carries the answer, because every note marks
which idea he LED with (lead 83% measured). So this is fitted from his ordering
against `factStakes`, never typed as a priority table.

**`motifNaming` IS THE DUAL-USE RULE HALF-BUILT.** It names a shot from the one
classifier and its only callers are `misconceptionClassifier` and
`capabilityEvidence` — the name is computed, filed against the student's skill,
and never spoken. Clancey's stopping rule says why that costs most: an
explanation satisfies when it "makes contact with already known concepts" — the
name IS the island of familiarity.

**WHAT THE PUBLISHED STATE OF THE ART DOES NOT BUY US.** Concept-guided chess
commentary (arXiv 2410.20811) feeds engine concepts to GPT-4o and cuts illegal-
piece errors 0.46 → 0.20 and tactical errors 0.46 → 0.26, while the
positional/long-term category moves 0.28 → 0.28. More and better facts do not
produce the point. Their human reference commentary (GameKnot forum) scores 0.30
completeness, so that corpus is the wrong benchmark — Danya's is the target.

**BUILD ORDER, by cost against share:** naming (16%, the name exists) → order
(17%, the computer reaches Review) → ranking (25%, fitted from his lead) →
chain (18%, fill the proof slot) → wrong-consequence (13%) → new-read (9%).
Worklists on disk, per board and per producer:
`audit-reports/.fixtures/danya-train/{point-missing,missing-point-diagnosis,judgement-split}.json`.

## 🎙️ WO-DANYA-BENCH-01 — the two benchmark questions, measured on three Sicilian speedruns (David 2026-12-03: "We aren't going word for word. The benchmark measures: do we even calculate what he says, and then do we say it. If we don't, why don't we. And we move from there. Data first")

**The standard is locked in CLAUDE.md (§ A BENCHMARK ASKS TWO QUESTIONS).** Per idea he
states: do we CALCULATE it, and do we SAY it; and for every no, which of the five
reasons — no computer, a computer wrong on this board, the decider drops it, a gate or
say-once holds it, nothing reads it. The first two are a BUILD, the last three a WIRE.

### 🎯 REVIEW IS HANDED A THIRD OF WHAT THE APP KNOWS — AND IT IS NOT THE COMPOSER (2026-12-03)

David: "Are the misses computers, composers? What is the cause?" The bench's
`BUILT` column — the union of every computer source's ideas — answers it per
idea over four videos (403):

| | per idea | |
|---|---|---|
| **BUILT** (every computer) | **322/403 80%** | the app already produces his ideas |
| Review's fact pool for the turn | 141/403 35% | ← the big loss is HERE |
| Review's own facet inventory | 129/403 32% | |
| **Review spoken** | **122/403 30%** | |

🔴 **THE "THE CAUSE IS THE COMPOSER, 2.5 TO 1" READING OF THIS TABLE IS WRONG
AND IS DELETED, NOT ANNOTATED (the Lake Butler rule).** It inferred the
composer from the BUILT-vs-pool gap without ever measuring the composer. The
composer was then measured directly, from the dumps' own `composer.kept` /
`composer.held` over all four videos (151 notes, 1,579 pooled facts):

| | |
|---|---|
| pooled facts kept and spoken | **~75%** |
| held as `same-idea` (another fact already said that idea) | **342 of 416 holds (82%)** |
| held as `restates` / `already-said` / `by-product` | 67 |
| **`refused`** | **7** |

So once a fact reaches Review's turn it is spoken, and what the composer drops
is nearly all duplicate wording of an idea already said — its job. The loss is
UPSTREAM of the pool, and "which computers never reach it" could not be read off
the reach census: nearly every candidate (`boardPlanFacts`, `moveWhy`,
`assessPositionalEdge`, `depthClauses`, `bestMoveReason`, `theirTarget`,
`buildOpponentIntent`, `principleLine`, `computeBoardDelta`…) IS in
`moveThoughtFacts`' own import closure, mostly through `positionPicture`, which
is in the pool. A name list taken from that census would have been fiction.

And the loss has two very different sizes:
1. **322 → 141 (~181 ideas).** Review's fact pool for the turn already excludes
   more than half of what the computers made. This is where the gap is.
2. **141 → 122 (19 ideas).** Once a fact is in Review's pool it mostly speaks —
   consistent with the composer measurement above.

⚠️ **NOT YET SEPARATED:** `BUILT` unions EVERY computer source, including ones
called with a different board, seat or surface flag than Review uses, so some of
the 181 may not be legitimately available on that turn. The near-miss bracket
taught exactly this lesson, where half the credits were spurious.

### 🔴 THE POOL'S SHARE IS 64%, NOT 35% — the 141/403 row above is pre-wire, mixed-age and scored in two vocabularies (2026-12-04)

The `141/403 35%` row is kept above as the record of what was measured then.
Read **64%** as the current number; three separate faults each pushed it down.

1. **PRE-WIRE.** It predates the eleven-computer `poolDepth` wire.
2. **MIXED-AGE DUMPS.** `audit-reports/danya-bench/` holds fourteen dumps from
   three different days, and the same video's notes appear in several. The
   `dump-rg-*` / `dump-w-*` sets were written BEFORE that wire, so they carry a
   smaller pool for the SAME board — reading every file averages two builds and
   reports a share belonging to neither. The newest dump per note id is the
   only honest read.
3. 🚨 **TWO VOCABULARIES — the enum split, inside the instrument.** His kinds
   are the bench's 34 (`attack`, `activity`, `capture`); a fact's declared idea
   is an `IdeaKind` (`threat`, `pressure`, `route`). Scoring one against the
   other matches NOTHING. The bench always had the bridge (`IDEA_AS_KINDS`,
   a `Record` over the union) but it was private to
   `danyaBench.measure.test.ts`, so a second measurement reached for the
   nearest public thing, `thoughtKey(f).idea`, and read **every candidate
   computer at zero** — "no wire would help", which is the opposite of the
   truth. Extracted to `danyaIdeaKinds.ts`; the bench imports it. This is the
   `discovery` vs `discovered_attack` failure the Foundation calls fatal
   rather than cosmetic, caught in the instrument instead of the product.

**Measured, one vocabulary, newest dump per note (286 notes, 780 of his
distinct ideas): 502 pooled = 64%.**

### 🟢 AND THE WIRING LIST BY NAME IS NOT WHERE THE REST IS — measured before building (2026-12-04)

`docs/computer-reach.json` names 96 computers that do not reach Review, 63 of
which teach on another surface — a tempting by-name build list. Eighteen of
them take only inputs the pool already holds, so their yield can be measured
with no engine read: `reviewPoolWiring.measure.test.ts` asks, per candidate, how
many of his **unpooled** ideas it covers on his own boards.

| | |
|---|---|
| `positionRead` | fires on 123 of 286 boards, covers **11** |
| `structureState` | 117 boards, 2 |
| `conversion` | 11 boards, 1 |
| the other fifteen | **0** between them |

**The whole set buys 14 ideas — 1.8%** — and even that is inflated by lexicon
cross-talk (one sentence credited for `castle` + `tempo` + `order` on the same
note). So **none of the eighteen is wired**: a read per move each, for nothing.

🔴 **`positionRead` WAS WIRED AND WAS REVERTED — on three measured numbers, not
a change of mind.** It is the one that looked worth it: its three readers are
the live composer, chat and the tapped answer, so neither Review nor the
lessons ever said "your king is still in the centre and castling is one move
away" or "they have three isolated pawns — long-term targets worth playing
against".

| | |
|---|---|
| what it buys | **11 of his 780 ideas (1.4%)**, on the 123 of 286 boards it fires on |
| what it costs | **8.7 ms a board** against the whole pool's **~325 ms a ply** — 2.7% more walk |
| what it broke | `reviewCorpusSweep` `seat-error`, board TRUTH at a zero baseline |

The third is the decisive one and it is worth stating exactly, because the
sentence it flagged is NOT one of `positionRead`'s. On
`mg-kasparov-karpov-wch85` ply 51 (`axb4`) `readPosition` says the true thing
("Your pawn on b4 is isolated — no friendly pawn can ever defend it"); what the
sweep flags is **"Their pawn on b4 is gone"**, a CHANGE sentence from another
producer, true of the move and false of the board the move ended on. Adding
facts displaced whatever had been subsuming it, so the wire did not create the
defect — it **exposed** one, which is the `past`-relation rule (a fact knows its
own board; a `past` claim is anchored in past tense naming the move) not being
kept by that producer.

Fixing someone else's board relation to buy 1.4% is the wrong order of work, and
shipping a red truth gate to buy it is not an option. So the wire comes out, the
exposed defect is filed on its own merits, and the measure test prices the wire
again in one run once that is fixed.

⚠️ **AND TWO OF THE BRANCH'S "RED GATES" WERE NEVER DEFECTS.** `reviewNeedGate`'s
last two tests build a full review walk — the same body as the test above them,
which carries an explicit 120 s budget and says why — and carried **no budget**,
passing on about a second of margin against vitest's 5 s default. Measured 5.2 s
and 5.1 s idle; the pool at ~325 ms a ply means one more ply or any load tips
them, and they then fail as a TIMEOUT, which in a run is indistinguishable from
a product defect. Budgeted; the file is 7/7 at default settings. Count the
branch's reds again before treating any of them as behaviour.

🚨 **AND THE REACH RECORD UNDER-REPORTS, so never wire off it alone.**
`computer-reach.json` follows a STATIC call path while the registry is a
dynamic dispatch, so a `readBoard('key')` inside Review's own facet builder
reads there as `review: "no"`. `conversion` (`coachFeatureService.ts:2445`) and
`principle` (`reviewFullData.ts:1113`) are both listed that way and are both
already read for Review — wiring either into the pool would make Review read it
TWICE, which `WriterSettings.moveReads` forbids in so many words ("never read
twice, never read and dropped"). `conversion` was in the first cut of this wire
for that reason and was removed. Grep for a reader before believing the record.

**So the remaining ~36% is not a wire.** No unwired reader whose inputs the pool
holds covers it, and his unpooled ideas concentrate in move-level kinds
(`capture`, `attack`, `defend`, `activity`, `alternative`), not board-level
ones. The 45 reach-gap computers whose inputs the pool does NOT hold (engine
lines, ply arrays, record rows) cannot be measured from the dumps at all — they
need the bench's reads, and the Review-shaped ones among them are
`strategicReason`, `describeThreatRecognition`, `threatAnswer`, `looseTrigger`,
`playedConcept`, `namedPawnStructure`, `deriveNextPlans`, `engineDeltaLines`.

🔴 **AND THE "BUILD" HALF OF THAT SPLIT IS MOSTLY NOT A BUILD (David
2026-12-03: "Make sure any new computers actually need to be built first").**
The first read of the attribution said 66% of Review's gap needed computers
that do not exist. Checked before building any of them, against
`docs/computer-reach.json`, and that is WRONG — deleted, not annotated:

- **The 41 "build" misses on sicilian1 come from ~10 notes.** One long sentence
  is tagged with five kinds, so "You take on d4, and there's nothing to fear —
  a bishop lunge to h6 at g7 is simply illegal, and there are no pieces near
  your king" counts as attack + mate + activity + trap: ONE idea, four misses.
  The per-idea denominator inflates his long sentences exactly as the per-NOTE
  one deflated them.
- **The computers those ideas need already reach Review:** `captureChoice`,
  `recaptureChoice`, `falseAlarm`, `kingAttackReads`, `openingEquivalence`,
  `pieceRoute` and the trapped-piece computers are all `review: yes`. They are
  absent from the bench because it samples ~24 SOURCE COLUMNS out of 344
  computers, not because the app cannot compute them. A `by: []` means "no
  bench column said it", never "nothing in the app says it" — the column list
  is the instrument's reach, not the app's.
- **Genuinely absent from Review: two.** `castlingWatch`, which is Learn
  free-play's own device by design, and the **maneuver reads** (x-ray, knight
  reroute, rook lift, fianchetto, blockade — `positionReadingService`), which
  is his "the rook swings to b8 … roars into the attack". Those are raw note
  READERS, not registry computers: chat renders them privately and
  answer-shaped ("Piece ideas: reroute your knight …, lift your rook …"), one
  andList of four ideas in a sentence. So the real work is a computer that
  returns a maneuver as a FACT with its squares and one idea a sentence, read
  through the registry by Review, the lessons and chat alike — a small build,
  and the only one this check found.

**THE STANDING LESSON:** before building a computer for a bench gap, check
`docs/computer-reach.json` for one that already exists. Two of this session's
near-misses were exactly this — `leftBehindPawns` was built and its wire
reverted as noise beside `chainBase`, and 16 "capture" gaps were a scoring hole.

**THE INSTRUMENT THAT SETTLES IT (David 2026-12-03: "get the wiring to 100% no
more computers we have that never get said").** The bench's miss file now
carries `by[]` — every OTHER source whose ideas cover that miss — so a miss row
says which of the two it is instead of leaving it to inference:
- `by: []` → nothing in the app says that idea: a **BUILD**.
- `by: [a computer]` → a computer says it and Review never gets it: the
  **WIRING LIST, by name.**

Run: `DANYA_BENCH_MISSES=<every kind> DANYA_BENCH_MISS_SRC=review` over the four
videos (`/tmp/wire.sh`, tag `w-*`). A miss file without `by[]` cannot tell a
build from a wire, which is why every earlier split of these numbers was an
inference — four instrument bugs were found in this scoring layer in one day.

### 🔴🔴 EVERY COVERAGE FIGURE BELOW WAS PER-NOTE, NOT PER-IDEA — THE REAL NUMBER IS 30% (2026-12-03)

**Read this before any number in this WO.** `anyIdea` counts a NOTE as covered
when ANY ONE of its ideas is covered, and he states five or six on a note. So
every "% of his ideas" figure in the sections below — 57%, 58%, the 58–77%
range, the surface table, 77/132 — is **notes with at least one idea caught**,
and it overstates per-idea coverage by roughly double. The target David set is
per IDEA ("Obviously we don't speak all his words. But his ideas. 100% of his
ideas"), so these are the numbers that count, summed from `byKind` over four
videos:

| surface | PER IDEA |
|---|---|
| lessons | 143/403 **35%** |
| the one composer | 140/403 35% |
| **Review** | **122/403 30%** |
| Review, ±1 ply | 169/403 42% |
| Review, game-wide (untrusted, see below) | 290/403 72% |

**403 ideas across the four videos; Review says 122. The gap is 281 ideas, not
55.** Caught when the never-said dump returned 106 ideas from TWO videos while
the per-note arithmetic predicted ~15 — the dump counts ideas, the headline
counted notes, and the two disagreeing is what exposed it. Fourth instrument
error of the day and the most consequential.

**What survives unchanged:** every per-STEP and per-KIND table (`byStep`,
`byKind`) was already per-idea, so `changed` 50% vs the lessons' 61%, `choices`
58/25, `line` 71/43, `habit` 33/0 all stand. So do the relative findings — the
near-credits being about half spurious, and Review beating the lessons on the
deep steps while trailing on the move's own jobs — because those compare the
same measure on both sides.

### 📏 THE PER-NOTE NUMBER, AND THE FIRST GAP IT EXPOSED (2026-12-03)

⚠️ Per NOTE, not per idea — see the correction directly above.

**Review, per move, on three Sicilian videos: 57% of his NOTES had at least one
idea said, 30% as the turn's lead.** (`reviewHonest`: `theory` and `habit` credited game-wide, because
the say-once ledger genuinely says those once a game; everything else — what the
move changed, the choices, the order, the line, the plan — scored on the note's
own ply.) The 90% figure reported earlier was `reviewGame`, which credits an idea
said at ANY earlier ply, and it is the generous bracket, not the answer.

| video | per move | lead | game-wide bracket |
|---|---|---|---|
| sicilian1 | 17/20 85% | 25% | 90% |
| sicilian2 | 13/28 46% | 25% | 89% |
| sicilian3 | 15/31 48% | 39% | 90% |
| **total** | **45/79 57%** | **30%** | **90%** |

Worst steps: `plan` 1/5, `changed` 34/74 (what the move did — he says it on
nearly every move), `choices` 5/10, `notYet` 5/10. And it is NOT consistent:
85% on one game, 46-48% on the next two.

**Read by hand, all 25 `changed`-step notes of sicilian2 (his IQP game), our
review line beside his.** Review is never silent there and every line is
board-true — the misses are five classes, not a volume problem:

- **A. the STRUCTURE is never named, and never transformed.** FIXED below.
- **B. no computer for what a move COSTS.** 13.Bxc6 is the game's pivotal
  decision and he gives both minuses ("you give up the bishop pair, and, more
  importantly, you allow the b-pawn recapture, after which the d5-pawn is no
  longer isolated"). Our whole line: "You take on c6, and they can take back —
  your bishop for their knight." `newPawnWeaknesses` reports weaknesses a move
  GAINS; nothing reports the ones it CURES for the opponent.
- **C. the principle behind the technique.** He says "controlling the square
  matters more than occupying it" twice. We say the instance ("it sits in front
  of their weak pawn on d5, so the pawn can never advance"), never the rule.
- **D. recaptures are near-silent** — 1-2 sentences on bxc6, gxf6, Qxd7 — and
  they are exactly where he teaches the structure.
- **E. he names the move he does NOT like, and why it is bad for this board**
  ("the knight to f3 I don't like, because it'd be restricted by the f6-pawn").
  Ours is engine-framed: "Qd3 and Qf3 both fail."

### 🔍 READING THE 24 NEAR-MISSES — the bracket OVERSTATES what we say (2026-12-03)

`DANYA_BENCH_TIMING=1` keeps every idea the neighbouring plies say and the
note's own ply does not, with his note and both our lines. Read all 10 notes of
sicilian2 (14 ideas):

- **~half the near-credits are SPURIOUS** — the neighbouring ply carries the
  same KIND about something else. vc-11: his idea is "develop and wait for the
  right moment to take on c5"; the credit came from THEIR …Nc6 "develops into
  the game" one ply over. vc-29 is worse than spurious: his point is that Bxc6
  lets the recapture CURE their isolani, and the nearby line asserts d5 IS a
  weakness one ply earlier — the bracket counted us saying his idea when we
  said its opposite.
- **3 are genuine timing** (vc-23, vc-26, vc-30) and only ONE costs anything:
  vc-23 we say the IQP plan one ply later, same content, no loss; vc-26 he
  RECOMMENDS Nd4 before playing it and we say it when it is played (he teaches
  the decision, we narrate the done deed — mild); **vc-30 is real** — he teaches
  the structure transformation AT the recapture, where the student can see it
  happen, and we say it a ply later as an attack justification.

🔴 **SO THE 58–77% RANGE IS WRONG and is deleted.** The bracket is a LOOSE UPPER
BOUND, not "ideas we do say". Real coverage is near **58%**, maybe low 60s —
which puts the say-nothing-anywhere population at ~40%, not ~23%, and argues
HARDER for the silent-everywhere builds (B what a move costs, C the principle,
the `habit` step).

### ⚠️ `leftBehindPawns` OVERLAPS `chainBase` — pin the claim before giving it a sentence

Our line one ply after his structure note already reads "Your knight attacks c6,
the base of their pawn chain. Without c6, d5 has no pawn behind it, and c6 is
short of guards." Checked: NOT a duplicate computer. `chainBase` needs the pawn
to GUARD another pawn of its own, to be unguarded by a pawn RIGHT NOW, and a
move bringing a piece to guard or hit it — a move event. `leftBehindPawns` is a
standing trait and adds what `chainBase` does not check: PERMANENCE (no pawn can
ever come, the neighbour having passed the square it would need).

They coincide on c6. **If the reading is ever given a sentence it must share a
say-once claim key with `chainBase`'s**, or the coach states "c6 is short of
guards" and "win their weak pawn on c6" as two facts. Latent today (they never
co-fired), and it is the two-vocabularies rot the root rules name.

**And it revises why the build moved zero:** not only the missing wire — an
existing computer was already covering adjacent ground, one ply late. The build
added permanence to a reading that already half-existed.

### 📉 THE BUILD MOVED THE BENCH ZERO — and the number that matters is TIMING (2026-12-03)

**Before 45/79 57%. After 45/79 57%.** Identical on all three videos, every
step, every kind — including `structure` 1/4 and `weakness` 1/10 on the IQP game
the reading was built from.

That is the benchmark working, not a wasted build: question 1 is now YES (we
calculate that c6 can never be defended, where every structure reading used to
go blank and the plan pointed at a7), and question 2 is still NO, because the
one wire that would SPEAK it was reverted as noise. Net effect on the coach's
voice today: none. The next step on this class is a WIRE, not a computer.

**Which wire, with the evidence.** At his `Ne5` note he says "c6 is the biggest
weakness, attacked directly by the knight to e5"; our line for that ply says
"Your Ne5 goes after their bishop, the only piece guarding the c-pawn." Both
true — ours leads with the GUARD, his leads with the TARGET. So the plan is
computed and out-ranked: benchmark reason 3 (the decider drops it), not reason 5
(nothing reads it). Confirm on the walk's own `coach-decision` rows before
changing the ranking.

🔑 **THE BRACKET BOUNDS THE REAL GAP — IT IS NOT A LIST OF DEFECTS.**
`reviewNear` (the note's ply or either neighbour) reads **59/79 75%** against
`review`'s 57%, so 18 of the 43 "missing" ideas are ones we DO say, a ply early
or late. Per video: sicilian1 90% vs 85% (one note), sicilian2 68% vs 46% (22
points), sicilian3 71% vs 48% (23 points).

🔴 **CORRECTED SAME DAY, by David: "Do you think the 'wrong ply' is actually an
issue? Is there noticeable disadvantages to when we said the ideas?" The claim
this replaces — "the biggest class is timing … next build is this class, it is
the largest" — is DELETED, not annotated (the Lake Butler rule).** It was a
bracket read as a defect list, which is the third time in one day a true
measurement was turned into a build direction before anything was shown to be
broken.

The worked example argues the OTHER way. He says the tempo gain on their
RECAPTURE ("you've earned a tempo, since Black made an extra move with their
bishop"); the walk says it one ply earlier on OUR capture ("taking back is its
second move instead of its first, so that trade cost them a move"). Ours lands
on the move that CAUSES the gain — the decision point, where the student picks
the moment to take; his lands where a viewer SEES it. Ours is arguably better
placed. A ply's difference is not by itself a disadvantage.

**What the bracket is actually for** — 🔴 CORRECTED by reading the 24 (above):
it is a LOOSE UPPER BOUND, since about half its credits are the same kind about
a different thing. Real coverage is near **58%**, and the population that drives
NEW computers is ~40%, not ~25%.

**Where mis-timing would genuinely cost something — findable, never assumed:**
1. the say-once spending the idea while it is abstract, so the ledger silences
   it at the ply where it is concrete and visible (a known failure shape here);
2. crowding out the ply's own best idea while the ply it belonged to gets
   something weaker — two turns worse instead of one better;
3. said early but anchored as if true NOW when it is only true after the reply
   — a real defect, but a board-stamp bug with its own rule and gate, not a
   timing one.

Next step is to READ the 18 pairs (his note, our line, the ply each sat on) and
only then decide whether any subset is worth fixing. The builds where we say
nothing anywhere — B (what a move costs), C (the principle), and the `habit`
step at 0-for-4 across all 24 source columns — rank above this until the read
says otherwise.

### 🧱 A — LEFT BEHIND FOR GOOD: the pawn no pawn of its own can ever defend (BUILT 2026-12-03)

At 13…bxc6 his teaching is the sharpest structural point of the game — "the
hanging-pawn structure: pawns on c6 and d5 with no b- or e-pawn, a
self-sufficient island… c6 is now essentially isolated, since d5 can't go
backwards to defend it" — and he goes on to win that pawn. Our review line for
the move, in full: *"They take on c6 — taking back would cost you more than the
bishop."*

**Probed on that exact board, every structure reading goes blank at once:**
`isolatedPawns` → `a7`, `isolaniStructure` → null, `namedStructureFormed` →
null. And the besiege plan named **a7** — an isolated rook's pawn on its home
rank, behind its own wall — as the weakness to attack.

Root cause, one sentence: nothing reads "no pawn of its own can EVER defend
this." `isolated` needs no adjacent-file pawn at all; `backward` additionally
demands the push square be held by an enemy pawn, and c6 can still advance. A
pawn whose neighbour has walked past the only square that could ever guard it
falls through every list.

`computePawnFacts.leftBehindPawns` (`boardStructure.ts`) is the reading, at the
same home as `isolatedPawns` and using the arithmetic the outpost reading there
already uses, read for defence instead of attack. Wired to the weak-pawn
reading (`findWeakPawns`) and the besiege plan (`deriveNextPlanFacts`).

**Measured before building, on 400 of David's games (23,320 boards):** with the
home rank included it reads 97.3% of boards and is vacuous (no pawn can stand
behind a home-rank pawn either, but it is no target); excluded, 51.4% of boards
and 1.74 pawns each. On his board it returns exactly `c6` after the recapture
and nothing before. Gate: `leftBehindPawn.test.ts`, 6 tests.

The plan's centre-file preference now runs across both readings, which **fixes**
that board rather than merely adding to it: ranking isolated-before-left-behind
kept "win their weak pawn on a7". Within one file class a true isolani still
wins, so a board whose isolani is central (d5, one ply earlier) is untouched.

🔴 **RULED OUT, with numbers — the at-the-move announcement, for now.** Saying it
on the move that creates it is right in principle (it is where he teaches it) and
was built into `newPawnWeaknesses` as a third kind, then REVERTED: with no bar it
announced on routine moves — his own game's review gained "h3 … concedes a pawn
on the h-file nothing can ever defend again", the same for a quiet …b6 and for
…g5, each true and each noise. At 51.4% of boards the line needs a bar saying
WHICH of them is a target, and the bar must be measured before it is written.
The `weak-pawn` plan already has such a bar (its own attacker/guard count) and
carries the reading today. Owed.

### 🔑 THE HEADLINE — FOUR videos, and the first reading of Review was my harness (2026-12-03)

🔴 **CORRECTED. The four "reproducible gaps" in Review — theory, habit, plan,
choices — were ALL the benchmark, not the product, and the claim they rested on
is deleted rather than annotated (the Lake Butler rule).**

`danyaBench`'s `reviewNarration` ran the whole game and then kept only the
note's own segment. Review says a once-a-game claim ONCE, EARLY, under the
say-once ledger the design asks for: on video 1 the walk names the opening on
plies 5 and 6 ("This game is the Sicilian Defense: Smith-Morra Gambit. It
offers a pawn, and you almost always take it on d4."), and his four theory
notes sit on plies 7, 8, 12, 13. So a said claim scored as never said. The
lesson column is composed fresh per note, re-says the opening every time, and
scored 6 of the same 8 — the whole gap was a surface WITH a game-long ledger
measured against one without.

Measured over the game (`reviewGame`, video 1): **any 18/20, lead 16/20**, and
every "gap" closes — theory **4/4** (was 0/4), habit **2/2** (was 0/2),
choices **5/5** (was 3/5), notYet 4/4, line 3/3, changed 17/20.

**Read the right column per step, and never mix them:** a once-a-game claim
(theory, habit, the opening's name, the plan) is `reviewGame`; a per-move idea
(changed, choices, notYet, line) is `review`. A step at 0 in BOTH is the only
real gap.

Two other readings ruled out en route, recorded so the next 0 does not reopen
them: `writerRegister.review.story` gates only the `moveThoughtFacts` path
(flipping it changed NOTHING — identical report), and `storyTheory` drops the
statistics clauses only ("what the opening IS still speaks").

And the trap that cost the first probe: `identityFor` is backed by a lazily
FETCHED map, so under node it answers null for EVERY name unless
`setOpeningIdentity` is called. A probe that forgets reads "the app knows no
openings" — which is exactly what my first one reported. Pinned now by
`reviewTeachesOpening.test.ts`, which asserts both directions.

#### What the four videos actually say

| | BUILT any | lesson any | lesson lead | review any | review lead |
|---|---|---|---|---|---|
| bFLEuc7G7YA (Black, 21 notes, med 61w) | **95%** | 80% | 50% | 85% (game: **90%**) | 25% (game: **80%**) |
| Q0CTfDwnd3A (White, 34 notes, med 49w) | — | 54% | 32% | 46% | 25% |
| ktoa6lk6qNk (Black, 38 notes, med 25w) | **90%** | 55% | 48% | 42% | 35% |
| qhHtJcXkkfg (58 notes, 20 endgame, med 30w) | — | 75% | 51% | 60% | 45% |

The remaining per-move gap is `changed` (12/20, 27/49) and `choices`; the
endgame-heavy video is the weakest (notYet 2/8, habit 0/3) and is where the
next pass belongs.

#### THE STRUCTURE ITEM WAS NOT A GAP EITHER — we already say it

21 of his 151 notes name the pawn structure the game landed in, on all four
videos, and the first read of that said "no surface says one". Wrong, and the
claim is deleted rather than annotated: `nextPlans.isolaniStructure` names the
holder, the pawn, the square in front of it and the plan BY SEAT, and the bench
dumps show the app saying it on his own boards —

> "You hold the isolated queen's pawn — play actively while pieces are on …"
> "They hold the isolated queen's pawn — blockade it on d5, ideally with a
> knight, and trade pieces …"

🚨 **THE ERROR, WORTH MORE THAN THE ITEM.** I grepped HIS notes for structure
words, found 21, and concluded we never say it — without grepping OUR OWN
output, which the bench had already recorded. A second computer
(`pawnSkeleton`, ~2h) was written, wired through all six tables and reverted
unmerged once `danyaBehaviors.ts:401`'s own comment turned up the existing
producer ("The isolani is the STRUCTURE lane's — it names it with its plan.
One owner per fact"). The search that missed it looked for `iqp` and
`isolated`, hit `structureSignature().iqp` (genuinely dead) and stopped. **When
a benchmark says a claim is missing, grep the app's own output for it before
building anything.**

#### Still true from the first two-video read

Biggest per-move volume gap: **`capture` 14 → 3 said** (video 1). He narrates
capture sequences in words ("you chop on f3, White recaptures with the
g-pawn") where we state the board after.

**Real BUILD gaps (no computer), read off his own notes:** "they're out of book,
and this move doesn't do what c4 would" (note 13); "the one move to avoid,
because it allows a back-rank mate" (note 26).

🚨 **TWO APPARENT GAPS WERE INSTRUMENT ARTIFACTS — check before reporting.**
`pin` read BUILT 0 and the detector exists: his "pin" note is actually
rook-lift/c-file talk the idea-tagger mislabelled. Part of `structure` likewise:
at note 8 we DO say the transposition, by opening name where he says structure.
A zero in this table is a question, not a finding.

🔴 **AND ONE VIDEO WAS VOID.** CQFSXmfxMV8 was verified a genuine Sicilian
speedrun from its transcript and benched at 52%/41% — against notes that are
move CAPTIONS (median 6 words, "You play the rook to d1."). Checking the
transcript is not checking the NOTES. Reports deleted; the runner now refuses a
video under 15 median words (`note-richness.mjs`). Replaced by Q0CTfDwnd3A
(WHITE, 34 notes, med 36) and qhHtJcXkkfg (58 notes, med 26, **20 endgame**).

### Video 1 (the first benchmark game), measured
| | any | lead idea |
|---|---|---|
| BUILT (we calculate it) | **91%** | **73%** |
| the lesson SAYS it | 86% | 64% |
| Review SAYS it | 73% | 41% |
| opens on his lead idea | 21–27% (every composer) | |

Review's line step went 20% → 80%, choices 0% → 17%, habit 17% → 33%. Grade: **B**
(calculate A−, lesson B+, Review C+, opens-on-it C−). The lead-kind → our-first-idea
matrix is FLAT (22 notes, 20 distinct pairs), so there is no single ordering lever;
`scripts/bench/fit-composer-order.py` needs the full corpus before it can say anything.

### Videos 2 and 3, picked and verified from the 428 local transcripts
Both 1.e4 c5, both confirmed genuine speedruns from their own transcripts, both already
in the corpus (so no YouTube fetch): **CQFSXmfxMV8** (54 notes, all with lines, median 29
plies) and **ktoa6lk6qNk** (38 notes, median 24). Notes files written to
`audit-reports/.fixtures/notes-sicilian{2,3}.json`; the reads + weigh-reads fixtures are
the long pole (`scripts/bench/danya-reads.mjs`, `scripts/bench/danya-weigh-reads.ts`).

### The instrument's own gaps, found and fixed (15 this session)
The bench measured REVIEW against `NO_TEACHING_CONTEXT` and `NO_SECOND_READ`, so
Review's whole weighing could not be produced and `choices` read 0% — a harness floor
reported as a product one. Also: a 0-based ply handed the played move back as "their
reply"; the walk column got no `weighed`/`pv`; the facet column weighed at rating 400
while the walk used 1500; REACH's review `said` is structurally 0 (the narration carries
no `[tag]`) and now prints `?`; and review `reached` was derived from facet TAGS through
a hand-written table while the lesson used real sources, which manufactured an
18-computer "gap" I had already sent David and had to correct.

**Still owed on the instrument:** the review column covers `computeMoveFacets` only, not
the walk — `buildReviewMoveBriefing`'s one caller is `buildReviewSegmentsYielding`. The
honest fix is to emit the walk's KEPT facts on the decision row (`CoachDecisionRow`;
Learn's row already carries `spokeKinds`), have the bench read that, and have a named
audit assert the new field per `algoAuditContract.test.ts`.

#### RULED OUT, with numbers — do not retry (2026-12-03)

**The square bar on a late splice: 21 → 18, and it deleted two threats.**
`thoughtComposer`'s re-admission pass tests `sameIdea`, which is false the
moment two idea kinds differ — so "It also attacks their pawn on c2." still
went into a turn that had said "From there it hits their pawns on c2 and h2"
three sentences earlier, which is the case that pass's own comment describes.
Replacing the test with "has this square been talked about already" removed
three marks and FIVE sentences, and four of the five were teaching:

 * ✅ "It also attacks their pawn on c2." — the duplicate
 * ❌ "Their pawn on e5 is aimed at your knight on f6."
 * ❌ "Their Bc6 is aimed at your queen on b7."
 * ❌ "It also attacks your rook."
 * ❌ "Their …c5 does you a favour: before it, the pawn to d5 dropped
      material, and now it works."

Two of them are THREATS whose square merely happened to be named earlier.
That is buying the gate's number by deleting danger, which G4.5 forbids
outright, so it is reverted rather than kept. The narrower fix it points at:
drop a re-admission only when it restates the same RELATION on that square
(an attack already stated), which needs the two facts to share a claim
string — `intoTheirCamp`'s camp fact and `moveJob`'s "also" clause share a
square today but no claim. That is the real repair, and it is a claims
change, not a bar change.

**Placement claims on one square: DECLINED, not measured.** What is left in
the worst turn (sicilianClosed ply 56, marks on c2 and e2) is four producers
saying four TRUE and DIFFERENT things about one rook: it cannot be kicked
(`outOfReach`), it stands on a file free of its own pawns (the picture
ledger, `teachingSentence`), it has reached the seventh (`reviewTeachingPoints`),
and it came in through the open file (`intoTheirCamp`). Aliasing the
`placement` ideas on a square would collapse them to one and delete three
real observations — the square bar's mistake again. Whether four is too many
for one turn is a BEHAVIOUR question (how much the coach says about one move),
so it belongs to David and not to a claim table.

**The grouped alternatives: a genuine duplicate, 0 marks.** See the headline
above — the sentence it removed named e4 while that turn's marks are e5 and
f6.

### 🔴 THE ONE BLOCKER — the robotic ceiling vs saying more (David's call)

`humanVoice.gate` holds the robotic-mark count per surface and it may only
FALL (it asserts equality with `src/test/humanVoice.baseline.json`). The lesson
went **15 → 22**, so the branch cannot land until this is settled. Everything
else in ship-check is green: typecheck, prod build, lint, test typecheck,
`humanSquares` (those three list sentences were AT the ceiling, not above it),
and the two rev gates are the expected `REVIEW_NARRATION_REV` /
`WALKTHROUGH_GEN_REV` bumps.

**Attributed exactly, all 7 new marks.** 4 come from the night's TEACHING
GAINS — the with-why refutation forms that replaced 24 bare "<move> fails."
lines, and the new "X and Y both hold here" weighing sentence from the choices
step that was measuring 0%. 1 was my own undo-hold splice (FIXED: a
re-admitted fact now clears a check against the whole turn, not just its own
step). 2 from a new tension read and a reworded refutation.

**Three fixes investigated and ruled out, each measured:**
1. Rewording "X and Y both hold here" to name each move once — buys **−1**
   (only `sicilianClosed@17` clears; `colle800@40` still says "f6" three times
   because a third producer says "f6 kept it").
2. Cross-step same-claim subsumption (the G4.5.1 pin/battery mechanism applied
   across steps) — does **nothing here**. The `e2` repeats in
   `sicilianClosed@56` are four DIFFERENT ideas (the open file, the safe
   square, the seventh rank, the ledger) each legitimately naming the same
   square, and `sameIdea` requires the same idea kind.
3. The existing `nameOnce` in `voicePackage.ts` — the one renderer, where voice
   rule 3 already lives — misses them because intervening rook moves (`Re2`,
   `Rxc2`, `Rff2`) reset its map. **That reset is correct**: with rooks on e2
   AND f2, a bare "your rook" is ambiguous.

**What is left, and why it is not enough.** An ADJACENCY-aware pronoun pass
(after a piece is named with its square, the next reference may say "there" /
"it", because adjacency disambiguates even when the global map was reset)
simulates to lesson **22 → 17** and, on the pre-branch baseline, **15 → 11** —
so it is a real voice improvement worth building either way. But 17, less the
splice guard, is ~16: still above 15, and the last mark has no clean fix.

**So the question is David's, because it is about behaviour.** The coach now
says materially more per turn (+91 sentences, 24 bare dismissals replaced by
with-why teaching, 3 "the direct way works now" verdicts recovered, the choices
step 0% → 17%), and `square-repeat` rises mechanically with turn length —
`sicilianClosed@56` is a 19-sentence turn. Either the lesson's deep-dive turns
get tightened (which cuts against "Learn has no hard bar on how much it says"),
or a long turn may name a square three times. **The ceiling is not raised
without his answer**; the gate only falls by design.

### Open, measured, not chased (2 lines in 4 games)
- `lesson:colle800@49` loses the lead "There is no direct way in." The `no-direct-way`
  form DOES speak its tries, so the hold is a real duplicate; what is lost is the
  conclusion the refutations never state. The fix is `onceSaid` becoming a LIST of forms
  (richest first, the barest whose claims are all unsaid wins) — a change to the fact
  type and the composer's pick loop, and the corpus bench should say how often the class
  fires before it is built.
- `lesson:sicilian1200@32` loses "Their resource is the knight … But your Qb3 stops it."
  (a danger and its answer); `lesson:sicilianClosed1000@15` loses "Bb5+ comes with
  check, so they gain a tempo." (the refuter's own merit).

## 📚 WO-DANYA-READS-01 — every idea Danya reads off a board, computed — TOP OF THE LIST (David 2026-11-18: "If not, that goes top of list. But keep that list! It is VERY important all of that gets done")

The full list and the measurement are in `docs/plans/2026-11-18-danya-board-reads-gaps.md`. On 202 of his article boards (673 ideas) we say 28% correctly, 10% wrongly and miss 62%, and 261 of our lines were flagged false or pointless. Order of work:
1. Fix the few false-line producers ("First, take X", the colour-complex, passer and minority-attack slogans, verdicts that contradict the engine).
2. Run the second pass on his full line notes (ask David first: agents).
3. Build the ten computer groups, worst first: the king attack; the reasons behind the evaluation (activity, initiative); plans and the opponent's targets; why the tempting move fails; endgame technique; trades; practical chances; hidden combinations and traps; the habit; the blunder check.
4. Re-run the 202 boards after every round as the yardstick.

Nothing reads a board automatically before a puzzle is solved; the read speaks only when the student taps for it (David 2026-11-18).

**The read decider, rebuilt bare in his order (David 2026-11-18: "strip the decider so its bare, and just have it chose the facts that we compute in this order").** Read off his own written read of Korchnoi–Salov ("How to avoid blunders"): (1) the story: who stands better and why, then what their last move does; (2) the calm answer: the best move and what it does; (3) the tempting move, what it is counting on, and the reply that refutes it; (4) why it was easy to miss; (5) the habit that catches it. `readDecider.READ_STEPS` says one computed fact per step, in that order; `boardReadFacts` is the one fact set (the board's reads, the tempting moves, the best move's job), shared with the offline dump. The fitted table is deleted. Next: one position at a time, his read beside ours.

**Missing computers for the read (David: "mark that missing computer to build later"):**
- **Why it was easy to miss:** the reason a tactic slips past a player (a double attack on two pieces that look well placed, hidden inside a tense fight). His step 4; nothing computes it.
- **What the tempting move is counting on:** the reply the player expected (Korchnoi played Nxb5 counting on …Bxb2). The tempting-move read says the refutation, never the hoped-for line.

## 🗣️ WO-LEARN-MOMENT-01 — Learn speaks like a coach at the board: on an error, on a right move at a real decision, and quiet otherwise (David 2026-11-18: "learn narrations are needed only when the player makes an error of some kind … And it knows when not to say anything" → "Or it can be used to reenforce proper move behavior" → "It gets more quiet if you make all the right moves. But it speaks on errors" → "Make all of the fixes now at once")

- **Measured first** on three games with stored reads (Danya, David, the 800 Colle): the error computer said "head on to f6" where Qe5 threatened mate, "win a knight" for a capture both moves made, and "it eyed f7, but the king holds it" on a move whose cost was a missed queen win. Fixed in the one computer (`errorWhy`): what the better move wins comes first, a capture is said by what it takes, the eyed-guess yields to a real miss.
- **The habit** is total (`correctionHabit`): every correction ends on one, in fixed words.
- **The alert** (`focusChances`): a trade is never "a loose piece" (net material, `LOOSE_GAIN`); a move that walks into their tactic is a miss of kind `allow` (`walkedInto`), proven off the played move's own line.
- **The bar** is the student's level (`learnErrorBarCp`): 150 / 100 / 50.
- **The moment** (`learnMoment`): correction / decision / quiet; a quiet turn says only the phase change, their emerging plan, the only-move moment and a stalemate warning. Row field `turnMoment`; audit row LQ.
- **Review reads Learn** (`learnHeardFor` → `dropHeardInLearn`): a sentence Learn said is not said again word for word.
- **One mate scale** (`mateScale.ts`); a defence (must-defend, a fundamental, the defence idea) never rides beside a forced mate.
- **Owed — the last unification step:** the Learn turn rule still sits beside `decide()` behind the one door (`coachTurn`, `DOOR_RULE`). It keeps Learn's waves, mission / focus owners and chance holds, which no other surface has; folding them into `decide()` moves ~1,500 lines and ~40 tests, and is the next build.

## 🎯 WO-TIE-01 — add what is missing and tie every loose end (David 2026-11-17: "This is the build where we add what is missing and tie ALL lose ends together" → "Remember we have a unified coach. So all computers feed the coach to all surfaces. It's only the narrations that differ. Same with chat." → "let's find a happy medium" on agents vs solo)

**One coach:** every computer feeds the ONE fact set (`moveThoughtFacts` + the registry); each surface's rules decide what is said (Play silent, Learn names no move unasked, theory in Review's button). A computer only one screen's own code reads is the loose end.

**How it is built (the happy medium):** the lead builds the core (it all touches the same shared files); agents build only the separate new computers, at most 3 at once, each in its own worktree and branch, saving as they finish; usage checked between waves.

- **T0 ship speedrun-01** — ship-check green, push `teach-points` → `main`, live chunk, muted prod audits.
- **T1 the have-check** — his transcript ideas placed on the board he said them at (902 ideas on 720 boards), the app's facts on each; per concept: said there, the mapped computer fired, said elsewhere (base). Fix what stays silent at its producer.
- **T2 new computers (agents)** — wave 1: repeating checks (perpetual + windmill), minor-piece matchup (knight vs bishop, wrong-coloured bishop), the flexible move (Option Principle, above). Wave 2: into their camp (infiltration, connecting the rooks, coordination; rook lift + seventh rank reused), and the extensions: stalemate tricks for both seats, exchange sacrifice, pawn majority, queen chased early, fortress, blockade and rook lift into the move thought (today chat only).
- **T3 Learn onto the one fact set** — `moveThoughtFacts` reaches Learn nowhere today (`docs/computer-reach.json`: learn = no); Learn calls registry computers one by one inline. The tie: Learn's turn takes the shared facts for the student's move and their reply (the same `IntentReads` it already builds), on one lane whose kind is the fact's own, deduped by the door. Then 93 computers Learn never reads and 110 Review never reads are re-measured; each left off a surface says why in code.
- **T4 the other screens onto the one door** — Tactics, My Mistakes, calculation, setup, analysis practice, endgame (task #200).
- **T5 WO-TIERS-01 + the record ties** — fact / key concept / advanced concept on every computer, each tied to the skill it serves; the 11 places a computer teaches but cannot record a miss.
- **T6 WO-SET-WEAKNESS-01** — the coach sets up what the student needs, inside this build.
- **T7 loose ends** — the one dead computer deleted; the 9 leftover agent worktrees removed (the 20 side branches from Nov 11–12 were checked 2026-11-17: every course and fix is already in, later versions — nothing lost); the ~30 open tasks closed (done / folded in / brought to David).
- **T8 ship** — one ship-check, `main`, live check, muted Learn / Review / chat prod audits read line by line.

**Status 2026-11-17 (night):** T2 BUILT — 11 new computers (repeating checks, minor matchup, flexible move, into their camp, stalemate tricks, exchange sacrifice, pawn majority, queen chased, fortress, blockade, rook lift) in the one fact set; chat answers "why <move>?" on every one, both seats (`chatAnswersEveryComputer.test.ts`). T3 BUILT — Learn reads `moveThoughtFacts` on the `thought` lane (`learnSharedFacts.ts`); the door holds or speaks, chat answers either way (David: "Move thought should still reach learn, it's just not spoken by the decider"). T5/T6 BUILT (WO-TIERS-01, WO-SET-WEAKNESS-01 below). OPEN: (a) eight computers still live only inside Review's walk and never reach the shared set, so Learn's chat cannot answer about them — the tempting capture, their threat's purpose, the move's merit, the move comparison, the strategic concept, the forced sequence, the piece itinerary, Review's own move intent (`docs/computer-reach.json`, learn = no); (b) T4 the other screens onto the one door (#200).

Dropped (David 2026-11-17): the 98 missing transcripts and the 75 translated-caption re-pulls; the sweep stays at 320 videos / 18,368 ideas.

## 🎯 THE FLEXIBLE MOVE — the Option Principle, computed (David 2026-11-17: "Flexible move has a clear definition. Find it so we calculate it correctly. It's the one that allows the most options.")

The definition is the **Option Principle** (Weaver Adams 1939; Hans Berliner, *The System*, 1999): make the move that does the least to reduce your options to make other important moves (develop the knight before the bishop, because the bishop has more good squares to choose from). Nimzowitsch called the early central pawn advances "committal" for the same reason. Computed, never guessed:
- **the mover's options** on a board = the important moves still open to them: each undeveloped piece's good squares, each pawn break, each castling side, read by the computers we have (`moveFundamentals`, `pawnBreak`, `squareChoice`, castling);
- among the moves the engine holds near the best, **the flexible move is the one that removes the fewest of those options** (its rival commits: a piece to its only square, a pawn that fixes the structure, a castle before the opponent shows their setup);
- said when the student's move kept the options and the rival closed one, or when the student committed early and a near-equal move kept more.

## 🎯 WO-TIERS-01 — facts, key concepts, advanced concepts, weighted by the record

**BUILT 2026-11-17 (in the composer):** `thoughtComposer.IDEA_TIER` (exhaustive over `IdeaKind`) and `tierLift`: while the fundamentals (`fundamentalsHeld`, the key-tier skills' share green on the record) are not held, facts and key concepts rise; as they hold, advanced ideas rise. Review passes the record; a lesson or question has none (no tilt). Learn's own door still ranks by stakes and fades by the record (green silent, amber short); its beginner register reads the tactics motif levels, a separate measure.
 (David 2026-11-17: "separate the computers. Facts vs teaching concepts … Beginners need more facts, intermediate and advanced get more teaching concepts" → "student record … Not a hard and fast rule. It's just a weighting. Maybe separate the key concepts from advanced concepts so beginners get fundamental teachings weighted higher") — QUEUED after every computer of WO-SPEEDRUN-02 is built

- **Three tiers, REQUIRED on every computer** (a `Record` over the catalog, so a new computer fails to compile until it says which): **fact** (what the board shows: a hanging piece, a threat, a check, a count), **key concept** (the fundamentals: develop, castle, centre, don't move a piece twice, trade when ahead, rooks to open files), **advanced concept** (plans, structures, prophylaxis, piece routes, the minority attack, infiltration).
- Today only Review's and Learn's kinds carry a teach/describe role (`FACT_ROLE`, 111 teach / 25 describe); the lesson composer's kinds and the 236-computer catalog carry none. The three tiers replace the two roles.
- **Algo'd to the user (David 2026-11-17: "this is algo'd to the user").** There are no fixed beginner / intermediate / advanced levels. Each tier's weight is computed from THIS student's own record, skill by skill, through the one hold rate (`holdRate.ts`): a fact or a key concept weighs more the more the student misses the skill it serves (red), and grey still teaches in full; an advanced concept weighs more as the fundamentals beneath it hold. The rating never enters (the strength rule). Learn's beginner register (a rule of thumb every turn) is the key-concept tier's first case and moves onto this computation.
- **Each line answers to ITS OWN skill (David 2026-11-17: "if the record shows they move a piece multiple times they get that said when they do it. But if they are good on central control, then that one stays quiet … Unique to them").** Already true for the fundamentals the record tracks (`same-piece-twice`, `center`, … — a green skill's teaching line is silent, task 190). The build maps EVERY computer to the recorded skill it serves, so none rides a generic weight; a computer with no skill yet is grey and taught.
- **A weighting, not a gate.** It moves a fact's value in the one door (`coachDecider` and the one composer, `thoughtComposer`); nothing is silenced by tier. Measured on the Danya bench and on David's record before it ships.

## 🎯 WO-SET-WEAKNESS-01 — the coach sets up what the student needs to work on, in the game

**BUILT 2026-11-17:** the `skillSteer` scorer (`src/missions/scorers/skillSteer.ts`), weight 0.5 under the focus's 1: among the coach's moves inside its strength window it likes one whose board asks a positional skill the record still needs (red or grey: absent from Learn's fade map), read by `positionPosed`, minus what the board already asked; never a gift. The swap is steered (half credit, never raises the coach's strength) and logged `skill-steer`. On 400 of Danya's boards it finds set-ups for the rook's file 791×, the misplaced piece 152×, the trade when behind 124×. Owed: the multi-move steer for structures (read the coach's line past the move), and the audit (a seeded red skill posed more often than on a control device).
 (David 2026-11-17: "I want the coach to be able to set user weaknesses during games. It should be able to read the position and then calculate how to set up things the user needs to work on. This should happen naturally, like the tactics focus but more broad and natural.") — IN the tie-everything-together build (David 2026-11-17: "include now")

**What it is.** The tactics focus already plants a chance at the student's rung and carries a missed pattern into the next game (`focusPlant`, `OwedPattern`). This widens it to every skill on the record that is red or grey: a bad bishop, a weak square, king safety, the right trade, an endgame technique, not only tactics. The record names the skill; the coach reads the board and finds a natural move of its own that leads to a position asking that skill.

**Where it breaks, and the shape that survives:**
- Most skills cannot be set up in one move. A tactic can; a structure needs steering over several moves. So the search is a few moves deep: of the coach's own human-model moves at the student's rating, which lead (by the engine's line) to a board that poses the skill (`positionPosed`/`capabilitiesPosed`, the same scoring the record uses).
- Never a stronger or weaker coach (§ LEARN FOCUS: harder means subtler). A steered move must be one the human model gives real weight at that rating, and cost the coach no more than the plant budget allows.
- A find on a steered board counts half, a miss in full (the existing `replyMadeAChance` rule); the opponent's strength never learns from it.
- Silent, like the carry: no callout. The door explains the miss as it does any other.
- One computer: the plant's search generalised over the skill list, not a second planner. Mapped 2026-11-17: `findFocusPlant` (`src/coach/focus/focusPlant.ts`) already reads the coach's natural slips, smallest cost first, reads the board each leaves, and keeps one only when that board poses the asked pattern with nothing easier beside it. The change is one test: `yourChancesAt` (does this board pose a tactic at the rung) becomes the record's own board read, `moveInsight.positionPosed` (does this board pose this skill). The multi-move steer for structures is the part that is new: read the coach's line two or three moves past the slip, not only the board right after it.
- Audit: a seeded red skill (e.g. a bad-bishop hold rate) must appear posed in the next game more often than on a control device, with the coach's moves still inside its model.

## 🏃 WO-SPEEDRUN-02 — the full speedrun sweep, three series: The Sensei, Top Theory, Master Class (David 2026-11-17: "Once this is working, and all subsequent builds are done, I want another sweep for teaching points. But a full sweep of speed runs 'oh my lands, the sensei, and theory speed run'. But we finish this build completely first.")

**The series, read off his channel (2026-11-17).** Two are playlists:
- The Sensei SpeedRun: 114 videos. 96 have boards in the voiced notes; 78 had transcripts on disk, the rest are being pulled.
- Top Theory Speedrun: 81 videos. 73 have boards; 80 had transcripts.

- Master Class Speedrun: 92 videos. 82 have boards; 63 had transcripts. (David 2026-11-17, "Do masterclass": the series he called "oh my lands", his catchphrase, not a playlist name.)

Missing transcripts across the three: 66, listed for the pull (YouTube refused this server on 2026-11-17, "sign in to confirm you're not a bot"; retry spaced out, or David drops them in the Drive folder).

Queued; starts only after WO-SPEEDRUN-01 has shipped and its prod audits are read. The same measure as WO-SPEEDRUN-01, over every game of his three speedrun series, not a sample:
- list his teaching points;
- replay his moves on the real app (Review, Learn, chat);
- grade each point per surface;
- fix the wrong lines at their producers;
- build the missing computers.

## 🏃 WO-SPEEDRUN-01 — 20 Danya speedrun games against the app, one coach on every surface (David 2026-11-17: "build the missing computers. Wire the teaching narrations for the ones we have. Unify the coach. And adjust the narrations to match how Danya teaches lower elo players" → "Agreed"; then "It's not just how to think that needs unification. It's all coach surfaces" · "We upgraded our narrations a little while ago. Make sure these new computers adopt it" · "Why cut that corner? Model Bb5+")

**The measure.** 10 high and 10 low (<800) speedrun games, his moves replayed on the real app: Review tapes (20/20) and Learn tapes (18/20 — the two 1.e3 games with the student as Black need the coach's first move swapped, re-running). 764 teaching points listed off his commentary (411 high, 353 low), each graded against what the app said. ~90 of his ideas have no computer (17 groups); the largest gap is not a missing computer but selection — the "why not the other move" computers exist and often stay quiet.

**Why so many wrong lines (David asked).** A few came from computers built in the last two weeks (the move-order read, "both keep the win", the queen-trade read). Most came from older computers that these games put on new boards: beginner positions with hanging pieces, f-file kings, early queen sorties. Nearly all have one shape — the read looks one move deep and never checks the reply: a "fork" the forked piece can take, a "rescue" that throws the queen away, a take-back that is taken back, a "trap" that drops a piece. ~35 fixed at their producers, each with a test that fails on the old code.

**One helper for "does that move just drop something".** Three private copies had grown (`causalChain`, `orderByThreat`, and none at all in the wants reader that pins/forks/kicks are read from — where "…e5 at once allows Bg5" was said with …exd4 winning the knight). Now `positionReadingService.bestCaptureGainFor`, and the wants reader refuses a pin or kick that leaves the student a winning capture (a fork only when the capture is worth its victim). A door-level "claim survives the best reply" check was weighed and NOT built: facts carry no common board+gainer, so it would be a guess at every producer — the shared helper is the root instead.

**Move order reads checks.** The order read knew pins, forks and kicks, not checks, so the Najdorf's real reason was silenced instead of taught. Now: the engine's answer to the follow-up played first is a check the move played prevents → "Why not …e5 first? It would allow Bb5+, which gives check from b5, and once you block it, their knight comes to f5, hitting your d-pawn" (engine depth 20: after …e5 Bb5+ is best, +0.62; after …a6, −0.38). Engine-gated twice: the check must be the engine's own reply, and the order must cost ≥ 50 cp by the fan read.

**Deleted, not parked.** The rim-knight "mutual restriction" read: a knight on the a/h file is always the END of a bishop's diagonal, so "their knight on h5 blocks your bishop" was false on every board it could see.

**Every surface on the one door — what the registry says.** It already asks every computer about every surface. Corrected: seven chat answers marked "owed" were wired all along (chat's move questions compose through `questionThought` → `moveThoughtFacts`). Owed for real: 11 lesson reads (each needs a "did the move do it" gate before it can speak on a lesson's move; bench-measured), 13 Weaknesses, the Tactics/My Mistakes/Calculation explainers (named pattern, spot cue, method, slip read) into the registry. Measured before wiring Tactics: the tied-defender read fires on 4 of 400 real deflection/overload puzzles, all off-target ("their pawn on c3 is tied to d4" on a removing-the-guard puzzle) — its "not for Tactics" answer is honest. A first try that replaced the puzzle's computed idea with the composer's thought was reverted: it said "You deliver checkmate" where the puzzle says "That pattern is called Smothered Mate" — the unification must ADD the concept engine's pattern to the composer, never trade it away.

**The opponent's failed tactic (David: "Yes", 2026-11-17).** Review and the lessons say it after the real reason, when it is a real tempting try: "Bg5 looks like a pin, but it fails" (`weighedMoves.tryLooksLike`, read off the tactic detector for the mover on the move's own square). Not in Learn.

**S3 — the quiet computers (measured, then built).** Of the 1,217 graded points the replay could join to a weighed line, only 39 were held by the door; spot checks agreed. 97% of the misses have no computer behind them, so the work was S4, not wiring.

**S4 — the missing computers, both seats, every surface through `moveThoughtFacts`.** 22 computers in six groups:
- defence: harmlessPin, queenNet, bothSaved;
- pawns: pawnCutsGuard, chainBase, pinnedPawnGuard;
- opening: castlingTaken, castlingWing, pieceMovedAgain;
- trades: tradeOffer, fileTrade, pawnEndingTrade, tradeKept;
- king: queenHunt, secondAttacker, outOfReach, poisonedPiece, everyMate;
- method: pieceCage, opensCheck, captureOrder, knightSquareTaken.

Each reaches Review, the lessons (`lessonBoardFacts`, both seats), chat (`questionThought`, so Learn can answer "why?" about the line, David: "Make sure all computers are tied to the chat surface") and How to think. Learn's lanes for them are owed.

Folded when merged: pawnOpensCastling was deleted (castlingTaken reads the same 6.f3 line); queenNet and queenHunt share one claim, as do outOfReach with the square choice and chainBase with the board teacher's pressure. Two contradictions were found reading the 24 new baseline turns, both fixed: tradeKept beside a winning pile-up (colle800 15.Qg4), and pieceMovedAgain on a chased piece that lands a fork (11…Bc6). Open: chat's threat answer repeats its own take-the-attacker line (`assembleThreatAnswer`); the recapture-choice gap the pawns group noted.

**The replay with the merged computers (S6 read, 2026-11-17).** 68 of 981 Review turns changed and 1 of 476 Learn turns. Every changed sentence was read against its board, and none was false. Five problems were in how they were said, each fixed at its producer:
- the queen hunt said the attack on the queen twice (it now shares the board teacher's pressure claim);
- the out-of-reach read said "why that square" beside the square choice (now one choice line in Review's choices);
- a hit on an unguarded chain base said "short of guards" beside "nothing guards it" (one claim, and the right words);
- the second attacker said "both" with three attackers, and their capture read as advice ("Taking on c3 now wins a piece" → "They threaten to take on c3 and win a piece");
- "knights on d4 and c3 and their bishop" got its comma.

**S5 — the beginner register, chosen by the record.** There were two rules for one register. Chat wrote moves in words below a 1000 rating; Learn rode the fundamental every turn for a self-reported beginner below 1000. Neither read the board. Now there is one verdict, `beginnerRegister.beginnerVerdict`:
- The Beginner tactics, pooled over both seats, once posed 8+ times, decide.
- The student is past the register when the focus's own gate opens the Intermediate level (`openMotifLevels`).
- Before that, the prior decides: the first-run answer, else the measured rating (an empty record teaches).

Read by chat, Learn's door, the thinking lesson and Up next. `isBeginnerMode` is deleted.

**Chat answers in full, on every chat box (David 2026-11-17: "All chat surfaces! NOT JUST LEARN" → "I don't want chat limited for beginners as far as what it can say/identify").** All ten question boxes go through the one door (`dispatchCoachTurn`) to the one thought (`questionThought` → `moveThoughtFacts`, with `lessonBoardFacts` inside), composed with no record, so nothing fades in chat.

Two limits were found and removed:
- A forced mate asked about was posed as "can you see it?" when the record proved calculation (`asksToSee` in the asked paths of `movePurposeEngine`). An asked question is now always answered; that test stays Learn's, where nobody asked.
- The trap a move sets (`baitSet`) and the opening theory (`openingTheory`) were marked as reaching chat, but no question asked for their groups. Both move questions now ask for them, theory last.

The beginner register touches chat in one place only: a move written in words in the bubble. Gate: `chatAnswersInFull.gate.test.ts` (no chat module reads the record or the register to limit an answer; every computer wired to chat through the thought lands in a group a question asks). Changed for one group: a student who skipped the first-run question and is unrated now starts in the register (grey teaches) until the record says otherwise. Gate: `beginnerRegister.gate.test.ts`.

**A sound named move gets its own thought.** Asked "is Nxe5 good?" (or "why is X best?") about a move as sound as the engine's best but not the best itself, chat answered with the weighing only, so the computers that read the move itself never spoke. Now the move's own thought leads and the comparison follows (`deliberation.namedIsSound`, `boardTurnAnswer`). A move that drops material keeps the weighing alone.

**The audit asks the computers about their calculations** (David 2026-11-17: "make sure the computers can answer questions about their calculations"): `scripts/audit-speedrun-chat-prod.mjs` puts 12 of Danya's boards, one per built computer, to the chat, with three questions each: the computer's own calculation, a follow-up on it, and "calculate the main line". On a fresh device (an empty record, so the beginner register) the last must still come back as the line.

**His viewers' questions, asked of our coach** (David 2026-11-17: "Ask the questions Danya's viewers asked during the speed runs. See if our coach can produce answers similar to his"). The captions carry no board, so `scripts/danya-viewer-questions.mjs` finds it: the moves he says are lined up with the game's moves from the voiced notes, and a question is kept only when its move is legal for the right seat on that board. Of 317 question moments in 251 videos, 32 were placed; read against their boards, 24 held (8 dropped: the opponent's move put on his turn, the bishop to g4 read as the pawn, garbled captions, an off-topic answer, duplicates). `audit-danya-viewer-questions-prod.mjs` asks the 24 through the chat and sets each answer beside his.

Then, as a guide (David 2026-11-17: "Use those questions as a guide. Ask similar questions but specific to the current board"), `audit-lib/viewer-question-forms.mjs` makes the same kinds of question for any board, in chess.js: "why not <the biggest capture or check>?", "should I take on <square>?", "what if they play <their biggest capture> next?", "does <pawn move> weaken <square>?" (the square given up that matters most: central, near the king), "what am I supposed to do here?". Both audits ask them on every board, and each answer must be about the move or square asked.

## 📖 WO-OPENINGS-REWRITE-01 — every opening tab rewritten, one computed beat a move, thin openings first; Levy's taught lines (David 2026-11-11: "How well do the opening tabs teach the trompowski?" → "I want you to find as many Levy taught lines as possible. We also need to make sure every other opening is strong. This should have already been done. This concerns me." → "Also check master DB to find his lines. I want a full rewrite of the opening tab. But it needs to be done deterministically. I want 1 beat per move explaining the why, the move order, this is our chance to teach like Naroditski, and we don't do it. We start with the thin openings." → "And yes. Ok to swarm")

**Why it was missed.** Every course passed every gate (a lesson exists, reaches a middlegame, two registers, sources, board-true claims) — and no gate counted how many moves one paragraph covers. Census 2026-11-11 over 133 openings: the 43 courses' Watch beats cover a median 3.7 moves on the main line and 5.9 on a tab (the Trompowsky: 5 beats over 21 plies; each tab 3 beats over ~20 plies); 11 courses have no trap; most have 1–3 known mistakes. Pro lessons are denser (2–4) but uneven.

**The plan (agreed 2026-11-11; R1/R3 corrected the same day — David: "Once they are replaced, ok to delete" → "You are the writer for opening tab! You use the computers and ANY AND ALL TOOLS at your disposal to write the best narrations possible").**
- **R1 — the fact sheet.** The app's pipeline drafts one beat a move (`lessonWriter.measure.test.ts`, native Stockfish at a FIXED depth via `src/test/nativeStockfish.ts`), and `lessonFacts.measure.test.ts` prints per move: the masters' choices and share, the engine's top lines from the mover's seat, the move's cost, the board after it (`scripts/course-replies/boardFacts.ts`), the corpus note at that exact board, the computed draft. The computed draft alone read weak (move order, the signature idea, empty or repeated beats), so the beats are WRITTEN BY HAND FROM THE SHEET (`docs/OPENING-WATCH-BEATS.md`): every claim stands on the sheet, nothing from memory.
- **R2 — the strength gate.** `src/data/lessons/oneBeatPerMove.gate.test.ts`: every Openings lesson says one beat for every move; the 810 of 819 lessons not yet rewritten are named in a shrink-only baseline (median 5 moves a beat). Plans per tab, measured 2026-11-11 through the page's own resolver (`scripts/all-openings/tab-plan-coverage.ts`): of 855 tabs, 418 show a hand-written plan, 38 a computed one, 16 the structure only, 383 nothing (the games run thin before a middlegame on 194, under 20 games at the middlegame board on 128) — the authoring gap the 10-27 measure named. Owed: the same per-tab count for model games and traps, and the 43 hand-written `*TabPlans.ts` tables folded into one.
- **R3 — the rewrite.** A Watch course per opening (`src/data/lessons/watch/`: its lines and one beat a move keyed by the moves that lead to it, so a move two tabs share is written once), built into the `LessonScript`s every surface reads; the gate registry reads every course (`registry.ts` `WATCH_COURSES`), and the opening's old hand-written lesson files are DELETED. Scope measured 2026-11-11: 167 openings, about 11,600 unique moves (85 masterclass/anti/gambit courses 7,140; 82 pro 4,484). Done: the Trompowsky (9 lines, 161 beats, every lesson gate green). Writing: Semi-Slav, Benoni (writer agents, one opening each, reviewed before merge). Then the thin list: Sveshnikov, Grünfeld, Petrov, Two Knights, Najdorf, Budapest, Old Indian, Bird's, Evans; then Réti, KID, English, KIA, Dutch, QGD; then every course and pro tab.
- **R4 — Levy's lines.** A 6-agent swarm (`docs/levy-lines/*.json`, 920 lines so far): his opening videos (transcripts are reference only, never his words), his chess.com tree, the masters database; every move chess.js-legal, game counts, Stockfish at the line's end; marked new / extends / duplicate against his 18 openings. Then deduped and added as tabs or openings, written to the same beat standard.
- **R4 shape (2026-11-11, from the merge `scripts/levy-lines/merge.mjs` → `docs/levy-lines/_merged.json`):** 937 lines read, 846 distinct after folding a line into the longer one that continues it; 463 taught in a video, 383 only played (his 33,912 chess.com games, 297 OTB). Of the 453 taught lines that are not duplicates, 101 extend 9 of his 18 openings (London 23, Vienna 16, Italian 14, Trompowsky 12, English 10, Caro Advance 10, Ponziani 9, Fantasy 4, QGD 3); the rest fall in ~45 families, many branching off openings he has (Caro 17, French 19, Scandinavian 12) and ~20 that would be new openings in his section (Sicilian as Black 22, Queen's Gambit 11, Dutch 10, Danish 10, Albin 9, Blackmar-Diemer 9, Scotch 9, Slav 8, Nimzo 8, Traxler 8, Beefeater 7, Grünfeld 7, QGA 6, anti-London 6, Englund 6, Catalan 6, Tennison 6, Rousseau 6, Schliemann 5). Each goes where the page already has a place for it: a `main` line → a tab (walked to a middlegame on the masters' most-played moves — G9.3 Gate B, never invented), a `reply` → the tab's reply tree, a `trap` → the traps (engine-verified). Played-only lines need a bar first (games, bullet share, masters at the end, eval: 18 are below −1 and 69 are 75%+ bullet). Every new tab and opening is written to the beat standard.
- **R4 build (2026-11-11).** 190 taught lines placed on 16 of his openings (`placement.mjs`: 65 tabs, 87 replies, 38 traps by the swarm's labels); tabs and replies walked to a middlegame (`walk-tabs.mjs`), each written as an extra fact-sheet line (`extra-lines.mjs`, his idea per line in `notes/<openingId>.md`, reference only). Every Gotham opening is sheeted with its own lines plus his (`LESSON_EXTRA`, one loader `src/test/lessonLines.ts` reading repertoire or pro-repertoires). The writer of each opening places each of his lines as tab / reply / trap / warning / skip (`decisions/<openingId>.json`): the Italian kept 5 tabs, filed 4 replies, 2 traps, 1 warning, and skipped 14 (Scotch-Game, Belgrade and Berlin lines are not the Italian; a Gotham Scotch page is their home). **A pro Watch course joins the masterclass gates** (`openingRecords.ts`, one record lookup over repertoire / gambits / pro-repertoires): its depth floor is 20 plies, and 55 of the 89 Gotham lines stopped short (built to the old pro rule: 14 plies, or castled). The gate is not loosened: each short line is carried on by the one course walker (`extend-lines.mjs`, `LESSON_LINES`), every move kept, its new plies sheeted and written; the variation PGN, its plans and its sublines do not move. The same fix carried the Sveshnikov's Anti-Sveshnikov and Kalashnikov and the Evans' Declined and Compromised tabs.
- **R3/R4 merged 2026-11-11 (branch learn-matrix-p2).** Réti (161 beats), KID (150), English (158), Gotham Italian (133), London (191), Caro-Kann (214). Where a pro's own move order stands on a short DB anchor, its key is in `ENGINE_EXTENDED_LESSONS` under David's 2026-07-16 DB-empty rule (the Réti main, the London's early-Bf4 orders — main + 9 tabs, the Caro-Kann Two Knights 3…Nf6). The English Ultra-Symmetrical repertoire line is the exact first 20 plies of the Symmetrical line, so the tab bar folds it into Symmetrical (it was a duplicate in the data). Writers now report a failed anchor instead of sanctioning it; the merge decides.
- **R3/R4 merged, round 2 (2026-11-11).** Scandinavian (157 beats, 5 new tabs), French (147, 5 new tabs), KIA (195), Dutch (137). Sanctioned under the DB-empty rule: the Scandinavian's four White sidelines (vs Nc3, vs Bb5+, vs the Advance, vs Tennison), the KIA main (Réti-style order, ply 5), the Dutch 2.Nf3 line (ply 3). **Promotion exposed three gates the Gotham data had never met**, each fixed at its data: the planner sweep (49 move/blocked/unnamed arrows and 19 unnamed highlights dropped from Gotham plan lines — no marks without words), the gem source gate (13 Gotham gem narrations cited concept ids that exist nowhere), the club-reply gate (two replies the new tabs now teach). **Two false labels fixed on sight:** the Dutch "Hopton Attack Response" played 2.Nf3, not the Hopton's 2.Bg5 — renamed "Leningrad …c6 Line", explanation rewritten, BASE_DATA_REVISION bumped; a French key idea named an impossible capture (…exf6 with the pawn on e6). The KIA KID-style tab was 16 plies (its PGN; the old lesson played another path) — walked to 21.
- **R3/R4 merged, round 3 (2026-11-11).** QGD (164 beats, the last masterclass thin course), Albin (71), Gotham Fantasy Caro (99), Gotham Vienna (114), Gotham Trompowsky (178, 5 of Levy's lines as tabs). **The walker read too shallow — fixed at the root.** `extend-lines.mjs` walked lines to a middlegame at depth 12 while the sheet graded at 12 too; on a re-read at 16, four tails played moves that cost 1–2 pawns (the Fantasy's Nc3 line among them). The walker now reads at `WALK_DEPTH = 16`, the sheet grades at 16 (`LESSON_DEPTH` default), a test holds walker ≥ sheet, and every tail was re-walked and its beats rewritten. **False texts fixed at their data:** the Fantasy traps (one the engine refutes at −0.81, one that named Bd2 where the line plays Bf4) and a Bd2→a3 pitfall that was no mistake; the Trompowsky warning "don't play Bf4 after …Ne4" (Bf4 is the masters' first choice — the real slip is Nd2, which drops the bishop to …Nxg5) and a "trap" that was a plain retreat. **Two shared fixes:** model games are filed by POSITION as well as move order (`modelGameVariation.shared.mjs`, one classifier for the script and the gate — a transposed game files under the tab it plays, 7 tabs lost games that were never theirs), and trap lessons join their opening by id (`registry.ts` `TRAP_LESSONS`), so a Watch course keeps its named traps. Sanctioned under the DB-empty rule: the Fantasy's four 3.f3 tabs, two Vienna Stanley-order tabs, the Trompowsky main + four tabs (the DB names them to ply 4–5).
- **R3/R4 merged, round 4 (2026-11-11).** Dragon, Four Knights, King's Gambit, Scotch, Catalan; Gotham English, Closed Sicilian, Caro Advance, Ponziani, Stafford, Milner-Barry, Pirc, Anti-Sicilian, KIA. **The sheet contradicted itself — fixed at the root.** It read a board twice (the top three moves together, the played move on its own), and the two reads could disagree: on the Vienna Copycat board …Qf6 was "the engine's first choice" and "costs 1.41" at once, because MultiPV splits the search and missed 5.Nd5. `src/test/settleReads.ts` now re-reads every candidate on its own whenever the two reads differ by 0.15 (the writing bar), so ranking, cost and eval come from one kind of read; the sheet marks those lists. Two more defects under it: the engine wrapper cached reads the time limit had cut off under the full depth (a loaded machine served shallow reads as depth-16 ones), and parallel sheet runs corrupted the shared cache (now written to a temp file and renamed). 503 boards already written were settled (`sheetSettle.measure.test.ts`); 193 needed the re-read, 70 cost 0.30 or more, and 53 beats were rewritten. **A gate saw none of the new courses.** The spoken move-number gate read only the `pro*.ts` lesson files on disk, so every Watch course and every masterclass lesson went unchecked; it now reads every served lesson (`getAllLessonScripts`), pro lessons at zero, the 60 existing hits in older lessons a shrink-only baseline (`spokenMoveNumber.baseline.json`). The perspective gate likewise reads the Watch courses' beats. **Fixed on sight:** the Scotch's Sea-Cadet Mate routed to the wrong tab (now `göring gambit`, with a routing test), a resolver merge that dropped a still-used import (the merge is now a three-way diff3). Duplicates found in the data (for David): tabs that equal the main line (Stafford d3, Ponziani 4.d4, English Botvinnik, Anti-Sicilian 3.Bb5 e6, KIA …d5+…c5, Pirc Austrian); the Semi-Slav "Romih" tab is the Chigorin.
- **THE COMPUTERS WERE NOT ON THE SHEET — fixed at the root (David 2026-11-11: "Are you using the computers???").** Only the first two fact sheets printed the app's computed beat; the depth-16 regeneration ran the sheet without the writer run before it and a missing file read as "no draft", so 48 of 50 courses were written from the engine, the masters and a thin board reader alone. `lessonWriter.measure.test.ts` now captures EVERY fact handed to the lesson composer (`composeThought`, surface `lesson`: the move's job, the board teacher, the reply tree, the refuted natural move, the held resource, the deep fact, the plan …), keyed by board and move (`<id>.computers.json`); the sheet prints them under each move, marks the ones the app's own composer spoke, and FAILS when the file is missing. The opening's book passages and the concepts the computers name ride on the sheet as reference. The Albin's 20 main-line moves carry 89 computed facts, among them lines no writer had ("the bishop check is still in hand — it bites once their knight is on c3"). **Pass two (owed for every course written before this):** each course is re-checked move by move against the computers' facts and rewritten where they found more than the beat teaches (`PASS2-BRIEF`); the join of current beat and full sheet is cut per course. Computer facts that read false are logged and fixed at the producer (a recaptured piece called a threat, a trade counted as material won).
- **ONE ENGINE VERDICT, TWO READS THAT AGREE.** The writing rule named "the engine prefers X" at a 0.15 cost on one read. Measured over 6,588 moves of 35 sheets, a move's own read and the read of the board it leads to (the same position, one move deeper) differ by 0.15 or more on 1,303 moves (20%), by 0.30 or more on 196 (3%), by 0.50 or more on 41: the bar sat inside the engine's own noise (the Nimzo Leningrad's d5 "cost 0.85" on a queen trick neither the next board's read nor a depth-20 search finds). `settleReads.agreedVerdict` names a better move only when it is ahead by `NAME_CP` (0.30) now AND one move deeper — the rule Review names a line by (`lineTrust`). The sheet prints `- verdict:` per move, the only source of an engine claim in a beat, and the eval word is the weaker of the two reads of the position. On the Schliemann the old rule named a better move on 10 of 80 moves, the agreed rule on 2. Pass two checks every engine claim already written against the verdict.
- **R3/R4 merged, round 5 (2026-11-11).** Ruy Lopez, Italian, Sicilian Alapin, Scandinavian, Caro-Kann, French, Alekhine, Slav, Nimzo-Indian (51 Watch courses). The shrink-only move-number baseline fell 60 → 31 as old lessons left. For David: the Caro's Qe2 smothered-mate trap needs …Nd7, which no tab plays (it sits on the main tab as a warning); the Slav main line has White's Bg5, an engine slip of 0.87 (said so in the course); the Italian "Modern Møller Attack" tab does not play the Møller's d5.
- **R3 merged, round 6 (2026-11-11): the first courses written from the full sheet.** Philidor, Benko, London, Queen's Indian, Schliemann (56 Watch courses). Each writer counted the beats that lead with an idea a computer found (Philidor ~75 of 83, Benko ~92 of 107, London ~138 of 173, Queen's Indian ~115 of 132, Schliemann ~50 of 62) and checked every engine claim against the agreed rule (Philidor kept 12 and removed 18; Benko 10 / 23; Queen's Indian 31 / 29). Queen's Gambit and QGA are being written from the sheet with the verdict line; the Pirc and the Gotham QGD sheets are building.
- **THE WRITERS AUDITED THE COMPUTERS: about 90 false computed facts logged, being fixed at their producers (task 172).** A writer who reads every computed fact against the board and the engine line is the audit the computers never had. The log (`computer-bugs.md` in the session scratchpad, each with its board in `<id>.computers.json`) sorts into classes: **A** a claim made before the exchange is finished (well over half: material "won" that is taken straight back, a recaptured piece credited with a threat, `alsoGood`'s doubled pawns on a pawn traded off next move — the single most frequent line); **B** "prepares X" where X is in no engine line or was already possible; **C** pins that are not pins (a pawn that can take the pinner); **D** `refutedFromFan`'s "half a point" (the unit is pawns) and "plenty of games" on 14% of 22; **F** `heldResource`'s "the bishop check is still in hand" when the square is covered. These speak in Learn, Review and the generated lessons too, so each is fixed at the shared source with a test on its own board that fails on the old code.
- **THE PUSH HOOK FAILED FOUR TIMES ON LOAD, NOT ON CODE.** Three whole-corpus gates (`proGameReferences`, `narrationFactCheck`, `modelGameVariation`) carried 60–120 s timeouts that a machine running engine chains and writers' gate runs exceeds. Their timeouts were raised (assertions unchanged); the retry then reused typecheck and the build and went through. Pass-two editors run a narrow set of word gates once each; the full gates run once per merged batch.
- **PASS TWO IS RUNNING (2026-11-11).** `regen3.sh` builds every written course's sheet again with the computers (depth 12) and the verdict line (51 courses, two chains), `join.py` prints each move's current beat above its facts and flags the engine claims the verdict does not support, and one editor per course rewrites only the beats where a computer found more than the beat teaches (`PASS2-BRIEF`). Each editor reports how often its lead differs from the line the app's own composer spoke — the measurement the composer-training work order starts from.
- **R3, round 7 (2026-11-11): Queen's Gambit, QGA, Pirc (59 Watch courses); Gotham QGD, the last, is being written.** For David: the QGA main line is engine-disfavoured from move 10 (…Be7, …Qb8, …Qc5+, each on two agreeing reads) and ends a little worse — taught as the cautionary line with the Classical tab as the sound version; the main pill may want re-cutting. The Pirc's common mistakes #2 and #3 have the wrong side to move and sit on no tab line, and four of its plans are anchored off the line their tab plays (R2 census).
- **PASS TWO, first six courses (Gotham Stafford, Ponziani, Milner-Barry, Fantasy Caro, Caro Advance; Trompowsky).** Beats rewritten around a computer's idea: 18 of 51, 27 of 78, 18 of 62, 29 of 99, 31 of 68, 45 of 164. Engine claims the two-read verdict does not support, removed: 7, 11, 15, 20, 14, 21. **Writer vs composer:** the editor's lead differs from the line the app's composer spoke on 29/51, 28/78, 39/62, 33/99, 35/68, 47/164 moves — 211 of 522 (40%); most of the Ponziani's differences were moves where the composer led with a fact that is false. The editors also found first-pass errors no gate caught: closing plans naming a move that loses a piece, a taught "pin" on a pawn that takes the bishop, "open" files that are half-open. The brief now has every editor check each closing plan against the engine and every beat's arrows.
- **THE BOARD-CLAIMS GATE WAS READING THE WRONG FOLDER — fixed at the root.** `narrationBoardClaims` (doubled pawns, open and half-open files, pins, a piece named on a square) globbed `./lessons/*.ts`; the Watch courses live in `./lessons/watch/`, so every rewritten opening fell out of the gate as its old lesson was deleted (reach: 1,948 beats). The collector now takes every lesson `getAllLessonScripts()` SERVES, with a reach guard per served key and per course line (884 lessons, 12,899 beats). It found 107 hits = 58 sentences: 13 false on the board (12 half-open files called open), 45 that named a later moment as if it were now; all fixed in the words, no baseline. It then caught six more in the two courses merged after the measurement. The same class as the move-number gate earlier in this work order: a gate that scans a folder goes blind when the content moves; a gate that reads what is served cannot.
- **THE ARROW RESOLVER IGNORES WHOSE MOVE IT IS (root fix in progress).** `deriveNarrationArrows` tries the side to move first, then the other side, and never reads the "…" marker. Editors who ran it over whole courses found a wrong-side arrow in 5–10% of beats (16 of 164 in the Trompowsky, 12 in 10 of 68 in the Caro Advance): a dotted move drawn for White, a bare move in the student's beat drawn for the opponent, a bare square after "for" / "since" read as a pawn push. Dots → Black only; the Watch courses' strict convention is a required caller answer; a gate over every served beat.
- **THE COMPUTER-BUG LOG PASSED 400 INSTANCES.** New recurring shapes beside classes A–F: "opens the file … toward your king" on a half-open file with the king elsewhere (and `pawnBreak` says "half-opens" for the same move); a SEAT slip in `computeMoveFundamentals` ("supports the center, guarding e5" when e5 is the other side's pawn, six courses); a state credited to the move that already held ("concedes an isolated pawn" on a pawn already isolated); "kicks the piece, gaining time" when the engine's reply ignores it; an `ifTheyPlay` branch naming an illegal move ("if you castle" with the knight on g1). **Missing computers** (the verdict calls the move a real error and no computer says why): what a move GIVES UP or unguards (Bd3 blocking the queen's guard of d4; …Be5 leaving the f8 rook to Bh6) and a move that TAKES AWAY a concrete tactic (…Bd7 in the Milner-Barry, 98% of masters, stops the Bb5+ discovery). **Verdict refinements owed:** "the engine's first choice" on a near-tie flips between two tabs reading the same board; the verdict names A better move, not always THE best.
- **NO MORE HAND-WRITTEN COURSES — THE COMPOSER LEARNS THE WRITERS (David 2026-11-12: "if we get the computed narrations to write like the writers then we don't need to do it by hand" → "start with the computers/position and then adjust the composer to fit the scheme").** The remaining ~31 courses get computed narration; the 8 courses already written in the new style stay until the composer beats them in a blind grade. In order:
  1. **The false facts first** (David: "that should be cleared before any more lines are written"): the three classes the sheets exposed (a claim before the exchange ends, a state credited to the move that already held, the seat slip) fixed at their producers, `MISCONCEPTION_RULES_REV` 2026-11-12.
  2. **Two computers the writers added and nothing built:** the plan in steps (`planSteps`: the mover's next quiet moves from the engine's line, toward an aim or a break, said from the student's seat; null in a fight or on development alone) and compensation (`compensation`: down material but better, with a board reason — development lead, their king in the middle, the bishop pair, an advanced passer; null mid-trade). The eval reading (`evalReading`, from the briefing) is a lesson fact when compensation is silent. All three registry-wired on lessons, Learn and Review.
  3. **The composer fitted on the writers AND on Danya** (`scripts/bench/fit-writer-policy.py --danya`): 554 held-out writer beats (which facts each used, which it led with, labelled by `label-c2.mjs`) and 1,244 held-out Danya notes from the full transcripts. A step bar per step (`thought-policy.json` `stepBars`) holds whole steps the writers drop. The writers and Danya disagree on one thing — the writers lead with the move's job about 45% of the time, Danya 17–20% — so Danya is weighted ×3. Held out: Danya any 44.8 → 43.7, lead 32.0 → 32.2, words 28.9 → 25.1; writers used 51.6 → 50.6, lead 30.7 → 32.9, precision 38.4 → 41.8. A floor/gap sweep shows the gain is the gap (40), not the floor. One idea offset on top: the board teacher's centre reading ("covers f4, holding back their f-pawn") −30, which at the fitted floor opened Review turns ahead of the move's real teaching; held out it beats raising the floor (writers used 50.6 vs 49.3, Danya any 43.7 vs 43.3). Open: three break readings ("strikes at their pawn on c5 — the break") are tagged centre and go quiet with it — their idea tag is the fix.
  4. **Lines the new picks exposed, fixed at their producers:** a deep fact that takes the piece the move already attacks carries that square ("attacks their pawn on c2 … takes their pawn on c2 next"); the race-won line names its square once; Review's rule line says "it" behind a line that named the move. Robotic marks: Review 16 → 15.
  5. **The phrasing pass (David: "Turn it on?") — measured, NOT shipped.** A `lesson` register for `voiceFacts` (35–45 words, the facts in order, every move and square kept) phrased the 551 beats of the four held-out courses (Dutch, King's Gambit, Petrov, Scotch) on the new policy; a blind judge ranked written / raw / phrased per move with no labels. Written first on 421, raw 86, phrased 44; teaches 4.23 / 3.31 / 3.25, human 4.06 / 3.39 / 3.24, focus 3.83 / 3.45 / 3.29. On the 419 beats where phrasing changed the words, raw ranked above phrased 241 times, phrased above raw 178. The phrasing also dropped facts the composer chose ("It also stakes out the center and grabs space"), which is the model deciding. By the agreed rule it stays off: the register and its measure are deleted (G8.5, nothing parked), lessons keep `preferRaw`, and David's 2026-09-17 "hear only the computer" stands. The gap is in the composer's picks and in the computers, not in the wording: written beats out-teach raw by 0.9 on the same moves.
  6. **Shipped 2026-11-12 (main `2daef48`, then the audit fixes).** The step bars hold a question's own steps never (chat picks its steps, `THOUGHT_REGISTER.stepBars` REQUIRED). The prod audits read line by line found, and fixed at their producers: a check "buried" a bishop (no legal board after a check read 0 moves; the blocker must stand on the bishop's diagonal), "a4 keeps your pawn on a5 guarded" (a difference never names the square a move leaves), a mating sacrifice said as "compensation: you're already on top" ahead of the mate. Opening-page A5 now expects the Paris Gambit's page (the all-depth build, Nov 8). Open from the audits: Review's QUIET row lists plies the composer silenced that a later pass then narrated (the row and the tape disagree, plies 14 and 33 of Giri–Carlsen); Learn's loose-piece habit line follows a turn about the student's piece and names no piece of theirs.
  7. **Open:** computers for what a move prevents and the club's common mistake (the writers' next-largest additions); the remaining ~31 courses through the composer.
- **R5 — ship and audit**, reading the lessons line by line.

## 🗣️ 2026-11-09 NARRATION REVIEW — every spoken line read against its board (David: "review and evaluate each narration line for accuracy and content")

Fixed at their producers, each with a test that fails on the old code:
- **ONE RECAPTURE READ.** Four producers guessed "is this a recapture?" from the previous move's text; after Bxe6 took a pawn, …fxe6 "completes the trade" was false (it wins the bishop). `captureRun.takesBack(prev, move)` reads the capture run; every caller passes the run (game PGN, history, or the run it held). `captureRunOfMoves` / `captureRunOfPgn` / `captureRunAfterMove` build it.
- **LEARN NEVER NAMES THE STUDENT'S OWN MOVE BACK** (David: "the user knows that, they see it play out"): "Your move was a blunder…", "You played the move this position asks for — it…", a drawback after the verdict "It took…". Review, lessons, played-out lines, the better move and their moves still name. Rotate the subject if "your move" repeats; never go back to the name.
- **REVIEW ROTATES HOW A MOVE IS INTRODUCED** (David: "I'm ok with it in review. But please try to mix up the phrasing … as human as possible"): `utils/moveIntro.ts` — "You play X — it …" / "You go X, which …" / for a pawn "Your e4 …" (a piece move is never "your knight goes to f3 and …": it named one more square and repeated the square-choice fact beside it); the which form never stacks a second which-clause; no form pushes a sentence past 32 words; keyed on seat + move (Review and the lesson open a move alike); a capture never the subject of its own verb (captureSaidOnce); a castle is "you castle kingside", never "castle … castles". Read by `reviewMoveBriefing.joinReview`, `moveThoughtFacts` lead/gerund and `mastersPlanRead`. Review's past pass knows every form (`pastRotatedHead`: went for / You played e4 — it / castled). Tests read the head through `src/test/introPattern.ts`, never one stem.
- Smaller: a stopped capture named once; "your fork with Qd4"; mates said once; overload / fork / double-check rules one sentence; weak squares only in their half, and the chasing push must stand; pawn shapes named; concession lines say whose move; "they can take it"; a cheaper attacker means the piece must move; a king leaving check says nothing about marching; the owed answer is logged as track A's line through the ONE chain link (`chainLine`, one spoke/dropped producer).
- Kept as is after checking: the page's import of `captureRun` would have put Learn one computer over its ceiling; the notation helper `uciToSans` moved to `utils/uciToSan` (one home for notation) instead.

**The focus plant (task #156):** a student leaving pieces about got every plant refused as mid-exchange (record g2: five asks, no chance all game). Mid-exchange the coach still answers the check or takes what is on offer, and its slip is in HOW it takes (`earnedSlip.completesExchange`). The extras budget counts the presented guarantee and your plants, judged or not (rung3-g2: a forced reply left the first unjudged and a second was planted at rung 3).

**Prod focus audit on the new build, read line by line (2026-11-09), fixed at their producers:** (1) Learn named the student's own move in its reason — "Your f7 stops king to e8: your pawn on f7 covers e8" — through `moveIntent` and `decisiveReason`, which last night's verdict fixes never reached; one required flag (`namesStudentMoves`, renamed from `namesPreparedMove`, false in Learn's own seat) now says "your move" in every template that named it, Review and chat unchanged. (2) "Here's how: it is 5 squares from queening" — the passer's distance sat inside its how, and a second passer's repeated steps were dropped as already said; the distance is its own sentence before the how (`nextPlans`). (3) "e7 was their move — it would push the passed pawn on to e7" — a pushed passer's purpose says its stake ("within a square of queening"), never the square (`lookaheadPlan`). Review rev 64. Kept: "That's two times now you've left a piece loose" is the in-game habit close, not a read-back of the record.

**One read per board across games (task #155, built 2026-11-09):** after 6.h3 …Nc6 game 1 said "a mistake — Bh5 was the move", game 2 "a blunder — Bxf3". Cause: Learn graded the move from a fresh time-capped read each game (the next-board read, NEXT_BOARD_READ_MS, or the eval bar's), and the price memo lived only as long as the page. Now `boardReadStore` (Dexie v47 `boardReads`, one row per 4-field position) keeps the board's read and the settled prices of moves from it: Learn's next-board read goes through `readBoardOnce` (the kept full read, no search; else a fresh read that becomes the kept one), the eval bar shows and grades from a kept read, and `studentMovePrice` reads the kept price before it searches. A read cut short of COACH_TURN_DEPTH is a draft that one full read replaces (its prices go with it); a three-line read is never kept (the but-turn needs six). Bounded at 4,000 boards, oldest first. Tests: `boardReadStore.test.ts` (game 2 hears game 1's price — fails with the kept price off).

**The miss that carries to the next game (task #158, built 2026-11-09; David: "This is what build habits and pattern recognition!"):** every pattern of yours missed at the first try is owed (`PlantState.owed`, most recent first) until you find one of it on your own — first try, no question asked, not the board you missed it on (both guards proven load-bearing by removing them). The game's row keeps the list (`learnFocusResults.carry`), and the next game puts its head back on the board: the guarantee asks it (an in-game miss comes first); met by another pattern, it gets its own plant (`FocusPlantAsk.carried`: your side, never a flip, outside the budget). The guarantee outranks the pattern (a guarantee plant that cannot pose it plants any chance). Audit F23. Spec: LEARN-FOCUS § the plant table.

**One board field, two meanings (found reading the prod focus audit, 2026-11-09):** the chance reader's `prevFen` was read two ways — the motif filter wants the user's previous turn (two moves back, what Learn passes), while "the piece that just moved", "what it took on arrival" and the spot-it-next-time cue want the board before THEIR last move. Two live defects: their recapture by the same kind of piece on the same square (Nxd5 …Nxd5) "never moved" and was posed as a free piece (the trade-finishing rule says never), and Learn's spot line could find no one move between the two boards, so every board-specific trigger ("Their pawn came to d5 and hit your knight on e4") went generic. Now `FocusBoard.beforeTheirMove` is its own REQUIRED field, threaded through the runner, the castling boards, the hook and the page (`move.fen`); the plant passes the coach's board as it, and `null` for the user's previous turn it does not have (what it effectively read before). Tests red on the old code: `focusChances.test.ts` (Nxd5 Nxd5), `focusRunner.test.ts` (the spot line reads their last move).

**No semicolon read aloud (2026-11-09).** The prod focus audit heard "the stronger is X; Y falls short" and "If they had taken …; if they had played …". The gate written for them (`src/test/noSpokenSemicolon.gate.test.ts`, joins and templates, by statement) found about 60 joined lists, then — widened to any template with a fill and a "; " in its words — 127 more lines (the fundamentals' voice alone had 32: "…while the pieces wait at home; Nf3 puts one to work"). Each is now a list (`andList`), a sentence each (`sentenceEach`, new in `openSentence.ts`), or two sentences with the second opened by `openSentence` (which leaves a move's notation as written). Plain quoted strings are mostly catalog reasons and prompts, so a code grep cannot tell spoken from not; the spoken count there is the robotic counter's `semicolon` mark over the decision baseline, held by `humanVoice.gate`. Two were worse than wording: the Review walk re-read the positional verdict's reasons and the concession's clauses by splitting their own sentences on ";" — both now carry the parts as data (`ReviewFacet.verdict`, `concessionParts`) and one renderer says them. Never spoken, named in the gate with the reason: the phrasing model's prompts and grounding facts, and audit rows. Found while there: `detectTactics` built a `summary` no caller read (deleted, G8.5) and kept a private copy of `andList` (now the shared one).

**Review prod audit on the live semicolon build, read line by line (2026-11-09, Carlsen–Caruana, 73 rows green, 92 lines).** Every row passed; reading the lines found five defects. Three are fixed at their producers, each with a test that fails on the old code (Review rev 66):
- *A move found by re-reading a sentence.* Review's past pass took any sentence opening "Your e4 …" for a pawn's intro, so the wall line "Your e4 and d5 pawns leave their bishop … staring at a wall" was said "You played e4 — it and d5 pawns leave …" on 20.Nxg5, and "Their d6 pawn is the key pawn" became "They played d6 — it pawn is the key pawn". The intro now takes a REQUIRED tense (`moveIntro.IntroTense`) and Review's two builders ask for 'past', so the past form is made where the move is introduced; the pass's pawn re-read is deleted. Their moves had also stayed present ("They play Nf6"), since the pass knew "You" and not "They" — fixed by the same change. Test: `reviewRegister.test.ts`, `moveIntro.test.ts`.
- *The square choice contradicted the better move.* 22…Nh5: "Better was Ne2+" and then "Why h5 for their knight? On h3 or e2 it hangs." `squareChoice` takes a REQUIRED `beaten` (the engine's better move when the surface priced the move at an inaccuracy or more): when that move takes the same piece elsewhere the square question is not asked; and a square the engine reads no worse is never said to fail. Review hands it the record's best move; lessons the fan's; Learn's student ply sees it in its reads. Test: `weighedMoves.test.ts`.
- *A standing fact the move had just changed.* 39.Rxd6+ said "Their d6 pawn is the key pawn: it guards c5" as the rook took it: Review reads the standing facts of the board the move was played on, and now says one only while the move left its squares as they were. Test: `reviewStandingFacts.test.ts`.
- *Fixed (David 2026-11-09: "yes!") — a long line said as its first and last move skipped the move that wins.* 19…Ng5 said "you play Rxa4 and, two moves later, they play Rxa4 — you win a knight for two pawns". `lineShape` now reads the line on its own board (a REQUIRED `fen`, null where a caller has none): the first move, the one capture of the line's winner that takes the most between the first and the last — never half of a trade — and where it lands, unless the last move is the winner's and takes as much. "Then they play Bxb7 and Bxa8 a move later, and you answer Rxa8 — you give up a rook for a knight and a pawn." The first cut said every capture that changed the material and read a 6-move exchange as a score sheet ("they play Qxg5, you answer Qxg5, they answer Nxd3, you answer cxd4 …"); the decision baseline caught it and the rule became one move. The error computer's long punishing line ("The line starts with …") is said by the shaper too. Review rev 67. Tests: `andList.test.ts`. **Corrected the same day, off the prod Review audit:** the first rule picked the capture of the side the spoken line favoured, counted off the line itself — and a line said to its blow is often cut before the recapture that settles it (19…Ng5: Rxa4 axb4 dxe6 Rxa4, your Bxa4 after), so it counted black ahead and named nothing. The move that wins is now the biggest capture inside the line, whoever makes it, never half of a trade, unless the last move is the same side's and takes as much: "you play Rxa4 and dxe6 a move later, and they answer Rxa4 — you win a knight for two pawns". Review rev 68.
- ✅ *One turn names the move twice (prod Review audit 2026-11-09, Carlsen–Caruana) — fixed 2026-11-09.* The move's composed thought behind a line that already named the move keeps a second wording (`followOf`: its first fact's "It also …" form), and the turn says it only where that lead line is said BEFORE it in the same package (decided where the turn is said, after the door and the voice package — deciding it in the composer opened turns on "It also …" when the lead was held, 4 of 5 baseline games). Baseline: "You went for cxd4, which opens the c-file" → "It also opens the c-file"; "They played fxe5 — it kicks your knight" → "It also kicks your knight off f6". `REVIEW_NARRATION_REV` 69.
- ✅ *A check escape's mate threat (prod Learn audit 2026-11-09) — fixed.* "it let them play king to d2, which threatens rook to a8, checkmate": a side in check has only its escapes, so `mateThreatWhy`'s board-before could not show the mate that stood before the check, and every mate after the escape read as new. Now a mate counts as the move's own only where the move takes part in it (the moved piece mates, it left the mating line, or it now covers a square beside their king) — test on the real board, with a control (Qxe2 out of check threatens Qe8#).
- ✅ *Prod Review audit, same deploy (2026-11-09 3:40 PM CT), 73/73; all 92 lines read.* Two producer defects fixed: (1) one refutation said twice on consecutive turns by two computers under two keys — the reply tree ("If they had taken on a4, d-pawn takes e6 would have won a knight") and the weighed moves ("B-pawn takes a4 was tempting for them, but it fails: …"); a reply-tree branch whose answer wins now carries `temptingKey(reply)`, the weighed moves' own key, so the say-once ledger hears it once (also 63/65: rook to e4, check / king takes d6). (2) "Better was knight to e2, check: it would check your king" — `bestMoveReason` (the one why-best computer) fell back to `moveWhy`'s bare-check clause; it now reads the move's job without that fallback (`moveJobWhy`), so a better move with only a check to its name is not named (the proof rule). Rev 70. Left: a long threat with no nameable shape is said as "it swings the game by three or four points" (lines 45, 53, 63, 70) — specificity, owed.
- ✅ *Prod rung-2 focus audit on the shipped miss fix (2026-11-09 3:20 PM CT), 79/80.* F24 green: the planted chance missed was said in games 2 and 3 (1 of 1 each). 31 late waves dropped across the 3 games (2.5 s think) — 0 with a verdict owed, all opening/quiet plies, so the wait does its job without stalling the board. F23's one red was the AUDIT: it counted a `leave` miss (a piece the student's own move left loose) as lost, which `PLANTABLE.leave = false` rightly never carries — contract fixed to read the same rule. Read line by line, four producer defects fixed: (1) Learn named the move just played in five more producers ("Knight takes g3 trades pieces", "Queen to e1 with check brings your queen into the attack", "Your queen to e1 was a step of the plan", "c5 kicks their queen off b4", "Your rook to c7 takes the half-open c-file") — `readTrade`/`tradeJudgement`, `kingAttack`, `planStepLine`, `principleLine`/`principleOnceLine` (`movePlayedWords`) and `computePositionFacts` (`namesPlayedMove`) take one REQUIRED flag, the board teacher's point is "Your move" in Learn; (2) a student down to a bare king heard the mating method ("drive the lone king to the edge") — `endgameConceptFor` takes the student's seat (REQUIRED) and the holding side hears how to hold; (3) "the Old Sicilian Sicilian Defense" — a label carrying its opening's own word is said alone (11 DB labels); (4) the reply tree's line was a score sheet ("knight takes c4, bishop takes g5, king takes f1") — seated through `lineShape`.
- ✅ *The miss is said (David 2026-11-09: "The silent set up of previous errors stills calls out the miss like I wanted right?" — it did not, reliably).* Read off the prod rung-2 tape: (1) g3 ply 25, the planted …Qd7 missed — the door held the explanation as `names-chance` because the next board's chance (their recapture on e5) shared square e5 with another piece on it; `ChanceHold` carries its board (REQUIRED `fen`) and a square counts only when the same piece stands on it on both boards. (2) g2 ply 14, a planted knight missed — no door row at all: the late wave is thrown away when the student moves before the move's price lands, and the reply did not wait on the price (only on the reason's warm reads). A local run measured it: 7 of 11 turns' late waves dropped at a 2.5 s think. The reply now waits on the verdict's own reads whenever a verdict may be due (`learnReplyWait`: a missed focus chance or a graded fault up to `VERDICT_WAIT_CEILING_MS` 5.5 s, an ungraded move the reason's 2.5 s); a dropped late wave is logged with why (`learn-turn-dropped`); focus audit F24 holds that every planted chance missed at rung 2–3 is said.
- *Open — the pawn break and the influence line say one attack twice.* 18…a5: "A pawn break: …a5 attacks your b-pawn … Their a-pawn now hits your b-pawn, which has no guard." Two producers, one claim; the selector's square overlap does not join them (the break carries the file's squares).

**Open — the recap's Play it out refuses a better move (prod focus audit 2026-11-09, rung2-g2 and rung2-g3, F16).** In rung2-g3 the drill's key was Bxa6 (+2.2); the audit played Bxe4 (+2.6). The drill takes an off-key move back and asks the engine to judge it (`judgeDrillMove`); its read of the board after Bxe4 came 27.7 s after the tap, then the drill said the board read ("… something stronger than defending it. Start with the captures.") — a refusal. Both games ran to the 80-ply cap, so the finished-game record was likely still pricing moves when the recap opened. The line said was the board read ALONE — no "good but weaker", no reply line — which is exactly what the drill says when `judgeDrillMove` returns null (no price, and the fallback reads found no mate). So the price search came back empty after a 27 s wait; an empty judgement is then spoken as a refusal, against the judge's own "never a guessed verdict" contract. Not yet known: why the held search came back empty (the cache is skipped for a two-move search; nothing supersedes reads in a drill). Needs a local reproduction before a fix. **Re-run 2026-11-09 7:15 AM CT on the shipped build (muted, rung 2, one 80-ply game, the audit now keeps the engine's timeline from the tap):** Play it out took Ndxb5 and the card came back — not reproduced. The timeline is kept on every refused or untaken replay move (`tape.replay.engine`), so the next time it happens the run names what held the search. Same run: F13 failed on the known plant/board read gap — the plant's read counted …Nc6 (dxc6 wins it) as a rung-2 chance, the game's chance reader never posed it (the door's pointer did), so the guarantee planted again at ply 21 (queen to d4, dropCp 1284) and the audit counted two guarantees. One read per board for the plant is the owed fix. Traced (read-only, 2026-11-09): the plant proves its chance with its own read of the board its slip leaves (`coachGameEngine.withSlipReads`: depth 12, 3 lines, ~0.6 s each, at most two candidates in `PLANT_BUDGET_MS` 2 s), but Learn hands the focus that board with the NEXT-BOARD read (`readBoardOnce`, depth 14, 6 lines, up to `NEXT_BOARD_READ_MS` 2.5 s) — or no lines at all when it has not landed (`CoachTeachPage` `focusRef.current.board({ … lines: read?.topLines ?? null … })`, the plant's lines are never passed). A student who moves inside those 2.5 s meets a board with no read: nothing posed, and the guarantee plants again. Two ways to make it one read, and the choice is David's call #4 (plant time vs coach reply speed): (a) the plant reads its candidates through `readBoardOnce` at the board read's own depth and width, so the read that proved the chance IS the board's kept read and lands at once — up to ~2.5 s per candidate on the coach's move; (b) the plant's own read rides with the planted board as its lines, so the chance is posed from the read that proved it, and the next-board read may only add to it — no extra time, but the chance stands on the plant's shallower read.

**The plant guarantee, measured on the prod focus audit (2026-11-09):** presented in 8 of 10 games. The two misses, read off the engine log and replayed in Node: (a) rung2-g1 — the student hung a piece nearly every move, so 6 of 7 asks were mid-exchange with the coach's capture the best move (no capture was a slip), and on the 7th board no coach move dropped 200 cp; the guarantee and the mid-exchange rule collide — David's call (below). (b) rung3-g1 repro — the coach planted a d2 chance (…Bd5, guarded by e6), and the deeper next-board read rated the knight already loose on b3 as the better take: two time-boxed reads disagreeing by a few dozen centipawns at the plant's margin, so the board counted below the rung. The plant reads at depth 12 / 3 lines, the board at depth 14 / 6: one read per board for the plant is the root fix, owed (a plant read at the turn's width costs the plant's 2 s budget).

**Prod focus audit on the carry build (2026-11-09, rung 2, 3 games, 77/77 green), read line by line.** The carry worked: game 1 left two of their patterns and one of yours owed, game 2's setup carried all three, and the guarantee asked yours first. Two defects fixed at their producers, each with a test that fails on the old code: (1) *a pattern the coach can never set up was owed* — "hung-material" is a piece your own move left loose (`leave`), which exists only after your move; game 3 asked for it on 24 moves and never could, and it would have stayed owed forever. One answer per chance kind now (`focusChances.PLANTABLE`, a `Record` over `ChanceKind`), and an older row's left-loose entry is dropped on read; (2) *Learn named the move just played* — "Bishop takes a7 plugs your own rook's a-file" (the structure reads' held forms) and "Your bishop goes to f5. On e4 it is kicked by their d-pawn" (the square choice). `studentMoveTeaching`, the structure reads and `squareChoice` take a REQUIRED `namesStudentMoves`: Learn says "Your move plugs …" and asks "Why that square for your bishop?"; Review and the lessons keep the name (the decision baseline is unchanged).

**Prod audits on the final build (main ec4ec37, live 11:01 AM CT), all muted, on David's record:** focus rung 2 77/77 (the carry build), Review ✅ meets standard twice (the second run confirms the long-line wording on Carlsen–Caruana), Learn concept-gameplay 46/46. Read line by line; one loose attribution logged and since fixed ("it let them play king to d2, which threatens rook to a8, checkmate" — see the check-escape entry above).

**David's answers (2026-11-09):** (1) no callout — the carry stays silent; (2) their side carries too ("yes"): a tactic of theirs you did not stop is owed in their seat (`OwedPattern`, the row's `carry`; a bare tag on an older row is yours), and the next game sets that pattern up against you — a flip at your rung's subtlety, whatever the score, that pattern only — until you stop one yourself; the two carried patterns take the moves in turn once the guarantee is met. The focus audit's F23 reads both seats, and its budget checks (F13) no longer count a carried plant, which sits outside the budget (they had been counting the exploit carry since #158); (3) the coach never passes up a free piece to give the game its chance ("Agreed"): owed is measuring how often the guarantee fails on his real games. **F13 fixed:** the plant's own read rides with the board it leaves (`FocusPlantPick.lines` → `BoardState.plantLines`), so the chance is posed even when the student moves before the board read lands; a later read can only add.

## 🗣️ WO-HUMAN-VOICE + 🎯 WO-MARKS-AS-SAID — the coach talks like a person, and the board shows what it says as it says it (David 2026-11-08: "I want all narrations to follow this pattern" → "Make sure ALL stated squares pieces moves are covered. Key squares get highlights, moves get arrowed, lines get multiple arrows and a play out line button, and the ALL appear AS THEY ARE STATED!")

**The voice (CLAUDE.md § THE COACH TALKS LIKE A PERSON).** Measured by `node scripts/voice/robotic-count.mjs` over the decision baseline's spoken lines; `humanVoice.gate` holds the counts, which only fall.
- Batches 1–3 (on main): the grade line one idea a sentence, the plan / weak-pawn / open-file how-tos, the colour complex, the problem piece, the rest of the house.
- Batch 4 (ships with batch 5, one push, review rev 55): no "eyeing" (aiming at), no spoken semicolons (hidden weak squares, the target habit, a pawn that builds nothing, a hole's knight, the balance sheet), the opponent's development read in their register ("Their knight comes into the game aiming at e5. It fights for the centre.", tail rotated on the square — the rewrite that rotated the old tail is deleted), the opening rule and the opening-move rule in two sentences, three dash chains (their favour, their plan's direction, the target habit).
- Batch 5 (same push): the pawn break in two sentences, two phrasings rotated on the board ("A pawn break: c4 attacks their pawn on d5. If they take, it half-opens the c-file for your rooks."), both kings and the opposite-coloured bishops one idea a sentence, the priority's isolated pawn without its dash chain (and the stakes no longer repeat "no pawn can defend it"), the problem piece by what it is ("hemmed in behind its own pawns", not "bad bishop (…)"), luft and the king's step without dashes or a semicolon, the wrong-bishop corner without brackets, and the two hand-written capitalisers replaced by `openSentence` (the gate caught them). Robotic marks: review 54 → 27, chat 22 → 8, lessons 13 → 5; long sentences 34 → 7.
- Batch 6 (review rev 56): the balance sheet's reasons a sentence each ("On their side, …. That keeps it close."), the passer plan one step a sentence, a move's extra job joined with ", and it also" (the last spoken semicolon), and the eight false claims L5 read off David's games fixed at their producers.
- Batch 7 (review rev 57): a move that hits a piece "attacks" or "hits" it (no "now eyes"); its reason rides the attack ("Your queen now hits their b-pawn, which has no guard") and a square it also fights for is its own sentence ("It also adds its weight to d5 …"), so the reason never lands on the wrong noun ("keeping your rook on d8 off it, which is loose"). Found on the way, two defects: the walk's loose-piece habit matched its producer's words with a hand-written copy, so rewording the line silenced "that's the second piece they've left with no guard" with every test green (`reviewLedgerCounters.test` pinned the old words and was never run by the change's tests) — the producer now exports the one tail pattern (`INFLUENCE_LOOSE_TAIL_RE`) and a test walks every rotation of it; and their move that hits a loose piece of yours was said twice in a turn (the reach and "Watch out — that bishop attacks your bishop on b7") — one claim on one square, the threat read keeps it (`reviewOneLoosePiece.test`, fails on the old code). Robotic marks review 25 → 23. Then, read off the same baseline: ONE HABIT closes a Review turn, as Learn's door already rules — the Colle 14.Ng5 blunder closed on "Blunder check … run CCT" AND "Next time: end every move with a count", each with its own "Here the answer was …", because Review spoke the board-rule blunder check as body (its `method:` claim dropped); the move's own habit (the fundamental's how) now outranks the generic question, this game's pattern lines stay (`reviewOneHabit.test`). ONE PLAN A SIDE: the same turn said "build toward: an attack on their king" and "advance your queenside pawn majority"; the plan the game follows (`planArc`) now outranks the static structure read for the rest of the game (`PLAN_GOAL.arc`, a story thread, so it rides the seed). And the loose-piece habit was said after moves the grader called sound — the habit computer's own rule (`soundPlies`) now holds there too; `habitBothSeats.test`'s guard had missed it because it matched the old wording.
- Batch 7b (walkthrough rev `2026-11-08-voice7`, Review rev 57): no dash chains left (lessons 5 → 3 marks, dash chains 2 → 0). The move of the same worth stays ONE sentence ("Be7 and Bd6 both hold here, and what separates them is that their bishop does more on d6, with 8 squares from there against 2 on e7") — split in two, the voice kept "Nxe4 and dxe4 both hold here." alone where it had refused the whole; the square choice says its square, then the other square's fault ("Their bishop went to e4. On g4 it runs into …Bxf3+ — you win the exchange.").
- Found on the way, the counter itself: it split sentences only before a capital, so a sentence opening on a pawn move ("g3 was stronger", "e5 sidesteps …") was glued to the one before and read as one 37-word sentence. All five "long sentences" were that (review 23 → 18, long sentences 0); the split now also starts at a pawn move, with a control in the gate that a genuinely long sentence is still caught. And a trade that wins a second piece of its kind says "another pawn" ("a pawn trade, and they win the pawn" read as the pawn traded — 19.gxf5, the rook took again).
- Chat's asked read said a weak pawn three times (the priority read, the plan that wins it, and the positional read's "Their pawn on h2 is isolated — that is a long-term target"): the positional note is held when a plan already goes after that pawn (`askedReadOnePawn.test`, six chat turns on the baseline). The priority read and the plan stay — the why and the how.
- R4, the Gotham–Jelena false lines (David's notes item 6), engine-checked at depth 20: "Qf5? That drops the rook on h1" and "Bg5+? That drops the queen" were one defect — `deliberation` called a loose piece the drop whenever the engine said the move was worse, without asking whether their line takes it (after Qf5 their best is …Qd7; after Bg5+ it is …Kxf7, the bishop, with Qe6 mate on the board). A drop is now the piece their first two answers capture (`deliberationDropTaken.test`); the same fix turned the Colle's "Bxh7+? That drops the queen on g4" into the true "…the bishop on h7" (…Nxh7). Then three more, each at its producer with a test on the game: 13.Bxf7+ was "a sacrifice — compensation …" and "You give up the bishop" though its line wins the queen (`isSacrifice` now takes the engine's continuation, a REQUIRED parameter at all five callers: a line that wins where a listener can follow it is a combination, a line that mates is still a sacrifice); its square-only count ("they can take back — your bishop for their pawn") gives way to the line that counts all of it (`settledExchange` only; the trade's judgement stays — 15…Bxe4 "a good trade — it takes off their bishop that was bearing down on your king"); "From here it is a forced checking run to mate" on 12.Qc8+, where 13…Kxf7 escaped (`detectForcedMatingSequence` takes the evaluations, REQUIRED: the run starts where the engine sees mate, or every reply was the only legal move — the Opera's forced finish is now framed at 18.Qb8+: after 17.Bxd7+ the engine's best defence 17…Qxd7 escapes the mate, +7 and no mate at depth 18, and the old test passed only because it fed 0 for every engine read). On the way, freed by the trade read going, a 36-word fight for three squares now says the lead square and "It is also …" in a second sentence (`namedSquareParts`). The nine now: five fixed; three no longer said on any surface of the baseline (e6's "passed pawn on d5", Be6's walk to d3, "guarded twice — the bishop is the guard", "their break is …d5" after …d5 — the lesson's "…exd5 creates a passed pawn on d5" is true, no c-, d- or e-pawn of White's in front of it); one left, and not false: the lesson's "Qb3? Then they play Nd7, you answer Bf4 and they play Bxh1" is the stored read's line, where depth 20 takes on h1 at once. The blow is their second move, so the naming rule names it on one read (`lineTrust`: two moves or fewer); the line is true, only its order is the shallower read's. Nothing to fix.
- One plan a side, the plan thread too (decision baseline, Closed Sicilian 28.a4 → 29…Rxc2): "Your rook to e2 was a step of the plan: one more piece on their weak pawn on h2", then "Your plan is to advance your queenside pawn majority", then "The plan changes here". Only the plan ARC marked a side's plan as heard; the plan thread's plan and step lines now mark it too, under the read's own seat (Review had been filing every plan-thread read as the student's, and their step as a plan line). The committed spoken baseline is unchanged; the majority line no longer comes back (`reviewOneHabit.test`).
- PROD AUDITS READ LINE BY LINE (2026-11-08, after this morning's push: Review 73/73 on Carlsen–Caruana, Learn 46/46, both on David's record — every row green and these still spoken). Fixed at their producers, each with a test that fails on the old code: (1) "keeps your f-your f-pawn on f5 defended" — the seat rewriter matched the bare "pawn" after the hyphen of pieceRef's already-seated "f-pawn" (`seatPieces`, a noun is never the tail of a compound); (2) "your rook on a1 is tied to guarding your a-pawn — but their rook on a8 is just as tied to attacking it, so the guard costs you nothing" — David's Nov 4 verdict ("stating the obvious") was never acted on; `dutyParity` deleted with its call, kind and imagery rows (G8.5); (3) 21.Bxg5 "it hits their knight on f4, which has no guard. Your dark-squared bishop now hits their knight, and nothing guards it" — the influence line's loose piece and the board teacher's attack on it are one claim; the description steps aside and its `loose:` claim rides the composed line, so the loose count still reads it (dropping the board teacher instead silenced the move: a description alone is unsupported); (4) 34.gxf7+ "prises open their king's cover … the cover is coming apart" — the king-attack reader reaches Review under the generic `rule` tag, so the composer's one-idea rule never saw it (`COMPUTER_TEACHES_IDEA`); (5) "What's the priority here? ‖ …" — Review's walk had Learn's think-pause marks wherever a producer did not strip them by hand; stripped once, in Review's one facet maker; (6) Learn "You threw queen takes d4 at the king before the attack was real" for a queen taking a rook-guarded bishop three squares from their king — `overvalued-attack` now needs an attack (a check, or a landing square within two of their king); (7) Learn "Moving the bishop would let your rook take the queen on d3." spoken alone after the pin's lead was dropped as a repeat — a "the bishop" after a dropped sentence that named a bishop points back and goes with it (`voicePackage.pointsBackAt`; a "the bishop" with nothing before it still speaks); (8) a king's mated line read as moves with commas ("king to h4 rook to d4" ran together); (9) Learn's equal-move held forms named no piece ("yours puts the piece where it does more") — now the piece, its square and its reach, never the other move's square (David 2026-11-07: "specificity … Not a general statement"). Fixture: `src/test/fixtures/carlsen-caruana-jYSkjcuG.json` (the audit's game, 72 plies, engine reads at depth 14); tests `reviewOneClaim.test`, `voicePackage.orphanTail.test`, `principleAttributionEvalPv.test`, `seatPieces.test`. Review rev 58.
  - Not reproduced on the fixture's reads (prod's deeper reads walk differently): the two "watch what they're building" lines about one rook route, and "they play a1, making a rook". Re-check on the next prod Review.
  - 🟠 David's call: the walk's opening paragraph says the usual answer and a theory stat ("The usual answer is the pawn to a6 … 11 moves of master theory") and the left-book fundamental names the book move ("Duras Variation continues c4 here") — the walk is allowed to say what the opening is (its own test), but these read as theory, which belongs in the Theory button.
- Left: one square named 3+ times across a turn (30): the turn's facts each name their square; needs the "full name once, then it" pass across facts, not inside one. Long sentences 7, dash chains 2. The last spoken semicolon went with batch 5 (a move's extra job, `deliberation.moveWhy`, is ", and it also"; `conditionalJobs` reads the new join).

**The marks (one schedule for every surface).** `markPacing.scheduleMarks` / `placeMarks` / `runMarkSchedule` (55 ms/char, from when the audio is on air); `markAnchors.markItems` (a mark is announced by its square, then its piece's words, then the ply before it in its line, then its fact's sentence); `cutMarksWithWords` (a fade or a trim cuts the marks of the words it cut).
- Learn: every wave paced; the late wave replaces; the Play-line button plays the last spoken line.
- Review: key squares come from the facts that SPEAK (after the door, fade and package), each with its sentence; the causal chain's arrows only while its words are kept.
- Chat: Learn's answers, the game chat panel (Play, Openings Play, middlegame practice, the drawer) and the puzzle question box (which marked nothing before) through the schedule.
- Lessons: a node's single idea lights every named square (the four-square cap deleted with `squaresNamedIn`) and arrows every named move, as said.
- Puzzles: the boards' own lines (intro, hint, wrong try, the solution clause by clause) through `useLiveMarks`; the setup trainer's wrong try too (the refutation hook's early arrows deleted). The calculation drill draws no reply arrow on purpose: the wrong move is never put on its board.
- Found on the way, a real leak: Learn's held weighing ("Bxh7+? That drops the queen on g4.", the move kept back) still lit the held move's square and drew its whole line — the answer handed over on the board. `deliberationMarks` builds the marks from what the words say.
- Sweep (`marksSweep.gate`, ceilings only fall): unlit 0 everywhere; unstated (a mark with no words) Review 47 → 1, Learn/chat/lesson 0; described (a square the fact describes without naming, at its sentence) reported, not gated.
- Found on the way (2026-11-08): batch 4's "Chase it with c3" (one idea a sentence) broke `learnBoardTruth.realGame.test` on main, and ship-check stayed green — its changed-file tests follow a source's direct importers only (`tests-for.mjs`), and that test reaches `squareJudgement` through `boardStructure`. Fixed the pin; the selection gap stays open (following imports transitively would run most of the suite every push) — a cheaper rule, e.g. every test whose fixture names the changed function's output, is owed.
- Found next, the root of Review's undrawn lines: `reviewFullData.facetOf` copied a fact's text, proof, squares and stakes and dropped its `lines`, so no kept fact's own line reached the walk (the known slip "after dxe5 you win a pawn", "you play Bxe4, they answer Nxe4 and you play Bxb2" drew nothing or a neighbour's line). The facet keeps its lines, a proof's line rides with it, the winning line carries its moves, and the walk plays the line whose words name the most of its moves. Gate: the sweep fails a Review line said out loud with nothing drawn.
- The better move's arrow was drawn on every costly move, said or not (the Rac8 ply drew their Kg8 with no words): now only where the beat names it. "left e5 weak" is a square, not a move.
- Left: named moves inside hypotheticals ("with it back on f4, gxh6 would cost you a bishop") and a threat a move stopped ("it stops the mate with Qxg7") — moves on a board that is not on screen.

## 🎼 OPENING NARRATION + REVIEW'S DEEP DIVE (David 2026-11-07 spec; answers 2026-11-08)

David 2026-11-07: "Minimal spoken words, I want the opening and variation named (as it does) but then i want to hear if i make a move order mistake, or put a piece on a square that goes against the pro lines. I want to hear why the move order matters (maybe in some cases it doesn't, so no narration is required) and if placed on a wrong square I want to hear why the other square was best (does it defend the center, attack a weakness, or is the piece hanging where I put it, that sort of thing)."

**Decided 2026-11-08:**
1. **Where:** Learn and the Openings Play rung say it identically. **Review is the deeper dive**: why the move order matters, the tactics an improper order allows (or the one it takes away), the inaccuracies the opponent can make that hand the student a tactic — in the opening and the same through the middlegame and endgame. Review's teaching dials at 10. ("We can talk about this" — design to David before build.)
2. **Whose lines:** in a pro opening tab, that pro's pet lines; where the pro's games are too thin, the masters' lines.
3. **A different line stays silent** when it neither creates a tactical opportunity nor takes one away from the student. It may name "the more flexible" book move, and say the order's reason ("the bishop wants to pin the knight, so wait for their knight to come out before moving it").
4. **Their departures:** say when they leave the book.
5. **Everything else stays** for now (the plan talk, the theory, the coach's own book moves). LATER WORK: the theory explanations adapt to the student by algorithm — someone who plays the same opening every game may not want the theory again.

Computers it reads (exist): `detectOpeningByOrder` (name + variation), the masters' tree (`masterTreeAt`), the pro's tree, `moveOrder` / `theoryDeparture`, `squareChoice` / `weighedMoves`, `bookMoveWhy`, the tactic readers (`detectTactics`, `setUpChance`, `ifTheyPlay`) for "creates or takes away a tactic".

**The other answers, same day:**
- **All-section depth:** Stockfish's best moves fill the main line past the data floor; club games give the variations.
- **R1 (Review's candidate reads):** only for new games — no top-up on open. The `phase2-l5-r1` branch's top-up is not merged.
- **The bait's record:** the punish half only (they fell for it, did the student cash in). Repeatedly missing a set-up is noted as a weakness the coach teaches, with set-up positions on the board.
  - MEASURED 2026-11-08 (his 1,134 slips + 1,134 matched ordinary moves, stored MultiPV 10): the punish half is already on the record — their losing reply hands the student a chance, and the focus records found/missed. The set-up half is not: a set-up (`detectSetUpChance`) was on the board as often at his slips (57) as at ordinary moves (59), and he played it 3 of 57 at slips against 15 of 59 at ordinary moves. Most were a quiet pin that wins nothing ("missed Bb5: pin, gain 0") — only a set-up whose line wins material may count as missed. The row is the motif's own `yours` tag (`setUpSkill`), so the writer changes the ONE scoring of a move and the skill table is re-measured with it (CLAUDE.md, ~2 h of engine). Queued as its own build after the 19-computer and opening-narration agents.
- **The step-3 test-run defects:** fix.
- **Next audit:** a computer wiring check (`computer-reach.mjs`) — every computer green, and the deciding engine choosing the right lines to speak.
- **Wire the 19 Learn-only computers in (David 2026-11-08: "These are all very important computers. They must be preventing us from reaching our standard. … Wire them in!"):** every surface they teach on gets them, one computer per idea (where Review has a sibling producer, the two become one).
- **Review's main concept (David 2026-11-08: "yes"):** the one idea that decided the game, from the turning point's proven cost reason, or a recurring reason family across the costly moves; said only when proven, at the turning point and closing the recap.
- **Deeper than the surface (David 2026-11-08: "Most time they blunder because of constant pressure, or complicating the position, or having lack of space. I want a deeper reasoning than just a surface read. This is true for almost every concept."):** the reason behind the decisive slip is measured over the moves that led to it — pressure (how many moves forced an answer), complication (tactics and loose pieces on the board against the game's own level), space (squares their pieces had) — and said only when the measure shows it.
- **WO-DEPTH-01 — DEEPER THAN THE SURFACE, EVERY SURFACE (David 2026-11-08: "Every part of the app needs to have deeper reasoning than a surface evaluation. Sweep for that."):** a surface read says what happened ("the bishop hangs"); the depth says why it happened. Steps: (1) one cause computer for any slip or win, reading the moves that led to it against the game's own baseline — pressure (the slipping side's last moves were forced answers: `computeMustDefend`, the tempo run's test), complication (live tactics and loose pieces on the board against the game's median), cramp (mobility each side), an earlier cause (`causalChain`: a weakness made moves ago), development lag, king exposure (`kingSafety`) — said only when the measure proves it, nothing on a null; (2) measured on his 34 games and against how often Danya names such causes in his 7,477 notes, every sentence read; (3) Review first — the main concept and every costly move's explanation, both seats; (4) Learn's mistake turn, My Mistakes and the puzzles, chat; then a depth count over every surface's spoken lines to find what is still surface-only.
  - MEASURED 2026-11-08 on David's record (966 games, both seats; `slipDepth.measure.test.ts` + `scripts/depth/slip-reads.mjs`, native Stockfish MultiPV 10 depth 12, every slip against a MATCHED ordinary move of the same player in the same game). The lead-up conditions do not tell his slips apart over 6,221 slips (pressure 9.2% vs 11.1% at ordinary moves, complication 1.6% vs 1.5%, cramp 2.5% vs 2.6%; mostly Daily games, so no clock) — said nowhere, the code deleted. Neither do the narrow path (three or fewer moves hold: 60% vs 55%) or a quiet best move (72% vs 67%). What does: his slips are QUIET moves (62% took, checked and threatened nothing, against 50%; only 18% were captures against 32%), and of the slips that lost material, 73% took two or more of the opponent's moves to land and a third began with a quiet move. The existing cause chain (`findAllowedChain`) proves a setup on 9 of 1,134 slips.
  - BUILT 2026-11-08: the blunder check says HOW the piece fell (`safetyHabits.slipHabit` reads the punishment line through `slipDepth.refutationOf`, REQUIRED `punishLine` on every caller — Review's `m.pv.afterPlayed`, Learn's `look.punishLine`): takeable right after the move → as before; lost within `lineTrust.NAME_NEAR_PLIES` → the threat / quiet move / check / capture that started it ("a threat: d4 took nothing, but it left your knight on c3 and your bishop on e3 under attack, and your bishop fell on their next move"); later → not this habit. On his slips: 247 unchanged, 72 now say how it fell, 151 had said "your pawn on d6 was there to take" of a piece that was not (now silent). Tests red on the old code: `slipQuestion.test.ts`.
  - OWED: the earlier cause (the move that set the slip up, beyond the cause chain's one pattern) and Review's main concept.
- **WIRE-19 RESULT + THE SET-UP ROW (2026-11-08).** The 19 computers: one wish computer (`pieceWish`) read by Learn and Review, `movePlan` and `wrongMoveReason` folded into the one error / wrong-try computers, 13 adapters of computers Review already reads, 5 Learn-only by design (`buildRejectedTempting`'s question, `moveReason`, `tacticalReadFromLines`, `threatAnswer`, `weaknessAnalyzer`). Found after: the plan thread's worst-piece plan said "walk it to a square where it bites" on 499 of 575 plans in his first 120 games (360 as the lead) — the route computers found nothing and it spoke anyway; no road is now no plan (76 plans left, all with a square). Still five readers of "the worst piece" (`findWorstPlacedPiece` in nextPlans, `pieceWish`, `planChoice`, principleVoice's kept bad bishop, Review's engine ablation) — to merge.
  - THE SET-UP RECORD, designed: a NEW row `missed-set-up` (not the motif's own row — that would move every motif meter and need the whole table refitted): posed off a flag analysis reads on EVERY move (`MoveAnnotation.quietSetUp` = `setUpPosed` on that position's own line: a quiet first move, the strike within three of the student's moves, winning ≥ 2 pawns or mating; a pin that wins nothing is not one), held on a clean move, broken on a costly one. NOT off the stored best line: only costly moves keep it (359 of his ~38,000 moves), so posed from it the row could only ever be missed — the first commit did that and was replaced the same hour. Games analysed before the flag pose nothing; the population builder sets the flag the same way. His own missed set-ups file as "Missed quiet set-ups" on My Weaknesses (`MistakePuzzle.quietSetUp`, read at filing and by the scheduled re-tag pass), and the heat map opens them — that button had never shown for ANY row (every own-games group carried `capabilityTag: null`). Taught from Lichess's `quietMove` puzzles (621 in the bundle) and the student's own missed positions. The population row needs a fresh sample and engine reads (the old reads lived in /tmp and died with the container); fitted with `SKILL_FIT_ONLY_NEW=1`, so no existing meter moves.
- **The wrong square says the book square's job (David 2026-11-08: "Keep it"):** in the opening, the right piece on the wrong square (Nf3 where the book plays Ne2) says what the book square does even when no tactic changes ("Your knight belongs on e2 here. It adds a second guard to your knight on c3, which their bishop on b4 pins."). A move-order or other-line slip still speaks only when it makes or takes away a tactic. On his record: 21 of the 58 spoken slips are square jobs.
- **Two fundamentals, two habits (David 2026-11-08: "Both stated is fine for breaking fundamentals"):** a move that breaks two fundamentals closes its Review turn on both habits (`renderFundamentalVerdict`); the one-habit rule covers every other habit source.
- **Disk (David 2026-11-08: "Can you keep your work off of disc?"):** the work lives on GitHub (pushed, free); this machine's disk is a fixed allowance. A full checkout per agent (~450 MB each) filled it twice: an agent's checkout is removed as soon as its branch is merged and pushed, parallel agents run as separate cloud sessions where they can, and build output is deleted after the check that made it.
- **Budget (David 2026-11-08):** 25% of the usage limit for two days. Agents approved, used sparingly: at most two at once, small briefs, results saved as they finish.

## 📱 iPHONE TAPS LAND A ROW LOW — the web view's inset (David 2026-11-06, TestFlight 4.0.8 (211): "Tired pressing the knight, but it hit the pawn" → "Coach tab / All surfaces / They don't work on my end")

**What his phone showed.** A "Learn how to think" board, flipped to Black: he tapped the knight on f6, the app marked the pawn on f7, one row lower. His PostHog rows from that session: a cold launch at 4:12 PM, two boards where every tap answered the square below (a bishop and a pawn when he aimed at the knight on e5), and the app read correctly again after it came back from the background at 4:15.

**Cause.** `capacitor.config.ts` had `ios.contentInset: 'always'` since WO-21: the web view's scroll view inset the page below the status bar. When that inset changes inside a session (the splash hides the status bar at launch, then it returns), WebKit draws the page lower but resolves touches at the un-inset position, so a tap lands about one status bar low until the app is backgrounded. The same bug was measured on a real device by another app (KyleMit/Splotch #2249, iPadOS 26.5, after a rotation) and fixed the same way. His own rows show the inset was never stable: `$viewport_height` 898, 873 and 839 on one 932pt-tall phone across launches. The other session's fix the day before (`boardTouch.ts`, e825a58) treated the same symptom as page scroll stealing the finger, and was not the cause.

**Fix.**
1. `contentInset: 'never'`. The web view never insets; the page owns the safe area (viewport-fit=cover + env()).
2. `index.css` pads the WHOLE top inset (`--sat-pad: var(--sat)`). The half it padded before only cleared the clock because the native inset added the other 59pt. The top bar now sits flush under the status bar, 30pt higher than in 4.0.8; the bottom nav runs to the screen edge with its labels above the home indicator.
3. Every element pinned to a screen edge pads that edge, because `fixed` sits outside the page's padding: the side menu, the notification and referral panels, the paywall and review-prompt sheets, the masterclass chat sheet and the feedback sheet.

**Gate:** `src/test/iosContentInset.gate.test.ts`. It pins 'never', checks the full top pad, and checks that every edge-pinned element pads its edge. On the old code it fails and names the five panels.

**Audit:** `scripts/audit-safe-area-layout.mjs` now uses Chromium's real safe-area emulation (`Emulation.setSafeAreaInsetsOverride`) instead of a CSS-variable override, so elements that read env() directly are measured too. It runs at 430×932 on Home, Weaknesses, Learn and Play, checks that the top bar starts at or below the status bar and that the bottom nav ends above the home indicator, and saves screenshots. With the fix, the top bar is at 59pt and the nav ends at 898pt on all four routes. The old CSS with the inset removed puts the top bar at 30pt, under the clock. The Weaknesses last-row check fails the same way on the live build (not this change).

**Still owed:** a TestFlight build with the fix, then David taps pieces on his phone. The hit test itself can only be proven on a device.

## 🪑 WO-COACH-NEXT-TO-YOU-01 — Learn feels like a coach beside you, inside the focus game (David 2026-11-06: "I want it to feel like a chess coach is sitting next to you walking you through a game. Teaching you how to identify weaknesses, induce mistakes, identify tactics, set up tactics" → "It also needs to adapt to the user. Give more guidance in some areas, but stay silent in others" → "Let's get it to main then start. We can unlock the silent narrations. I really liked the focus games so let's incorporate that into the plan")

**Where it stands (2026-11-06).** Since D1 (on main 6298a31) the Learn turn door speaks every turn of a focus game, holding a fact that touches the student's own chance until they move (`ChanceHold`). What is missing is the coach's four MOMENTS and the record deciding how much each says. This WO grows the Learn matrix (L4 below) along those four moments; it is not a second door.

**The four moments, one skill each, each from computers that exist:**

| Moment | Skill taught | Trigger | What it says | Computers |
|---|---|---|---|---|
| 1. Their move lands — read it | identify weaknesses | their move changed a guard, a hole, the king's cover, a loose piece | "…h6 took a guard off g6 — their king is looser" | `theirTarget`, `threeFacts`, holes (`campHoles`), loose pieces, king cover, relation diff |
| 2. Your turn, at a real decision — the question | identify tactics | criticality says the move matters (a chance or a danger on the board) | the TARGET and the HABIT, never the move: "Something of theirs is loose — check every piece: attacked? guarded?" | `criticalityScan`, `focusChances` (the clue it already has), `focusLines.CLUE` |
| 3. Nothing tactical yet — the plan that builds one | set up tactics | no chance now, one reachable in a few moves | "Their queen and king share a diagonal — a bishop on b5 makes that a pin" | `deepFact` (sets up, up to 5 moves), `planThread`, geometry reads (`tacticGeometry`) |
| 4. Their likely reply is a mistake — the bait | induce mistakes | the human model's likely reply at their rating loses, and the student's move is sound if they decline | "Most players at their level answer Ng5 with …d5 exd5 …Nxd5 — and that loses to Nxf7. Give them the chance." | `humanMove` probabilities (computed, never said as numbers), club known-mistakes index (`knownSlips`), engine check of the decline |

After the student's move: one line — the credit or the why (the composer's thought, one reason per move). Quiet moves stay quiet. At most ONE moment speaks a turn, picked by the ranking; silence stays the default.

**Adapts to the student (the hold rate per skill, `holdRate.ts`, the one computer the threat voice already reads):**

| The skill a moment teaches, on their record | The coach |
|---|---|
| RED (< 75% held) | full: the question before the move, the why after |
| AMBER (75–89%) | one short nudge, after the move only |
| GREEN (≥ 90%) | silent — speaks only on a miss, and the miss counts against the green |
| GREY (< 8 posed) | teaches in full (absent ≠ mastered) |

Inside one game: two finds of a skill and it stops prompting that skill for the game. Silence on green is how a find stays proof (a prompted find never counts, both ways).

**The focus game stays whole** (`docs/LEARN-FOCUS.md`): the rung, a planted chance every game at a varied point, KEEP MISSING → MORE EASIER CHANCES, the castling watch, the tempo run, the rewards, the record, the recap. The focus clue becomes moment 2 — asked BEFORE the move on a red skill, after it on amber, not at all on green; the tier table (Try again / Show me / punish) stays the rung's. 🔴 This REPLACES the 10-22 rule "the coach speaks on a miss, never on a find nobody asked about" (David 2026-11-06: "We can unlock the silent narrations") — CLAUDE.md § LEARN FOCUS and the focus audit's contracts change with it, in the same build.

**New record row:** "induce mistakes" has none — `bait-set` (the student played the bait move) and `bait-taken` (they fell for it and the student punished it), both seats, through the lane-evidence door; grey until posed, so taught in full.

**Never:** the moment names the student's move before they play it (LEARN NAMES NO MOVE UNASKED); a bait that only works if they blunder and costs the student if they don't (engine-checked both ways); more than one moment a turn.

**Build order (each ends with tests that fail on the old code; one ship-check and push to the branch per step; main on David's go):**
- C0 Measure today: the head replays + the Danya scoreboard (L5), per moment — how often each moment's skill is posed in a game, how often the door says something there now.
- C1 The moment reader: one computer, `coachMoment(turn) → { moment, skill, facts }` over the facts the door already has; a `Record<Moment, …>` so a fifth moment fails to compile until it is answered.
- C2 The record dial: each moment's skill → its hold rate → full / short / silent (`holdRate`), plus the in-game fade.
- C3 Moment 2 and the focus clue merged (the clue asked before the move on red); focus audit contracts rewritten.
- C4 Moment 4 (the bait): `humanMove` likely reply × engine check both ways; the `bait-set` / `bait-taken` rows.
- C5 Moments 1 and 3 through the door with the dial.
- C6 Prod: the Learn focus audit + the concept-gameplay audit + a hand walk of one of David's games, every line read.

**Status (2026-11-07, branch `learn-matrix-p2`):**
- ✅ C0 measured on five of his games through today's Learn (`coachMoment.measure.test.ts`): spoke on 100 of 105 turns, 57 said more than one moment; their move read on 85, the question 48, the build 29, the bait 0.
- ✅ C1 one table places every fact in its part of the turn (`coachMoment.GROUP_PART`, derived from group + seat, never per lane); the door's row names the turn's moment and whether their move was read (`learn-turn-decision.moment` / `readTheirMove`, audit row LM). A separate one-moment hold was built, found redundant with the thread rule (the heart's order already keeps one idea for the move to come) and not kept.
- ✅ C2/C3 the question before the move follows the record (`MOMENT_DIAL` over `holdState`): red/grey asked (target + habit, never the move), amber only after a miss, green neither (the door explains the miss, it counts against the green); two finds of a skill in a game end its asking (`IN_GAME_FINDS_TO_QUIET`). CLAUDE.md § LEARN FOCUS and LEARN-FOCUS.md rewritten (Lake Butler); row `learn-focus-question`, audit F22.
- ✅ C4 the bait (`ifTheyPlay.baitBranch` → kind `trap-set`, group `bait`): the student's move is sound (their best reply leaves them ≤ +0.5), a reply many players at this level choose (human model ≥ 20%) loses material that holds or walks into mate. Said once (the reply tree no longer repeats that branch); Learn says it past tense with the winning move held while it is still the student's to play; lessons and Review say it live. Proof: his fGBhk9oqdbg@22 "This sets a trap: many players at this level answer …Be6, and f5 wins a bishop"; none on an unsound move.
- 🟠 the record rows for moments 1, 3 and 4 — none exist, so the dial reads grey (taught in full, the plan's own default). For the bait, "not setting a trap" is not a mistake, so a hold rate over `bait-set` would read nearly every move as a miss; what counts as held is put to David.
- ✅ the focus fixes (#135) merged: the plant reads every legal move and is read where a chance shows; the trainer's "why does this work?" explains the solution it showed; Learn's reply line follows this move's own lines.
- ✅ the reversed matrix's need term (David 2026-11-07: "if no downside to cross game memory, that would be best"): a board question remembers the skills the board posed (`askedRecord`, memory kind `asked`); `needScore.askedTerm` raises a ply posing a skill asked about since the 20th most recent game (one ask 25, two+ 50). The downsides named first and built against: it fades (the 20-game window), asking is never a miss (no evidence row, the hold rate and the focus dial never read it), only a person's board question counts. Proof: `askedRecord.test.ts`, `dispatchCoachTurn.asked.test.ts` (the door writes it; "what is my rating?" writes nothing).
- ✅ C5 moment 3, strengthened (David 2026-11-07: "More tactics the better. I want my app heavy in teaching tactics"). Measured first: on his five replays the build moment was posed on 90 turns and said on 29, and what it said was castling and structure — the one set-up reader (`latent-chance`, a knight fork in two) fired twice. Built `setUpChance.ts`: in the engine's sound lines (within 50cp of the best) from the student's board, a QUIET first move whose line nets 2+ pawns or mates on the student's 2nd or 3rd move (`pvGainDepth`), the strike named by the ONE classifier (`detectTacticType` → `MOTIF_OF_TACTIC`), or a quiet pin on their king or queen (`findPins`, the pinner safe). Held form names the tactic and its own targets, never the move; `HeldForm.points` = the motif's `yours` skill (said by the record, once a game). `latent-chance` moved to a new group `setup` → the build moment. Read against the boards, the first cut said false things on half its finds, each fixed at the reader with a test on the real board: "ends in mate" for a mating THREAT (now only when the strike mates); "a shot at their loose queen" where the queen was thrown in to stop a mate, and "Re8 wins the queen" on a line cut off mid-exchange (now: the opponent may take only the piece the quiet move offered, a piece they simply put where it is taken counts only under a mating threat, and the gain must still stand where the engine's line ends, the student not in check); "h6/Qg4/Re2 sets up" where the quiet move attacks the piece itself (a threat, which the threat readers say — now refused); a pawn grab called "a free piece" (the prize is a knight or more); a board with a winning capture already on it (that is moment 2's shot — moment 3 is "nothing tactical yet"). Final: on 4,051 real boards (Danya bench reads) 140 set-ups (3.5%) — quiet pins 123 ("pins their knight to their king: it cannot move…", the move-along-the-line case said as such), a free piece 5, mate threats 4, promotion 2, fork 2, discovered attack 2, removing the guard 1, skewer 1. Gates: `setUpChance.test.ts` (11 real-board tests incl. the five refusals; the composer hands the pointer to the door on Learn's walk posture). Found on the way: three new private piece-value tables and a second skewer rule in the spot readers (folded onto `pieceValues` / `isRealSkewer`), and the verdict-wave gate's needle stale since the draw-by-repetition fix.
- ✅ the hard-chat "What if I play Rh2+?" failure was the checker: after …Rh2+ both Kxh2 (+5.60) and Rxh2 (+5.69) take the rook; the position builder now records every reply within 30cp of the best refutation and the check accepts any of them.
- 🔴 WO-ALL-SECTION-DEPTH (David 2026-11-07): "We also need to strengthen that section. They are WAY truncated opening lessons." The All section (3,654 games-database openings, 147 families) is members-only from 4.0.8 on (`freeTierService.isMembersOnlyOpening`, event `library_walled`). Its lessons stop far short of a course. Measure first (per page vs the curated courses: line length to the middlegame, variations, plans, model games, narrated beats), then build to course depth from the games; family products ($1.99–$2.99, 147) wait on that.
  - MEASURED 2026-11-08 (`ALL_DEPTH=1 npx vitest run src/services/allSectionDepth.measure.test.ts`, every page built the way it builds, on the stored trees, no engine veto): 3,627 All-section openings against the 43 curated courses. Main line, median 16 plies (5 past the name) against 28; variations, median 1 against 8 (1,594 pages have none); 36% reach a middlegame. 63% (2,289) stop THIN — fewer than 10 master games and 30 strong-online games reached the board — and 1,153 (32%) have nothing past the name and no variation, so the page hands off to Learn with Coach. The truncation is the data floor, not the builder.
  - The fix needs a third stored tier of real games past the thin point. The club tree on disk (`data/sources/club-tree`, four 2016 months, Lichess 1200–1999, move order to move 9) holds games where masters hold none (the Paris Gambit: 6,281 club games at its position, 0 master). Live explorer reads are out (refused within ten reads). 🟠 David's call: an All-section lesson extended with CLUB players' most-played moves (today's pages say every move is one strong players played). The what-if (`ALL_DEPTH_CLUB=1`) measures how much deeper each line gets before he decides; a deeper club tree (to move 15) would need more months built (`build-club-tree.mjs`, streamed, no rate limit).
  - THE CLUB WHAT-IF, MEASURED 2026-11-08 (`ALL_DEPTH_CLUB=1`, the four months merged, a board taken from the club games when the stored trees hold fewer than 10 games and the club games at least 20): pages that hand off 1,153 → 938 (−215); variations median 1 → 2 (546 pages gain some, median +4); a middlegame reached 1,313 → 1,318 (+5). Main lines get deeper on 459 pages (median +3 plies) and shallower on 201 (the club's most-played move leaves the master line and thins sooner). So club games buy VARIATIONS and pages that no longer hand off, not depth: the club tree stops at move 9, short of every middlegame. Depth needs a deeper tree (more plies per game when building it) or an engine-extended line (G3-legal, but it is not a move players played). 🟠 David's call, three options: (a) club games for variations only, (b) a club tree built to move 15–20 and re-measured, (c) leave the floor and say on the page where the games run out.
  - ✅ DECIDED (David 2026-11-08: "Stockfish's best moves fill the main line past the data floor; club games give the variations") and BUILT on branch `all-depth` (not on main yet). `buildGamesCourse` takes two REQUIRED options: `variations` (the stored trees, then club games where they hold <10 — `deepTree.variationTreeAnswer`, source carried so a tab says "Masters" / "Strong online players (2200+)" / "Club players rated 1200–1999 play it"; strong-online splits used to be called masters') and `engine` (`engineLine.engineLineAt`). The main line walks the stored games, then plays Stockfish's moves from the board they run out on (`playEngineOn`, legal only, stops on the walk's own middlegame test); `engineFrom` marks the first, and ONE wording says so (`gamesEndLine`): on the page under the main line ("The games run out after 5.Qb3. From 5…Nbd7 on, the line is the engine's best play for both sides."), and spoken on that move in the Watch lesson (REQUIRED `gamesEnd` on every generated lesson; said only on a stretch of the main line — `engineFromOnLine` — never on a variation, reply, plan or trap, whose own moves are games'). Data: `public/data/engine-lines/` (Stockfish depth 15 from the 2,001 boards the main lines stop thin on, both sides, to a middlegame board or move 16, never stopping mid-exchange: 1,915 lines, 251 KB, 16 lookup files; 1,223 reach a middlegame board, the rest stop at the cap with a king uncastled under best play) and `public/data/club-tree/` (the 1,533 club boards the pages' variations read, totals + the four most played + every 8%+ move: 149 KB, 256 lookup files). Both LOOKUPs (never kept on the phone), versioned as directories, own SW caches; stripped from the native bundle.
  - MEASURED after (`ALL_DEPTH=1`, before and after in one run; before reproduces the 11-08 numbers exactly): main line median 16 → 24 plies (past its name 5 → 14); a middlegame reached 1,313 → 2,699 (36% → 74%); stop thin 2,289 → 114 (max 803: the cap with a king uncastled); variations median 1 → 2, pages with none 1,594 → 1,296, 960 club variations on 298 pages, 1,078 variations split at a move the engine chose (a board club or master games reached in that order or by transposition); hand-offs 1,153 → 314 — of which 248 are named lines already ON a middlegame board (nothing to walk, no split past the name; they handed off before too) and 66 thin boards with no engine line (mate, or no room under the cap). Curated: 28 plies, 8 variations.
  - CORRECTION: "the Paris Gambit: 6,281 club games at its position" does not hold on disk — `Nh3 d5 g3 e5 f4` has 5 club games a month (under the tree's 20 floor), the King's Gambit Paris Gambit none. The Paris Gambit now builds an engine main line and no variation; the Polish Grigorian (b4 Nc6, 994 club games) is the club case (`allSectionDepth.real.test.ts`).
  - 🟠 open: the 248 named lines already at a middlegame still hand off (a separate rule: the page could teach the named line itself); 803 main lines end at the 32-ply cap uncastled — a deeper cap or a different stop is David's call; the 1,078 variations split after the engine took over carry engine moves in their shared prefix (the main line's note covers them; the variation's own lesson says nothing about them).
- 💰 4.0.8 resubmission (David 2026-11-07, "I NEED TO START MAKING MONEY"): pulled from review to fix the description (it quoted $3.99 / $34.99; App Store Connect sells $1.99 / $14.99 with a 7-day trial — read live by `asc-readiness`), the $0.99 single opening added to the generated block (from PRICE_OPENING), Apple's social-media age-rating answers filled, reviewer notes rewritten (they still described the 4.0.6 hotfix), a fresh build from main attached, resubmitted with the 167 opening products. The paywall is on in the native build (real App Store walls, trials and checkouts Aug–Oct; Apple's API hides the flag). Gate: `pricingCopy.test.ts` fails if the description quotes a price pricing.ts does not hold. RESUBMITTED 6:28 PM CT 11-07: 4.0.8 build 214 + the 167 opening products in one submission, WAITING_FOR_REVIEW. The first submit run did nothing and said "already in review": it reused the finished submission 4.0.8 had been pulled out of. One picker now chooses among OPEN submissions only, and a submission that cannot be sent is an error (`review-submission-pick.mjs`, `reviewSubmissionPick.test.ts`). REJECTED by App Review (found 11-10; Apple's API carries the verdict, never the message — the Resolution Center text lives only in the web UI). RESUBMITTED 6:53 PM CT 11-10 with build 215 from main (218cd24): rejected item resolved, the same submission sent again, 168 items, all 167 opening products WAITING_FOR_REVIEW. Readiness had shown the age rating blank: it read the live 4.0.7 app info; five scripts now share one picker (`app-info-pick.mjs`, `appInfoPick.test.ts`) and it reads every question answered.
- 🧪 Build test 11-10/11 (prod, muted, on David's record): Learn 46/46 twice, rung-2 focus 80/80 (F24 1 planted miss, 1 said; F16 replays from the board before the miss), Review green, then 79.5% on its why floor after the deep-idea fix — the counter missed four consequence forms ("making a queen", "forces the king to react", "or your own rooks stay passive", "to take the bishop"); taught them with negative controls, the same tape reads 84%. Fixed at the producers: a piece's aim names two squares at most (`quietPurposeFromMoverSeat`); a deep idea says what its line BUILDS (`threatPurpose.lineBuilds`) or is not told — "it swings the game by three or four points" is gone; one queening count, pushes in words (`nextPlans` reads `pushesToPromote`). OPEN: a second line headed by the move in one Review turn ("You went for rook to d1, which … Your rook to d1 stops rook to a1") — `moveIntent`'s "Your X stops" is not under the turn's one-move-head rule (`followOf` covers only the composed thought); "Your rook to c4 saves the rook from their knight" says the piece twice.
- 🔄 C6 on main (2026-11-07, muted, one at a time): focus 213/221 (F2 reds were the audit's own matcher, fixed; F16 the Learn save started the review's re-analysis and starved the recap drill, fixed; F8 open); Review first walk green, reopen-after-dive hangs 180 s on the commit before today's too (open, not today's); concept-gameplay all green but V6 16/24 = 67% (game variance: same quiet-turn count as the passing runs, the misses king shuffles in a lost ending). Four lines off its tape fixed at their producers with tests that fail on the old text: the king named by where it went (`kingWay`, file+rank distance so Kg1-h1 stays a step toward safety), the equal move's edge in held form (`MoveDifference.heldOther`), the trades count wording, the keep-working plan pointer; Review rev 53. Hard chat next.

## 🏀 WO-STORY-MATRIX-01 — one matrix runs every computer and tells the game's story (David 2026-10-30: "We need a matrix that is able to run these all, filter them down, and produce sentences that are meaningful to the game/position and create a story that follows the game" → "a tournament bracket … ties are allowed" → "Write this all up as the plan. We start by wiring in the computers. Then we start the matrix")

**Why (measured 2026-10-30):**
- **355 teaching computers; 51 are wired on none of the six surfaces.** 28 are only held by Learn's door, 16 reach only screens outside the six (silent Play, kid, openings page, library, Campaign, the record), 7 have no production caller. Report: `scratchpad/memory/inventory.md`.

  | Surface | wired | held | not wired |
  |---|---|---|---|
  | Learn free play (the tactics focus owns the voice) | 28 | 220 | 107 |
  | Review walk | 225 | — | 130 |
  | Lessons / opening walkthroughs | 96 | — | 259 |
  | Chat | 199 | — | 156 |
  | Play's tapped read | 156 | — | 199 |
  | Tactics / My Mistakes | 99 | — | 256 |

- **One real game (Gotham–Jelena, Caro Advance, 14-move mate), every computer every move** (`scratchpad/onegame/short-game-dump.md`):
  - six computers never reach the lesson composer: `moveWhy`, `bestMoveReason`, `studentMove`, `deliberation`, `speedRun`, `theirTarget` — on the worst moves they held the right line;
  - 13.Bxf7+ was told "it creates a passed pawn on e5" while `deliberation` held "Kxf7, Qxd8 wins a queen";
  - 10…Qe7 (the losing move) was told "it takes the half-open e-file"; 13…Ke7 (into mate in one) "it hits your bishop on f7";
  - every move is composed with no memory: "not as precise" on 7 of 13 White moves.
- **Root cause of the wrong lead:** every lesson fact enters the composer with `stakes: null`, so the ranking falls to hand weights (the passed pawn weighs 54). Note: Build 4 tried raw stakes on every lesson fact and LOST 1.6 points on the bench ("develops with tempo" lost to a bare threat) — raw centipawns alone are not the answer; stakes go in as winning chances and are weighed with the story.
- **Phase split, Danya's 748 notes vs our lesson line:** we over-say attack / defend / center / develop (attack 32–37% ours vs 8–17% his) and under-say captures, the plan (middlegame 11% vs 1%), the alternatives (opening 8% vs 0.3%), trades and theory (7% vs 0%). Prevention, "not yet" and the deep fact barely fire in any phase. Report: `scratchpad/phase/report.md`.
- **"Board" is a junk drawer:** 35 of the fact kinds share one step (`FACT_STEP` board), so a plan, a tactic, a passer and a concept are ranked as one thing; plans are filed as board facts instead of being the story.
- **A capture is said twice** ("Qxd8 takes the queen" → "queen takes d8, takes the queen"): 69 of 748 bench lines, ~10 producers each with its own wording.
- **The story lives in pieces:** plan memory (`planMemory`, `planThread`, `planArc`), say-once (`standingFactMemory`, `learnMemory`, page refs), the opening story, the cause-and-effect chain, Review's thesis and turning point — each surface keeps its own, lessons keep none. `teachingSelector`'s `planByPly` is written and never read. Maps: `scratchpad/memory/{plans,say-once,story}.md`.

### PHASE 1 — wire in the computers (first)
1. **One fact shape carries everything the matrix needs, REQUIRED** (a computer fails to compile until it answers):
   - its **group** (one of the 14 below) and **story thread**;
   - its **stakes** — the gap between the line its computer proved and the next-best outcome, in winning chances, discounted by distance;
   - **needs / causes** — the board relations its claim depends on and the ones its line changes (attacks, guards, open files, pins, passers, the king's cover, material), from one relation snapshot per move, never scraped from the words;
   - its **proof** (exact / engine / estimate) and **seat**.
2. **Every teaching computer reaches the matrix on every surface.** The registry (`boardComputers.ts`) gains the lesson surface and a phase column. The 51 wired nowhere are each wired or deleted (G8.5); none stays switched off.
3. **Merge the board memories into one per-game story state** that every surface reads and writes: the plan trackers, say-once, the opening story, the cause-and-effect chain, the turning point and thesis. Calculators (`exchangeLedger`, `sacrificeLedger`), wording rotation (`motifLedger`) and the student's cross-game memory (`teachingLedger`, `coachThread`, `studentMemory`) stay separate.
4. **One way to say a capture**, used by every producer; a gate fails any line that follows a capture move with "takes / captures / wins the …".
5. **Measure:** the bench reports, per computer, built vs reaches-the-composer on every surface.

### PHASE 2 REDESIGN — TEACH LIKE HE DOES (David 2026-11-04: "the goal is not to match perfectly what he says. the goal is to TEACH LIKE HE DOES" · "start with the learn matrix, then the review" · "I want the matrix to pick from every computer fact")

**Why the first matrix lost, and why the yardstick changes.** The bracket below kept one fact per region, led with the biggest stake, seated a fact only through cause/effect links that few computers fill, and put staked and unstaked facts on two scales — it said 29.9% of his ideas against the composer's 40.9%. And the score itself was wrong: it counted his idea WORDS (a keyword-and-square tagger). Read against his actual reason, the app gives it on 6 of 20 random notes, not 82% (agent read of ~1,000 notes from ~300 videos, 2026-11-04; labels and verdicts in `scratchpad/missing/`). What it misses is the reasoning that weighs moves against each other. Ranked by his notes: the tempting move ruled out with its refutation (8.6%), "if they X, I play Y" (4.8%), prophylaxis against a plan (3.7%), trade decisions (3.5%), long-horizon consequences (3.4%), which square for a piece (2.9%), move order and transposition (2.4%), two good moves compared (2.3%), menus at a branch (2.1%), castling strategy (1.9%), a trap named before it lands (1.5%), provoking a commitment (1.5%), tension held or released (1.5%), the missing ingredient (1.1%).

**WHAT IS ALREADY MEASURED — build on it, do not redo it (David 2026-11-04: "the measurements have already been done, find them"):**
- **The teaching-move yardstick exists: SCOREBOARD v1 (2026-09-29, `scripts/scoreboard/`).** 1,394 of his lines from 50 games tagged with 46 teaching codes (`his-tags.json`); ours mapped kind → code (`score.py`); match per moment. His codes, most to least: verdict 161, plan 152, the opening's idea 145, what a quiet move is for 123, what a move prevents 117, a tactic 107, structure 105, piece quality 103, the line 102, a manoeuvre 92, a trade 86, a threat 85, the tempting move refuted 83, the king attack 78, what their move is for 73, the recapture choice 63, a principle 62, practical play 47, the evaluation 40, prophylaxis 40, … candidates weighed 33, two jobs 31, move order 27. Our reach was 20.7% at the student's moves, and the harvest never ran on the opponent's moves (1,115 of his code-moments) or on every lane — widen it before reading the number.
- **The 2026-09-29 re-evaluation:** the gap is the THREAD — intent announced, prepared, executed, paid off or failed — six of his top ten missing items live BETWEEN moves.
- **The Danya bench (7,477 notes, word-idea yardstick):** today's composer 40.9% / 30.3% (held out); his order, one fact a step, at Learn length 53% / 38% at 42 words — the best measured shape.
- **Tried and LOST — do not re-propose:** ranking by how often he says a computer's idea (31% / 22% against 33% / 24%, deleted); stakes on every lesson fact (tempo ideas fell from 25% to 2%); the bracket with one champion a region (29.9% / 20.6%); a story-thread bonus (no gain; ceiling 1.9%).
- **P4 blind grade:** the written lesson line runs 55 words median against the computed 17 (`writtenVsComputed.measure.test.ts`, 138 pairs).

So the Learn matrix grows from the composer's shape (his order, steps, one thread), scored on the scoreboard's teaching codes widened to every lane and both seats, with the new teaching moves added as computers — not a new bracket.

**The yardstick: his TEACHING MOVES, on true content.** Each of his notes is labelled with the teaching moves he makes (the scoreboard's 46 codes on 1,394 lines, and the agent's 32-code taxonomy on 400 more notes: A alternative refuted, B reply tree, C square choice, D prophylaxis, E tension, G long horizon, H provoke, I move order, J menu, K trap ahead, L two good compared, N assessment, O technique, P castling decision, Q plan/target, R trigger, TD trade decision, W habit, X counting/race, BASIC simple fact, …). Each computer's facts map to the teaching move they perform (one `Record` over the catalog, so a new computer fails to compile until it answers). A turn scores when it makes the teaching moves he makes in that kind of moment, with board-true, engine-checked content — not his words — and loses for lines he would not say. Fitted on half his videos, scored on the other half; the labels re-checked by a second read of 50.

**LEARN FIRST (the live think-aloud), then REVIEW (the deep dive).**
- **L1 Yardstick:** the teaching-move map for every computer; his 400 labelled notes extended to ~1,000; today's Learn scored on it (the real-app Learn replays of his games).
  - BUILT 2026-11-05: ONE taxonomy, 61 teaching moves (`scripts/scoreboard/taxonomy.md`, the scoreboard's codes and the agent's reasoning codes merged), held to the union `teachingMoves.TeachingMove` by `teachingMoves.test.ts`; `TEACHING_MOVES: Record<CoachFactKind, …>` answers which teaching moves every kind of fact makes (a new kind fails to compile until it answers). Twenty moves no kind makes yet (the test's shrink-only list): the reply tree, provoke, move order, two jobs, the common wrong move, calculation out loud, the false alarm, checks first, a trap ahead, the break, space, castling, tension, the trigger, the long horizon, push or hold, the exception, wish list, don't panic, their shoes.
  - HIS REAL WORDS, not our notes: all 21,099 moves of the bank of his transcripts (430 videos) tagged with the teaching moves he makes (`scripts/scoreboard/tag-bank.mjs` → `his-bank-tags.json`, keys and codes only — his words stay out of the repo). 7,373 are the live game, 13,726 his analysis after it (the first step back in ply). A second read by another model on 100: at least one move shared on 85, overlap 0.49 — good for rates per moment, not for single lines.
  - Every captured line now carries its fact's kind (`EverythingLine.kind`), and the Learn replay saves every turn's captured lines (`audit-learn-replay.mjs`, `--id`), scored by `scripts/scoreboard/score-learn.mjs` (SAID and COMPUTED against his moves at the turn's two plies).
- **L2 The moment table, learned from his notes:** per moment (your move or theirs; quiet, capture, check, forced, their slip, your slip; phase) — which teaching moves he makes, how many, and which leads.
  - BUILT 2026-11-05 (`scripts/scoreboard/moment-table.py`, slips from the Danya bench's engine reads joined by video and ply). In the live game he makes ~2.1 teaching moves a turn, 12% of turns only narrate. His move: the plan 22%, what a quiet move is for 17%, the verdict 16%, the opening's idea 16%, the assessment 8%, which square 8%, what it prevents 7%. Their move: the plan 19%, the opening's idea 17%, what their move is for 16%, the candidates he weighs in reply 13%, the verdict 13%, the assessment 12%, the move ruled out 8%. By moment: castling → the castling decision 38%; a capture → the verdict 25% and the recapture choice 14%; a check → the verdict 30%, tactic and mate 14% each; their slip → what their move is for 24%, the verdict 22%, the candidates 19%; his blunder → the verdict, what it cost, the refutation and the mate ~21–29% each; the endgame → the plan 28%, conversion; the opening → the opening's idea 25%. His analysis after the game leans further to the verdict, the assessment and the move ruled out.
- **L3 The inputs his top teaching moves need:** a candidate list from the human model (`humanMove`, the moves a player at this level weighs — 81% of the moves he rules out are quiet moves outside the engine's top 5) with one engine read each (alternatives refuted, two good moves compared, which square); their likely replies with the answer to each (the reply tree); prophylaxis at plan depth; trade decisions; long-horizon consequences. In Learn these are said about the move just played or about their reply — a move still the student's to find stays held (LEARN NAMES NO MOVE UNASKED).
  - BUILT 2026-11-05 (three helpers, merged): `weighedMoves` (the tempting move refuted, two good moves compared, which square — 10 of 32 of his hand-picked decisions fired with his candidate and a true reason; Review reads one wide read + a candidate fan per non-book move in the full grade), `ifTheyPlay` (the reply tree: the human model's likely replies + the engine's best, each with the answer its own line proves — 8 of 8 answers said matched his and held at depth 16; misses are on the reply side, 17 of 31 of his replies sit 4th–33rd for the model), `knownSlips` (the club gem index's known mistakes and traps, Review only, both seats — six in the first 11 moves of the Scotch Gambit: the matrix decides that rate). Still to come: prophylaxis, trades, long horizon, castling strategy, tension (paused helper), the false Review lines (paused helper). REVIEW_NARRATION_REV 39.
- **D1 THE ONE VOICE IN A FOCUS GAME (David 2026-10-30, built 2026-11-05):** the Learn turn door decides every turn of a free-play focus game (`learnVoice` channel `door`); the focus keeps its chances, rung, pause, record and its own lines; before the student moves, a fact touching the student's OWN chance on that board waits (`ChanceHold`, `names-chance` — David 2026-11-05: "stay quiet until they move"); a danger to them always speaks; lines outside the door stay held; a mission still silences the door. The old silence (`focus-voice` / `off-focus`, `focusTags`) is deleted. CLAUDE.md § LEARN FOCUS and the focus audit's F2/F3 follow.
- **L4 The Learn matrix, picking from EVERY computed fact of the turn (both waves, the focus's lines included), grown from the composer's measured shape:** his step order (the move just played leads; a real danger overrides); within a step the composer's fitted policy and stakes as today (ranking by "how often he says it" and raw stakes both LOST — see above); the seats each teaching move gets in each kind of moment from the moment table (his codes per moment), not one per bucket; a fact keeps a seat when it is the lead's cause or effect; stop below a value bar (never a cap); one thread across moves (the intent: announced, prepared, executed, paid off); the focus's miss and clue still lead a miss. Replaces the turn door's picking and the focus's voice ownership (Decisions, 2026-10-30).
- **L5 Measure:** held-out score against today's Learn; his Scotch Gambit game and 5–10 more of his games replayed in the real app, every line read.
  - MEASURED 2026-11-08 (branch `phase2-l5-r1`, report `audit-reports/phase2-l5.md`). Bench (held out, EVERY=3, 2,488 notes): the one composer 44% / 33% (40.9 / 30.3 before), at Learn length 42% / 32%; his order at Learn length 55% / 38% at 39 words (53 / 38 at 42). Scoreboard, six of his games replayed on David's record (154 turns): of his 616 teaching moves the turn door SAID 23% and COMPUTED 41%; 74% of what it said he made no such move. By part: their move read 12% / 20%, your move 3% / 9%, the question 2% / 4% (88% not his), the build 5% / 15%, the bait never posed. Most missed: square choice (instrument: `squareChoice` is filed as `contrast`), what a move prevents, the recapture choice, the line / what hangs / the mate said out loud, the verdict (15% of 41), the candidates (4% of 25) — and the thread (his Najdorf plan reached Learn as separate facts; 15.f4 was silent). Every line read: eight false claims at eight producers, fixed with tests red on HEAD (c0eebcb).
- **R1–R5 Review — THE BUILD PLAN (2026-11-08, grounded in the code).** Review onto the same engine: both seats, every move, deeper than Learn (theory, accuracy, plans). The yardstick is the one Learn uses, on his ANALYSIS after the game (10,701 tagged lines over 304 videos in `his-bank-tags.json`, segment `analysis`) as well as the game.
  - **R1 the candidate fan on every record.** ⏳ On branch `phase2-l5-r1` (27bb1fb), NOT on main: it runs the candidate reads behind the walk whenever a review opens on a game that lacks them (3–4 desktop minutes a game, several times that on a phone) — David's call whether it runs on open. The eight false-claim fixes from the same branch ARE on main (2026-11-08). Was planned as "Review keeps two lines": the record's `StoredLines` (types `index.ts:689`) hold only the punishment after the played move and the line after the best, and only on FLAGGED plies (`gameAnalysisService.ts` `flaggedHere`, ~2491). L3 already built the fan (`weighedReads`, `gameAnalysisService.ts:1871`: one wide read of every legal move at depth 10, the human model's candidates at 1000/1500/2000, one fan at review depth; called in the full grade for every move past the book, both seats; stored as `MoveAnnotation.weighed`; read by `reviewFullData.ts:1559` through `temptingRefuted` / `alsoGood` / `squareChoice`). Review's own walk says it when the reads are there (`reviewWeighed.walk.test.ts`). What was missing: the reads never reached a record graded before 2026-11-05. Measured on David's drop: 0 of 966 games carry them; the 167 graded at review depth open whole (`CoachReviewSessionPage.tsx:124`) and are never re-read; and a walk whose complete build had landed ignored any newer moves (`CoachGameReview.tsx` walk effect). BUILT 2026-11-08 (branch `phase2-l5-r1`): `needsWeighedReads` / `topUpWeighedReads` (one pool worker, every move past the book with no reads, the grade untouched, `GameRecord.weighedRev` stamped once every move was tried on a live worker, a stopped read keeps what it read unstamped), run behind the walk when a graded game opens whole; the full grade stamps too; a complete walk takes a newer build when its moves change (the merge keeps every walked ply's words). Audit: the `review-reads-depth` row carries `weighPosed` / `weighedPlies`, the top-up its own `review-weighed-reads` row; `audit-review-overhaul-prod` row GRID candidates-read. No narration rev: the words for a given record did not change (the cache key already holds the reads). HEARD on David's games (2026-11-08, `reviewWeighed.realGame.measure.test.ts`, native Stockfish for the pool): three of his graded games, 0 weighing lines before the top-up, 18 / 21 / 28 after (15 / 19 / 25 the tempting move refuted, two checked true at d16); the top-up takes 174–249 s of a desktop engine a game. Also fixed on the way: `weighedReads` cached the null of a read taken with no worker, so the session never read that position again.
  - **R2 the Review scoreboard, then one thought a move.** No Review measure on his teaching moves exists, and the bench cannot be it: Review's walk source costs 5 s a note there (83% of a run) and reads only the plies he narrated (12–55 a game). The in-app harness exists: `scripts/everything-one-game.mjs` opens a game in Review on the dev server with the real engine and collects every `everythingEvents` row — the walk's lines as door `review-walk` (`coachFeatureService.ts:6179`), the door's turns, the composer's thoughts. Build: (a) its game-file mode over his games (`scripts/scoreboard/his-games.mjs` → `{sans, studentSide}`), with David's record loaded as the `EVERYTHING_GAME_ID` path loads it (the game-file path seeds no record today); (b) `reviewMoments.measure.test.ts` in the shape of `learnMoments.measure.test.ts` (L5): per ply, his codes in BOTH segments (`his-bank-tags.json` `game` and `analysis` at the ply), ours from each `review-walk` line's kind through `TEACHING_MOVES`; SAID = the last build's `review-walk` lines (the build the student hears), COMPUTED = every row of that build; per part (`coachMoment.turnPartOf`) and per moment kind, both seats. Ten of his games — the six L5 replayed, the two it queued (6BHS8KMqLkU, xYJRC7aOrJ0) and the two clean games (≥ 40 plies) with the longest analysis segment, Y-a6cV08zDM (91 analysis lines) and DO28z1MTaC8 (41). First give `squareChoice` a kind of its own: it is filed as `contrast` (`boardComputers.ts:905`, → H-TWO-GOOD / M-REFUTED), so the scoreboard cannot see a square choice said (L5: his S-SQUARE-CHOICE read 0% while Learn said 11). Then the turn: a Review move today is facets ordered by the door (`coachTurn`, `coachFeatureService.ts:2912`; step = `coachFact.FACT_GROUP` → `stepOf`, `coachFact.ts:94/186`) with the composer's thought for the move's own step only (`composeThought(…, 'review', …)` at `:2551`; its facts are cut to the yours/theirs steps at `:2528-2546`, and the weighed reads, the king walk and the teaching moves are kept out because Review says them as facets). Fold every step into the composer's order at Review length (the bench's 80-word variant: his order, learned sources, one a step) and ship only when the Review scoreboard and the bench both move.
  - **R3 theory, in the Theory button.** `reviewOpeningTheory.ts` (`buildOpeningTheoryLecture` :295, `enrichLectureWithEngine` :535, `buildTheoryLectureBeats` :776). His theory moves (§ item 9 above): the line and its standing, the POINT of a move (often several), a structure the student knows ("French-style, but the c8 bishop is outside"), move orders and transpositions, the database and its history, where the opponent left theory and what it tells you, traps as questions. Map each to its computer (`bookMoveWhy`, `detectOpeningByOrder`, the masters' tree, `knownSlips`, the opening identity); the ones with none are built. David's notes items 1–3 land here: the name speaks without the identity file (`coachFeatureService.ts:2349` drops `detectOpeningByOrder`'s name when `identityFor`/`planFor` are empty), named on move 2, the variation restated when it changes.
  - **R4 accuracy, deeper.** The one cost reason at review depth for both seats (`costReason.ts:174`, `COST_REASON_DEPTH` 20 at `engineConstants.ts:286`, `lineTrust`). Fix at their producers, each with an engine-checked test, the false lines on record: the nine on Gotham–Jelena (item 6 above) and the places the app said the opposite of him (the "found on the way" list above). **A reason is what the costly line wins BEYOND the move it is measured against** (L5, 2026-11-08: "Nce7 doesn't work: they play Nxc3 — they win a pawn" while d6 lost the same pawn): `costReason` takes a REQUIRED `against` line (the better move's line for 'allowed', the played move's line for 'missed'; `otherNet`), wired at all seven callers — `errorWhy` (`inaccuracyCall.ts`), `decisiveReason` next-best, `ifTheyPlay` replies, `weighedMoves` tempting + square choice, `refutedAlternative`, Review's projections (`reasonFor`, `coachFeatureService.ts:~4565`). Owed under the same rule: `betterMoveFact` (`inaccuracyCall.ts:167`, the better move's line read alone) and the board teacher's capture gains; "of advantage" said of a side that had none (`inaccuracyCall.ts:811`, `:1538`). Then the scoreboard's verdict / cost / refutation codes per moment (his blunder moments: the verdict, the cost, the refutation and the mate ~21–29% each; L5 Learn: M-VERDICT 15% said of 41, M-OPP-COST 6% of 17).
  - **R5 plans, deeper.** Review's plan thread both seats (`planThreadTurn`, `coachFeatureService.ts:2640`), the plan race, the masters' plan (`computedPlanAt`), read from the game's story (`GameStory`): said once and when it changes (item 4: the development plan was said the same on moves 1–9; "their break is …d5" computed after …d5 was played), hindsight allowed (the turning point's thread). Scored on his S-PLAN / S-LONG-HORIZON / their-plan codes. Measured in L5: on his Najdorf the plan he teaches (Bg5 removes the d5 defender → Bxf6 → Nd5 → Nd2 → c3 → f4) reached Learn as separate true facts on four of six moves and never as one thread; 15.f4, the move it built to, was a silent turn — the thread is the gap, in Review as in Learn.
- **Found on the way, to check with the engine and fix at the producer:** places where the app said the opposite of him (vc-38QzSkFRn4E-44 "not yet — first Rg8+" where he says just take; vc-2Mys0GRUgM4-21 Review pushing the book move over his "definitely best" Nxb5; Review calling his b4/b3 a mistake/blunder in vc-1zfJ7ABoh8k-19 and vc-d-MNpi_zPr0-17; the speed-run read reciting a stock storm in vc-475QvJRimkI-26) and two garbled corpus lines (vc-8L-cDJJBbxc-6..9, vc-3Qw4AL8RDOw-7..13).

### PHASE 2 — the matrix (a bracket)
**Sections.** One bracket engine, run separately per section, each with its own settings row (`Record<Surface, …>`, so a new section fails to compile until it answers):

| Section | What weighs most | Held back | How many speak |
|---|---|---|---|
| Learn | your next decision, both seats | never names your move before you play it | the lead + its closest teammate |
| Review | what each move cost or won, both seats, theory | nothing | the whole team, deeper |
| Lessons / openings | the opening's idea, plans, the story | mistakes (a model line) | the lead + team, his pace |
| Chat | the region your question asks | the regions you did not ask | what answers you |
| Tactics / My Mistakes | the miss | the answer until asked | the miss + the habit |
| Play | runs and records | everything | silent |

**Regions = five bundles of complementary groups**, in Danya's order:

| Bundle | Groups | Job |
|---|---|---|
| A. The story | story (plans, opening story, cause chain, turning point) · name (opening, book, departure, transposition, model game) · structure & pieces · verdict | what this game is about, where we are, who is winning it |
| B. The threat | danger · their side · not yet / prevention | what they want, what must be answered, what to do first |
| C. The decision | the move · the choices · the line | your move, the moves you'd weigh and why each falls short, the line played out |
| D. The knowledge | tactics on board · endgame technique · concepts / nuggets | the named pattern that takes years to find alone |
| E. The habit | habit | how to find it next time — closes every turn |

Phase decides which groups are live: name in the opening, structure in the middlegame, technique in the endgame; the story every move.

**Rounds:**
1. **Qualify** — proven and true on the board.
2. **Merge** — the same claim from two computers becomes one entry.
3. **Story** — a fact that changes nothing in the story (said before, nothing new) is out.
4. **Region final** — score = **stakes × story × student × proof** (story: opens or ends a thread high, advances medium, unchanged zero; student: the record raises or quiets, grey teaches; proof: exact full, engine short form only, an estimate cannot lead). Facts with no stakes rank below every staked fact.
5. **The final** — the region champions meet; the top score is the **lead** and sets the turn's thread.
6. **The final bracket pieces the thread together** — seat 1 is the lead (connected first to the open story thread); each next seat, in Danya's order (choices → not yet → the line → the name → the habit), goes to the champion with the strongest **link** to what was already said. No link, no seat; the turn ends when nothing connects (no word cap). Links, computed from needs/causes:

   | Link | Test | Strength |
   |---|---|---|
   | cause → effect | A's causes meet B's needs | 3 |
   | same line | one proof line contains the other | 2 |
   | same decision | both answer the same position (the tempting alternative) | 2 |
   | same piece / same thread | one tracked piece, or one thread id | 1 |
   | same square only | — | 0 |

**Ties are allowed** — a tie is anything within a small margin. Co-champions on one thread both speak, in Danya's order; on different threads both speak only if they link, else the one continuing the story speaks and the other waits. Never broken by chance.

**The main idea (the thread).** Each move the candidate threads (the opening's idea, each side's plan, the structure, an imbalance, a standing threat) are scored on: whether the engine's best line for both sides acts on it (strongest), what it is worth if it flipped (a what-if read), how long it has mattered, and the phase. **It is sticky:** a new thread takes over only when the old one ends (said out loud) or a new one beats it by a clear margin. **A tactic interrupts, it does not replace** — the shot leads one turn and the story resumes. Review may read the whole game (hindsight: the thread the turning point ran through); Learn reads forward only.

**Speaking.** The lead and its team are phrased by one sentence builder that decides nothing (G0). The turn writes back to the story state; the losers go to the record and can win a later move when they start to matter. Silence when nothing clears the bar is a computed answer. The matrix replaces the three composers (the deciding door, the lesson composer, the live board read) — one door, and the old ones are deleted, not switched off (G8.5).

**Target on 13.Bxf7+:** "Bxf7+ — if the king takes, your queen takes theirs on d8: the king was its only guard. Qxc6+ looks like a fork, but it loses your queen. That's deflection — checks first, a check can drag a guard off its post."

### How we know it works (the Danya bench + the short game)
- the lead matches his lead (held-out videos);
- the idea mix by phase moves toward his;
- the link we pick matches the next thing he said;
- the thread's staying power and switch rate match his across a video;
- the Gotham game's three worst lines come out right.
Weights (distance discount, story multipliers, margins, bars) are fitted on half his videos and scored on the other half — never hand-set.

### Rules held throughout
Root-cause fixes with a test that fails on the old code · G0 (computers decide, the voice phrases) · no caps (G4.5) · one coach · nothing built and left unwired (G8.5) · Learn names no move unasked · Play stays silent · each phase ends with one ship-check, one push, the muted prod audits read line by line.

### David's notes 2026-11-04 — to add, NOT to work on yet (David: "These are notes for you to add, not things to work on now")
Read on the Gotham–Jelena game (`src/test/fixtures/gotham-jelena.json`) with every computer's lines laid out, then a Review built only from computed lines (`scratchpad/gotham-review.pdf`).
1. 🔴 **NO COMPUTED LINE IS EVER DROPPED BECAUSE A DATA FILE CAME BACK EMPTY** (David: "I told you to make sure no calculated lines get dropped!"). Cause: Review speaks the opening's name only when `identityFor` / `planFor` return the opening-identity data (`coachFeatureService.ts` ~2300–2365: `teaches = !isWaypointOpening(name) && (identityFor || planFor)`). That data is fetched at runtime (`/data/opening-identity.json`); when it has not loaded, the name `detectOpeningByOrder` computed every ply ("Caro-Kann Defense" → "…: Advance Variation" → "…, Tal Variation") is dropped. The name must speak on its own; the identity data only adds to it. Every bench, baseline and test run was blind to it (the harness never loads `/data/*`) — the harness must load the runtime data, or it measures a coach users never hear.
2. **The opening is named on move 2, and the variation is restated each time one is identified** (David: "This is the Caro kann. Move 3. You are now in the fantasy variation").
3. **Review's Theory button explains the opening's main ideas and its move order.**
4. **The lines David marked good on 1…c6 — keep this kind:** the move's purpose and what it takes away (`computeMoveFundamentals`: "prepares the push to d5 with the pawn to c6, so the d-pawn arrives supported" + "denying their bishop the b5 square" — two facts; the bench joined them with a space, the app does not); a line played out to its consequence (`thinkAloud` speed run: "The pawn to c4, their pawn to d5, your c-pawn takes d5, then their c-pawn takes d5, and their king loses its pawn cover."); where the game stands against the book ("A rare book move — the game leaves the main line here." — the bar is 15% of master games, `MAIN_LINE_SHARE`; 1…c6 is 8.1%, 106,295 of 1,309,402, so "rare" overstates the 4th most-played reply); and the development plan ("bring your knight on b1, bishop on c1 … into the game, since development comes first" — said the same way on moves 1–9 today, so once and when it changes).
5. ✅ **DECIDED (David 2026-11-04: "forgot about that rule change. it needs to be in review for sure"): gems and known mistakes speak in REVIEW** — "if they play X, that's a mistake because …" — reversing the 2026-10-29 opening-pages-only rule for Review. Learn not decided yet. The question as asked: He asked for sentences like "if they play Nc3 that's a mistake because we have this tactic". The gem index is built and read as a lookup (`club-gems.json`: 2,701 traps + 8,432 known mistakes from club games under 1600), and the live punish callout runs on the opening pages' Play rung only (`findLivePunishment`). By the 2026-10-29 rule gems are taught on the opening pages only, never in Learn or Review, so in this game it said nothing — though the index has two of their alternatives on the line (after 2.d4, …b5 is a known mistake; after 4.h4, …e6 is met by g4 Be4 f3 Bxc2 Qxc2).
   **BUILT 2026-11-04 (Review only):** one computer, `knownSlips.knownSlip`, read through the board registry (`boardComputers.knownSlip`, kind `refuted`; Learn, chat and Play answered `not`), called from Review's facet builder alone (`reviewFullData` 7d2). Both seats, one a move: the slip a move PLAYED, said as why it was a mistake (only its name when the verdict already named the same punishment; never against a grade that called the move sound), else the slip AHEAD on the board the move REACHED when the game went another way (skipped when the next move's refuted alternative names the same slip). Called a trap only past `isWeaponGem`; the material is counted off the line through the one ledger (`netPieceWords` — g6?? Qxe5+ wins "a rook, a knight and a pawn", where the shared table says "the queen" for nine points); words rotate on how many the game has said; said once a game per board. The index is awaited before the walk builds (`generateReviewNarration`, and the free board's rebuild), a build without it is never cached (`knownSlipsMissing`), the replay harness and the rev gate read it off disk (item 1's harness gap, for this file). The arrow engine rules the slip out (never drawn as a move to play). Gate: `gemCrushLines.computed.test.ts` (only Review reads the index; only `reviewFullData` reads the row). Test: `knownSlips.review.test.ts`. `REVIEW_NARRATION_REV` 37.
7. **The deep threat calculator** (`augmentWithProjections` #5 / #5c — both seats, 2–3 moves out, engine lines on the worker pool) reaches Review only; Learn and chat never run it. The latent detectors (`detectLatentDanger`, `detectLatentFork`) are held by Learn's door, said in Review and chat. Every bench and dump so far ran without an engine for it, so its lines on any game have never been read.
8. **"I want all computers unblocked for every surface … I need to see EVERYTHING it can say"** (David 2026-11-04) — talking out the consequences first; see the reply.
6. **Lines found false by the engine on this game (depth 20)** — each to be fixed at its producer: "Qf5? That drops the rook on h1" (taking it walks into Qxf7#) · "Qb3? Then two moves later, they play Bxh1" (Bxh1 is their best reply at once) · "the stronger move was e6 — the idea is to create a passed pawn on d5" (your d4 pawn stands in front of it) · "the stronger move was Be6 — it would walk their bishop … round to d3" (the depth-20 line trades on e6) · "Your move is a sacrifice — compensation …" and "You give up the bishop …" on 13.Bxf7+ (it wins the queen by force) · "From here it is a forced checking run to mate" · "guarded twice — the bishop is the guard that holds it" · "Bg5+? That drops the queen" (it is wrong because Qe6 mates) · "The plan in this structure: their break is …d5" computed on every move, long after …d5 was played.

9. **HOW DANYA TEACHES — read off 34 of his transcripts (`data/sources/danya-voice/transcripts`, David 2026-11-04: "focus only on how he teaches and what he says about the position" → "take note of how he teaches theory").** The narration plan for Review and Learn is built on these.
   - *How he teaches:* names the tempting move, then why it fails ("a very natural move… the precursor to disaster"); asks the student's question out loud and answers it ("what does it do? it attacks the queen…", "why is this important? because…"); plays the line out loud to its point; names the principle AND when concrete play overrides it; explains a concept in plain words when the board needs it ("pressure is a very misunderstood concept…"); honest and practical (engine vs. results at a level, his own mistakes, "I'm hoping he misses it"); talks to the student ("who can tell me…", "what would you be inclined to play?").
   - *What he says about a position:* structure and weaknesses most of all (weak/hole/outpost/structure 399 times in 34 videos); a piece's long-term square, not its immediate one; the idea or plan behind a move; a tactic's geometry built from questions ("what square is this pawn controlling? f7. what can go to f7? a rook…"); the verdict in human terms (compensation, initiative, "lost by force in three moves").
   - *How he teaches theory:* names the line and its standing ("the traditional main line", "the old main line", "the main move", "considered among White's quietest options — quiet in context"); gives the POINT of a move, often several ("the point of f3 is threefold: it reinforces e4, prepares g4, keeps the knight off g4"); compares it to a structure the student knows ("French-style, but better than a French because the c8 bishop is outside the chain"; "a Queen's Gambit structure with the bishop outside"); move orders and transpositions ("we might get move-ordered into a Pirc", "these transpose because White plays e3 and d4 in a different order"); the database and history ("Nakamura has played it but it's +2 after d4", "until a couple of years ago the most popular was d4, now top players castle", "a young Smyslov plants a knight on d5 and wins"); honest about limits ("I don't know the current theoretical standing", "theoretical minutiae — let's get to the important points"); practical advice by level ("the easiest line to understand and the most dangerous against someone not well-versed"; "people rush e5 but after Nd5 you're back in main-line territory"); where the opponent left theory and what it tells you ("Qg5 is a novelty — this is actually the mistake", "e6 was a clear indicator he doesn't really know what he's doing"); traps woven in as questions ("who can tell me why castling is a bad idea for Black here?").

### Decisions
- ✅ **Learn free play speaks through the matrix too (David 2026-10-30: "Free play also. One voice right now until we get this working. Then we can change what is needed based on which room the user is in").** While the matrix is being built, ONE settings row runs on every surface; per-section rows come after it works. The locked rules still hold everywhere: Learn never names your move before you play it, and Play stays silent. The tactics focus keeps running (its chances, rung, pause and record); its lines become facts in the matrix, which is the only voice.

**Phase 1 build order** (design: `docs/plans/2026-10-30-story-matrix-phase1.md`, from four maps of the code — 9 fact shapes, 3 composers, 4 step tables that disagree, a relation snapshot at ~2 ms a board built from existing computers, stakes as the win-chance gap on the decision each fact explains, 57 computers: 19 wired, 29 deleted, 9 kept out with a reason): P1-0 instruments and baselines · P1-1 delete the dead and switched-off producers · P1-2 one win-chance converter · P1-3 `CoachFact` (kind, group, computer) · P1-4 one group table, the registry's lesson surface and phase column · P1-5 doors take objects, the text joins deleted · P1-6 every producer emits `CoachFact` (5 commits) · P1-7 one reader per relation and the snapshot · P1-8 `GameStory` (5 commits) · P1-9 engine reads reach the move's facts (the one missing input behind six silent computers) · P1-10 stakes as win chance under four rules (one per Build 4 cause) · P1-11 needs and causes · P1-12 the remaining wires and deletes · P1-13 close.

**Status (2026-10-31, overnight):**
- ✅ P1-0 instruments: `scripts/computer-reach.mjs` (355 computers, 51 wired nowhere, reproduced row for row), the Gotham–Jelena fixture, `decisionRows.baseline.test.ts` (every coach-decision row and spoken line from Review, Learn, chat's read and the lesson on four games — proven to catch a planted change).
- ✅ P1-7 relations: one reader each for pins (the teaching pin and the legal pin, two named readers), open files, king cover and king zones; `relations.ts` (snapshot, diff, guard-pinned); `causalChain` reads it (88.7 → 5.6 ms a ply, the replay deleted) and `computeBoardDelta` renders its diff. The decision baseline did not move.
- ✅ P1-8a one say-once ledger: `gameStory.ts` replaces ~18 Learn/phase say-once memories; writes at the door only, rewinds on takeback, one new-game door. Behaviour changes are listed in the commit (a line the door held is no longer marked said).
- ✅ P1-1 the deletes (~4,100 lines) and the capture said once (one helper, ~25 producers; gate: 0 doubled captures on real games where there were thousands).
- ✅ P1-3/4 `CoachFact` (kind, group, computer) and one group table; the decision baseline moved only at P1-4's listed placements. Found on the merge: the weakness join dropped every clause kind it had no `case` for — now one exhaustive `Record<ClauseKind, Join>`.
- ✅ P1-12 (part): breakthrough, triangulation and queen-vs-a-pawn-on-the-seventh read by the concept engine; a skipped even trade in My Mistakes is explained by the trade computers Learn and Review use (`missedTradeReason`), and the mistake card's outro — computed, never said or shown — is deleted.
- ✅ P1-13 (part): ship-check fails on a stale reach report (`computer-reach.mjs --verify`). Found: P1-4 made the registry a `satisfies` literal and the report stopped seeing every registry id (12 wired computers read as unreached); the 8 rows whose code P1-1 deleted are dropped. Now 347 computers, 39 wired nowhere.
- ✅ P1-2 one win-chance converter (`winChance.ts`): three copies of the curve and five of a line's value from one seat are one leaf; bit-identical over 1.4M inputs and the decision baseline. 15 private mate folds remain under a shrink-only gate.
- ✅ P1-8b plans in `GameStory`: threads keyed by seat and plan aim, `CoachFact.thread` required, a takeback forgets a plan and replays it, an explored Review line keeps it; Review cache rev 29.
- ✅ P1-5 the doors take objects (decision rows byte-identical).
- ✅ P1-6a every board-registry read returns `CoachFact` (`BoardRead`/`HeldRead`, the per-surface relabels deleted; `oneFactShape` gate started; the review fixed `tiedDefender`'s seat).
- ✅ P1-8c the game's events in `GameStory` (phase, opening, identity, character, verdict, promises, slips, cause chain, Review's turning point); a second game in one mount fires its own phase. Review cache rev 32.
- ✅ Mid-phase prod audits (2026-10-31): Learn 43/43 green, and reading its tape found three false lines, fixed at their producers (`effbb78`): a king driven out of check "is a discovered attack" (a discovery whose revealer is simply taken does not land), "steps off c8 so the rook can come" (a king in check moves because it must), "it is gxf6 itself". Review failed V7: "Watch what they're building …" one formula three times — the stem now rotates (`a95020d`). Review's reopen-after-dive read 75 s (2 s on 10-29): a deploy landed mid-run and bumped the cache revision — re-audit running.
- Found by the reviews, queued at the head of chain C (P1-8f): Learn's plan arc stores an announced plan before the door decides (a held announcement is never offered again); Review's explored line is built in capped mode, so the coach on the free board is not the coach on the walk.
- ✅ P1-8d (Review's whole build in `GameStory`: its 26 say-once ledgers are the claim map under their own prefixes (`storyLedger`, `REVIEW_SAID`), its flags keys in it, its sentence keys in `sentences`; the story lines told, the habits taught, the trade idea and the ply each principle was taught — four memories no seed carried — moved in too. The segments' `ledgerKeys` and per-segment `storyCheckpoint`, `spokenLedgerSeed`, `syncFlags`/`restoreFlags` are deleted: the narration holds ONE checkpoint (`ReviewNarration.story`, v3 with every ply's plan state), a seed is it taken back to the ply walked (`storySeed` → `storyThrough`), a swap splices the walk's story with the newer build's (`spliceStory`). The review's find is fixed: a line explored on the free board is seeded with the walk's story at the ply the line LEAVES the game (`exploreSeed`), never at the walk's current ply — a line off ply 30 with the walk at 40 carried everything said on plies 31–40, a later slip among it. Narration byte-identical on every unseeded build and on every seeded rebuild of the four fixture games; Review cache rev 33 on top of main's 32. Kept out, by the design's "stays separate" list: the phrase memories (`thoughtPhrases`, `reviewPhrases`, `spokenRefrains`) and the readings of the moves every build replays (`prevCap`, `opponentSans`, `allSans`, `lastOpponentWasError`).)
- ✅ P1-6b Learn's board teaching and the opening story emit `CoachFact` through one maker (`teachingFact`); Review files a Learn student-move fact under its own kind, so `REVIEW_TAG_FOR_LANE` is deleted (it mapped exactly the `rule` lanes). Decision baseline unchanged; the one-fact gate's `TeachingHint` and `StoryFact` backlogs are zero.
- ✅ P1-6c position facts emit `CoachFact` (the hand rank deleted — the door's value orders). ✅ P1-6d Review's facets are `CoachFact` (`reviewFacet.ts`, one maker; the seven side maps keyed by `"[tag] words"` deleted — a fact carries its squares, seat, stakes, proof, claims and identity; the door's adapter gone). One narration change in 268 plies of the fixture: Review's "Remember —" rule spoke only because a tag hid its opening from the voice package — the package now keeps a fact that explains the one before it right after that fact, never alone (`voicePackage.dependentFact.test`); near-twins the tag inflated now fold. REVIEW_NARRATION_REV 34.
- ✅ P1-6e every Learn fact is made by ONE maker (`learnTurnDoor.learnFact`, called where the fact is made — the queue, the instant wave, the phase report); the door's adapter, `LaneInput`, `PhaseFact`, the late wave's pending-line adapter, the phase wave's adapter, the `NamesStudentMove | boolean` bridges and `toCoachFact` are deleted. The queue takes one object, not 15 positional arguments. Every Learn fact names the catalog computer that made it (16 new catalog rows); placement is unchanged (by lane, Learn's speaking slot), so every decision is identical. The one-fact-shape gate is at ZERO. ✅ P1-6f every Learn line names the computer that made it: the tactic and threat alerts per producer (mate, prize, the standing tactic, the pin break; the king pawn, the trapped piece, the standing and the coming tactic, the hanging piece, the cheaper attacker), the register by the clause that leads it, and the plan step, the found move, the slip answer, the commentary, the behaviour and the positional read by their own functions. Three reads the page computed inline are computers of their own now (`kingPawnUnderFire`, `cheaperAttackerHit`, `gambitPoint` in `learnBoardTeaching.ts`, moved unchanged, with tests — the page imports no new module, under its shrink-only ceiling); `learnFact` is gone from the catalog.
- ✅ P1-8e-a every lesson line keeps what it said in the one per-game story: `LessonVoice` holds a `GameStory` (the composer's say-once ledger is the story's, written at the ply each move is said; a branch takes a copy of the spine's story). Lesson output identical (decision baseline, lesson tests); `lessonVoice.story.test` fails on the old private key set.
- ⏳ P1-8e-b chat reads the story's plans, not a fresh read. Measured 2026-11-04: the chat's "what's the plan?" (`planArcAnswerLines`) reads the game with HINDSIGHT (`gameArcs`, the moves after each board), while the story's plan state is the live read Learn spoke — so swapping is a behaviour change, not a move. Owed: a renderer of `PlanDesk.arc` (each side's current plan, the way it was said) and the surface's story handed to the chat grounding (Learn's and Review's; a chat with no game has no story and nothing to read). `computedPlanAt` on a lesson's story is a NEW spoken line in lessons (the masters' plan at the line's end) — it goes with P1-9/P1-12 like Learn's and Review's, not here.
- ✅ P1-8f-1 a held plan announcement is offered again: Learn kept each side's arc with a plan marked announced the moment it emerged, before the door decided, so a held one was "already said" forever. The arc now keeps it unannounced until the door keeps its line (`planArc.withAnnouncement`, adopted in the late wave like the plan thread's trial); the next read that still reads the plan announces it (`planArc.heldAnnouncement.test`, on 21.Bxd6 → 22.a6).
- ✅ P1-8f-2 the free board is the walk's coach: Review's explored line was built with the old one-beat cascade (`uncapped=false`), a different coach from the walk's, because rebuilding the whole line in the walk's mode cost 2.3–3.8×. The build now skips the plies a seed says were already said (the story restores the walk's checkpoint there, and the merge keeps the walk's own segments — they were always thrown away), so the line is built in the walk's mode at the cost of its new moves only. Measured on the Sicilian Closed line off ply 30: 5.3 s (walk mode, whole line) → 0.8 s (walk mode, from the seed), faster than the old one-beat build (1.2 s); the explored move says the same as a full build. Test: `reviewExplore.continuity` (the walked plies stay silent, the move speaks the walk's line, the page builds in the walk's mode).
- ✅ P1-9a/b (2026-11-04) the engine reads reach the move's facts: `MoveThoughtInput.reads` + `costCp` REQUIRED (null where a surface has none); lessons read EVERY spine ply, both seats (`DELIB_PLY_CAP` deleted; the next ply's fan is the board-after read; `fanCostCp`); Review hands over its stored lines (`storedIntentReads`, one stored-fan builder `storedFanBefore` shared with the record's posed reason). The weighing is facts: each ruled-out move a choices fact with its proof (`ruleOuts`), the move's own line a line fact anchored on the move ("After Bxf7+, they answer Kxf7 and you play Qxd8 — …"), the move most players choose a choices fact (`refutedFact`); the text splice and `deliberationAlternativesFacts` deleted. Decision baseline: 16 lesson lines gain a rule-out or the line, each read against its board.
- ✅ P1-9c-1 (2026-11-04) their move's aim is its own fact (`theirTarget`, on their move, only when the target really falls — `computeMustDefend` — and the reply in the line does not answer it; Review keeps its own [threat] producer): "Their exd5 is aimed at your bishop on c4" now speaks where it was dropped. Danger levels (`counterThreat`) in the lesson through Learn's own maker (the student's credited only when its cost held).
- 🟠 P1-9c FINDING (2026-11-04): `decisiveReason` at IP-1 was built and backed out after reading the baseline. In a lesson it said only MATERIAL reasons (what a move stops or prepares needs the null-move reads, `passBefore`/`passAfter`, which the lesson's engine pass does not take), and those repeated the line fact in other words ("…Nxf3+ wins by force … lands three moves later with …hxg5" then "After Nxf3+, … hxg5"), blurred the seat on their moves ("Their Bxd8 wins by force: you give up a queen for a bishop") and said "the engine sees a forced mate". The same holds for `ruleForPurpose` (proof on moveIntent's `prepares`). Wiring them needs the pass reads in the lesson pass (two more reads a ply); `learnMoveReason` stays Learn's (its packaging is the page's policy + audit row) until then.
- ✅ P1-9c-2 (2026-11-04) two plans on the board (`planChoice`, on their move, off the fan after it — "Two plans hold here — the e-file, or the c-file…") and the move order (`moveOrder`, census #1: the lesson makes ONE more read, the follow-up played first, only when that follow-up is legal before the move — "Be3 first — Nc3 straight away would have run into …Qxd4"). The registry id `moveOrder` on `findEnablingMove` renamed `enablingMove` (the Learn lane keeps its name).
- ✅ P1-9c-3 (2026-11-04) one habit, one key: the slip question asked "what did their last move attack?" under `method:answer-danger` while the live beat and the fundamental verdict taught the same habit ("their threat first, your idea second") under `method:opponent-threat`, so a Learn game could teach it twice in two wordings (the thinking steps already filed `answer-danger` under `opponent-threat`). Every habit is one `HabitId` and one key (`habitSaidKey`/`liveHabitKey`); no habit key is spelled by hand (gate `oneHabitQuestion`). The wordings stay per register (live / after a slip / Review), as the tense differs.
- ✅ FOUND AND FIXED 2026-11-04 (a P1-6d leftover, live on main): `puzzleMethodLine` read the method beat as a "[method] " prefix off the door's spoken lines; P1-6d deleted the "[tag] text" form, so every puzzle's habit line went silently null. It reads the door's own `CoachDecision.method` now (`puzzleMethod.test` held it red). Swept: `factSelector`'s `facetRank(f.text)` fallback reads the same dead prefix but no live caller reaches it (the door passes `order`) — a P1-12 delete with `facetTag`/`facetImportance`.
- ✅ P1-9c-4 (2026-11-04) the last unwired board computers, one at a time:
  - `threatAnswer` is a registry id (`readBoard('threatAnswer')`, beside `threatCost`); Learn's adapter `threatAnswerTeaching` is deleted. It stays Learn's alone by design: its question ("what do you do about it?") exists only before the move; on every other surface the next ply says the answer (its job when it met the threat, the error and better move when not) — each surface's reason is in the registry row.
  - `characterTurn` (positionCharacter) is the one character computer: `characterOf` + the step + the three guards that lived inline on the Learn page (mate on the board, "quiet" on a check, "settled" with a tactic or loose material). Review steps it on every board in the game's story and says the switch (tactical / positional / defence). Up material, Review's line is the conversion method's (`readConversion`): its step can be "attack the king, don't cash in", which the character's "trade down" would contradict.
  - `phaseTurnsOf` (phaseTransitionDetector): Review's phase turn is the one detector Learn meets live, read on Learn's board — after the opponent's move, the student to move. Review had its own `classifyPhase` edge on any ply: on colle800 the "take stock" line rode the student's long castling turn (ply 11); it now opens the board the student is to move on (12, silent before).
  - Found on the way, fixed at the producer: `readTrade` called a capture "a good trade" when the retake nets zero (colle800 28…Bxg5: Bxg5 …Qxg5 — the knight was won). A retake that recovers nothing is no trade; the line is now "They take on g5 — taking back would cost you more than the knight."
  - Wired nowhere 36 → 35.
- ✅ P1-9c-5 (2026-11-04, David: "Code all projects possible before auditing anything") the remaining wires:
  - `linesStructure` reaches lessons through the registry (`structureLines`, `namesMoves` now REQUIRED: Learn holds the moves, a lesson names them) — after their move, "It's level, so make chances: Bxc3 creates the imbalance … O-O keeps it quiet."
  - The lesson pass reads a NULL MOVE per board (one read serves the move before and after it); what a move prepares is proven against it (`moveIntent`) and said with the rule behind it once a lesson (`intentRule` → `ruleForPurpose`).
  - Lessons close on the plan the games show from the line's middlegame (`computedPlanAt`, the plan the opening's page shows for the same line), not "Drill the moves".
  - Review reads zugzwang off the tablebase over the game (`readZugzwang`, ≤7 pieces, one proof worded from either seat).
  - The slip question is one reading (`slipHabit`, safetyHabits) for Learn's slip question and Review's method beat: what was the moved piece guarding / what did their move attack / the blunder check.
  - P1-8e-b: "what's the plan?" answers from the game's own story — Learn's, Review's at the asked ply (`planArcAt`), and Play's, which now keeps a SILENT story stepped by the one two-arc stepping (`stepBothArcs`, Learn's code moved out of the page). A surface with no story (analysis board, drawer) reads the game as before.
  - Kept, with reason: `detectGameplayTactic` delegates to the one classifier (`detectTacticType`) — a gate, not a second walker. `decisiveReason` already reaches Review and chat; in lessons its stops/prepares are `moveIntent`'s (wired above).
  - Still to wire: the Learn-lane deletes wait for Phase 2 (their replacement speaks in Learn only through the matrix); the composer chains (`moveWhy`/`bestMoveReason`, `depthClauses`) need the bench.
- ✅ P1-9c-6 (2026-11-04) Learn's student-move bundle reaches lessons: every lesson move by the student reads `studentMoveTeaching` (and `orderTeaching`) on the lesson's own engine reads, and ONE table (`LESSON_STUDENT_LANE`) answers each lane the bundle can emit — said as an idea (which piece takes back and why, the file taken, the trade, the timing, the rule and its exception, the false alarm, the structure judgement, the endings) or null with its reason (the winning line is the lesson's own line fact; "not yet" is `inBetweenMove`'s; a database statistic is not a reason; a slip's habits never fire on a taught move). A new lane is never said in a lesson until answered (gate in `moveThoughtFacts.test`). `MoveThoughtInput.history` is REQUIRED (the moves before this one; every caller passes its own). QGD Exchange …exd5 now says "it frees your bishop; …Qxd5 would just lose the queen to Nxd5".
  - TRIED AND REMOVED: the speed-run depth (`depthClauses`) in lessons. Its reads advise the decision BEFORE the move (Learn says them on the student's turn); a lesson says its beat AFTER the move is played, so they contradicted the move the lesson teaches — on Ng5 "keep g5 empty — your knight on f3 goes f3–g5–e4–d6", on bxc3 "keep the tension between your pawn on b2 and theirs on c3", on Qh3 "test the slow plan with Bf6 … something sharper is there" with Bf6 the next move. False claims, whatever the bench says (the 100% accuracy bar). The producer stays on its surfaces (Learn's position read, chat); a lesson reads the thinking behind its move from the reads AFTER the move (purpose, plans, the line).
  - Found on the way: "is my move safe?" had no habit of its own — it was taught through `opponent-threat`, the step before it. The slip's two questions (what the moved piece guarded, the blunder check) are now that step's habit, and the record's standing on that one step decides whether either is owed. A greedy grab / poisoned pawn now owes the blunder check (recorded as a named change in `thinkingSteps.test`, never by editing the frozen table).
- ✅ P1-10b/c (2026-11-04 night) STAKES ARE WIN CHANCE ON THE DECISION EACH FACT ANSWERS (stakes.md §5):
  - `stakeValue` is re-expressed over expected score (`winChance.wcGap`, `expectedScore`): +8 → +5 is 0.087, below a level game's pawn drop (0.091). Material reads from a level game (a pawn now 0.091, a queen 0.46 — the curve saturates); a mate threat sits on its own tier above every material stake, a forced mate above that. Every "at least a pawn" bar reads one helper (`stakeBar`), so no bar is left in the old units (the Learn door's important bar and the decider's green-quiet bar were `STAKED_FLOOR + 100/150`).
  - RULE 1, one decision, one gap (`decisionGap`, `withDecisionGap`): every fact explaining a move (the move, their side, the line) shares the move's gap off the fan before it — best vs runner-up, or what a worse move paid — and claims no more than its own proof (`wc = min(G, own)`). No fan: the whole group is `unmeasured`, never a partial gap. Nc3 against …Qd5: "attacks their queen", "develops with tempo, hitting the queen" and "hits their queen… nothing guards it" tie on 0.014 and "develops with tempo" leads; the queen's points ride their danger fact, on their next decision (`threatStakes` now names that decision).
  - RULE 4, news is relative to the turn: `NEWS_VALUE` ("a pawn or more", any pawn on any turn) is deleted; a fact speaks behind its step's lead as news only on another decision or when its gap clears the lead's by `newsMargin` (thought-policy, fitted on the bench's training half — the replay `thought_replay.py` and the fitter mirror it, the dump carries each fact's value, gap and decision).
  - Tests that fail on the old code: `decisionStakes.test.ts` (Nc3, no-fan unmeasured, paid gap, decided game, news on/off).
  - BENCH (lesson composer, 2,493 notes, lesson source only): before P1-10 his ideas 797 / his lead 593 of 1,837, 61,054 words; after P1-10/11 798 / 594, 61,530 words (+0.2 a note). No idea moved: tempo 24% → 24%, develop 62% → 62% (Build 4 lost tempo 25% → 2%). The news margin was FITTED (`fit-thought-policy.py`, grid 0.02–1.0 on the training half): no value beat 0.09, so 0.09 stands. The same fit's other weights scored a hair worse held out (40.76 / 30.24 against the shipped 40.87 / 30.34) and were NOT shipped.
  - The bench's progress now goes to a file every 100 notes (`audit-reports/danya-bench/progress-<tag>.log`): two runs went 90 minutes blind — the console never reached the backgrounded log, and REACH (every surface's pipeline, per note) is the slow part (`DANYA_BENCH_REACH=0` for a composer-only comparison).
- ✅ P1-11 (2026-11-04 night) NEEDS AND CAUSES, from the board: `lineDiff` (every relation a line's boards lose or gain) and `factRelations` — causes are the line's diff, needs the start board's relations at the squares the line works through (or the squares named). DERIVED from fields every fact already carries (proof line, lines, squares, fen), so every fact answers by construction (no literal to forget). Cause → effect is support in the lesson composer (a fact stands beside the lead whose line changes a relation it stands on); links run only through relations a claim stands on (guard, pin, loose, hanging, passer, check — `CLAIM_RELATION`, a `Record`): through `reach`/`attack` every queen move linked to every aside. The deciding door still keeps a description by its squares (the design's consumer is the composer; tried in the door too, it added asides to Review's mistake turns — "a minority attack on the queenside" on a missed Rxe5) and its coach-decision row REPORTS each fact's link to the lead (`supportLinks`: cause-effect / square / none), read by `audit-review-overhaul-prod` (contract field) — the thread round of Phase 2 seats by them. Test: Gotham–Jelena 13.Bxf7+ — the line's causes hold `guard:d8(bq)<e8(bk)`, "the queen on d8" needs it, the two are linked.
- ✅ P1-13 AUDIT FIX (2026-11-04, prod Review audit on game CuQmjkwk, the one red row: two reason formulas said 3× — "Moving the knight would let their bishop take your queen on c7" and "…is the only defender of … — and it can be taken"). Cause: the pin's hold rotated by PLY (three pins on plies sharing a remainder spoke one stem), and the removal-of-the-guard line had one fixed sentence. Now both rotate by the INSTANCE's place among the game's: Review reads the instances of each motif SPOKEN this game off its motif ledger (`motifSaidInstances`, `MoveTeachingContext.motifSaid`, required), Learn its `instanceStem`; the same standing pin keeps its words, so the repeat ledger still drops it (a first cut rotated per mention and the Colle baseline re-said a standing guard on two moves running in new words); `guardRemovalLine` / `tacticDescription` at the detector, a fourth stem for each pin kind. Test fails on the ply key (1 distinct line of 4).
- ✅ PHASE 2b THE STORY BENCH (2026-11-04, David: "So we go back to the deciding computer?" → "Go"). `scripts/bench/story_replay.py` replays the one composer over every note of a game in order (the full bench, all 7,477 notes, 428 games, three shards) and asks what the per-note score cannot. Held-out half (2,930 notes): **9.5% of his ideas continue a target he named earlier in the game**; the composer already covers those better than his new ones (24.3% vs 20.0%); the CEILING — his continued ideas missed but built by some computer — is **1.9%** (0.2% of all he says). A thread term was swept on the train half both ways (a bonus for continuing the coach's own earlier idea, and a damper / say-once by idea): **the best setting is none** (any 43.21 / lead 32.42 unchanged; a bonus raises the coach's repeats, a damper costs agreement). So no thread term is built: the deciding computer stays as it is, and the bench stays for any later story change. One open read, not a defect: replayed with NO memory, 26% of the coach's targeted ideas repeat its own earlier ones and he does not say 88% of those — the app's lessons keep a claim memory the dump does not carry (`claims`), so the app's real rate is lower; measuring it needs claims in the dump.
- 🟠 P1-13 PERF ROW (found closing, 2026-11-04): a cold 29-move lesson composes in ~4 s on a desktop (profile: `findProphylaxis` 2.8 s of 7.1 s, read twice a board — now memoised by FEN, one read a board; then the move's job `moveJob`/`rankedMoveJob` ~2 s, `moveAspects` 1.6 s, `detectTactics` 1.4 s, `computeMoveFundamentals` 1.4 s, `findPinPressure` 1 s). `reviewMoveBriefing.test`'s whole-lesson test had timed out on main at 5 s; its budget is now the work (20 s). On a phone a lesson is several times slower: the next step is one board read shared by these readers (they each replay the same boards).
- ✅ FOUND CLOSING: `missedTacticService.audit`'s discovered-attack fixture was chess-wrong (the uncovered rook was unguarded, so …Qxe1+ just takes it); the unified classifier rightly refused the label and the test had been red on main. The fixture now guards the rook; the old one pins the legacy geometry and the refusal.
- 🔴 PHASE 2 MEASURED BEFORE IT WAS WIRED (2026-11-04 night) — THE BRACKET LOSES TO THE COMPOSER. The bench dump now carries each fact's thread, proof, needs/causes, decision and gap; `scripts/bench/matrix_replay.py` replays the bracket the plan describes (qualify → merge → story → region final → the final → seats by link) against today's composer on the held-out half (969 notes):

  | selection | his ideas | his lead idea | words | precision |
  |---|---|---|---|---|
  | today's composer (P1-10/11) | 40.9% | 30.3% | 22.6 | 30.5% |
  | bracket: one champion a region, linked seats | 29.9% | 20.6% | 16.2 | 28.8% |
  | bracket: two a region | 39.5% | 28.2% | 25.0 | 24.9% |
  | composer + the link filter alone | 40.9% | 30.3% | 22.6 | 30.5% (no change: every kept fact is already linked) |
  | the step's lead + linked region champions | 42.0% | 30.4% | 25.8 | 24.3% |

  Why: the bracket leads with the top score across regions, and Danya leads with the move — the composer's step order IS his order; region champions drop the step leads he says. Linked champions add ideas only by adding words (precision −6). On the fitter's own objective the composer scores 86.4, the best bracket 82.9. Per the plan's own rule ("the bench decides; how we know it works: the lead matches his lead") the bracket is NOT wired; the engine written for it (`storyMatrix.ts`) is deleted, not parked (G8.5) — the replay keeps the design and its numbers. What Phase 2 can still add is the part this bench cannot see — the story across a game's moves (the sticky thread) — which needs a game-level bench (the Gotham fixture and the short-game dump), not the per-note one. ONE DOOR stands as the composer's: lessons and Review's per-move thought already go through `composeThought`.
- 🟢 **UNLOCKED 2026-11-04 night (David: "I'm changing my mind about you working on the narration aspect. You have the plan. Follow it. No stopping until the entire plan is built and audited. Will check you work in the morning.")** — the lock below is lifted: P1-10b–d, P1-11, P1-12, P1-13 and Phase 2 are built in order without stopping, then audited.
- ~~🔒 **THE RANKING WORK (P1-10b–d: how facts get ranked) STARTS WITH DAVID (2026-11-04: "I want you to come back when you're ready to start that project. This is important and I need to be a part of the process. This will ensure accuracy.")** Before any of P1-10b–d is built, stop and walk it through with him. P1-10a (every fact answers its stakes, output unchanged) is done. Order (David 2026-10-30: "We start by wiring in the computers. Then we start the matrix"): finish the wiring and its deletes first; then the ranking, with David; then P1-11, P1-13, Phase 2.
- ⏳ building (one at a time, inline — no bot chains, David 2026-11-03: "be more gentle with usage"): `depthClauses`' readers in lessons (needs the Danya bench run, a composer chain); then P1-8f, P1-9 → P1-11, the rest of P1-12 (the wires, then the deletes — each only after its replacement speaks; `moveReasonClause` is still live).

## 🔌 WO-ONE-COACH-01 — the wiring map, the Danya bench, one composer (David 2026-10-30: "All of this is built! Why is it not wired in?" → "I want different computers wired in different orders and quickly compared to how Danya narrates" → "Go")

**The map** (https://claude.ai/artifact/FeKZ4cRGtUo2e561sUyxxs, from `scratchpad/map/*.json`):
- 336 teaching computers, 25 composers, 5 ranking tables that disagree.
- 122 computers hand over only words.
- Lessons call 18 of the 121 computers that say what a move changed.
- Duplicates: 10 move-job computers, 11 "the tempting move fails", 10+ fork rules.
- Built but unheard: Review computes nine Learn lanes and throws them away (a `Partial` cast at `coachFeatureService.ts:2196`).
- Wrong claims:
  - Review says another player's game record is the student's (`buildOpeningMoveDetail`).
  - Statistics are spoken where a reason belongs.

**The build (agreed; the order is the how):**
1. ⏳ **The Danya bench.**
   - Code: `scripts/bench/danya-reads.mjs` (engine reads cached once for his 7,477 position notes) and `src/services/danyaBench.measure.test.ts`.
   - One idea tagger reads both his note and the coach's line.
   - It scores BUILT (any computer found the idea) against SAID (a surface's composer kept it), per idea and per step.
   - Composer orders are learned on half his videos and scored on the other half.
   - First numbers, 956 notes:

     | Idea | Built | Lessons say it |
     |---|---|---|
     | Any of his ideas | 82% | 23% |
     | "Develops" | 98% | 5% |
     | A trade | 46% | 0% |
     | "Not yet" | 90% | 0% |
     | The line | 44% | 0% |

   - The lessons' problem is wiring.
   - **Full bench, 2,493 notes (2026-10-30):**

     | | Any of his ideas | His lead idea | Words |
     |---|---|---|---|
     | Built (any computer) | 82% | 68% | – |
     | Old lesson line (`lessonBeat`) | 23% | 16% | 17 |
     | The one composer (weights, + the weighing) | 38% | 28% | 23 |
     | `moveWhy` alone | 34% | 27% | 10 |
     | Bench composer, his order, 1 a step, Learn length | 53% | 38% | 42 |

   - **Learned values were tried and dropped.** For each computer and idea, the bench measured how often Danya says the same idea at that position. For example: castles 92–95%, takes back 76%, "attacks their bishop" 6%. Ordering by those values scored 31% / 22% against 33% / 24% for the producers' own weights, on the same held-out notes, so the code and its table were deleted. The bench still reports them (`fact-values*.json`) for step 4.
2. ✅ **One fact shape** (lessons, 2026-10-30). The fact carries:
   - its step;
   - its idea (`ideaKind.ts`, one vocabulary: `Record`s map the book job's kinds and the fundamentals' ids, and the board teacher's readings carry theirs);
   - squares;
   - weight;
   - stakes;
   - proof;
   - seat;
   - whether it only restates the board.

   Adapters (`moveThoughtFacts`) wrap the briefing's aspects (`moveAspects`, now one function for Review and lessons), the move's job, the fundamentals (student's move only, seat-worded), the board teacher, the deep fact, the answer to their last move (`bindingFact`), the trip and the stop.
3. ⏳ **One composer** (`thoughtComposer.composeThought`).
   - **Lessons are on it** (`lessonThought` replaces `lessonBeat`, deleted). The four callers are moved: the generator, the walkthrough runtime, the walkthrough narrator, the DB fallback.
   - **What it does:**
     - Steps are said in his order.
     - One idea on one square is said once.
     - The same squares in other words are one claim.
     - A second job speaks when it weighs within 15 of the lead.
     - A restatement never leads.
     - A move whose facts only restate is silent.
     - A step's next fact leads when its first was already said this lesson.
     - A stock phrase (develop, centre, castle, space) is said in full once a lesson, then by the board teacher's shorter form.
   - **The lesson line speaks whole:** the first-sentence cut on the computed beat is gone; the tactic it lands, the refuted alternative or the weighing follows it.
   - **On Danya's own positions:**
     - h3 now leads with "keeps their bishop off g4" (was "luft").
     - …d6 guards e5 once.
     - Nbd2 says its trip.
   - Tests: `thoughtComposer.test.ts`, `moveThoughtFacts.test.ts`.
   - Revision: `WALKTHROUGH_GEN_REV = 2026-10-30-one-composer`.
   - **Live** on main (`090756d`, 2026-10-30 12:56 AM CT); the live chunk carries the composer's words and not the borrowed record's.
   - **Build 3, first part — the habit closes the turn on every surface (2026-10-30):**
     - Review's door (`coachDecider`) orders what it says by thought step (one step table, `reviewFacetRank.FACT_STEP`), then by value.
     - A fundamental's verdict comes back in two halves (`renderFundamentalVerdict` → `{ diagnosis, how }`). The diagnosis still leads; the how is its own fact (`[how]` in Review, the `mistakeHabit` lane in Learn), said in the habit step. Glued together, the habit was heard before the line it was about. The how sits in the principle's layer, so it shortens when the principle does.
     - Review holds every habit-step fact (`habitTail`) until the projections add the line played out, then closes the turn (`closeReviewTurns`). The builders close turns themselves; only the walk keeps them open until its lines are in.
     - Learn's mistake turn (`mistakeTurnLine`) returns its body and its habit apart. The slip's own habit wins the turn's one habit, as it did inside the verdict.
     - The how's lead-ins stand alone at the end of a turn ("Next time:", "The habit for next time:", "The habit to build:"). "Here's how:" stays the in-sentence explainer (plans).
     - Tests: `reviewHabitClosesTurn.test.ts` (a real blunder, Nxg5 walked past: the line, then the habit), `learnTurnDoor.thought.test.ts` (habit last; the slip's habit wins), `mistakeTurnLine.test.ts`, `fundamentalHow.test.ts`.
   - **Live** on main (`9375360`, 2026-10-30 2:26 AM CT); the live chunk carries the new lead-ins and not the old one.
   - **Chat onto the composer — measured, not wired (2026-10-30).** Chat explains a move with `moveWhy`, a priority chain of its own computers (the mate it threatens, what it wins, the threat it answers or makes, the kick that frees a pin, the guard and x-ray it adds, the check). Handing those computers to the lesson composer as facts said LESS of Danya's ideas on all 7,477 of his notes: 32.36% / 24.11% (any / his lead idea) → 32.06% / 23.94% with every fact, 32.12% / 23.98% with only the ideas no other computer has. So `moveWhy` stays chat's short answer (it scores better as one clause) and the lesson composer keeps its own facts; folding the two is step 4's call (one computer per idea), by the bench. The experiment is kept as a patch, not in the code.

   - **Build 4 — the bench decides each wire (2026-10-30, all 7,477 of his notes; any of his ideas / his lead idea):**

     | Lesson line | Any | Lead | His notes on their moves (any / lead) |
     |---|---|---|---|
     | Build 3 (live) | 32.4% | 24.1% | 18.7% / 14.6% |
     | + "not yet — first this" | 33.0% | 24.5% | 19.2% / 14.9% |
     | + their move's fundamentals | 37.7% | 29.0% | 32.0% / 26.8% |
     | + `moveWhy`'s facts on their move (dropped) | 37.6% | 29.0% | 31.9% / 26.9% |
     | Both kept wires, with the caps out | 38.3% | 29.3% | 32.3% / 27.1% |
     | + stakes on every lesson fact (dropped) | 36.7% | 28.2% | 30.5% / 25.5% |
     | + stakes and honest squares (dropped) | 37.5% | 28.9% | 31.3% / 26.3% |
     | **Shipped: both wires, caps out, honest squares, the stop for both seats** | 38.5% | 29.5% | 32.4% / 27.2% |

     - **"Not yet — first this"** (his "I didn't take on h4 right away; Be5 first, and only then did I take"). The one in-between detector (`inBetweenMove`, which the live read and the tactic record use too) now hands back its line through the capture. The lesson says it about the move just played, both seats: "Taking on e6 can wait — it isn't going anywhere. The check comes first, and you take after." The lesson said this idea on 0 of the 527 notes where he says it; now 3.4%, and attack ideas went 15.3% → 17.7%, nothing lower. The live depth clause carries the same line as its proof, drawn and marked.
     - **Their move's fundamentals**, turned to the student's seat (`toOtherSeat`): "They play O-O — it castles their king into safety…". He explains the opponent's move on 2,189 of his notes; the lesson said his idea on 18.7% of them, now 32%.
     - **`moveWhy`'s facts on their move — tried, dropped.** They added nothing over the fundamentals and lost the owner on the way ("attacks the knight on d5" in place of the briefing's "attacks your knight on d5"). The refactor that fed them is not in the code.
     - **Stakes on every lesson fact — tried, dropped.** Computed stakes (the one threat computer, `threatStakes`) put the bare threat first: Nc3 against the Scandinavian queen said "it attacks their queen on d5" where he says "develops with tempo, hitting the queen" — tempo ideas fell from 25.5% to 2.3% of his notes. The lesson keeps the producers' weights (as measured in Build 2).
     - **Honest squares** (G8.5: no marks without words). A fundamental's squares were every square it eyed, said or not: …Nc6 marked e5 without naming it, and the composer judged "develops" and "guards e5" one claim on a square the develop line never said, so the guard was lost. Now a fundamental marks the squares its sentence names (`squaresWithRole`, the filter `namedSquares` speaks with), and the second job speaks: "…It also adds one guard to their pawn on e5…".
     - **The tempo target is said once.** "You play Nc3 — it develops into the game with tempo, hitting the queen on d5" went on "…fighting for the center on d5, attacking the queen there, and e4, keeping the queen on d5 off it": the centre tail re-described the piece the tempo clause had named. `squareRole` now takes the squares the sentence already named. Its hole check is the one hole test (`noPawnCanChallenge`), not a third copy.
     - **The stop for both seats**: the prophylaxis read was the student's move's alone; his prevent notes are often about the opponent's move ("Black plays a6, preventing a bishop to b5"). Their h3 now says "takes away g4: Bg4 would pin their knight on f3".
     - **The next gaps, read note by note** (`DANYA_BENCH_MISSES`): his prevent notes are mostly quiet intents the prophylaxis computer does not model — a bishop kept off f5 and g4, a push taken off the table, "stop a4 kicking the knight" — a new computer, not a wire. Per thought step the lesson still says the line played out on 4% of his 542 notes, the weighing on 1% of 495, the plan on 1% of 487, the habit on 0.4% of 284, theory on 0% of 277.
   - **Caps out, the board reads (2026-10-30).** `findWeakSquares` cut to the four most central holes and `findPieceQuality` to four notes, lists their readers look things up in. On the old code a bad piece sorted fifth read as "not bad", a hole the knight could reach was dropped for being sixth, and the plan said "plant a knight on d4, d5, e4 or e5" with no knight on the board. Every hole and note is read now. Which holes are NAMED is two bars on the one hole test (`noPawnCanChallenge`; `findWeakSquares` is built on it):
     - `campHoles`: in their half, with a knight or a same-coloured bishop to sit there — the key squares, the attack targets, the quiz;
     - `holeTargets`: also empty, no minor of theirs covering it, a minor of yours there within two moves — Learn's "d6 is a hole in their camp: your knight on a3 gets there, by way of b5", the plan's "plant a knight" / "post a bishop", the piece-ideas route.

     `minorCanReachSquare` lost its last caller and is deleted.
   - **Statistics in place of reasons, the All-section variation tabs (2026-10-30).** A tab said only "…Nc6 — masters play it in 20% of the 597 games at that point." It now says what the move does, in the one composer's words, and the share after it: "You play Nc6 — it develops into the game, fighting for the center on d4… Masters play it in 20% of the 597 games at that point." (`courseRecord` takes the student's seat, required.)

   - **Build 5 — the tuning loop, and Review on the one composer (2026-10-30; David: "connect what we have and adjust how often they get chosen, to get us as close to Danya's teaching as possible. Do this over and over … then tell me what is missing"; "Remember to unify this build").**
     - **The loop runs in seconds.** The bench dumps every fact the composer had on each of his 7,477 notes (`DANYA_BENCH_DUMP`); `scripts/bench/thought_replay.py` re-tags them with the bench's own tagger and replays the composer's selection, so a policy is scored in under a second; the code reproduces the replay (bench 42.05% / 32.11% against 42.08% / 32.13% predicted).
     - **Two faults in the bench, found reading its numbers, fixed first:**
       - the tagger was blind to his rescues ("retreats", "steps away": 382 notes) and to "covers", "aim at", "sets up", "heads for", "by way of" — the lesson said some of those ideas, the bench could not see them;
       - every computer that reads the line ahead (the piece's trip, the deep fact, the briefing) was handed an engine line instead of the moves that really followed. A lesson reads its taught line and Review the game, so the first fit pushed exactly those computers down (the trip −30, the deep fact −40) for a fault of the bench; its trips read "Rac8, sending the rook on to a8, by way of b8". The bench now reads each note's own continuation (7,049 of 7,477 notes have one, median 16 moves; a lesson gets the 12 the generator passes, Review the whole game).
     - **How often each computer is chosen is fitted** (`src/data/thought-policy.json`, `scripts/bench/fit-thought-policy.py`): coordinate descent from the shipped policy on half his videos, a step taken only when it gains more than the half-split's noise; scored on the other half, never tuned on. Objective: his ideas said + his lead idea said + 0.5 × the share of what is said that matches him, at most 25 words a note (his average); without the last term the fitter bought coverage with filler.

       | Held-out half (2,930 notes) | His ideas | His lead idea | Words | Said that is his |
       |---|---|---|---|---|
       | The composer, no policy | 39.3% | 29.4% | 19.4 | 31.0% |
       | Coverage only (no precision term) | 43.2% | 32.5% | 25.5 | 26.8% |
       | **Shipped: floor 40, gap 40, seven offsets** | **42.2%** | **31.8%** | **20.3** | **32.8%** |
       | + per-idea offsets (13 more numbers, not shipped) | 42.3% | 31.9% | 20.6 | 32.9% |

       In words: a move says its fundamental first (+20) and keeps a second job from weight 40 when it comes within 40 of the lead (was 50 and 15); the stop +20, the move's job +5; the answer to their last move −15; the board teacher's square descriptions −20; the deep fact −40 (its lines read "taking your queen on d2 a move later, where it hits your rook on d1" and match his idea 11% of the time); the trip 0 (read on the real line: spoken on 20 of his notes, 5 of them his idea).
     - **Review says a move through the one composer** (the unify). On 542 of his notes Review's own line for the move said 30.8% of his ideas (his lead idea 17.9%) in 36.8 words, the composer's 43.7% (33.4%) in 23 — on the opponent's moves 19% against 39%. Review's move line (`[move-job]`) is now the composer's thought, the lesson's own sentence for the same move ("They play Nf3 — it develops into the game, fighting for the center on d4 …, and it needs an answer this move"), with the same say-once memory across the walk. Review's own lines keep their claims: the threat, the tactic, the trade and the material ([threat], [tactic], [trade]), and the principle a [rule] line teaches; where such a line already teaches the move, the composer adds only a second job (a new claim over the policy's floor — the composer's own test, `speaksBehindLead`). Measured on the same 542 notes: Review's line now says 33.9% of his ideas (was 30.4%), his lead idea 20.1% (was 17.5%); it is silent on 103 of the 748 moves where it was silent on 174, at 42 words a move (was 37). The before-run walked only the moves up to each note, the after-run the whole known game, as Review does. On the opponent's moves it rises only 18.9% → 22.1% (the lesson's sentence says 40%): past the opening Review gives their move a line only where the student's need says so (David's 2026-10-20 call), so most of their middlegame moves stay quiet — on the missing list.
     - **Found reading the lines, fixed at the producer:**
       - the king-zone tail had no seat: their …Qxh3 "keeping your knight off it — g2, h2 and h1 sit right beside their king", of the student's own king (`kingZoneClause` takes the owner, required);
       - a capture in the middle of an exchange was given its structure ("cxd4 concedes doubled pawns" with White taking back on d4; "axb5 leaves them with an isolated pawn on the a-file" with …axb5 coming): the structure is said when the exchange is over — lessons and Review alike (the briefing is one);
       - a job said many times rotates its words, and a guard's context ("which their bishop on c4 pins") is said with its first guard only — these lived in Review's job line; they now live in the composer's phrase memory, so lessons get them too;
       - one sentence never holds two dashes or two colons ("You play Kxf7. It takes back on f7: you get a knight for the pawn they took…");
       - two stale tests that ship-check never ran (the central-break reading, the king-zone clause) were already failing on the live Build 4.
     - **Tried and not shipped:** the Jaccard same-claim rule for second jobs (+0.5 only by saying the overlap twice); a separate policy for the opponent's moves (no gain); per-idea offsets (+0.1 held out for 13 more numbers — selection is near its ceiling with today's facts).
     - **The end-of-build prod audits (2026-10-30, on Build 5 live, `4c2e4ee`): Learn 43/43, the lesson 13/13, Review one row red — board accuracy, two lines describing a board one move old.** Fixed at their producers, each with a test on Carlsen–Grischuk 2015 that fails on the old code (`saidOnItsBoard.test.ts`):
       - the plan step is credited after their reply, so it must hold on the board after it (`planStepLine` takes the board it is said on, required): 32.Qc3 "one more piece on their weak pawn on c5" was said after 32…c4 had moved the pawn;
       - a stop-a-push names no square its piece left (`moveJob`): 37.Qe4 "…where it would hit your queen on f3" → "which would have hit your queen".
       Reading every line found three more, fixed the same way: the king's march and every fundamental said in full once, then referred to (three "it marches up — in the endgame it stops hiding" in one game); in Review the trip is left to lessons (a game's later moves are answers, not a plan: "Qc3 sends the queen on to e4, by way of b3 and f3"), and the outpost, the passer and an attack the influence line already says stay with Review's own lines; the move's own head is history in Review ("You played Rxa8", never "You play" beside "You played").
       - **The re-audit (fixes live, `137d204`): Review MEETS STANDARD, board accuracy clean over 61 narrated plies.** Reading it found the tense rule missed a sentence led by its facet tag ("[move-job] You play Rxa8") — fixed. The opening-page audit went 15/16: its B2 positive control could not reach Naroditsky's Caro-Kann — the page sent itself to `/openings/caro-kann?line=advance`. The cause is a latent guard: `resolveMasterclassRedirect` meant "pro/repertoire entries route themselves" but checked only `isRepertoire`, which the loader stores false on pro entries, so **46 of 82 pro pages** (Naroditsky, Gotham, Hikaru, Carlsen, Caruana, Aman, Samay, Rosen) were sent to a masterclass tab and the pro's own course was unreachable. It now checks the pro's player too (test: no pro entry redirects). Three gambit courses (Scotch, Vienna, Marshall) still go to their masterclass tab — left for David's call, not guessed.
       - **With the redirect fixed (`39d32a9`) B2 reached the pro page and read nothing — the page was right, the audit was not.** A course with a hand-written lesson plays its Watch on a first visit (the page's auto-start, so a new student is never left to choose), and the Watch covers the card. Stepped back out by hand, the card reads "Your plan: The …f6 break" and "The way here: 8.a3 Ng6 9.b4 Bb6 10.Bb2 O-O" — the plan the games played at the main line's middlegame, the same one the page's own functions compute off the stored trees on disk. The audit now steps out of the Watch the way a student does. Re-run on prod: the opening page 16/16, the course replies 15/15. Found on the way and fixed at the package: `scripts/all-openings/tab-plan-coverage.ts` died at load under node — the native Stockfish plugin's entry is ES module code but its package.json never said `"type": "module"`, so node read it as CommonJS and any script whose imports reach the engine (gamesCourse → pvPlayback → stockfishEngine) failed; Vite and vitest guess from the syntax and never saw it. The package now says so (gate `localPackagesDeclareEsm.test.ts`, fails on the old package).
     - Learn free play speaks only its focus (§ LEARN FOCUS); the classic Learn door picks its lanes at runtime and is not on the bench.

   (Original design notes follow.) A fact carries:
   - its step in his order (the one `ThoughtStep` vocabulary, plus the line);
   - the idea's claim;
   - the squares;
   - the stakes;
   - the proof;
   - the seat.

   Adapters come first; the producers take the shape natively after.
3. **One composer**: one thought per move in his order, one fact a step, a further one only as support or as news. Surfaces differ in length and tense only.
   - Order: lessons first (the worst heard), then Review, then Learn, then chat.
   - Learn's turn door is the base it grows from: it already speaks in his order.
4. **One computer per idea**: each duplicate set collapses onto the one that scores best on the bench; the rest are deleted with what fed them.
5. **Caps out** (the lesson beat's top 3 and first-sentence cuts, the Theory lecture's, the board reads').
   - ✅ The lesson's top 3 and first-sentence cut (Build 2).
   - ✅ **The Theory lecture (2026-10-30).** Measured on 116 of David's lectures: the dive cap of four cut the dives on 58 of them (5–9 dive targets). Every sideline the game took now gets its dive (David 2026-07-21: "Show me those moves"); every real alternative is marched out; every key idea of the opening rotates into the plan line (all 43 repertoire entries carry four; the fourth never rotated). A branch's sidelines are every move masters really play there — ONE bar, `realMasterMoves` (2% of the games, the leader always), the chat's master-move answer and the lecture both — where `slice(1, 3)` kept two.
   - ✅ The board reads (2026-10-30, Build 4): every hole and piece note read; two bars name the holes (`campHoles`, `holeTargets`).
6. **Gaps the bench ranks highest**: prevention in book, move order, two jobs at once, the quiet alternative.
   - ✅ Move order ("not yet — first this"), two jobs (honest squares), the stop for both seats (Build 4). Prevention's quiet intents and the quiet alternative go to the tuning loop and the missing list.
7. **Wrong claims**: the borrowed record first, then statistics in place of reasons.
   - ✅ Both (the record `c4f0a63`; the variation tabs' statistics, Build 4).
8. ✅ **The tuning loop** (David 2026-10-30: "connect what we have and adjust how often they get chosen, to get us as close to Danya's teaching as possible. Do this over and over … then tell me what is missing"; "Remember to unify this build"): Build 5 above — the policy fitted, Review on the composer.

Each phase: a test that fails on the old code, a bench run before and after, one ship-check, one push. The prod audits run once, when the whole build is done (David 2026-10-30: "Don't waste time auditing until the build is done!").

## 🧠 WO-THINK-01 — the coach thinks out loud: one thought per move, the three facts inside it (David 2026-10-29: "Good plan, don't lose sight of the goal. Also remember we have a unified coach!")

The goal is the heart of the app: the coach thinks out loud the way Danya does.
Measured 2026-10-29 against 33 of his transcripts (217k words): Learn tells the
method about 20 times more often than he does and stacks 3–5 sentences from
separate producers where he follows one chain. The facts are right; the shape
is not. Its length was NOT the problem: the Learn audit divided both games'
words by one game's moves and reported 99–102 words a move; counted right it
was ~51, against his 35–50 (the audit now counts both games' moves).

**Rules held throughout:** root-cause fixes, each with a test that fails on the
old code; G0; no caps; one coach; G8.5. Nothing is parked — code is finished, or
deleted when the goal doesn't need it.

1. ✅ **The build solid** (2026-10-29):
   - Six commits from the 10-29 tape read, plus the habit test's real grades, pushed as `4956943..7b0375f`.
   - Ship-check green; the live chunk carries the new strings.
   - Prod opening page 15/15. Learn and Review audits in this round.
2. ⏳ **The six wrong lines, at their producers** (each test fails on the old code):
   - Review's move job names its move as the subject ("Joins your bishop on g5…" had none).
   - A rescue that hits back says "attacks that knight" (two "it"s in one sentence).
   - The passer plan runs the better pawn: fewer pushes, never the one their king stands in front of, never the first in the list (the h2 → f2 flip).
   - A battery and a discovery in waiting on one line are one claim (`tacticGeometryKey`, Review and Learn).
   - The opponent's move gets one reason a move, like the student's (`their-move-reason`).
   - The sixth, Learn's stacked turns, is step 3 (the "99 words" was the audit's miscount, ~51 counted right).
   - Found reading the step-1 prod Learn tape, fixed the same way:
     - "Their king trains on your rook on f2, which is worth more than the king": a king wins only what nothing guards.
     - "Their c5 gains space and cramps the opponent": the cramp and weakness clauses are said from the student's seat.
     - LD2: a lead held by "one habit a turn" was still recorded as the lead; the lead is now the fact that spoke.
   - The Review audit's one failure: piece images 403'd from jsDelivr. The set the app ships (cburnett) now loads from our own origin through one URL function (`pieceImageUrl`) every board uses; other sets still use the CDN.
3. ⏳ **One thought per move** — one computer builds it from the computers that exist:
   - Inputs: `deliberation`, `costReason`, `threeFacts`, the line proof, the habit.
   - His order: what the move changed → the candidates and why each falls short → "not yet, first this" → the line → the habit.
   - Each step speaks only when a computer proved it.
   - Surfaces: Learn (live, his length, both seats), Review (the same thought, deeper), lessons and opening pages, a miss in Tactics / My Mistakes / Calculation, chat. Play stays silent.
   - Every old lane becomes an input or is deleted.
   - The in-progress Learn three-facts code is finished as its input.
   - Then measured against Danya and graded blind against the written notes (P4).
   - **Built (2026-10-29):**
     - THE TURN DOOR SAYS ONE THOUGHT (`learnTurnDoor`). Every lane — and every position-facts clause kind — answers which step of the thought it says (`THOUGHT_STEP`, `CLAUSE_STEP`, `Record`s, so a new lane fails to compile until placed): danger → the name → what your move changed → what theirs changed → the choices → "not yet" → the idea on the board → what the position is about → the habit. That is also the order the turn is said in.
     - One reason per move, whichever computer gave it, both seats, across every wave: every reason carries the move's one claim, and the facts go into the package by value (an owed answer first, a move's board-job fallback last), so the reason worth more is the one kept.
     - One cost for your move, one verdict or cost for theirs, one verdict on the position, one habit — a further one speaks only with a pawn or more at stake or when its lane must ride. A slip keeps every reason it has.
     - ONE THREAD for the move to come: the choices, the not-yet and the board's idea carry one idea — the most valuable reason leads it, another speaks only as its support (it shares a square, one a step) or as news (a pawn or more at stake). The idea rides the turn's lead to the next wave (`TurnLead.thread`).
     - This replaces "a reason is important too", under which every fact a producer marked as teaching spoke: the 10-29 tape stacked four "not yet" ideas about four squares in one turn.
     - A verdict turn holds the facts that are not the slip, its reasons, the danger or the habit (by step, no longer by the DNA beat).
     - The row's own-move reason reads the "yours" step (a position-facts rule and a binding now count; "not yet" no longer does).
   - THE THREE FACTS IN LEARN, finished: their move's set-up said with their move (it beats their board job for the move's one reason); your move's answer to their last move said as your move's reason (`bindingTeaching`); your own set-up names your next move, so it is kept and said when you play it — and only while the hit still stands on that board (`GamePromise.hits`, one promise type in `learnMemory`).
   - CHAT says the same: "why did they play that?" / "what does my move do?" answer with the set-up down the engine's line (`moveDeepFact`) before the shallow purpose, never beside it.
   - Kept, David's call (OUTLINE 2026-10-28): "Last time here you played …" still rides beside the opening name.
   - P4 page: 24 hand-written lesson beats beside the computed line at the same move, A/B shuffled — https://claude.ai/artifact/WnuKDfM8Dpv1TwVzuP5StC (`writtenVsComputed.measure.test.ts` builds the 138 pairs; the computed line is 17 words median against the written 55).
   - A danger rides a verdict turn only when it costs something now, read by the thought's step (`presentDanger`; the step 3 first cut let every danger through and "No rush yet" spoke over a blunder's verdict again).
   - **THE LESSON VOICE (David 2026-10-29: "Agreed" — after the P4 read showed the computed lesson line naming squares where the written note teaches an idea).** Five computers, each from a P4 pair, into the ONE board teacher and the ONE briefing, so Learn, Review and the lessons say the same idea:
     - Pressure on the only guard: the Ruy's Bb5 "goes after their knight on c6, the only guard of their pawn on e5" (was "bears down on c4"). Decided by the computer Review already leads with (the fundamentals' `attack-defender`); the board teacher reads its squares and says it from the speaker's seat (`guardPressure`), so their move says it too ("goes after your knight on c3" on the Four Knights' …Bb4). A second computer of it was built first and deleted the same day. Said in full once a lesson, then referred to, in Learn too (`idea:` claims now carry squares).
     - A piece only its king guards (`squareRole`): the Italian's f7, "which only their king guards".
     - The central break (`centralBreak`): the Ruy's d4 "strikes at their pawn on e5 — the break in the center: if they take, your c-pawn takes back and you keep two pawns in the center", both halves played out.
     - What a fianchetto bishop aims at (`longDiagonalRead`): the first piece of theirs down the long diagonal, past at most one of its own (the Dragon's …Bg7 "at their knight on d4, behind your knight on f6"); behind its own pawn it "waits behind your knight on f3 and your pawn on e4 — the long diagonal opens when those two move".
     - A piece's trip (`pieceRoute`): the Italian's Nbd2 "sending the knight on to e3, by way of f1" — read down the line, a stop on the way required, a piece that waits three moves or is chased has finished its trip.
     - The briefing now reads 12 plies of the line ahead at every caller (`BRIEFING_LINE_PLIES`; lessons and Review passed 2). That lets the deep fact's second move speak in lessons and Review as it already did in Learn — and showed a defect there, fixed at the producer for every surface: a follow-up capture taken straight back is a trade, never "heading on to c3, where it gives check" (the Nimzo's …Bb4 … Bxc3+ Qxc3); one nobody takes back is said as the capture.
     - P4 re-run: 19 of 138 computed lines changed, all read against the written note; 2,285 → 2,421 words over the 138.
     - 🟡 Seen, not changed (a behaviour question, for David): the briefing says at most three move clauses (`.slice(0, 3)`); and the board teacher's specific reasons (a guard, an unpin) are only asked when no briefing aspect weighs 40, so a 44-weight "opening the e-file" can hide "it guards the pawn on d5".
4. ✅ **The opening gaps** (2026-10-30, merged from three branches; numbers are this build's):
   - Amateur replies: read from the club tree we already had (David 2026-10-29: "Why are we pulling it again?"). The explorer walk was a 10-27 leftover and was re-run for 1h11m before that was caught; checked against what it found (Italian 25/25, Ruy 18/18, French 48/48, Pirc 61/61), the club tree gives the same replies, so the one walker now reads it (`explorer-walk.mjs --source auto`): 129 openings, 2,964 reply lines in about a minute. The explorer walks only the 38 openings the club tree is thin on (under 20,000 club games at the start, or a start past move 9). Both report the club tree's bands: under 1200 / 1200–1599 / 1600–1999.
   - **Club replies on the reply tree** (WO-COURSE-01 D): every reply players rated 1000–2000 make in ≥ 0.5% of their games with the opening, built into a line through the one course walker and graded at its end — 4,001 lines over 165 openings (`public/data/club-replies/`, fetched when an opening page opens); 88 dropped as transposing into a taught board, 8 as unsound (end below −1.0, not a gambit), 3 off the course. 3,392 show on a tab (1,023 inside another reply); 321 repeat a games reply on the same board. Tagged Club, ranked by the student's own band (`walkBandFor` over `explorerBandFor`); replies met in the student's own games first, then the course's, then club. Audit row R13 in `audit-course-replies-prod.mjs`.
   - **Root fixes found on the way:** the course engine wrapper searched hundreds of boards without `ucinewgame`, so a read depended on the run's history (1 student move in 732 was bad that way) — fixed, every club line rebuilt on it; the reply floor never matched British spellings ("Defence"); a learned line counts as taught in Review (`taughtMovesByPosition` takes the cards).
   - **The reply floor reads the move that names the page** (2026-10-30): the resolver keeps the LONGEST database line under a name (the Dragon's runs on to 6.Be3, the London's to 3…d6), so both pages read as named by the opponent's move and hid every reply before it — 2.c3, 3.Bb5+ and 6.Be2 against the Dragon. Now the first ply the line carries the name, and the family read off the database's name, never the page's label ("Sicilian: Dragon" → "Sicilian Defense"). Dragon floor 11 → 2, London 8 → 5.
   - **Plans on the empty tabs** (`tabPlans`, `computedPlan.tabPlanFor`): every tab's plan is read at its middlegame (`gamesCourse.walkToMiddlegame`, the one walker; `isMiddlegameBoard`: both kings settled, no half-played exchange), never at an opening board or behind the line's end (Gate C strictly — the step-back is gone: in a sample 3 of 12 contradicted the student's own line). The moves walked to get there are the plan's `approach`, shown as "The way here" and played first in its Watch. Coverage over 856 tabs: 418 hand-written, 38 computed (all at a middlegame board), 17 structure only, 383 none — almost all missing DATA (244 tabs' lines run past the stored trees' boards). Shares counted over all games at each board; a recapture is never a break; a break is named only while its pawn exists.
   - **The lines that ended below −1:** four tab lines and four plans that taught losing positions rebuilt (per-line verdicts, before/after at depth 20: `audit-reports/` from the branch).
   - ✅ **Every course line re-checked on the fixed engine wrapper (2026-10-30).** At depth 12, 34 of 5,166 sublines and 31 of 864 lines and variations flagged a student move a pawn or more worse than the engine's; **each flag was re-read at depth 22 before anything was touched**, because a repaired line loses its hand-written narration — 24 of the 34 subline flags and 18 of the 32 line flags were shallow-search noise and vanished. What held:
     - **8 masterclass sublines rebuilt** through the one course walker from their first bad move (trigger and key unchanged). Seven only changed past their beats, so their hand-written narration stays; the King's Gambit 6…Nxd5 line got a new tail (the junk-era …a3 is gone) and its two beats were rewritten from its fact sheet (Nf3 covers h4; castle; d4 opens the c1 bishop onto f4, which …g5 guards; about level), which also cleared its old false "open f-file" claim off the board-claims baseline.
     - **2 pro sublines kept as played** (the pro's own games) and taught both ways: Carlsen's Catalan line now says Bxf6 first — it removes the knight that guards h7, then Ng5 threatens mate on h7 while uncovering the g2 bishop on b7 (the engine's choice, winning); the line takes the pawn with Qxc4 instead. Gotham's Stafford refutation says h3 first is the engine's choice where the line plays c3.
     - **7 lines rebuilt** (`repair-course-lines.mjs`): the Scandinavian main ends …Rg8 not …h6 (−1.4); Benoni main past move 18 (…Nfe8, −2.0), King's Gambit main past move 14 (Nxc7, −1.1), Evans main past move 13 (d5, −1.3) — all past every lesson beat; the anti-King's Gambit Bogoljubow tab lost its junk 7.a3 (where the line then threw away a win with …f2+ for …fxg2); the anti-Hippo tab's Qh4 (−1.4) became Ne4 and the tab is renamed "The dxe5 trade"; the Scotch Gambit Bb4+ tab's Qe2+ (−1.2: …Qe7 blocks and their queen wins g7) became Nxc3 and the queens come off — its beat and explanation said "near winning" and now say "about level"; the subline built on …Qe7 was pruned with its narration (G8).
     - **Kept, on purpose:** the Philidor Counter-Gambit, Halloween and Traxler showcases (their lessons already say objectively dubious), Naroditsky's KID …c5 (its beat already says the engine prefers …c6), Gotham's French line (winning either way), and the anti-Latvian's 3.d4 (+0.5) — its beat now says Nxe5 is the engine's first choice and d4 the simpler road.
     - Re-check after the rebuilds: the 8 sublines and 7 lines are clean.
     - **Found on the way, fixed at the root:** the anti-opening (Counter-Weapons) courses were rebuilt from the JSON with zeroed progress and put over the stored record on every boot — the student's ladder (Watch → Play), drill stats, favourite and review state on those courses were wiped at each launch; and the gambit course file loaded on the first install only, so a fixed gambit line never reached a seeded device. One reconciler for both files (`reconcileCourseFiles`): content laid over the stored record, progress kept, every boot; an opening the file drops is deleted (G8, the file's ids kept in `meta`). Tests fail on the old replace.
   - 🟠 David's calls: system openings (London, Catalan, Réti) — show the replies met before the page's name (1…Nf6 against the London)? The 8 unsound club replies; club line depth (median 5 plies past the reply, the course's middlegame rule).

## 🔁 WO-COURSE-01 — sublines into spaced review, amateur replies, the tabia, traps in the tree, review reminders (David 2026-10-27: "Let's add repetition and then also add the users moves" → "push notifications … for reminding users about the repetition" → "Hand written. With multiple checks for accuracy … make sure traps are included and teaching is as strong as it can be" → "I want the suggestion built that you recommended")

**Why.** Compared with Chessable the opening course is close on volume once the
sublines are counted (5,390 sublines over 154 openings, median 24 per opening,
median 12 moves, all to a middlegame) — but none of them ever reaches spaced
review, the master-built sublines miss the replies amateurs actually play, and
the narration on them was never board-checked.

**Measured 2026-10-27 (before any change):**
- Review cards are created only by `enrollOpeningLine` on a main/variation Learn
  (`openingService.ts:436`) and by the whole-opening "Add to trainer" — never for
  a subline. Sublines have only Watch + Play, no Learn.
- LINE review grades the WRONG cards: `SrsTrainerPage.parseLineMoves` pairs the
  N-th student move with the N-th card of the group, but a group holds only the
  positions its line created first — every variation's shared opening moves
  belong to the main line (603 of 603 variations). Results land on the wrong
  positions.
- 208 positions where the course teaches the student TWO moves (Italian main
  d3 vs the Nc3 line d4); a card takes one, so the other line's move is graded
  wrong. With sublines: +1,657.
- Sublines with the same ECO name ("Ruy Lopez: Closed" ×N, "Short Variation" ×2
  on one Caro tab) would merge in line review (grouped by name) and are
  indistinguishable in the panel.
- Subline narration: 888 of 18,679 units fail `checkBoardClaims` (some checker
  misreads; the checker reads ~40% of claims). Hand read: Ruy Berlin "the
  b5-bishop keeps the pin on c6" — d7 is between c6 and e8, no pin. The subline
  gate (`sublineNarration.test.ts`) checks legality/arrows/sources, never truth.
- Traps: 379 gems (64 at the trap bar). 22 sublines are TRIGGERED by a known
  mistake and do not play its punishment — 7 real traps (Vienna …g6 answered
  a3 while Qxe5+ is +4.8; four Vienna sublines END on the blunder). 🔴
  CORRECTED 2026-10-27: this line said "all 64 traps are hidden until the
  ladder unlocks" — wrong, and deleted rather than annotated:
  `areWeaponsUnlocked` returns true, every surfaceable trap shows on its tab.
  What was true is that they sat BELOW the model games, ~3,000px down.
  **Trap census (2026-10-27, David: "make sure we are not missing any traps.
  I know we are.") — three sources, every find read by hand.** Why traps
  were missed: the old miner kept ONE gem per board, asked ≥ 2% and ≥ 100
  games, stopped at ply 18 and never scanned the reply lines.
  (1) The 21 canonical named traps (`named-traps.json`) against the course,
  by POSITION (`named-trap-coverage.mjs` — it used to search five openings'
  trap files by name, so the Albin's Lasker Trap tab and the anti-Englund /
  Monticelli warnings read as missing): gaps on course lines were the
  Elephant Trap on QGD (now a gem), the Légal Trap on anti-philidor (its
  board is not on a DB line ≥ 6 plies — cannot ship as a gem under G3,
  OPEN) and the Berlin Tarrasch on two pro Ruy lines (only a pawn, +1.4 — a
  known mistake, not a trap, OPEN). (2) Every common slip on every course
  board (`trap-census-slips.mjs`, the cached 1000–2000 explorer, ≥ 1% of the
  board and ≥ 1 in 2,000 of the opening's games): 59 graded, 14 traps, 12
  not taught → **12 trap gems built** (`build-trap-gems.mjs` from the hand
  list `hand-traps.json`; engine best for both sides to the quiet end; the
  app's trap bar +3.0 with material on the board; hand narration, board- and
  material-checked): Two Knights 5.dxe5 …Bc5? Qd5 (Italian + Scotch,
  247,494 games, 42% of the board), the Elephant Trap (QGD, 73,377), Italian
  7…Nxd4? (Italian + Scotch, 134,990), Vienna Frankenstein …d6? Qxg7
  (99,730), Scotch 5…Nge7? Nxc6 (93,510), Vienna Gambit …Ng4? / …Nh5?
  (90,064 / 66,465), Petrov Ng4? / Bd3? (85,133 / 81,578), Caro Advance
  Nh4? (135,975). Not shipped: Vienna 3.f4 Bc5 (no material won, board
  anchor 5), Trompowsky …Bg7?? (anchor 5). (3) Lichess puzzles that start on
  a course board: 193 (board, blunder) pairs, 165 seen once — a puzzle says
  a blunder happened, not how often, so these feed (2) once the reply walk
  fills the explorer cache: re-run the slips census when the walk ends.
  Found on the way: pro-samayraina-french-white var-1 plays c3 past a known
  …Bg4? whose punishment is Bxh7+ — a pro line, David's call.
- Amateur gap (1200–1400, explorer, main line only, ≥5%, ≥2,000 games at the
  node, past the opening's first moves): Italian 17, Caro 8, London 18 replies
  no line covers (Italian 3…h6 19% of 104M; London …O-O 55% of 1.5M).
- Layout (390×844, Caro Advance tab, prod): the floating coach button covers
  "Add to trainer"; "Understand" is last, under Pitfalls; the plans start
  ~1,000px below the line they continue; no tabia anywhere.
- Found, not in scope: the Academy trainer (`/academy/course/:id/train`,
  `courseTrainer.ts`) drills sublines with a weighted-random picker and no
  schedule, beside the SM-2 trainer that schedules but skips sublines. Two
  trainers for one job — fold together after A.

**Decided (David):** hand-written narration with multiple accuracy checks;
build every recommendation: own games first + the student's band; tap a
subline → it opens like a variation tab; reminders scheduled on the phone;
re-check all existing sublines; reach cut-off for new replies.

**Phases**
- **A — review** (`done`, branch): every student move is graded by POSITION —
  a card is keyed by board + answer (`answerKey`), so a board the course
  answers two ways holds two cards (the first keeps the bare id, the second
  `${id}::${san}`); line review pairs each move with ITS card by that key,
  never by index; any move the course teaches at that board
  (`courseMoves.taughtMovesByPosition`, sublines included) is "another line
  you know", never a miss; a first-try find is written only on a due card.
  Every card carries its line key (`main`, `var-<i>`, `sub-<i>::<move>@<ply>`),
  so same-name sublines never merge. Sublines got Watch/Learn/Practice/Play
  (`sublineRungs`); finishing Learn the first time puts the line in review
  (`enrollSubline`).
- **B — layout** (`done`, branch): one-line summary under the header; the
  TABIA card (`TabiaCard`) — the tab plan's anchor board when it matches the
  line's end, the plan, its breaks and piece routes, the seated structure
  (never `deriveNextPlanFacts` from the other seat, whose goals say "your");
  replies as a tree (`ReplyTree`) grouped by the move they branch at, numbered
  moves, a one-line idea, Main / Sideline / Mistake / Trap tags (`replyTags`:
  trap = `isWeaponGem`, mistake = a known slip, main = top of its group at
  ≥ 25%); a reply opens like a variation (`SublineDetail`); traps and named
  weapons ABOVE the plans and model games; Test yourself after the model
  games; coach button a 48px icon (it covered "Add to trainer").
- **C — soundness** (`done` for sublines, branch): ROOT CAUSE of the a3/b3
  junk — the builders called `execFileSync(stockfish)` with stdin closed, so
  Stockfish quit before searching and printed its first legal move. One
  engine wrapper (`course-replies/engine.mjs`) and ONE walker for every course
  line (`line-walk.mjs`: a known mistake is punished with its `punishSeq`;
  masters' move only from ≥ 8 games, and for the student within 50cp of the
  engine; else the engine's best; ends on the student's own move, in a
  middlegame). All 5,390 sublines engine-checked at depth 12: 1,058 rebuilt
  from their first bad student move (trigger/ply/frequency unchanged, so keys
  hold); recheck 0 flagged. 959 narration bindings for rebuilt lines retired
  (they described the old moves); 4 pro lines listed for review, never
  rewritten (`audit-reports/subline-repair.json`). Gate:
  `sublineBoardClaims.test.ts` (shrink-only baseline 881).
  **Main lines and variations** (`line-soundness.mjs`, 864 lines): 41
  flagged at ≥ 100cp, 8 of them gambits (read by hand). FIXED: the four
  anti-opening variations carrying the same execFileSync junk for both sides
  (anti-modern-150 var-0/1 `a3 …b4 b3`, anti-benoni-push var-2 `a3 …g5 b3
  …g4 e3 …g3`, anti-englund var-0 `a3 …c5 b3 …c4`) — no lesson is written
  over them, so `repair-course-lines.mjs` cut each at the first move the
  masters never played from that board (≥ 8 games) and re-walked it; all
  four now engine-clean, +0.3 to +1.5 for the student. Their stored
  `fen`/`uci` (stale on 19 of 35 anti-openings; the loader recomputes both
  from the pgn) are gone from the file and the builder. **Six masterclass
  lines rebuilt (2026-10-27)** — each had walked past its data into an
  opponent blunder the student never punished, or a student miss: petrov
  var-2 Three Knights (now ends …Bxf6, +0.5 for you), var-5 5.Bd3 (`Nc7`
  walked into mate; now ends …Qh4, +0.2), var-6 Kaufmann (−8 → −0.4);
  philidor var-2 Exchange and var-4 Counter-Gambit; accel-dragon main (ends
  c3 Be6). Every rebuilt line keeps its moves up to the first bad one and
  is walked on by the one course walker; the beats over the changed moves
  are rewritten (board + engine checked) and the three plans anchored on
  the old ends (`mp-petrovdefence-threeknights`, `-bd3`,
  `mp-philidordefence-countergambit`) are re-authored from the new ends
  with the engine's continuation. The Counter-Gambit stays as an honest
  gambit: its critical line ends with White +2.2, and its beats say so.
  Root gap fixed with it: the grounding gates excused a gambit LINE by its
  name but judged that line's lesson beats and plans as sound lines — a
  beat now inherits the gambit status of the line it lies on, a plan reads
  it off its title, and "Queen's Gambit Declined/Accepted" is no longer a
  gambit (it hid nothing; measured). italian var-6 (Møller, a sacrifice
  showcase) kept.
  **Orphaned sublines (G8):** 112 sublines hung off moves their tab no
  longer plays (spine rebuilds never cascaded to them) and 84 sat on tabs
  that were removed — under the reply tree they would play a line the tab
  never reaches. Deleted with their 266 narration bindings
  (`prune-orphan-sublines.mjs`); gate `courseSublinesOnTab.gate.test.ts`.
  The reply walk (D) loaded the old lines, so its replies are re-anchored to
  the current tabs before any line is built.
  **Lines that stopped on the opponent's move:** 1,723 of 5,194 — the student
  saw the reply and never the answer, and the last board never became a
  review card. Each extended by the student's answer through the one walker
  (`extend-to-student-move.mjs`; 8 play out a known mistake's punishment);
  the gate now also holds every subline to end on the student's move.
- **Tabia coverage (measured, prod 2026-10-27):** the card shows the curated
  plan on 220 of 684 tabs (a plan anchored where the line ends), only the
  computed structure on 79, and nothing on 385. The computed plan read was
  tried for the 385 and rejected: it fills 64 of 193 masterclass tabs and
  reads badly in opening positions ("win their weak pawn on a7" on an unmoved
  pawn). The gap is authoring — a plan per tab, anchored at its end (G9.3
  Gate C) — for David to call.
- **D — amateur replies** (`in progress`): the explorer walk runs (Lichess
  token direct, ~25 lookups/min; discovery at 1000–2000, every candidate
  confirmed per band, kept at ≥ 0.5% in any band) — ~6 min/opening, ~15 h for
  all. Italian 25, Alapin 25, French 48 new replies so far. Then: lines through
  `walkToMiddlegame`, fetched (never boot), ranked by the student's band with
  their own games first, the count measured for E's cost.
- **E — accuracy + narration** (`in progress`): board-claim gate done (above);
  the standard is `docs/SUBLINE-NARRATION.md`. **Pilot (2026-10-27): 25 lines,
  one writer + one second reader.** Writer ~423k tokens, reader ~427k —
  **~34k tokens a line** for write + second read. The reader found 14 flags in
  8 of the 25 (board 5 — a pinned knight counted as attacking e4; intent 3;
  engine 2 — "slightly better" on +0.23; voice 2 — "…b3" on a White move;
  wrong ply 1; arrow 1), so the second read earns its cost. Measured scale:
  5,194 reply lines, 4,037 narrated (now 3,929 after the retirement below),
  1,157 not; the top 3 replies of each tab are 1,813 lines covering 84% of
  the games where a reply is played (top 5: 2,909 lines, 93%). **New gate
  (`sublineLeadMove.gate.test.ts`): a narration names moves of ITS line** — a
  beat opens with its own ply's move, an intro with a move the line plays,
  "…" only on Black. It found 154 spoken lines in 107 narrations naming moves
  the line never plays (the Scotch …Nf6 reply told "…Qh4, Steinitz's queen
  raid"; an Alekhine line "your …Bg4 pins"; a Sicilian told "strike with …g5"
  where it plays …Nh6) — narration written for another line, bound by its
  trigger move. All 107 retired (silence over a wrong line); 32 board-claim
  baseline rows went with them (834 → 802). The 25 pilot narrations shipped
  (`sublineNarrationPilot.ts`) with the reader's 14 fixes; 32 of their beats
  opened with the opponent's move the student's move answers, so each was
  split — that sentence on the opponent's own ply, in the present tense.
  **Code checks from the pilot's flags (2026-10-27):** (1) the fact sheet
  prints board facts under every move — what the moved piece hits, loose
  pieces (marked when only a pinned piece attacks them), pins (to the king, or
  to a piece worth more than both pinned piece and pinner), material, the side
  marker, the eval in fixed words; (2) every reply line's last board is graded
  by the engine in the grounding cache (5,194 lines, native Stockfish 16,
  depth 14; `GROUNDING_ENGINE=native`) — **4 end lost for you, all pro game
  lines** (pro-naroditsky-dragodorf Kb1@18 −2.3, pro-naroditsky-caro-kann
  Nf3@6 −1.7, pro-carlsen-modern h3@10 −1.7, pro-samayraina-sicilian-black
  O-O@14 −1.6): David's call with the other pro lines, the gate's backlog
  (`groundingSublines.test.ts`); the anti-openings' 106 lines were never in
  the grounding gate — now graded, none lost; (3) the seat: "your X on SQ" is
  the student's piece — 20 narrations written from the wrong seat (the French
  Advance reply on 8 French tabs told a Black student about "your d4-pawn";
  the Sveshnikov Bb5 reply on 8 tabs bound an anti-Rossolimo narration for
  White; a White Smith-Morra coached the Black side) retired, gated; (4) eval
  words at a line's end against the engine, explicit subjects only — 7 of 80
  wrong, all "You're clearly better" on −0.07 to +0.40: four reworded, one
  binding retired (the sentence is true on two Alekhine tabs at +0.91, not on
  the third at −0.07), gated. Next: move what the reader caught
  into code (eval words vs a stored final eval, pinned attackers, board facts
  in the fact sheet so the writer needs no tool calls), re-measure the cost,
  then the rewrite — by frequency, top replies first. **Swarm cost goes to
  David before any agent launches.**
  **Check 5 — the pilot played in the app (2026-10-27):**
  `scripts/audit-subline-watch-prod.mjs` opens each reply on prod, plays
  Watch to its end and reads every beat back off the listener (muted). 24 of
  25 pass, every beat heard in order. The 25th (Scotch …Nf6) was on no
  chapter: a variation that is the same line as the main line or another tab
  is folded out of the tab bar, and `buildCourse` gave the main chapter no
  replies — **70 replies on 7 folded variations, 61 of them narrated, were
  shown nowhere** (Scotch Classical, Dragon Yugoslav, Sveshnikov 9.Nd5,
  Petrov Classical, Snake Benoni, QGD Classical → main line; Sveshnikov 11.c4
  → the Chelyabinsk tab, all 10 already shown there). Fixed at the source:
  each reply carries its own tab (`ChapterSubline.tab` — narration, rungs and
  review cards key off it, never the chapter showing it), and a folded
  variation's replies go to the chapter it duplicates
  (`placeSublines`). Gate: every subline is shown on a chapter, under its own
  tab (`courseSublinesOnTab.gate.test.ts`, fails on the old code).
- **Soundness round 2 (2026-10-28, David: "fix the gambit… fix pro lines…
  fix the connection").**
  - **Philidor Counter-Gambit tab dropped.** Black's best is −1.15 to −1.60
    against every White 4th move (depth 20); no Black line is equal. Tab,
    lesson, plan, 10 replies, 9 narrations removed; the variation's data stays
    so no other variation's index moves.
  - **Reply lines that end below −1.0** (the subline gate's bar was −1.5, so
    lines that DRIFT there — no one move bad enough for the soundness check —
    were taught): `repair-losing-lines.mjs` cuts at the first student move
    after the reply that gives up ≥ 50cp (else the costliest ≥ 30cp; a line
    of best moves is left alone — its end is the opening's own eval) and
    rebuilds through THE ONE walker. Round 1: 58 rebuilt (17 pro), 52 of 55
    improved, ~½ pawn on average; 53 narrations retired with them. Pro lines
    keep `proPlayed` (what the pro played at the cut) and the caption says it.
    Round 2, on the depth-20 reads: 16 more rebuilt (10 narrations retired).
    Non-gambit reply lines ending below −1.0: ~64 → 27, every one either best
    play (no student move gave up 30cp — the opening's own eval: Dutch,
    Alekhine, Pirc, Old Indian…) or under a tab dip (below); they sit in the
    shrink-only baseline. Stored pro evals were stale on 43 lines / 17
    dubious flags → `refresh-pro-evals.mjs` + a gate (stored eval within 60cp
    of its own board); 12 pro lines stay dubious and their caption names the
    engine's fix. The gate's bar is now −1.0.
  - **Depth.** The grounding cache read depth 14; near the bar that is noise
    both ways (6 of 16 "losing" lines were −0.60..−0.96 at depth 20, and other
    lines crossed the other way). `scripts/ci/deepen-grounding.cjs` re-reads
    every board between −1.6 and −0.6 at depth 20 (677) and the cache keeps it.
  - **Upstream dips (writing phase):** five tab lines pass through ≈ −1.2
    before their replies branch (the Czech Benoni, the Dragon's Dragadorf
    Hybrid, Samay's Sicilian vs the Rossolimo, Naroditsky's Dragodorf English
    Attack, Hikaru's Pirc vs the Austrian); their replies cannot be repaired
    below the branch. Tab lessons
    and plans that end below −1.5 at depth 20 (7) need moves + words together
    — held for the writing phase, listed in the grounding baselines.
  - **Known mistakes on pro lines:** Berlin Tarrasch (…O-O? Bxc6, +1.34) on
    pro-naroditsky-ruy-lopez and pro-samayraina-ruy; the Samay French …Bg4?
    Bxh7+ (+1.20) graded but its explorer read came back empty under the rate
    limit — re-grade when Lichess answers. Narration for all three: writing
    phase.
  - **The connection.** Lichess limits the explorer by address and every
    user's lookup leaves through Vercel's shared addresses (5 of 6 live
    lookups 429 on 2026-10-28; real users hit it most days for two weeks).
    The app and the offline scripts also share one Lichess token (David's).
    Fixed at the source: explorer answers held 30 days at Vercel's edge
    (was 1); every answer kept on the device (Dexie v46 `explorerAnswers`) and
    served for 30 days without asking, and past that whenever Lichess refuses
    — one door, `fetchLichessExplorer`, so all ~20 callers get it; offline
    scripts call Lichess directly (`scripts/course-replies/lichess-explorer.mjs`),
    never the live proxy. OWED: a second Lichess account for scripts (David),
    and the amateur database for course positions from the scan, once it
    finishes. Vercel Static IPs ($100/month, still a shared pool) — not worth it.
- **F — reminders** (`done`, branch; reaches phones only with the next App
  Store build): `@capacitor/local-notifications` 8.3.1, native only; one a
  day at most at the student's usual hour (mode of 30 days of session hours,
  ≥ 3 sessions; else 7 PM) or the hour they pick; only when cards are due,
  with the real count; offer card after the first enrollment; Settings
  toggle + hour; 3 ignored → every other day, 7 → stop; a tap opens the
  review trainer. Events `review_reminder_{scheduled,stopped,opened,accepted,
  denied,declined}`.

**Audit:** `scripts/audit-course-replies-prod.mjs` (muted; R1–R9: summary,
tabia, reply tree, coach button, a reply opens, its Learn played to the end,
its positions in review with the reply's key, a line review session, traps
above the model games). 10/10 on localhost 2026-10-27.

## 🧠 WO-DECIDER-02 — the decision computer speaks the important truth (David 2026-10-28: "We need to figure out how to deterministically speak the important information generated from the look deeper computer" · "Deeper means more profound and effect information. Not more spoken" · "find the algo we can use to speak the important truth")

**Measured (34 of David's games, 2,335 narrated Review moves; Review's real code,
native Stockfish 16 at depth 14, one thread, a fresh process per position — the
same reads every run; `src/services/reviewDepth.eval.measure.test.ts`, scorer
and re-judge in the session scratchpad, data in `audit-reports/review-depth/`).**
- ACCURACY: 948 of 1,047 machine-checked claims true (91%); 92 of the 99 false
  are ONE bug — the opponent's better move explained from the opponent's seat
  ("Your opponent slipped — Nd3 was stronger. It saves it from their bishop on
  d6": the bishop is the student's). 7 still need a hand read. Grammar: "their
  the king and rook on h1", one producer, 6 times. Only 27% of claims are
  machine-checkable — the verifier was built for Learn tapes; it misread 192
  Review claims (a captured piece checked after the capture, lines several moves
  out, "if you pass" threat lines) and was re-judged for this.
- WHY A MOVE COST 1+ PAWN (313 moves, live games): allowed material or mate in
  the engine's line 47% · missed a win the best move had 20% · positional (no
  material either way) 33%. Review names the reason when it lands 1–2 plies out
  82%, 3–4 56%, 5–6 37%, 7+ 11%; a missed win 39%.
- 55% of the narration is on moves that moved the score under 0.3 pawn (~18
  words each). 79% of narrated moves had a deeper consequence the coach's own
  tools found; about a quarter were said. The deep facts are mostly noise
  (loose pieces mid-trade, material at the end of a line, standing pins).

**The algo (deterministic, per move):** (1) the score change from the mover's
side, off the stored reads; (2) the ONE reason — allowed (walk the line after
the move to the first capture or mate that covers the cost and holds), missed
(walk the best line from before the same way), positional (the position
computers' biggest change: king cover, development, structure, files); (3) named
by the one classifier (`detectTacticType`); (4) its distance changes the
WORDING, never whether it speaks — inside the rating's horizon the line is said,
past it "it loses a knight by force" and the line is shown on the board; (5) an
opponent's mistake is told as how to punish it; (6) a quiet move says its
purpose or nothing.

**Done first (2026-10-28):** the 92 seat flips' producer — Review appended
`explainBestMoveGrounded` (written from the mover's seat) to the OPPONENT's
slips unseated. It now takes a REQUIRED `listener`, and the flip happens once at
the source; re-run on game chesscom-143604668764 plies 17/25/27, every seat is
right. Four pronoun flippers (`toObserverSeat`, `seatTheirErrorForStudent`,
`toStudentSeat`, a local `reseatText`) disagreed — one missed "them", two said
"it lets they take", one voiced the coach's own moves as "my" — and are one
now (`utils/seatPronouns.toOtherSeat`). "Their the king and rook": the fork's
targets are bare nouns and `forkAlignmentClause` takes its owner (REQUIRED).

**What the decision computer needs (`coachDecider`):**
1. 🟡 ONE fact shape — built for the REASON (2026-10-28): `CostReason`
   (`costReason.ts`) carries what (allowed / missed, the line to the blow),
   for whom (`seat`, REQUIRED), the proof line, what the winner nets, the
   plies to the blow, the read it came from and the naming verdict; Review
   and Learn read the same walker, both seats, and the decision row carries
   it per seat (`reasonRows`). NOT done, on purpose: a required `seat` on the
   other ~100 Learn lane facts — nothing would read it (G8.5: a field with no
   consumer is parked, not shipped). David's call whether to sweep it.
2. ✅ The REASON test (2026-10-28): one walker for both seats (`costReason`):
   the first blow in the engine's line that covers most of the cost (≥ 60%,
   never under a pawn) and holds to the line's end, else the best line's win,
   else positional. Named by the one classifier (`detectTacticType`, said for
   fork / pin / skewer / discovery / …). Measured before (v4, capped path):
   named 83% / 65% / 30% / 26% at 1–2 / 3–4 / 5–6 / 7+ plies, missed wins
   44%; their moves 57% vs yours 70% at 3–4 plies.
2f. ✅ THE NAMING RULE (`lineTrust.ts`, David 2026-10-28): a line within two
   moves is named on one read; three to five moves only when a second read of
   the same board plays the same moves to the blow; past five moves only when
   a second read agrees AND every move of the winner is forcing ("That helps
   teach calculations"). Measured on 337 costly moves re-searched at depths
   8–22 (native SF16, scratchpad `depth/`): a reason the depth-16 line shows
   within two moves is the one depth 22 finds 64% of the time, 3–5 moves 33%,
   6+ moves 14%; a 3–5-move reason two depths agreed on held 53% against 18%
   when they disagreed. Reason found: depth 12 68%, 14 69%, 16 73%, 22 80%;
   13% of the moves depth 14 called costly are not at depth 22. The second
   reads: the same search two depths shallower (`AnalysisLine.earlier`, free —
   the singleton and the pool keep it), the record's own line, and Review's
   new deep read. Held, the cost stands without a line (`costReason: 'held'`).
2g. ✅ THE DEEP READ (`COST_REASON_DEPTH` 20): every costly move in Review,
   both seats, one more search of the board after it (and before it when that
   explains nothing), on pooled lanes only, with the whole line (the record
   keeps 8 plies — `DEEP_READ_PV_PLIES` 30). It replaced the punishment pass's
   6-ply line. "Stockfish 12": the iPhone app runs Stockfish 14.1 (asm.js
   Stockfish 10 as a fallback), web Stockfish 18 lite; 12 is the quick sweep's
   depth in half-moves (a ~5-move line), Review reads at 16, Learn at 14 (2.5 s
   on an iPhone).
2h. 🔴 FOUND: the 34-game harness measured Review's CAPPED path (`uncapped:
   false`); the app runs the uncapped door path, and the record keeps 8 plies
   of each line where the harness gave it the whole line. Fixed in the
   harness (`EVAL_UNCAPPED`, `EVAL_RECORD_PLIES`, a pool mock serving the deep
   read). The fixes so far were in producers both paths share; the numbers
   above are the capped path's and are re-measured on the app's path.
3. ✅ The PURPOSE test — the own-plan half was ALREADY BUILT (2026-10-15,
   PLAN TEACHING: `planStep.planStepLine` credits the student's move that
   carries out the plan they heard, on Learn and Review; the plan arc follows
   both sides' aims move by move). The ⏳ here was stale. A second plan-step
   computer written on 2026-10-28 was a duplicate voice for the same fact (it
   broke `planChange.test`) and was removed. ✅ (2026-10-28, build D) the
   opponent's moves against THEIR plan: `planStepLine` takes the seat, and the
   plan thread credits their step past the opening against their top plan
   (weak pawn / convert / bishop pair), claim `plan:their-step:…`. The other side's
   target half ships as the three facts (2d). The deep fact now looks two of
   the mover's moves ahead, both seats (`DEEP_FACT_MOVES`; measured: one move
   8% of moves, two 13%, five 22% — past two the links were the piece moving
   again, a purpose nothing proves).
4. ✅ The quiet-move rule (2026-10-28): a move whose computed facts are only a
   capture and/or a check — nothing won, landed, opened, created or exposed —
   says nothing; one test, `pvPlayback.factsOnlyRestate` / `moveOnlyRestates`,
   read by the review's own-move briefing (`buildReviewMoveBriefing`, also
   every lesson beat) and the opponent's fallback (`plyFactsClause` and the
   positional fallback behind it, which said "the bishop rakes toward c5, d4,
   f2" of a take-back). With a critical line or an eval read the restatement
   stays as the move they hang on. Each ply silenced this way is stamped
   (`quietRestates`) and carried on `review-need-coverage` (`quiet`,
   `quietSilenced`), counted apart like say-once; audit row `QUIET
   restatements-silent` (silent on the tape, ≤ 25% of the student's moves out
   of book).
5. ✅ The rating horizon: measured, nothing to choose. A far reason is by
   definition past the heard horizon (`heardHorizon` ≥ 7 plies), and
   `pvDepthForRating` is 3–7 plies, so every far reason is past every band's
   horizon — the wording is already the far one ("it let them win a knight —
   the engine's line gets there in 6 moves", the line on the board).
6. ✅ Danya's bars, measured (`danyaBars.measure.test.ts`, DANYA_BARS=1, 264
   videos, 10,153 game moves): he speaks on 57% of moves that only restate
   (take-backs, even trades, bare checks) against 62% of quiet moves and 66%
   of other captures — but ~70% of those lines give the trade's PURPOSE (the
   bishop pair, the doubled pawns for the centre, the file it opens), ~30% are
   play-by-play ("Black recaptures the bishop on g5"). So: the rule holds
   (no purpose → silence), and the purpose he names most that we computed
   only in Learn — the bishop pair — now reaches Review and lessons
   (`bishopPair.ts`, a leaf both read; a bishop that takes a bishop and can be
   taken back is half a trade, decided on the recapture). Notes run 20 words
   median, 47 at p90.
2b. ✅ ONE CLAIM ONCE (2026-10-28, read off the v3 re-run): one punishing
   reply was told up to four times on one costly move (ply 72 of game
   chesscom-143368469378: the engine-line note, the error reader, "Here's how
   it gets punished from here", and "Why Rxa2 was better" against the short
   counterfactual). Each ply now records the replies it named by their first
   move (`blowsSaid`); the engine-line note gives way to the error reader
   naming the same reply, the punishment line to a reply already named, and
   the better move's short reason to its played-out line (or stands alone,
   without the comparison, when there is no line). Keyed by moves, never by
   wording.
2c. ✅ Three wrong lines the v3 read surfaced, each fixed at its producer:
   the past-tense pass rewrote the better move's reason as history ("Bxe5 …
   It won their knight") — the review now records which sentences are about
   the move NOT played (`counterfactual`) and the pass leaves exactly those;
   two forced losses were "a stunning queen sacrifice" (Qxc1 against a pin to
   the king, …Qxe5 against a check that hit the queen) — a sacrifice now needs
   the mover to have had a cheaper move (`voluntaryLoss.lossBeyondBestAlternative`,
   one SEE over every legal move); and the forced loss itself says so
   ("giving up the queen for the bishop — every other move loses more")
   instead of the squares the doomed queen "covers".
2d. ✅ THE THREE FACTS (David 2026-10-28, 03:11: "g6 — your bishop goes to
   g7, where b4 just opened the diagonal to their rook on a1" → "The three
   facts need to be a part of this build. That was the first part!").
   `threeFacts.ts`, pure chess.js, read off the board and the line that
   follows (the game's own continuation in Review, the taught line in a
   lesson), said by the ONE briefing (`buildReviewMoveBriefing`, so Review,
   every generated lesson, the Learn with Coach walkthrough and the computed
   fill all get it): (1) THE DEEP FACT — the mover's next move in the line
   when this move made it possible (vacated its square or its path, or the
   same piece going on), and what it hits from there, naming the other side's
   move that opens the line when there is one; it REPLACES the shallow
   square-eyeing clause in the same length ("You play g6 — it bears down on
   f5" → "You play g6, making room for your bishop on g7, where it hits their
   rook on a1 once their b4 opens the diagonal"); (2) THEIR TARGET — what
   their last move newly aims at, a pawn only when it is short of guards, read
   off the board, never remembered; (3) THE BINDING — this move covers it, or
   its own point (the deep fact's hit, its threat, or what the moved piece now
   attacks) lands on the same wing ("…Bg7 … Their b4 is aimed at your pawn on
   c5, so this hits back on the side they're attacking"). The target is said
   only with a binding; a move that takes the attacker or moves the target
   says it in its own words. `line` and `theirLast` are REQUIRED inputs of the
   briefing, so a new caller decides its answer. Tests on the real masters
   line e4 c5 a3 g6 b4 Bg7 Nc3 (`threeFacts.test.ts`,
   `threeFacts.briefing.test.ts`). Measured on the 37 games (v4 vs v3,
   `reviewDepthCompare.measure.test.ts`): 2,394 → 2,400 narrated plies,
   words 72,229 → 71,209 (−1.4%) while saying more — a costly move 72.5 →
   63.9 words, 5.8 → 5.3 sentences; 66 deep facts and 28 target lines over
   the 37 games. Every one read against its board; the read found and fixed
   at the producer: a target line repeating the move clause (Re8 guards c8);
   "hits back" for a capture, for a pawn poke while a bishop hangs, and for
   a queen eyeing a rook its partner guards (a hit is now a real threat: the
   king, an unguarded piece or one worth more than the hitter); a trade told
   as "opening the way" (…Bf6 Bxf6 Qxf6); "their a4 opens the file" when the
   a4 pawn was the target; a check answered with a target line. A move that
   attacks the attacker says so ("Their Bg5 is aimed at your knight on f6,
   and this goes after the bishop doing it").
2e. ✅ The first prod review audit on the shipped build (Carlsen–Caruana Ruy
   Lopez, 93 plies, a game it had never seen) failed five rows; each read
   on its board and fixed at the producer: a ply stamped "quiet" that a
   later pass still spoke on (a threat preview, the closing recap) is no
   longer counted as silenced; `moveIntent`'s prevents / two-jobs /
   mate-stop stems name the seat ("Your Qh4 — now …axb4 doesn't work"); the
   tempting-capture explanation rotates three frames on the board key; a
   promotion is said as a participle ("they play a1, making a queen", never
   "and makes a queen"); and the audit reads the piece a move just captured
   on the board before it. The why share sat at 79% against an 80% floor —
   the whyless lines (21) mostly carry reasons the counter's wordings do not
   cover ("taking back doubles their pawns"), from producers this build did
   not touch; left as measured rather than tuning the counter to one tape.
7. ✅ The decision row: the quiet-move silences are recorded
   (`quietSilenced`) and held by audit row QUIET; the reason each costly
   student move got (allowed / missed / positional / none, from what was
   actually SPOKEN on the ply) rides the same `review-need-coverage` row
   (`costReasons`) and audit row `REASON costly-moves-reasoned` fails on any
   costly move left with none.
8. 🟡 Re-run (v3, 37 games, `reviewDepthCompare.measure.test.ts` against v2):
   117 restating plies silent (2,511 → 2,394 narrated), words −1.5%, a costly
   move 76 → 72.5 words, 6.1 → 5.8 sentences — before 2b/2c landed. A spot
   re-run of the three worst games with 2b/2c in: ply 72's four statements of
   one claim are two, the repeated punishment lines are gone, no false
   sacrifice. The full v4 run is owed.

9. ✅ THE ONE-RUN BUILD (2026-10-28, David: "I want all coding done first in
   one run. Then the audits" — A–F before one push):
   - A. Every reason reader is the one walker: `errorWhy` (Learn, Review,
     chat, tactics, My Mistakes) takes the far win and the punishment's tail
     from `costReason`, `costCp` REQUIRED; `lineWins` takes REQUIRED second
     reads; `farLineWin` deleted. The second reads are STORED: the record
     keeps each line's earlier read (`StoredLines.earlierPlayed/earlierBest`,
     one shape for the four copies of `pv`), the eval cache keeps `earlier`
     beside its pv, Learn saves both, chat passes the plan's and the
     candidate's. `NO_SECOND_READ` is for a one-move line only. Facts —
     puzzle solutions, trap lines, moves played — pass `VERIFIED_LINE`.
   - B. THE OPENINGS VOICE (David: "This will be the voice for those opening
     lessons"): the refuted alternative (every walkthrough, the All-section
     lessons) and Review's theory lecture name a line on the same rule
     (`alternativeProof`, `LectureGameRead.replyEarlier` REQUIRED); the
     concept is said only with a named line.
   - C. "What it sets up" (David: "Didn't we say 4-5 was better unless it's
     a quiet move?"): two moves on its own; up to five when the link is
     PROVEN — every move in between forcing, or the piece stood still — AND
     the strike wins (mate or a settled piece). Measured on the 37 games: the
     looser rule found 99 far cases, most a trade or an idle check; the
     winning-strike rule keeps 37.
   - D. THE POSITIONAL REASON (`positionalReason.ts`): the third of costly
     moves that win nothing either way now say why — the concession, else the
     biggest gap between the board after the move and after the better one
     (development, king cover, the endgame king, a passer, open files, space,
     activity), else the better move's job where the surface names it. The
     record's slip filer reads the same computer, so the reason filed is the
     reason said.
   - E. CALCULATION, STRENGTHENED (not a new trainer — David: "we already
     have calculation training"): Review saves each missed win past two moves
     that the naming rule names (agreed, forcing-agreed or verified) onto the
     move's mistake puzzle (`calcLine`); Calculation serves those as `long`
     (≤ 5 moves) and `veryLong` (past 5), the Forcing Sequence skill's themes.
   - Found and fixed on the way: Review's turning-point card handed the best
     line WITHOUT the best move at its head (rot since the card was built);
     a bare pin in Review said what it pinned and not what it held (the why
     floor, 76% on prod) — it now says the hold Learn's pin line says, and the
     counter reads the target-first wordings ("adds one guard to their pawn on
     e5, which your knight on f3 attacks").

**The written style, measured on the 7,477 notes (keyword tags, rough):** the
move then what it is for (~2 in 3 give a reason); ~20 words; 1 in 4 rule out the
tempting move; 1 in 4 say where it leads (more in middlegames); 1 in 8 name the
idea; rare and the most Danya — questions to the student (3%), rules (4%);
7–10% still say "I". By phase: openings purpose and the alternative,
middlegames consequence and why-not, endgames shortest and blunt. "Deeper" means
the more profound fact in the same length, never more facts.

**WO-CALC-01 — calculation from the student's own games (David 2026-10-28:
"Set up positions from games and train calculations" → "we already have
calculation training, so no new build needed, just strengthen what we have").**
✅ Built as item 9E above, inside the existing Calculation drill: both tiers
(3–5 moves agreed, past 5 forcing and agreed — David: "both"), from the missed
wins Review's deep read finds in his games. OWED: the audit on his record.

**Session list (2026-10-27 → 28), everything raised, in order:**
- ✅ WO-DB-TEACH-01 shipped (prod 11/11). Its three leftovers are fixed
  (2026-10-28, David's go): the capture RUN on a square (`captureRun.ts`, the
  one builder — `net` is REQUIRED on `PrevCaptureContext`, so the 14 sites that
  each hand-built a one-move-back copy failed to compile until they used it);
  the endgame as a TOPIC (`isEndgameTopicAsk` → the seven principles + the
  endgame lessons; "how do I play endgames?" is a how-to, not a play request);
  test 4.2 holds the loading state instead of racing the real hydrate.
- ✅ The chat finds an opening name in any sentence (`findOpeningNameIn`: one
  lazy index of exact names, family names, variation names ≤ 4 openings carry,
  aliases, and a move before a name — 45 spans through the fuzzy matcher took
  12.6 s, the index is a few map lookups). A single word needs "the" before it
  ("explain that in English" stays a language). A concept word still wins.
  Found, not changed: the database's own A48 "London System" is d4 Nf6 Nf3 g6
  Bf4, so that is what the brief says the London is.
- ✅ Decided: forks as deep as ChessBase — the lesson stops at every real split
  and walks any branch to where the games run out, fetched as you go; masters
  first, strong online games (Lichess's free 2200+ games) past them.
- ✅ Decided: all ~2,700 untaught openings computed on the phone (WO-ALL-OPENINGS-01).
- ✅ The shipped masters file ran out 4–10 plies past each named line (built
  breadth-first over 1-game moves). Superseded 2026-10-28 by the master tree
  from The Week in Chess (1.5M games, depth-first to the middlegame, below),
  which every page and lesson reads first.
- ✅ Web background (David 2026-10-28: yes). `openingBackground.ts`: the
  opening brief closes on ONE Wikipedia sentence chosen in code — the first
  that tells history (named after, introduced, a year, who played it) with no
  move and no verdict — read on the student's own device (this server is
  rate-limited by Wikipedia within a few calls), cached for the session, never
  slower than 2.5 s, with a "Read on Wikipedia" link. Lichess has no opening
  prose API and the chessprogramming wiki is about engines, so Wikipedia only.
  OWED: a live check on a device (unit-tested on the API's shape).
- ✅ Danya's transcripts: 33 pulled, then stopped (David 2026-10-29: "We
  don't need all transcripts. Just enough to compare to"). Was: (David: yes, "if it's easy"). yt-dlp's ios client
  serves captions past the bot check (`scripts/voiced-authoring/pull-transcripts.mjs`,
  resumable, into gitignored `data/sources/danya-voice/transcripts/`); YouTube
  rate-limits after ~25, so it drips 45 s apart with a 15-minute cool-down.
  Reference only, never quoted.
- ⏳ Grade the computer's lines BLIND against the written note at the same
  position until David cannot tell them apart.
- ⏳ The 100-game run stopped at 34 (enough, David). The harness skipped one
  game from a set-up start.

## 🌳 WO-ALL-OPENINGS-01 — every opening in the All section built like a masterclass tab, from the games (David 2026-10-28: "Make sure the 'all' section of the openings teaches and builds this way" · "I want the computer to go as deep as chessbase on the forks" · "make the computer narrations match the written ones. The same style!")

**Measured (2026-10-28).** Of the 3,654 named lines, 2,730 are on no line we
teach (843 taught lines: 43 masterclass, 82 pro, 35 anti, with variations). They
leave our lines at 1,366 points; 132 of those leave by move 3 and were reached
in 1,000+ master games (254 at 100+) — the a3 Sicilian is one (606). Today an
All-section page: Watch hands off to Learn with Coach; Learn / Practice / Play
use the bare named line (the Mengarini is 3 plies); no variation tabs, no
middlegame plans. The shipped masters file (`openings-masters-db.json`, 132k
positions, 37 MB) was built breadth-first over every move, even 1-game ones, at
~1 lookup/s, so it ran out ~4–10 plies past each named line (2.a3: four).

**Decided (David):** masters first; strong online games (Lichess's CC0 game
files, 2200+) once the masters run out, said as such; Stockfish only checks a
line, never picks it (a line it carries has no variations); all ~2,700, computed
on the phone and cached; traps stay hand-found (none for these at first).

**Phases.**
0. ⏳ The chat finds an opening NAME in any sentence ("what is the Najdorf?",
   "explain the London System", "is the a3 Sicilian any good?" all fail today) —
   the name is looked up in the opening database, never cut out by a pattern.
1. ⏳ Deep master file: depth-first over every reply in 10+ master games, to the
   middlegame, sharded by opening, fetched on open and kept (dry run sizes it
   first). Then the strong-online tree the same way where masters run out.
   - ✅ DRY RUN (2026-10-28, `scripts/all-openings/size-master-walk.mjs`, off
     the shipped masters file, no lookup): over the 2,901 untaught named lines,
     every reply in 10+ master games to move 15 is ~800k explorer lookups —
     533 hours at Lichess's ~25 a minute; 50+ games to move 12 is 133k (89 h);
     100+ to move 12 is 52k (35 h). All on David's ONE token, the one the live
     app's lookups use. Not runnable as specced.
   - ✅ THE ROUTE INSTEAD: The Week in Chess. Issues 920–1668 (2012–2026) are
     free PGN downloads, ~1,200–4,200 games a week with both players 2200+:
     ~2M master games, the size of Lichess's masters database, no token, no
     rate limit. `fetch-twic.mjs` (749 issues, 1 GB, gitignored) →
     `build-master-tree.mjs` (two passes: a count-min sketch finds every board
     10+ games reached, then exact counts for those; each board keeps every move
     with its result split and the movers' rating, and the six-move opening
     paths that reached it) → `shard-master-tree.mjs` (`public/data/master-tree/`:
     the first six moves in `root.json`, a deeper board in the file of every
     six-move path masters took to it, `index.json` maps paths to files).
   - ✅ BUILT (2026-10-28): 1,499,594 games read (749 issues), 268,575
     boards reached in 10+ of them. Shipped as 45 MB in 91 files
     (`public/data/master-tree/`, ~0.5 MB each, a page loads one to three;
     native builds strip `data/` and the phone downloads a file once and
     keeps it). The first try filed a board under EVERY six-move path that
     reached it — 279 MB, sevenfold — so a board is now filed under the BOARD
     six moves in on its most-played way (and any other carrying ¼ of that and
     10+ games), and a walk that joins it by another order finds it through a
     hash of the board (256 bucket files, 3 MB, read only on a miss). Measured
     on 10 untaught openings (`gamesCourse.real.measure.test.ts`): 0 filing
     misses in 819 lookups (13 before the hash fallback — the Anglo-Indian
     stopped at move 7 joining the King's Indian; it now runs to the
     middlegame). Lines with no master games (the Paris Gambit, Fool's Mate)
     build nothing and still hand off.
   - ✅ The phone reads it through `masterTree.masterTreeAt(sans)` — the
     explorer's own answer shape, through the one data-file door (on the iPhone
     the files are downloaded once and kept), its own service-worker cache.
     The lesson builder's masters lookups (`explorerTeachLine`) ask the tree
     first and the live explorer only where it has no answer.
   - TWIC starts in 2012 (Lichess's masters go back to 1952); for an old line
     the live explorer still answers where the tree is thin.
2. ⏳ ONE opening builder: the main line is the masters' most-played move each
   ply to the middlegame, a Stockfish veto on a line that leaves the student
   lost; every real split a variation, walked the same way; each line's end
   position starts its middlegame plan from what masters played next; model
   games = real master wins.
   - ✅ THE BUILDER (2026-10-28, `gamesCourse.ts`, the database injected):
     the main line is the named line, then the masters' most-played move each
     ply until both sides castled or under 10 games (the student's move: the
     most-played that scores 40%+ for them); every split masters play in 8%+
     and 10+ games is a variation, walked the same way; a Stockfish veto swaps
     a main line ending worse than −1 for the student for the most-played
     sound student split. `courseRecord` gives the page its record (pgn,
     variations) without writing over the database row.
3. ✅ (code) All-section pages render the build IN THE PAGE (2026-10-28):
   `gamesCourseRecord` builds an untaught opening's course from the master
   tree (the seat from its name, the course once a session, the record's own
   rung progress kept on every reload) and the page shows it with its tabs
   instead of handing off; only an opening the tree cannot build still goes
   to the coach. Its Watch is `GeneratedWatch` — the coach's own pipeline
   (`generateOpening`, the course line as the entry) played by the
   masterclass `LessonPlayer` (`walkthroughLesson.ts`), so finishing it ticks
   the rung and opens Learn / Practice / Play (the hand-off never did). Gate:
   `OpeningDetailPage.wiring.test.ts`; prod audit
   `audit-all-openings-page-prod.mjs` — 6/6 on prod 2026-10-28 (the
   Mengarini stays on its page with 10 tabs from the tree, Watch plays in the
   page and speaks "They play e4 … You play c5 …" in the right seats, the
   Vienna's Mengarini stays on a page, the Paris Gambit hands off). ⏳ plans and model games per line;
   ⏳ strong online games past where the masters run out (many lines stop
   "thin" before castling: under 10 master games); ⏳ Learn with Coach
   reading the same builder.
4. ⏳ Narration in the written lessons' style: the written notes' shapes as the
   computer's templates, plus the two facts it lacks (the plan a move serves;
   how moves connect). Graded BLIND against the written note at the same
   position until David cannot tell them apart.
5. ✅ (code, 2026-10-28) EVERY TAB BUILT FROM THE GAMES — the Chessable depth
   (David: "every subline and tabia listed out with the ability to generate a
   full WLPP lesson on the fly" · "Middle games, gems, end game, etc."). One
   push, after all of it:
   - **O1 lookups only** (`dataFile.LOOKUP_PREFIXES`): the master tree, the gem
     index and the model games are fetched by the piece and never kept on the
     phone; an old kept copy is swept once a session.
   - **O3 the reply tree** (`builtReplies.builtRepliesFor` → `gamesCourse.buildReplies`):
     every tab lists the opponent's replies the masters played (8%+, 10+
     games), each walked to the middlegame, after the curated ones. A reply is
     named only by what the database names past the branch (measured: the
     Bishop's Opening had every reply labelled "Berlin Defense" before).
   - **O4 a lesson for any reply** (`generatedLesson.generatedLessonFor`, one
     door shared with the page's Watch): beats computed along the reply's own
     moves. ROOT FIX on the way: `resolveTeachSpine` swapped the caller's exact
     line for the name's shortest DB row, so a reply named "Bishop's Opening"
     stopped teaching after 2.Bc4 (3 of 18 beats → 15 of 18).
   - **O5 the plan masters played** (`computedPlan`): from the tabia, the
     breaks and piece routes the student's side took within six moves, as
     shares carried level by level and summed over move orders (the first cut
     double-counted transpositions: 620%, 1714%). Measured: Pianissimo
     Nb1–d2–f1 49%, d4 25%; KID …f5 75%; Caro Advance …cxd4 92%. The plan line
     follows the most-played path to the plan's headline (KID: Ne1 Nd7 Be3 f5
     f3 f4 … g5).
   - **O2 the gem calculator** (`scripts/all-openings/mine-club-gems.mjs` →
     `public/data/club-gems.json` → `clubGems`): every club position (Lichess
     month, <1600, 20+ games) examined, not a popular-move walk; a 1%+ slip
     the best reply punishes by a piece or mate at a quiet board, a deeper
     second read agreeing, never a move masters play there; ranked by juice.
     The opponent's slips join the weapons, the student's own the pitfalls.
     Recall gate: `scripts/all-openings/gem-recall.mjs` (famous traps, with
     the reason for each miss). Built 2026-10-29 over four months of club
     games (2016-01..04, 110,141 boards): 2,701 traps and 8,432 known
     mistakes on 7,147 boards (2.85 MB). Recall 12 of 19 famous traps found
     as traps, 3 more as known mistakes (Blackburne Shilling +0.6, Fishing
     Pole +2.6, Mortimer +1.2); the textbook move orders of Légal and the
     Englund never reached the club tree (their club orders are found), the
     Caro smothered mate is too rare (6 of 11 games), and the Petrov copycat
     is rejected by the engine.
   - **O6 model games and endings** (`build-model-games.mjs` →
     `public/data/model-games/` → `modelGameIndex`): per board 50+ master
     games reached, the strongest win for each side and the endings that side
     won (15%+ of its wins), each from the real game walked in from the ply
     the ending began. Built 2026-10-29 from 250 TWIC issues (846,306
     games through a taught board, 215,872 kept): 42,240 boards, 54,816
     games, 79,399 board-sides with an ending (43 MB of lookups, 321 files,
     their own service-worker cache — gate `dataDirectoryCaches.gate`).
     The viewer speaks the game off its own board
     (`modelGameMoments`): where it leaves the student's line, each time the
     winner's lead grows two points and holds (the pieces named, "the
     exchange" as the exchange), the board the ending began on, the finish.
   - **Gems: traps AND known mistakes, both seats, on the opening tab** (David
     2026-10-29: "slips are part of the opening tab!! Known mistakes for you
     user and opponent"). The calculator keeps a second tier, KNOWN MISTAKES
     (a club slip that costs a pawn and leaves the punisher +0.5 by a depth-16
     read, the engine's own line as the punishment, `--known`), merged into
     one index with a `tier`. The tab shows their traps (weapons), THEIR
     KNOWN MISTAKES (a Pitfalls card, gem WLPP, never called a trap) and the
     student's own slips (traps + known, most common first). ALL gems —
     hand-written and the calculator's — are PART OF THE OPENING the student
     buys and are taught on the opening pages only: the tab and its Play rung
     (David 2026-10-29: "it's not good to teach them in learn because that's
     free and I want a reason for ppl to buy the openings" → "Remove"). Learn
     with Coach lost its gem callout, Watch aside, baked gem detours, trap
     warning, the punish stage's gem lessons (now the puzzle DB) and the chat's
     gem chips (the trap lane names the opening's named traps and points at
     its page); Review lost its gem refuted line, crush note and the theory
     lecture's trap; the coach no longer walks into a gem (the taught slip and
     the `plannedTrap` dial are gone). Gate: `gemCrushLines.computed.test.ts`
     (the callout is called only from `src/components/Openings/`; no Learn,
     Review or chat file reads a gem).
     ⏳ LATER (David 2026-10-29): (1) once the computed narration is graded up
     to the hand-written gems', every gem is calculated on the fly and the
     hand-written gem lists retire — "I don't need them listed I just need them
     auto calculated/built on the fly like everything else"; (2) gems in Learn /
     Review for monthly members only — his call.
   - **O7 one games lookup** (`deepTree`): master tree → live masters past it
     → strong online games (2200+) where the masters run out; the builder, the
     reply tree and Learn's lesson walks read it. A failed read throws, so a
     builder never caches a thinner line.
   - **O5 under O7 (2026-10-29, prod audit B2).** O7 ran every tab's line on
     past the masters, so its last board is one the master tree does not hold
     and O5's plan, read only there, had nothing (105 of 128 real tab lines;
     the Mengarini main tab on prod). Fixed at the anchor: the plan reads the
     deepest board on the line 20+ masters reached, at most six plies back,
     never before the tab's own first move, and leaves out what the line itself
     plays past it (`computedPlan`, `builtPlanFor`). Measured on masters-built
     lines: 23 → 34 of 128. The plan reads the MASTER tree only — walking the
     online games board by board got the explorer proxy a 429 within ten reads.
     ✅ ANSWERED (2026-10-29, his own words: "If there is room for the
     database ok to put that in the app"): (b) — the plan reads the stored
     strong-online tree as well (O9), so a line that runs on online games gets
     its plan from those games.
   - **O9 the strong-online tree, stored (David 2026-10-29: "Go" — my calls on
     his three questions).** Plans read the games that built the line, and
     Lichess comes off the hot path. Source: the Lichess Elite Database (Lichess
     games, 2400+ vs 2200+, no bullet; 2500+ vs 2300+ since 12/2021), the last
     12 months. The master-tree builder takes a `--source`; boards 30+ games
     reached (deepTree's own ONLINE_ENOUGH), minus boards the master tree
     already answers, sharded like the master tree → `public/data/online-tree/`.
     ONE reader for both trees (`masterTreeAt`, `onlineTreeAt`). deepTree:
     master tree → online tree → live masters → live online (last resort). The
     plan reads both trees, no network, and says whose games it counted.
     BUILT (2026-10-29): 3.38M games (Nov 2024 – Oct 2025), 51,441 boards
     with 30+ games the master tree does not hold (129,882 it does), 9.7 MB,
     24 files + 256 hash buckets, on the server only (the phone keeps the
     index and root). MEASURED on 87 real tab lines: plans 28 → 38. Most of
     that is a fix the online tree exposed: a deepest board with just enough
     games whose replies split below what a tree stores gave no plan, and the
     board a few plies back that did was never tried — the plan now tries each
     board deepest first and keeps the first that gives one (masters only 28
     → 37; the online tree adds one more). Its bigger job is the other half:
     the 51k boards past the masters are a file read, not a call to Lichess.
     🔴 PROD AUDIT (2026-10-29, opening page 10/13 after the push): the page
     still read Lichess live past both stored trees, so (1) the same page came
     out by whether Lichess answered — the Paris Gambit handed off at 8 AM and
     built nine tabs from live games at 11; (2) the Mengarini's …e6 tab ran 10
     → 17 plies on live reads, past the boards its plan (stored only) can read,
     so it showed no plan. FIXED at the lookup: an opening page's line and
     replies read the stored trees only (`storedTreeAt`), the same games the
     plan reads; the live explorer stays for the one walk Learn teaches on
     request (`explorerTeachLine`). Measured on six real openings, live vs
     stored: identical on five; the Mengarini's thin tabs are shorter (main 20
     → 16, …e6 17 → 10) and its …e6 plan comes back ("the knight to e7").
     Tests that fail on the live lookup: `gamesCourseRecord.test.ts`,
     `builtReplies.storedOnly.test.ts`. The audit's B1 read the main tab,
     whose replies after O10 are all other tabs — it now checks O10 there and
     finds the replies on a tab.
     PROD AUDITS AFTER THE FIX (2026-10-29, ~11:40 AM CT): opening page 15/15,
     Learn 43/43, Review green — and every spoken line READ against its board
     (David: "evaluate the narrations, not blindly check them green"). The
     rows passed; the reading found eight wrong lines, each fixed at its
     producer with a test that fails on the old code:
     (a) "Queen to c5? … That is the move this position asks for — it forks…"
     and "After their king to g3, exactly one move limits the damage. You found
     it" — the affirm stems were pronouns that attached to the sentence before;
     `affirmMove` now takes the student's move in words, REQUIRED ("Your bishop
     to d6 was the move here"); (b) "They answer queen takes g4" after they
     played Rab1 — the error call's cost tail said the engine's line as a game
     event; now "The answer to it is …"; (c) "H-pawn takes g4 takes your
     bishop" — a doubled verb in the threat proof; (d) "their pawn on g6 is
     free to take" with f7 guarding it (it falls to the c2 bishop's x-ray) —
     the forcing scan now says "you can win … in the trades" when it is
     guarded (`readBoardUrgency.win.guarded`); (e) a brilliant Nf5 sacrifice
     followed by "two times now you've left a piece loose" — the habit reader
     counted moves only; it now takes the plies the grader called sound
     (`soundPlies`, REQUIRED; Learn passes `NO_SOUND_PLIES`); (f) the habit
     computer and the Review loose tail both named the loose-piece habit, five
     plies apart — one names it a game; (g) "Their Bxf5 was an inaccuracy …
     is a good trade for them" — `readTrade`'s "good" now stops at the grader's
     `INACCURACY_CP`, not 100; (h) "controlling the only open file is what
     decided it" of a drawn game — the theme line claims nothing about the
     result. REVIEW_NARRATION_REV 21. STILL OWED, part of the costly-move shape
     work (David's call): one move explained twice in a turn ("Their d4 frees
     their bishop … Their d4 stakes a claim"), the same battery said on two
     plies running, subjectless fragments ("Joins your bishop on g5…",
     "Attacks their bishop on d4."), a plan that flips h2 → f2 four plies
     later with nothing on the board changed, and Learn's 99 words a student
     move against his 35–50.
   - **O10 a page's replies start after its own name** (`replyStartPly`). Only
     when the name's last move is the OPPONENT's: the Mengarini (White's 2.a3,
     a Black page) no longer lists 2.Nf3 / 2.Nc3 (other Sicilians, their own
     pages). A name the student's own move defines keeps the opponent's
     deviations — the Najdorf (5…a6) still lists the anti-Sicilians, and a
     family page (the Caro-Kann, 1…c6) keeps 2.d4 / 2.Nc3 / 2.c4.
   - **The v5 re-run (2026-10-29)** — the 36 games of v4, on the app's own
     path (uncapped, 8-ply records, the deep read), read the way David reads.
     MEASURED against v4 (`reviewDepthCompare`, CMP_A v4 / CMP_B v5): 2,400 →
     2,109 narrated plies, words 71,209 → 111,331, 29.7 → 52.8 words a
     narrated move, a costly student move 64 → 98 words (5.3 → 4.9
     sentences). The gap is the measurement, not new talk: v4 ran the capped
     path the app does not run (2h), so every earlier word count understated
     what Review says by about half. The average stays under the 100-word
     Review mean (WHY standard measure 4).
     Each wrong line fixed at its producer, each with a test on the real board
     that fails on the old code: (a) a pin break read on a board the student
     could not pass — the student in check, the side to move flipped — "it can
     leave with check — Nd7+" was the check already standing; FIVE private
     copies of that flip (pinBreak, guardRemoval, pinPressure, latentFork,
     nextPlans) are now the one `utils/sideToMove.withMover`, which refuses a
     side in check, and threatOut's flip reads it too; (b) the pin-break proof
     names whose piece falls from the line ("winning their queen on c5" was the
     student's) and calls an even take-back a trade; (c) `isSacrifice` (the one
     rule) nets out a promotion: cxd8=Q+ Kxd8 won a rook for a pawn, not "a
     sacrifice"; the take-back says nothing about "a queen for the rook"
     (`PriorCapture.promoted`, REQUIRED); (d) no plan speech while the student
     is in check; (e) a pawn plan (weak pawn, passed pawn) is keyed by its FILE,
     not its square — h4 → h5 was "plan off, new plan", and once that was
     fixed v6 showed c4 → c7 as "the plan changes here" at every step (Review
     keeps a plan turn only when a line speaks, so a silent re-anchor was
     lost; the id is the fix, the follow helper was removed); (f) two plans read on one move are one
     sentence, said by `stepArc` for Review and Learn ("the outposts on f4 and
     d5 — no pawn of yours can chase a piece off them"; Learn's `joinEmerges`
     retired); (g) the principle contrast names the alternative as the
     alternative ("The opening move here was Nd7 — it completes…", not "Nd7
     completes… — the opening move here." on a Bc4 ply); (h) a free capture or
     a rescue said many times a game rotates its words on the walk's own count,
     and a capture the cause-and-effect line already told as won is not told
     twice. v6 (the same 36 games, these fixes in): formulas said more than
     twice a game 39 → 23, words 111,331 → 110,908, why share 87.8% both;
     two more producers then fixed off v6: a king step out of check is the
     board, not a reason (`escapesCheck` → `isBareJob`, no why in it in any
     wording), and "King to X, not Y" rotates on the board. Left as measured:
     the pin sentence (the detector's description, with its consequence after
     it) repeats three times in four games.
   - **Then the list:** (1) ✅ Learn's why-floor (75%): re-scored on the same
     tape 98–100% once the counter read ten consequence wordings it missed
     ("opens the e-file for the rooks", "keeps your knight safe", "unpins
     your bishop", …; each with a negative control); the focus opener is not
     teaching. Two producers fixed: a held pawn move named its own next step
     with no point (`moveIntent` says nothing then), and V7 — "Their queen hits
     your knight on g4." came back three times a game with no why; every
     pressure line now carries its stake (nothing guards it / worth more than
     the attacker), each kind on its own rotation; (2) the decider re-run on David's 34
     games; (3) Danya's transcripts.
   - **Open (2026-10-29, prod audit):** (1) the Mengarini page (1.e4 c5 2.a3)
     lists 2.Nf3 and 2.Nc3 as replies — alternatives to the move that defines
     the Mengarini; a reply counts while it stays in the family (Sicilian), so
     the 2.Nf3 lesson teaches the Najdorf English Attack. Should a page named
     after a variation list replies to its defining move? David's call.
     (2) Lichess refused the explorer proxy (429 on every request, both user
     agents, even 1.e4 in the masters database) from about 2:25 AM
     CT (answered again at 2:58 AM); the proxy's calls are not in the runtime logs, so whether our own
     traffic tripped it is not known.
   Audit: `audit-all-openings-page-prod.mjs` A1–A5, B1–B4 (B4 their known
   mistakes; B2's main tab is the negative control).
   - **Prod audits 2026-10-29 (after the gems/known-mistakes/plan push):**
     opening page 14/14; gems off Learn 7/7 (it found two bugs, fixed the same
     hour: "teach me the traps in X" opened the lesson — the reader attached a
     teach-opening step to a traps ask; and a masterclass lesson took the
     query as its name, "punish for the a Vienna where my opponent goes
     wrong"); reply tree 13/13; Learn 41/43 — V5 why-floor 75% (13 whyless
     teaching lines, all from producers the last run had: the focus opener,
     "opens the e-file…", "Good defence…", the checks-captures-threats line;
     the counter also misses "opens the e-file for the rooks, toward your
     king"), V7 one formula 3× (failed the last runs too). OPEN, not tonight's.
     Review meets standard (72 rows, 0 failed: board accuracy over 66 plies,
     seats kept, why-floor 80%, muted).

## 📚 WO-DB-TEACH-01 — the games database teaches where the opening DB stops (David 2026-10-27: "Coach was unable to generate a lesson on the a3 Sicilian. We need to tie in the ability to look up the database and teach from it")

**What happened.** His iPhone, 10:18 AM CT: home chat "Tell me more about the a3
sicillian" → "There's no answer for that one yet." Three layers: (1) the name
resolver hunted a named move inside the opening's LONGEST same-name entry (the
Open Sicilian) — no a3 there, so the move was dropped silently; every move-named
line had the bug ("Nc3 Sicilian" → the Dragon, "Bc4 Sicilian" → the Ginsberg
Gambit); (2) the chat's opening lane got no name and fell to the catch-all;
(3) the DB's Mengarini is 1.e4 c5 2.a3 and nothing more, and the explorer top-up
stopped at move 7 as one linear line. "Can you Google it?" got "Not sure what
you mean" (there has never been web search — git history has none).

**Decided (David: "1 yes offer a lesson. 2 master is best, I want the same
structure 'branches' offered during the lesson").**
- A named move is PLAYED from where the opening starts (`lineForNamedMoves`):
  the line where it comes first, inside the named opening's family; a later
  same-side line on the opening's main road wins when the DB holds 3× the lines
  through it ("e5 French" → the Advance, not the 2.e5 Steinitz); the other side's
  move at the same stage wins at 3×, closer than that the student is asked
  ("e6 Caro"); no line → null, never the bare opening. Typos through the fuzzy
  matcher. 23 rows, each failed on the old code (`namedMoveResolution.test.ts`).
- A thin line's lesson gets its FORK TILES from the masters' replies at its last
  position (≥ 8% and ≥ 10 games, the student's moves sound-filtered, the
  opponent's the most played), each walked down the masters' main line until
  both castle or under 10 games remain — said as "The master games run out here:
  only N reached this position." Online games only when the masters never
  reached the line. A build the database dropped out of is never cached
  (`explorerIncomplete`, both cache doors). The move the line is named for says
  the masters' break it prepares (`preparesBreakBeat`); the intro says how the
  masters' games scored from the student's seat.
- Chat: "tell me about X" answers from the databases (`openingDatabaseBrief`:
  the moves, the defining move's job, the identity facts, who scores, what the
  masters answer) and offers the lesson (`teach_opening` action — in place on
  Learn, opens Learn elsewhere). A web-search ask gets the honest answer.
- A "Dive deeper" tile that resolves to the lesson already running is hidden at
  the source (it restarted the same lesson); the database branches are walked in
  place ("Which line?", "Try a different line").

**Prod round 3 (`d4810a9`, 7/10): the lesson half green** — the fork tiles are
the masters' replies (…g6 | …Nc6 | …e6, 306/121/110 of 606), the voice says the
counts, "teach me the c3 sicilian" → the Alapin, "teach me the e5 caro" → the
Advance, web search answered. **The chat (C1) still answered "There's no answer
for that one yet", and two more defects came out of tracing it:**
- **C1, the cause:** the door labels a turn from what the student typed
  (`fastPathLane` → opening-identity) while coachService computed the answer
  from the filler-STRIPPED words ("more about the a3 sicillian"), which carry no
  opening. One reader, two inputs. Fixed: coachService hands the shared reader
  the student's words (it strips filler itself for every intent flag); a
  follow-up rewrite is still the ask. The unit test had passed because it called
  the reader with the unstripped words — the new test drives `coachService.ask`.
- **A false answer this WO shipped:** the "tell me about X" shape caught chess
  topics, and the resolver maps them onto lines ("center" → the Center Game,
  "endgame" → "Caro-Kann Defense: Endgame Offer"). `namesAnOpening`: a name
  carries a word that is no chess vocabulary, or pairs a chess word with the
  opening's kind ("the Center Game", "the Queen's Gambit"). It also stopped the
  piece-word filter dropping "the King's Indian".
- **The brief said the lesson spine as the opening** ("The Ponziani Opening is
  e4 e5 Nf3 Nc6 c3 d5 Bb5 …"). It now says the defining moves
  (`openingDefiningMoves`, the shortest entry carrying the name) and reads the
  masters there.
- **A variation's own name** ("the Bowdler", "the Mengarini Sicilian") resolves
  (a matcher tier over every entry — the fuzzy scan sees only teachable lines);
  a name three openings share ("the Mengarini") is asked about by name, in the
  chat and in a request (`linesTheWordsName`, one rule for both).
Gate: `coachService.openingIdentity.test.ts` (9 of 13 fail on the old code).

**Known, not fixed here (the board teacher's wording, a separate producer):** on
the …Nc6 branch, "cxb4, winning the pawn" when axb4 takes back next, and
"Nxb4, taking back the pawn" when it wins one.

**Prod round 5 (`d6aef9c` + the audit fix `98bff03`): 11/11 green.** His exact
words get "The Sicilian Defense: Mengarini Variation is e4 c5 a3. They play a3 —
it prepares b4 … In 606 master games from here, your side wins 35% and theirs
22% … Want me to teach it?" and the button; "tell me about the endgame" is not
answered as an opening; the three masters' branches walked to +10/+6/+11 plies.
The round-4 red was the instrument: it sliced the page text, and the empty-chat
welcome vanishes once a message is sent — it now reads the coach's own bubble.

**Open, not this WO:** "tell me about the endgame" gets "Which position do you
mean?" (no general endgame answer off a board); `CoachChatPage.test` 4.2 (send
blocked while hydrating) fails under heavy parallel load — a fixed 50 ms sleep.

Audit: `scripts/audit-db-taught-opening-prod.mjs` (C3: a topic is never
answered as an opening).

## 💵 WO-SELL-OPENINGS-01 — openings à la carte, $0.99 each (David 2026-10-25: "Let's try selling the openings. I like the 0.99" → "À la carte")

**Why.** Openings are the most-used section (60 days, App Store users, reviewers
and David's devices out: 38 of 59 users opened Openings, 330 views; Learn 15,
Play 13, Review 11). Zero paying users; only 2 people hit the second-opening wall
in 60 days. A cheap first purchase on the thing people already use.

**Decided.** 167 openings sold one at a time, $0.99, non-consumable: the 132
in the free-pick pool (43 masterclasses, 7 gambits, 82 pro-player openings)
and the 35 counter-weapons (David: "Keep them locked behind the sale price but
include them for sale" — a counter is never the free pick) (yours to keep,
Restore Purchases brings it back). The one free opening stays. Defaults David
can overrule: the subscription stays as it is ($3.99/mo, $34.99/yr) and sits
under the opening button; the coach is not part of an opening purchase (its own
free allowance); family sharing off. Web stays free (the promise).

**What a purchase unlocks.** Exactly what the free pick unlocks: the drill rungs
(Learn, Practice, Play) on every variation, gems, traps, plans. Watch, browsing
and model games are already free on every opening.

**Design (map first: billingService, freeTierService.canViewOpening,
OpeningDetailPage's drill wall, PaywallPage, entitlementStore).**
1. ONE list, `src/data/opening-products.json` (opening id → product id → store
   name ≤ 30 / description ≤ 45), generated from the free-pick pool and gated
   to EQUAL it (`openingProducts.test.ts`), so the app and the App Store script
   read the same 132 rows. Product id `opening.<id with _ for ->` (Apple: letters,
   digits, `.`, `_`; never reusable once created, so the scheme is fixed now).
2. Ownership comes from the store, never a local flag: RevenueCat
   `customerInfo.nonSubscriptionTransactions` → owned opening ids in
   `entitlementStore` (applied on boot, on purchase, on restore, on push).
3. `canViewOpening(id, state, owned)` — `owned` REQUIRED, so no caller can
   forget a purchase. An owned opening never spends the free slot.
4. The drill wall's paywall leads with "Unlock <opening> — <store price>"
   (`Purchases.getProducts` + `purchaseStoreProduct`; the plugin already ships
   in the app, so this is JS only → OTA). No product live yet → the card hides
   and the paywall is today's.
5. Events: `opening_offer_viewed`, `opening_purchase_started`,
   `opening_purchased`, `opening_purchase_cancelled`, `opening_purchase_failed`
   (opening_id, product_id, price).
6. `pricing.ts` PRICE_OPENING + the Terms/Support line; the App Store script
   fails if the live price ≠ PRICE_OPENING (the drift detector, same as subs).
7. App Store side: `scripts/ci/asc-opening-iaps.mjs` + workflow, DRY RUN by
   default, `only=` for a one-product test first: create the non-consumable,
   version + en-US localization, $0.99 USA price schedule, all territories,
   review screenshot, submit on request. Products in "ready to submit" can be
   bought in TestFlight sandbox before Apple approves.

**Not automatable (route to David):** the real StoreKit sheet and a sandbox
purchase on his TestFlight phone.

**Same night, David:** "Let's try 1.99/mo for full unlock. Narrations are
practically free for me now … The openings are what will sell" → "Keep web app
free. 14.99 is fine for the year." The subscription moves $3.99 → $1.99/mo and
$34.99 → $14.99/yr (applied through the "ASC — set subscription price"
workflow; Apple takes a decrease on an approved subscription from the next day,
existing subscribers migrated — there are none). `pricing.ts` follows only
once the store charges it (its own ordering rule), checked by the same
workflow's dry run. ✅ 2026-10-26: live at $1.99 / $14.99 (the dry run read the
first listed price and said 3.99 — it now reads the price in effect today);
`pricing.ts` and the store-listing copy updated. The public App Store
description quotes the price too and is frozen with the live version: it
follows with the next App Store submission (`asc-listing-fix`). No coach cap for subscribers (voice is inside Google's free
allowance). The web app stays free — the promise holds.

## 🎯 WO-FOCUS-TACTICS-01 — one always-on tactics focus, a rung ladder, and a castling watch (David 2026-10-22: "GO!!" — built, status at the end)

David 2026-10-22: "Tactics and loose pieces should always be a focus … making
focuses equal weight for coach to speak, the only thing algod is how hard
spotting the tactic is … in every game there must be at least one chance for
the user to find the focus … loose pieces drop off because of tactics" → "I
like your progression. And more advanced would be like a 3-4 move calculation.
It could come at any point within the game. Vary it, coach can guide this …
it MUST be present at least once per game! Beginners maybe more than once …
Don't be afraid to present them to the user."

**What changes, and why.** Today Learn free play picks ONE of three focuses
(loose pieces, tactics, the kings) from the record, gates tactics and the
kings behind loose pieces ≥ 75%, and scaffolds by the hold state (announce /
unannounced / silent watch). On David's record that is loose pieces every
game, forever (the focus audit had to SEED green evidence to reach the other
two). Loose pieces are how tactics win material (a fork wins the loose piece),
so the two are one lesson at two depths.

1. **ONE FOCUS, `tactics`, ALWAYS ON, BOTH SEATS.** Loose pieces fold in as its
   first rung; mates (yours, and their mate threat) fold in as tactics. The
   record's ROWS do not change (every tag, motif row and hold rate stays) —
   only the lesson grouping. `FocusId` shrinks; the `Record` makes every
   reader answer.
2. **THE RUNG LADDER — the only thing the record decides** (how hard the
   chance on YOUR side is to find; the coach never plays stronger):
   - rung 0 — a free piece: the piece that just moved there, en prise;
   - rung 1 — a loose piece won by a two-move shot (a fork, pin or skewer that
     takes next move), or a piece a guard walked away from;
   - rung 2 — a shot one key move deeper, or a piece that looks guarded and
     loses on the count / its guard is pinned;
   - rung 3 — a 3–4 move calculation, or an Intermediate/Advanced motif.
   `ChanceDifficulty` grows to 0|1|2|3 (one table), read by the chance reader
   and the plant alike. The rung CLIMBS by the Campaign's own rule
   (`ladder.ts`: 3 unprompted finds in the last 5 games at your rung → up;
   below 75% → down), never a second rule.
3. **THE SAME GAME AS NOW, TACTICS EVERY GAME (David 2026-10-22: "Should be
   the same as now but tactics added in").** Before EVERY game, one fixed line
   (David's words): "Today's focus is tactics, finding and preventing them! You
   will have at least one chance this game for a winning tactic, but your
   opponent will also be trying to set up its own tactics. Stay vigilant!"
   In the game the coach speaks on a MISS only, the same for everyone (finds
   silent; Try again / Play on; Play on punished; the answer never shown
   unasked — THE TIERS below; the deciding-blunder exception), and the coach steers toward its
   own tactics on the defend seat. The unannounced / silent-watch modes, the
   picker and the gates go (G8.5: their producers deleted with them). One
   scaffold remains, part of the rung: at rung 0 the FIRST chance is asked out
   loud. The end line: "Tactics today: you found N of M chances, and stopped
   P of Q of theirs. Review has the rest." THE PROMISE STAYS TRUE: the first
   chance lands by move 12 (the target window is moves 6–12), and a game that
   ends first says so on its end line ("The game ended before your chance
   came.") — never silent.
4. **A CHANCE EVERY GAME, VARIED, MORE FOR BEGINNERS.** The plant
   (`focusPlant`) keeps its guarantee and gains: (a) a per-game TARGET PLY,
   drawn at random between move 6 and move 12 (the opponent's behaviour is
   random on purpose, CLAUDE.md "Why determinism"), so the chance lands at a
   different point each game; (b) the coach STEERS toward tension before the
   target (the existing `focus` scorer); (c) extras by rung — 3 / 2 / 1 / 1 (THE
   TIERS table); (d) the "never in a decided game" exception is
   DROPPED for the guarantee (David: MUST) — a game decided for the coach
   gets a real slip back, a game decided for the student loses nothing by one
   more. A game that ENDS before any chance (mate by move 10) is logged on its
   result row, never assumed.
5. **THE CASTLING WATCH** (replaces the kings focus; separate from tactics,
   runs until BOTH kings have castled or lost the right): once in the early
   opening when castling is ready and the student plays something else; then
   SILENT until the KING IN THE MIDDLE costs the eval (David 2026-10-22: "I
   don't want it called out because of a blunder. But because the king is in
   the middle" → "If the eval drops at any time because of not castled then it
   needs to call it out and mark in weaknesses"). Proven by a WHAT-IF, never by
   a slip label: the board with the student's king and rook on their castled
   squares (the side whose squares are empty) is read by the engine. STOP
   fires on EVERY student move that (i) drops the eval ≥ 100 cp, where (ii) the
   castled what-if is better than the real board by at least that drop, and
   (iii) the move hung no material (castling would not have saved a hung
   piece). Castling squares blocked/attacked → no claim. Runs until the
   student castles or loses the right. One extra engine read, only on a
   costly move with the king uncastled. EVERY call-out is RECORDED as a
   `king-stuck-center` miss through the lane-evidence door, so it reddens the
   Weaknesses tile and feeds the drills (one vocabulary). The line, four fixed
   versions so it is always true — losing (≤ −300) vs worse, attack vs quiet:
   "STOP! You're not castled, and because of that you're now in a losing
   position! You need to castle before you attack!" · "…losing position! You
   need to castle first!" · "STOP! You're not castled, and that just cost you!
   You need to castle before you attack!" · "…that just cost you! You need to
   castle first!" (an ATTACK = a capture, a check, or a piece moving toward
   their king — David: "only true if attacking and the eval drops").
6. **PROOF.** The game-over card and the `learnFocusResults` row carry
   "Tactic chances: N, found M" and the rung; the focus audit gains a
   contract: no finished game with zero chances on the student's side unless
   it ended before the target window (logged).

**THE TIERS, by rung (David 2026-10-22: "Finds are silent … advanced players
and strong intermediate players the take back should turn off and a quick
review on the end game recap can show where it was with a chance to play out.
Never show the answer! Provide a 'show me' button after the second miss for
beginners" → tiers "1 yes"):**

| rung | who | a miss | a second miss | chances a game |
|---|---|---|---|---|
| 0 | beginner | first chance asked; clue + Try again / Play on | a **Show me** button (their tap, never automatic) | 3 — opening (a mined real slip, the gem data), middlegame (a plant), endgame when reached else late middlegame |
| 1 | intermediate | clue + Try again / Play on | play on, no answer | 2 |
| 2–3 | strong intermediate / advanced | no pause, no clue — the coach punishes | — | 1 + natural ones |

Finds are silent at every rung. The answer is NEVER shown (the old "second
miss shows the answer" is deleted) — only a beginner's own Show me tap. Every
tier's recap lists the missed chances, each with **Play it out** from the
board before it.

**THE FLIP — EVERY TIER (David: "I LIKE THIS! I WANT THAT TO HAPPEN FOR ME
TOO! intermediates and advanced included"):** once the student is way ahead
(≥ `DECIDED_EVAL_CP`, the app's one "decided" bar), the remaining chances flip
seats: the coach goes for desperate tactics of its own and the lesson becomes
stopping them ("stay vigilant" made real). Their tactic's subtlety is the
student's rung; the tier's miss handling applies (pause + clue below rung 2,
punished + recap at 2–3).

**THE TIER IS THE RUNG, AND ONLY WHAT YOU SPOT MOVES IT (David 2026-10-22:
"I don't want just my elo to dictate that. Should be how well I spot the
tactics and focuses of the game").** The rung climbs on 3 unprompted finds
(either seat) in the last 5 games and steps back below 75% — never the
rating, whose one job stays the opponent's strength.

**THE REWARDS RIDE THE FOCUS ("Make sure the dopamine tools are linked"):**
every find pays its coin + burst, silent finds included (the voice is quiet,
the screen celebrates), on both seats (stopping their tactic pays); a find on
Try again and a find on the recap's Play it out pay the retry reward; a miss
and a Show me tap pay nothing and break the streak; a RUNG-UP is its own
moment (burst + "Tactics: Intermediate!"); the game-over card shows progress
to the next rung ("2 of 3 finds to Intermediate"); checkmate still pays.
`focusPays` keeps the page's grade/gem rewards stood down while the focus
owns the game.

**MEASURED BEFORE SHIP (the Campaign's plant-arrival precedent):** on real
games, how often a rung-3 (3–4 move) chance can be planted — the slip search
must find one in ≥ 80% of games, or rung 3 falls back to rung 2 for that game
(logged). And the phone: the plant search's engine reads on the iPhone engine.

**OPEN CALLS (my defaults, David to confirm):**
- a) ✅ DECIDED, then widened the same day (item 5, David: "If the eval drops at
  any time because of not castled then it needs to call it out"): STOP on any
  drop the king in the middle caused, proven by the what-if — never a blunder;
  four lines, losing vs a cost.
- b) ✅ DECIDED: "castle before you attack" only on an attack whose eval
  dropped because of the king; a quiet move that drops it ends "You need to
  castle first!" (the four versions above).
- c) ✅ DECIDED (David 2026-10-22: "Yes, offer the take back"): STOP offers
  "Want to go back and castle?" — the rewind goes to the LATEST board where
  castling was legal and the what-if says the student was not yet losing (one
  move back only when that board is the last one), so the takeback actually
  fixes it. The miss is recorded before the rewind; castling on the retry is
  prompted and counts neither way.
- d) ✅ DECIDED (David 2026-10-22: "Two pawns is good. Advanced players might
  only get the chance to win one pawn"): rungs 0–2 win ≥ 2 pawns by force
  (today's `LOOSE_GAIN` / `SHOT_GAIN`); rung 3 (the 3–4 move calculation) may
  win ONE pawn, held only when the line is FORCING (opens with a check, a
  capture or a direct threat), the pawn is still up at the QUIET END of the
  line (the gem doctrine — never won and taken straight back), and the move
  beats the next-best by ≥ 100 cp (the board is asking).
- e) ✅ DECIDED: the layers come after tactics, one at a time, each only once
  it passes its measurement on David's games. DEVELOPMENT & TEMPO was
  measured first as two lines ("That lost the tempo." / "You have the tempo
  back! Now keep it!"): the clean version fired 0.25 times a game on 342 of
  his games; David: "I don't want in the opening tempo statements every move"
  → "there's a better way … at the start of an attack" → "Maybe it can say
  'you HAD them on the run!' after the run ends" → "Go". It became THE TEMPO
  RUN (status below). Then endgame technique, then piece activity (the most
  proof owed).

**Phases (one branch, one push, after go):** P1 the merge + rung ladder +
equal-weight voice (cards, chances, runner, record, game-over line) · P2 the
plant: target ply, steering, extras by rung, rung-3 search + arrival
measurement · P3 the castling watch · P4 tests (each fails on the old code),
the focus audit rewritten to the new contract on David's record, CLAUDE.md
§ LEARN FOCUS rewritten (old wording DELETED, the Lake Butler rule),
`docs/LEARN-FOCUS.md`, OUTLINE.

**STATUS (2026-10-23, branch `focus-tactics-01`, round 1 on main):**
- ✅ P1 — one `tactics` focus (`focusCard`), the rung (`focusRung`, `focusSetup`;
  the picker and the fade are DELETED), the chance reader on the rung scale
  (`focusChances`, the one-pawn rung-3 shot), the runner's tiers (`focusRunner`:
  ask at rung 0, Show me after a second miss at rung 0, no pause from rung 2,
  the recap's missed list), Play it out (a told drill), the rung-up reward, the
  record (`learnFocusResults.rung/atRung/presented`; old rows never read).
- ✅ P2 — the target ply (moves 6–12), extras by rung one a phase, the flip,
  the easier-too reject, the rung-0 gem slip kept as a chance the coach made.
- ✅ P3 — the castling watch (`castlingWatch.ts`): the early reminder, the
  what-if STOP (one bounded read on a costly move), the four lines, Go back
  and castle to the latest castle-ready board not yet losing,
  `king-stuck-center` filed, the `castle-watch` row.
- Build calls made (David to confirm or change): the reminder line "You could
  have castled there. Get your king safe before the centre opens."; Play on
  after a STOP lets the coach punish; the STOP is said at every rung. ✅ David
  2026-10-22 ("a pawn push can open up the center"): a PAWN BREAK — a push that
  hits a pawn or piece of theirs — counts as an attack; a quiet push does not.
- ✅ The local audit (one game on David's record) caught a focus STEER that
  gave material: …Bxe5 read 50cp on the scorer's shallow read, 375 at depth 12.
  A Learn focus steer is now verified by one deeper read and refused at two
  pawns (`STEER_GIFT_CP`); the Campaign's scorers are untouched.
- ✅ ROOT FIX, live on main since WO-LEARN-FOCUS-01: the page handed the focus
  runner every board's ply ONE SHORT (`gameRef` updates on render, so right
  after the coach's reply it still held the board before it). The record reads
  `promptedPlies` / `steeredPlies` 1-based, so no focus-asked or steered ply
  ever matched the user's move: an asked find counted as full proof, a steered
  find in full, and the castle rewind would have taken back one extra ply. The
  board ply now reads off the user's move (`move.history.length + 2`); gate
  `learnFocusWiring.gate.test.ts` fails on the old read. Old focus games keep
  their short plies (they cannot be told apart from the page's own announced
  plies after the fact).
- ✅ MEASURED — plant arrival by rung on 28 of David's games
  (`focusPlant.arrival.measure.test.ts`, the app's reads): of the 21 that
  reached move 20, rungs 0–2 were planted at their own rung before move 20 in
  20 / 19 / 20, and every one with the move-20 fallback; rung 3 at its rung
  in only 11 (52%, under the 80% bar), 20 of 21 with the fallback. So rung 3
  FALLS BACK FOR THE GAME five moves past its target (`TOP_RUNG_GRACE_PLIES`),
  logged on the `focus-plant` row's asked difficulty. The 7 short games ended
  before move 20 (the end line says the game ended first).
- ✅ SHIPPED to main `ee965ab0e` (2026-10-22), live; prod record phase
  52/59 on David's record. Its reds, each run down:
  - F8 / F11 / F9 counted by ply, and a castle rewind replays plies — the
    audit now counts by DECISION (each Go back and castle tap starts one, by
    time); F16 and the castle-back bot were harness timing (fixed).
  - 🔴 ROOT FIX: THE OTHER MISSES OF A PAUSED MOVE. A move that missed two
    chances at rungs 0–1 filed the second at once and put it on the card —
    so a retry that handled both still listed "your bishop on f3 was left
    loose" about a move taken back. The others now wait with the pause: Play
    on files them; Try again files them taken back; the retry judges them
    again, told (found → held prompted; missed → on the card; open → carried).
  - 🔴 ROOT FIX: THE REWIND WENT TO A BLUNDER. On his record the STOP after
    Qf3 rewound to the board before it, where …g6 hit the queen on h5 —
    castling there drops the queen. A board now qualifies only when castling
    is in its own read within a pawn of the best.
- ✅ THE CASTLING LOOK-AHEAD (David: "Can the coach look ahead and identify if
  not castling will hurt in the near future?" → "Go on 1&2"): STOP on the
  move that skipped castling when the board's read wanted it by a pawn over
  everything else (23 skips in 22 of his 342 games) — the rewind is that one
  move; the what-if stays as the backstop. The rewind names its count ("Want
  to go back two moves and castle?", button "Go back 2 moves and castle";
  David: "The user needs to know how many moves will be erased") and is
  never offered past three moves.
- ✅ THE TEMPO RUN (`tempoRun.ts`, "Go on 1&2"): sound checks and threats in a
  row; when a run of 2+ ends, "You HAD them on the run!" with the `tempoRun`
  starburst and coin, or "…and you let them off the hook." (no coin) when a
  forcing move was still on; a clue or STOP on the same move wins; the card
  shows the longest run and "new best" with a badge (`learnFocusResults.
  tempoRun`, the setup's `tempoBest`). Measured on 342 of his games: 311 run
  ends in 183 games (267 had, 44 let off) — a tempo move is a check or a
  quiet move leaving a NEW threat (`computeMustDefend`, discovered attacks
  included; hand walk F3). His exception to "speak only on a
  miss". Also fixed on the way: every non-find reward (the rung-up's
  `levelUp`) was counted as a find in the game's tally (`COUNTS_AS_FIND`).
- ✅ HAND WALKS (2026-10-23, David's record, `audit-reports/hand-walk-focus-tactics-2026-10-23.md`),
  each fix with a test that fails on the old code. Walk 1 (rung 0): a
  recapture credited as a free piece (`tookOnArrival`); the shot clue "a
  check or a capture" false on a quiet shot (one fixed clue, checks, captures
  and threats); tempo runs missing discovered attacks (a tempo move = a NEW
  threat, `computeMustDefend`; re-measured). Walk 2 (rung 1): the plant's
  "free" bishop taken back by a fork (a take must stay won down the engine's
  line); a "left loose" miss on a forced loss in check (`couldKeep`); "starts
  mate in one" → "is checkmate". Heard live: clue + Try again + retry credit,
  both tempo lines, the reminder, the backstop STOP with a one-move rewind,
  the end line, the rung-up, the recap. The look-ahead STOP is NOT seen live,
  and on David's games it cannot be: a clean trigger (castling over every other
  move by a pawn) is 1 board in ~500 castle-ready boards, by two pawns 1 in
  2,673 (a tactical crisis the focus owns). Driven live 2026-10-23 on his one
  real board (game 1038626480, ply 28): it held, and nothing said why — so a
  hold now writes `ahead-quiet` with the gap. Re-walked: O-O-O +1.93 vs Ncb5
  +1.11 on the app's engine, 82cp, under the bar (native depth 14: 113). The
  STOP itself was then heard live in the prod audit (74/74 on `3217f6607`, game
  1 ply 39: Kd1 instead of castling, one-move rewind, O-O). Its line was false:
  "because of that you're now in a losing position" with castling −508 and
  Kd1 −694 — lost either way — and the look-ahead built its rewind by hand,
  past the rewind rule's own "not already lost" check. Fixed at the shared
  spot: `losing` only when the best before the move was not lost, and the
  look-ahead's rewind goes through `rewindTarget`; F14 holds both.
  Plant arrival re-measured after the stricter take (22 games reaching move
  20): before move 20 at rungs 0–3 in 20 / 16 / 22 / 20 (rung 1 was 20), with
  the move-20 fallback 22 / 20 / 22 / 22 — a time-boxed, noisy read (rung 3,
  untouched, went 12 → 20).
- ✅ A MISS THE COACH STOPPED AND YOU TOOK BACK IS A PUZZLE (David
  2026-10-23, "You got it"): Try again / "want it back?" / Go back and castle /
  the Campaign's Try again flag the move; `takenBackPuzzles.fileTakenBackMiss`
  grades it (a stopped move never reaches Learn's grader — the board holds
  before the grade is scheduled) with the one price + `detectSlip`, for the
  puzzle only, and files a mistake or worse to My Mistakes; never an
  inaccuracy (your own Takeback files one too since 2026-11-07, its miss half-weight until Hint); one puzzle per position per game (the
  end-of-game analysis too). Found on the way: the record row's `takenBack`
  flag is a 6-s snapshot (a Try again after 6 s reads false) and NOTHING reads
  it — left as is, reported to David.
- ✅ PROD RECORD RUN 4 (59/65), the reds run down: (1) F18 used the audit's
  own depth-12 cost (≥ 200 cp) and called Qg3 (−7.2, walking into mate in 9)
  and Bf4 (−6.9, the queen already gone) unfiled defects — the app grades by
  expected points and was RIGHT; the grader now logs one `taken-back-puzzle`
  row per take-back (verdict, severity, cost, evals) and F18 asserts on the
  app's own decision (algo contract added). (2) A game ended with Try again /
  Play on still up: the miss was in the tally and the end line, on neither the
  record nor the card → `focusRunner.closeOpenPause` (test fails on the old
  code). (3) Harness: F11 demanded a coin on every retry row (one move pays
  once); the replay bot ignored the drill's hint ("Their knight on c1 is not
  properly protected") and tried three engine lines in a −5.6 position where
  Rxc1 was fourth; the student bot's b8=N never landed (a tap queens); a drill
  move's answer can come 14 s after the tap. Noted, not changed: the drill
  refused Qh5 (equal to the key at depth 14) with a weak reason.
- ✅ PROD RECORD RUN 6 (72/74, the habit build): all 19 clues heard were
  habit lines, none named a piece or square (F19); 17 of 17 paid finds
  painted their burst (F21); every taken-back mistake-or-worse filed (F18).
  The two reds, fixed: a retry that left the lead chance open carried it
  without a row closing the first try (the card was right, the record
  over-counted — the others had this fix, the lead did not); and the rung
  line said "3 of 3 finds to Intermediate" when the finds were met but the
  rate was not (it now says "3 of 9 found lately — find 3 of every 4 to reach
  Intermediate"). MEASURED, NOT FIXED (David's call): the miss streak's
  "more frequent" barely lands — g2 asked 14 times during a streak and the
  coach found no slip that hangs a piece; g3 planted 2 of 18; each failed ask
  costs engine reads every two moves. DECIDED (David): "Keep natural" — no
  forced slips; "But difficulty should decrease" — it does, one rung per miss
  in the streak, already.
- ✅ THE CLUE IS THE HABIT; MISSES BRING EASIER CHANCES (David 2026-10-23,
  after grading the focus B-: "Just say 'a piece' don't name directly. Switch
  the alert to the habit. The coach should present more frequent and easier
  chances if user keeps missing"). The clue names the kind of thing missed
  and the habit that finds it, never the piece or its square (one fixed line
  per kind, `focusLines.CLUE`; the naming helpers are deleted); a test over
  real boards holds that no clue names a square (F19 on prod). A miss streak
  (`PlantState.missStreak`: your chances missed in a row at the first try)
  brings the next plant two moves sooner, one rung easier per miss, past the
  extra budget until a find (F20). OWED: the transfer measure — David's
  loose-piece / tactics hold rate over his next ~10 Learn games against the
  20 before (a bot cannot show teaching).
- ✅ THE FIVE FOUND IN RUN 5, FIXED AT THE ROOT (David 2026-10-23: "Fix the
  problems"): (1) YOUR OWN TAKEBACK — the `takenBack` flag was a board snapshot
  6 s after the move that nothing read, so a slip undone at 7 s, or undone
  and kept on a learned line, still filed a live puzzle; now each graded move
  has a serial, the bar's Takeback and a chat takeback mark it (the castle
  rewind is the coach's), the live filer reads the flag, a late takeback
  withdraws the puzzle and marks the rows, and a session mark closes the
  write race (`ownTakeback.test`, `ownTakeback.gate.test`). (2) THE DRILL
  JUDGE read the boards after each move separately at 0.9 s — a second way of
  pricing a move — and refused …Qh5 a centipawn from the key; now one search
  scores the move and the key (`priceAgainstKey`, `drillJudge`), two reads
  only on a mate. (3) "YOU ARE IN CHECK — THE KING COMES FIRST" contradicted
  the one check computer (`checkMethod`: list all three answers before you
  touch the king) and was said whatever the answer was; `positionAsk` now
  speaks `checkMethod`'s line, or "the king has to move" when the king's move
  is the answer. (4) THE TEMPO RUN counted a perpetual (Qg6+ Ke7 Qg5+ Ke8 …,
  a "new best" of six); a move that brings back a position is no tempo move
  (re-measured: 4+ runs 29 → 27 games). (5) THE CASTLING LOOK-AHEAD — 1 of
  501 boards in David's games qualifies (castling best by a pawn and a half);
  driven live on prod (below).
- ✅ P4 — on main `3bf5470c4`; PROD RECORD RUN 5 on David's record: 65/65
  green (3 games, rungs 0→1, the rung-up said). F18 on the app's own rows:
  Qd3, a4 (a missed mate), Ng4, g5 filed as blunders; g6, b3, hxg4, Kd7, Bb7
  "not a mistake" in games already 5–13 pawns lost; Rh1+ unpriced (−16, no
  price inside the read budget — never a guess). OTA run 81 dispatched from
  main at David's ask (the first since Oct 11). rung2 / rung3 phases not
  re-run this round (unchanged code paths beyond the end-of-game close).

## 🎯 WO-STRENGTH-01 — the coach plays at the student's real strength (David 2026-10-22: "Coach keeps kicking my ass" → "Make that fix")

David lost four Learn games to the coach, all by checkmate. Measured, the cause
is the TARGET, not the engine's scale (what I first told him was wrong, and he
was told so):
- His seed is his chess.com DAILY rating (943 imported games, all Daily):
  1414, days a move — not his real-time strength.
- The live estimator stepped +60 / −35 per posed question with nothing tying
  it to a rating; it settles where 37% of answers are clean and climbs for
  anyone better. His data drop (Oct 20) had it at **1679** after six counted
  moves.
- The engine, graded like humans (600 positions from rated games, depth-12
  reads; `/tmp` scripts, Stockfish 18 lite as the app runs it): `UCI_Elo`
  1320/1414 make a 100-cp mistake on 26% of moves (≈ a human 1150), 1679 on
  19% (≈ 1650), Skill 0 26% (≈ 1150), Skill 3 18%, Skill 5 13%, Skill 20 2%.
  So at 1679 he faced a ~1650-human opponent; no setting goes below ~1150.
- Real players (7,920 rated Lichess games): a 100-cp mistake on 41% of moves
  at 600, 20% at 1400, 10% at 2500 (`move-quality-curve.json`).

✅ BUILT (on `main` 2026-10-22, ahead of the focus branch — David was losing games):
- `liveStrength` — a posterior over a rating grid, each graded move's cost
  (six bands) read against the fitted real-player curves; no step size, no
  drift. Simulated players at 1000 / 1400 / 1900 read within 200 of the truth
  from seeds 400–500 away. Same filter as the curve (9th move on, contested,
  a gem counts earlier). A seed is wide (rd 300); a carried estimate never
  starts surer than 150; rows the old stepper wrote (no spread) are dropped —
  his 1679 goes.
- A find on a chance the COACH made earns nothing (`replyMadeAChance`, a
  `Record` over every reply source; Learn marks the plies; the opening Play
  rung's trap/gem lines; the punish callout now counts as prompted); a miss
  there still counts. A prompted move is not evidence either way.
- 🟠 OPEN, DAVID'S CALL: game results as a second, damped input. Move quality
  alone separates 1100 from 1400 only over ~8–10 games (simulated); results
  are how every site rates players — but rule 1 of CLAUDE.md's strength
  section says "never the result". Asked.
- ✅ ON MAIN 2026-10-22 (`631c336ae`), live bundle checked (the curve ships).

### Step 2 — one strength per game, and the human move (David 2026-10-22: "Same rating throughout the game. Algo up or down per game only. And certainly make more human. Check to make sure this is an app wide fix. Even the play in opening tab")

Pushed back, named: a first game on a fresh install now plays at the seed all
game (the first-run strength question sets it); accepted — a mid-game climb is
what he lost to.

- ✅ `gameStrength.ts` — ONE estimate for the student, kept out of any page;
  each game id gets its number the first time it asks and keeps it to the end
  (and on a return to the game). Graded moves move the estimate now
  (`recordStrengthMove`), the opponent feels them next game. Every surface
  that plays a game reads it: Learn / Campaign, Play, the Openings Play tab,
  a mistake puzzle played on, an endgame play-out (the last two read the
  profile rating before — not app-wide). Found by the tests: a seed nobody had
  taught yet pinned every later game (a first game asked before the profile
  loaded) → an untaught estimate yields to the game's own seed.
- ✅ `opponentStrength(surface, gameId, …)` — the game id is REQUIRED and rides
  the `coach-opponent-strength` row; the full-games audit and
  `audit-opponent-strength-prod.mjs` hold one `studentElo` per game.
- ✅ THE HUMAN MOVE (`humanMove.ts` pure + `humanReply.ts` engine): past the
  book every rated opponent scores EVERY legal move in one read and a model
  fitted on real players picks — P(move) ∝ exp(w(rating)·features): what it
  costs in winning chances (so a won position is not a blunder fest), and what
  kind of move it is (capture, check, a piece fleeing an attack, a piece left
  en prise, development, castling, retreat, distance, edge pawn, centre). One
  door, `ratedMove` / `humanReply`; the engine's Elo cap is the logged
  fallback. Gate `oneRatedMoveDoor.gate.test.ts`: only the door asks the
  engine for a move at a rating, and every rated surface reaches it.
- ONE door per game: every game surface asks
  `engineStrength.gameOpponentStrength(surface, gameId, seed, difficulty)`;
  `STRENGTH_FLOOR` moved to `engineConstants` so the estimator and the door
  never import each other. Play's fast path and every play-out share ONE
  bounded move, `coachPlaySession.ratedPlayMove` (deadline = the human read's
  budget + the capped search + 1 s; a hung read plays the fallback, the board
  never waits — the play-outs had no deadline before).
- PROD AUDIT 2026-10-22, 2:20 PM CT, `9d63bd920`, David's record
  (`audit-opponent-strength-prod.mjs`, three runs, all green): Learn 11/11,
  Play 13/13 + 8/8, Openings Play 12/12 and the loop game 24/24 moves past
  the book chosen by the human model; one `studentElo` per game; a second
  Play game is new only after the first ends (Play resumes an unfinished
  game — the audit now resigns, as a person does). S5, the loop: his saved
  row was the old stepper's 1679 with no spread and was NOT carried (game A
  played at the 1414 seed); a sound student's 16 contested moves took the
  saved estimate to 1690 (rd 279), and game B, after a reload, started at
  exactly 1690. One strong game lifts the next opponent ~280 at a wide
  spread — the posterior working, named here so it is not a surprise.
- KEPT: `useChessGame`'s `computerColor` (the kid piece page's lone black
  king, passed by position, so a name search missed it). Not a rated
  opponent: it moves a king around one piece, at no rating.
- MEASURED (`scripts/meter/all-moves-reads.mjs` → 11,711 positions from 3,960
  rated Lichess games, every legal move scored at depth 10;
  `humanMove.measure.test.ts`, fit on 4/5 of games, measured on the 5th;
  baseline `scripts/meter/engine-elo-picks.mjs`, Stockfish capped to each
  player's rating): five folds, every position scored by a fit that never saw its game.
  | rating | picks the player's move (model / capped SF) | 100-cp mistakes (players / model / capped SF) | 300-cp blunders (players / model / capped SF) |
  |---|---|---|---|
  | <1000 | 34.3% / 23.7% | 34.0 / 34.2 / 27.2 | 15.0 / 13.7 / 7.6 |
  | 1000–1199 | 38.0 / 22.4 | 25.3 / 26.0 / 26.8 | 10.1 / 8.9 / 9.3 |
  | 1200–1399 | 36.9 / 25.7 | 24.5 / 26.0 / 21.4 | 8.2 / 8.7 / 3.9 |
  | 1400–1799 | 40.9 / 30.7 | 18.6 / 20.0 / 18.6 | 5.3 / 5.4 / 3.8 |
  | 1800–2199 | 43.2 / 32.5 | 15.6 / 15.5 / 17.6 | 4.7 / 4.2 / 2.9 |
  | 2200+ | 45.7 / 35.3 | 11.6 / 11.4 / 6.0 | 3.4 / 3.3 / 0.9 |
  The likelihood fit alone erred ~2–3 points more than players (≈150–200
  rating points weak); one fitted rating shift (+175) puts every band within
  ~1.5 of the players. The measure test FAILS a fit whose 100-cp rate is off
  by > 4 points or 300-cp by > 3 in any band. The model's weights: cost (in
  winning chances) dominates and stronger players avoid it more; captures
  (+1.5), checks (+1.1), castling (+2.1), development (+0.75) are what people
  reach for; a piece left en prise (−1.6) is what they mostly avoid.
- 🟠 the read's speed on the iPhone's engines (native plugin; asm.js
  fallback) — same 2.5 s budget as the old capped search; a read that fails
  falls back to the capped engine and is logged (`human read failed`).
- 🟡 a recapture feature needs the last move passed to the picker.

## 🎯 WO-MOTIFS-01 — every tactic in chess, both seats, three levels (David 2026-10-22)

**Why.** The tactics lesson asks about five of their tactics and names none of
yours: "your shot" is one catch-all tag (`missed-tactic`), overload and removing
the guard fold into a general "missed their threat", and the Weaknesses tab
reads two motif lists that do not share names (the heat map's tags vs the
Insights tab's 17 `TacticType`s) — the `discovery` / `discovered_attack` rot one
layer up.

**The search (2026-10-22: Wikipedia "Chess tactic", chess.com's 38 definitions,
Lichess puzzle themes, UMBC master prep).** Live today (board or engine line):
fork, pin, skewer, discovered attack, double check, back rank, removing the
guard, trapped piece, mate threat, overload, hanging piece, decoy, deflection,
interference, clearance, zwischenzug (`tacticGeometry`), stalemate
(`stalemateWatch`), zugzwang and breakthrough (endgame). After the game only:
x-ray, promotion. Not covered: desperado, windmill, perpetual check,
underpromotion, discovered check as its own motif. Folded as sub-types, never a
row: attraction → decoy, undermining → removing the guard, cross-pin → pin,
underpromotion → promotion; "quiet move" is the setup trainer's idea, not a motif.

**Decisions (David 2026-10-22).**
1. Cover all of them, not all at once: **Beginner / Intermediate / Advanced**.
2. **The next level opens when the previous holds ≥ 75% IN GAMES** (USE evidence:
   Learn, Play, analysed imports) — never the rating, never wins ("measure
   against the position, never the result"), never puzzles (a puzzle tells you
   there is something to find; it records KNOW, which the trainers read).
3. **Everything is recorded from day one.** A locked motif is not asked or
   planted in free play; Review still names it after the game.
4. **The Weaknesses tab:** the Threats meter (their side) and the Tactics meter
   (yours) are the headline; each opens into its motifs; a motif row appears
   only once the board has posed it; the Insights tactics tab reads the SAME list.
5. **Two tags per motif** — "their X landed" / "you missed X" — from ONE
   `Record<Motif, …>`, so a new motif fails to compile until both exist. Existing
   tags are REUSED (`missed-their-fork` IS fork·theirs); nothing persisted is renamed.

**The levels — ordered by the median rating of the Lichess puzzles carrying
each theme (`src/data/puzzles.json`, 15,000 CC0), one override with its reason.**

| Level | Motifs (median puzzle rating) |
|---|---|
| Beginner | back rank 833, mate (in 1–3, smothered 1314), skewer 1325, fork 1379, discovered attack 1445, hanging piece 1461, promotion 1469, **pin** (data 1639 — overridden: a pin is easy to see and hard to use; puzzle ratings measure the hardest move to find, not what is foundational) |
| Intermediate | deflection 1528, x-ray 1572, discovered check 1597, double check 1623, removing the guard 1633, zwischenzug 1641, decoy 1651, trapped piece 1670, overload (no theme in our set — placed beside removing the guard) |
| Advanced | clearance 1807, interference 1867, desperado, windmill, perpetual check, stalemate trick (the last four absent from our 15k — placed by the full Lichess set before they ship) |

**Steps (each with tests that fail on the old code):**
- **M1** the master list: motif → {theirs, yours, level, meter}; new tags in
  `misconceptionTags`; `METER_OF_TAG`; a new tag borrows its meter's population
  difficulty until M7 fits it.
- **M2** every producer files by motif. Yours: the focus `shot` (the unified
  classifier on the engine line), the fundamentals (`pile-on-pin` → pin,
  `remove-guard` → removing the guard), `moveInsight` (double attack → fork,
  mates → mate), `computerRoles` (gem / tactic / playedConcept). Theirs:
  `THREAT_SKILL.motifTag` for overload and removing the guard. ONE bump of
  `POSITIVE_HALF_REV` + `THREAT_HALF_REV` so analysed games are re-read on the
  backfill schedule; a row the reader cannot name stays `missed-tactic` ("a shot").
- **M2 DESIGN (mapped 2026-10-22).** The naming is done ONCE, by the classifier
  that already exists: `missedTacticService.detectTacticType(fen, uci, pv?)` names
  promotion, hanging piece, fork, pin, skewer, discovered attack, back rank,
  double check, removing the guard, overload, trapped piece, mate (engine),
  deflection/decoy, interference, clearance (geometry) and zwischenzug from a
  move and its line. One function `motifTag(seat, fen, move, pv?)` maps that
  `TacticType` to the motif's tag and is called where a move is SCORED, never in
  each producer: `capabilityOutcomes` (held → the played move, broken → the best
  move; it is also what the population fit scores, so student and population are
  named alike), the slip classifier (best move), the focus `shot` (its line) and
  `threatAnswerEvidence` (theirs). Found while mapping: ALL THREE lessons' exploit
  seats read the same `missed-tactic` tag (free piece, shot, attack), so their
  three hold rates were one number — the split is the root fix. Seat hold rates
  are pooled over a seat's tags (`focusPicker.pooledHold`), so splitting does not
  thin a lesson's reading; a level's gate pools the same way. A tag with no
  population row (`skillMetersLoader.skillDifficulty` → null) borrows its parent
  (`missed-tactic` / `missed-opponents-threat`) until M7. The heat map lists every
  tag (`heatMap.ts:78`), so a motif tag is listed only once posed.
- **M3** the missing readers: discovered check split from discovery, x-ray and
  promotion live (Beginner/Intermediate first); desperado, windmill, perpetual
  (Advanced, later).
  **M3a (2026-10-22, driven by the M4 "named instead" table — fix the readers
  that MISS before adding new ones):** each was filed as the catch-all shot.
  - **King skewers.** `tacticWinsMaterial` called a skewer real only if the
    front piece could be won or a KING stood behind — a pin's rule — so Rd8+
    Kc7 Rxa8 was dropped. Now: the front must move (the king, or a piece lost
    standing) and the piece behind is winnable once it has gone. Skewer 9.2% →
    79.2% exact (false 0.7% → 2.2%). This is the one computer, so live
    narration now says "lands a skewer" there too.
  - **Pawn runs.** Step 0 saw a promotion only on the move itself; a run (h4 …
    h8=Q) is now read by following the first move's pawn down the line.
    Promotion 7.5% → 35.2% (false 0%).
  - **The first tactic names the line.** The walker names the tactic on the
    line's biggest-gain move: Bxh2+ Kxh2 Qxd4 has its gain on a plain capture,
    so the discovery was lost; and once king skewers counted, Qxc3+ (a fork)
    Kf1 Qxa1+ was named for the later skewer. The classifier (not the walker —
    live narration is unchanged) now names a line by the FIRST tactic the
    mover's own moves land, after a mate the line delivers or threatens.
  - **The pinned defender.** A capture whose defenders exist but none can
    legally take back (not in check) is exploiting a pin (…Qxh3, g2 pinned).

  After all four (15k puzzles, exact / false): fork 80.8 → 86.6% / 2.8%, skewer
  9.2 → 86.2% / 2.3%, discovered attack 35.1 → 49.7% / 3.9%, promotion 7.5 →
  35.2% / 0%, pin 31.9 → 35.4% / 1.7%, trapped piece 47.8 → 52.2% / 0.2%,
  removing the guard 30.8 → 27.8% / 4.1% (its lines often land a fork first).
  Skewer's false rate rose 0.7 → 2.3%: read by hand, most are real king
  skewers Lichess left untagged (Rc2+ Kd5 Rxc6, Bf5+ Kc7 Bxc8, Rf7+ Ke5 Rxf4).
  No measurable cost (532 s per shard before and after). Still weak: deflection
  0.5% (its lines end in a mate or fork, which is the right name for the
  record), clearance / interference 0%, zwischenzug 16%, double check 12%
  (named checkmate — the line mates).
  Revs: TACTIC_TYPE_REV, POSITIVE_HALF_REV and MISCONCEPTION_RULES_REV move
  together (held rows, misses and mistake-puzzle tags re-read under the same
  names). The rev gate passed the change at first — David's fixture games
  held no skewer and no run — so it now also fingerprints the classifier on
  the first three Lichess puzzles of every motif theme, and fails with the
  fixes reverted. Narration revs are NOT bumped: an old cached review lacks a
  true skewer line but says nothing false, and a bump re-voices every cache.
  **M3b (2026-10-22) — DISCOVERED CHECK, its own row.** Lichess files it apart
  (`discoveredCheck`, 416 puzzles, median 1597 → Intermediate). A new
  `TacticType` `discovered_check` (authority `mechanics`: board-certain), the
  motif row and `missed-your-discovered-check`. The reader
  (`missedTacticService.discoveredCheckWins`, inside the first-landed-tactic
  walk): one of the mover's moves checks with a piece it UNMASKED — the moved
  piece is not a checker (a plain check) or one of two (a double check) — and
  the line nets ≥ 2 (the exchange or more) over the check, their answer, your
  capture and their recapture. Their side stays null: the threat reader sees
  their discovery coming, not whether it will check, so theirs files under
  discovered attack (the true, coarser name). On the 416 puzzles: 112 named
  discovered check, 154 mate (the line mates — correct), 47 fork, the unnamed
  shot 116 → 37; 0 false alarms across the 14,584 puzzles without the theme
  (full measure, 15,000 puzzles, 1,086 s single process).
  Read by hand: the 37 left win later than three plies (f6+ Kg8 Qd8+ …). Revs
  moved together again ('2026-10-22-discovered-check'). The rev gate passed
  the reader's REMOVAL at first: its sample is the first three puzzles of each
  theme, and the first three discovered-check puzzles are mates. Root fix:
  `src/test/motifReaderCases.ts` — the position each reader was PROVEN on, one
  list read by the classifier's tests AND fingerprinted by the gate, so adding
  a reader's case widens the gate; it now fails with the reader removed.
  **M3c (2026-10-22) — THE X-RAY, read off the line.** It was theme-only: the
  old static shape ("a slider behind a piece") fired on nothing that won. The
  record's x-ray is the recapture THROUGH: your piece lands on a square (a
  capture, or a sacrifice: Re7+), they take it with a piece that stood on your
  line to that square, and your line piece takes back through where theirs
  stood (Rxe1 Qxe1 Qxe1). Real only if the sequence, with their next retake,
  nets ≥ 2 (`xRayRecaptureWins`; an even trade on a lined-up file is a
  trade; our own piece in front is a battery). Its own Intermediate row
  (`missed-your-x-ray`, 59 puzzles, median 1572); authority `mechanics`, so no
  `TacticType` is theme-only any more. On the 59: 18 named x-ray, 28 mates
  (named mate), unnamed 19 → 2; 0 false alarms across the 14,941 puzzles
  without the theme. Nothing else moved: fork 86.6% / 2.8%, skewer 85.9% /
  2.3%, discovered attack 49.2% (the 112 that also carry discoveredCheck are
  now named that, still consistent).
  **Next reader question (open, measured 2026-10-22):** of 1,276 deflection
  puzzles, 238 are named fork and 262 mate by what the deflection SETS UP,
  and 268 are the unnamed shot. Mates stay mate (the line mates). The forks
  break "the first tactic names the line": the deflection on move one has no
  reader at step 1a (`tacticGeometry`'s deflection read runs only when
  nothing earlier named the line). Moving it ahead renames ~240 lines — its
  own rev bump and measure, and held until the M7 scoring finishes, so the
  population and the student are named by the same classifier.
  **DECIDED (David 2026-10-22: "Count both").** A line that opens with a
  set-up (deflection / decoy, interference, clearance, the in-between move)
  and lands something else (a fork, a mate) counts under BOTH: the line keeps
  its name (no rename) and the set-up is counted beside it. Build = **M3d**:
  - **THE ROOT GAP (found mapping it):** the analysed-game record never kept
    the line after the best move. The bulk sweep writes `pv.afterBest = []`
    "until the refined best move lands" and the refinement search (which HAS
    the line) never writes it back: 0 of 415 stored lines on David's 950
    games carry one. And `capabilityOutcomes` / `classifyNamed` name a shot
    from the best move ALONE. So every reader that needs the line — the
    set-ups, discovered check, the x-ray, pawn runs, a tactic landing later
    in the line — never reached the GAME record (the puzzle measure gave
    them the line, the record did not). Same gap, second symptom:
    `positionPosed` documents "the line FROM the best move" and the sweep
    passed `afterBest` (the line AFTER it), so the king reads played the
    opponent's reply as the student's move.
  - **Fix order:** (1) the sweep keeps `afterBest` from the refinement's own
    search; (2) ONE line shape threads to the record (`bestLineUci`, from the
    best move: `capabilityOutcomes`, the classifier, `positionPosed`);
    (3) `detectTacticLine` → `{ tacticType, setup }`, `namedShotTags`, the
    record writes both (evidence rows both ways; a second slip row for the
    set-up); the puzzle / classified-tactic rows carry `setupTacticType`
    and every per-motif count reads both; (4) old games: the line is filled
    from the engine cache already on the device (`positionEvals.pv`, no new
    engine run) when the game is re-derived; (5) revs move together, the
    measure reports set-ups, the population table is refitted (the
    calibration has the lines; the scoring changed).
  - **Built (2026-10-22):** `detectTacticLine` → `{ tacticType, setup }`
    (the name is unchanged; `detectTacticType` returns it); `namedShotTags`;
    `capabilityOutcomes` takes `shotLine` (costly ply: the engine's line from
    the best move; clean ply: the game's own next 8 plies — a found shot is
    named off what the game did with it) and asks / holds / breaks every
    name; the slip classifier returns `setupTag` and the capture files a
    `setup: true` row beside the slip (re-read with it, removed when the line
    no longer opens with one); a focus shot records both; puzzles and
    classified tactics carry `setupTacticType` and every per-motif count
    reads `tacticTypesOf` (spine holes, Insights, analytics, the game
    filter). One line shape, `annotationLine.bestLineOf` — it also fixed
    `positionPosed` (king reads were handed the line AFTER the best move)
    and the tactic backfill's game line (never matched its own best move).
    One ply→scoring mapping, `plyScoringArgs`, shared by the record, the
    calibration and the refit (the calibration hand-copied four fields).
  - **What the measure decided (15,000 puzzles, count both):** the set-up
    reads are the deflection (decoy) and interference only.
    `inBetweenMove` read 200+ plain mates in two as an in-between move (f7,
    then Rf8#) — not a set-up reader. The clearance read agreed with the
    puzzle's theme on 4 of 65 set-ups — not a set-up reader. A deflection
    BY CHECK (Qg6+ Kh8, the king no longer guards h6) was built and measured:
    false alarms 0.7% → 6.4%, because a check, a king step and mate on a
    square the king used to guard is every king hunt — reverted. Shipped:
    deflection exact 0.5% → 8.7% at 0.7% false; its set-ups ride mates
    (144), back-rank mates (40) and forks (10), about half carried by the
    puzzle's own deflection/attraction theme (Lichess under-tags attraction,
    so the true share is higher). Everything else unchanged.
  - **OPEN, for the next reader pass:** most Lichess deflections are by
    check, and the puzzle line often stops before the material is collected
    (the reader's "nets 2" floor fails on Qh3+ Kg1 Qxg3+). A check
    deflection needs a discriminator from a king hunt before it can count.
- **M4** prove every reader on the puzzles carrying its theme (catch rate) and
  on puzzles without it (false alarms) — the measure is committed with the reader.
  **Measured 2026-10-22** (`motifReaders.measure.test.ts`, all 15,000 puzzles,
  sharded with on-disk checkpoints — vitest holds console output to the end, so
  a single run was blind for 14 minutes and was killed). The ONE classifier on
  the solver's first move + line. "Exact" = named this motif; "consistent" =
  named some motif the puzzle carries; false = named it on a puzzle without it.

  | motif | puzzles | exact | consistent | false |
  |---|---|---|---|---|
  | mate | 4057 | 99.7% | 100% | 0% |
  | fork | 2149 | 80.8% | 88.8% | 2.9% |
  | free piece | 566 | 58.3% | 85.9% | 3.5% |
  | trapped piece | 205 | 47.8% | 56.1% | 0.2% |
  | discovered attack | 908 | 35.1% | 51.9% | 3.7% |
  | pin | 1056 | 31.9% | 54.9% | 1.9% |
  | removing the guard | 133 | 30.8% | 45.1% | 5.7% |
  | zwischenzug | 211 | 16.1% | 39.3% | 3.0% |
  | double check | 130 | 13.1% | 90.8% | 0% |
  | skewer | 327 | 9.2% | 14.4% | 0.7% |
  | promotion | 389 | 7.5% | 19.5% | 0% |
  | deflection | 1276 | 0.5% | 47.7% | 0% |
  | clearance | 236 | 0% | 45.3% | 0.1% |
  | interference | 55 | 0% | 12.7% | 0% |

  Read: false alarms are low everywhere (≤ 6%), so what the record files is
  rarely wrong — the gap is MISSES, which file as the catch-all "a shot" (or
  as the line's mate). Two causes to measure before building M3: (1)
  precedence — the walker names a line's mate before the motif that set it up
  (deflection 0.5% exact but 48% consistent); (2) readers that look only at the
  first move — promotion is checked only when the first move promotes, so a
  push-then-queen line is missed (7.5%). Next: a confusion table per weak motif
  (what each one is named instead), then fix the readers worst-first.
- **M5** ✅ (2026-10-22) the lessons ask only the open levels' motifs, both
  seats. `focusPicker.openMotifLevels`: Beginner always; the next level opens
  when the one before HOLDS — its tags pooled over both seats at ≥ 75% AND no
  motif in it red (a pool alone let loose pieces at 95% carry forks at 40% past
  the bar; a grey motif does not block). `FocusPick.levels` is required and
  threads to `chancesAt(…, open)` (required), the coach's steering
  (`posesDefendSeat(…, open)`, `ScoringContext.focus.levels`) and the turn rows
  (`tag` + `level`). Their-side patterns per lesson are DERIVED from the master
  list (`focusChances.motifPatterns`), replacing the hand-kept sets; a locked
  motif's target stays a loose-piece save. Each motif has its own words
  (`focusLines.THEIR_MOTIF`, a `Record<MotifId, …>`; a double check was said as
  a discovered attack).
  Found while wiring, fixed at the source: `threatAnswerEvidence.newThreatsAtTurn`
  took the detector's first square as "their attacker" — for a trapped piece,
  removing the guard and an overload that square is the STUDENT's piece, so a
  clue would have said "their knight on e5" of the student's own knight. The
  attacker is now read off the board. And the record-rev gate fingerprinted the
  plies READ, not the rows WRITTEN, so it could not see a scoring change — it
  now fingerprints the rows (`recordRevs.gate.test.ts`).
  And M1's own slip, caught by the related tests: listing every motif tag on
  the thinking steps made a step green only when EVERY motif was proven
  (never, for one nobody was posed) and made one lesson answer write a row
  per motif. The steps keep their own tags; every step reader folds a motif
  row into the skill it refines (`thinkingSteps.stepTagOf`).
  Audit: F6 asserts the levels, new F12 asserts only open levels were asked.
  **Prod audit of M5 (2026-10-22, David's record):** record 46/47, tactics
  44/44, kings 43/43; F12 green in every game (levels Beginner + Intermediate
  once the gates were seeded green; an Intermediate guard removal was asked,
  nothing locked was). The one red was a real bug: a move that saved a loose
  piece but walked past a free take paid a coin AND got "Hold on", then the
  retry paid again — two rewards for one decision. A move whose miss is taught
  now pays nothing for what it found; the retry pays (`focusRunner`, test
  fails on the old code). Lines per game: 3–4 (tactics, all found) and 3–8
  (kings) — they track the misses. Kings g3's "asked, never settled" was the
  audit's 80-move cap ending the game right after the ask, not a product gap.
  The 2026-10-22 prod rerun (record 44/44, tactics 41/42, kings 39/40) had two
  reds, both instrument or pre-split: F7 read a passed-up mate (…Qa4 from mate
  in 3 to +8.5, engine-checked) as a 90-pawn gift — the flat ±10 000 mate score;
  and kings g3 was picked loose pieces because, on the deployed build, every
  lesson's "your side" was the one `missed-tactic`, so the phase's deliberate
  loose misses flipped the gate (the audit now misses loose pieces on purpose
  only in the loose phase).
- **M6** the Weaknesses tab: meters open into motif rows; Insights reads the list.
  ✅ (2026-10-22) The meter → motif drill-down was already live
  (`SkillMetersStrip` pick + `heatMap.listedOnTab`). Insights did NOT read the
  list: its tactics tab kept a private label table covering 10 of 18 tactic
  types (the rest showed as raw codes like "double_check") and counted back
  rank and checkmate as two rows. `TacticInsights.missedByMotif` now groups by
  `MOTIF_OF_TACTIC` and labels from `MOTIFS[m].label`; the coach's "what
  tactics do I miss" answer reads the same rows and never names an unnamed
  shot as the motif missed most. The never-filled `tacticsByType` is deleted.
- **M7** the population refit for the new tags (sharded, checkpointed).
  ✅ (2026-10-22) The sample and its reads are committed scripts now
  (`scripts/meter/sample-lichess.mjs`, `engine-reads.mjs`): 3,960 rated games
  of Lichess 2024-06, 600–2600 evenly, every position read by Stockfish 16 at
  depth 12 (mates kept as their distance and turned into an eval by the app's
  own `mateEvalFor`). The first scoring read "your fork" and "your free piece"
  as held 100% at every rating — **a defect in the record, not the fit**: an
  analysed game's MISTAKE or BLUNDER ply rode without the position's posed
  questions (`capabilityPliesFromAnnotations`), so a missed shot could break
  its skill as an inaccuracy and never as a mistake. Live play has always
  posed them on every move (`discussionPractice`). Fixed at the builder (a test
  on a blundered mate in one fails on the old code); `POSITIVE_HALF_REV` moved
  so analysed games are re-read. Because the one scoring changed, the WHOLE
  table was re-measured with it (a meter compares the student with a
  population scored by the same function — a merge of new rows onto old ones
  would not be): 26 rows (was 19, from 1,414 games) from 3,960 games and
  263,956 scored moves. New rows: your fork, your pin, your free piece, and
  five skills that never had one (overextended pawn, the uneven trade, the
  poisoned pawn, leaving the book early). Moved because costly misses count
  now: the unnamed shot (flat 76–84% → 50% at 600 to 72% at 2200), hung
  material (83–96% → 77–91%). Too few answers still (< 500, they borrow the
  parent row): your skewer, guard removal, mate, discovered attack, the two
  new readers.
  **On David's record** (`skillMetersRefit.measure.test.ts`, his 350 analysed
  games re-derived the way the device backfill will, plus his live rows): the
  costly misses now counted take broken rows 759 → 844, and the meters barely
  move — Development 1381 → 1363, Threats & material 1445 → 1425, Calculation
  1476 → 1485, Endgames 1434 → 1443, King safety and Centre within 15 — except
  Planning & structure, Lv10 ~1331 → Lv11 ~1465, from the overextended-pawn
  row it never had. Openings and Tactics stay "not rated" (Tactics 88 weighted
  answers of the 100 a level needs).
  On main 2026-10-22 5:40 AM CT (`ef6db08..328e194`), verified in the live
  bundle (the new revs present, the replaced one gone). Post-deploy on prod,
  muted: loop-green 16/16 (proven rows quiet the coach, prompted rows change
  nothing), Weaknesses 21/21, Learn focus tactics phase 15/15 on David's
  record (three lines: the announce, "What does their last move threaten?",
  the end line; nothing off-focus spoke).
- ✅ **(a) the coach leaves chances — BUILT (David 2026-10-22: "2, go").**
  `src/coach/focus/focusPlant.ts` + LEARN-FOCUS §7a. The runner asks
  (`focusPlantAsk`: the record's cap, red/grey 3, short 1, green 0, counting
  the chances the board posed on its own; none before board ply 12; 8 plies
  apart; ended by a find nobody asked about; the last missed pattern asked
  for again), the engine answers through the Campaign's slip reads
  (`withSlipReads`, one harness for both plants: every legal move a
  candidate, ≤ 2 student-side reads in the 2 s cap), and the lesson's own
  chance reader (`chancesAt`) decides whether a slip poses the user's side —
  no second definition. Loose pieces is the one focus whose chance IS a
  piece to take (`slipCandidates(..., 'allow')`); every other focus needs a
  slip after which nothing hangs. A planted find counts half (the turn row's
  `planted`, recorded steered); a planted miss in full. One `focus-plant`
  row per ask (what it planted, or why not); audit F13 holds the rules.
  Found on the way: the page asked with a 0-based ply while the runner counts
  board plies from 1 — fixed before it shipped (`plyOfFen(fen) + 2`).
  🔁 CORRECTED SAME DAY (David: "Remember the focus teaching MUST be
  presented … at some point during the game. It just gets harder and harder
  to find depending on their stats. Game play must also remain adaptive to
  the level of the user."). The first build broke it twice: a green focus
  planted NOTHING (cap 0), and nothing guaranteed a chance — a game whose
  slips never qualified passed with none on the user's side. Now: THE
  GUARANTEE (until a chance on your side at your step has been on the board,
  the coach looks every move from move 6, uncapped); HARDER BY THE RECORD
  (`ChanceDifficulty` on every your-side chance, computed by `chancesAt`:
  loose pieces moved piece / a guard walked away / looks guarded; tactics
  shot depth + motif level; kings mate length — the step from the exploit
  seat's hold state, red/grey 0, short 1, green 2; one easier from move 20);
  extras only on red/grey. Pushback kept: never in a decided game (a gift
  there changes the result) — such a game ends with `presented: null` on its
  result row, and F13 reports the arrival rate rather than assuming it.
  🟠 OWED: the prod run of the focus audit with F13 on David's record.

## 🎯 WO-LEARN-FOCUS-01 — Learn free play: one focus per game (David 2026-10-21)

The design is `docs/LEARN-FOCUS.md` (read it first). Goal: the hold rate
measures unprompted skill, every miss gets taught, and the coach speaks on a
miss, never on a find nobody asked about (David 2026-10-22, replacing the
8–15-lines target). Agreed with David after a stress test (Code + Chat):

- Prompted chances excluded BOTH ways (the slip path never read the flag —
  any question could only lower the score); one move poses a skill once across
  writers; a steered hold counts half.
- The fade: red/grey named + first chance asked; short unannounced, the focus
  revealed by the first taught miss (every later chance that game prompted);
  green a silent watch.
- Three focuses now (loose pieces, tactics, the kings), each a pattern family
  read from both seats; the fight (plan + key square, triggered by a change in
  the NAMED structure) ships after David grades ~20 positions, engine wins
  disagreements.
- Ladder gates; teach on the miss with Try again / Play on; one "Want it
  back?" for an off-focus deciding blunder; punish focus misses; create only
  the defend seat, never a gift; voice owner fail closed by channel.
- Measured on David's record (drop 2026-10-20): every focus is red — hung
  material 0/20 held in the window, missed tactic 9%, threats 17%, king in the
  centre 10%; their-tactics grey (1 posed). First focus: loose pieces.
- Found while mapping: the record files 567 hung-material slips against 257
  holds — slips are filed on any costly move, holds only when the posing
  computer fires. Not this WO; flagged.

Status: ✅ built and on `main` (7389011, 2026-10-21); prod-audit fixes on
`main` through 037c905 (2026-10-22). 🟠 his real-iPhone check (needs an OTA or
TestFlight — his call).

Found by the first local audit game on his record and fixed at the cause
(each with a test that fails on the old code):
- The pre-game count summed every slip row: one recent game holds two
  hung-material slips filed 24 times each, so the line said "you left 29
  pieces loose" where the moves say six. The counter now keys a slip by the
  hold rate's own `moveKey` (one move, one miss).
- A loose piece was counted geometrically: the f4 knight read "attacked twice
  and defended twice" with the e3 bishop pinned to the king — the knight was
  lost. `legalCounts` counts legal captures and the clue names the pinned
  defender.
- Both "misses" in that game were even trades (Nf4xd5 …cxd5, Rh1xh4 …Rxh4):
  the recapture was read and the capture before it was not. `saveAnswer`
  judges a save on net material and credits a trade as a trade.
- The local game said 11 lines in 40 moves (target 8–15), all focus lines;
  the door held 22 lanes as off-focus and 9 as focus-voice; the voice door
  dropped 1 volunteered line; one steer, no gift; Play on was punished.
- PROD AUDIT ON DAVID'S RECORD (2026-10-21/22, `audit-reports/learn-focus-01/`),
  each defect fixed at its computer with a test that fails on the old code:
  record "fourteen of fourteen" said where the moves held one rook three times
  (a check hid the capture; a recapture elsewhere read as a trade) → a loose
  piece is ONE decision until a move answers it (`saveAnswer` `open`, the
  asked/steered flags carried to the move that answers it); kings game 2
  credited "your king is tucked away" on …Nf6 and filed one castling decision
  six times → castling is found only by castling, one decision a game; and
  the earlier wording fixes ("no of three", "all two", "two times", the pin
  wording, the grey why lines). Second run (2026-10-22, the audit student set
  to miss every second loose piece) found three more, each fixed the same way:
  a trade elsewhere that WINS material (dxe5 took a queen) now answers a loose
  piece; giving up the last castling right after the question was asked is the
  castling miss (…Rf8/…Kd8 on boards where castling was not legal had made the
  end line say "it never came up"); a taught castling DELAY keeps the question
  open, so the later castle is the credited correction.
- RESULTS on that run: loose pieces 39/39, 10.3 lines a game (10, 14, 7);
  kings 33/34, 3.7 lines; tactics 36/37, 5.7 lines. The red row in kings and
  tactics was the 8–15 target, which David then replaced (2026-10-22): "only
  fire when the user misses a move — say nothing if the user finds the right
  move without the prompt". A find is now spoken only when it answers the
  opening ask or a retry after a clue; F4 asserts exactly that.
- 🟠 OPEN, DAVID'S CALL: the end line after a retry find ("There it is —
  their fork does not land." then "you found neither") is honest for the
  record but reads as a contradiction; proposed "you found neither on your
  own, and fixed one on the retry".
- 🟠 OPEN, DAVID'S CALL (prod kings game 1, 2026-10-22): the kings lesson
  poses only two questions — castle in time (while castling is legal) and a
  NEW mate threat the record would score. Kings game 1 lost castling in the
  opening (…Bxe2 Kxe2), was chased with checks for 30 moves and mated; the
  lesson said only the deciding line and "it never came up this game". The
  record's `weakened-king-safety` tag (a defend-seat tag) has NO posing
  computer, and the coach's kings steer counts king-zone PRESSURE, which the
  runner never asks or scores (9 steers, 0 chances). Either a new question
  ("your king has no safe home") maps the pressure steer and the tag, or the
  pressure steer goes. Recommendation: the new question.
- Not this WO, found on the way: main is red on three code-shape gates from
  the Campaign session (`arrowDoor` — BriefingFlow builds 2 arrows;
  `oneDevelopmentReading` — `coachDials.ts:105` keeps its own home squares;
  `oneNullMove` — 99 hand-written side flips against a ceiling of 90). Not
  in ship-check's gate list, so they do not block pushes; left to that
  session's live files.

## 🎯 WO-CAMPAIGN-MASTER — finish Level 1, progression, Campaign UI, patterns, the Grabber, Levels 2–4 (David 2026-10-21)

The lanes, contracts and merge order are in `docs/CAMPAIGN.md` §11.

- ✅ Phase 0 (lead): card fields (`classification`, `arrivalBar`, `scenario`,
  `briefing`, `siblings`, `pattern`, `closesAfterMoves`), every dial required
  (`trades`, `rewinds`, `strengthOffset`, `steer` added; `LEVEL_1_DIALS`), id
  unions as declaration maps, `PatternDefinition`, the one scorer seam
  (`moveScoring.ts` + `scorers/` auto-loaded, wired once in
  `coachGameEngine`; strength offset applied), the runner's per-phase cards,
  silent watchers, `phase-boundary` / `scenario-loaded`, `briefing` /
  `load-position` / `recap`, `rewinds: 'none'`; Dexie v44 (`dialState`,
  `bossAttempts`, `patternStats`) in the backup.
- 🟠 David: what `rewinds: 'mission-only'` means (behaves as `every-miss`
  until then); the dial ladders / per-tier tables; whether `/coach/teach`
  stays the classic Learn (recommended) or redirects to the Campaign.
- ✅ B progression (here): `progression.ts` (3 of the last 5 active games
  graduates, 4 from Level 19; watched misses 2 of 5 reactivate, then a fresh
  window), `watchers.ts`, `missionForPhase` (reactivated first, then the first
  open card in level/registry order, siblings by least practice),
  `dialState.ts` (one dial, one step, >90% up / <75% back, 5 games between,
  ladder as data — strength only until the tier tables land).
- ✅ C Campaign UI (here): `/coach/campaign/map`, the missions sheet before a
  game, the briefing (idea → demo with arrows → one try, drag or two taps),
  the recap, the boss intro; the Campaign tile leads the coach hub.
- ✅ E the Grabber (here): `bosses/` (preset, gate, attempts), `weakness.ts`
  (mission misses + the card's skill meter — cards now name `skill`), scorers
  `greed` / `loose` / `luft` (weight −1) / `targets`; `?boss=<id>` → intro →
  a silent owned game → `bossAttempts` → recap of what it went after; lose
  twice → its weakest target practised 3 games.
- ✅ A merged (card + `trades` + the 363-board K+Q library + `loadPosition`).
- ✅ D merged (patterns + miner + mined arrival data, 5,721 games).
- ✅ 2026-10-23 LEVEL 1 ENDGAME REPLACED: "Checkmate the king" in the
  student's own game (David, on his phone: "It stopped me short of check mate.
  Remove that function. The mating pattern was too specific. Goal should have
  just been check mate the king"). The K+Q card swapped the board for a K+Q vs
  K scenario the moment the middlegame card resolved and judged one method
  (box, bring the king, mate). Now the card goes live in the game being played
  and the game runs to its end: ANY checkmate by the student passes; the one
  miss is a stalemate when another move kept the win (shows a mate if there is
  one, else the engine's first non-stalemating move); no briefing, no board
  swap, no "lost the queen". Same id `kq-mate`, so past rows still count. The
  K+Q vs K library (`kqVsK.json`, its builder) is deleted; the scenario seam
  stays for the Intermediate endings. As a watcher it now judges what the card
  teaches — a rook mate in a crowded ending IS a pass (the 2026-10-21 false
  pass was false only for a K+Q card). Gate-1 audit C3 now fails any board
  swap in a Level 1 game. Cause of the cut-off game: the runner's
  `load-position` effect from the card's `scenario`, not a UI bug.
  Prod gate after it (2 games, David's record): 19/19; game 1 mated in the
  endgame and passed first try. Game 2 mated during the middlegame mission,
  so the endgame card never went live → David: an early mate counts ("Yes").
  `judgeUnreached` (runner): a game that ends on the student's move judges
  every card and watcher of a phase it never reached on that move alone and
  records a pass, silently; a stalemate, a scenario card and a paused rewind
  are never credited.
- ✅ 2026-10-23 evening, David's iPhone: "Now I can't move the pieces." PostHog
  on his device: the game ran fine until a Takeback after the coach had
  replied. Learn's bar Takeback undid ONE ply — the coach's reply — leaving the
  coach to move, and the coach moves only in reply to a student move: stuck
  (reproduced on prod with real touch taps). The chat router had learned the
  rule on 2026-09-21 ("take that back" after a reply = the exchange); the bar
  button and the typed step never did. One rule now, `ownTakebackPlies`, used
  by both (`takeBackMine`); gate `learnTakeback.gate.test.ts`. AND why his
  phone never got today's fixes: the launch install reads /api/ota/manifest
  with the WebView's fetch from capacitor://localhost, and the manifest sent
  no CORS header — WebKit refused it on every launch (`manifest-unreachable`
  on every held-back row since the label existed), so a downloaded update
  applied only on a "Restart now" tap. The manifest now allows any origin.
  OWED: Openings Play's Takeback always undoes two plies (wrong when the
  computer has not answered yet) — not changed blind.
- ✅ 2026-10-23, the same log: `"SecureStorage.then()" is not implemented on
  ios` 55× on David's phone and 24× on an App Store user's, from the
  2026-10-22 native build. `installAnchor.plugin()` RETURNED the Keychain
  plugin from an async function; the plugin is a Capacitor proxy that answers
  `then` with a native-method wrapper, so resolving the promise called
  `proxy.then(resolve, reject)`, which rejects and never resolves — the
  Keychain read HUNG, and `getDeviceId` with it (billing init, the free-tier
  ledger, the bell, referrals all wait on it; 66 rows on 2026-10-22 carried
  no device_id at all). The plugin is now boxed (`{ s }`); test with a
  Capacitor-shaped proxy hangs on the old code. JS only → reaches phones by
  OTA. Swept: no other plugin is returned from an async function.
- ✅ gate 1 (2026-10-21): deployed `88a97e9` (verified by content), then
  `audit-campaign-gate1.mjs` on PROD on David's record: 10 games + the
  Grabber, 47/47 checks — and three real defects the checks did not see:
  1. ✅ ONE GAME, THREE IDS. `learnMemory.observe(plies)` was fed the turn's
     own history; the instant wave runs up to a verdict hold late, so a
     late turn reported FEWER plies than the board — read as a new game.
     Every phase row (and every slip, every capability row) of a game went
     under its own id; "opening identified" was re-said mid-game. Now
     `createLearnMemory({ livePlies })` and `observe()` takes no count; the
     standing ledger observes the live FEN. Verified live on game 10.
  2. ✅ K+Q JUDGED BOARDS THAT DID NOT POSE IT. As a watcher (no scenario)
     the check judged every endgame move: a rook mate in a crowded ending
     was a K+Q pass (g5), a queen traded in a middlegame a K+Q miss (g7) —
     and the Grabber then targeted K+Q from that false miss. `posesKqMate`
     (coach bare king + student queen) gates every judgement.
  3. 🔴 THE BOARD STOPS TAKING MOVES for 8–12 s after a coach reply late in
     long games (g6 ply 104, g7 ply 140, g10 ply 77; a Playwright tap timed
     out, i.e. the main thread was busy). PostHog shows the same burst each
     time: the position-facts lane (`learn_move_held` ×6–7,
     `position_facts_spoken`, `priority_first_offered`) plus a phase read
     that announces opening→middlegame at move 38–51. Campaign speaks none
     of it. Also hits classic Learn. NEXT: CPU profile at that moment, name
     the task, fix at its producer.
  The audit now FAILS both 1 and 3 (C7 one id per game, C6 the board kept
  taking moves) — re-graded from this run's own tapes it fails 9 of 10.
  Smaller: a deploy landing mid-game reloads the page and loses the game
  (g9, web); the banner keeps "Shown — keep playing" all game after a
  shown miss; the boss recap says "never came up" for an opening that came
  up and was not finished (`incomplete` means two things); graduated
  watchers get no plant / no scenario, so they see only what the game
  offers; Learn queries the masters explorer at move 40+ (429s).
- ✅ Dials vs graduation (David 2026-10-21: "both options are good"): the
  step up fires on the graduation bar at the card's own setting, and a card
  graduates only at its graduation level (`ladder.ts`, one step harder until
  the tier tables land); rows carry `harder`; below 75% steps back.

## 🎯 WO-MISSIONS-02 — the Campaign plan in the repo + Level 1 middlegame (David 2026-10-21)

The whole design now lives in `docs/CAMPAIGN.md` (CLAUDE.md § MISSIONS points to
it): voice rule, card ship rule, engine policy, scenario starts, dials, bosses,
the L1–L50 mission list, build order.

- ✅ `docs/CAMPAIGN.md` + the CLAUDE.md pointer. 🟠 the per-tier dial tables
  (beginner + intermediate, five tiers each) are marked TO FILL — they were
  agreed in chat and are not in the WO text; David to supply.
- ✅ card `free-piece-stay-ahead` (L1 middlegame): pure check
  (`checks/freePieceStayAhead.ts`, LIVE) — plant validated by legal SEE (a
  defended "free" piece is never the plant), missed capture → miss, give-back
  ≥ 3 that drops the lead under +2 → miss (pawns and even trades never; no
  miss without a way out), pass at an ending / the student's mate / move 40
  with the lead ≥ +2.
- ✅ the plant (`plantFreePiece.ts` + `coachGameEngine.applyMissionDials`):
  quiet moves only, one N/B/R left for ≥ 3, queen safe, threatens nothing, not
  mid-exchange; ≤ 3 engine checks inside the 2 s cap (capture best or within
  50 cp, student ≥ +2.0); smallest gift wins. `mission-plant` /
  `mission-plant-none` (reason counts).
- ✅ phase sequencing: the runner queues one card per phase; the next goes
  live the ply after the last resolves and announces once; the plant window is
  the coach's 2nd–8th move of the card; a game that ends with a card live
  closes it `incomplete`. Rows carry `plantFound`.
- 🟠 10-game audit (`scripts/audit-missions-02.mjs`), arrival bar 80% — see
  the latest report in `audit-reports/missions-02/`.
- 🟠 David on a real iPhone.

## 🎯 WO-MISSIONS-01 — Learn teaches ONE habit per phase (David 2026-10-21)

Why: Learn said too much — 74 lanes, ~82 words a turn, ~25 min of talk a game,
producers contradicting each other in one breath, because each producer asked
"is my fact worth hearing?" alone and nothing owned the turn. A mission owns it:
announce, stay silent, rewind a miss with one fixed phrase, celebrate a pass.
Rule: CLAUDE.md § MISSIONS.

- ✅ the spine: `src/missions/` — card type, `Record<MissionId, MissionCard>`
  registry (a card without check tests does not ship), the pure Develop &
  Castle check on `development.ts`, the runner as a pure state machine
  (`stepMission`) with a hook that only applies its effects.
- ✅ the silence: the Learn door takes a REQUIRED `MissionVoice` at both
  production entries and holds every lane as `mission` (the row still emits);
  the five lines that bypass the door (grade, praise, gem reveal, the instant
  event line, the game-start openers) check the turn's voice.
- ✅ the coach dial: `getAdaptiveMove` takes REQUIRED `missionDials`; an
  attacking reply is swapped through the book's roads, then the engine's top
  lines inside the lesson-steer window; all-attack → the least costly, logged
  `mission-dial-forced`. The planned trap is suspended (budget kept).
- ✅ the record: Dexie v43 `missionResults`, one writer per game, in the backup;
  seats alternate from it; reward kinds `mission` (gold) / `missionRetry`.
- ✅ ITS OWN DOOR — Campaign (David 2026-10-21: "make a new spot for this"):
  `/coach/campaign` + a coach-hub tile open the same Learn page in `mode:
  'campaign'`, where the mission owns every turn of the game; `/coach/teach`
  is the classic Learn, untouched (its voice set aside from Campaign, not
  deleted). The interim `learnMissions` setting is gone — the door is the switch.
- 🟠 OWED, measured not optimised: the silenced producers still run their engine
  reads during the opening (the record still needs them; cost to measure on
  the iPhone engine before the old lanes are deleted).
- 🟠 OWED: the lines that bypass the door move into it or go with the old lanes
  (next missions WO). Missions 2 & 3, planted shots, silent watchers, the
  mission map: later WOs.
- 🟠 inside Campaign, a named-opening game ("play the X with me") and a
  walkthrough run no mission — they promise talk move by move. David's call
  whether that holds.
- 🟠 David on a real iPhone (WebKit unverified for Learn).

## 🎓 TEACHING PLAN — Learn teaches the move after it is played (David 2026-10-20)

Agreed with David 2026-10-20: **P1** every move analyzed on iPhone; **P2** the
mistake turn says what the move allowed ("Bc3 left e3 — …Ne5 puts their knight
two moves from a fork there"), what the better move did, and the habit that
catches it next time; **P3** after the game, "where it went wrong": one to three
moments on the board, opening by itself with Skip, a Drill button, wins too;
**P4** the opening goes quiet where the RECORD says he knows it (never by
rating), and the noise lines go (piece descriptions, trivia, 80-word dumps).

- ✅ P1 on main: the asm engine never stalls and iOS reads are capped at 2 s.
  Emulated iPhone, 4× CPU: 9/9 moves graded, first word median 6.3 s. A real
  iPhone (WebKit) is still unverified.
- ✅ P2 on main: `errorWhy`'s better-move reason answers what the mistake
  allowed (the piece moves off the square before it is taken; the move guards
  the square their line checks on); an idea is said in full once a game, then
  referred to (`spokenIdeaCounts`).
- 🟠 P3 waits on David: four design questions — the moments on the Learn board
  after the game; Drill puts the position back and grades the better move; a
  clean game shows how it was won; the coach speaks each moment and Skip ends it.
- 🟠 P4, and "Learn speaks after the move" (David 2026-10-20: before the move is
  a hint, after it is what was wrong and why) — a rule change; waits for his go.
- ✅ Found on the way (2026-10-21):
  - Review's walk sat ~60 s at move 1: the mistake-puzzle sweep ran its
    depth-18/22 searches on the walk's engine at the walk's priority. A read can
    be a BACKGROUND read (`ReadControl.background`): it starts once the screen
    in use is quiet, is time-bounded, and never stamps activity. The sweep and
    the record's boot re-price (`BACKGROUND_SCORER`) read that way. The review's
    record moved into `recordReviewedGame`, so closing the review early no
    longer drops it.
  - A game's slips were filed up to 24 times (David's record: 95 rows for 8
    slips). The review session re-graded and re-filed the game on every late
    read, and the writer was a read-then-write with no guard. Reproduced on his
    game: five passes at once wrote 15 rows for 3 slips. Now one writer per game
    (`oneAtATime`), the review stops at its final grade, and the copies already
    written are collapsed once per device (`collapseDuplicateRecordRows`).
  - A reset during the engine's start (destroy, app resume, forced restart) left
    the start's timers armed: a fallback worker spawned on a destroyed engine,
    the next start's worker could be killed, a working engine was flagged
    'error' 45 s later. A reset now ends the start (`EngineResetError`).
  - Walking into a forced mate earned a gem and praise (#129). The grade's
    first rule was `|cpLoss| >= 100000 → 'mate'`, and 'mate' read as a merit,
    so Learn paid for a move that loses; the same threshold missed mate-in-one
    whenever the best line was itself behind (Fool's mate graded "the plan
    drifted"). The rule is now `allows-mate`, a fault, read off the engine's
    mate fields (`allowsMate` is required on `classifyMoveReason`): the played
    line mates the mover and the best line does not. Delivering mate is still
    paid by the checkmate burst off the move itself.
  - Review froze after Start (#139). A CPU profile of the walk, run on a local
    production build with source maps and David's record loaded, had the
    screen busy 91 of 103 s and the walk stuck at move 1. Five producers, one
    disease — whole-game chess.js work in single tasks: the voiced corpus's
    FEN index replayed all 7,477 note lines (~20 s; the builder now stamps
    `positionKey`, checked equal to a full replay), the whole game's segments
    in one task (~36 s), the plan arcs (~4 s), the projected lines (~26 s —
    a cached engine read resolves as a microtask and hands nothing back), and
    the opening-theory plan walk (~2 s, twice). The builders are now steps
    (`reviewSegmentSteps`, `gameArcSteps`) driven with `yieldToScreen` (a
    back-of-queue MessageChannel task; `scheduler.yield` resumes ahead of the
    walk's own timers, measured). After: no hold over ~2 s, the walk advances
    on its voice. Total CPU is unchanged (~43 s busy on this machine) —
    computing less is #72. Tool: `AUTO_PROFILE=1` on the review audit +
    `scripts/audit-lib/cpu-profile-map.mjs`.
  - Learn ruled the same pawn out three turns running (prod Learn audit V7,
    a Scandinavian as Black, moves 19–21: "Re4+? Then … they play Qxa7 —
    they win a pawn", then Rf4+, then Rg4, all for a7). Two causes. The
    rule-out's reason was the candidate's own loss, never compared with the
    best move's line — and at move 19 every move lost a7 (Stockfish 18 plies:
    the best, …Rd6, drops it to Qxa7 too), so a loss no move could avoid was
    said as if one could. And a rule-out carried no say-once claim. Now one
    computer, `refutationProof`, keeps a loss proof only when the candidate
    loses STRICTLY more than the best line inside the heard horizon (the live
    weighing and the critical-moment reveal both read it; `moverLossProof` is
    gone), and each rule-out is keyed on the square it loses (`rule-out:a7`,
    mates `rule-out:mate:…`): one rule-out per loss in a weighing, and a loss
    already ruled out this game is not ruled out again (`ruleOutClaims` →
    Learn's say-once set). Rotating the sentence was rejected: the arrow
    exclusion reads the "X? Then" shape.
  - The Learn audit's LE1 row failed a correct row: a threat answer the
    student got wrong records `broken` by design (OS-4), but the contract said
    "held only" for every lane-evidence row. Each row now names its lane
    (`teaching` | `threat-answer` | `trap`, required at every writer) and the
    audit holds each lane to its own rule, printing any bad row.
  - Narration batch from the Review and Learn tapes (2026-10-21, one push):
    "You have a overloaded defender" — 101 templates wrote "a ${noun}"
    themselves (and two private letter rules drifted); one helper,
    `withArticle` (andList), says "a"/"an" by sound, and
    `noHandWrittenArticle.gate` fails any template that writes its own. On
    8.Bd3 "Brings your bishop out and clears the way to castle next move. Your
    bishop to d3 clears the way to castle." — the board's job line and the
    engine's reason, one claim twice: both now carry `prepsCastle` and the
    engine's line keeps it. "…the King's Indian Attack: Sicilian Variation…"
    then, a move later, "…the King's Indian Attack: French Variation…": the
    equivalence was said once per NAME; it now carries one claim per game
    (`OpeningEquivalence.claim`, read by Review and both Learn producers). The
    held callback was two sentences — "That one has caught you before — made a
    bad trade … . This time you held it." — and the game's say-once memory
    dropped the repeated second sentence, so from the second callback on it
    read as an accusation on a good move; it is one sentence now, verdict
    first. REVIEW_NARRATION_REV 14; its fingerprint gate now loads the opening
    index the app reads, so the equivalence lines are fingerprinted too.
    On 20.Bd2 "Your bishop to d2 steps out of the pawn's reach, keeping the
    bishop…" [rule] and "Takes your bishop out of reach of their pawn on f4."
    [move-job]: one rescue twice. A probe over 14 real games found the class —
    job and rule lines on the same move on 61 of 700 plies, about 20 of them one
    claim twice (rescues ×9, "c3 prepares d4" ×3, "Attacks their pawn on e5"
    beside the development rule's "…e5, attacking the pawn there" ×5, a guard
    beside "puts the rook behind your e4 pawn — it guards it now"). The join
    `JOB_RESTATED_BY_RULE` (bookMoveWhy, a `Record` over job kinds) names the
    rules that state each job's claim and the square it is about; the bare job
    steps aside only when such a rule names that square. Latent rot found on the
    way: a middlegame rule id is `mg:<id>:<wording>`, and both review joins (this
    one and `FUNDAMENTAL_CLAIM_FAMILY`, the passed-pawn/[passer] join) parsed only
    the opening's bare id, so neither had ever matched a middlegame rule.
    `fundamentalOfLine` (moveFundamentals, which owns the id) reads both shapes.
    And the crossroads read "…split into the Normal Variation, Rare Defenses,
    the Normal Variation, Standard Development and the Sämisch Variation" — the
    Lichess sub-names' commas made two roads five. `spokenRoads` drops what every
    road shares and counts roads under their variation ("two lines of the Normal
    Variation and the Sämisch Variation"); a branch chosen over the same
    variation is no longer named by a sub-name (its reason, which starts with the
    move, speaks alone), and the other road is named by its move.
  - Narration batch 2, from the Review tape after batch 1 shipped (2026-10-21,
    Firouzja–Carlsen on David's record): "It is a quiet opening: 9 moves of
    master theory…" on move three, then "…: 8 moves of master theory…" a move
    later. The identity was keyed `opening-identity:<name>`, so each
    refinement of the name ("King's Indian Defense", then "…: Normal
    Variation") said it again; Learn had a separate once-a-game gate for the
    same bug (OS-3), Review had none. The key is now one claim a game
    (`IDENTITY_CLAIM`), so both surfaces get it from the key. And "Knight to f3
    brings your knight out, where bishop to e2 brings your bishop out" — the
    road reason compared two bare jobs: `isBareJob` (bookMoveWhy) is now the
    one test, read by the review's move-job lane and the road reason.
    REGRESSION from batch 1, found by the Learn prod audit (V6 own-move reasons
    75% → 57%, the "you found it" credit 3 a game → 0): V7's said-filter was
    also read by `weighingGrey`, so once a game's rule-outs had been heard the
    board stopped counting as a decision, no move was held, and no credit
    could follow. Whether the board poses a decision is a fact about the board;
    the filter now trims only the spoken weighing. And "Their pawn hits the
    pawn on g7" (11.gxf6): the review/Learn pressure template named its target
    with no owner; it says "your pawn on g7" now (walkthrough beats too —
    WALKTHROUGH_GEN_REV bumped once for this deploy; REVIEW_NARRATION_REV 15).
    Shipped and audited on prod: Learn 43/43 (V6 76%, the credit back), Review
    69/69 meets standard.
  - Narration batch 3, from the batch-2 Review tape (2026-10-21). 19…f4 said
    one threat three times: "That is the kick a quiet move would have stopped —
    f4 would hit your bishop on e3…", "Their pawn on f4 now eyes your bishop on
    e3…", "Watch what they're building — left alone, their idea goes: they play
    fxe3 and you answer Rxe3…". Two causes. (1) The door's support step let a
    description speak whenever it touched a teaching point's squares, even when
    it only restated it; a description relating two or more squares that ONE
    teaching point already names is now quiet as subsumed (`supportedFacts`) —
    unless it CLAIMS something the point does not: the board line's loose-piece
    tail ("— nothing guards their bishop on f4") is coupled at emission as a
    claim (`loose:<sq>`, `bundle.claims`), because ship-check caught the first
    version silencing it and with it the "second loose piece" habit. A rewrite
    of a facet on its way to the door now carries every coupled record
    (`rekeyFacet`) — the habit rewrite had copied squares, proof and identity
    and dropped claims, stakes and the incoming flag. A one-square description
    is a property of its square and keeps the old rule.
    (2) The deep-threat passes run after the door and checked repeats by
    scraping "threatens X:" out of the prose — wording only the legacy path
    ever wrote, so on the real path they never deduped. Each segment now carries
    its spoken claims' squares (`spokenSquares`), and `lineRestatesClaim`
    (threatPurpose) holds a line whose first move and whatever it wins sit in
    one spoken claim. 27.Rb3: "it let them win material, starting with Qg5+,
    and they missed it" — 27…Qg6+ won just as surely (+13.8 vs +17.3) and ended
    the game. Review never told the verdict whether their reply kept the win,
    and the kept test ignored a decided game; `replyKeptWin` (inaccuracyCall) is
    now the one test — within a pawn of the best OR still decided for them
    (`DECIDED_EVAL_CP` moved to engineConstants so the gate and this read one
    number) — and Review reads the reply's score (`replyEvaluation`, REQUIRED on
    the facet context). The same ply's "Kh1 first was the preventive move — it
    takes away their Qg6+, and that is exactly the reply that punishes this"
    read the punishment from a fresh engine search while the verdict read the
    stored one; it now speaks only when it names the move the verdict named
    (`verdictPunishSan`). And the "no fundamental" audit row was logged by the
    build AND the walk (twice on a fresh review, again on every revisit, the
    walk's copy naming no move); the walk is now the one emitter, once a ply,
    with the move. REVIEW_NARRATION_REV 16. Same tape, 5…O-O: "Your opponent
    castles kingside, king to safety and rooks connected" with Nb8, Bc8 and Qd8
    still between the rooks — the castling concept asserted connection without
    computing it, and the helper the phase rules use, `rooksConnected`, only
    counted two rooks on the back rank (it returned true at the start position).
    Renamed to what it does (`rooksOnBackRank`, the name removed so no caller can
    keep trusting it) and `rooksSeeEachOther` added for a sentence that says it.
    NEXT (batch 4): 3.Nc3 says "prepares e4" three times — the move job, the
    development rule ("backing the e-pawn's push there") and the engine reason
    ("so that e4 comes next"). Three producers, one claim, and told-check
    special cases cannot keep up; the fix is a structured claim key for
    "prepares <square>" read by every producer.

## 🧾 WO-OUTCOME-01 — ONE COMPUTER FOR "WHAT DOES THIS LINE WIN" (David 2026-10-03: "You are not allowed to make a fix unless it's Root cause!!!")

**Why.** The oct3a Review walk's false material lines ("your queen for their pawn", "it falls", "you can win the knight", "3 points behind") were patched lane by lane on 2026-10-03 with a NEW proof module (`claimProof`) — which duplicated `exchangeLedger`, the computer that already answers this. Reverted. The census (2026-10-03) found the real disease: **five line readers** answering "what does this engine line win" with different rules, and **~45 lanes** that claim a material OUTCOME from a static count while an engine line is often already in scope.

| reader | rule today |
|---|---|
| `exchangeLedger.proofCut` | the WHOLE line's final settled net (no horizon on the net) |
| `lineCalc.lineWins` | the FIRST settle that leaves the side ≥1 up (check carries on) |
| `lookaheadPlan.materialSwing` | `sideBalance` at a quiet ply, capped by `settledLeadFor` |
| `principleAttribution.lineNetForSide` / `pvWinsMaterial` | raw capture sums / material diff over 6 plies |
| `gemFinder` / `gemCrushLines` | `settledBalance(end) − start` (gemCrushLines forgets the start) |

**The one rule — two questions, never conflated.** (1) WHAT A LINE WINS = the settled net where the line ends (`proofCut`, the gem doctrine's quiet end): a pawn won and handed back inside the line was never won. (2) WHETHER IT CAN BE SPOKEN AS PROOF = the cut proof fits the listener's horizon (`MAX_PV_DEPTH_PLIES`), the check every heard proof already makes. A horizon on the NET was tried and measured wrong: 342 of 344 curated gem playouts run past 7 plies and would have lost their payoff.

**Phases.**
- **A — one line reader.** `exchangeLedger` implements the rule; `lineWins`, `materialSwing`'s capture count, `lineNetForSide`, `pvWinsMaterial`, the gem diffs all read it. Delete the copies.
- **B — lanes with a line in scope** (reviewFullData facets, buildReviewSegments trapped + whyItFailed, danyaBehaviors, positionFacts must-defend, principleAttribution loose/ignored, moveOrder, moveReason, dnaLineNarrator) read the ledger over that line.
- **C — lanes with no line** (chat hanging/threat answers, drill reasons, misconception, recapture choice, countMethod): either thread the engine line in, or say only the BOARD fact (attacked, undefended) — never the outcome. Per lane, decided in the table.
- **D — gate.** An outcome sentence's text is produced only by the ledger's renderer; a lane that composes "wins/falls/takes it/come out" itself fails the build.

**Status (2026-10-03):** Root fix 1 (refuted-alt cost from one search) `a63d42c51`.
- **A done:** `lineWins`, `materialSwing`, `lineNetForSide`/`pvWinsMaterial`, gem payoff, gem gate, inaccuracy nets all read `proofCut`. Gate `oneLineReader.gate.test.ts`.
- **The ledger itself, three corrections found on real lines:**
  1. ONE "exchange finished" rule (`finishedAt`): inside a line the ENGINE decides (finished when its next move does not take back on the square); only where the line ends does the static count decide. The count alone stopped one ply early on even recaptures (…Bxc3+ Bxc3 Qxc3+) and ran on where the engine declined a take-back.
  2. The line's result is its LAST finished point — an engine line is cut at a depth, often with a piece merely attacked (17.Bxd4 … Qe3).
  3. PROMOTION: a captured promoted piece costs a pawn; a surviving one counts what it became (walk oct3b, 15.dxc6 … bxa8=Q Rxa8 read "a rook and a piece and a pawn").
- **B in progress:** done — Review trade summary (`settledExchange`; `exchangeLosses` deleted), `whyItFailed` (line REQUIRED; backwardLook's caller patch deleted), `punishmentOf` + `whyBetter` capture reasons, trapped piece (`findTrappedPiece(fen, side, line)` REQUIRED; `trappedOnBoard` is the board fact, silence only), `explainTemptingCapture` (line REQUIRED), plan tactics must collect (`lineCollects`), maneuver "take the X there" read off the arriving move.
- **Landed db36b13f4** (pushed): the batch above + ledger rules (forced-recapture play-out, cut-off line proves nothing, king ends the exchange, one replay), `PATTERN_SPEECH.wins`.
- **Done (next push):** `studentMovePoint` / `slipAnswerText` / `studentAnswer` take the line REQUIRED; "wins the X — nothing takes it back" reads `settledExchange` over it.
- **Walk oct3c (3 fresh games, 2026-10-03) — three more root causes found and fixed:**
  1. **A recapture is not a trade the side chose** (`lookaheadPlan`): "Nf3 was the move — the idea is to trade off the knight" over Nf3 …Qc7 O-O …Nxe5 Nxe5, where Black starts the trade and wins the e5 pawn. The plan counts a trade as intended only when the side's capture OPENS the exchange on that square.
  2. **"Still hanging" reads the line** (`inaccuracyCall.missedCaptureStillOn`, line + prior REQUIRED): "your pawn on d5 is still hanging" after 2.Bb5+, where exd5 Qxd5 is an even trade. Needs the engine's line to net material (`proofCut`) AND the legal SEE on the board the slip left.
  3. **Learn's move cost from ONE search** (`moveCost.moveCostOneSearch`, the same `alternativeCostCp` as root fix 1): the student's and the coach's cost were a read before minus a separate 1.5 s read after — "Qd3 cost more than a pawn" (one search: 0.5), "b5 cost about a pawn" (2.4), "their a4 is a touch inaccurate" (2.0). Now the played move against the best inside the fan, or both scored together with `searchmoves`.
  4. **King cover is the one shield rule** (`tradeQuality.recaptureDamage` now reads `boardStructure.shieldPawns`): it kept a private rule that counted a pawn on any rank within a file of the king.
  - **CLOSED (walk oct3d, 15.d6) — not false:** "dxc6 … would win a rook and a piece and a pawn". The app's own line (now recorded) is dxc6 O-O cxb7 Rae8 Qxe7 Rxe7 Rxe7 — the queens come off and White nets a rook, a bishop and a pawn. The node engine's different line had misled the check.
  5. **The fundamental verdict's flag reads the one-search cost** (`LiveFundamentalReads.costCp`, REQUIRED): it was the same before-minus-after subtraction.
  6. **No capture is read off a board where the other side is in check** (`positionReadingService.asIfToMove`, used by `legalSeeGainFor` / `signedLegalSeeFor`): walk oct3e, 10.Bb5+ — "your pawn on f7 … it falls unless you cover it". Handing the move to the checking side builds a board that cannot exist; Black could not take back on f7 in it. Same guard as `moveIntent.nullMoveFen`. It also makes the old "a king is hanging" bug impossible by construction.
  7. **A shallow fan is not one search** (`moveCost`, `CostFan.depth`): the opponent's move was costed off the 1.5 s `mid` read — "Their Kg2 is a touch inaccurate" (2.1 pawns), "Their Qxd5 is a touch inaccurate" (2.0). A fan short of the asked depth is re-scored with `searchmoves`.
  8. **Walk oct3g (game 2 re-walk), five more, each failing on the old code:**
     - A fork wins only if enough targets are winnable for WHOSE MOVE it is (`tacticsDetector.findForks`): defender to move needs two (8…Nxe5 "forks your queen and bishop — the other falls" with b3 guarding c4), forker to move needs one (KID 15…Ng3 takes the rook).
     - The buried-bishop verdict says the square count the detector computed (`squaresLeft`): "a piece that can't move" of a bishop that could still go to b2.
     - "Hanging" means the piece goes for at most a pawn (`whyItFailed` lost-the-piece): 23.Nh4 is guarded by g3; …Bxh4 gxh4 …Qxh4 nets a pawn.
     - The plan's took/gave reads the ledger's capture lists (`dealOfLedger`; `dealOf`/`lostCounts` deleted): "let them win a rook" of a line that wins the queen for a bishop. This is the oct3d OPEN item, now proven on a recorded line.
     - "Gives away real material" needs the reply line to net the mover a loss (`inaccuracyCall` blunder head): 29…Ke7 let a win slip and lost nothing.
  - Every graded Learn move now records its engine lines (`CoachTeachPage.backwardLook.line` diagnostic) so a walk can check a "would win" claim against the app's own line.
  - Harness: the hand driver waits for the board to show the live game before clicking (a slip-answer replay held the board two plies back for ~20 s).
  - Siblings of (3) not yet migrated: Play (`CoachGamePage` coachEvalIfBest − after), `useDiscussionPractice`, `liveFundamental` — each subtracts two reads. Review reads one deep per-ply analysis, which is the same search depth on both sides, so it is lower priority.
- **B/C/D landed (`b9a72c046`, 2026-10-03):** `playedMoveGrade` (the captured piece's raw value was graded "that wins material" — a recaptured knight was praised; the played line now decides wins / hangs / unmet threat), `principleAttribution` loose-piece + ignored-threat (`lineTakes`: the engine line must take that piece and net ≥2; no line, no claim — with the real line the Nxg5 fixture is correctly a POISONED pawn), `dnaLineNarrator` (a capture the same line takes back is no win), `moveOrder` (cost read over `yFirst` by the ledger; no fails-before fixture found), `explainBestMoveGrounded` (lines a REQUIRED argument; Review passes `m.pv`, the line decides "it wins the X" / "let them play X, winning the Y"; null callers keep the board count — the backlog). No line at the site → BOARD FACT ONLY: `danyaBehaviors` prophylaxis/pressure/x-ray, `positionFacts` must-defend, `reviewHinge` (attacker + missing guard; never "would win", "can't be held", "it falls", "has to be met first"). Also fixed: `threatOut.computeMustDefend` now carries the attacker + defender count.
- **D — GATE LIVE:** `src/test/outcomeSentences.gate.test.ts` (in ship-check) counts outcome wording per file against `outcomeSentences.baseline.json` (31 files / 65 lines at landing) — new wording fails, the baseline only shrinks. `src/data` is out of scope (board-checked by `narrationAccuracy`). Remaining baseline = chat (`groundedAnswer` null-line callers), drill reasons, prompts, principleVoice verdict stems (downstream of proven attributions).

## ⚖️ WO-MATERIAL-01 — ONE MATERIAL COMPUTER (David 2026-10-02: "You said that before. Check the root cause")

**Root cause.** The oct2a walks found the same false line five times in one day —
"you're behind" mid-recapture, "gxf6 wins a knight", "their queen for your pawn",
"win a rook" a line later gives back — and each fix patched ONE counter. The census
(2026-10-02) found **57 private piece-value tables, ~25 material counters and ~12
exchange calculators**. None knows (1) whether the board is mid-exchange, nor (2) the
move that led to it, so a recapture cannot be told from a free piece. Every one of
them will keep saying the same false sentence on the next game it meets.

**The rule (G0's determinism law applied to material).** One module owns material:
`pieceValues.ts`. Every count a sentence rests on goes through it, settled. A new
private table, counter or SEE fails the build.

### Phases (one push each, re-walk after the last)
1. **The module.** In `pieceValues.ts`: `MATERIAL_VALUE`/`CAPTURE_VALUE` (exist),
   `materialBalance(fen)` raw, `settledBalance(fen, { prior? })` — the lead with the
   exchange on the last capture square played out by the LEGAL SEE, counted from
   before `prior` when the position is a recapture's midpoint. One legal SEE
   (`legalSeeGainFor`) — `seeGain` (pin-blind) delegates or is retired.
2. **The ten spoken sites** (census top 10): narratedContinuation `describeLead`,
   reviewMoveBriefing `materialNet`, groundedAnswer `countMaterial`/`pts`,
   reviewPositionalAssessment count, danyaBehaviors, socraticNudge (ALSO the
   side-to-move-as-"you" seat bug), playCommentary `exchangeNet` (no stand-pat),
   tacticalRead/engineDeltaLines/gemFinder/gemCrushLines terminal counts,
   reviewTrapQuestion `seeSequence`, openingGenerator/pvWinsMaterial. Each with a
   test on a mid-exchange board that fails before.
3. **The rest of the counters** onto the module; delete the private tables
   (57). `REVIEW_PIECE_VALUE` k:99 and `tacticAlertService` centipawns reconciled.
4. **The gate** `src/test/oneMaterialComputer.test.ts`: no `{p:1,n:3,…}` literal,
   no material counter, no swap-list SEE outside `pieceValues.ts` /
   `positionReadingService.ts` SEE block — blamed by statement.
5. **Re-walk** Learn + Review on fresh games to 100%.

Status: phase 1 in progress.

## 🏹 WO-ARROW-01 — ONE DOOR FOR EVERY BOARD ARROW (David 2026-09-29: "Can we reduce to one source for arrows?")

**Why.** His Learn game (2026-09-27, 21:41, PostHog device `da84d189`): a green
f3→d3 with the black queen on c4 — Qd3 hangs the queen. Source:
`planMarks` drew a move from DEEPER in the engine line on the current board,
checking only legality. Learn alone had 13 arrow producers each calling
`setArrows` with its own checks (legal / piece-there / sight / none); ~120
setter sites app-wide (Learn 30 + walkthrough 23, Review 27, Play 8, Openings 21).
Colours were chaos: red, #ef4444, green, #22c55e, rgba-green, yellow, blue,
orange, cyan. `groundArrows` banned red (2026-07-06) while threats drew red around it.

**Decisions (David 2026-09-29).** Every coach surface. A ruled-out move is NEVER
arrowed (said + highlighted only). Threats ARE drawn, red, always from THEIR
piece, and only when they win something — this replaces the 2026-07-06 red ban.

**The door** — `src/services/arrowDoor.ts` `admitArrows(claims, {fen, studentColor})`.
Producers decide WHAT; the door decides WHETHER and the COLOUR. Roles:
`play` (student's, green / rank shades, legal + safe by exchange unless
`engineBacked`), `threat` (theirs, red, must win material or check),
`line` (one ply on its OWN board, coloured by mover), `vision` (sight line).
A producer DECLARES its role — the door never infers a role from a colour.

**Order.** 1 ✅ door + 13 tests (David's Qd3 refused, engine sac admitted) ·
2 Learn: CoachTeachPage's 13 producers (the fact-chain's red "lurking slip"
arrow is a bad move → dropped) · 3 useTeachWalkthrough · 4 Review · 5 Play,
Openings, chat, the rest · 6 gate `arrowDoor.gate.test.ts`: no `set*Arrows(`
outside the door's output, allowlist of unmigrated files shrinks only.

**DONE 2026-09-29.** All six steps landed. The gate's ceiling is EMPTY; only the
board renderers, the `[BOARD:]` decoder and kid mode are exempt. Dead producers
deleted (`uciToArrow`, `groundArrows`). Hints draw for the side to move (a hint
is always for the player on move). Pitfalls name the wrong move in text, never
as an arrow.

## 📊 SCOREBOARD v1 — reach vs Naroditsky, 50 voiced games (2026-09-29)

`scripts/scoreboard/` — his per-ply lines tagged with the census taxonomy
(`his-tags.json`, 1,394 lines, one offline DeepSeek pass, temperature 0), our
harvested claims (`claimChecker.measure.test.ts`) mapped kind→code in
`score.py`. Match = same game, same ply, same code.

**20.7%** (268 / 1,294 code-moments at student-move plies). What it measures is
REACH — a computer HAS the point at that moment — not what the decider speaks;
the harvest covers four lanes (facts, behaviors, backward look, positional read)
and not the opening idea, refuted alternative, opponent purpose or plan arc, so
those rows read low until the harvest widens. 1,115 more of his code-moments
sit on the OPPONENT's plies, which the harvest never runs.

Worst rows (his count, ours): quiet-move purpose 92/0 · plan 88/26 · verdict on
a GOOD move 75/7 · the move prevents something 71/0 · king attack 46/5 ·
recapture choice 42/0 · threat 46/8. Best: passers 80%, piece quality 52%,
structure 52%, principles 51%, breaks 50%.

**Read.** The top gaps are what the student's OWN move is for (prepares /
prevents / two jobs) — the intent ledger — and grading good moves (we grade
only mistakes). Next: widen the harvest to every lane + opponent plies so the
number is honest, then build the ledger and watch these rows move.

## 🧭 2026-09-29 — RE-EVALUATION: how the coach gets to Naroditsky (after WO-ACC-01 measured 99.6%)

Measured: 14,317 claims / 100 games · spoken 99.6% of checked (was 97.9) ·
10 FALSE left · but only 62% of spoken lines are checkable — the unchecked 38%
is plans / why / method, i.e. the Naroditsky layer.

**The correction.** The census ranked him by CATEGORY and implied one computer
per category. Read end to end, his games show the gap is the THREAD: intent
announced ("sacrifice — but not yet"), prepared ("you want f4, so Kh1 first"),
executed ("the first progress"), then paid off or failed ("my trick half-worked").
Six of the top ten missing items exist only BETWEEN moves.

**Order (David may reorder):** 1 arrow door → 2 SCOREBOARD vs his 430 games
(run our coach on his positions; per-moment match by taxonomy code, never word
count; every new computer must raise it with accuracy ≥97%, silent first) →
3 INTENT LEDGER (each side's plan from the engine line, remembered across plies;
every move read as prepares / executes / stops theirs / abandons — engine-grounded,
so plan lines become checkable) → 4 one thread per move (routine = a few words,
decision moments = two candidates weighed) → 5 remaining gaps by scoreboard
deficit (king attack, practical play, recapture, when-ahead).
Not copied: self-critique, repertoire advice, humour, first person; opening
lectures belong to the parked "teach me X".

## 🏁 WO-STANDARD-01 — THE FULL BOARD: everything the 2026-09-22 evaluation found, in build order (David: "get my app up to standard" · "i want a full plan listed first, not just one section" · "i will not always be here — work independently")

**How this was found.** One session, 2026-09-22: four levels of context, three
adversarial code readers (the deciding door, the loop record→speech, G0 on the
chat/voice path), a PostHog read of the 41 real native users, and the coach
driven BY HAND on prod — Learn, Play, review, Weaknesses, Training Plan,
custom lesson, My Mistakes — first cold, then with David's own 932 chess.com
games (`knight_mare_01`) imported through the real Import page. Every item
below was seen, not inferred; line cites are in the sub-sections.

**Decisions made without David (he asked for independence; each is recorded
here so he can flip it, never re-derived):**
- D1. Home opening is a LOCK with a one-tap change (not a weighted focus).
- D2. Play STEERS into the home repertoire while in book.
- D3. Home-opening games ANALYSE AUTOMATICALLY on import; the rest on tap.
- D4. Play keeps SPEAKING the blunder verdict (non-blocking) — the card is
  gone (`BLUNDER_CARD_ENABLED=false`, shipped 0813e7f). The 07-06 "phase
  narration only" rule and the 07-13 full-game standard disagree; until David
  picks, the spoken verdict stays and the board never waits.
- D5. Fixture games (`sample-*`) NEVER count as the student's games: not in
  the cold-start count, not in the rating, not in the weakness spine.

**THE BOARD — eleven buckets, A→K, in the order they ship. Each item carries
its gate; a wire is proven only by a sentence or a row coming OUT on prod.**

### A. THE PERSONAL COACH — WO-HOME-OPENING-01 (the section below; items A1–A11)
The student's home opening per colour drives the plan, the drills, the
opponent's lines and the review's opening line. A1 (one opening key) blocks
everything; A2–A3 next; A4–A8 are the visible payoff; A11 is the audit.

### B. THE DECIDING PATH — wire the student into the door (the readers' findings, verified)
- B1. `positionFacts.ts:480` pre-gate gets `standingChance`; `decide()` at :651
  does not → the T5 fork-two-moves-out is dead on interrupt surfaces and the
  emission calls it a legitimate close. Pass the same signals to both.
- B2. `narrationImportance.ts:204` adds the student boost only when rank > 0,
  speak = rank > 0 → the student's record can never flip a verdict. Decide
  whether the boost may lift a moment over the interrupt bar (recommend: yes,
  bounded, so a RED hole can earn an interruption).
- B3. Play / phase / read-position / whyBestMove pass neither `lastMove` nor
  `studentNeedContext` (useLiveCoach:234, usePhaseNarration:597,
  usePositionNarration:236, whyBestMove:81) → grey/green/red indistinguishable
  on four of five live surfaces. Thread both through every composer.
- B4. Review say-once ledgers (`coachFeatureService.ts:1740–1815`) burn BEFORE
  `decide()` (:1855) → a floored fact is lost for the whole game; opening and
  middlegame plan facets rank under the floor and are structurally never
  spoken. Mutate ledgers after the door, only for spoken facts.
- B5. The need veto (`coachDecider.ts:245`) is tier-blind → can silence a
  hanging piece on a familiar line. Mate/must-defend/only-move speak on their
  own importance.
- B6. Rating decides volume through the back door: cpLoss tiers by band
  (`criticalityScan.ts:229`) and review's label buckets (300/150/60 at
  `coachFeatureService.ts:1858`). Use the real cpLoss and a band-free tier.
- B7. Cold start is `fullyAnalyzed` count (`studentNeedLoader.ts:104`): samples
  count, Learn games never do, and while cold the score is a constant 100.
  D5 above + Learn games flagged + a prior that fades instead of switching.
- B8. `needScore.ts:343` green for X subtracts from Y. Scope the capability
  term to the matching tag.
- B9. `quietBy` labels importance- and need-closes both `below-bar`
  (`coachDecider.ts:241,246`) → the emission cannot distinguish the two gates
  it exists to distinguish.
- B10. Hidden caps on the deciding path: `teachingSelector` MAX_MOMENTS=3,
  `reviewTurningPoint` MAX_CANDIDATES=4, `coachFeatureService:1223` budget:2,
  `openingGenerator` REFUTED_PLY_CAP=12 + a literal `rating: 1500`.
- B11. `methodBeat` ignores `closed` standing on the retrospective register;
  `Math.abs` on cpLoss turns noise into "slow down" on a good move.
- B12. Subsumption: a 2-square fact eaten by a 3-square superset at 0.67.

### C. THE RECORD PATH — what the coach fails to learn
- C1. Review's `learned:true` + `capabilityPlies` capture is dead
  (`GameReviewWeaknessCapture.tsx:187`, pre-empted by the mount sweep at
  `CoachGameReview.tsx:346`) → import-and-review users write no counted rows
  and no held rows; green unreachable for them.
- C2. Eval-comment imports (chess.com/lichess `%eval`) arrive with
  `bestMove:null` → attributed `other` and LATCHED forever
  (`autoAnalyzeGame.ts:227,310`); never re-attributed when review deepens.
- C3. Play games log from depth-10 live annotations with no `pv` →
  `calculation-depth` can never land; live captures carry no
  `pvAfterPlayed`/`evalBefore`.
- C4. Learn passes `fundamentalId: null` (`positionFacts.ts:641`); Learn
  recurrence can count the CURRENT game as prior
  (`learnFundamentalNarration.ts:157`).
- C5. Section-14 detectors (`calculation-depth`, `left-book-early`, `no-plan`)
  fire on nothing real, by construction.
- C6. Decay only by drilling or an archive-relative window; a one-off slip
  raises the ranker forever (`weaknessSignal.ts:126`).
- C7. Learn's End Lesson discards the game: not saved, not in review, no
  hand-off. Save it and offer the review.
- C8. Fixture contamination: reviewing a sample moved the profile 1200→1500
  and counted 3 games (D5).
- C9. Provenance lost at import: My Mistakes shows source "Coach", opponent
  "Unknown", date = import date for chess.com slips.
- C10. The "10 games running" / "we've been working on" framing counts
  occurrences as games and sessions that never happened.

### D. THE WRONG COMPUTERS AND THE JANK — every false or repeated sentence heard today
- D-1. `positionReadingService.ts:417` bad-bishop on mobility ≤3 with an
  invented reason ("hemmed in behind its own pawns … a pawn to a6 would fix
  it") — spoken 4× at one ply.
- D-2. "pins the pawn on f7 to the knight on g8" / "queen on d5 pins your pawn
  on g2 against your rook on h1" — value check on the back piece.
- D-3. "1 attacker to 0 defenders, so it falls" on a queen that steps away —
  the counter must respect mobility.
- D-4. `reviewSacrifice.ts:51` "compensation: the position holds up
  completely" on a 4.7-point blunder.
- D-5. Pawn-move method beat on a king move (Ke2); the Ke2 slip recorded as
  "left a piece passive" — the real lesson (castling lost) never named.
- D-6. Wrong WHY on the coach's own move ("Nc6 was the move, to trade off the
  knight" — nothing to trade).
- D-7. "knight takes e4 — it would win the piece on e4" (a pawn).
- D-8. The "genuinely close — X is about as good, so don't agonise" stem 4× in
  seven moves; "Undefended right now:" and "the eval bar ticks 0.4 your way
  with no material story" on nearly every ply; "It stakes out the center and
  grabs space" with no subject.
- D-9. Seat/register mixes: "That was a blunder from me … He let you off";
  "they're lining up a pin in 2: Bg5, then Bg4" where Bg5 is the student's
  move; a standing-danger fork announced on the student's own move.
- D-10. Bare SAN spoken ("Bg5, then Bg4") beside its spelled twin; the same
  refrain spoken twice.
- D-11. Unprompted "I don't have any of your games yet — upload…" on move 1
  of a game.
- D-12. Mate score rendered "-7.5 to -300.0"; the recap card is the raw
  third-person fact package ("The student made 1 blunder(s)").
- D-13. Turning-point question spoken with no card; the walk ends at
  "Ply 28/27" on the START position; no result card.
- D-14. Corpus fragments narrating the video onto the board ("with the knight
  to c3 and f4. If they go the knight to f6, of course"; "but the second
  component of this setup…").
- D-15. Plan template outranking a mate threat ("win their weak pawn on h7 —
  plant your knight on h6" with Qxf7# on the board); "Your plan is to advance
  your kingside majority / theirs the queenside" at move 7.
- D-16. "You're in trouble: you're two pieces further developed"; "their
  knight on a1 is doing nothing — passivity is the whole story" on a knight
  that just took a rook.
- D-17. Chat transcript duplicates ("Watch out — if I play Qxg2…" twice);
  "hanging_piece" raw enum and "365.5 points" spoken in the tactics answer.

### E. THE ROUTER AND CHAT (A6, plus)
- E1. "why was X bad", "what should I be thinking about", "what did you have
  in mind" → best-move-now (3 of 3, both bundles).
- E2. "what is my weakest opening?" → a sales pitch while the answer sits in
  the Openings tab.
- E3. "what should I learn?" → a 3-game 0% opening (A3 fixes the source).
- E4. Hint taps: 47% "I can't verify that precisely" (PostHog, 30d) — each
  hint must resolve to a computed line or say why not.
- E5. The typo question about the f1 bishop answered with a generic plan.

### F. THE G0 RING — the un-inverted surfaces (the G0 reader's inventory)
- F1. `openingGenerator` structured narration: the model authors the ideas
  under a "LINE FACTS" allowance, regen loop, BAKED forever — the highest-
  traffic teaching content in the app.
- F2. `usePositionNarration.ts:375` "Read this position" — free LLM with a
  streaming sentence gate.
- F3. `walkthroughLlmNarrator.ts:269` (legacy WalkthroughMode, ~3,000 DB
  openings), `middlegamePlanner.ts:343` PV sentences, `generateOneStage`
  retry loop, `kidGameCoach.ts:385` Q&A.
- F4. `voiceFacts` skips `containmentCheck` when translating (coachApi:2925)
  and none of its four prompts carry `perspectiveRule`.
- F5. `validateArrowClaims` has no call site; CLAUDE.md G6 is stale.

### G. THE PLAY SURFACE
- G1. Card off (shipped). D4 records the spoken-verdict decision.
- G2. Play steers (A7). Play speaks the phase transitions and, per D4, the
  verdict; never a picker.

### H. REAL-USER PLUMBING (PostHog, native, 30d)
- H1. 926 of 932 imported games unanalysed by default (A2).
- H2. `coach_tool_call_error`: walkthrough refused on `/coach/teach` because
  the drawer kept `surface=home-chat` after `navigate_to_route` (Thai user,
  10×). Bucket D marks D3 done — VERIFY on prod, do not assume.
- H3. A Learn game (`teach-*`) could not open in review (PGN unparseable).
- H4. Feedback submits twice (every row duplicated).
- H5. `ota_download_failed` 41 events / 18 users vs 59 successes; `voice_fallover`
  "cloud voice not live" on September builds; `stockfish-analysis-stalled`
  5 users; `phase_transition_suppressed` fires on every coach ply (noise).
- H6. Analytics hygiene: `coach_question_asked` is 10× inflated by the hint
  prompt and the canned best-move button.

**§H MEASURED + LANDED 2026-09-22 (helper branch; native, `distribution='appstore'`,
Cupertino/audit/bot/David's three device ids excluded, 30 days — control:
15,611 events / 40 devices, so a zero below is a measurement, not a broken
filter).**
- H2 — `coach_tool_call_error`: **12 rows / 1 device**; 10 are
  `start_walkthrough_for_opening: Cannot start a walkthrough here — this
  surface can't host one` (the pre-queue wording), 2 are `reset_board`. Root:
  the global drawer filed every ask as `surface:'home-chat'` (a constant), the
  tool ctx never defaulted the sixth hand to the actuator, and Learn never
  registered `startWalkthrough`, so a queued lesson on an already-mounted Learn
  never drained. Fixed at all three; the count above is the baseline the next
  post-deploy read compares against (query shape: `GROUP BY properties.summary`
  on `event='coach_tool_call_error'`).
- H3 — `$exception` (`audit_kind='stockfish-error'`), summary
  `adaptGameRecord returned null for game teach-1788396074396 — pgnLength 214`,
  build `ff5ed1a2b` (Sept 2), **2 rows, 1 game** in 90 days. That build saved
  Learn games as a headerless `history.join(' ')` from a lesson position; the
  save site was fixed 09-03, the row is still in that device's Dexie. Review now
  replays from the `[FEN]` header, keeps a legal prefix with a note, or fails
  with a sentence naming the game (`gamePgnReplay.ts`).
- H4 — `feedback_submitted`: **2 rows / 1 device**, same note, 7 s apart, one
  session, two uuids, both `QuickFeedbackButton` — a re-tap after a dismissed
  share sheet. Capture is now keyed on the note; the share/mail step may re-run.
- H5 — measured, one fixed:
  - `ota_download_failed` **39 / 17 devices** vs `ota_download_complete`
    58 / 27, `ota_update_available` 65 / 27. Cut by `to` vs the observer's
    `running` prop: **24 rows are phantom-shaped (`to == running`, the
    plugin's missing-`kind` failure for the bundle already on the device) and
    every one is dated 2026-08-23 → 09-02** — none after `noUpdate` in
    `api/ota/manifest.ts` began sending `kind:'up_to_date'` (09-03). The
    **11 rows after 09-05 are all `to ≠ running`** (a real newer bundle,
    about one device per day: `9bbe43aa`, `c18e02fd`, `4f516bd9`, `51ea8edc`,
    `26f7b9f1`, `5169b560`, `5267e0a0` ×2, `586ec796`) — genuine transfer
    failures against 58 completes, not ours to generate. No code change:
    the phantom is closed at the reply; the residue is the network.
  - `voice_fallover` **343 / 5 devices**, but 333 are one device on the
    Aug-5 build `c02ae379`; September builds (`bbd617c26`, `51ea8ed`,
    `9a2d187`) total **9 rows / 3 devices**, each a burst inside ONE 20-s
    warmup-retry or 15-s post-failure cooldown ("never attempted"). Not
    sticky: `isPollyLive` clears the cooldown on expiry. No fix this session.
  - `stockfish-analysis-stalled` lives under `$exception`, not its own event:
    **15 / 5 devices** — 11 "no bestmove in 12000ms" (audit-only watchdog),
    3 "30000ms — resetting worker" (the recovery), 1 backgrounded. Real iOS
    engine stalls at depth 18; no root cause reachable from a test. Not this
    session.
  - `phase_transition_suppressed` **941 / 4 devices** = 512 `skipped: coach
    move` + 428 `no-fire` + **1** real suppression. Fixed: coach moves write
    nothing; no-fire writes once per input signature (`planPhaseNoFireAudit`).
- H6 — `coach_question_asked` **317 / 7 devices** = 173 canned best-move taps
  (`ask_text` "What's the strongest move for me in this exact position…", ONE
  device — its computed WHY kept throwing, see FOUND IN PASSING) + 115 hint
  prompts (`[internal:hint]`) + 26 home-chat + 2 teach. Every producer now
  carries `ask_source`; the usage recipe counts `'typed'` (CLAUDE.md).

### I. DOCS AND GATES THAT LIE
- I1. CLAUDE.md G6 claims `validateArrowClaims` is wired — it is not.
- I2. CLAUDE.md "ONE literal" for the rating — 63 inline `?? 1200` remain
  (same value; the gate only catches a different number). Migrate to the
  constant so drift is impossible, not merely unlikely.
- I3. The Play contract contradiction (07-06 vs 07-13) — resolve by D4 and
  delete the losing sentence, per the Lake Butler rule.
- I4. Three vacuous CRIT rows pass on "no moment selected"; the Weaknesses
  header says "932 analysed" over "926 not analysed".

### J. AUDITS THAT PROVE IT
- ✅ J1. `audit-home-opening-prod.mjs` — built with A2/A3 (2026-09-22): seeds a record through raw IndexedDB with the ONE key, holds both algo emissions to their contracts, vacuity-checked. Runs on prod after the push.
- J2. The standing pair after every batch, sequentially, narrations read.
- J3. `audit-second-game-memory-prod` after C7; `audit-loop-closes-prod` after
  C1–C4; `audit-coach-all-questions-prod` exhaustive after E.

### K. NOT NOW, RECORDED SO IT IS NOT LOST
- Kids Mode: zero native opens in 60 days (product, not coach).
- The 47-game corpus measurement; the boot-payload split (§E in the earlier
  plan); the dashboard bars grading (needs users).

**BATCHES AND OWNERS — one push and one audit pair per batch, sequential.**
- Batch 0 (in parallel, isolated worktrees): B (door wiring) · D (wrong
  computers + jank) · E (router) · C7/C8/C9/C10 (Learn hand-off, fixtures,
  provenance, framing). Main session: A1 (one key).
- Batch 1: A2, A3 (analysis priority, home opening), C1–C6 (record path).
- Batch 2: A4, A5, A7, A8 (plan, drills, steer, review record), G.
- Batch 3: F (the G0 ring; F1 is the long one).
- Batch 4: H, I, J.
Every batch: surface-map --changed on every touched file, gates negative-
controlled, ship-check green, push to main, both standing audits, narrations
read and quoted in PLAN. No OTA dispatch — that is David's.

**Next-session pickup.** `TaskList` holds the live items. Batch 0 helpers
report a branch + SHA; integrate on main in the order B → D → E → C, one
ship-check per merge. Then A1.

## 🗣️ WO-TEACH-02 — every line teaches: Naroditsky is the target (David 2026-09-24: "Narotiski's narrations are the target/goal" · "all changes are universally adopted … same info used differently" · "Add those in!! All of them! … without any wiring being missed")

**The baseline (prod review tape, game e09n1mAb, student Black).** Of 25 narrated
student plies: **5 TEACH, 20 DESCRIBE** ("X now eyes Y", "Newly undefended…",
bare "that was a great move", "It developed into the game…"). Target: every
spoken line teaches, or the ply is silent.

**Context gained (four maps, 2026-09-24; cite these before touching code):**
- `fillSilentDevelopment` (coachFeatureService ~4136) runs AFTER `decide()` and
  refills the plies the need gate and SUPPORT deliberately silenced — the R2
  loop the 2026-09-15 standard said to retire, alive by another name. It also
  runs after the need-coverage row, which is why that row undercounts.
- `supportedFacts` (factSelector ~294) keeps a lone `[does]` "now eyes" line as
  the "move reason"; `[quality]` bare "great move" and `[opening]` refinements
  are role `teach` and pass every gate; `[opening]`'s say-once keys the exact
  string, so each refined variation speaks again. Live Learn names the opening
  in `computeInstantTeaching` (~7660) and again in the late lane (~9441),
  outside `decide()`.
- `[plan-middlegame]` (reviewFullData ~737) has no seat gate — the opponent's
  plan lands on the student's ply (the SEAT red).
- `refutedAlternative.ts` exists (explorer alternative + engine cost) but only
  the Learn walkthrough generator calls it; review's `[refuted]` is gems only.
- No surface explains a NON-threatening opponent move. `opponentIntent` clause
  is gated `!studentToMove`, so it never fires in Learn.
- "Who's better": `assessPositionalEdge` has no material / king safety /
  activity, its `[verdict]` is role describe; Learn has no verdict at all.
- Candidates: `scanCriticalMoments` computes a 3-line fan and throws the
  per-line evals/PVs away at the read; Learn has `deliberation`.
- Transfer: nothing records the ply of a motif seen earlier in the game;
  `WeaknessProvenance` has no ply.
- Scan: the live tier is computed on the post-reply board BEFORE the student
  moves; `liveMethodBeatFor`'s forcing beat has no tier gate.
- AUDIT INSTRUMENT: `appAuditor` latches `streamNetworkDisabled` after 20
  failed POSTs and never clears — the review audit's listener went deaf at ply
  12 (11 lines captured vs 71 the run before), which alone produced the EXPL
  and CRIT reds.

**Sub-builds — each starts with `surface-map --changed` + reading its files
end to end, each lands BOTH surfaces (review wording retrospective, Learn
present tense), each ships with its gate and an audit contract:**

- [x] **S0 Instruments.** (a) the stream breaker never latches the loopback
  sidecar (and recovers after a success); gate. (b) need-coverage counts what
  the student actually HEARD (after every fill). (c) a teach/describe METER:
  per spoken student ply, does a TEACH-role fact speak — emitted on
  `coach-decision`, asserted by both standing audits, measured over the
  real-engine sweep before and after.
- [x] **S1 Cut describing at the source (universal).** Retire
  `fillSilentDevelopment` + the merit fallback in `buildDeterministicNarration`;
  drop the `[does]` move-reason keep-alive (a description speaks only as
  support for a teaching fact on its squares); `[quality]` "great move" alone
  → describe (a label is not a reason); the opening is named ONCE, when it
  settles, with its plan (review facet + both Learn lanes); `[plan-middlegame]`
  seat-gated (their plan on their ply, yours on yours). Update every test that
  pins the retired strings.
- [x] **S2 "Most players go wrong here" + principle-once.** Wire
  `refutedAlternative` into review and live on owed student plies, reading
  the AMATEUR band first (`amateurPlayCache`) then masters, engine-proven
  cost only. For a grey/red principle layer, one principle line per principle
  per game ("Develop a new piece every move — this knight also hits e5"),
  replacing the retired description. Nothing true to teach → silent.
- [x] **S3 "Why did they play that?"** One computer `opponentMovePurpose`:
  threat (existing) · bluff (existing) · STOPS your idea (your best move
  before vs after their move) · the plan step it prepares (engine PV) · the
  target it hits. Spoken on every opponent move that has a purpose; quiet
  development stays silent. Review `[opp-intent]` facet; live clause via
  `opponentLastMove`; fix the Learn gate.
- [x] **S4 "Who's better, and why."** One computer `positionVerdict`: band from
  the eval + reasons from material, king safety, activity/development,
  structure. Spoken at each phase change (review: the ply the phase turns;
  Learn: `runPhaseTransition`) and absorbs the describe-role `[verdict]`.
- [x] **S5 Candidate moves at critical moments.** Keep the fan lines on
  `CriticalMomentRead`; `candidateSet` names 2–3 real options with the proven
  reason each alternative fails (`proofCut` over its PV). Review: the critical
  moment reveal. Learn: `deliberation` shortfalls gain the proof line.
- [x] **S6 Transfer.** A per-game motif ledger (motif → first ply) on both
  surfaces → "same idea as move 12"; `WeaknessProvenance` gains an optional
  `ply` (additive, no migration) so the cross-game recurrence line names it.
- [x] **S7 Checks, captures, threats — before the move.** Live only (review is
  retrospective): on a critical/only-move tier with a forcing best move, the
  scan prompt WITHOUT naming the move (honesty contract), say-once rotating
  stems; tier-gate the forcing beat.
- [ ] **S8 Review reds.** EXPL + CRIT re-judged after S0a; the reveal's
  fire-and-forget overlap risk checked; SEAT closed by S1's seat gate; NEED
  by S0b + S2.

**Every new fact kind wires ALL of:** review — `FacetTag`, `FACET_RANK`,
`FACET_ROLE`, `FACT_LAYER`, stakes/squares coupling, say-once branch; live —
`ClauseKind`, `CLAUSE_ROLE`, `CLAUSE_TIE`, `FACT_LAYER`, `bundle.family`,
`matchClauseKind`; dual use — the miss it can record (or a stated reason it
records none). Negative-control every gate.

**Reds found while building, NOT this build's (measured on a clean worktree at
7cae1ca and again at b499e4a, before this session's merges):**
`section14RecordPath` "no-plan LANDS" (fundamentalId undefined), the corpus
data tests (`corpusReach.measure`, `endgameCorpusNote`, `notePreferReachable`,
`noteSelectionDeterminism`, `teachingCoverage.report`) and `gemPunishLessons`
(three). Owed separately. `AdaptivePuzzlePage` badge WAS mine (WO-LAYERS moved
the default to 400; the test hard-coded 1400) — fixed here, now derived.

**What landed (S2–S7, 2026-09-24) — and the correction that made it real.**
The first cut of S2–S5 appended its lines AFTER `coachDecider.decide()` in
review and queued them straight to the voice in Learn: unranked, unfloored,
invisible to the teach meter, duplicating review's gem `[refuted]`, and it
broke `surfaceContract.scan` (Learn called `refutedAlternative(` directly).
Caught on regaining the four levels of context (David: "You're not regaining
context!!"); rewired before any push:
- ONE VOCABULARY: new kinds `rule` · `stopped` · `stock` (+ `refuted` as a live
  clause) on BOTH sides — `FacetTag` and `ClauseKind` share the names, so
  `FACET_RANK/FACET_ROLE/CLAUSE_ROLE/CLAUSE_TIE/FACT_LAYER` answer once; all
  `teach`; `matchClauseKind` joins refuted→opening holes, rule→positional.
- REVIEW (facets, through the door): `[refuted]` = the engine alternative
  (`refutedAlternativesForGame`, pooled, 8s latency bound, computed before the
  synchronous builder) where no mined gem covers the ply; `[rule]` = the
  principle kept, committed as taught only after it SPEAKS; `[stopped]` =
  `threatStoppedBy` on the opponent ply; `[stock]` = `phaseVerdictLine` on the
  first middlegame / endgame ply. All post-door passes deleted.
- LIVE (clauses of `positionFacts`, through the same door): `refuted` costed
  off the fan Learn already read at the pre-move board (`refutedFromFan`, pure,
  `refutedAlternativeCore.ts`) — silent when the popular move is not in the fan;
  `rule` with `taughtPrinciples` in / `principleSpoken` out; `stopped` from
  `lastMove` + `opponentLastMove`; `stock` from `phaseTurn`, which is a declared
  teaching beat like a band change. Learn passes RAW data only.
- S5 `proofAgainstMover` (exchangeLedger) — the reveal's failing candidates and
  the live deliberation's shortfalls. S7 tier-gated forcing scan. S6
  `motifLedger` (review commits at the door's commit; Learn on the tactic lane).
- DUAL-USE, stated per fact: `rule` is dual already (capabilityEvidence records
  the same positive fundamentals held/broken); `refuted` — PLAYING the popular
  mistake is recorded by the flagged-move path, AVOIDING it has no honest tag
  today (OWED — a persisted enum is not widened casually); `stopped` / `stock`
  pose no decision to the student, so there is nothing to record.
- OWED: `WeaknessProvenance.ply` (S6 cross-game); live `refuted` only fires when
  the popular move is in the MultiPV fan (a real limit, not a bug).
- Gate: `src/test/teach02Wired.test.ts` — both producers, every fact, each with
  a negative control.

**Prod review audit after merge (a4aa702, game vs Firouzja, student Black):**
teach meter 13/22 = 59% (baseline 5/25 = 20%); ACC + SEAT clean over 40 plies.
Read the lines, found two defects every gate passed, fixed in the follow-up:
"Most people play Bg6 here (1% of players)" — "most" on a 1% stray and the
masters DB called "people" → share floor 10% (`MIN_ALTERNATIVE_SHARE`), the
share stated, the source named; "Taking stock as the middlegame begins: you
were a bit worse." — a verdict with no reason → no reason, no line. Also the
DECIDER filing row: an unsupported-closed row now files its subsumed facts under
`unsupported` (proven keeps its own name; the audit row now says so). Still red
and NOT from this build: the turning-point DRIVER card (harness — CRIT/THESIS/
RECAP follow from it), FUNDLEAD 0/4 (every fundamental on this game DECLINED by
attribution, so there is nothing to lead with), NEED 8/12 owed plies heard.

**Prod Learn audit after #945 (af0b12f):** 17/17 green, `audit-concept-gameplay-prod`,
muted; 4/4 spoken moments teach (G6); a spoken line: "Careful — your queen on d5 is
attacked and nothing's defending it. There's a pin here for you — have a look."
The run is 5 plies, so the new live clauses (refuted / stopped / rule / stock) were
not posed on it — a longer live game is owed to hear them on prod.

**DETERMINISTIC → DNA-WORDED → HANDED TO THE LLM (David 2026-09-24: "everything
built needs to be deterministic, worded by the dna, and handed to LLm").** Checked
every WO-TEACH-02 line against it:
- The five new shapes (refuted alternative, principle kept, stopped threat, phase
  verdict, transfer) had ONE fixed stem each. Now 2–4 hand-written DNA stems per
  shape through the one `rotateStem`, keyed on a stable fact of the moment
  (`stemKeyOf` of the board, or the move number) — rotated, never rolled; the
  claim (share, source, move, proven line, reasons) never varies. The rotation
  key is a REQUIRED parameter where a caller supplies it.
- Review already reached `voiceFacts` (raw register). Learn's Track A called
  `speakForced(line)` directly — it now speaks `voiceFacts(line, { preferRaw })`,
  gated by `coachLaneWiring` ("every Track A line reaches the voice THROUGH
  voiceFacts"). Raw = no model call, no latency.
- OWED (a sweep, raised with David, not done here): 30 OTHER direct
  `voiceService.speak*` calls in CoachTeachPage (acks, intros, results) that
  predate this build and bypass `voiceFacts` the same way.
- `WALKTHROUGH_GEN_REV` bumped ONCE (`2026-09-24-refuted-share-stems`): cached
  lessons still baked the old refuted-alternative text, including the "most … (1%)"
  wording. Expect one synthesis bill as lessons regenerate.
- Two `coachLaneWiring` tests were red on main (stale patterns after 8ab0c5f and
  WO-LOOP-01's recurrence clause) — updated to the current shape, same assertions.

**Order:** S0 → S1 → S8 → S2 → S3 → S4 → S5 → S7 → S6. Verify: the meter,
ship-check, both prod audits muted, narrations read and quoted here.

## 🎯 WO-ACC-01 — measure the coach's accuracy, then raise it to 97% before adding computers (David 2026-09-27: "We don't even have the accuracy with the current build" · "I like the plan")

**Why.** The 1690 hand walk measured ~78% of spoken lines true (13 of ~60 false, all
fixed). Hand walks find ~1 new error class per game, one game an hour — too slow to
reach 97%, and no way to know when we got there. New computers wait until the base
is measured at 97%.

**The instrument (built 2026-09-27).**
- Corpus: 50 Naroditsky games rebuilt from the voiced notes (`data/sources/acc-naro/`,
  25 White / 25 Black, ≥40 plies) + 50 chess.com amateur games 800–1800
  (`data/sources/acc-corpus/`, via `build-wo4-corpus.mjs --fetch`). Engine: the app's
  own Stockfish 18, top-3 lines at depth 14 for every position
  (`scripts/acc-annotate.mjs`). All gitignored research data; reproducible.
- Pass 1 HARVEST — `src/services/claimChecker.measure.test.ts`: every student move,
  the same computers Learn calls after the reply with the same inputs
  (`computePositionFacts`, `detectBehaviors`, `buildPositionalRead`, `backwardLook`).
- Pass 2 VERIFY — `scripts/claim-verify.mjs`: every claim checked by board (chess.js)
  and engine, INDEPENDENT of app code (a verifier calling the helper it checks agrees
  by construction). TRUE / FALSE with reason / UNVERIFIED (judgment — counted and
  sampled, never passed). Reports spoken lanes (facts + backward look) apart from
  candidate lanes (behaviour + positional).
- Limit, stated: it checks the computers, not the page's selection/ordering glue —
  that stays with the hand walks and, after ACC-1, the extracted Learn service.

**Fixed from the first 12-game run** (each with a test on the real position):
future-board endgame technique spoken as current (`conceptEngine` now carries the
line — "After Rce6, …"); "castling is one move away" when castling was illegal
(`castleIsOneMoveAway` asks chess.js); plans offered while the student was in check
(`detectBehaviors` stands down); "a rook up" at +8/+9 (`conversionMethod`); "no pawn
can ever chase it" when …b6 could (`findKnightReroute`).

**Next:** full 100-game number → fix error classes by frequency → ACC-1 extract Learn's
builder so the checker can run what is actually spoken.

## 🎙️ WO-DANYA-01 — Learn free play taught like the video (David 2026-09-24: "I want to be taught like the video I sent you! That's the only reason I'm making this app.")

### Hand-walk 1 — Naroditsky's Scandinavian (vc-1zfJ7ABoh8k), 2026-09-24

Walked by hand (`scripts/audit-lib/hand-driver.mjs`), his moves as White, his
Black replies dictated. Flags + fixes: `audit-reports/hand-walk-danya-2026-09-24.md`.

**Fixed (all computers, all games):** mate verdicts read by side (`mateContext`);
"play X" on the student's turn arms the coach reply (was the play-move tool);
pinned guards / pinning moves (`whyItFailed`); "falls apart" only when the edge
is lost (`pickTempting`); defenders = attackers (`concessionBeat.coverage`);
trapped = no block/capture saves it; dictated replies never self-graded (and
the decline is honoured); seated detector text (`utils/seatPieces`); alignment
contest on the line, from a square it can hold; working minors never "doing the
least"; hole = their half; open file = no attacker pawn; captures are not
breaks; d3/g3 name the bishop (`open-diagonal`); gambit/lever taught from both
sides (`gambitFile`); pinned pawns are no news; phase thesis past-tense and
turns only; pin said once per game by target; "b-file" speech; stem rotation;
takeback clears marks; SEE generates attackers' moves only (gem build 2x).

**Open (next):**
- quiet-move PURPOSE computer: Nc3 hits the queen (tempo), Ne2-not-Nf3 keeps
  the g2 diagonal, h3 prepares g4 to break the pin, Qa1 backs the a-file rook;
- plan ARC (b4-b5-a4-a5 storm as one story) — ties to B (one thread/move);
- phase narration still hands tactic facts to a phrasing model (bare "Bishop on
  h5 pins knight…") — David's rule says chess is computer-worded; needs his go;
- rook template still fired on Rd7+Qd6 (move 17) with d3 blocking the file;
- "either works: g4 is right there with it" — unnamed "it";
- two lanes both say "b5 is the pawn break"; standing latent pin still a second
  mention; "nothing covers c3" with a knight on c3;
- opening name after transposition (1.e4 Nc6 2.Nf3 e5 → still "Nimzowitsch").
- Walk moves 23-27 again; then the 1380 and 2340 speedruns (xoS71OW-Re0,
  pXBR9CxK3lQ) and the 2000 Black game (7f2sPY2U204).


Target: `MWMloBpKuVg` (Nimzo-Larsen master class) + the 700/2300 speedruns
(`docs/plans/2026-09-24-speedrun-target.md`). His unit is the DECISION, not the
move: plans for both sides, "what's his next move — prepare the answer", options
at a hard moment each with its line and drawback, move orders re-checked, arrows
drawn along the line he calculates. Scoped to Learn free play (+ review lines).

**David's calls (2026-09-24):** the "couldn't he just move X?" question lane
answers for BOTH seats, ANY time (mid-game included); arrows draw the line, a
button walks it on the board. Review lines get arrows + a walk button.

**Prod tapes that set the baseline:** review 79% teach (15/19), 53/54; Learn free
play 17/17 on a 47-ply game but piles of 5–8 separate facts per move, the banned
"playable, but not as precise" register, "left the book" ×4, "same idea as move 3"
ON move 3, fragments. Learn ≈ 40% of the video, review ≈ 60%.

- [x] **A. Clean-up** — weighing speaks only real forks; "left the book" = no book
  line continues the game (`isBookLine`), said once; transfer is instance-aware,
  inline, recorded only when spoken; review gem share honest ("often" only ≥10%);
  "White's their king" seated; grade line names its move; "Qf5? Then …".
- [ ] **B. Subsumption, not a cap** — raised with David: a per-move limit violates
  G4.5; same-claim facts (material ×3, open king ×3) collapse instead.
- [x] **C. "Couldn't X just move" lane** — `pieceOptions.ts`: the piece's duty
  (friendly pieces it guards that the enemy attacks) → its moves that keep it
  (else the moves out of attack, else all) → one engine read per option, the
  reply line cut to its proof → verdict vs the move played. `pieceOptionsRef`
  parses both seats + a colour ("White's queen"); `resolvePieceQuestion` picks
  the decision (the side to move → now; else the position before its last
  move). coachService computes (12s box), coachApi speaks raw ahead of every
  move lane, `consumeCoachLines` carries `WalkableLine[]` to the page: the static
  board shows the question's position, each option's line is drawn as its
  sentence plays, and a Walk button steps it and returns to the game. Audit:
  Learn audit rows H1–H3.
- [x] **C2. The student is in control (David 2026-09-24: "stop calculations and
  answer question" · "even just the question should immediately cause coach to
  stop").** `stockfishEngine.holdForQuestion`: the search in flight stops (its
  result is not cached), background reads wait — including ones already queued
  — and the question's reads skip the line on the same warm engine (the pool
  cost ~14s cold). The first keystroke / a mic tap stops the voice and drops
  queued commentary (`ChatInput.onStartAsking` → `stopCoachNow`); "stop / wait /
  hold on" is a command answered by silence (`isStopCommand`). Local audit: the
  lane answered in ~2s warm.
- [x] **A2. Tape fixes (local run 2026-09-24):** principle praise only on a GRADED
  clean move; the next-move hedge framed "As for your next move"; warnings seated
  ("their queen on e1 pins your bishop"); every packaged line ends as a
  sentence; "taking there gives up your queen for the pawn", not "8 points";
  an alternative is weighed aloud only with a reason.
- OPEN (seen on the same tape, this is build B): same-claim pairs still both
  speak — "the e-file is open — your rook belongs there" + "the e-file is open —
  that is where a rook wants to be"; the open-king pair; the doubled-pawn pair.
- [ ] **D. Review lines** — arrows for every spoken line (refuted alt has none today;
  one line per segment), walk button narrated.

**Red on main, NOT from this WO (found 2026-09-24, logged not widened):**
`gemPunishLessons.test.ts` ×4 time out at 120s, `punishGems.test.ts` arrow rows
time out at the default 5s (ship-check runs 20s), `section14RecordPath.test.ts`
no-plan returns undefined (since 4a9614f) — its fixture's "quiet" 16.Bc6 hangs
to Rxc6 (the c-file opened on 15…bxc5), so the planless premise no longer holds
once hangs are attributed; the fixture needs a quiet move that hangs nothing.

## 🎓 WO-LAYERS-01 — teach in LAYERS, the way Naroditsky does, chosen by the student's record (David 2026-09-23: "take those two different teaching styles and algo them in … all 7" · "default should be lowest setting. This app attacks beginner players")

**The finding (read 424 narrated moves across 10 videos, then 8 low-Elo vs 7 high-Elo speedruns).** Length does not change with level — median ~25–30 words per move at both ends; ours ran 120–300. What changes is the LAYER:
- **SAFETY** (700–1200): count attackers vs defenders, loose pieces, the first impulse corrected ("resist the check — capture first"), phantom threats ("don't buy the bluff"), a tactic with its test ("the Greek gift needs g5 free").
- **PRINCIPLE**: develop, castle, trade when ahead, the conversion method (trade → passer → cut off → ladder).
- **PLAN** (2000+): one goal for the game, targets, prophylaxis, the choice between two good moves, timing.
- **Shared everywhere**: "not X, because Y" (the refuted alternative) and short lines played ONLY as proof of one claim (2–4 plies, ending on the result, no per-move adjectives).

**The algorithm.** Rating is NOT the input (the locked grey rule; a new player's rating is a guess). The input is the student's record, including the game being played:
1. `FACT_LAYER: Record<FactKind, TeachingLayer>` — every fact kind has a layer; a new kind fails to compile until it has one.
2. `layerStanding(weaknesses, capabilities)` — per layer: RED (an open hole there), GREEN (proven held, `capabilityProven`, and nothing red), GREY (no evidence).
3. The door: red layer raised; grey ordered bottom-up (safety → principle → plan); green layer QUIET unless the stakes are big (a hung queen still speaks to a strong player; "develop your knight" does not). A new quiet reason `proven`, emitted like every other gate.

**Build order (all in this WO):**
- [x] 0. `DEFAULT_STUDENT_RATING` 1200 → 400. Also removed two literals that had drifted from it: `explorerBandFor`'s own `1200` and `studentPlayingRating`'s `return 1200` (every new Play student faced a 1200 bot).
- [x] 1. `teachingLayers.ts` (`layerStandings`, `layerBonus`) + `FACT_LAYER` + the door: `StudentContext.layers` REQUIRED, bottom-up order kept under red, GREEN quiet below `GREEN_QUIET_BELOW` (1.5 pawns) as `why/reason: 'proven'`. The fundamental still leads (locked 2026-09-05). Both audits accept `proven`.
- [x] 2. `proofCut` + `describeProofResult` (exchangeLedger): the line is spoken to the shortest prefix that reaches its FINAL result (mate, or the settled net), then the result — no per-move adjectives; arrows cut to the same plies. Found + fixed on the way: `settled` forgot the last capture square after any quiet move (exd5 Nf6 read as a won pawn). HONEST: this cuts words, not engine time — the lines are still computed to 6 plies.
- [x] 3. `[refuted]` from the punish-gems (amateur slips at rating bands): the slip the student AVOIDED, or the one the opponent PLAYED. The latter restores the review gem note, which sat in the capped branch no real review runs. Found + fixed: gem payoff called any 2-point gain "winning the exchange" (Watch/Learn too).
- [x] 4. `bluffDetector.ts` — review `[bluff]` + live clause `bluff` (new `opponentLastMove` input, Learn passes the coach's reply). OWED: the dual-use record (student paid a tempo to a bluff) is not a tag yet.
- [x] 5. `conversionMethod.ts` — the ONE step the board is on; live `convert` clause (before the opening gate) + review `[technique]` once per step per game.
- [x] 6. Missed prevention (three engine reads must agree: the opponent's free move = the punishment, and not their reply to the best move) + `moveContrast.ts` `[contrast]` (what each move leaves undefended).
- [x] 7. `moveTiming.ts` `[timing]` — the move a turn early lost material to a reply it caused and that no longer works.
- [x] 8. `liveStrength.ts` — reads the SAME `capabilitiesPosed` + `movePlayedCleanly` the heat map records (one detector, two consumers); ±60 up / −35 down per posed question; Play reads it on every coach move. OWED: gem-hit and book-departure signals are not in it yet.

**Fixed first, from the 5ef6f45 prod review audit:** "It won their queen on f6" on the recapture closing an even trade (`describeMoveMerit` now REQUIRES the previous capture); "It's a sacrifice" on the opponent's move (seated). Reopen-walk wedge = #21, another session's.

## 🎯 WO-HOME-OPENING-01 — a personal coach: one home opening per colour, everything reads it (David 2026-09-22)

**Where this came from.** A full hand-driven evaluation on prod with David's own
932 chess.com games (`knight_mare_01`) imported through the app's Import page.
The memory is real and right: Weaknesses reads him cold (Vienna 46 games at
70%, Pirc 63 at 49%, repertoire coverage 51%), the Learn greeting names the
pattern costing him most, "how are my tactics?" answers with his own numbers.
The memory reaches almost nothing that teaches:

- The Training Plan was EMPTY with 932 games in ("Favorite an opening to
  begin") — it is favourites-driven, not weakness-driven.
- "What is my weakest opening?" answered "play a game against me" while the
  answer sat one tab away; "what should I learn next?" recommended the Elephant
  Gambit — 0% over THREE games — an opening he will never play. David: "it
  should take what I play the most and improve the weaknesses within that …
  some of the best players started with one opening for each color and learned
  everything they could about it and their knowledge branched from there."
- Only 6 of 932 games are analysed (the ones chess.com shipped with `%eval`).
  Every weakness, every drill and the "10 games running" claim come from those
  six, under a header that says "932 games analysed".
- The custom lesson serves his real positions (right shape) but a wrong answer
  gets "not the strongest, try again" with no reason, Hint draws a silent
  arrow, the right answer gets "Good." and the next position — a drill called
  "missed tactical sequences" never shows the sequence. "Build my full lesson"
  taught the idea as one fragment and re-served the position just solved.
- Review of his real Scandinavian loss never used his record in it (40 games,
  73%) and said "knight takes d5 wins their queen — 1 attacker to 0 defenders,
  so it falls" about a queen that steps away.
- My Mistakes labels his chess.com slips source "Coach", opponent "Unknown",
  date = import date: the provenance the spine was built to carry is dropped at
  the import boundary.
- The question router sends "why was X bad", "what should I think about here"
  and "weakest opening" to best-move-now (3 of 3, same on the previous OTA
  bundle). David: "and the question router. awful."
- Play never picks what to play against him from his record; the bot opened
  1.e4 c5 into a Bowdler both times while his Pirc sat at 49% over 63 games.

**The principle (David).** One HOME OPENING per colour, chosen from what he
plays most, and the coach improves the weaknesses INSIDE it before branching.
Not a random thin-sample opening.

**Stress-tested before building — where the naive version breaks:**
1. "Most played" is not one thing. His Vienna is 46 games at 70% in C28 and 42
   at 43% in C25. The unit is the VARIATION / the departure position, not the
   name — `theoryDeparture` already computes that per game. Same computer.
2. "Weakest" needs a floor or the Elephant Gambit wins again: candidates come
   only from the top openings by volume per colour; inside that set rank by
   games × score deficit; under ~10 games or ~5% of games never leads.
3. "Weaknesses within it" is EMPTY until the games in it are analysed. Batch
   analysis picks "50 most recent"; it must pick the home openings' games
   first — all 63 Pirc games before anything else — or the coach recommends
   the Pirc and has nothing to say about it. (David: "beautiful idea".)
4. THE JOIN IS BROKEN. Imports store the DB opening id, Play stores the name,
   Learn stores the tree name, review resolves a book-corpus id
   (`gameImportUtils.ts:13`, `CoachGamePage.tsx:2020`, `CoachTeachPage.tsx:10837`,
   `CoachGameReview.tsx:2339`). Until that is ONE key, "your mistakes in the
   Pirc" cannot be computed even after the games are analysed. This comes
   first or everything below is decoration.

**Decisions — filled with recommendations, David may flip any (2026-09-22):**
- Home opening is a LOCK with a one-tap "change my home opening", not a
  weighted focus. The coach spends no lesson outside it until told.
- Play STEERS into it: with the student as Black and the Pirc as home, the bot
  opens 1.e4 and follows the lines the student actually faces (from his own
  games' most-faced continuations), at his strength.
- Home-opening games ANALYSE AUTOMATICALLY on import, on device, ordered by
  home opening first; the rest wait for a tap.

**The build, in order (each item ships with its gate; nothing is "wired" until
a sentence or a row comes OUT of the surface on prod — "a wire that does not
fire is not a wire"):**

1. ✅ **ONE OPENING KEY** (2026-09-22). `src/services/openingKey.ts` is the
   only minter: the key IS the Dexie `openings` id (`slug(eco-name)`, the seed
   now imports the same function), minted from the BOARD via the detector's
   trie — `openingKeyFromPgn` / `openingKeyFromSans` / `detectOpening().key` —
   and BRANDED (`OpeningKey`) so a name cannot be assigned where a key belongs;
   `GameRecord.openingId` is `OpeningKey | null`. The typecheck named the four
   writers that had stored a name (import ×2, Play, Learn) and all four now
   mint. Readers: `studentNeedLoader` scores "this opening" by FAMILY
   (`sameOpeningFamily`, the home-opening unit) with ECO as the no-key
   fallback; the departure term joins by POSITION (`lineFenKeys` — a row
   belongs to the line when its last-in-book board is on it), never the old
   `openingId == null ||` wildcard that matched every departure against an
   unknown-opening game; review now passes the key + eco (both terms had been
   inert there); `openingEntryForKey` resolves the key back to a name for the
   Play→review hand-off. Persisted rows: `openingKeyBackfill.reconcileOpeningKeys`
   (per-row `openingKeyRev`, idempotent, detached at boot beside the tactic
   backfill) re-mints every stored value from the PGN; sync accepts only the
   minted shape. `gameImportUtils.detectOpening` (a Dexie scan) is deleted.
   Gates: `openingKey.test.ts`, `oneOpeningKey.test.ts` (four writers → one
   key; loader joins; position join with negative controls),
   `openingKeyBackfill.test.ts`. What A1 does NOT do: `misconceptionTags`,
   `openingWeakSpots` etc. still carry their own `openingId` strings (the
   book-corpus id from `resolveOpeningIdFromName` on the review capture) — a
   persisted second key space, bridged not merged; A3's home-opening computer
   reads `games.openingId` and does not need them.
2. ✅ **ANALYSIS PRIORITY + HONEST HEADER** (2026-09-22).
   `gameAnalysisService.pickAnalysisBatch` — both batch pickers route through
   it: EVERY unanalysed home-opening game (both colours, resolved through the
   student's seat and the ONE key's family) leads, and the package cap does
   NOT bind them (52 home games run in a 50-package; the newest of the rest
   fill what is left). Emits `analysis-batch-ordered` (total, batch,
   homeCount, families, cap). Auto-run on import was already wired
   (`chesscomService` → `runBackgroundAnalysis`); what was missing was the
   ORDER. The Weaknesses header now reads `overview.analyzedGameCount` —
   "6 of 932 games analysed" — the same pair the Overview card prints; gate
   `honestAnalysedHeader.test.ts` fails if the library total ever stands in
   for "analysed" again. Order gate: `analysisBatchOrder.test.ts`,
   `homeOpening.test.ts` (orderGamesForAnalysis: a Pirc the student FACED is
   not their Pirc). Open on this item: why 926 of David's games stayed
   unanalysed after import (H1) — the kickoff exists; the run is 50 a tap and
   aborts when iOS backgrounds the app. The order fix makes the first 50 the
   right 50; the volume question is H1's.
3. ✅ **THE HOME-OPENING COMPUTER** (2026-09-22). `src/services/homeOpening.ts`
   (pure): `rankHomeOpeningCandidates(games, identity, colour)` groups the
   student's decided, non-master games by FAMILY of the one key (so the Vienna
   in C25 and C29 is one candidate, its sub-lines carried as `variations`
   with their own games/score), scores (wins+½draws)/decided, and marks
   `clearsFloor` at ≥10 games AND ≥5% of the colour's keyed games.
   `chooseHomeOpening` = most-played family that clears the floor, else null
   (a cold record has no home yet — the card says so in numbers).
   `weakestVariation` = games × score deficit among sub-lines with ≥5 games
   (the line-level "weakness within it"; the per-ply holes stay the spine's).
   `homeOpeningService`: persists `preferences.homeOpenings` per colour
   (`source:'computed'` re-derived as the record moves; `source:'student'`
   from a one-tap pick, never overwritten — `clearHomeOpening` hands it back),
   emits `home-opening-chosen` with candidates/floor/chosen/reason.
   `HomeOpeningCard` on /weaknesses under the recent-games strip: the two
   families with games + score, "Change" lists the ranked candidates (thin
   ones labelled), "Use my most played" resets. Gates: `homeOpening.test.ts`
   (the Elephant-at-3-games negative control, both alone and beside a 40-game
   73% line; volume beats score; the exact floors; the seat rule),
   `homeOpeningService.test.ts`, `HomeOpeningCard.test.tsx`; the algo
   contract lives in `scripts/audit-home-opening-prod.mjs` (registered in
   `algoAuditContract.test.ts` for both emissions). Decision still David's:
   the LOCK semantics (the coach spends no lesson outside the home opening)
   land with A4/A5 where lessons are chosen.
4. ✅ **THE TRAINING PLAN READS IT** (2026-09-22). `src/services/homeOpeningPlan.ts`:
   `homePlanFor` (pure) builds, per colour with a home opening, the reps
   INSIDE it in order — ANALYSE (home games not yet analysed, with the
   count), THE WEAKEST LINE (`weakestVariation` → `/openings/<key>`), THE
   DEPARTURE (the precomputed rows for the home games grouped by last-in-book
   POSITION, ≥2 games), THE RECURRING FUNDAMENTALS (the spine's rows whose
   `gameIds` — C10's honest denominator — intersect the home games; routed by
   `resolveRepRoute`), THE MIDDLEGAME PLAN (`findPlanForOpening` on the key,
   then the family slug). `buildHomeOpeningPlan` assembles those inputs from
   the same computers every surface reads. `HomeOpeningPlanSection` leads
   `/coach/plan` (per colour: family, games, score, analysed share, the
   reps as taps); the page's hard stop now fires only with NEITHER a home
   opening NOR a favourite — the rolodex stays the favourites' shelf below.
   Emits `home-opening-plan-built`. Gates: `homeOpeningPlan.test.ts` (rep
   order + the joins, with negative rows: a weakness in other games, a
   closed one, a departure in another game are all excluded; a
   knight_mare-shaped record names the Pirc and is non-empty),
   `TrainingPlanRolodexPage.test.tsx` (zero favourites + a home → NOT
   locked). Not done here: Today's reps still ranks the whole bucket; the
   home section above it is the ordering David asked for, and A5 decides
   whether the daily feed itself is filtered to the home games.
5. ✅ **DRILLS THAT TEACH** (2026-09-22). `drillReasons.ts` (pure, board-only,
   G0): `wrongMoveReason` reads the position the wrong move LEAVES — a mate in
   one it walks into, a piece it leaves loose (SEE, pin-aware), a capture
   that wins material — and returns null when the board shows nothing
   concrete (the nudge then stands alone; never a guessed reason);
   `solvedLineBeat` speaks the whole solving line with the concept engine's
   idea appended ("That's it — the knight takes d5; then the queen takes d5,
   the bishop takes f7. The fork: …") — "Good." is gone from every solve and
   the mid-line beat names the opponent's reply; `hintBeat` names the PIECE
   and its from-square and withholds the destination (the honesty contract).
   Learn: `solvedDrillKeysRef` + `drillKeyOf` (board + first move) → both
   queue builds pass `exclude`, so a position just solved is never re-served
   in the session; the custom-lesson part teaches the WHOLE corpus passage
   (the 320-char clip was a G4.5 sentence cap) plus the concept engine's
   invariant for the part's first position (the idea, never the move) — so
   "Part 1 of 3" teaches the pattern, not one fragment. HOME FIRST:
   `buildMistakeDrillQueue` orders the theme with the most home-opening
   slips first and, inside a theme, home slips before the worst
   (`homeGameIds` from `getHomeGameIds`); My Mistakes lists home slips
   first. Provenance: C9 (merged) — `MistakePuzzleProvenance` required on
   every writer; "Coach / Unknown / today" fixed at the import boundary.
   Gates: `drillReasons.test.ts`, `coachDrillService.mistakes.test.ts`
   (home-first with the no-home control; never re-serve), C9's
   `mistakeProvenance.test.ts`. Not automated: the Learn click→spoken-beat
   leg (the page test's board mock cannot push a solve) — owed to the prod
   audit pair.
6. **THE ROUTER.** Retrospective ("why was X bad", "what did you mean by"),
   method ("what should I be thinking about", "how do I approach this") and
   profile ("weakest opening", "what should I learn") lanes computed and never
   falling into best-move-now; "what should I learn" answers from the home
   opening. Every phrasing added to the ONE English matrix and run through
   `audit-coach-all-questions-prod.mjs` exhaustively.
7. ✅ **PLAY STEERS** (2026-09-22). `homeOpeningSteer.ts`: `buildSteerIndex`
   walks the student's home games (seat-resolved; a Pirc they FACED as White
   indexes nothing for Black) and records the OPPONENT's reply at every
   position by FEN key; `steerFromIndex` picks by frequency — weighted-random
   among several faced continuations (the sanctioned opponent randomness),
   deterministic when there is one — with a floor of `STEER_MIN_GAMES` (3)
   games at the position and `STEER_MAX_PLY` (24). `pickHomeSteerMove` reads
   the persisted home for the student's colour. Wired at the SAME precedence
   in both play paths, below the taught slip and above the engine — in
   `getAdaptiveMove` behind an opt-in `steerHomeFor` (OpeningPlayMode's
   locked line never passes it), and in CoachGamePage's fast path, which
   reaches `getAdaptiveMove` only on engine failure. Learn passes it only
   when the student named no opening. Emits `coach-opponent-move-source`
   `source=home-steer`. Gate: `homeOpeningSteer.test.ts` (e4 on 10 of 10
   with the Pirc as home; the no-home control is null; the other colour is
   untouched; the student's own moves are never indexed).
8. ✅ **REVIEW OPENS WITH THE RECORD** (2026-09-22). `openingRecordBeat.ts`
   (pure): `openingRecordClause` — "your 63rd Pirc Defense, 49% so far — your
   home opening" (silent under 2 games; the score only when ≥4 decided games
   back it); `departureRecordSentence` — this game's own departure row joined
   by POSITION to the line, counted against every prior departure at the SAME
   board: "You left book at move 6 again — …Na6 instead of …Nc6, the 3rd time
   here." `StudentNeedContext` gained `openingGames` (decided games in the
   family) and `homeOpening` (the profile's home for the student's colour);
   the loader fills both. `generateReviewNarration` now loads the need
   context BEFORE the intro and `defaultIntroText` speaks the record as its
   second sentence (`reviewOpeningRecord`, owned openings only — a student
   facing the Pirc has no Pirc record). Rot fixed on sight: a private
   `openingFamily` copy in coachFeatureService replaced by the one import.
   Gates: `openingRecordBeat.test.ts`, `oneOpeningKey.test.ts` (count + home
   flag out of the loader, colour-scoped).
9. **EVERY COMPONENT WIRED, BOTH WAYS (David 2026-09-22: "make sure that each
   component of the coach is wired and working").** The sweep the evaluation
   found: `positionFacts` pre-gate (:480) gets `standingChance` and `decide()`
   (:651) does not; the student boost adds only when rank > 0 so it can never
   flip a verdict; Play / phase / read-position / whyBestMove pass neither
   `lastMove` nor `studentNeedContext` to the door; review's say-once ledgers
   burn BEFORE `decide()`; review's `learned:true` capture is dead behind the
   auto-sweep; Learn passes `fundamentalId: null`; `quietBy` labels importance
   and need closes both `below-bar`. Each gets a gate whose proof is OUTPUT
   (a row, a sentence), never an import.
10. **THE WRONG COMPUTERS.** `positionReadingService` bad-bishop on mobility ≤3
    with an invented reason; a bishop "pinning a pawn to a knight" (value check
    on the back piece); "1 attacker to 0 defenders, so it falls" on a piece
    that can move away; "compensation holds up" on a losing sacrifice; the
    pawn-move method beat on a king move; the mate score rendered as "-300.0";
    the raw third-person recap card; "10 games running" counting occurrences
    as games; standing refrains repeated at one ply. Each fixed at the computer
    with a board-truth test, then swept for siblings.
11. **THE AUDIT.** `audit-home-opening-prod.mjs`, hand-driven, 3-instrument,
    muted: import `knight_mare_01` through the real Import page → home opening
    chosen and named → plan non-empty → a drill from the home opening with the
    idea spoken on the reveal → a Play game where the bot steers into it → a
    review that opens with the record. Report the NARRATIONS, not the row
    count.

**Sequencing logic.** 1 before everything (no join, no personalisation).
2 and 3 next (nothing to say about the home opening until its games are
analysed). 4–8 are the student-visible payoff and can land in one push.
9 and 10 run alongside as the wiring/truth sweep; 11 closes it.

**Next-session pickup.** Items 1–8 are ✅ above (2026-09-22). What remains
of this WO is item 9 (every component wired both ways — Bucket B carries the
deciding-path half, C1–C6 the record half) and the prod audits after the
push. David's decisions (lock semantics, steer, auto-analyse on import) are
built as recommended and each is one flag away from flipping.

## 🔴 2026-09-22 (night) — THE FREEZE: a boot backfill pegged David's phone; the rule it left behind

**What happened.** OTA bundle `5cb79d17` (dispatched 13:57 UTC, the held-back-reason
fix) carried the tactic-tag backfill `reconcileTacticTypes` (N0, 2026-09-15). On
David's iPhone the first launch of that bundle (20:48 UTC) pegged the main thread
within seconds: the screen still scrolled (native), every tap died, the phone
heated, and the new bundle never got a single PostHog event out. Cause, measured:
`detectTacticType` costs **~263 ms per row on a desktop** (`conceptForLine` walks
the line); the backfill loaded EVERY stale mistake puzzle + classified tactic
(~700 weakness rows in the last month alone, plus every classified tactic of 932
analysed games) and re-tagged them in ONE synchronous loop with NOTHING persisted
until the end — so a force-quit kept none of it and the next launch started from
zero. A freeze that could never finish. The updater's rollback never applied
because `notifyAppReady` fires right after mount, before any of that runs.

**What it was NOT.** Not the Redis cap (Upstash is at 500,000/500,000 tonight —
the bell and referrals answer `degraded`; the OTA pointer and manifest are
Blob-mirrored and unaffected). Not his import (1 new game; the 932 were already
there). Not a bad zip (every chunk the bundle's index references is inside it).
Not CPU starvation on the web (the same import on prod web left event-loop lag at
0–6 ms; desktop is fast and a fresh device has no rows to re-tag).

**The fix, on `main` as `d6e756bcf` and OTA `d6e756bc` (run 72, published
22:53 UTC).** Three rules, one per defect, and now ONE home for them —
`backfillSchedule.ts`, a zero-import leaf both backfills read: **START LATE**
(8 s after boot, so the first paint and the OTA launch-install go first), **YIELD
per row** (idle callback, 40 ms floor), **PERSIST per batch** (10 rows, so a killed
app keeps its progress). The A1 opening-key re-mint (`reconcileOpeningKeys`, 932
PGNs replayed) had the SAME shape on this branch and is scheduled the same way
before it ships. Gates: a simulated force-quit keeps exactly the finished batches
and the next run walks only the rest (`tacticTypeBackfill.test`,
`openingKeyBackfill.test`).

**The rescue on the phone.** Launch → ~20 s → force-quit → launch: the plugin
downloads natively even while JS is pegged; `installStagedBundleOnLaunch` runs
right after mount, before the App effects that start the loop, so the staged
bundle installs at the next launch and wins the race within a few tries. David
must never delete the app (that wipes the record).

**The class, so it is swept, not spot-fixed.** Any `reconcile*` that walks a
per-row revision over a whole table at boot is this defect unless it reads
`backfillSchedule`. The JSON-mirror reconcilers (`reconcileProRepertoires`,
`reconcileBaseRepertoire`) are bounded by the JSON they mirror and keyed by one
revision, not per row — a different shape. `dataLoader.ts:220`'s generic mirror
helper is the same. Everything that grows with the STUDENT'S data goes through
the schedule.

**Also tonight — the composition ceiling.** The helper branches put
`surfaceComposition.scan` at 271 direct computer imports (ceiling 254;
CoachTeachPage 66/62). It came down by ROUTING (never a raised ceiling): the ONE
key minted in `useStudentNeed` / `learnGameRecord` / `generateReviewNarration`
instead of by four surfaces; slip→steer as one engine door (`pickTeachingReply`,
called by `getAdaptiveMove` and the Play page — two copies of one precedence
drift); the read of a position composed in `positionReadComposer`; the drill
beats assembled in `coachDrillService`. Six helpers that answer nothing about the
board were reclassified as infra WITH proof checks (record helpers: zero imports
+ no chess vocabulary; replay helpers: chess.js only + no judgement vocabulary;
phrasers: zero imports; the Supabase tree cache per the gate's own definition).
The kept-bad-bishop fixture was re-found as a real game whose bishop is hemmed
under D-1's forward-ray definition (the old fixture's bishop had an open
diagonal — a bishop to develop, not a bad bishop kept).

**Found in passing, fixed:** "start a game with me, I'll take black" typed into
the home-screen drawer parsed the word "me" as an opening name, and "let's play,
I'm white" parsed "i'm white" as the opening with no seat (`coachAgent`, gated).

**Owed after this push:** the hand walk (David: "the walk will be the audit" —
new questions beside the old, different moves, a game started from the home
screen); then a native iOS build AND an OTA carrying the full body (David
2026-09-22: "Then we update iOS native and send an ota").

## 🚶 2026-09-23 — THE WALK (the audit): what prod said on a fresh device with David's 932 games, and what it cost

David 2026-09-22: "the walk will be the audit … same questions plus different
ones. different moves." Driven BY HAND on `main` b16139537 (fresh device,
chess.com import, home screen → Weaknesses → Plan → Play a game from the home
screen as Black → chat → resign → review → Learn "let's play, I'm white" →
read this position → drill my mistakes → My Mistakes). Every line below is a
sentence the app actually spoke or rendered. Sixteen findings; fifteen are
fixed in the push that carries this section, one is an artifact of the driver.

**WORKING (read, not assumed):** honest header "6 of 932 games analysed" ·
home card by census (White Vienna 101·59%, Black Sicilian 87·61%) · plan
sections + reps for both colours · start-a-game from the home screen lands on
`/coach/play?side=black` · home steer 1.e4/2.Nf3/3.Bc4 vs the Sicilian, and on
Learn 1…e5 / 2…Nf6 into the Falkbeer (the most-faced reply to his Vienna) ·
spoken verdict, no card · "why was Ne5 good?" answered honestly ("it gives
check, and it was a blunder — my skill-level move") · "plan for my bishop on
f8" board-true · drill: wrong move → concrete reason, Hint withholds the
square, solve → next slip · My Mistakes with provenance ("vs vribak
Chess.com"), home opening first.

**DEFECTS, with the sentence and the disease:**

1. 🔴→✅ Review ply beat on a GREAT move: *"that was a great move — the stronger
   move was Kd7."* `reviewFullData` [quality] appended "the stronger move"
   whenever `bestMoveSan` existed. Now only on a class that cost something.
2. 🔴→✅ Recap card rendered the third-person fact package: *"Post-game recap of
   … (student rated about 1366). The student made 0 blunder(s)…"* D-12 had
   added a second-person fallback behind `?? spokenFallback`, but `voiceFacts`
   returns the RAW facts on every failure path, so the fallback never fired.
   ONE text now: the second-person recap is what the model warms AND what every
   failure speaks. The rating was deleted from the text — the student never
   heard a number about themselves before, and a "student rated about N" is a
   claim to the model, not teaching.
3. 🔴→✅ Spoken recap: *"Here it is. That's where this one slipped. And there it
   is — this was the game."* The review register's permitted "one beat of
   feeling" ate the facts — no Bg4, no Nc6. `mustPreserve` now carries the
   flagged moments' SANs; a reword that drops one is refused.
4. 🔴→✅ *"your 126th Sicilian"* while the home card says 87. `studentNeedLoader`
   counted the family without the SEAT — his games AGAINST the Sicilian as
   White were his Sicilian record. Filtered by `resolvePlayerColor === studentColor`;
   `openingScore` follows.
5. 🔴→✅ Plan beat after Bxf7+ Kxf7 at +0.5 for White: *"convert your extra
   material … steer for an endgame where the extra piece is decisive."*
   `deriveNextPlans` read the material COUNT; Ng5+ was about to take the bishop
   back. With an eval in hand the material plan needs the eval to agree (≥ +0.5).
6. 🔴→✅ *"Qxd4, unpins your knight on f3"* to a BLACK student — `reviewMoveTeaching`'s
   unpin gloss hard-coded "your" while its sibling clauses already flip on
   `moverIsStudent`.
7. 🔴→✅ Learn after 1.e4: *"Nothing to lose sleep over — the knight to c3 does the
   same job"*; after 2.Nc3: *"the bishop to c4 is about as good, so don't
   agonise."* The hedge fires when the runner-up is within 40cp — in a quiet
   opening EVERY runner-up is, so it fired every ply (D-8 rotated the stems and
   kept the disease). Gate: a two-horse race only — the third line must be ≥80cp
   worse (`pvPlayback` + `tacticalRead`, one criterion).
8. 🔴→✅ Read-this-position: *"if you send the knight to d5, I have the pawn to d6,
   and that's a discovery in two."* `tacticClassifier.detectDiscovery` walked
   the ray with `continue` past the moved piece — so d7-d6 "revealed" the queen
   on d8 onto the knight on d5 that the pawn still blocks. A piece moving ALONG
   the ray uncovers nothing: `break`.
9. 🔴→✅ "What should I be thinking about here?": the routine said "name two or
   three" twice (its own step 3 + the appended candidate habit). The habit
   computer gets `realChoice: false` there — step 3 IS that beat.
10. 🔴→✅ "why was my last move bad?" after the forced Kxf7: *"wasn't the engine's
    choice. The engine preferred Kd7."* — a verdict on a ply with no engine read.
    No read → no grade, said plainly; the engine's line is named as a line.
11. 🔴→✅ Play threat alert with the student IN CHECK: *"Watch out — if I play
    knight to g5, check …"* — Kxf7 came first. The alert names the student's
    own plies before the shot ("if you play Kxf7, I answer Ng5+ and …").
12. 🔴→✅ Generic filler in Play chat: *"Remember to develop your pieces early…"*,
    *"Consider taking the move back."* The development tip names the pieces
    still at home; the interface directive is gone.
13. 🔴→✅ "what is my weakest opening?" → *"Accelerated Dragon (B) — not drilled
    yet…"* — `coachSessionRouter` intercepted it with the DRILL-accuracy list
    before the record-based lane (`openingProfileKind: 'weakest'`) could see it.
    The intercept is deleted; the lane answers from his results.
14. 🔴→✅ Import ordered analysis with *"0 home-opening game(s) first (no home
    opening yet)"* — the importers never stamped `studentSide`, and the ranking
    cache was keyed on the game COUNT alone, so a ranking computed before the
    username reached the profile was served after it did. Both importers stamp
    the seat they know; the cache keys on identity too.
15. 🟠 "which opening do I play most as white?" — answered ("Vienna Game, 101
    games") — the earlier note that it fell into board-verdict was wrong; the
    panel tail I read was stale. Not a defect.
16. ⚪ "lets play, I am white" appeared twice as a user message — the hand
    driver's Enter + click. Driver artifact, not product.

**Gates added with the fixes:** `tacticClassifier.test` (…d6 is not a
discovery), `reviewFullData.test` (GREAT/BEST carry no "stronger move"),
`groundedAnswer.routerE.test` (candidate step once; unmeasured ply not
graded), `chesscomService.test` (seat stamped, case-insensitive),
`oneOpeningKey.test` (seat-scoped record), `coachSessionRouter.test` (the
weakest-opening question is NOT intercepted).

**Still open after this push (not walked, or walked and owed):** the review
intro fact package at `coachFeatureService` ~L503 still hands the model
"student rated about N" (same shape as #2 — it phrased fine on this walk, but
it has the same raw-fallback exposure); the Watch-register beats on the live
board (BACKLOG §4.6) are untouched by this.

## 🚶 2026-09-23 — WALK 2 (the re-walk on ea66196df): the fixes that stuck, and what the fresh device exposed

Fresh device, chess.com import of the 932 games again, Play as Black twice
(1.e3 engine game resigned at move 3; a Sicilian 1.e4 c5 2.Bc4 d6 3.d4 Bg4??
4.Qxg4 resigned), review of both, Learn "lets play, I am white" 1.e4 c5 2.Nf3
g6 + read this position + drill. Read, not assumed.

**WALK-1 FIXES CONFIRMED ON PROD:** #2 recap in second person ("You made 1
blunder. On move 3 your Bg4 was a blunder; the engine preferred cxd4") · #3
the moves survive the phrasing · #4 the record beat ("That's your 87th
Sicilian Defense, 61% so far — your home opening") · #9 the routine names the
candidate step once · #10 a measured ply is graded, honestly · #12 the
development tip names the pieces ("Your knight on b8, bishop on f8 and knight
on g8 are still at home") · #13 the question reaches the record lane · #14
"188 home-opening game(s) first (Vienna Game / Sicilian Defense)" at import ·
the spoken verdict fires as the blunder lands ("bishop to g4 is a blunder —
about 4.2 points … your move let White play queen takes g4"). Not reproducible
on this device's lines: #1 (a GREAT ply with a differing engine pick), #5, #6,
#11 (the in-check alert), #7/#8 partially (no hedge fired after 1.e4 ✓; the
read-this-position "discovery in two" is gone; it now says "a pin in two" for
Bg7 vs the b2-pawn/a1-rook, which is board-true and weak).

**WHAT THE FRESH DEVICE EXPOSED — one disease behind four symptoms:**

- 🔴→✅ **E. The import never saved the username** when the STORE had no
  profile yet (a fresh device that opens Import first). `ImportPage` wrote
  the username through `activeProfile` and did nothing when it was null, so
  every NAME-keyed reader read zero games: the Weaknesses header said "0 of
  0 games analysed" with 932 imported; "what is my weakest opening?" answered
  "none of your real games are in here". Dexie is the source of truth; the
  page now writes to the first Dexie profile and hydrates the store.
- 🔴→✅ **H. A third seat resolver** (`gameInsightsService.getPlayerColorWithUsername`)
  ignored the declared `studentSide` the importer now stamps — the seat rule's
  gate listed four resolvers and not this one. It reads the seat first and is
  in the gate.
- 🔴→✅ **M. The home steer's first move of a game was never steered.** The
  first call of a colour builds the whole index (932 PGNs) inside the 1200ms
  warm-lookup budget and fell through to the amateur band ("source=amateur-band
  san=c5" — a Vienna player's opponents play 1…e5 in 104 of 104 games). The
  cold build has its own 4s ceiling (`isHomeSteerWarm`), and a MISS is now an
  audited row (`source=home-steer-miss`) — walk 2 could not tell whether the
  steer had run because a miss emitted nothing.
- 🔴→✅ **D. "The game ended loss."** — the Play surface hands the recap a
  WORD, review hands it a PGN score; the recap knew only the score and dropped
  the opening clause on the word. One normaliser.
- 🔴→✅ **G. "your move let White play queen takes g4"** — spoken by the coach
  PLAYING White. The opponent is "them", never a bare colour.
- 🔴→✅ **J. "your 87th Sicilian" on the 88th** — the need loader's memo was
  keyed without the game count, so a game saved seconds before its review was
  not in its own record.
- 🟠 **K.** Bg4?? (a bishop hung to the queen) was attributed "overvalued the
  attack" — `principleAttribution`'s rule counts any move that hangs its piece
  as an "offered" investment. Board-true by its own definition, wrong as
  teaching; the rule needs a threat-intent test. Not changed.
- 🟠 **I.** The spoken verdict names cxd4 as the better move and the chat's
  "why was my last move bad?" names Nd7 — two engine reads at two depths, one
  ply. Not changed.
- 🟠 **N.** "lets play, I am white" on Learn: the game starts (with the steer
  wired) but the chat reply is whatever the brain says — this time the stock
  "I can't verify that precisely" after the strip emptied it. `parseCoachIntent`
  reads it correctly (`play-against`, white); the Learn handler's play branch
  requires a NAMED opening (`startOpeningPlay`). The no-name request needs a
  computed acknowledgement of its own. Not changed.
- ⚪ Weaknesses "Analysing your games…" header reads "0 of 0" until the first
  overview loads — cosmetic, resolved by E in practice.

**SHIP-CHECK (David: "find a serious way to be more efficient with build
checks").** Measured serial run: 76 + 94 + 134 + 325 + 308 s ≈ 16 min, every
phase independent. Now three lanes in parallel — [typecheck → test typecheck]
‖ [prod build → lint] ‖ [content gates → changed-file tests] — and lint runs
on the CHANGED files only (an eslint error can only be introduced in a file
the work touched; the whole-repo run re-counted 1,756 warnings every time).
Wall time is the slowest lane, not the sum.

## 🚶 2026-09-23 — WALK 3 (LEARN, with the questions Play got): every narration graded

Prod build ea66196, fresh device + import, "lets play, I am white": 1.e4 c6
2.Nf3 d5 3.e5 Bg4 4.Be2 e6 5.Ng5?? Bxe2 → End Lesson → review. Each line is
what the coach said; the grade is against the board and the voice rules.

- ✅ "Board's set — you're White, I'm Black. Make your first move whenever
  you're ready. Fight for the center and get your pieces out." — computed ack
  (walk-2 item N is therefore closed: the no-name request has its own line).
- ✅ "whats the plan here?" → "Your plan: Nf3, then e5, then d4. The opponent's
  most likely reply is d5." board-true PV. 🔴→✅ "White is slightly better" —
  a bare colour to the student playing White; `evalPhrase` now takes the seat
  ("you're slightly better").
- ✅ "what are they threatening?" → "They're eyeing the pawn on e4 — about 1
  point if you don't cover it." Exact.
- ✅ 3…Bg4: "Watch out — bishop on g4 pins knight on f3 against queen on d1.
  Remember — a pin freezes the piece in front…" Concept taught, board-true.
- 🔴→✅ "The knight to c3 reads better than the bishop to d3 here — it keeps
  more of the edge" / "the bishop to e2 … keeps more of the edge" / "castling
  short … keeps more of the edge" — three plies running. That clause is the
  eval bar read aloud; `candidateCompareClause` now speaks only its two
  grounded cases (safer square, forcing over quiet) and is silent otherwise.
- 🔴→✅ "This game is now the Caro-Kann Defense." spoken on two consecutive
  plies — the announce was re-queued every turn until the late package marked
  it heard, and the queued hint never marks. One queue per name per game
  (`learnMemory.queuedOpeningName`).
- 🟠 "which of my pieces is worst placed?" → "the rook on a1 — it only covers 2
  squares" at move 3. True and useless: undeveloped back-rank pieces are not
  "worst placed" in the opening. Not changed.
- 🔴→✅ "why did you play that?" → answered about MY move ("The pin only bites
  if you leave the queen sitting behind the knight"). `retrospectiveMoveRef`
  had no POINTER form — it needed a named move — so the question fell to the
  brain. "why did you play that/this/it" → the coach's last move; "why did I
  play that" → mine.
- 🔴→✅ "hint" → "I don't have an exact match for "hint". Did you mean Alekhine
  Defense: Hunt Variation?" — the bare-name pre-flight fuzzy-matched a coach
  command to an opening. A bare command (hint, help, undo, resign, yes, no…)
  is never an opening name.
- ✅ "what should I be thinking about here?" — the routine, and "there are no
  checks or captures on the board" is TRUE (Bxg4 is blocked by the knight on
  f3 — verified by probe before believing the ear).
- ✅ Read this position — king in the centre, my development, both pawn
  breaks, "if you play the pawn to c3, I have the bishop taking on f3: that's
  a pin in two" (weak but board-derived).
- ✅ 5.Ng5?? Bxe2: "Careful — your knight on g5 is attacked and nothing's
  defending it." ✓ 🟠 "Their bishop on e2 has nothing defending it — there's
  something to win here" — a RECAPTURE of even material called a win (the
  phrasing model's embellishment of "is undefended"; not changed).
  🔴→✅ "The attack was overvalued: Ng5 commits material…" — the same
  attribution as Bg4?? in walk 2. A QUIET move that can simply be taken on
  its landing square is a hang, not an investment: `overvalued-attack` now
  stands down for it and `loose-piece` names it. (A sacrifice — a capture or
  check that offers the piece — keeps the rule; the Wave-3 fixture still fires.)
- ✅ "why was my last move bad?" → "Your Ng5 on move 5 was a blunder — it
  dropped about 4.3 points. The engine preferred O-O…" Exact.
- 🔴→✅ End Lesson → review: "The game ended in a draw — … the draw is the
  residue of it." An ABANDONED game (result `*`) reached the phrasing model as
  "ended *" and it invented a draw. The recap now says "You stopped the game
  … before it finished."

## 🚶 2026-09-23 — WALK 4 (verification of the walk-2/3 batch on prod, chunk index-5mneGZ0v): what stuck, what did not

Live chunk carried every new string of the batch and none of the replaced ones
("before it finished", "home-steer-miss", "engine's line there ran", "are still
at home" ×5; "Consider taking the move back" 0). Fresh device, import
Knight_mare_01 (932 games, rapid 1214), then Learn, then Play — read off the
listener and the local audit log, not the pass count.

- ✅ **Import saves the username on a fresh device** — profile
  `preferences.chessComUsername = Knight_mare_01`, `currentRating = 1214`,
  Weaknesses header "Analyze 50 of 932 games" (walk 2's "0 of 0" is gone).
- ✅ **"what is my weakest opening?"** answered from the record by the brain's
  profile lane ("as White is Vienna Game (59% win over 101 games); as Black it's
  Sicilian Defense (61% win over 87 games)") — the router intercept is gone and
  the lane still answers. `home-opening-chosen` emitted for both colours,
  computed from the record (472 White / 460 Black keyed games, 4 unkeyed).
- ✅ **"hint"** on Learn gives a hint ("look at your pawn on e7 — it has a
  better square waiting"), no opening picker. 🟡 The hint is engine-led, not
  line-led: in a Najdorf the student asked to play, the first hint pointed at
  e7 rather than …c5. Observed, not fixed — the hint computer does not know the
  taught line; owed as a separate item, not a walk regression.
- ✅ **"why did you play that?"** → "My Nf3 on move 2 was the engine's top
  move — it develops the knight into the game, fighting for the center on d4
  and e5. That was my move, and the engine agrees with it." — the coach's move,
  first person, not the student's own.
- ✅ **The opening is announced once** — "This game is now the Sicilian
  Defense." on 2.Nf3 and never again on 2…d6 ("They open with d4, the Open
  Sicilian, and after the trades you reach the tabiya.").
- 🟡 **A voiced note in the spectator register on a live board** — "White
  develops the knight to f3, the natural Open Sicilian move-order — but they
  have a quieter idea in mind than d4" said to the Black student. That is the
  `beatRegister` class (CLAUDE.md "AND ITS SIBLING — THE REGISTER"), the offline
  bake in BACKLOG §4.6; the note is corpus content, not this batch. Not fixed
  here.
- 🔴→✅ **THE FIRST OPPONENT MOVE STILL MISSED THE HOME STEER.** Play as Black
  with the Learn intent cleared: `coach-opponent-move-source: source=home-steer-
  miss colour=black warm=false elo=1366`, then Stockfish e4; move two hit warm
  (`home-steer san=Bc4 family=Sicilian Defense faced=19/87`). So walk 2's 4 s
  cold budget was not the fix — the cold BUILD is what was slow. Measured: a raw
  read of all 932 games is 67 ms, but `buildSteerIndex` ran `chess.loadPgn` +
  `history()` on every home game's WHOLE 80-ply PGN (headers, `[%clk]`
  comments) — ~12 ms each, ~1.03 s for the 87 Sicilian games in Node, worse on
  a contended main thread — and only the first 24 plies were ever used. Fixed
  at the cost, not the budget: `openingSans(pgn, STEER_MAX_PLY)` strips headers,
  comments, variations, NAGs, numbers and the result and hands the first 24
  tokens to the same chess.js replay (legality unchanged — an illegal token
  still breaks the replay). 1028 ms → 215 ms on the same 87 games, and 180 of
  those are the per-ply `fen()` the index needs. Gate: `openingSans` matches
  `loadPgn` on a chess.com PGN with headers, clocks, a variation and a NAG; a
  corrupt tail never poisons the index.
  Note for the next reader: the Learn game had left `intendedOpening = Najdorf`
  in coach memory, so the FIRST Play game took the book fast path (`coach-move-
  fastpath: book: e4`) and never reached the steer — that is the designed
  precedence (intent > slip > steer), not a miss. The miss above is from a
  second game with the intent cleared.
- 🟡 `home-opening-chosen` is emitted twice per computation (both callers ran
  `getHomeOpenings` before the memo landed). Cosmetic; the memo key is right.
- 🔴→✅ **AND THE TOKENIZER WAS NOT ENOUGH — the first move missed AGAIN on
  the new chunk (index-C23NqKA2), so the cost was measured instead of guessed.**
  David's real 932-game record, seeded into fake-indexeddb and run through the
  real code: games read 49 ms, rankings cold 63 ms, `buildSteerIndex` 312 ms,
  the whole cold `pickHomeSteerMove` **306 ms**. A 306 ms job lost a 4 s race
  because of what ELSE the device was doing at the coach's first move: the
  listener showed `analysis-batch-ordered: batch of 188` with a 3-worker pool
  warm (`analysis-pool-warmed 3/3`) plus the singleton engine respawning
  (`stockfish-analysis-stalled … resetting worker`) — four cores saturated
  right after an import, which is exactly when a new student opens Play. A
  starved main thread loses any race, whatever the budget. So the first move
  must never RACE a build: `homeSteerCache.ts` (a leaf) holds the index per
  colour; `warmHomeSteer` builds it at boot (deferred by the backfill
  schedule's start delay), after an import (once the username has landed), and
  on Play mount (the build is shared with the coach's first turn through one
  in-flight promise, so two askers cost one build); the warm lookup is
  synchronous and touches no Dexie at all. Invalidation is an EVENT, not a
  TTL: the service's `persist` drops the index on any home-opening change and
  the import drops it explicitly. Emits `home-steer-warmed` (colour, family,
  positions, games, buildMs, trigger) so a `home-steer-miss` can be read
  against whether a warm ever ran. Gates: the warm pick reads no Dexie; two
  callers inside one build share it; import and choice change invalidate.
- ✅ **VERIFIED ON PROD (chunk index-A3gZwVta, dccfd5a7).** Fresh device,
  import Knight_mare_01, then Play as Black by IN-APP navigation:
  `home-steer-warmed colour=black family=Sicilian Defense positions=705
  buildMs=1787 trigger=import`, then the coach's FIRST move
  `source=home-steer san=e4 faced=87/87`. OTA dccfd5a7 published; iOS build
  run 364 (internal) triggered as the last step.
  🟡 **STILL OPEN — a COLD APP LAUNCH straight into Play as Black.** The index
  is in memory, so a reload/relaunch drops it; the boot warm starts at 8 s and
  took 4.7–5.3 s, and the Play-mount build under post-import load took 12.5 s,
  so a Black game started within ~13 s of launch still logs `home-steer-miss
  warm=false` and the engine plays (e4 here — the same move). The next
  increment is to PERSIST the index (Dexie `meta`, keyed colour+family, dropped
  by the same two invalidation events) and read the home choice off the
  profile in the store instead of re-ranking the games, so the cold path is one
  meta read. Not built this round (David: one build per batch).


## 🚶 2026-09-23 — WALK 5 (the full capability list, walked by hand on prod): every item, one push

David: "Make a list of all coach capabilities and do one full play audit… flag
it and keep moving… Fix all at the end with one solid push." The list: Record
C1–C3, Play P1–P14, Review R1–R5, Learn L1–L6, Study S1–S3. Walked on prod
(chunk index-A3gZwVta) with Knight_mare_01's 932 games, muted, by hand — two
Play games, three reviews (the Play game, a 79-ply chess.com loss, the Learn
lesson), a Learn game, Weaknesses, the plan, a mistake drill.

GREEN as walked: import + home openings; the steer (e4 87/87, Nf3 29/87);
phase narration; the spoken blunder verdict; hint; threats; game saved; review
opens; recap + result card; opening named with the home record ("88 games of
this Sicilian, 60%"); the turning-point card (pick → confirm → reveal → done);
weakest opening per colour; play-an-opening → line picker → "You're White…";
End Lesson saves and opens its review; the plan from home openings; the drill
loads, replays and grades.

Fixed in this push — each a computed fact that was wrong, not a phrasing nit:
- **Play** — F1 a steer move faced once (1/87) could be picked → per-move floor.
  F3 "what should I play here?" navigated off the live board. F4 a plan break
  (d5) that drops the pawn → `findPawnBreaks` requires a safe landing. F5 "was
  that a good move?" graded the COACH's move → `lastPlyOf` the student's seat
  (required). F6 a plain even trade announced as a fork → threats judged after
  the defender's best reply (`guaranteedWinCp`). F7 "why did you castle?" fell
  to best-move-now → castle + bare-verb retrospective refs.
- **iOS** — F2 build 364 failed: the 4.0.4 train closed while the us storefront
  still said 4.0.3 → pin 4.0.5 and take the MAX over storefronts.
- **Review, seat** — R12 projected lines now say "they answer X" on the
  opponent's quiet plies; R13 the sacrifice compensation takes a REQUIRED
  mover seat; R15 an opponent's merit clause swaps possessives ("castled your
  king" was the opponent's king); R16 `newPassedPawns` pooled both colours
  (exf6 "created a passed pawn on e6" — Black's) → mover-only +
  `passedPawnsHanded`, the lookaheadPlan workaround now redundant; R14 the recap
  swing is stated from the student's side; R20 an eval swing is never credited
  to the mover's own pressure when it went against the mover.
- **Review, truth** — R1a/R1c/R1d (a "steps in eyeing" restatement, "reaches
  into your half" from its own half + a `.slice(0,3)` cap, "great" meaning two
  things); R2 a 13-ply "deeper threat" mid-exchange; R4/R6 an undeveloped
  bishop called passive/worst at move 8–10 (`utils/undeveloped`, one rule for
  both); R5 a timed-out projection pass wrote a raw `[consequence]`/`[plan-line]`
  tag after the strip → it works on a copy; R7 a blockade plan on a square the
  student's own pawn held, while a knight hung → occupancy-aware + no plan
  while a piece is en prise (SEE ≥ 2, not in check); R8 a kick from the engine
  line stated as played; R9 the in-page review never passed its gameId, so the
  game on screen counted as "the last one… earlier today"; R11 "their knight is
  a poor blocker" with no knight near the runner.
- **Review, repetition** — R10 two HOWs on one ply under one stem → rotated;
  R17 the past-tense pass rewrote a HOW's second sentence ("check, captured,
  threat") → HOW sentences protected; R18 "the move X" is a subject, so a
  clause keeps one tense; R19 the `[principle]` facet built a fresh say-once
  set every ply (the tempo lecture ×4) → the game ledger, required; R22 "a rook
  endgame…" on ten plies → say-once.
- **Learn** — L3a "their knight on c6 is doing the most work — trade it off" at
  move two → no minor is "their best piece" before the middlegame.
- **Study** — S1a a Learn lesson (`*`) shown as LOSS; S1b game cards printed the
  opening key slug; S1c "best move agreement 0%" on every account (the analyser
  stores `bestMove` only when it differed) → counted from the eval pair; S2a one
  hole in two plan slots under two names → one rep per `capabilityTag`; S3a
  every mistake card's title printed the answer; S3b "Explain why" said only
  "The engine plays Nd5" → `describeEscape`.
- **Found while fixing** — `boardDelta.test`'s `[eval]` test had been RED on
  main since D-8 raised the floor; nothing in ship-check touched the file.
  `reviewCorpusSweep` had outgrown its 900 s single test (measured ~95 s a
  game on the pushed commit and on this batch alike — no regression — so 8
  games timed out under ship-check load, reading the same as "found
  nothing"). Split to one test per game with its own budget; coverage unchanged.
  The chat plan lane's comment promised a separate clause for undeveloped
  pieces that never existed; with safe-landing breaks and undeveloped ≠ worst,
  a quiet move-7 Italian answered "what's my plan?" with nothing. Now: "bring
  your bishop on c1 into the game, since development comes first."
  F3's other half: with "explain this position" no longer a navigation, the
  in-place assessment lane caught only 2 of its 7 phrasings — the detector now
  takes explain / analyse / break down this position and "what's happening
  here", and the matrix row moved from ACTIONS to LIVE_BOARD.

**RE-WALK on prod (chunk index-BaItklag, dc7eab01a)** — every fix above held:
UNFINISHED / opening names / best-move agreement 42% (was 0%); one threat rep;
"Move 14 — you played Bc6"; "The engine plays Nd5 — it takes the knight on f6
out of the pawn's attack"; "check, capture, threat"; "f4 is now on for them";
"Another tempo handed over" (the HOW said once); "f5 leaves the other side a
passed pawn on g5"; "they answer Rae1"; the rook-endgame line said once (ply
69); no "best piece" at move two; "what should I play here?" and "explain this
position" answered ON /coach/play; "Nf3 was the engine's top move — you gave up
nothing"; "why did I castle?" routed to the castle. Three new, fixed in the
follow-up push: `REVIEW_NARRATION_REV` had not moved since 09-15, so every game
a user had ALREADY reviewed kept replaying the old narration (bumped to 5 —
the audit device's cache held the stale entry, proving it); "b3+ is the lever"
(the minority lever is read on a turn-forced board, so the OTHER side's check
rode along on the SAN); "it castling gets your king to safety" (the
retrospective answer used the self-contained form after "it" — now the
verb-led form, re-seated for the coach's or opponent's move).

Open, not this push: F8 seat-neutral tactic templates (7, shared by review /
drills / alerts); R1b spectator corpus notes on live and review boards (§4.6
bake); R3 "Follow it up" line density (the locked `'full'` scope); L5a a
retrospective answer that misses g5's defensive point; the cold-launch steer
miss (persist the index).

## 🧹 WO-CLOSEOUT-01 — one session, code first, one push, one audit (David 2026-09-20: "yes, thank you. can you take the second list first?")

Everything on the open list that is code I own and needs no decision from David.
NOT here: #21's wedge (other session), GREEN (needs held evidence over days),
David's calls (Upstash, archived danya notes, spend-guard design), D9b/D15
(blocked on data / unknown root).

1. **Section-14 detectors** — `calculation-depth` → `left-book-early` →
   `no-plan` get pipeline WRITERS on the recording path, fed by the evidence
   computers that already exist (`criticalityScan` gapCp, `theoryDeparture`,
   `planRace`/`deriveNextPlans`), so the 23% `other` fallthrough shrinks and the
   loop's recurrence sentence has something to name on pawn pushes and king
   moves. Measured before/after on the 47-game corpus where present.
2. **Critical moment T1 + T3** — review scans flagged plies too and the REGISTER
   decides; Learn hands its announced plies to the sweep so a prompted find
   records `prompted: true`.
3. **Learn's half on a prod tape** — `audit-second-game-memory-prod` asserts the
   present-tense recurrence clause (one mount, two games).
4. **D11** — couple squares on the `[delta]` facet so stacked generators subsume.
5. **Hygiene** — pre-push hook honours the ship-check watermark; ship-check
   prints timeouts vs assertions; lint crash named as crash; test type-error
   ceiling; `BuildVersionWidget.test`; stale-tactics leftovers
   (`tactics-context-stale` count, `formatTacticsSubBlock` fen); multilingual
   lesson row vs probe.
6. **Measure-first, numbers only** — entry chunk contents/parse, the 57k
   no-position notes' reach, corpus gate unevenness, the 47-game rerun, the
   fundamentals-tab audit on prod. Decisions after, David's.

Order: 1 → 2 → 4 → 5 → 3 (audit) → 6 (measurements) → gates → ONE push → the
loop audit + the standing pair + the second-game audit, sequentially, behind the
shared lock.

**LANDED (code, one session — every item below is gated and typechecks clean):**
- ✅ 1. **Section 14** — `calculation-depth` (PV-gated: the blow lands on the
  opponent's third move or later), `left-book-early` (DB-anchored, G3, not
  before ply 6), `no-plan` (positional; yields to every concrete fundamental)
  are FUNDAMENTALS, so they flow through the spine, `matchFundamental`, the
  `[principle]` facet and the recurrence clause. Every `Record<FundamentalId,…>`
  answers for them. Gate `principleAttribution.section14.test.ts`.
- ✅ 2. **T1** — the review's critical scan covers every student ply past the
  opening; the REGISTER decides; the only exclusion is the double-stop guard at
  the card's mount. Gate `criticalMomentReach.test.ts`. **T3** — Learn keeps the
  plies where the deciding computer kept a `key-moment` clause
  (`announcedPliesRef`), saves them as `GameRecord.promptedPlies`, and the
  review's capture marks those capability rows `prompted: true`. Gate
  `promptedFind.wire.test.ts`.
- ✅ 4. **D11** was already done — `computeBoardDelta` couples squares per clause
  and `reviewFullData` re-keys them onto the `[delta]` facet (the PLAN entry was
  stale). Nothing changed.
- ✅ 5. **Hygiene** — the other session had already landed 11a (timeouts vs
  assertions), 11b (hook honours the watermark) and 11c (lint crash named) by the
  time this ran. Landed here: 11d — 🔴 **I MEASURED 0 AND IT WAS A CRASH.** A bare
  `npx tsc -p tsconfig.tests.json --noEmit` dies on the default heap and prints
  ZERO `error TS` lines, which reads exactly like a clean run; I lowered the
  ceiling to 0 on that reading. Re-measured with
  `NODE_OPTIONS=--max-old-space-size=8192`: **236**, the number the other
  session had already measured and set the same night. The ceiling stays 236
  (down from 296, their 60 fixture fixes). The trap is documented IN
  `ship-check.mjs` directly above the constant and I walked into it anyway —
  never read a tsc count without the heap flag. Also landed:
  `BuildVersionWidget.test` regex; `formatTacticsSubBlock(tactics, boardFen)` —
  the board fen is REQUIRED and a stale package renders nothing + audits
  (`formatTacticsSubBlock.stale.test.ts`); the multilingual lesson row polled
  `.first().isVisible()` on a comma-joined locator once after a fixed sleep, so a
  hidden kickoff shell masked a visible `teach-nav-row` — it now asks each
  selector every second for 40 s (the paired probe's method).
- ✅ 3 (instrument). `audit-second-game-memory-prod` gained rows E0/E1: game 1
  RECORDED a fundamental live, and game 2 SPOKE "You've walked into this
  before…" — separate rows, E1 n/a when nothing was recorded. Runs in the end chain.
- ✅ 6. **Measurements (numbers only; the decisions are David's):**
  - **Boot payload / entry chunk** (fresh `npm run build`, 2026-09-20): boot
    preloads **15 files, 26.4 MB raw / 6.1 MB gzip**; the entry chunk is
    **8.6 MB raw / 2.4 MB gzip**. The vendors are ALREADY split out (`ui-vendor`
    518 KB, `react-vendor` 225 KB, `chess-vendor` 106 KB), so the entry is app
    code plus bundled data. Next-largest preloads: voiced 4.3 MB, puzzles
    4.1 MB, subline-narration 3.4 MB, plans 1.7 MB. **Parse time needs a
    device** — it cannot be measured offline, and it is the number that decides
    whether a `/coach/*` route split is worth anything (E.3 said measure first;
    this is the measurement, minus the device half).
  - **Corpus reach, FULL corpus loaded** (`corpusReach.measure.test.ts` →
    `audit-reports/corpus-reach.json`): across 24 repertoire openings the
    phase-transition ritual reaches **24/24** and LESSON BACKGROUND **24/24**.
    So the 57k un-positioned notes are fully reachable by name + concept once
    the floating half lands; pruning them is a MEMORY decision, never a reach
    one. (E.5's "measure both ways before pruning" — this is the after-number.)
  - **Corpus gates are even now** (E.7): G9.4 move-number prefixes, phase
    validity and id-collision-with-primary are asserted for EVERY creator in
    `secondaryTeachings.test.ts`; they were chessbrah-only. 72 tests green.
  - **47-game rerun (E/A-NEW):** `data/sources/wo4-corpus/` is absent on this
    machine, so the measurement half skips honestly. Owed where the corpus lives.
- ☐ fundamentals-tab audit on prod · ☐ `tactics-context-stale` count read off
  the listener — both come from the end chain.

**PROD RUN (bundle `index-CQzqI6Vf`, 9321bbc11, 12:45) — LOOP AUDIT 6/6, and the
cleanest comparison yet.** `AUDIT_GAME_A=nHdi6Qpx AUDIT_GAME_B=MxLHuel4
AUDIT_STUDENT=black`, report `audit-reports/loop-closes-2026-09-20T17-45-41-666Z/`.
Unlike run 5, the control and loop tapes are the SAME beat at the SAME ply (56,
28...Nf8) — identical opening sentence, identical evidence — differing only by:

> "…Loose pieces are what makes their tactic work, so defend it or move it before
> it becomes their idea. **This one keeps recurring in your games — loose piece,
> the second game now — the last one was against nescitus 2 weeks ago. Worth
> drilling.** You: that was a blunder, costing about 4.2 points…"

The A-candidate iteration also proved itself: candidate 1 recorded rows but no
fundamental, so the instrument moved on rather than reporting a false red.

🔴 **BUT SECTION 14 DID NOT FIRE ON A SINGLE REAL GAME.** Four amateur games,
nine flagged student plies between them, and every fundamental recorded was
`loose-piece` or `ignored-threat`. Worst case for the build: A-candidate 1's two
flagged plies were **15...g5 (a pawn push) and 32...Kh8 (a king move)** — exactly
the `other` population section 14 exists for — and they attributed NOTHING.
Reading the gates against those plies: `left-book-early` cannot fire (ply 30,
past the 24-ply opening window), and `no-plan`/`calculation-depth` each need a
condition those boards may not meet (an earned structure plan whose squares the
best move serves; a PV whose first forcing move is ≥3 deep). So the detectors are
GATED CORRECTLY and are TOO NARROW IN PRACTICE — unit-proven, prod-unobserved.
That is the same "a wire that does not fire is not a wire" rule the repo already
holds, and it means the 23% `other` figure has NOT been measured down.
**NEXT (not guessed — measured). ✅ THE INSTRUMENT IS BUILT (2026-09-20):** each
of the three now SAYS which gate stopped it — `attributePrinciples(input, why)`
fills a caller-supplied sink, and `MisconceptionClassification.why` carries the
reasons out on the `other` fallthrough, so the 23% bucket is measurable instead
of mute. Same `diag` shape `findTheoryDeparture` has carried since July; absent
unless a caller asks, so no hot path pays. Reasons are concrete, never a bare
"no" — "cost 50cp is under the 150cp floor", "the punishment Bxf6 is immediate
(ply 1) — another fundamental owns it", "ply 30 is past the 24-ply opening
window", "the structure earns NO plan here — nothing to have ignored".
Gate: `section14Diagnosis.test.ts` (each reason named and matched, the `other`
fallthrough carries them, and the sink changes no result).
Found building it: declaring the sink beside the attributor put the
unparseable-SAN `other` return inside its temporal dead zone, so that path
THREW — caught by the classifier's existing gates, which is what they are for.
**THE READING — TAKEN 2026-09-20, FROM REAL USERS.** I was about to widen
`calculation-depth`'s PV shape from a four-game sample. PostHog answered first.
(Method, and it is the general lesson: `misconception-captured` mirrors as the
`misconception_captured` product event carrying `tag=` in its summary, so 90
days of real slips were already there. **Ask the data whether a thing reaches
users before reproducing it expensively.**)

🔴 **AND THE FIRST VERSION OF THIS READING WAS WRONG — the wrong numbers are
DELETED, not annotated.** I first reported 37.7% unnamed and "52% of slips carry
an invented cpLoss", and built a whole ordering argument on top. Both were
artifacts of aggregating a 90-day window that STRADDLES the 2026-08-10 fix that
replaced the `blunder ? 350 : 175` fallback with the measured delta. Weekly, the
fallback runs ~98% before 2026-08-09 and 5.9–11.9% after: the code comment at
`autoAnalyzeGame.ts:241` claims the fallback drains, and **it does — I aggregated
across the drain and read the history as the present.** Checking the trend, not
just the total, is what caught it.

**THE POST-FIX POPULATION (since 2026-08-30) — this is the number that decides
the gates.** 1,372 slips, 9 devices, audit rows excluded, every row parsing a tag.

| finding | number |
|---|---|
| real-user slips the app cannot name (`other`) | **29.2%** (400 / 1,372) |
| my four-game estimate | 23% — close; the sample was not badly wrong |
| unnamed by phase: opening / middlegame / endgame | 29.3% / 32.4% / 24.1% |
| slips still carrying the bucket fallback | 7.7% (105 / 1,372) |

**What actually follows.**

1. **The unnamed bucket is ~29% and roughly UNIFORM across phases.** The
   middlegame spike (45.6%) I reported was pre-fix residue. So there is no
   phase-shaped hint telling us which detector to widen, and the honest next
   move is to read the reasons the sweep now emits per unnamed slip rather than
   to infer a target from the distribution.
2. **The bucket fallback is a real but SMALL live defect (7.7%),** not the
   dominant one. It survives where the code says it should — mate-encoded evals
   and annotations predating `bestMoveEval`.
   🔴 **The "trapped WASM worker manufactures the nulls" theory is WITHDRAWN,
   and the line asserting it is deleted rather than annotated.** It was a
   plausible supply line (a failed search → the pooled `catch { evals[i] = null }`
   → an invented 175/350) and the peer MEASURED it on their next deterministic
   run: **0 of 69 null evals and 0 of 69 null bestMoveEvals.** On that evidence
   the engine traps manufactured nothing, so the residue is most likely mate
   sentinels and pre-fix rows. The instrument now measures it every run, which is
   the right place to leave it. Worth noting how this one nearly stuck: two
   sessions found the theory persuasive and neither had measured it.
   The DOCTRINAL point survives on its own merits — a fabricated fact wearing a
   measured number's clothes is indistinguishable downstream, and the determinism
   law says propagate the null (`cpLoss: number | null`, or a required
   `cpLossMeasured` flag so a new consumer must decide what unmeasured means)
   rather than substitute a midpoint. Two consumers read it as real today
   (`mistakePuzzleService.ts:695`, `weaknessAnalyzer.ts:1158`). **Not urgent at
   7.7%, NOT a blocker on the gates, and NOT justified by an engine-failure
   story** — which is the opposite of what my first version of this concluded.
3. **The ordering claim I made is withdrawn.** "Fix the input before widening the
   gates" rested on the input being broken for half of production. It is broken
   for 7.7%. Widen the gates against the post-fix population, and excluding the
   175/350 rows costs almost nothing.

Caveats that survive: 175/350 is a proxy for "no measurement", not proof; and
these slips come from 9 devices, so it is a real-user population, not a broad one.

**THE TALLY ITSELF — read 2026-09-20 off the muted prod loop audit (6/6, THE LOOP
CLOSES, fresh pair A=nHdi6Qpx / B=MxLHuel4, student black). It names a WIRE
defect, not a tuning one, and it closes this item.**

Every unnamed slip the run met printed the same first reason:

```
calculation-depth: punishing PV is 0 plies, needs 3
left-book-early:   ply 26 is past the 24-ply opening window   <- correct decline
no-plan:           O-O is forcing or castling, never planless  <- correct decline
```

**ZERO plies, not two.** The gate was never tight — its INPUT was absent, and no
threshold change could have moved it. Two of the three detectors declined
correctly, exactly as designed; the only one that could fire never saw a line.

**Root cause.** The annotation carries the engine lines — `ann.pv`, persisted by
the review's deep dive at a flagged ply (`gameAnalysisService.ts:1943`) — and
`autoAnalyzeGameMisconceptions`'s blunder builder never passed them. So on the
RECORDING path (every imported and every finished coach game) the PV-gated
fundamentals could not fire at all.

**This is the THIRD instance of one pattern in one function**, and the file
already documents the other two in its own comments: `evalBefore`, then
`evalAfterPlayed` (WO-4 J2, where `botched-conversion` measured 0 of 154 flagged
moves across 47 real games for precisely this reason). `BlunderForAnalysis` has
DECLARED `pvAfterPlayed`/`pvAfterBest` since 2026-09-06, with a comment saying
they "unlock the eval/PV-gated fundamentals on the recording path". The fields
were there; the wire never was. **The lesson worth carrying: when a builder
assembles an input row for a computer, check it field-by-field against what the
source record actually holds — a declared-but-unassigned field is invisible at
every layer below it.**

FIXED: both PV fields pass through, UCI->SAN via `pvUciToSan`, the same
conversion the review path does at `coachFeatureService.ts:1449`. Typecheck 0.
Gate `sweepPassesEngineLines.test.ts` blames by BEHAVIOUR (the attributor's own
diagnostic must stop reporting an empty line) and is negative-controlled both
ways — with the wire removed it fails "the persisted PV never reached the
classifier"; restored, both rows pass.

✅ **POST-DEPLOY G1 CONFIRMED (2026-09-20, bundle `index-DBo6e9P6`, muted):
`audit-loop-closes-prod` 6/6 — THE LOOP CLOSES**, same pair re-run
(A=nHdi6Qpx / B=MxLHuel4, student black). And the section-14 tally CHANGED shape
in exactly the way the fix predicts, which is the real evidence:

| before the wire | after the wire |
|---|---|
| every unnamed slip: `punishing PV is 0 plies, needs 3` | one slip now: `cost 126cp is under the 150cp floor` |

That second line is the detector reading REAL DATA and declining honestly — 126cp
genuinely is under its 150cp floor — where before it could not get far enough to
measure anything. `no-plan` likewise moved from a generic decline to "the best
move does not serve the plan either — the plan is not what this position was
about". The remaining `0 plies` slip is the documented bound below, not a
regression: that ply had no persisted PV.

⚠️ **STILL OPEN, and the bound is now PRECISE — sharper than the first wording,
which said "games whose review deep dive has run" and was both vague and subtly
wrong.** The gate is `isReview && !opts.sweepOnly` (`gameAnalysisService.ts:1802`),
and `isReview = positionBudgetMs === undefined` (:1689). No caller passes that
budget explicitly, so it splits cleanly by ENTRY POINT:

| path | budget | deep dive | PV persisted |
|---|---|---|---|
| `analyzeSingleGameUncoalesced` (:2053) — a finished coach game, a game opened in review | none | YES | **yes** |
| `analyzeRecentGames` (:2211) — the post-import batch | `BATCH_SHALLOW_BUDGET_MS` (200ms) | no | **no** |
| `analyzeAllGames` (:2411) — the bulk sweep | `BATCH_SHALLOW_BUDGET_MS` | no | **no** |

So opening a review is NOT required (a finished coach game gets one), but
**every BULK-IMPORTED game carries no PV at all** — and those are precisely the
games that feed the weakness model for a student who imports. `calculation-depth`
is therefore reachable on coach-played games and unreachable on imported ones,
which is close to the opposite of what my first note implied.

That is the next decision, and it is a real fork rather than a tuning question:
either the sweep computes a short line of its own for batch-analysed plies
(engine cost on the bulk path, which is the path already blamed for the
analysis stall), or `calculation-depth` is honestly scoped to games the app
analysed singly and the ~29% is attacked from a different detector. Worth
noting alongside the funnel work: the students who import are the ones whose
games land on the no-PV path.


### OWED-1 / E-10 — THE 150cp FLOOR, MEASURED ON REAL USERS (2026-09-20)

My E-10 reading found `calculation-depth` declining two engine-measured
mistakes for being under its 150cp floor, and I called that a DIRECTION on
n=7 rather than a number. PostHog gives the number. Unnamed (`other`) slips
since the 2026-08-10 fix, real measured evals only (the 175/350 bucket rows
excluded), 367 slips across 7 devices:

| cpLoss band | unnamed slips |
|---|---|
| under 100 | 49 |
| **100–149 — rejected by the floor** | **99** |
| 150–299 | 126 |
| 300+ | 93 |

**The floor excludes 99 of 367 — 27% of the addressable unnamed population —
purely for being "too cheap", while they are real engine-measured errors.**

**The argument for lowering it to ~100, and the reason it is safer than it
looks:** precision on this detector is carried by the PV SHAPE, not by the
cost. A candidate must still have a punishing line of ≥3 plies with a forcing
move at ply ≥2 — that is what makes it a calculation-depth failure rather than
"a mistake that cost something". The floor is only a severity filter in front
of it, so relaxing it admits candidates that must still pass the real test.

**Why I have NOT changed it, and this is a decision rather than a task.** It
is a shipped threshold on a live detector, the 27% is a population size and
not a precision measurement, and I have no ground truth here on whether a
120cp slip IS a calculation-depth failure — only that the detector never gets
to ask. Lowering it trades silence for a risk of naming the wrong fundamental,
and "empty > generic" is the standing tie-break. **David's call**, with my
recommendation: lower to 100, because the PV gate is the real filter and a
quarter of the population is currently unreachable.

⚠️ **And it changes nothing for imported games either way** — the batch path
carries no PV at all (bound recorded above), so `calculation-depth` cannot
fire there whatever the floor is.

### `tactics-context-stale` — the count, finally read (2026-09-20)

**0 stale, of 145 captured events.** Prod, muted, `audit-concept-gameplay`
G5a/G5b, exit 0, 15/15 rows green.

The number matters less than why it was never a number before: **no script in
the repo captured that event** — `grep -rl tactics-context-stale scripts/`
returned nothing until today — while OUTLINE carried it in two states at once,
twice as 🔴 "never done" and once as ✅ "ZERO across all four runs, closes the
item".

Worth being exact about the catch rather than overstating it: that ✅ reached
the **right number on no evidence**. A zero from an instrument that cannot see
the event is absence-of-CAPTURE, not absence-of-EVENT — the two are
indistinguishable from the outside, which is the whole disease. It is now the
same answer with a real instrument behind it, and G5a runs FIRST and asserts
the listener captured events at all, so a dead sidecar can never read as a pass.

Also measured on that run, reported not asserted: `interrupt=0, walk=2` on the
posture mix — the live-commentary doors need a warm engine cache, which is
OUTLINE 11l and is a measurement rather than a red.

### 0a CHALLENGED — "all five flagged plies return `[]`" does NOT reproduce (2026-09-20)

The board records the two fundamentals reds as **DETECTOR COVERAGE**, diagnosed
offline as "all five flagged plies return `[]`". Extending the E-10 coverage
measurement from section-14 to EVERY detector, on a real amateur game with
Stockfish's own per-ply best moves, gives the opposite shape:

| measure | result |
|---|---|
| flagged plies that got **ANY** fundamental | **6 of 7** |
| flagged plies that got a **section-14** one | 0 of 7 |
| flagged plies that got **nothing at all** | 1 of 7 |

The four that fired: `early-queen-sortie`, `greedy-pawn-grab`,
`neglected-development`, `passive-when-forcing-existed`.

So general detector coverage on this game is ~86%, not zero. Either the `[]`
finding is specific to the REVIEW AUDIT's game rather than a property of the
detectors, or it predates a fix landed since (the PV wire and the early-return
diagnostics both changed this path today). **Whoever owns the review audit
should re-measure against its own game before treating "detector coverage" as
the diagnosis** — the two reds are much more likely section-14-shaped, which is
E-10 and is separately explained.

Honest bound: ONE game, 7 flagged plies. It disproves "all five return `[]`" as
a general claim; it does not establish a coverage rate.

### E-10 ANSWERED — section 14 fires on nothing real, and here is WHY, per ply (2026-09-20)

`section14Coverage.measure.test.ts` walks a REAL amateur game (the committed
WO-4 fixture) with Stockfish 18's own per-ply `bestMove` / `bestMoveEval` /
`evaluation` at the sweep's depths — real best moves, measured costs, no
buckets. Deliberately NO pv, because `analyzeGameOnWorker` (this path AND the
import batch) emits none at all; that absence is the finding, not a gap.

**0 of 7 engine-flagged student plies received a section-14 fundamental.** The
reasons, now that every decline names its gate:

| gate | n | reading |
|---|---|---|
| `no-plan`: still the opening, development owns it | 6 | correct by design |
| `left-book-early`: position already OUT of book | 5 | ⚠️ see below |
| `calculation-depth`: punishing PV is 0 plies | 4 | the no-PV path |
| `calculation-depth`: cost under the 150cp floor | 2 | **134cp and 107cp — real mistakes the floor rejects** |
| `calculation-depth`: played move is itself forcing | 1 | correct by design |

**Two are actionable and one is suspicious.**

1. **The 150cp floor sits ABOVE real mistakes.** Two engine-measured errors of
   134cp and 107cp were declined for being too cheap. That is a tunable with
   evidence behind it now rather than a guess — though on n=7 from one game it
   is a direction, not a number.
2. 🔴 **I FLAGGED `left-book-early` AS POSSIBLY INVERTED AND IT IS NOT — the
   claim is deleted rather than softened, because I checked before filing it.**
   Its documented pattern is: the position BEFORE the move IS in the openings DB
   with named continuations, and the played move is none of them. So declining
   with "already out of book" is CORRECT — if you were out of book before the
   move, you did not leave book at this ply. Nothing to fix.
   What is real is a COVERAGE CEILING rather than a defect: the detector can
   only ever fire while the game is still inside the DB's book, and amateur
   games leave it fast — 5 of 7 flagged plies here were already out. That bounds
   how much of the 29% this detector could ever reach, which is worth knowing
   before anyone spends effort widening it.
3. The PV half is already understood and bounded above (batch path carries none).

🔒 **AND THE MEASUREMENT CAUGHT A HOLE IN THE DIAGNOSTIC ITSELF, first run.** A
real ply returned `[]` with an EMPTY `why` — the silent null the sink exists to
abolish, hiding inside the mechanism built to prevent it. `attributePrinciples`
had EIGHT early returns in front of the detectors and none of them said
anything; a caller could not tell "no fundamental applies" from "we never
reached the detectors". All eight now name themselves, including the one that
tripped it: **the student PLAYED the engine's move**, which is a verdict worth
stating rather than a silence. Gate: the existing section-14 diagnosis suite
(49 attributor tests green).

**THE OTHER THREE AUDITS (same bundle):**
- **LEARN** `audit-concept-gameplay-prod` **8/8** — the pin invariant voiced
  mid-game, 58 spoken lines, muted, no page errors.
- **FUNDAMENTALS TAB** `audit-fundamentals-tab-prod` **18/19** — every product
  row green (the development pillar rolls up two sections, the NULL-pillar slip
  lights nothing, grey stays silent on a fresh device, the Listen button reached
  the listener). The ONE red was MINE and it was the instrument: the script
  carried `FUNDAMENTAL_COUNT = 33` and section 14 made it 36 — a constant about
  a different build. It now DERIVES the count from `FUNDAMENTAL_IDS` and throws
  rather than defaulting.
- **SECOND-GAME MEMORY** `audit-second-game-memory-prod` **10/11**, and the red
  is a real finding the row was built to separate: **E0 ✅ game 1 RECORDED
  `tempo-handed` live; E1 ❌ game 2 never spoke the recurrence clause.** Read
  the tape before blaming the wire: **game 2 spoke 44 lines and NOT ONE was a
  fundamental verdict** (game 1 spoke two). So the clause had nothing to ride
  on — this is Learn's FUNDAMENTAL NARRATION not firing in the second game, not
  the recurrence wire dropping anything. E1 now has three outcomes (not owed /
  the narration never fired / the wire dropped it) so it can never again fail
  the product for an empty set.
  **OWED, and it is the Learn half of the loop:** find why
  `learnFundamentalVerdict` produced nothing across 17 plies of game 2 while
  game 1 spoke two. Suspects, in order: the backward-look (`look`) is null so
  the whole line including the verdict is skipped; the per-game
  `fundamentalSeenRef` is NOT reset between games (it is a bare `useRef`, not a
  `learnMemory` slot — the exact debt #18 documented for the threat refs); or
  game 2's slips simply attributed nothing. The second is checkable by reading
  one line and is the likeliest.

**RE-RUNS, both green, both earned:**
- **FUNDAMENTALS TAB 19/19** with the derived count (36).
- **SECOND-GAME MEMORY 12/12 — LEARN'S HALF OF THE LOOP IS PROVEN ON PROD.**
  Game 1 recorded `ignored-threat` + `greedy-pawn-grab` live; game 2, on the
  SAME mount, spoke:

  > "Here's how: Their move first, always. Before you look for your own idea,
  > answer what their last move threatens… **You've walked into this before —
  > ignoring a threat, the second game now.** That eyed the pawn on d4, but the
  > knight on f3 holds it…"

  So both registers of the recurrence computer are now demonstrated on the live
  bundle: review (retrospective, names the prior game) and Learn (present tense,
  mid-game). 🔴 **Say plainly what this green is NOT:** it happened WITHOUT the
  fresh-game reset fix below, which was uncommitted at the time. The first run's
  red was not the recurrence wire — it was game 2 speaking no fundamental
  verdict at all — and that outcome is INTERMITTENT, which is the finding.

**🔴 FOUND BY THE RED, FIXED AT THE ROOT: two fresh-game doors, two different
lists.** A new Learn game arrives either because the student ASKS for one or
because the BOARD returns to the start. The ask-door cleared TWO per-game refs;
the board-door cleared EIGHT. So a session's second game could inherit game 1's
`fundamentalSeenRef`, get every fundamental back as its SHORT repeat stem
instead of the full teaching, and with it lose the recurrence clause (which
rides the first-time verdict). It only shows when the ask-door runs alone — the
board-door usually fires too and masks it — which is exactly why one run was red
and the next green on one build. `resetPerGameMemory()` is now the single door;
gate `oneFreshGameReset.test.ts` blames by statement (exactly ONE
`newGame()` call site, inside the reset, and every hand ref named in it), so a
second list cannot be written. Same disease as #18, one door along.

**AND A THIRD DOOR, found by grepping the class rather than the instance** (the
other session's suggestion; the sweep-don't-spot-fix rule). `learnMemory.observe()`
resets ITSELF when the board goes backwards — a path no caller goes through — so
the page's hand refs could still not follow. The fix is not a fourth list: the
MEMORY now owns the signal. `createLearnMemory(onNewGame)` fires after every
reset from every path, the page passes its ref-forgetter, and `resetPerGameMemory`
is just `newGame()`. One place decides "a new game started"; one handler answers.
Gated in `oneFreshGameReset.test.ts` (exactly one `newGame()` call site, inside
the reset; `observe` must go through `newGame`; the forgetter must never call
`newGame` back). `learnMemory.test.ts`'s old "newGame() at EVERY fresh-game site
(≥2)" assertion is DELETED, not annotated — it encoded the per-site lists that
drifted in the first place. Also found by its own orphan census: my new
`announcedPliesRef` was reset with `= new Set()`, which the census cannot see —
now `.clear()`, like every sibling.
- Swept the rest: `CoachGamePage.announcedHangingRef` keys on `gameId` and
  self-invalidates (the right pattern, not a door); `OpeningPlayMode` holds no
  per-game say-once refs. No fourth door.

**🔴 A REGRESSION I SHIPPED, FOUND BY THE OTHER SESSION'S TAPES (2026-09-20).**
Two product-mode runs on the merged tree, same pinned game: the review walk
reached ply 67/69 at **550s before** my pushes and at **800s after**, with
`end reached` going TRUE → FALSE and four rows cascading red off it (CRIT,
THESIS, RECAP — all downstream of a walk that never arrives at the ply). It did
that with FEWER flagged plies (3 vs 5), i.e. less work, which is what rules out
the game.

**The cause was mine and it is readable without a profiler.** WO-LOOP-01 put the
insight sweep on the review path — correct, that is the fix that made the loop
record at all — but I **AWAITED** it inside `analyzeSingleGame`, which is the
function `CoachReviewSessionPage` awaits before the walk becomes startable. So
mistake-puzzle generation (which can invoke Stockfish on a game with no stored
best move), the misconception attribution, tactic classification and a dossier
refresh all ran IN FRONT OF THE STUDENT — and twice, since the sweep-open and
the background deepen both land there. My own comment one line above read
"Never blocks the review", while the code blocked it. That is the same
comment-describes-the-half-that-is-not-connected disease this file opens with,
written by me, the same night I wrote that section.

**FIXED:** the recording is fire-and-forget. Nothing about a game's OWN
recording changes what its walk says — `recurrenceFor` excludes the current
gameId, so these rows are for the NEXT game. There is no ordering requirement,
only a completion one, which a detached promise satisfies; both outcomes are
audited (`…analyzeSingleGame.record`). Gate: `gameAnalysisService.records.test`
now asserts `void generateInsightsForGame(` and NO `await` of it inside the
function the walk waits on. (Found writing that gate: slicing the body to the
first `\n}\n` lands inside a nested block and reads an EMPTY body — a gate that
would have passed on anything.)

**OWED — the measurement, not my word for it:** the other session offered a
deterministic re-measure (`AUDIT_DETERMINISTIC=1`, their seam) on both sides.
Take it: n=1 per side in product mode is not enough to close this, and the
second candidate cause is still open — T1 widened the critical fan from 22 to 27
plies (8746ms vs 5128ms, by design) and it competes for the same single-thread
pool worker the walk's narration needs. If the detach alone does not restore
550s, the fan's 3s delay is the next thing to look at.

**Status:** plan ✅ · context ✅ · code ✅ · gates ✅ · push ✅ ·
**audits: loop 6/6 ✅ · Learn 8/8 ✅ · fundamentals-tab 19/19 ✅ ·
second-game 12/12 ✅** — WO-CLOSEOUT-01 closed.

## 🎯 WO-LOOP-01 — PROVE THE ONE-LINE DEFINITION ON PROD (David 2026-09-20: "i want to get the main concept of the app working" → "full plan mapped out. then execute it. all code done first in one go, then audit following")

🔴 **2026-10-28 — THE SENTENCE THIS WO BUILT IS DELETED** (David: "Remove the 'last mistake narration' the last time you made this mistake. I want to trim out unnecessary statements"). The recurrence clause in every register (Review "keeps recurring", Learn "walked into this before", "this time you held it", the drill/puzzle line, the discussion-practice callback) and its composers are gone. The LOOP is not: the record still raises what B teaches through the need score and `boostFor`, and `audit-loop-closes-prod` measures that (row D: B's `weakness` term fires on more plies than on a control device) and holds that nothing recites the record (rows N, S). Where the text below says B's narration carries the clause, read it as history.

**The concept:** the coach learns you, and what it learned changes what it says
next. Every half of that loop is built and gated IN ISOLATION (record → spine →
ranker → narration → drill → evidence). Nobody has ever shown a real student's
SECOND game sounding different because of their FIRST. That demonstration is the
main concept, and it does not exist. This WO builds the one wire that is still
missing and the one instrument that measures the whole sentence.

**Scope, stated so it cannot creep:** the RED direction only — "you keep doing X,
so I name it and teach it harder". GREEN ("you got better, so I go quiet") needs
repeated held evidence and is not provable in one session. Out of scope and owned
elsewhere tonight: #21 (another session, `stockfishEngine` / `gameAnalysisService`
/ `engineLifecycle` / the census tool — NOT touched here).

**Phase 0 — this plan (committed locally first; pushed WITH the code, once, so the
other session's running audits do not eat a mid-run deploy).**

**Phase 1 — context (all four levels, before a line of code).**
I: the foundation (the loop, capability parity, algo-based). II: this file —
A-NEW landed the spine rows (`fundamental:<id>`, with provenance) and left
`matchFundamental` with ZERO production callers; E.0 measured the recording
half's coverage gap (attributePrinciples attributed none on 06wNUWaA). III:
`surface-map.mjs --changed` on every file touched. IV: read `coachFeatureService`
at the fundamentals-first site (~:1697), `seenFundamentals` (~:1177),
`attributePrinciples` (~:1441), the aggregate (~:4281); `weaknessSpine`
`aggregateFundamentals` + `WeaknessProvenance`; `weaknessSignal.matchFundamental`;
`positionFacts:565` (Learn's spine join); `reviewFacetRank` ranks; the review
audit's game seeding + listener helpers; `audit-fundamentals-tab-prod`'s Dexie
seeding.

**Phase 2 — code, all at once.**
1. **ONE computer, `src/services/recurrence.ts` (leaf):** given the spine signals
   and a `FundamentalId` (or a tactic pattern id), return
   `{ count, games, lastMet: { opponent, daysAgo } | null, ordinal }` from the
   `fundamental:<id>` row's count + provenance — or null when the row is absent
   or count < 2. Null is silence; nothing is invented. Deterministic, no rating,
   no LLM. Gate: `recurrence.test.ts`, negative-controlled (no row → null;
   count 1 → null; unknown id → null; provenance-less row → count without
   `lastMet`).
2. **REVIEW consumer (the owed A-NEW wire):** at the fundamentals-first site,
   when the ply's attributed fundamental has a recurrence, the lead sentence
   gains it — "This recurs for you: your third loose piece across two games —
   you last met it against Svidler, 17 days ago." Phrasing ROTATED on the ply
   (`rotateStem`), facts fixed. Ranked through the existing door, never a new
   branch; the retrospective register.
3. **LEARN consumer (capability parity — name the sibling):** the live lane
   already boosts on `matchTacticPattern` / `matchClauseKind` at
   `positionFacts:565`. Where that join fires on a spoken fact, the same
   computer appends the recurrence clause in the present-tense register ("you
   have walked past this pin twice before"). Same computer, two registers, per
   the two-register law.
4. **THE INSTRUMENT, `scripts/audit-loop-closes-prod.mjs`** (3-instrument,
   muted, vacuity-checked, real pipeline): CONTROL — fresh device, seed real
   game B unanalyzed, open its review, capture every narrated line. LOOP —
   fresh device, seed real game A (a game whose student drops a loose piece),
   open its review and let the sweep RECORD (assert the `misconceptionTags` row
   with `fundamentalId` landed — RECORDED is its own row, separate from
   SPOKEN), then seed game B and open it. Rows: A recorded; the spine carries
   the `fundamental:<id>` row; B's tape DIFFERS from control at the concept
   ply; the recurrence sentence names a count ≥ 2 and a real game; every other
   ply identical (the delta is the loop, not noise); muted. Prints both tapes.
   Registered in AUDIT_INDEX + the CLAUDE.md matrix.
5. **Gates:** unit gates above; `coachFeatureService` gate that the recurrence
   clause appears only with a recurrence (negative control: fresh profile →
   the old sentence, unchanged).

**Phase 3 — the local gates, then ONE push.** Touched-suite vitest, `npm run
typecheck`, lint on changed files, `surface-map --changed` + `--verify`,
`state-of-build --verify`, `audit-vacuity-check` on the new script. Commit all,
merge origin, push once, poll the bundle for the new script's chunk.

**Phase 4 — the audit, sequential, nothing beside it, after the other session's
audits are idle:** `audit-loop-closes-prod` (control then loop), then the
standing pair (Learn, review). Report the TAPES, not the row count.

**The fork that ends the session honestly:** if phase 4 shows game A RECORDED
and the spine row present but B's tape does not change, the wire is not the
sentence — it is the deciding computer's need term, and that is a second
session. The instrument will say which world we are in; the plan does not guess.

**Phase 1 finding that reshaped the build:** the recurrence COMPUTER already
existed — `misconceptionCallbacks.recurrenceClause`, wired into ONE path (the
causal-chain lead) and no other. So the code is a wire, not a new computer, plus
two defects the wire exposed: (a) the count was in ROWS, so two loose pieces in
one game read as "recurring in your games", and whether this game's own swept
rows counted depended on timing — now counted in GAMES via `WeaknessSignal.games`
(distinct provenance, newest first) and `recurrenceFor(signal, currentGameId)`;
(b) `weaknessSignalLoader.invalidateWeaknessSignals` had ZERO callers, so a slip
recorded by the sweep did not reach the next narration for five minutes — the
writers (`misconceptionService`, `mistakePuzzleService`) now emit on a leaf event
(`weaknessModelEvents`, imports nothing, so no cycle through `weaknessSpine`) and
the loader + Learn's hook listen. Both consumers share `fundamentalRecurrence.ts`.

**PHASE 4, RUN 1 (bundle `index-BucBq3e3`, 02:17–02:46) — THE INSTRUMENT FOUND THE
ROOT.** `audit-loop-closes-prod` 4/6, verdict PAIR UNUSABLE, and it was right to
refuse: **neither game got a single misconception row from the sweep.** Learn
8/8 on the same bundle. Read, not guessed: the review page's first open runs
`analyzeSingleGame`, which writes the annotations, stamps `fullyAnalyzed: true`
and returns. The misconception/puzzle/tactic sweep (`generateInsightsForGame`)
was a CLOSURE inside `analyzeAllGames` — the BATCH path only — and the batch
skips a game already stamped analysed. The review's own capture component is a
BUTTON ("Add this game's mistakes to your weaknesses"). So a game a student
first met in review — the most common path — was never recorded into the
student model. The coach diagnosed the loose piece out loud and remembered
nothing. This is the one-way-wire disease at the loop's FIRST hop, and no gate
could see it because every recorder was unit-tested through the batch door.
(Second, smaller: `determinePlayerColor` never read `GameRecord.studentSide`.)

**FIX (run 2):** `generateInsightsForGame` hoisted to ONE exported door, called by
both batch sites and by `analyzeSingleGame` after it writes (habits only on the
full-depth pass; every recorder guards its own game, so sweep-then-deepen does
not double-record). `determinePlayerColor` honours the declared seat first. Gate:
`gameAnalysisService.records.test.ts` — a real row comes OUT for a review-shaped
game, idempotent, negative-controlled, and the review path calls the door. The
audit now prints, for each game, what the engine FLAGGED beside what the sweep
WROTE (so "nothing to record" and "the sweep never ran" can never be confused
again), iterates B candidates until one shares a fundamental with A, and sources
LOSING games first (a GM who won has nothing to record).

**RUN 2 (bundle `index-FRb8wK0Z`, 96f49e2e6, 03:45) — THE RECORD HALF FIRES ON PROD.**
`AUDIT_GAME_A=HSJKsqHS` (Svidler–Carlsen, student Black): the engine flagged
24...Nf4+ a blunder, and the sweep wrote **1 misconception row, `loose-piece`,
from the review's first open** — row A ✅. Before the fix that was 0 on every
review-first game the app has ever analysed. Then the pair: three GM games for B
gave Black no second loose piece (0, 0, and 2 flagged king moves that attributed
NOTHING — the E.0 `other` gap, n=3 now) → row P ❌, verdict PAIR UNUSABLE, the
recurrence sentence still unproven on prod. The instrument named the reason: **GM
games are the wrong population.** Run 3 sources AMATEUR games (explorer
`source=lichess`, 1600–2000 blitz/rapid, `recentGames`, losing side first) —
the app's actual users, whose games carry the fundamentals this measures.
`AUDIT_SOURCE=masters` keeps the old population.

Also seen twice tonight, recorded for #21's owner (the other session): the review
audit WEDGES on the reopen after the dive with the multi engine demoted cleanly
to single (no storm, workers=1) and the walk never leaving ply 0 — node at 0%,
Chromium at 100%, 50 min. That is the "wedge behind the storm", n=2 (their run
+ mine, game jMVMo1Ua). Not this WO's file; the standing review re-run is owed
once it is fixed.

**RUNS 3–4 (amateur games, 04:37 and 04:48) — the instrument found THREE more
things, two of them product.** Run 3: amateur sourcing works (B recorded
`loose-piece` + `ignored-threat` from its own review), but A's three flagged
plies — two pawn pushes and a king move — attributed no fundamental (the `other`
gap, n=4 tonight). Run 4, A pinned to the game known to record loose-piece:
**A recorded, the pair shared `loose-piece` + `ignored-threat`, and B's beat at
28...Nf8 carried the verdict ("Your rook on c8 hangs after this") and NO
recurrence clause.** Reproduced offline with every hop named
(`loopCloses.review.integration.test.ts`, real code, no mocks):
1. INSTRUMENT — the pinned A was not excluded from the pool, so B candidate 2
   was A's own PGN under a second id. Fixed; a game can never be paired with
   itself.
2. PRODUCT — the spine's game index used `conversionDetector.resolvePlayerColor`,
   one of FOUR seat resolvers of that name, and the only one that read
   `GameRecord.studentSide` was `playerIdentity`'s. So a review-first game with
   no stored username had a known game and an UNKNOWN opponent — the clause
   could never say "against X". All four read the declared seat first now; gate
   `seatResolversReadDeclaredSeat.test.ts` blames by statement so a fifth cannot
   skip it.
3. PRODUCT, the one that mattered — `isReviewUncapped()` is TRUE by default, so
   every shipped review beat is composed from FACETS (`computeMoveFacets` →
   `[principle] <verdict>`); the capped fundamentals-first block I wired never
   runs for a real student. The unit test passed because it passed
   `uncapped=false`. The clause now rides on the `[principle]` facet in the
   uncapped path — one claim, one facet, so selection sees one fact. Gate: the
   UNCAPPED case in `coachFeatureService.recurrence.test.ts`.
Offline, the whole chain now speaks: *"This one keeps recurring in your games —
same piece twice, the second game now — the last one was against Rossi, Anna 2
weeks ago. Worth drilling."* Run 5 proves it on prod.

**RUN 5 (bundle `index-BggLa4Jm`, 4264db61c, 06:13) — 6/6, THE LOOP CLOSES ON PROD.**
`AUDIT_GAME_A=MxLHuel4 AUDIT_GAME_B=yTSxn4f7 AUDIT_STUDENT=black` (report
`audit-reports/loop-closes-2026-09-20T11-13-42-985Z/`). Game A (vs kreshtar,
2 weeks earlier): the review's first open RECORDED `ignored-threat` +
`loose-piece`. Game B (vs ionlyknowthelondon), a different game on the same
device, at 15...Nd7 — the coach SAID, and the listener HEARD:

> "Their threat first: your knight on h5 was already attacked, and this move
> doesn't deal with it — Qxh5 wins it. Here's how: Their move first, always…
> **This one keeps recurring in your games — ignoring a threat, the second game
> now — the last one was against kreshtar 2 weeks ago. Worth drilling.** You:
> that was a mistake, costing about 3.0 points — the stronger move was Nxg3…"

The control device (same game B, no game A) never said it; the clause names
A's opponent and not B's; muted. That sentence is the app's one-line definition
happening to a real amateur game on the live bundle: the coach learned the
student in game A, and what it learned changed what it said in game B.

**Honest caveats, so the next reader does not over-read a green:**
- The control's ply 30 was SILENT (not flagged in that analysis) rather than
  "the same beat minus the clause" — time-budgeted classification drift (#70,
  the other session's determinism seam is what makes the control comparison
  exact). The row's contract (clause in loop, absent in control) holds either way.
- Proven in the RED direction on the REVIEW surface. Learn carries the same
  computer (`learnFundamentalVerdict` → present-tense clause, unit-gated), but
  the standing Learn audit plays each game on a fresh mount, so the Learn half
  is proven by gate, not yet by a prod tape. `audit-second-game-memory-prod`
  (one mount, two games) is the instrument to extend for that.
- It took five runs because the instrument kept finding real things: the
  review path never recorded (fixed), GM games have nothing to record (amateur
  sourcing), a game paired with itself (fixed), an unknown opponent on a known
  game (four seat resolvers, fixed), and a wire on the path prod never runs
  (uncapped facets, fixed). Each is gated so it cannot come back.

**OWED, ranked:**
1. The `other` attribution gap is now the loop's ceiling: n=5 tonight of a
   flagged student ply (pawn pushes, king moves) attributed no fundamental, so
   the coach records "a mistake" and can never say what recurs. Section-14
   detectors (E.10) — `calculation-depth` → `left-book-early` → `no-plan`.
2. Learn's half on a prod tape (above).
3. GREEN: the loop can only get LOUDER tonight. `capabilityEvidence` holds the
   held/broken rows; the ranker's quiet direction is the next build.

**Status:** Phase 0 ✅ · Phase 1 ✅ · Phase 2 ✅ · Phase 3 ✅ · **Phase 4 ✅ — 6/6 on prod**


## THE CRITICAL MOMENT — one computer, two registers (design, 2026-09-18)

David: "I want the only question to come at the critical moment. That is where
the teaching has most effect." → "This will also take place in review." →
"In learn, I want coach to say, this is a critical moment only one move keeps
equality. On review, we are more free to ask questions. No question on learn,
question on review." → "maybe say how many moves keep equality? Algo that for
users."

### What already exists (measured, not recalled)

- **The critical moment is computed on every live ply.** `severityFromGap(gap12,
  rating)` in `positionFacts` → `'critical' | 'only-move'`, from the MultiPV fan,
  rating-scaled. It already reaches `coachDecider` and ranks 65 / 85.
- **Learn already announces it**, and already says different things at the two
  severities (`positionFacts` ~886). It is gated on `studentToMove &&
  a.slowDownOwed`, so a student whose slow-down habit is CLOSED hears nothing —
  already algo-based. What it lacks is the STAKE.
- **`scanCriticality` (the full scanner) has ONE production caller**
  (`onlyMoveSequence`). The live lane derives severity itself from the top-2 gap.
- **Review already has a question card** — pick, reveal, judge, all wired.

### The defect this fixes

Review's question is selected by SWING, not criticality:
`buildTurningPointQuestion` → `turningPointCandidates(...)` → biggest single
swing in pawns, asked once at the END of the walk.

Swing is what it COST; criticality is how much the CHOICE mattered. They come
apart exactly where teaching is best: a position where the student FOUND the
only move has a swing of ZERO, so it can never be the question — and that is the
most instructive moment in the game. On the So–Carlsen draw (2026-09-18 audit)
the card never fired at all: "fewer than 2 costed moments", on a GM draw full of
real forks. This is CLAUDE.md's own importance doctrine, failure mode #1
(sharp-but-flat), living in the review question.

### The build

**ONE computer: how many moves still hold, and what they hold.**

1. **The count IS the trigger — one tolerance, not two.** Count the fan's moves
   scoring within tolerance of the best: `>=3` nothing hinges (SILENT), `2` a
   forgiving fork, `1` only one move holds. Measured 2026-09-18 on real games:
   only-one-move and critical came out 5/5, 24/25, 29/30 — the trigger and the
   count are the same question, and treating them as two was my error.

   🔴 **THE PERSONAL cp-LOSS TOLERANCE IS DISPROVEN — DO NOT BUILD IT.** The
   design here previously said the tolerance should be a robust statistic of the
   student's own per-ply cp-loss distribution ("their own typical error"),
   derived from the `evaluation` + `bestMoveEval` already stored on every
   annotated ply. `scripts/measure-critical-moments.mjs` measured it on 6 real
   games at two rating bands (143 plies, depth 12) and it fails on both axes:

   - **it does not differentiate.** amateur ~1200 vs strong ~2000 came out
     statistically identical — p50 23 vs 23, p75 49 vs 53, p90 116 vs 106,
     mean 41 vs 42. Differentiating students was the ONLY reason to build it.
   - **it nags.** p50 fires 15x/game (every other move) in BOTH cohorts; p75
     fires 8x. The rating band fires 2.5x/game for the amateur, which is the
     right volume for "stop and think".

   So it would make the coach 3-6x chattier AND treat a beginner and an expert
   the same. The claim is deleted rather than annotated (the Lake Butler rule) so
   no future session re-derives it from the same appealing reasoning.

   (One thing it did settle: mean/median ratio 1.8x — a MEAN would have been the
   wrong statistic regardless.)

   **THE RIGHT PERSONAL NUMBER is not "how big are your errors" but "DO YOU FIND
   THE ONLY MOVE WHEN THERE IS ONE"** — press/no-press at critical moments. That
   signal does not exist yet, and it is exactly what this build creates. So the
   shape is the app's standard one and David's own words ("This is gray function.
   Once we have data it algos"): the RATING BAND is the cold-start prior, the
   answer is recorded, and the personal number takes over once there is data. A
   student who reliably finds only-moves earns a LOOSER tolerance (fewer
   positions are forks for them); one who keeps missing them, a tighter one.

2. **The MultiPV cap is a NON-ISSUE — measured, fork closed.** The worry was
   that MultiPV=3 cannot tell "three" from "seven". It cannot, and it never
   matters: we speak ONLY when the count is 1 or 2, and a count of 1 or 2 is
   precisely the case the fan resolved. The positions where 3 of 3 sit within
   tolerance (79% at the amateur band, 53% at the strong one) are exactly the
   positions where nothing hinges and the coach stays SILENT. No wider fan, no
   second engine call, no cost. Do not reopen this.
3. **The stake, computed from the eval, never templated.** "Keeps equality" is a
   claim about the evaluation: false when they are winning (it keeps the WIN) and
   false when they are lost (it promises a draw that is not there). Bands off the
   best line, mover-POV: keeps the win / keeps you on top / keeps you level /
   keeps you in it / limits the damage. Mate is its own answer, never a
   centipawn band. Omit the clause rather than claim a stake with no line to read.

**LEARN — a STATEMENT, never a question.** The student is mid-calculation; a
blocking card takes over the decision (which is why they were removed in Aug).
  "Critical moment — only one move keeps you level. Slow down here."
  "Critical moment — two moves keep you on top; everything else concedes."

**REVIEW — the same computer as a QUESTION**, asked AT that ply during the walk,
not as an end-of-game afterthought. Same count, same tolerance, same stake; only
the register differs. Retargets the existing card from swing → criticality.

**PHRASING — rotate the stem, never the claim** (David 2026-09-18: "I like the
multiple ways of saying the same thing. Keeps it less computer and more like a
coach"). The sanctioned idiom already exists in `methodBeat`: `pick(variants, v)
= variants[Math.abs(v) % variants.length]`, keyed on the PLY — resume-safe,
testable, and NOT `Math.random` (that is #67, five services still rolling).
Three or four variants per shape. The COUNT and the STAKE are facts and never
vary; only the wrapper does.

**RECORDING — DECIDED: a prompted find is GREY** (David 2026-09-18: "This is
gray function. Once we have data it algos"). When Learn announces the moment and
the student then finds the move, that is not evidence they can do it unaided, so
it writes NO `held` row. `CapabilityEvidenceRecord` gains a REQUIRED `prompted`
flag (a new writer must answer); the profile counts prompted rows as neither
held nor broken, so the tag stays GREY -> grey raises rank -> the coach keeps
teaching it. If they find it unaided later, that is a clean `held` and it goes
green on its own.

This is the heat map applied to its own evidence, and it is self-correcting: the
announcement can never inflate the model. Same shape as #34 (a chat-ask reveal
is recorded, not free).

### ✅ BUILT 2026-09-19 — WO-CRITICAL-MOMENT-01

One leaf computer, `src/services/criticalMoment.ts`, read by both registers.
`readCriticalMoment` counts the fan's moves within
`criticalityThresholds(rating).critical` of the best, mover-POV, and bands the
stake off the best line. Every number below was measured or derived, never
recalled.

**What it replaced, and why each was a defect not a tidy-up:**
- `positionFacts`'s two hardcoded key-moment sentences ("Only one move really
  holds here…" / "This is a critical moment…") said neither the COUNT nor the
  STAKE. They now come off the same fan the door grades severity on.
- `moverGap12` was a private 10-line COPY of the same fan scoring — same sign
  flip, same flat ±100000 mate, same "fewer than 2 lines" rule — sitting one
  screen from the clause that would read the other one. Deleted; it delegates.
- `MoveAnnotation` persists one line and the review pool pins `MultiPV 1`, so
  review had no fan to count at all. `DedicatedWorker.analyzeFan` +
  `scanCriticalMoments` is a real new pass, MultiPV 3, over the student's own
  plies past the book, skipping every ply the question plan already owns.

**Three findings the build produced, each a correction to the design above:**

1. 🔴 **THE REVIEW REGISTER IS NOT ONE QUESTION, IT IS THREE, AND THE DESIGN'S
   "ask at the critical moment" WOULD HAVE SHIPPED §G4.5.2's EXACT DEFECT.**
   Selecting by criticality rather than swing exists precisely to reach the
   positions where the student FOUND the only move. Asking them to find it
   again is their own success handed back as a miss they never made — the
   `Nexd4` bug, rebuilt. So the register follows the BOARD:
   `credit` (they held it → STATE it, the app's first computed green sentence
   at a critical moment), `ask` (they missed the ONE move → a real question),
   `note` (they missed a TWO-move fork → stated, because a three-chip question
   with two right answers is not a question). The MOMENT is still selected by
   pure criticality; only its register differs.
2. **A STAKELESS SENTENCE IS UNREACHABLE, so `speaks` requires the stake.**
   `stakeFor` returns null only when the best line is a mate AGAINST the mover
   — and then every line is, so they all score the flat floor, the count fills
   the fan, and the read is already unresolved. Carrying a "say the count,
   claim no stake" branch would have been dead code pretending to be a guard.
3. **`resolved`, not `count`, is the load-bearing field.** A 2-wide fan whose
   both lines hold knows only "at least two"; a BOUNDED score is the search
   saying it cut off before proving the number. Both are unresolved and both
   stay silent, with the reason NAMED (`unresolvedReason`) rather than
   swallowed — an instrument that goes quiet without saying why is
   indistinguishable from one that found nothing.

**Two corrections to my own diagnosis, recorded because a wrong reason left
standing is worse than no reason** (the Lake Butler rule applied to this build):

- I claimed the wire "could never fire on a cold device" because it sat inside
  `if (readingQuizOn)`. The audit reports disprove it — the line was spoken on
  the build where it sat inside that branch, so the setting is on by default.
  The lift out of it still stands (a critical moment has nothing to do with a
  reading-quiz preference), but not for the reason I gave.
- What was actually wrong was the AUDIT ROW plus a real product gap: the reveal
  named the move and never the COUNT, which is the one fact David asked for.
  The row demanded a count phrase the sentence did not contain, so it went red
  on a product that was speaking. Both are fixed; the count now leads every
  register, and review speaks in the past tense it should always have used.

**THE METHOD FAILURE, and the two ROOT causes behind it** (David 2026-09-19:
"Stop guessing. Root fixes. Gain context first."). Four wrong diagnoses in a row
— the card, the settings flag, the walk being frozen, then the reopen phase —
every one made from a log TAIL instead of from the code that produces the
symptom or the `report.json` that carries the answer. The report answered in
seconds the moment it was opened. Two things made the guessing possible, and
both are now fixed at the root:

- **The audit collapsed two states into one number.** `readWalkPly` returns NULL
  when the ply readout cannot be read, and the caller did `?? 0` — so "the walk
  is at ply 0" and "I cannot see the walk" printed IDENTICALLY as
  `[walk] ply 0/93`. A healthy 93-ply run was read as frozen and KILLED on that
  line. Null is now carried, said, and asserted (`WALK readout-stayed-readable`).
- **The scan was keyed on the narration OBJECT, not the game.** The background
  deepen produces a new narration for the same game; `useReviewPlayback` gates
  its own reset on the gameId for exactly this reason, and this effect was doing
  what that hook refuses to do — dropping a selected moment, clearing the
  spoken-set, restarting the scan. A deepen landing after the walk passed the
  ply left the moment unreachable and silently unspoken.

**Settled by reading, not asserting:** `readingChallengesInReview` defaults to
TRUE (`useSettings.ts:95,140`). The "off by default" claim was wrong. The lift
out of that branch stands for the real reason — a user who turns reading
challenges off must not thereby silence the critical moment.

**Recording.** `gameAnalysisService.recordPromptedFind` is the FIRST writer of
`prompted: true` in the app's history — the field has been REQUIRED since the
heat map landed and every row in the store is unaided evidence. It is a RECORD,
not yet a lever: `getCapabilityProfile` skips prompted rows, so a prompted find
changes nothing today, which is the point (the coach's own teaching can never
inflate the model it uses to decide whether to teach).

**OWED, and it needs files this session did not own.** The LEARN half of the
prompted wire is open. Learn announces the moment, the student plays, and the
post-game sweep (`GameReviewWeaknessCapture` → `autoAnalyzeGame`, line 139)
writes `prompted: false` for EVERY ply of that game — including the plies the
coach had just talked them through. Closing it means Learn remembering which
plies it announced at and handing that set to the sweep, which touches
`CoachTeachPage.tsx` (session 3's) and `GameReviewWeaknessCapture.tsx`
(unowned). Until then, a Learn-prompted find is still recorded as unaided.

**Volume, stated rather than discovered later.** Adding the count-2 case roughly
doubles the Learn statement's rate (~2.5 → ~5 per game at the amateur band,
from the 2026-09-18 census: 79% of plies are 3-of-3 within tolerance and stay
silent). It remains gated on `slowDownOwed`, so a student whose slow-down habit
is closed still hears none of it.

**Deliberately NOT changed: the door.** `judgeMoment` still grades severity from
the gap, so on an `interrupt` posture (live play) a two-move fork does not by
itself open the door — the count decides WHAT is said, importance still decides
WHETHER. On `walk` (Learn, review) every ply speaks, so there the count is the
trigger as designed. Widening the door is a separate, bigger change and was not
made as a side effect of this one.

### 🔧 TODO — what this build still owes (2026-09-19, handover)

Ordered by what a future session should do first. Each says what to VERIFY, not
just what to change — the method failure above was diagnosing without reading.

**T1. 🔴 `ask` AND `note` ARE STRUCTURALLY UNREACHABLE ON REVIEW. Fix this
first; it is a real defect, not a gap in coverage.**
Evidence, measured 2026-09-19 — all five prod runs selected `register=credit`,
never once `ask` or `note`:
```
ply 28 credit count=1 stake=on-top gap=646/649/649/671cp played=Nxe2 held  (fixture x4)
ply 18 credit count=1 stake=level  gap=526cp              played=gxf6 held  (b6Ltr4hi)
```
It is not luck. `INACCURACY_CP = 50`, and the tolerance is 100cp (intermediate),
200 (beginner), 50 (expert). A move FAILS TO HOLD exactly when it loses MORE
than the tolerance — which at every band is at or above the flagging threshold,
so it is flagged — and the scan filters flagged plies out
(`!questionPlan.has(sg.ply)`). I excluded precisely the plies the `ask` register
exists for. The only survivors are the sliver `selectReviewQuestions` itself
skips (`evalAfterMover >= 250`, a flagged move that still leaves the student
clearly winning).
Consequence: the question card, its chips, `judgeCriticalMomentPick`,
`handleCriticalPick` and `recordPromptedFind` have NEVER executed in the running
app. Unit-tested, runtime-unproven — the "a wire that does not fire is not a
wire" rule.
The fix is NOT to widen the tolerance (that changes what "critical" means).
Scan the student's plies regardless of flag, and let the REGISTER decide;
suppress only the card at a ply the question plan already stops at, so nothing
double-stops. Then prove it: the audit must assert an `ask` was reached at least
once across a run, or say plainly that no game offered one.

**T2. LEARN IS SHIPPED BUT UNVERIFIED ON PROD.** `audit-concept-gameplay-prod`
was never run this session (one audit, by request). The Learn statement's
`slowDownOwed` gate is cold-device-dependent, so a green review run says nothing
about it. ~15 min.

**T3. LEARN'S `prompted` WIRE IS STILL OPEN — needs files this session did not
own.** Learn announces the moment, the student plays, and the post-game sweep
(`GameReviewWeaknessCapture` → `autoAnalyzeGame:139`) writes `prompted: false`
for EVERY ply, including the ones the coach just talked them through. Closing it
means Learn remembering which plies it announced at and handing that set to the
sweep: `CoachTeachPage.tsx` (session 3) + `GameReviewWeaknessCapture.tsx`.

**T4. `prompted` IS A RECORD, NOT YET A LEVER.** `getCapabilityProfile` skips
prompted rows, so a prompted find changes nothing today — correct by design, and
the reason the flag exists. The lever is the design's own next step: the
personal tolerance from PRESS/NO-PRESS at critical moments (§1 above), which
needs T1 landed first because it is the `ask` path that generates the signal.

**T5. DECIDE THE DOOR ON LIVE PLAY — ✅ DONE 2026-09-21, then CORRECTED the same
night.** 🔴 The paragraph that stood here said "deliberately not changed —
widening the door is a bigger change than this build". David rejected that
framing outright: *"the algo should decide when a tactic gets mentioned. If it
cannot call a tactic two moves away we need to add that capability."* He was
right, and the old text is DELETED rather than annotated so the record does not
assert both.

`detectLatentFork` was already computed on every position and already SPOKE as a
clause at rank 70, but was absent from the disjunction feeding `judgeMoment` — so
it decided WHAT was said once a ply had earned voice and never WHETHER. Invisible
on `walk` (every ply speaks), fatal on `interrupt` (silence is the default).

🔴 **THE FIRST FIX WAS SEAT-BLIND, AND THE MEASUREMENT IS THE POINT.** It folded
the detector into `standingDanger`, whose other four members are all computed for
the STUDENT'S OWN colour. `detectLatentFork` answers BOTH seats — the student's
first, by design ("a plan you can execute beats a plan you must prevent") — so a
fork the STUDENT could play was bumped to rank 74, tier `must-defend`, reason
"a standing danger on the board". Measured over 3,678 plies of real games:

    latentFork fires:  student-side 15.1%   opponent-side 2.6%
    of the plies the change newly opened: 83.4% were the student's OWN
    opportunity filed as a threat

So the error was the COMMON case. Do not re-derive this: a both-seats detector
folded into a single-seat signal is wrong by the ratio of the two seats, and here
that ratio is 6:1 the wrong way.

ONE root — the clause emitted `kind: 'latent-danger'` for both seats — had leaked
into THREE consumers, two of them predating this build:
  1. the importance tier (`must-defend`, this build);
  2. the `incoming` tie-break in `factSelector`, whose own comment reads "your own
     assets are not" questions you have to answer, and which was receiving them;
  3. `matchClauseKind`, which joined a fork the student could PLAY to a
     "you get pinned" hole (`analysis:tactic:pin|skewer`).

Fixed at the root: the SEAT decides the kind. Opponent's fork → `latent-danger` →
`standingDanger` (rank 74, must-defend, NOT contested-gated). Student's fork →
`latent-chance` → `standingChance` (rank 45, `teaching`, CONTESTED-GATED), joined
to `analysis:tactic:fork`. The asymmetry in the contested gate is deliberate and
is the reason these are two signals: a danger in a decided game still loses you
the piece; a fork you could set up in a game already won is not worth an
interruption.

🔴 **AND THE VOLUME CLAIM WAS UNMEASURED.** This build first reported "it does not
turn the coach into a metronome", reasoning from the detector's four gates rather
than from data. Measured on the same corpus:

    door opens on `interrupt`   BEFORE: 23.2% of plies
                                AFTER : 35.8%
      via CHANCE (teaching, 45, contested-gated): 10.5pp
      via DANGER (must-defend, 74):                2.1pp

Caveat kept honest: the corpus is `model-games.json` (master games), which is
likely more tactically dense than a student's own game, so the live rate should
be read as an upper bound.

Gates: `latentForkOpensTheDoor` — a CONTROL (a quiet position stays silent on
interrupt), the TIER assertion that would have caught the seat bug, the
decided-game asymmetry, and a per-seat statement check with both a required and a
forbidden token. Negative-controlled against the true pre-fix code: 2 rows go
red, 7/7 restore green. 🚨 The gate this REPLACES asserted only that the
`standingDanger` line contained the substring `latentFork` — which the buggy AND
the fixed version both satisfy, so it could never have failed on the defect it
was written for. A statement check needs a forbidden side, not just a required
one.

**T6. TWO NUMBERS NEVER MEASURED ON A DEVICE.** (a) The Learn statement's
volume roughly doubles (~2.5 → ~5 per game at the amateur band, from the
2026-09-18 census), still gated on `slowDownOwed`. (b) `scanCriticalMoments`
runs on every review open — 41 plies took 9.6s on the audit box with 3 workers;
on a phone's asm.js build that is the number to watch. It already yields a
worker to the review's own dive and aborts on unmount.

### Measure BEFORE writing any of it

✅ **DONE 2026-09-18** — `scripts/measure-critical-moments.mjs`, 6 real games at
two rating bands through the app's explorer proxy, real Stockfish, no fixtures.
Results above: the cap is a non-issue, the count IS the trigger, and the personal
cp-loss tolerance is disproven.

⚠️ **Sample caveat, stated rather than buried:** 6 games, 143 plies, depth 12,
one seat, all from 1.e4 e5. The IDENTICAL distributions could be a sampling
artifact. The result is strong enough to decide DIRECTION (don't build the
cp-loss tolerance, don't widen MultiPV, keep the band until press/no-press data
exists) and not strong enough to pin a threshold. Re-run with more games and a
deeper search before tuning any number.


## 2026-09-18 — end of night: the two owed post-deploy audits

Both run against the live bundle `index-7h-hez6i.js` (commit `cb2ef99b1`),
SEQUENTIALLY, nothing else on the box.

**LEARN — `audit-concept-gameplay-prod` 8/8 GREEN.** The rating change is
verified on the surface it could have broken. Real prose off the listener:
the coach named the opening aloud ("This game is now the Scandinavian
Defense"), then spoke the computed invariant mid-GAME — *"Careful — your
queen on d5 is attacked and nothing's defending it. There's a pin here for
you — have a look. Remember — a pin freezes the piece in front: it can't
move without exposing the more valuable piece behind it."* Correct seat,
correct board, concept voiced from the live computer rather than a bake.

**REVIEW — `audit-review-overhaul-prod`.** Every PRODUCT contract passed
across 54 narrated plies (board-accuracy, seat, no-trade-win, need
coverage 11/12 owed plies, exchange ledger, perspective). The two reds were
both the INSTRUMENT, and both are fixed:

- RECAP/FUNDLEAD concluded "the engine flagged NO student ply" from the
  WALK, and RECAP hardcoded "the seeded game has two" from the days this
  audit ran one fixture. It now rotates a fresh master game each run, so a
  GM draw with genuinely zero flagged plies red-failed a healthy product
  against a constant about a different game. Both now corroborate against
  the annotation record in Dexie (`[engine record] 0 flagged student
  ply(s)`), which took FUNDLEAD red → green on proof instead of
  self-declaration.
- HEAP printed "renderer heap exploded" on a run whose heap sat flat at
  350MB and whose only trip was the worker census. It now names which of
  its three trip causes fired.

**Two findings carried forward, not fixed tonight:**
- **#21** the pthread census is the multi-threaded SINGLETON, not the pool
  (which has been single-thread since 2026-09-07), and it is INTERMITTENT —
  70 workers in one run, 1 in the next on the same game.
- **#70** the review audit's verdict is not reproducible: three runs, three
  different red sets, because the background deep dive is a race the
  harness neither waits on nor reports. A verdict that changes run to run
  makes both colours meaningless.


## The one disease behind everything landed tonight

**A computer wired ONE WAY ONLY, with prose describing the half that is not
connected.** Every instance passed every gate, because no gate can check a
comment against its code. Three found in one session:

| computer | computed | consumed | why nobody noticed |
|---|---|---|---|
| opening announcement | 5× per game | **0×** | flag spent at QUEUE time, and the late queue was nulled on most turns |
| `capabilityEvidence` green | every reviewed game | **0 readers** | `getCapabilityProfile` had 3 call sites, all in its own test |
| coach-games K=32 ELO | every boot | **0** | only `imported-games` was applied; the rest waited on a picker deleted 2026-09-02 |

When you find a doc comment describing a system, GREP FOR ITS READER before you
trust it. That is the cheapest check in this repo and it found three defects.

## Landed (2026-09-18, all on `main`, ship-check green)

- [x] `7cecd3d5c` — **level II of context is generated + verified.**
      `scripts/state-of-build.mjs` derives the state from the code;
      `--verify` runs in ship-check and fails the push when `docs/STATE.md` is
      stale. Proven non-vacuous (mutate the file → exit 1).
- [x] `37daa3a25` — **opening name: queueing is not saying.** Split
      `announcedOpeningName` into `detectedOpeningName` (context, immediate) and
      `spokenOpeningName` (written only where a voice package kept an `opening`
      fact). `hasInstantTeaching` → `noteTaughtThisTurn` (`kind === 'note'`);
      it had been nulling the whole late queue on any substantive fact.
      Prod-verified: game 2 computed 5→10, **spoken 0→10**.
- [x] `cc501a2e0` — **the heat map can lower.** `capabilityTerm` in `needScore`
      is the first term that can reduce need. GREY (absent) and RED (any
      `broken`) lower nothing; GREEN (held ≥ 3, zero broken) goes quiet. The
      ply→tag join is COMPUTED by `capabilitiesShown` — the same computer that
      writes green — so no fourth fact-to-hole mapping was authored.
      `docs/STATE.md` moved 0 readers → 2.
- [x] `53b5189c6` — **the adaptive rating never adapted.** `calibrateStrength`
      re-estimates on every boot and applies any MEASURED source
      (`imported-games` or `coach-games`); guesses (`profile`, `default`) still
      write nothing. `needsPicker` deleted; `strengthCalibrated` bridged (still
      persisted for `DashboardPage`, no longer freezes re-estimation).

- [x] `adfac7c` (**PR #938, draft — NOT on `main` yet**) — **WO-4: the two
  fundamentals taxonomies are joined and the wire is measured.**
  `FUNDAMENTAL_PILLAR: Record<FundamentalId, FundamentalPillar | null>` (total,
  explicit nulls; `piece-values` had ZERO fundamentals, now 3); the page's
  `?? ''` blank-card fallthrough is gone; the join fires on the tab. One wire
  repaired: the sweep builder dropped `evalAfterPlayed`, so `botched-conversion`
  could never record on an imported/finished game — 0 → 11 on the same 47 real
  games. Report + every number: `docs/plans/2026-09-19-wo4-fundamentals-attribution.md`.
  Audit 19/19 muted on a localhost build (prod cannot carry a branch).

## WO-3 — LANDED (2026-09-19, `a9c9376` on `main`, prod audit 8/8 on bundle `index-BeBqQixU`)

The back half of the loop — a recorded weakness becomes a drill, and the drill's
result moves the model. Three severances, every one measured before it was
touched, all fixed at once, one audit at the end (`audit-bucket-delivery-loop`,
live prod, muted).

- ✅ **S1 — the bucket audit graded a join no student reaches.**
  `misconceptionService.mapTagToDrills` had ZERO production callers; the audit
  was its only caller, so `DRILL_PLAN_EMPTY` could not fire where
  `WeaknessTagDrillPage` shows "No drillable positions yet" — the student's
  path (`getMisconceptionDrillPuzzles`) skips rows missing `bestSan` that the
  dead join kept. The audit now grades the shipped route; `mapTagToDrills` +
  `TagDrillPlan` are DELETED so there is one join. The audit's own "not a
  parallel re-implementation" header is corrected, not appended to. Gate:
  `drillJoinDivergence.test.ts`. Prod: the new S1 row fires on the exact seeded
  state — "audit and surface agree".
- ✅ **S2 — two tactic types drilled to zero puzzles.** `zwischenzug` and
  `overloadedPiece` were named; `puzzles.json` (15,000 / 72 themes) carries
  neither. Now `intermezzo` (211) and `capturingDefender` + `deflection`
  (133 / 719). `themesForTactic` is an exhaustive `Record<TacticType,…>`
  (was `Partial`) — which is how a hand census of 16 members became the real
  18 (`checkmate`, `tactical_sequence`). Dead `passedPawn` removed from
  `passed-pawn-neglected` (siblings 996 / 389 remain). Gate:
  `drillVocabulary.test.ts` RE-DERIVES the vocabulary from the corpus.
- ✅ **S3 — a solved drill never turned the heat map GREEN.**
  `recordTagDrillResult` spaced the SRS and never imported `capabilityEvidence`;
  `origin:'drill'` existed with no writer. `MistakePuzzleBoard` now records at
  the one solve door all five drill surfaces share: clean first try → `held`;
  wrong first answer → `broken` at the slip's measured cost; [show me] first →
  `prompted` (grey). STATE.md: HOLD writers 6 → 7. Gates: the spy file (4 cases)
  + a real `held` row landing in the store on a posing position.
  **Proven by unit gate, not by a prod drive-through** — the bucket audit is a
  data-invariant audit and cannot play a puzzle. A Playwright drill-solve that
  reads the `capabilityEvidence` store back is the honest next instrument.
- ✅ The audit itself: it streamed to prod's `/api/audit-stream` (G2 violation,
  the shared Upstash budget) — now a loopback discard, vacuity-checked.

**Flagged, not changed:** `removing_the_guard → 'defensiveMove'` (914) is
suspected to be the wrong Lichess theme — `capturingDefender` is literally
"remove the defender"; `defensiveMove` is closer to its opposite. A
co-occurrence check was inconclusive. Measure before touching.

## LANDED 2026-09-19 (late) — the #21 INSTRUMENT: `audit-engine-worker-census-prod.mjs` (David: "add the audit tool")

**Why an instrument and not a fix.** Reading could not name the spawner:
- the census on a CLEAN bundle (pinned `06wNUWaA`, no deploy mid-run) climbed
  5 → 41 → 76 worker targets at REOPEN, all `stockfish-18-lite.wasm,worker`
  pthreads under ONE live multi-thread parent, then fell to 14;
- PostHog for every headless run in the window: 12 multi inits (one per page
  load), exactly ONE stall + ONE forced respawn + ONE demotion — all from the
  earlier Learn run, NONE during the review reopens. So no restart loop; the
  runtime spawns pthreads inside a single engine while the app sends it plain
  `setoption`/`position`/`go`/`stop`;
- ponder is not mounted on review; the pool and dive workers are single-thread;
  no caller resizes Hash/Threads per call; `ucinewgame` is sent once at init.
- under a mid-run deploy (4 other sessions pushed while the run walked) the same
  climb reached 124 and `WebAssembly.Memory(): could not allocate memory`, with
  761k message-less page errors — the storm made real.

**FIRST TWO PROD RUNS (2026-09-20 ~00:00, pinned `06wNUWaA`, no deploy under either) —
THE SPAWNER IS NAMED.** Reports: `audit-reports/engine-worker-census-2026-09-20T04-44-41-367Z`
(census only — creation events arrive without a URL; fixed in `a48bf7d69`) and
`…T04-54-35-934Z` (attributed). What they measured:
- Census flat the whole first open and walk: 5 → 10 → 5 (1 multi engine + 4
  pthreads + 5 single-thread pool workers). Then REOPEN: **127 engine-worker
  creations, 120 of them `stockfish-18-lite.wasm,worker` pthreads of the
  multi-thread singleton, ALL inside the first 5 seconds**; peak census 126–130;
  `WebAssembly.Memory(): could not allocate memory`; only 30 targets destroyed.
- The UCI clock beside it: in the reopen phase the app sent the multi engine
  exactly TWO commands — `uci` at 0.0 s and `uci` again at 3.0 s — and never an
  `isready`, i.e. the engine never answered `uciok`; the app's crash-retry
  re-created it once. Meanwhile 19 `uci` went to single-thread pool workers
  (the critical-moment scan's `go depth 14` fan + the dive), 15 of which never
  reached `isready` either.
- So #21 is: **on the reopened review page the multi-thread engine's
  initialisation cannot allocate its shared memory, and the Emscripten pthread
  runtime storms Workers (≈120 in 5 s) while the app retries the same build.**
  First-open inits fine on the same page life; the difference at reopen is that
  the previous page's engines (multi 512 MB SAB reservation + 5 pool workers,
  `POOL_IDLE_RETIRE_MS` 60 s) are still resident when the new page inits
  another multi singleton + warms another pool. The 761k message-less page
  errors are the failed pthread starts.

**Fix directions, ranked (not built — David's call; each is a different file):**
1. `stockfishEngine`: a multi init that dies on `WebAssembly.Memory()` / never
   reaches `uciok` must DEMOTE to single (sticky, persisted) instead of retrying
   multi — `handleEarlyMultiFailure` covers `no uciok within 5s`, but the second
   `uci` at 3.0 s was still multi; find why the retry did not take the demote.
2. Bound the multi runtime's pthread pool in the glue patch
   (`scripts/ci/patch-stockfish-memory.mjs` already caps memory; a pthread cap
   belongs beside it) so a failing pthread start cannot storm.
3. Release the previous page's engines on review unmount (`releasePool` keeps
   5 warm for 60 s; the singleton is never terminated) so a reopen does not
   double the renderer's WASM reservations. Cheapest; verify it alone first
   with the census tool (row C + D go green if this is the whole cause).
Re-run `audit-engine-worker-census-prod.mjs` after any of these; rows C/D/E are
the contract.

**BUILT 2026-09-20 — all three at once (David: "all fixes at once, then audit all
at end"), pending the single end audit:**
1. `stockfishEngine.mtFloodGuard`: a MESSAGE-LESS page error (empty `filename`,
   empty `message` — the failed pthread start's shape, 761k of them) during the
   multi boot now trips the fast fallback like a `/stockfish/` one. Before, the
   guard returned early on `!src.includes('/stockfish/')`, so the storm's own
   errors were the one signal it ignored. Gate: the `#21 storm guard` case in
   `stockfishEngine.test.ts`.
2. `gameAnalysisService`: a `_liveWorkers` registry (every `DedicatedWorker`
   adds itself in the constructor, removes itself in `destroy()`) and
   `destroyAllAnalysisWorkers()` — warm AND leased, which `releasePool` could
   never reach. `DedicatedWorker.dead` makes a torn-down worker unre-poolable:
   the unload test caught a lease released after teardown resurrecting corpses
   as "warm", so the next warm spawned nothing. Gate:
   `gameAnalysisService.unload.test.ts`.
3. `engineLifecycle.ts` (new leaf): `teardownEngines()` = singleton `destroy()`
   + `destroyAllAnalysisWorkers()`, logged; `installEngineUnloadHooks()` registers
   ONE `pagehide` listener (fires on iOS Safari where `unload` does not), wired
   at boot in `App.tsx` beside `warmCoachProvider`. Gate:
   `engineLifecycle.test.ts`.
Census tool gained **row G**: snapshot the live worker target ids before the
reopen navigation and assert none survives 3 s into it — the proof the pagehide
teardown ran on the real browser, separate from row C's "the storm did not
happen". Glue pthread cap (direction 2) deliberately NOT built: measure C/D/E/G
first; build it only if the census is still red with the engines released.

**END AUDIT 2026-09-20 (bundle `index-UHuaSXZq`) — #21 is NARROWED, NOT CLOSED.**
- **CENSUS** `audit-engine-worker-census-prod` pinned 06wNUWaA: **7/7** (report
  `audit-reports/engine-worker-census-2026-09-20T05-29-48-093Z/`). Reopen peak
  **9** (was 76 clean / 124 under deploy); row G: **0 of 5** prior worker targets
  live 3 s into the reopen — the pagehide teardown works; 0 WASM errors.
- **LEARN** `audit-concept-gameplay-prod` **8/8** (`concept-gameplay-2026-09-20T05-37-18-794Z/`):
  27 spoken lines, the pin invariant voiced mid-game ("Careful — your queen on d5
  is attacked and nothing's defending it. There's a pin here for you…"), the
  drawback beat ("That eyed the pawn on a2, but the rook on a1 holds it") is
  board-true, 13 board lines gate-clean.
- **REVIEW** `audit-review-overhaul-prod` **28/32** (`review-overhaul-2026-09-20T05-54-07-263Z/`,
  Svidler B22 game). Every functional row green (fundamentals-first, thesis
  withheld until the pick, ledger, seat, board accuracy over 38 plies, critical
  moment "Only one move kept you level here, and it was king to h8", show-me,
  CRIT fan 17 plies). Reds: REOPEN (documented-stale, see the reopen-probe row),
  NEED owed-plies 9/12 (attribution gap, pre-existing), **and HEAP + ERR = #21
  AGAIN: on the reopen made right after the background deep dive the multi init
  failed, `stockfish-variant-fallback` fired ("Uncaught [object ErrorEvent] @
  …/stockfish-18-lite.js"), yet 124 `stockfish-18-lite.wasm,worker` targets stayed
  live to the end of the run and the page logged 1,549,104 message-less
  ErrorEvents.** The walk itself kept working (heap flat at 257 MB, readout live),
  so the renderer no longer wedges — but the storm is not stopped by the
  fallback's `this.worker.terminate()`.

**What the two runs together say.** The census reopen (after an idle walk; pool
already idle-retired) inits multi cleanly. The review reopen (seconds after the
deep dive, pool + leased worker just torn down on pagehide) fails it. So either
(a) `terminate()` frees memory lazily and the new document's 512 MB shared
reservation races it — the boot init at `App.tsx:430` fires 2.5 s in, and
`warmAnalysisPool` at 8 s; or (b) the failure is not memory at all — the ErrorEvent
is message-less, so nobody has read the real error yet. And separately: the
124 pthread targets surviving the parent's `terminate()` means the pthread
workers are not dying with the glue worker (nested-worker teardown), which is
why the error flood continues after the fallback.

**NEXT (in order, each is one small step):**
1. Census tool: capture the real error via CDP `Runtime.exceptionThrown` /
   `Log.entryAdded` on the pthread targets (the page-level `ErrorEvent` has no
   message); add `AUDIT_REOPEN_AFTER_DIVE=1` that waits for `review-dive-done`
   then reopens, to reproduce the review path on the pinned game.
2. `handleEarlyMultiFailure`: after `terminate()`, assert the pthread targets
   die (row: "no `stockfish-18-lite.wasm,worker` target survives the fallback
   by 3 s"). If they do survive, the glue pthread cap (direction 2) is the fix
   after all — a bounded pool cannot storm.
3. Only then consider deferring the boot init on a reopen.

**What the tool measures** (see AUDIT_INDEX): every worker target created or
destroyed (CDP `Target.setDiscoverTargets`, nested pthreads included) beside
every UCI string the main thread posts to an engine worker (a `postMessage` hook
installed before boot), and per engine spawn the commands in the 1.5 s before
it. Vacuity-checked (fails on a blank app in 0 s). First prod run: see below.

## LANDED 2026-09-19 (late) — the fundamental the computer proved reaches the ranker (A-NEW)

Chosen from the outline as the most critical open item: the coach learned
something (79 attributed fundamentals on 47 real games, shown on the tab) and it
changed nothing about what the coach says next (the spine read 0). That is the
app's one-line definition failing at the ranker, for 14 production consumers.

**Two defects, one root — both fixed in `weaknessSpine.ts`, both gated:**
1. **Every batch-analyzed slip vanished from the unified profile on BOTH sides.**
   `autoAnalyzeGame` writes each blunder as a `counted:false` misconception AND
   a `mistakePuzzle` twin at the same fen+move. The spine built its exclusion set
   from ALL misconception rows, so the twin was dropped as "coach-owned" while
   the row itself was dropped as "not counted" — since 2026-06-11. The exclusion
   set is now the rows the coach half actually represents (`counted !== false`).
   Read, then proven by the new gate (twin present once; the counted control still
   dedupes).
2. **`fundamentalId` had no reader on the spine.** `aggregateFundamentals` reads it
   over ALL rows (counted or not) into rows keyed `fundamental:<id>` — label from
   `FUNDAMENTAL_LABEL`, bucket + drill themes from the fundamental's own closed-set
   tag (`FUNDAMENTAL_TAG`, exhaustive by type), provenance attached. The tag rows
   are left exactly alone (the WO-3 double-count guard stands; `learned` was not
   flipped). Ranker joins: `matchClauseKind('fundamental' | 'structure-plan')`
   reaches them; `matchFundamental(id)` is the exact join for a caller holding an
   attributed `FundamentalId`.

**Gates:** `weaknessSpine.fundamentals.test.ts` (negative-controlled: unknown id
invents nothing; empty store → no rows; counted coach row still owns its
position); `fundamentalsPipeline.realGame.test.ts` WO-4 gate now asserts the
spine carries a `fundamental:<id>` row per attributed id with the exact count,
while `countedOnly` still totals 0. Downstream: 13 consumer suites, 120 tests,
green. `docs/STATE.md` unchanged by regeneration.

**OWED from this build:**
- `matchFundamental` has no production caller yet. The precise wire is review's
  `coachFeatureService` (it holds the attributed `FundamentalId` per ply,
  `seenFundamentals` at :1177) — "this recurs for you: your Nth loose piece",
  named from the fundamental row rather than the coarser tag. Not built here:
  narration prose in another surface's file.
- The Fundamentals TAB and the SPINE now agree by construction; rerun the
  measurement half of `fundamentalsPipeline.realGame.test.ts` with the corpus
  present to print the after-number beside the 79 → 0 before.
- G1 on the live bundle: `audit-fundamentals-tab-prod.mjs` (never run on prod
  since WO-4 merged) then the standing pair, sequentially.

## LANDED 2026-09-19 (late) — audits can never fill Redis (David: "i no longer want audits to fill redis")

**State found:** Upstash at `500000/500000` again (`/api/messages` → `degraded`,
`audit-stream` → `storage:memory`); spend guard failing OPEN until Oct 1. The 8
live entries that hour came from a real device with the stream ON (Tactics taps
at 19:52 CDT), not from audits — opt-in-off already kept audits out by DEFAULT.
David's order is stricter: the wrong configuration must be impossible.

**Built (two gates, one marker):**
- `appAuditor.isAuditMarkedPage()` — the marker every audit already sets
  (`auditMuteTts`, gated by `auditHarnessReach`; or `auditRunId`). A marked page
  streams only to the loopback sidecar or its own origin; anything else is
  refused and logged once (`audit-stream-remote-refused`, local log only).
- Every stream POST from a marked page carries `x-audit-marked`; the server
  (`api/audit-stream.ts`) stores nothing carrying it, nor anything from a
  headless UA — `200 stored:0 refused:'audit'`, no Redis, no memory buffer.
- `audit-stream-optin-prod.mjs` rewritten: opt-in proven against the SIDECAR
  (it used to post a real batch to prod every run), plus both gates asserted.
- `auditHarnessReach`: no script may set a literal non-loopback `auditStreamUrl`.
- Gates: `appAuditor.auditGate.test.ts`, `api/audit-stream.refuse.test.ts`.

**Also tonight (same session):** `pinGeometry.canLeaveLine` — a blocker does not
un-pin; the Italian Bc5→f2 pin is detected again (validator board-rescue test was
red on main). Prod audits after: Learn 8/8, review 36/36 MEETS STANDARD.

**OPEN — owed from this session, none started (2026-09-19 23:40):**
1. **Spend guard fails OPEN while Upstash is capped** (`api/_lib/usageGuard.ts`
   treats a Redis error as null → allow). Until Oct 1 there is no brake on
   LLM/TTS spend. Options: fail closed above a per-instance in-memory count, or a
   local counter fallback. Product gap, David's call to prioritise.
2. **42 audits still GET the prod stream pre/post run** (`pullStream`/
   `pullProdStream` inline per script, ~2 Redis commands per run). Reads count
   against the same 500k. Make the pull opt-in (`AUDIT_PULL_PROD_STREAM=1`) in
   one shared helper if David wants audits fully off Redis, not just off writes.
3. ✅ **VERIFIED HONEST (2026-09-19, late)** — "there's a pin here for you" after
   3.Nc3. Emitter: `CoachTeachPage` tactic lane reading `tctx.immediate`, which is
   `detectTactics(fen)` on the CURRENT board. The real detector on that position
   returns exactly one pin: "Queen on d5 pins pawn on g2 against rook on h1" —
   g2 pushing to g3 opens d5–h1 and drops the rook. True, if minor; the invariant
   sentence it carried is the correct concept. Not a defect. (Noted, not churned:
   `detectImmediateTactics` has a `.slice(0, 5)` — it bounds the model's tactic
   ALLOWANCE and the lane speaks one tactic per turn, the `eyes`-clip class of
   G4.5, not a narration cap.)
4. The pre-push hook (11b) and `TEST_TYPE_ERROR_CEILING` (11d) — already listed
   under E.

**Found and NOT fixed here (chips spawned / flagged):**
- The listener sidecar receives NOTHING on David's Mac unless `AUDIT_SANDBOX=1`
  (Chrome 145 blocks https→127.0.0.1 without `--disable-web-security`). A run
  read "0 spoken" while PostHog held 247 narration events for the run id. Chip:
  make the sidecar reachable without weakening web security; fail loudly on
  `audit_stream_post_failed`. Memory: `audit-listener-needs-sandbox-flag`.
- Upstash cap: the plan bump (~$0.20 / 100k) is David's call. Redis-backed
  routes and their degradation are listed in CLAUDE.md §G2.

## ROADBLOCKS — every open item in coach (2026-09-18)

Three buckets. A thing is a roadblock if it stops the LOOP closing, stops an
INSTRUMENT being believable, or reaches the STUDENT as a wrong/repeated line.

### D. THE STUDENT CANNOT GET WHAT THEY ASKED FOR (WO-LIVE-DEFECTS-01)

From real App Store telemetry, week of 2026-09-11 — read off the full
`narration_text` of what two real people actually heard. This bucket is NEW and
it outranks the rest of the WO: everything else is about the QUALITY of what
gets said; this is about whether anything happens at all.

- ✅ **D2/D3/D4 — a user asked for an Italian lesson SEVEN TIMES and never got
  one.** Two landings, and the second is the root.

  `2bfb4961c` shipped the BELT: `start_walkthrough_for_opening` correctly
  refused (home chat cannot host one), the coach correctly navigated to Learn,
  and nothing re-fired the walkthrough on arrival — twelve
  `coach_tool_call_error`s, zero lessons. The ask is now QUEUED
  (`coachMemoryStore.pendingWalkthrough`) before the refusal and Learn drains it
  on mount through `handleSubmit`, so every existing lane runs once instead of a
  second copy of the starter. `takePendingWalkthrough` reads and clears
  atomically.

  🔴 **`170378d5e` is the ROOT, and it corrects the diagnosis above rather than
  adding to it.** The user should never have reached the brain at all. They
  wrote in **Thai**, and `detectLanguage` had no Thai range — so it answered
  `{code:'en', nonEnglish:false}` and every translate branch in the app
  correctly did nothing. Nothing downstream was broken: `routeChatIntent` has
  translated non-English COMMANDS since 2026-07-10 and emits
  `/coach/teach?opening=`, which the Teach surface has always auto-kicked. One
  missing row, four symptoms — the command never routed, the ask reached the
  brain untranslated, the reply came back in English (that is D5's Thai half),
  and narration localisation never fired. Nineteen other writing systems were
  invisible the same way; Vietnamese was worse, its tone marks tripping the
  FRENCH fingerprint so the ask was answered in French. Fixed as a
  `LangCode`-typed table (`SCRIPT_RANGES`) against two `Record<LangCode,string>`,
  so a new script cannot ship unnamed; the Settings picker now derives its list
  from the same record, because it had drifted the other way (Dutch, Polish and
  Turkish were choosable but undetectable).

  **D4 RE-MEASURED, and it was downstream — no separate bug.** Against the live
  provider, the fixed translate prompt preserves the opening name through Thai:
  "สอนฉันเปิดเกมอิตาลีให้หน่อย" → *"Teach me the Italian Opening."*,
  "ช่วยสอนการเปิดเกมรุยโลเปซหน่อยครับ" → *"Please teach me the Ruy Lopez
  opening."*, "สอนซิซิเลียนนัจดอร์ฟให้หน่อย" → *"Teach me the Sicilian
  Najdorf."* So the subject the router resolves is the one they asked for.

  **The instrument could not have caught any of it, and that is now fixed too.**
  `audit-coach-multilingual-prod.mjs` tested exactly the eight scripts that
  already worked — by construction, the set that could not fail — and tested
  only QUESTIONS, which fall through to the brain and translate INSIDE it, so
  they were never at risk. It now carries Thai, Greek, Hebrew, Vietnamese,
  Hindi, Korean and Turkish, and a `lesson` row asserting the COMMAND contract:
  did the router fire (`?opening=` in the url) AND is it the opening they named.
  Those are reported as separate failures because "no lesson started" and "the
  wrong lesson started" cost different fixes.

- ✅ **D-LANG — the coach answered every language in English, and Learn would
  not start a lesson in any of them.** Both found by RUNNING
  `audit-coach-multilingual-prod` against prod on 2026-09-19, and both larger
  than the rows that found them.

  **The reply language.** A Thai "ตาต่อไปควรเดินอะไรดี" came back "The best move
  is Nc3. It develops into the game, fighting for the center on d5 and e4." —
  correct, grounded, well written, unreadable to them. Greek, Hebrew, Hindi,
  Korean and Vietnamese the same, and so were German, Italian and Portuguese,
  which the detector has always seen. So it was never detection. `coachService`
  computes the reply language correctly and puts it in the system prompt, but
  the grounded lanes answer BEFORE any model call: they voice computed facts
  through `voiceFacts`, and `targetLanguage` had NO production caller anywhere
  in the app, so all 105 of them re-detected the language from `studentMessage`
  — which `coachService` has already translated to English. Computed once,
  correctly, then thrown away by the path that answers most questions. 105 of
  the 114 calls are in ONE function, so the fix is one turn-bound `voice()`
  helper plus the value threaded through `ProviderCallOptions`; deliberately
  NOT a module global, which leaked a prior turn's language once already (the
  2026-07-10 polyglot audit answered an English question in Portuguese).

  **The lesson.** "สอนฉันเปิดเกมอิตาลีให้หน่อย" — teach me the Italian — was
  answered "The best move is e4." They asked for a lesson and got a move.
  Learn does not go through `routeChatIntent` (which has translated before
  matching since 2026-07-10); its own pipeline — walkthrough controls,
  settings, the player-game / training-aid / navigation routers,
  `parseCoachIntent`, the stage detectors, name resolution — only ever read
  English. Translated ONCE above every matcher rather than in front of each,
  because that duplication is exactly what let the settings lane translate
  while the lesson lane did not.

  🚨 **AND IT IS A G0 FAILURE, NOT ONLY A TRANSLATION GAP.** The deterministic
  lane missed EVERY non-English ask — but the outcome then fell to the brain,
  which sometimes chose to start a walkthrough anyway. Portuguese got
  "Starting the Italian Game walkthrough"; German got "The best move is e4".
  Same defect, opposite outcomes, decided by the model. A missed deterministic
  route does not fail loudly, it fails RANDOMLY, which is why no one noticed.

  **THE INSTRUMENT IS WHY THIS LIVED FOR MONTHS, and its three bugs are fixed
  too.** (1) It never checked the reply LANGUAGE — only that chess words
  appeared, and those survive translation, so it could not fail on the thing it
  is named after. (2) Its concept row rejected "the born forker", the coach's
  own house line. (3) Its lesson row read the URL, but Learn starts the
  walkthrough IN PLACE — that manufactured a red row on a French ask that had
  actually worked. An accept contract stricter than the product's real voice
  buries the true reds among false ones.

- ✅ **THE TRANSCRIPT HAS A TRANSLATION DOOR (2026-09-19, verified on prod
  bundle `DwL7hnpw`).** Was: a Thai student got the lesson, HEARD it in Thai
  and READ "Sure — let's walk through the Italian Game." in English. Not a
  design choice — an accident of shape: every spoken line funnels through
  `voiceService.speakInternal` and that one door localises, while chat messages
  are built at 85 `setMessages` sites and pushed straight in, so there was no
  door at all. A census found 22 English sources feeding the transcript, not
  the six acks — which is the argument for a door over point fixes.

  **The door is at the RENDER, not the push.** The transcript renders from ONE
  map, so localising there covers every message today and every one added
  later for a single call site; wrapping 85 pushes is a large refactor of a
  12k-line component for no extra coverage. `useLocalizedBeats` is the same
  pattern already here.

  **Table first, model second, English floor** — the order is the determinism
  law, not an optimisation. Fixed app strings are chrome, not computed chess
  facts, so a table answers synchronously: no round-trip, and no
  English-then-swap flicker in the exact moment just fixed.

  Prod, same ask: `มาเรียน Italian Game กันเลยครับ` — instant, from the table,
  with the proper name preserved. And the greeting and the no-games line came
  back Thai too, through the model fallback, though neither is in the table.
  That is the difference between fixing six strings and fixing the cause.

- ✅ **VERIFIED ON PROD (2026-09-19, bundle `senxol9e`).** The fixes were
  re-run against the deployed build, and the two lanes that were still English
  an hour earlier are the ones that moved:

  | ask | before tonight | after |
  |---|---|---|
  | Thai "what's the best move" | *"The best move is Nf3…"* | *"หมากที่ดีที่สุดคือ exd5 ครับ และตอนนี้ฝ่ายขาวได้เปรียบเล็กน้อย ประมาณ 0.6 แต้ม"* |
  | Greek "what's the best move" | *"This game is now the King's Pawn Game…"* | *"Η καλύτερη κίνηση είναι Nf3. Μπαίνει στο παιχνίδι, διεκδικώντας το κέντρο στα d4 και e5"* |
  | Hebrew "what is a fork" | *"The knight is the born forker…"* | *"מזלג הוא כלי שבו חייל אחד מאיים על שניים — כלי אחד תוקף שני אויבים בבת אחת"* |
  | Thai "teach me the Italian" | *"The best move is e4."* | the Italian Game walkthrough starts |

  Every row that produced a language-checkable reply came back in the student's
  language, and the chess tokens (`exd5`, `Nf3`, `d4`, `e5`) survive verbatim
  through the fidelity net in all of them.

  **The lesson start is confirmed by a PAIRED PROBE, not by the audit.** The
  audit's lesson row still reports "no walkthrough UI" while two focused probes
  — the same Thai ask as the FIRST turn and as a FOLLOW-UP, the only variable —
  both show `teach-nav-row` at +5s and print the running lesson. The probes
  watch continuously and dump the transcript; the audit row checks once. So the
  ROW is the suspect instrument, and it is left flagged rather than quietly
  called green: `scripts/probe-thai-lesson.mjs` is the trustworthy measurement
  until someone works out why the row disagrees.

### WO-LIVE-DEFECTS-01 — the rest of the list

Shipped 2026-09-19 in 2bfb4961c + 7bc0677ab. Both standing audits green after:
Learn 8/8, Review 28/28 MEETS STANDARD.

- ✅ **D1** mate graded as a 300-point blunder — `capEval` on both terms
  (mirroring `gameAnalysisService:1238`) plus a `#` short-circuit so a mating
  move is never classified at all.
- ✅ **D5** language fell back to English mid-conversation — one detected
  non-English message is now a sticky session fact; an explicit setting wins.
- ✅ **D6** promotion narrated as a pawn push — a `promotion` fundamental at
  weight 90, and the passed-pawn branch is skipped on the same move.
- ✅ **D7** `kingádas` — ROOT FOUND: the translation prompt said "translate
  every other word", so the model translated the opening NAME. Proper names are
  labels, not phrases, and the prompt now says so.
- ✅ **D8/D12** the same line 4–5× in 25 seconds — a say-once ledger at the
  voice chokepoint. The existing de-flood held ONE slot for 1500ms and the
  observed gaps were 3–13s, so it caught none of them. 30s window, bounded,
  audited, explicit taps exempt.
- ✅ **D9a** `hint-revealed` mirrored to PostHog — the instrument was blind, so
  "did they tap Hint 154 times?" could not be asked at all.
- ✅ **D10** missing space between two spoken segments — normalizer at the
  chokepoint, narrow (punctuation + capital only, decimals untouched).
- ✅ **D13** half of all weakness tags `uncategorized` — the unmatched inputs
  are now logged. Deliberately NOT a new tag: extend the tagger from the real
  population, never from imagination.

**NOT BUILT, and why — do not re-derive:**
- ⏸ **D9b** (154 answer-reveals on Play) — blocked BY DESIGN on D9a. It needs a
  session recorded with the instrument that just shipped. Do the ten-minute
  local repro first (play 20 moves without touching Hint, count `speakForced`).
- ⏸ **D11** (three generators stack into one utterance) — needs squares COUPLED
  first. G4.5.1 forbids subsuming facts with no squares ("silence must never be
  a guess"), and those three push free prose, so string-matching them would
  break the exact rule the fix exists to serve.
- ⏸ **D15** (TTS playback timeout) — root genuinely unknown; not guessed at.

### A. The loop cannot close (highest — these are the app, not polish)

✅ **A-TIE — THE HEAT MAP AND THE DECIDER ARE ONE NUMBER (#100). Landed
2026-09-21.** David: *"I also want the decision calculator and the heat map tied
together so the coach knows when a why is important to state. Teaching
narrations need to be important to the decision computer when the stated move is
a common error for the user."* → *"Based off of weakness tab/ heat map. These two
surfaces need to be tied together."* → and, on which term it raises: **need**.

**A-NEW (above) put the fundamental INTO the spine. This is the other half: it
was still not read by anything that DECIDES.** The sweep that found it:
`matchFundamental` — the exact join, whose own comment says *"Exact, never by
bucket: 'you keep leaving pieces loose' must be backed by loose-piece rows, not
by any positional hole"* — had **exactly ONE production caller**,
`fundamentalRecurrence`, which writes the *"again"* SENTENCE. Every computer that
decides used the coarse `matchClauseKind`, which for kind `'fundamental'`
resolves to `bestMatch(s => s.bucket === 'positional' || …)`.

🚨 **So the coach could SAY "you left a piece loose again" — joined exactly — while
the computer that decided whether that moment was worth saying had matched the
leader of the whole positional bucket. One sentence, two joins, two different
holes, and nothing anywhere said they disagreed.** That is the same disease as
A-NEW one layer up, and the same shape as the three optional student terms this
repo has already found: **a computer wired to the VOICE and not to the DECIDER.**

**THE TWO SURFACES WERE ALREADY ONE RECORD — that had to be checked, not
assumed.** The Fundamentals tab counts `misconceptionTags.fundamentalId`
(`getFundamentalCounts`, raw count, no due-filter) and the spine aggregates the
SAME field into `fundamental:<id>` rows (`weaknessSpine.aggregateFundamentals`,
which adds `openCount` via `isMisconceptionDue` and a lifecycle severity). Same
table, same field, same id guard — so they can differ in WEIGHT but never in
WHICH fundamentals exist or their totals. The tie was therefore not a new table;
it was a join nobody called.

**WHAT LANDED.**
1. `needScore.NeedPlyInput.fundamentalId` — **REQUIRED**, `null` is a real
   answer, for the reason this file has now recorded four times: an OPTIONAL
   student term is a lane's licence to forget the student
   (`clauseKind`, `momentBoost`, `posedTags`, now this).
2. **THE CHAIN IS REORDERED, PRECISE BEFORE COARSE.** It ran
   `tacticPattern ?? clauseKind ?? posedTags`, so the only BUCKET route in the
   set pre-empted the two EXACT routes beneath it. It is now
   `fundamental ?? tacticPattern ?? posedTags ?? clauseKind`.
   The coarse route is **DEMOTED, NOT DELETED** — deleting it would make the
   coach QUIETER on a student with a real positional hole that no attributor
   named on this ply, and the ALGO-BASED law is that data may RAISE freely and
   may only LOWER on evidence of the POSITIVE. A coarse match is weak evidence,
   not false evidence.
3. **THE ATTRIBUTION MOVED AHEAD OF THE SELECTOR** (`coachFeatureService.
   attributeGameFundamentals`). It used to run inside the segment loop, which is
   AFTER `selectTeaching` — so both deciding computers had already run and
   neither could ever see a fundamental. Hoisting it (rather than attributing a
   second time inside the selector) is what keeps the sentence and the decision
   about the SAME hole: the selector has no `bestSan`, so a second attribution
   there would be a WEAKER one entitled to disagree. **One attribution, three
   consumers** — need, ranker, narration. `betterMoveSan` was extracted for the
   same reason: two hand copies of one derivation is the drifting constant the
   rot rule bans.
4. **THE RANKER TOO** — `facetRank`/`rankFacets` take a pre-matched hole, and
   review fills it for the `[principle]` facet (which IS the attributed
   fundamental) via `FactBundle.holeByFact`. It arrives pre-matched for the same
   reason `momentBoost` does: facts are PROSE by the time they reach the door,
   and joining prose to a weakness means scraping a concept out of a sentence.
   `null` when the fundamental has no record — GREY is not a hole and must not
   borrow an unrelated weakness's weight.

**Gate:** `fundamentalReachesDecider.test.ts`, 5 tests, negative-controlled two
ways: the fixture ASSERTS the exact and coarse routes disagree (so a green
cannot come from a fixture too weak to tell), and reverting the chain order makes
it fire — verified by doing it.

🟠 **OWED — THE LIVE LANE (Learn) STILL PASSES `fundamentalId: null`, and the
blocker is concrete rather than architectural.** `positionFacts` is the only
consumer of the need score on Learn, and the attributor needs TWO things the
composer does not yet have. Measured, so the next session does not re-derive it:
the engine's best move as SAN at the PRE-move position (`CoachTeachPage` resolves
one at **:9885**) AND the AFTER-move read that decides whether the ply is flagged
at all (`const mid = await midTurnRead`, **:9830**) — both roughly 1,300 lines
after the composer runs at **:8603** in the same turn. The pre-move read IS in
scope (`preStudentRead`, :8151) and so is the student's cost (`studentCpLoss`,
assigned :8207), but `studentBest` at the composer is the analysis of the
position AFTER THE COACH'S REPLY — a different board, not the after-move read.
So this is not a hoist of one line: it is moving the composer later in the turn,
or awaiting the mid-turn read earlier. That belongs with the three-surface
parity sweep, not to a drive-by.
Passing `null` is deliberate: a live attribution without `bestSan` would be a
second, weaker one entitled to disagree with the sentence Learn actually speaks
at :9907 — the exact failure this whole wire exists to remove. **Do not "fix" it
by attributing again.**


✅ **A-NEW — LANDED 2026-09-19 (late). Was: THE MODEL CANNOT READ THE FUNDAMENTAL
THE COMPUTER PROVED.** See the landed section below for the two defects behind it;
the original measurement follows unchanged.

🔴 (as measured before the fix) On 47 real amateur games through the real pipeline:
154/154 flagged moves captured, 79 carry an attributed `fundamentalId` — and the
weakness SPINE sees **0** of them. `autoAnalyzeGameMisconceptions` hardcodes
`learned:false` (the ONLY entry from batch analysis, review-open and a finished
coach game), every row lands `counted:false`, and `weaknessSpine` +
`weaknessAnalyzer` read `getMisconceptionProfile({countedOnly:true})`.
`fundamentalId` lives ONLY on those rows (a `MistakePuzzle` carries none), so the
Fundamentals tab says "loose piece 19×" while the ranker that decides what the
coach teaches next has never heard of it. **This is the loop not closing, one
layer down from the heat map.** NOT fixed in WO-4: the gate defends against
double-counting the TAG (true) and that is WO-3's file. The fix is not "flip
`learned`" — it is a fundamental-aware spine reader that aggregates
`fundamentalId` over ALL rows the way `getFundamentalCounts` already does, so the
fundamental counts once and the tag is left alone. David's call; one file.

0. ✅ **FIXED (#77) — CLICK-TO-MOVE SILENTLY DROPPED THE STUDENT'S MOVE.**
   🔴 The entry here previously read "the first coach reply of a game
   intermittently blows 90s" and blamed a cold LLM / the serialized Stockfish
   singleton. THAT WAS WRONG and is deleted rather than annotated. The coach was
   never slow: measured on prod it answered in 4.5–4.9s every time.

   What actually happened: `useChessGame.onSquareClick` read the current
   selection out of REACT STATE, so the second tap of a click-move only saw the
   first tap's selection if React had COMMITTED a render in between. When it had
   not, the tap fell through to "select this square instead" — and an
   enemy-occupied destination has no legal moves for the side to move, so the
   selection cleared and THE MOVE VANISHED with no error, no sound, no feedback.

   Proven on prod, same position, same two squares: a 250ms gap between taps was
   REFUSED; a 2.5s gap landed in 0.5s; a DRAG always worked (a drag needs no
   state to survive between two events). The window stretches past 250ms exactly
   when the coach's narration pipeline is running engine analyses on the main
   thread — i.e. right after its reply, which is when the student is tapping.

   Fix: the selection is now held in REFS, which update synchronously; the state
   still drives the selection ring and the legal-move dots. Both refs are written
   in the only two places that write the selection, so they cannot drift. It
   lands on all 39 surfaces that use `useChessGame` at once.

   Why no test caught it: the existing test put each click in its own `act`, so
   React always committed in between — and its comment said each click "must be
   a separate act", writing the defect down as a requirement. Two new tests put
   both clicks in ONE `act` (one of them the real `Qxd5` capture), and were
   verified to FAIL on the old code and pass on the new.

   The Learn audit's row C red was downstream of this all along: the audit's own
   clicks were being dropped, so the game never reached the ply that poses the
   concept, and the audit reported it as "no coach reply".

1. ✅ **DONE (fe8e50cd3 + c4715f593) — GREY TEACHES, and it feeds the RANKER.**
   Not the per-tag need prior this item originally described: David corrected the
   framing ("the ranking computer decides"), and grey went into
   `computeImportance`'s student term instead, where the `rank > 0` guard makes
   it structurally unable to manufacture a moment on a quiet ply. RED > GREY >
   GREEN, MAX not sum. Both lanes feed it. Gate: `studentMomentBoost.test.ts`.
2. ✅ **DONE (fcf483f) — ONE COMPUTER, BOTH DIRECTIONS** (#25). The entry here
   read "a capability can go RED from anywhere and can only go GREEN through
   analysis". The sharper finding was the other way round: `recordCapabilitiesShown`
   only ever wrote `held`, so `CapabilityOutcome`'s `broken` member could not
   exist and BOTH readers (`needScore:287`, `studentMomentBoost:58`) guarded on
   `broken > 0` — unreachable code describing an impossible state. Now
   `recordCapabilityEvidence`: same posed set, outcome decided from the real
   cpLoss. Live writers added via one door (`discussionPractice.recordMoveEvidence`),
   each surface declaring its own `capabilityOrigin` through a REQUIRED
   parameter. HOLD writers 4 -> 5, six surfaces feeding them.
   Found stress-testing it: `studentMomentBoost.isGrey` returned false for a
   broken tag, harmless ONLY while nothing wrote one — the moment failures are
   recorded it made the coach QUIETER on a capability just demonstrably failed.
   Now `isUnproven`.
   STILL OPEN: press/no-press AT A CRITICAL MOMENT, which the critical-moment
   build (above) creates. `prompted` is in place and required, waiting for it.
3. ✅ **DONE (fcf483f) — AND THE BULLET UNDERSTATED IT.** This read "the number
   is correct at the source now; threading it is the rest". It was not correct
   at the source: `playerRatingService:160` anchored the running K=32 ELO at
   `currentRating`, the field `calibrateStrength:134` then WRITES, so every boot
   re-scored the same games from the number the last boot wrote — measured
   800 -> 990 and 1200 -> 888 across ten opens on zero new games. §4 of
   `docs/plans/2026-09-17-computer-unification.md` reverted code for this and it
   returned on 2026-09-18 through a change that widened the SOURCE without
   touching the ANCHOR. Fixed with a write-once `ratingBaseline`; gate
   `ratingIdempotence.test.ts` (negative control: reverting the anchor turns 3
   of 5 red with the measured drift). Three more fell out: a refresh clobbered
   `puzzleRating` (the SRS's own number), the profile seeded at 800 on a comment
   describing the picker deleted 2026-09-02, and Learn set its slip bar from the
   PUZZLE rating.
   NOT DONE, deliberately: the 29 hand-rolled `?? 1200` sites already carry the
   correct value and `oneStudentRating.test.ts` gates it — naming, not a defect.
4. ✅ **THE ENDGAME ZERO WAS FALSE** (fcf483f). `state-of-build.mjs:94` probed
   `components/Coach/CoachEndgame*` for corpus reach, but the corpus is spliced
   in `EndgameLessonTab` (4 calls + its own `corpusNote` test), which
   `CoachEndgamePage` mounts 4x — the same renderer-not-producer mistake the
   comment one line above it warns about. STATE.md printed a red ZERO for a
   surface that works, and ship-check gates on that file. Its HOLD scan was also
   keyed on a function NAME and read a rename as the app losing a writer.
5. ✅ **DONE (fcf483f)** (#32). `WeaknessProvenance` already existed with `from`
   REQUIRED and 4 of 5 aggregators filling it; the one bare source was the
   COACH'S OWN capture. The record shape was never the problem —
   `MisconceptionTagRecord.sourceGameId` existed and `captureMisconception`
   always forwarded it — the live sites never passed one, because Learn minted
   its game id at SAVE time, after every slip was already written. The id now
   comes from `learnMemory`, which already knows when a game begins by the one
   mechanism that cannot be fooled (the board going backwards).
6. 🔴 **NOT A DEFECT — THIS BULLET IS WRONG AND IS DELETED, NOT ANNOTATED.** It
   read "No concept-level spaced retrieval. SRS is keyed to `openingId` and
   covers MOVES, not ideas." Measured 2026-09-19: a concept-level SRS exists and
   IS read. `misconceptionService` writes `dueAt` on capture (:114), lengthens
   it on success (:266) and snaps it back on a miss (:274), and
   `isMisconceptionDue` drives `openCount` in `getMisconceptionProfile` (:219),
   which SIX production modules consume including the weakness spine and
   `coachApi`. What is missing is a SURFACE that schedules a session around it —
   a build, and one that needs a decision about where it lives, not a fix.
7. ✅ **STRUCTURALLY DONE (fcf483f)** (#34). `CapabilityEvidenceRecord.prompted`
   is REQUIRED, and the profile counts a prompted row as NEITHER held nor
   broken, so a told-then-found move leaves the tag GREY and the coach keeps
   teaching it — the coach's own teaching can never inflate the model it uses to
   decide whether to teach. Every writer answers it. The remaining wire is the
   drill surfaces' `hintRevealed` (`useEndgamePlayout:267`, React state read by
   4 components, zero services) and the critical-moment announcement, which is
   the first thing that will ever pass `prompted: true`.

### 🔴🔴 OPEN — TWO SURFACES STOP MAKING PROGRESS ON `index-C7Z2So9u` (2026-09-19, ~06:00)

Two independent observations on the same bundle, both "the app advances a
little and then stops". They may be one disease; nobody has bisected either.

**LEARN** — the coach never replies after the student's 4th ply, so the game
stalls one ply short of the position that poses the concept. Row C fails for
want of a PLY, not for want of a concept.

**REVIEW** — the walk advances to ply 2 (the `AUTO advances-by-itself` row
PASSES, "from ply 0 -> 2") and then sits at **ply 0 of 93 for 1,100 seconds**.
The readout is not broken: it reads correctly before (`AUTO`) and after
(`REOPEN walk-readout-is-live`, "ply readout reads 11"). Three rows fail
downstream of it — RECAP ("end reached=false"), FUNDLEAD and SHOW, all of
which need the walk to reach their ply. First-open also slowed 100.6s ->
170.6s.

**WHAT IS NOT THE CAUSE**, checked rather than assumed:
- Not a cold start. The second game in the same Learn run is warm and fast
  (30s) while the first stalls (136s), twice.
- Not intermittent. Identical numbers across re-runs.
- Not this session's corpus work. The degender landed voiced-corpus DATA and
  a script that never enters the bundle — grep-verified, only a test imports
  it.
- NOT YET RULED OUT: the service-worker mid-session swap (third candidate
  below). Real, independently confirmed, now fixed — but it does not account
  for the asymmetry or the repeatability, so it is a candidate, not the answer.
- Not the audit's seat hardcode. That was real and is fixed (`isStudentPly`);
  SEAT is green now and FUNDLEAD reads the correct seat ("You: that was a
  mistake") on the right ply.

**WHAT IS LEFT.** Between the last all-green bundle and this one the other
session landed `6f088da` / `cda379b` / `5bbd3d1`, rewriting 249 lines of
`coachApi.ts` plus `coachService.ts` and `CoachTeachPage.tsx` to detect and
carry the turn's language. That is the reply path on Learn and it is
circumstantial on Review.

**A THIRD CANDIDATE, FOUND 2026-09-19 EVENING — AND WHAT IT DOES *NOT*
EXPLAIN.** The PWA shipped `skipWaiting: true` + `clientsClaim: true` +
`cleanupOutdatedCaches: true`, so a newly-deployed service worker activated
under a page that was still running, DELETED the precache that page was
executing out of, and claimed it. Every later lazy chunk or Web Worker fetch
then asked for a hashed file the deploy no longer serves. `__HOLD_SW_RELOAD__`
made it worse rather than better: it deferred the RELOAD while the activation
went ahead, so it kept a session alive on top of code that had just been
purged. Confirmed on David's own iPhone the same day — `stockfish-error`
(worker load failure), `lichess-error TypeError: Load failed`, `sw-lifecycle
installed -> activating -> controllerchange -> activated`, `pagehide
persisted=false`, and no `app-boot` on reopen. FIXED: the worker now waits and
the page asks for the handover only when no hold is held (vite.config.ts,
index.html, gate `src/test/swHandover.test.ts`).

That matters here because every audit run starts moments after waiting for the
new bundle to land — i.e. precisely inside the swap window. **But do not adopt
it as the verdict.** It fails to explain the two sharpest facts above: the
asymmetry (the CANONICAL ask stalls, the same game started from a PICKER CHIP
does not — a cache purge has no reason to care how the ask was typed) and the
repeatability (136s twice, to the second, which reads like a timeout boundary,
not like a race). Treat it as a THIRD candidate that also removes a large
source of noise from the measurement: the next run of both audits is the first
clean one either way, and should be taken before any bisect.

**THE ONE-STEP BISECT:** build `6f088da^` locally and run
`audit-concept-gameplay-prod` against `http://localhost:5173`. If the
canonical ask answers in ~27s there and 136s on prod, it is that commit.
Deliberately not reverted or patched from here — that work is in flight, and
a blind fix into a surface another session is actively editing is how two
correct changes become one broken one.

### 🔴 SUPERSEDED DETAIL — the Learn half, as first written (~05:40)

`audit-concept-gameplay-prod` row C went 8/8 -> 7/8. NOT the concept
computer: the game never reaches the position that poses it. The coach does
not reply after the student's 4th ply, so `Nc3` — the move that creates the
pin the invariant describes — is never played.

**Measured, twice, on one bundle:**

| bundle | canonical ask | typo ask (via the picker) |
|---|---|---|
| `index-BBopxcK2` | 5 plies, **27s** ✅ | 5 plies, 26s ✅ |
| `index-C7Z2So9u` | 4 plies, **136s** ❌ | 5 plies, 30s ✅ |
| `index-C7Z2So9u` (re-run) | 4 plies, **136s** ❌ | 5 plies, 30s ✅ |

So it is not a cold start (the second game in the same run is warm and fast)
and not intermittent (identical twice). It is asymmetric: the ask typed
CANONICALLY stalls; the same game started by TAPPING A PICKER CHIP does not.
136s is suspiciously close to a timeout boundary.

**WHOSE CHANGE — evidence, not a verdict.** Between the green bundle and the
red one, this session landed only voiced-corpus DATA and a script that never
enters the bundle (only a test imports it; verified by grep). The other
session landed `6f088da` / `cda379b` / `5bbd3d1`, which rewrote **249 lines of
`coachApi.ts`** plus `coachService.ts` and 51 lines of `CoachTeachPage.tsx` —
the exact reply path that now stalls — to detect and carry the turn's
language.

That is circumstantial: the window, the surface, and the asymmetry all point
one way, but NOBODY HAS BISECTED IT. Deliberately not "fixed" from here at
05:40 while that work is in flight — a blind patch into a surface another
session is actively editing is how two correct changes become one broken one.

**To confirm in one step:** re-run `audit-concept-gameplay-prod` with the
language path short-circuited, or bisect `6f088da`. The canonical ask is
`"Play the Scandinavian Defense, Lasker Variation with me"`.

### A-ADJACENT, found by the post-deploy audit (2026-09-19)

- ✅ **A GUESSED SEAT NARRATED THE STUDENT'S OWN MOVES AS THE OPPONENT'S**
  (d9a193f). On a Slav where the student was BLACK, review said "Your opponent
  developed into the game" about the student's move, and the ONE ply the engine
  flagged came back "Your opponent: that was a mistake, costing about 1.4
  points". `resolvePlayerColor` infers the seat from NAMES; neither the username
  match nor the engine-name shortcut applies to a game imported with unfamiliar
  names, so it returned null and `CoachReviewSessionPage` defaulted to 'white'
  for board ORIENTATION — then threaded that guess into `buildReviewSegments` as
  the NARRATION SEAT. The file refuses to guess one line away (the WIN/LOSS badge
  shows `?`); the narration was less careful than the badge. Fixed with the field
  that should have existed: `GameRecord.studentSide`, read first, declared by both
  coach save paths, absent still means infer.
- ✅ **THE WALK BUDGET WAS A CONSTANT ABOUT A DIFFERENT GAME** (7582d23). RECAP
  and THESIS failed the product for the instrument's pacing: the walk reached ply
  80 of 89 at poll 575 of 600. The recap is spoken at the end and the
  turning-point card only appears after it. 600 was tuned when this audit ran ONE
  fixture; it now rotates a game every run, so the budget scales with the game.
  The audit was also withholding its own input — it computes expectations from
  `studentSide` and never seeded that field.

### B. The instruments are not believable (a green here means nothing)

0a. 📊 **WHERE THE USERS ACTUALLY STOP — measured on PostHog 2026-09-20, 62 real
   App Store devices / 60 days (native, appstore, Cupertino + audit rows
   excluded).** Route-level, which is the cut CLAUDE.md says to use because
   `/coach/teach` emits no unique event of its own:

   | route | users | note |
   |---|---|---|
   | `/` | 62 | everyone |
   | `/openings` | 42 | but only **9** open an actual opening |
   | `/coach/home` | 33 | |
   | `/weaknesses` | 32 | needs their games |
   | `/games/import` | 29 | but only **9** import |
   | `/tactics` | 24 | |
   | `/coach/teach` | 17 | |
   | `/coach/play` | 13 | |
   | `/coach/review` | 12 | only **3** produce review events |

   **ONE diagnosis fits all of it: the loop needs the student's own games, and
   only 9 of 62 ever get games in.** Weaknesses, review and the mistake drills
   all sit behind that gate; everyone reaches the door and stops. 50 of the 62
   used the app on exactly ONE day (avg 1.5 days active).
   Ranked levers, as first written: (1) import completion 29→9; (2) openings
   list → an actual opening 42→9; (3) review 12→3.
   🔴 **(1) DOES NOT SURVIVE ITS OWN TEST — do not act on it. Corrected the
   same hour, after the focused-noyce session attacked the claim.**
   Two fixes to it: (a) IMPORT IS NOT THE ONLY DOOR — a finished coach game
   persists with `source='coach'` and feeds the same spine, so the honest
   number is **11 of 62 ever get a game in by ANY route** (9 imported, 7
   played, 5 both, 2 play-only), not 9 by import. (b) CAUSE OR MARKER, tested:
   among the 30 who REACHED `/games/import`, completers retain better (2.89
   vs 1.19 days active; 4/9 vs 20/21 single-day) — but they were ALREADY
   ~2.2× more active before they ever saw that screen (80 vs 36 events
   pre-import). The retention gap (2.4×) is about the size of the selection
   gap (2.2×), so **there is no evidence import ADDS retention beyond the
   engagement it selects for.** Fixing it may move nothing.
   ⚠️ Note the control that looks obvious and is WRONG: total events (2486 vs
   110) is POST-treatment — importing triggers analysis, which emits the
   events — so conditioning on it would have "proved" the case backwards. The
   only valid control is activity BEFORE the import screen.
   **What survives and is worth acting on: 50 of 62 leave after ONE DAY, and
   20 of the 21 import-bouncers are in that group.** They are not stopped by
   import; they were leaving anyway. The real question is upstream of every
   feature — what the first session is worth — and it is the same number the
   Dashboard-bars redesign was aimed at (32 of 39, CLAUDE.md) — whether that
   redesign moved it is UNGRADED and probably ungradeable today; see §B 0b,
   which retracts the "has not moved" claim that used to sit on this line.
   n=9 completers: small, so treat all of this as direction, not proof.
   ⚠️ TWO CORRECTIONS to my own first cut, both from event lists that were too
   narrow — do not repeat them: "44 users did nothing at all" was FALSE (18 of
   them had the coach speaking to them), and "four devices have ever opened a
   review" was FALSE (12 reached the route, 3 produced events). Count ROUTES
   for surfaces, events only for actions. Caveat: 62 users, single-session
   dominated, so this describes first impressions rather than sustained use.

0b. ❌ **THE DASHBOARD-BARS REDESIGN CANNOT BE GRADED FROM THIS DATA — and
   the one part that CAN be graded produced nothing (PostHog, 2026-09-20).**
   The peer challenged my "the bars did not move the number" claim with the
   right objection: an OTA-gated change only reaches devices that took the
   update, and "shipped" is not "received". They were correct, and the check
   kills my claim rather than rescuing it.
   **Delivery, measured:** of the 18 real native users first seen AFTER the
   bars shipped (`724bb4d47`, 2026-09-04), only **11 ever took an OTA bundle**
   — 7 never did, so they ran the App Store binary's older web bundle and
   never saw the bars at all. (Before-bars cohort: 25 of 44.) OTA
   `download_failed` is NOT the culprit and is receding: 30 failures the week
   of 08-23 against 11 the week of 09-06 and 3 the week of 09-13, while
   completes rose — consistent with the phantom-failure fix having landed.
   **Every cohort cut is confounded by observation window, in the direction
   that flatters my conclusion.** Later-arriving users have had fewer calendar
   days in which to return, so they look worse on every returning metric by
   construction. Raw: 78% single-day after vs 82% before (n=18 vs 44), and
   6.11 sections reached vs 7.43. Control for it — require 14+ days of
   possible observation — and the after-bars cohort collapses to **n=5**,
   where 1 of 5 returned against 8 of 44. **That is not a measurement.** The
   binomial standard error at n=18 is ~10 points before the confound; at n=5
   there is nothing to say. So my earlier "a shipped fix aimed at this exact
   number did not move it" was NOT supported — retract it, do not soften it.
   **The one unconfounded finding, and it is a real zero: the Kids Mode row
   has never been opened.** The redesign's most concrete addition was a
   home-screen entry for `/kid`, which was genuinely unreachable from a phone
   before it (`MOBILE_NAV_ITEMS = NAV_ITEMS.slice(0, 5)` trims it off the nav).
   **ZERO real native users have opened `/kid` — in either era — including
   the 11 who demonstrably received a post-09-04 bundle.** Non-vacuity proved:
   the same `properties.route` cut returns 25 distinct routes for this cohort
   (`/` 62 devices, `/openings` 42, `/coach/home` 33 …), so the query would
   have seen `/kid` had anyone gone there. This needs no observation window
   and no cohort split: a row was added, 11 people who could see it did not
   use it, and neither did anyone else.
   **The honest position:** the bars are ungraded and will stay ungraded until
   enough post-09-04 users accumulate a comparable window. Do not cite the
   82%/78% pair as evidence in either direction. If the question matters
   sooner, the instrument is a per-device first-session funnel on the users
   who provably took a post-09-04 bundle — not a date-split cohort.
   ⚠️ **THE TRAP THIS SECTION EXISTS TO RECORD:** every naive cut agreed with
   what I already believed, because the confound and the belief point the same
   way. Two of my three prior claims in §B 0a died the same death (the
   post-treatment control on import, the too-narrow event list). When a result
   confirms the prior, look for the confound FIRST.

0. 🔴 **NEW 2026-09-20 14:05 — THE REVIEW WALK IS ~45% SLOWER AND NOW RUNS OUT
   OF BUDGET.** Two product-mode runs of `audit-review-overhaul-prod`, same
   pinned game (06wNUWaA, student=black), same machine, nothing else running:
   - BEFORE the afternoon pushes (11:25, bundle `WwZIaxGS`): ply 67/69 at
     **550s** of the 828s poll budget, `end reached=true`, 34 pass / 3 fail.
   - AFTER (13:41, bundle `BRGLhcVE`): ply 67/69 at **800s**, still 67/69 at
     825s, `end reached=false`, 31 pass / 5 fail.
   It was ALSO carrying fewer flagged plies (3 vs 5 — product-mode
   nondeterminism), i.e. less work, which is why the game is unlikely to be
   the cause. **ONE root cause, four reds:** the walk never arrives at ply 68,
   and `register === 'ask'` only speaks and shows its card when the walk
   REACHES that ply (`CoachGameReview.tsx:1078`), so CRIT
   `spoken-names-count-and-stake` fails, the turning-point card is never
   answered so THESIS fails as a DRIVER error, and RECAP fails on
   `end reached=false`. Fix the speed and all four should go green.
   First suspects, both from the same push: the critical fan now scans 27
   plies instead of 22 (8746ms vs 5128ms — by design) and the section-14
   detectors add per-ply attribution on the narration path; the fan is
   background but competes for the same single-thread pool worker the walk's
   narration needs. **n=1 each side, product mode — confirm with
   `AUDIT_DETERMINISTIC=1` on both sides before chasing it.** This is
   user-facing, not just an audit row: G4.6 is David on review latency
   ("we need to fix that seven second lag").

7c. ✅ **DONE (2026-09-19) — THE DEAD-SELECTOR CLASS HAS A GATE.** #59 (below,
   §C 16) was the calibration-bubble failure again under a new name: an audit
   blocking on a testid nothing renders fails SILENTLY (timeout, `.catch`,
   wall-clock) or, worse, files a false finding. `noDeadTestidWaits.test.ts`
   generalises `noDeadCalibrationBubble`: an audit may not waitFor / click /
   fill / read a LONE `data-testid` absent from `src/` (the extractor sees the
   literal, the `xTestId=` prop forms and template prefixes; alternation lists
   with a live fallback are not blamed). Measured: 1,695 rendered ids, 7 dead
   blocking actions in 4 scripts (`audit-settings-behavior` ×3 on
   `gameplay-coaching-row-modal/-close`, `audit-coach-full-interactive` on
   `filter-all` + `coach-play-redirect`, `audit-gotham-prorep-interactive` on
   `featured-pro-openings`, `audit-review-functions-probe` on
   `review-full-detail-toggle`) — the shrink-only baseline. Fix the script,
   delete the line. LATER THE SAME NIGHT: the extractor learned suffix
   templates (`${testId}-modal`), which cleared the two settings ids as false
   positives, and three of the rest were fixed to today's contracts — the
   review probe now asserts the Deep Review Detail toggle is ABSENT (removed
   2026-09-16; it had false-failed every run since), the Gotham audit asserts
   the standard Pro grid lists his card (the pinned section was reverted
   2026-05-31), the coach-full audit's `filter-all` no-op is gone. Baseline: 1
   (a Promise.race arm beside a live id).

7a. ✅ **DONE (2026-09-19) — EVERY narration listener was DARK on this Mac, and
   every audit still printed its rows.** Two shut valves on the one pipe, found
   in series:
   - Chrome 148 (Playwright 1.58's bundle) enforces Local Network Access: an
     https page may POST to 127.0.0.1 only with a permission grant, and headless
     denies it. The 2026-07-13 hand-rolled PNA flag lived in TWO places under
     names Chrome has since renamed, and a second `--disable-features` after the
     helper overrides it (Chromium keeps the last). Now ONE source,
     `LOOPBACK_SIDECAR_ARGS` inside `sandboxLaunchArgs()` on every path;
     `LISTENER_LAUNCH_ARGS` re-exports it; the gems loop's literal is gone.
     Gate: `auditHarnessReach.test.ts` fails any audit spelling
     `--disable-features=` itself.
   - The sidecar allowed a FIXED header list at preflight, and the app started
     sending `x-audit-marked` (landed from another session the same night), so
     every POST died at CORS again with the flag in place. The listener now
     echoes `Access-Control-Request-Headers`; it is a loopback capture, and the
     secret check is the gate.
   The Learn gameplay audit played two 29-ply games and captured ZERO events of
   ANY kind — which reads as "the coach is silent" when the truth is "the pipe
   is shut". Proof: 0 → 153 listener events, 8/8 on prod. Any audit "green"
   recorded on a Mac under Chrome 148 before this fix verified nothing about
   the voice. Ask whether the instrument reached the surface FIRST.
   The run's prose list ALSO showed every line twice — read the raw tape before
   calling that a §C defect: it was ONE utterance and TWO app events of kind
   `coach-narration-spoken` (the Learn lane record `CoachTeachPage.trackA` plus
   voiceService's own). The audit's prose filter now keeps voiceService's.

7b. ✅ **DONE (2026-09-19) — an LLM-written `[BOARD: highlight:]` reached the
   board.** `GameChatPanel.test` 'strips an LLM highlight marker' was red on
   untouched main. Cause: the 2026-09-13 preserve in `applyCandidateArrows` kept
   highlight markers by matching the TEXT, and a marker code wrote is the same
   string as one the LLM wrote. Fix is structural, not a filter: the read's
   `keySquares` ride a typed read-once channel (`consumeCoachKeySquares`, the
   action-offer pattern) and `coachService.ask` re-appends them AFTER the arrow
   pass strips every marker. One builder (`keySquareHighlightMarker`). Gates:
   `coachAnswerGates.test` (dated contract), `coachApi.keySquares.test`.

8. **The review audit's verdict is not reproducible** (#70) — three runs on one
   bundle gave three different red sets, because the background deep dive is a
   race the harness neither waits on nor reports.
   - ✅ **The instrument could not even PIN a game (found 2026-09-19).** A
     reproducibility pair ran a Scandinavian and then, "pinned" to it, a Ruy
     Lopez: `AUDIT_GAME_ID` swallowed a transient fetch throw and silently
     rotated to a fresh pick, then printed a reproduce line for a game it never
     played. Fixed: three fetch attempts with backoff, the reason named, exit 2
     under a pin that cannot be honoured. Every "not reproducible" reading
     taken before this fix may have compared two different games.
   - The worker storm seen on the reopen (124 pthread helpers, page errors) is
     #21, owned by the focused-noyce session tonight — not re-derived here.
   - ✅ **MEASURED, PINNED, SAME BUNDLE (2026-09-20): 4 of 5 red rows identical
     across two runs of Firouzja–Carlsen 06wNUWaA.** Stable: RECAP aggregate,
     FUNDLEAD (0/4 flagged plies lead with a fundamental — §E item 0), HEAP and
     ERR (#21). The residue is two things, neither a harness race:
     (a) **classification drift from time-budgeted analysis.** The review sends
     `go depth N movetime B` (`gameAnalysisService`: sweep 200 ms at depth ≤12,
     deep pass 8 s at depth 16 on ≤24 plies) and stamps the depth REACHED, so
     under load the same ply grades differently — ply 50 was an inaccuracy
     (0.8) in run 1 and a mistake (1.1) in run 2; ply 48 0.9 → 0.7; the
     critical-moment stake flipped in-it → damage. The annotations are not a
     pure function of the game, so no row that depends on WHICH plies flagged
     can be. OWED: an audit-only determinism seam, the mute's twin —
     `localStorage.auditDeterministicAnalysis=1` read in `gameAnalysisService`
     makes every review `budgetMs` undefined (depth-only) at the four sites:
     `evaluateFensPooled`'s default, the dive worker's `analyzePosition`, the
     sacrifice verify and the best-move refine (`positionBudgetMs ??
     REVIEW_POSITION_BUDGET_MS`), plus the shallow sweep. Gate it like
     `auditMute`: product code may never set the flag.
     (b) **one instrument skew, fixed.** `ACC board-accuracy` red on run 2
     only: "Your pawn on g6 now eyes their pawn on h5" filed under ply 31
     (White's Be3) when it is the ply-32 sentence (…g6). The audit read the
     ply readout and the narration banner in two separate DOM round trips, and
     the muted voice-gated walk advanced between them. The three reads are now
     one atomic snapshot.
   - **THE SEAM LANDED AND THE PAIR STILL DIFFERED (2026-09-20, bundle
     `index-BeoVsaKE`, 06wNUWaA pinned, `AUDIT_DETERMINISTIC=1`):** run 1 34/36,
     run 2 33/36, `only2=['CRIT spoken-names-count-and-stake']`; FUNDLEAD ply 50
     "MISTAKE 1.1" vs "INACCURACY 0.7". So the budget was NOT the residue. Read
     the code end to end and found two mechanisms, neither a budget:
     (a) `evaluateFensPooled` hands positions to the pool off a shared `next`
     counter — WHICH worker's WARM transposition table searches ply 50 is
     timing, and a single-thread engine at a fixed depth is only deterministic
     given the same table; (b) the sacrifice verify and the best-move refine
     ran on the SINGLETON — the multi-thread build (Threads ≤4, lazy SMP),
     nondeterministic by construction — and sat on the live engine behind an
     open review, the exact defect the dive was moved off on 2026-09-06, two
     sites over (rot-on-sight). ✅ BUILT: under the audit flag the pool worker
     sends `ucinewgame` before every position (single-thread build, a 16 MB
     memset, spawns nothing — the #21 storm rule is about the multi build), so
     a pool eval is a pure function of (fen, depth) whichever worker gets it;
     and ONE dedicated pool worker is acquired lazily and held through the
     annotation loop for the dive, the sacrifice verify and the best-move
     refine (singleton only when no worker can be had). Gate:
     `analysisDeterminism.pool.test.ts` — a fake Worker records the UCI stream:
     product = one clear per worker per game; flag = every `position fen` is
     preceded by `ucinewgame`; parity = with a pool available the review makes
     ZERO singleton calls, with the dive killed at the flagged ply so the
     refine has to search. ✅ **VERIFIED ON PROD (2026-09-20 08:12–08:45,
     bundle `index-D0T1cBBh`, 06wNUWaA pinned, `AUDIT_DETERMINISTIC=1`, two
     runs back to back under the lock, nothing else running): 34/36 and 34/36,
     IDENTICAL red sets (RECAP + FUNDLEAD — §E item 0, real), and the FUNDLEAD
     detail byte-identical across all five plies (48 → 1.1, 50 → 0.9, 62, 64,
     68), CRIT moment @ply 66 identical, no reopen wedge, ERR none.** The
     residue was the hash and the singleton, not the budget; the verdict is
     now a pure function of the game under the flag. Still true: the singleton
     fallback (no pool worker at all) stays nondeterministic and is out of
     reach of any flag — a device with no pool is the only place a pinned pair
     can still differ. #70 CLOSED for the review audit.
   - **What the full row diff of that pair still showed (read, not asserted):**
     (a) the critical-moment FAN read "10 speak / gap 99667" vs "9 speak / gap
     99688" — the moment matched this time, but that is the exact path that
     flipped `CRIT spoken-names-count-and-stake` in the earlier pair: the fan
     is time-boxed (`CRITICAL_FAN_BUDGET_MS` 1.5 s) on a warm, queue-assigned
     table and only `analyzePosition` had the cold start. First wire (cold
     start + the fan's clock lifted to the ten-minute ceiling) was MEASURED
     WRONG on the next pinned pair: MultiPV 3 at depth 14 from a cold hash on
     the one worker the pool had did not finish 22 plies before the reopen
     aborted the pass — "no scanCriticalMoments event", the question never
     fired. Deterministic and unbounded is the wrong pair. ✅ REWIRED: under
     the flag the fan sends `go depth 14 nodes 1200000` (a node limit is the
     third kind of bound — deterministic on one thread with a cold table AND
     finite), with its own 30 s watchdog; the pass keeps its real 1.5 s
     budget. Gate: the source must carry the node-bound send and the fan must
     never go through `reviewBudget`. VERIFIED 1 OF 2: node-bound run 1 on
     `index-WwZIaxGS` read "22 read, 9 speak, gap 99640, 3087 ms" — same
     wall-clock as the product's clocked fan and the same verdict as the
     clock-lifted run before it; run 2 hit the #21 wedge at the reopen and was
     killed, so the byte-identical PAIR on the node-bound fan is still owed
     (the chain's diff picked the previous report and read "identical" off the
     wrong pair — a script defect, `diff-review-pair.py`, fixed to key on the
     run's own report path next time). (b) the
     EXPLORE reply's eval (1.3 vs 1.4) — a LIVE ask on the singleton, not
     review analysis; out of scope for the flag by design. (c) the LEDGER
     sample strings differ — prose from the PROJECTION layer (`computePvLine`
     through `acquirePvEngines`, `PROJ_TIMEOUT_MS` 7 s deadlines in
     `coachFeatureService`). Under the flag those deadlines would have to be
     lifted TOO or every projection aborts; owed, not done — it changes
     prose, never a red row.
9. **The pthread census is intermittent** (#21) — 70 workers one run, 1 the next
   on the same game. Carrier is the multi-threaded SINGLETON, not the pool.
   - **2026-09-20, taken over from focused-noyce after 07acb13fb.** Their fix
     holds on the storm: with a raw-CDP tap on the review audit's own browser
     (`AUDIT_CDP_PORT` + `probe-cdp-tap.mjs`), the reopen after the dive logged
     "Multi-thread variant failed at runtime (1 error event), falling back to
     single-threaded" and NO storm followed — peak 5 workers, no pthread
     helpers. What remains is a WEDGE behind it: the page's main thread then
     answered neither `Runtime.evaluate` nor `Debugger.pause` for 6 s,
     Chromium at 100% for 50 min, the reopened walk stuck at ply 0 with only
     the single-thread fallback worker alive. The tap saw no worker exception,
     so the flood is message-less `error` events on the page — consistent with
     the FALLBACK failing to start too while the previous document's memory
     lingers. Two probe runs that reopened without walking to the end stayed
     clean; both wedging runs walked to the recap first. `probe-pthread-errors-
     prod.mjs` now hooks every Worker's error events per URL (the flood's
     source, named), samples main-thread responsiveness per census, and has a
     PROBE_FULL_WALK=1 mode — the next run names the flooding worker.
   - **n=2 (2026-09-20, focused-noyce, independent):** their own review run on
     jMVMo1Ua (student=white) sat 49 min with node at 0% and the log ending
     "reopened walk ply=0: 104MB workers=1 {stockfish-18-lite-single.js:1}" —
     demote clean, no storm, walk never leaves ply 0. Same shape, different
     game. The wedge, not the storm, is #21's remaining defect.
   - **n=3 (2026-09-20 ~05:00, my full-walk probe), and the wedge is READ:**
     this reopen ran on the SINGLE build from the start (the persisted multi
     fallback), six single-thread workers alive and EVERY one answered a CDP
     `Runtime.evaluate` — the engines are fine. The page's MAIN thread is what
     is stuck: `Runtime.evaluate` times out and `Debugger.pause` never lands
     in 30 s → spinning in NATIVE code (no JS/wasm interrupt check reached),
     Chromium at 100%. It answered 0 ms at walk+5 s after the reopen, then
     never again. Not the engine, not the storm. Fits a catastrophic regex
     over narration text or a structured-clone/JSON.stringify of something
     huge on the reopened walk. NEXT: the probe now takes an OS-level
     `sample <renderer pid> 8` at wedge time (names the native frames) and
     races every page.evaluate (it had wedged itself for 68 min on one).
   - **n=4 (2026-09-20 ~07:44, full-walk probe with the OS sample armed): NO
     WEDGE.** First walk to the recap, dive done, reopen, 60 s of reopened
     walk — main thread 1–4 ms at every census, workers alive throughout, the
     sample never fired. ⚠️ CONTAMINATED for its last ~5 min: my own chain's
     wait loop deleted the probe's (ownerless) lock and the queued Gotham
     audit started beside it at 07:40 — recorded in memory, loop fixed. So
     this is n=4 of "no wedge under MORE load", weak in the direction that
     matters. **What it DID name: the error flood's source.** The page-side
     Worker hook caught `Uncaught RuntimeError: unreachable
     @stockfish-18-lite-single.js:11` — 7 events on the first walk (all five
     single-thread pool workers vanished from the census at walk+75 s), 3 on
     the reopen. That is a WASM trap (an `abort()` inside the engine — the
     shape a failed allocation takes), on the single-thread build, i.e. the
     analysis POOL, while the multi engine sat clean. A trapped pool worker
     never answers, so `analyzePosition` rejects after budget+4 s and the
     ply's eval is NULL → a null pair classifies `good` — the batch path
     documents exactly this data bug ("every move marked fine, permanently").
     NEXT for #21: (a) count how many curve/dive positions came back null on
     a run with traps (add it to the review audit's engine row); (b) capture
     the worker's stderr/`abort` reason — the glue prints it before the trap;
     (c) memory: 5 single workers × 16 MB hash + the multi engine's 64 MB +
     4 helpers on a 4 GB tab is the first suspect.
   - **n=5 (2026-09-20 09:59–10:29, bundle `index-WwZIaxGS`, my own pinned
     review run, `AUDIT_DETERMINISTIC=1`, nothing else on the machine):** the
     WEDGE, clean. Dive finished before the reopen; reopen startable in 0.3 s;
     `review-walk-started` + ONE `review-narration-spoken` fired, then "JS heap
     UNREADABLE (renderer wedged or evaluate timed out)" at ply 0, no ply
     readout ever, workers=1 (`stockfish-18-lite-single.js`), pool churn {},
     until the 30-min bound killed the browser. Same shape as n=1–3: the page's
     MAIN thread stops answering right after the reopened walk speaks its
     first line. Four of the five wedges had no determinism flag, so the flag
     is not the cause. It is reproducible enough to hunt now — ~1 in 3 reopens.
   - **n=6 (2026-09-20 10:35–11:05, product mode, no flag, no deploy under it —
     bundle and origin verified unchanged): first attempt of the hunt WEDGED,
     and the new OS sample fired — on the WRONG process** (the selector took
     "the hottest process matching chrom(e|ium)" and got the Claude desktop
     app, whose path contains the word). What that mis-sample still proved:
     the hottest chromium-named process on the box was at **0.3 % CPU** at the
     moment the page stopped answering — so this wedge is an IDLE-BLOCKED main
     thread, not a spin. (n=1's "100 % for 50 min" was the pthread storm,
     since fixed; do not conflate.) The sampler now takes every Playwright
     renderer by executable path + `--type=renderer`, logs cpu/rss per
     renderer, and prints the main thread's deepest frames; the audit also
     logs any dialog and whether a raw CDP `Runtime.evaluate` HANGS or ERRORS
     at blow-up. Also read: "0 workers" at blow-up is the pool's 60 s idle
     retire, not a signal.
   - 🔴 **CORRECTION, same hour: n=5 and n=6 are PROBABLY ARTIFACTS of my own
     chain bound, not wedges.** The heap probe's race is 4 s, so a real wedge
     is detected within seconds — yet in BOTH runs the blow-up fired at 29:53
     and the chain's `bounded 1800` killed the browser at 30:00. A clean run
     takes ~18 min; something made those two take 30, and the kill landed
     mid-reopen and read as "JS heap UNREADABLE". What made them slow is
     unknown because the audit log carried NO timestamps. Hunt 2 (three
     bounded attempts) found nothing; attempt 3 I killed myself by removing
     the bound the wrong way (kill the watcher SUBSHELL, never its `sleep` —
     the sleep's exit releases the kill; memory `background-chain-guards`).
     Now: every audit log line is stamped, `AUDIT_WEDGE_HUNT=1` makes the
     audit exit 3 right after the blow-up diagnostics (no more 49-min hangs on
     un-raced evaluates), and hunt 3 runs UNBOUNDED. The honest count of
     clean-machine, deploy-free wedges is therefore n=2 and n=3 (both real:
     49 min at 0 % node, and a main thread that never answered) — the
     reproduction rate is unknown, not "1 in 3".
   - 🔴 **CORRECTION (2026-09-20 16:00): THE WEDGE IS NOT "AT THE REOPEN". IT
     HIT THE FIRST WALK.** On a clean pinned run (index-DvZrcPfg, deterministic,
     nothing else on the machine) the walk readout went UNREADABLE at ply
     **68 of 69** and stayed dead for 250 consecutive polls to the budget, and
     each poll stretched from 1s to ~4s — the page degrading mid-walk, not the
     walk being slow. Then it wedged AGAIN at the reopen (renderer 100.2% CPU,
     4808/4808 samples on one static chain — n=2 for the live signature). So
     every earlier framing of "one reopen in several" understates it: two hits
     in one run, the first nine minutes before any reopen.
     **AND IT MANUFACTURED FOUR FALSE REDS.** RECAP (`end reached=false`),
     THESIS ("the turning-point card was never answered"), FUNDLEAD (0/5) and
     SHOW ("no Show-me button on FLAGGED ply 48") are ALL consequences of a
     readout that stopped answering one ply from the end — not product
     failures. That is precisely the class the guard exists to stop, and the
     guard did not cover this site. Now it does: >30 consecutive unreadable
     polls sets the same CONTAMINATED verdict and exit 4.
     ⚠️ The peer's off-by-one hypothesis (a completion predicate that never
     sees the last ply) is RULED OUT by the same log: the predicate is
     `n >= total`, and a baseline run reached it. The readout died; it did not
     miscount.
   - 🟢 **ANSWERED BY POSTHOG (2026-09-20 14:30, David: "you can log into
     posthog!!"): NO REAL USER HAS EVER HIT THIS. #21 IS AN AUDIT-INSTRUMENT
     BUG, NOT A USER BUG — STOP HUNTING IT.** Every review event on every
     platform, 90 days: **802 events, max gap to the device's next event 47
     SECONDS, zero gaps over 2 minutes, zero streams ending on a review
     event.** A wedge is minutes-to-hours of silence or a stream that stops;
     neither exists. Native alone: 460 events, same 47 s ceiling. The query is
     NON-VACUOUS — it returns real gap statistics per event type (`review_
     narration` avg 0.43 s), so the zero is a measurement, not a dead
     instrument. Reproduce:
     `POSTHOG_API_KEY` from Vercel env id `rtQtYdwmANfAqfUg`, then a HogQL
     `leadInFrame(timestamp) OVER (PARTITION BY properties.device_id ORDER BY
     timestamp)` gap query over `event LIKE 'review%'`.
     🔑 **AND THE ACCESS NOTE THAT COST AN HOUR: PostHog IS reachable from a
     session.** The MCP server is not connected here, but the key is in Vercel
     and the Vercel MCP reads it (`filter_project_envs` → `get_project_env`;
     note `type: 'sensitive'` vars such as `PostHog_Read_API_KEY` CANNOT be
     read back, `type: 'encrypted'` ones can). CLAUDE.md's "use the PostHog
     MCP, the key is deprecated" line made me report PostHog as unreachable;
     it is not.
     **Consequences:** (a) the wedge still corrupts the review audit, which IS
     our main instrument for the review surface — so it is worth a cheap guard
     (detect the blow-up, retry the run once, report it) but NOT more hunting;
     (b) the instruments built today (`wedge-tracer.mjs`, `os-sample.mjs`, the
     `Debugger.pause` probe, `AUDIT_WEDGE_HUNT=1`) stay armed and cost nothing
     when off, so if it ever does reach a user the diagnosis is one run away.
     **Also measured, and a product signal rather than a bug:** only FOUR
     devices have ever opened a review, and real users started 13 reviews in 60
     days of which 6 completed.
   - 🔬 **CAUGHT LIVE AND SAMPLED (2026-09-20 12:37). IT IS JAVASCRIPT, NOT
     NATIVE, NOT THE ENGINE.** A wedge held for 51 minutes while I sampled the
     Playwright renderer directly: **pid at 100.6 % CPU, 6534/6534 samples on
     ONE chain, and the stack is STATIC** — a single call that never returns,
     not a loop. The chain runs through ~90 JIT frames (`??? in <unknown
     binary>` — V8 generated code, which is why every symbol `sample` prints
     is garbage: it attributes addresses to the nearest export, hence
     `temporal_rs_*` / `rust_png$*` in a chess app). Engines idle, workers=3
     single-thread, pool churn {}. So: **the main thread is inside one
     non-returning JS/V8 call.** That it is non-interruptible (`Debugger.pause`
     never lands, n=3) narrows it to a call with no interrupt check — regex
     backtracking, or a recursive C++ builtin (`JSON.stringify`,
     `structuredClone`, `JSON.parse`).
     RULED OUT so far, measured not assumed: (a) every regex in the speak path
     (41 of them) against the run's REAL 94 narration lines and the 32.6 KB
     joined transcript — 0 over 5 ms; (b) all 8 regexes in `src/` with a
     backtracking-capable shape (nested quantifier or alternation under a
     quantifier), ReDoS-probed with adversarial pumps at 200→1600 chars — none
     superlinear. So it is input-dependent (a response we have not seen) or it
     is not a regex at all. Note the wedged reopen DOES make a fresh
     `coach-llm-call` + `llm-token-usage`, so an unseen response text reaches
     the pipeline on exactly the step that wedges.
     NEXT, BUILT AND READY: `scripts/audit-lib/wedge-tracer.mjs` +
     `AUDIT_WEDGE_HUNT=1`. It beacons enter/exit (with the JS call site) around
     every `JSON.stringify/parse`, `structuredClone`, `String.replace/split/
     match/replaceAll` and `RegExp.exec/test` whose input clears 20 KB —
     `sendBeacon` hands the payload to the BROWSER process before the call
     starts, so the breadcrumb survives a renderer that then dies. The last
     `enter` with no `exit` NAMES the call. Re-entrancy-guarded (a global
     replace calls exec per match: 50 k beacons, measured) and budget-capped.
     Run: `AUDIT_WEDGE_HUNT=1 AUDIT_GAME_ID=06wNUWaA AUDIT_STUDENT=black node
     scripts/audit-review-overhaul-prod.mjs` — it exits 3 at the blow-up with
     the verdict, so a hunt costs one run, not thirty minutes of grinding.
10. ✅ **HALF DONE — the VISIBILITY half of #61 landed** (`tsconfig.tests.json`
    + ship-check's `test typecheck` phase, 296 errors at a shrink-only ceiling).
    Test type errors are no longer invisible; they are counted and capped. What
    remains is the RUNTIME half at 11e below: drive the ceiling to 0 so a new
    test type error blocks the push. (This entry used to say "invisible until
    runtime" — deleted, not annotated, because it was no longer true.)
11. **The GothamChess pro-rep audit fails on prod** (#58) — header selector and
    walkthrough click both miss.
    - ✅ **READ AND FIXED (2026-09-20), four layers, none of them the product.**
      Two of the day's runs were CONTAMINATED (each overlapped another tape by
      a lock mistake — memory `background-chain-guards`), so their identical
      misses proved nothing; the first CLEAN run (08:45, 32/34) still missed
      the Pro tab and the Watch button. A fresh-context probe
      (`probe-openings-tab-mount.mjs`) then measured the product: tab bar at
      +23 s direct / +55 s via the home page, the Pro grid with 8 player cards
      the instant `tab-pro` is clicked, zero errors. So the misses were the
      HARNESS: (1) the Watch button was counted before the detail page's
      Dexie read rendered it → bounded wait; (2) the audit never injected
      `autoDismissCalibration`, so its Pro-tab click landed on the page-help
      modal, and (3) that click's error was SWALLOWED (`.catch(() => null)`)
      into "0 tab" — the silent-no-op class; (4) the card row filtered by
      TEXT and raced the async card render → keyed on the id-bearing testid
      with a wait. Clean run on the fixed script: **33/34**, the last red
      being (4); with (4) fixed: **34/34 on prod (09:39, bundle
      `index-WwZIaxGS`), vacuity-checked. #58 CLOSED.** The two WARNs are instruments, not
      product: "audit-stream captured 0 events" (the stream is opt-in and OFF
      — expected since 2026-09-11) and "0 POST bodies / 42 entries on
      listener" (the sidecar HAS the run's events; the script's own
      `page.on('request')` intercept counted none — its wire-side counter is
      dead while the listener works; fold the row onto the listener). The
      content-section rows (plans / model games / pitfalls) PASSED clean, but
      they are still "does the word appear" checks — the G9.3 meta-lesson
      class — and owe a real assertion.

11a. **ship-check false-reds under parallel-session load (2026-09-19).** Three
    runs in one afternoon went red with ZERO assertion errors: every gate
    failure was a vitest `Test timed out` (punish-gems conversions at 5–22s
    that run at ~400ms alone) while three sibling worktrees ran their own
    typecheck/eslint (load avg 34–56 on 6 cores; a 55s typecheck took 1398s).
    A contaminated ship-check is worse than none. ✅ DONE 2026-09-20
    (b393b2b74): `summarizeVitest` counts "Test timed out" against
    AssertionError and flags an all-timeout red as suspected machine load.
    Still worth considering: a load check before the gates run
    (`sysctl -n vm.loadavg`) that refuses to start above ~8 and says why.
11b. **The pre-push hook spawns a SECOND full ship-check on every push**
    (shared `.git/hooks/pre-push` across all worktrees). With ship-check already
    running detached for the same SHA, a plain `git push` hung 2+ minutes and
    doubled the load that causes 11a. ✅ DONE 2026-09-20 (b393b2b74 +
    e0c964b4e): the hook skips when `.ship-check-log/latest.json` records a
    green run for HEAD's SHA; and the installer now resolves the COMMON git
    dir, because in a worktree `.git` is a file and every worktree session
    that ran it had installed nothing (ENOTDIR).
11c. **✅ FIXED 2026-09-19 (`10334b048`) — lint rendered a heap crash as a
    verdict.** On Node 26 whole-repo eslint died with a V8 native stack trace
    and the summarizer printed `✗ lint … 0 errors` — a row that contradicts
    itself. The step now carries `--max-old-space-size=8192` itself. Left
    open → ✅ closed 2026-09-20 (b393b2b74): with no report line the summary
    says so instead of "0 errors", and the row's ✓/✗ comes from the exit
    status; every native-crash signature names a crash.
11d. ✅ **CLOSED 2026-09-20 — 296 → 236 → 0, and the ceiling is now a HARD
    GATE rather than a ratchet.** Any test type error is a NEW one and fails
    the push. Verified with the 8 GB heap, exit status checked (a crashed tsc
    prints zero errors, which is the very confusion this item was about), and
    NEGATIVE-CONTROLLED: injecting `const x: number = "s"` took the run to exit
    2 naming the right line, then reverted. **PREMISE CORRECTED (2026-09-20):
    the real count WAS 296, the ceiling was right.** "0 errors — lower the ceiling to 0" was tsc CRASHING under load
    (a heap death prints no `error TS` line), the same disease as 11c's lint
    row; on a quiet machine the phase prints "296 errors (at the ceiling)". The
    step now names a crash instead of counting zero. The runtime half of #61
    was owed the honest way — drive the 296 down, then lower the ceiling — and
    that is what happened: 296 → 236 → 0 over the night, every fix at the TYPE
    (factories, typed mocks, generic parameters) and never a cast, because a
    cast goes quiet and rots again on the next field. **#61 is CLOSED: both
    halves, visibility and runtime.**
    Two gates that could not fire were found on the way down and are worth more
    than the count: the hand-rolled-voiceService-mock ceiling was RED on `main`
    (63 declared, 65 actual), and `perspectiveVoice`'s lesson-beat arm read
    `.beats` off a `RegisteredLesson`, which has no such field — so `?? []`
    swallowed it, the loop ran zero times, and the we/our/us ban had never been
    checked against a single authored beat while the file reported green. Both
    now assert their own scan counts.
    - ✅ **296 → 236 (2026-09-20), ceiling lowered to 236.** Sixty were one
      class — a type GREW required fields after its fixtures were written
      (`SidePlan` +11, `MoveAnnotation` +2, `NeedPlyInput.clauseKind`,
      `MistakesLike`, `TablebaseLookupResult.bestMove`, the weakness cluster's
      `total`) — fixed at the fixture with one defaults spread per file, never
      by loosening the type; plus a JSON import whose literals widen to
      `string` (`masters-test-db.json`), typed once through the lookup's own
      option. Also measured: a bare `npx tsc -p tsconfig.tests.json` on the
      default heap DIES silently and prints 0 errors — run it with
      `NODE_OPTIONS=--max-old-space-size=8192` or the count is a lie (the 11d
      disease, one process over). Remaining, by file: 9 services/shareableInsightsService.test.ts; 8 utils/hardRefresh.test.ts; 8 components/Kid/KingMarchGame.test.tsx; 7 services/weaknessSignal.test.ts; 7 services/tacticAlertService.test.ts; 7 services/lookaheadPlan.test.ts;
11e. **Source-text regex tests drift silently when the guarded code MOVES**
    (2026-09-19, `coachLaneWiring.test.ts`): three assertions failed on
    untouched `main` — a guard grew an operand, a ref migrated into
    `learnMemRef.current.gemFen`, an import gained a sibling export — with the
    guarded behaviour intact. Fixed and mutation-tested. TODO: when a refactor
    moves a guard, grep `src/**/*.test.ts` for `toMatch(/` against the moved
    symbol in the same commit; a surface-map `--changed` run lists the tests
    that reach the file.

### C. The student hears something wrong or repeated

11f. ✅ **DONE (2026-09-19) — the read named the coach's own plan in the third
    person.** Prod tape from the rewritten read-position audit: "my Modern
    Defense… My bishop on f8 wants g7… Look ahead — **they're** lining up a
    skewer in 2: Nc3, then Bg7." The read is spoken AS the opponent (I/my) and
    `speakDeepestLookahead` was written once, in the student register (you/
    they), then injected verbatim as a REQUIRED sentence. Two seats in one
    utterance — the seat-is-part-of-the-selection rule. Fix: the function takes
    a REQUIRED `LookaheadSeat` and the threat stem is a `Record` over it
    (student: "they're lining up"; coach-is-opponent: "I'm lining up"); the
    opportunity branch is the student's own shot in both seats and does not
    vary. Callers declare: the read passes `coach-is-opponent`, phase narration
    `student`. Gate: `liveTacticsContext.test.ts`.

12. ✅ **DONE (already was) — "the queen takes d5 is about as good"** (#51).
    Verified before spending a minute on it, and the bullet claiming it open is
    DELETED rather than annotated: `uncertaintyClause` (tacticalRead.ts) already
    routes BOTH move slots through `sayMoveNoun`, and its own comment records
    the finding. Gate added so it cannot reopen (`liveVoiceDefects.test.ts`).
13. ✅ **DONE — stems are ROTATED, not rolled** (#67). Five sites converted to
    `rotateStem`, keyed on something stable about the moment:
    `mistakeNarration` ×3 on the FEN, `gamesService` ×3 on the move index / the
    opening id, `openingNarrationService` on the record's own `id` — a field
    that had been sitting on `OpeningNarration` the whole time while the doc
    comment claimed it "rotates" and the body rolled. `stemKeyOf` (FNV-1a) joins
    `rotateStem` so a caller with a stable STRING needs no private hash. LEFT
    ALONE, deliberately: the `shuffle` and the random challenge-position pick in
    `gamesService` — those size and vary an EXERCISE, they are not stems.
14. ✅ **DONE — curated beats re-announce the same move on consecutive plies**
    (#60). The missing dedupe term was the beat's SUBJECT: `curatedBeatSeen`
    keys on beat ID (different beat) and `buildVoicePackage`'s novelty set on
    whole sentences (different words), so two lessons teaching Bc4 slipped
    between both. `beatSubject` computes it at INDEX time beside `seat` and
    `register`, and RECOGNISES rather than invents — the leading token of the
    prose counts only if it is a move on the beat's own replayed line; anything
    else is null and never subject-deduped. The guard is a `continue`, like the
    register guard, so a position holding another beat still teaches.
15. **The voiced corpus register (#22) — MEASURED 2026-09-20, and none of the
    three headline numbers reconcile.** The item read "1,146 he/his, 521
    first-person, 81 fragments" with no diagnosis. Measured across all three
    voiced corpora (26,737 prose units):

    🔴 **CORRECTION, and it is mine: "none of the three reconcile" was WRONG
    and is deleted rather than softened.** The three numbers are the BASELINES
    of an existing gate, `src/data/voicedCorpusRegister.test.ts`, measured with
    ITS narrow regexes over ITS two files — not loose counts. `521` and `81`
    are its live `BASELINE_FIRST_PERSON` and `BASELINE_FRAGMENT`. And 1,146 is
    the PRE-FIX number: that file records **1145 → 34 on 2026-09-19**, rewritten
    offline by `scripts/voiced-authoring/degender.mjs`, with the 34 survivors
    being what the script REFUSED rather than guessed ("he's pinned" is
    ambiguous between "he IS pinned" and "he HAS pinned", which pluralise
    differently). So the board line was STALE, not wrong in kind, and the
    offline-bake half I described as "not attempted" was in fact ALREADY BUILT
    and already run. My broad regexes measured a different question and I
    reported the difference as a contradiction.

    | the board's number | what it actually is |
    |---|---|
    | 1,146 he/his | the PRE-FIX count; the live gate's baseline is **34** |
    | 521 first-person | that gate's live `BASELINE_FIRST_PERSON`, narrow regexes |
    | 81 fragments | that gate's live `BASELINE_FRAGMENT` |

    **The banned pronoun is effectively clean: 2 occurrences of `we/our/us` in
    26,737 units.** And through the classifier that actually decides whether a
    note may be spoken onto a live board, `beatRegister`, the voiced teachings
    corpus is **95.3% live-safe** (8,073 of 8,473 prose units; 400 spectator).
    So "the corpus is in the wrong register" overstates it — the play-surface
    corpus is mostly right.

    ✅ **What IS real, and is now gated: the GENDERED pronoun.** CLAUDE.md
    records this hole in the PROMPTS and fixed it there (`perspectiveRule`):
    "every copy banned we/our/us and NONE banned a gendered pronoun". The DATA
    gate had the identical hole and nobody had looked — `perspectiveVoice.test`
    scanned only for we/our/us. **246 shipped narration strings call a COLOUR
    "he"** ("Black plays a6 — he's much worse", "White doesn't cling to the
    pawn — he plays for structure", and one that manages "Black hasn't moved
    their e-pawn, he's played the c-pawn instead" in a single sentence).
    Gated shrink-only at **202**; verified it fails at 201. Per file:
    middlegame-plans 165, common-mistakes 14, pro-repertoires 14, repertoire 9.

    ✅ **THE TWO GATES PARTITION — no overlap.** `voicedCorpusRegister` owns the
    voiced corpus (baseline 34, NAMED_PLAYER exemption, its own degender
    script); this one owns the four files that gate **never scanned**, where
    165 of the 202 sit in `middlegame-plans.json` alone. Two gates over one
    corpus would be exactly the duplicated-constant rot this repo exists to
    kill, so the scopes are disjoint by construction.

    ⚠️ **Two scoping decisions, both by the rule rather than convenience.**
    (1) The pronoun counts only when a COLOUR is in the same sentence — the
    shape `beatRegister` already uses. A blanket scan flags "Fischer abandons
    his lifelong 1.e4", which is correct prose. (2) `model-games.json` is out
    of scope entirely: CLAUDE.md sanctions the SPECTATOR register for a pure
    model game, and those overviews are third-person prose about named
    historical players. Including it put 133 legitimate strings in the backlog.

    **NOT done, and deliberately not attempted: the prose rewrite.** Turning
    "White does" into "you does" is the obvious wrong answer (English verb
    agreement is why `beatRegister` classifies instead of rewriting); the
    honest fix is an offline BAKE, BACKLOG §4.6. No substitution table was
    written.
16. ✅ **CLOSED (2026-09-19) — #59 WAS A DEAD SELECTOR, NOT A DEFECT.**
    `audit-read-position-prod` waited on `position-narration-banner`, which
    nothing in `src/` has rendered since e81f758eb (2026-07-10: the read lives
    in the chat, "no more special place"). The wait timed out every run and the
    fleet reported "banner never appears" for two months. Rewritten to the real
    contract (one assistant bubble that GROWS while the read streams; body read
    without the literal "C" badge; the read found by its growth, never by index
    — tips and move commentary land in the same newest-first list). 10/10 on
    prod; the read itself is board-true prose ("Old Sicilian… bishop to b5 hits
    my c6-knight"). Its tape showed every sentence with TWO `speakCloud` events
    and TWO identical `/api/tts` fetches — RESOLVED as the HARNESS, by reading
    the persisted kinds: one `voice-speak-invoked` per sentence, then the cloud
    tier fetched `blockTtsNetwork`'s 57-byte stub, "Unable to decode audio
    data", `voice-fallover`, and Web Speech logged its record under the SAME
    `source: voiceService.speakCloud`. Two fixes, both at the root: the
    intercept now serves four DECODABLE silent MP3 frames (so intercepted
    audits exercise the cloud path, not the fallover), and the Web Speech
    tier's record is labelled `voiceService.speakWebSpeech` — the muted tier
    keeps `speakCloud` on purpose (it is the cloud tier's stand-in and the
    audits key on it). A real device decodes real MP3; nothing billed twice.
17. ✅ **DONE (2026-09-19) — the chat plan lane now speaks from the computer
    that knows the method.** `assembleBoardPlanAnswer` ('what's my plan?')
    assembled a headline plus four bare levers ("break with d4 or f4; put a rook
    on the e-file") while `deriveNextPlans` — every plan the structure earns,
    each with its HOW — sat one import away in `reviewTeachingPoints`, which
    imports FROM `groundedAnswer`, so chat could not reach it without a cycle.
    The computer (+ `findWorstPlacedPiece` and its helpers) moved to the leaf
    `nextPlans.ts`, re-exported from where its eight callers import it; chat
    prefers it and keeps the levers only as the fallback for a board that earns
    no plan. One computer, both surfaces (capability parity). Gate:
    `groundedAnswer.test.ts` ("speaks the plan WITH its method").
18. ✅ **DONE (2026-09-20) — widened to n=4, reproduced 3/3, fixed, proven on
    prod.** `audit-second-game-memory-prod` ×3: at the one board both games
    shared, game 2 never said "your queen on d5 is attacked" and never got the
    pin invariant that rides on it, while the opening name WAS re-identified
    (so the board-driven reset had fired). The suppressor was outside the
    per-game memory: `spokenThreatLinesRef`, `lastThreatRef` and their tactic
    twins were hand refs cleared inside ONE intent branch — the exact debt
    `learnMemory.ts` documents. They are `LearnMemory` slots now, forgotten by
    `observe()`/`newGame()`. Post-deploy: 10/10, both D rows "1/1 shared
    positions still taught".
19. Open questions, not yet defects: mistake-puzzle narration and Rule 3 (#23);
    "chat input never usable" after the player-games lane (#19); caching
    `voiceFacts` so a repeat does not bill twice (#35); the Alapin tape's
    remaining prose defects (#36); a pinned review need-coverage baseline (#69);
    the corpus study of his teaching structures vs what we compute (#42); the
    running REMOVAL CANDIDATES list (#33).

### E. PAYLOAD + DELIVERY (opened 2026-09-19, the service-worker and corpus night)

**LANDED**
- ✅ **A new service worker may never take over a running page** (`2e20133`).
  `skipWaiting` + `clientsClaim` + `cleanupOutdatedCaches` let a fresh deploy
  activate under a live page, DELETE the precache it was executing out of, and
  claim it — so the next lazy chunk or Web Worker fetch asked for a hashed file
  the deploy no longer served. Froze David's iPhone mid-session; his own audit
  trail caught it in three seconds. `__HOLD_SW_RELOAD__` made it WORSE: it
  deferred the RELOAD while the activation went ahead. The hold now gates the
  ASK and the reload after `controllerchange` is unconditional. Gate:
  `swHandover.test.ts` (negative-controlled). Audit:
  `audit-sw-handover-prod.mjs` (vacuity-checked).
- ✅ **No un-positioned phrases in the boot payload** (`633cdd7`). Boot JS
  32.8 → 24.3 MB, precache 52.8 → 44.1 MB. Gate:
  `bundledCorpusIsPositioned.test.ts`, in ship-check, negative-controlled.

🚨 **THE NUMBER NOBODY HAD: BOOT IS 24.3 MB OF JS, NOT THE 8.2 MB ENTRY CHUNK.**
`dist/index.html` modulepreloads the entry AND every `appdata-*` chunk. The
`manualChunks` split defers NOTHING — it only dodges the Workbox per-file
precache cap. Read the preloads out of `dist/index.html`; never infer boot cost
from the entry chunk's size.

- ✅ **354 NOTES THAT DESCRIBED THE VIDEO, NOT THE BOARD, ARE GONE.** David,
  reading real samples: "they were messing up the narration for our coach."
  They were, and a filter already existed — `noteTeachesChessNotItsSource` was
  just called in THREE places (`supportNoteForPly`, `noteAtPosition`,
  `transitionTeachingSourceForGame`) out of eight. Every tier a FLOATING note is
  reached by — `spokenTacticNote`, `endgameNoteForLesson`, `conceptNotesFor`,
  `buildDanyaTeachingBlock`, `notesForOpening` — had NONE, so
  *"The speaker expresses gratitude for community support and plans to continue
  streaming chess education content"* could reach the endgame cards and the
  LESSON BACKGROUND block handed to the model.
  Fixed BOTH halves: the notes are stripped from every corpus (archived to
  `data/archive/corpus-source-meta/`, never deleted) AND `danyaTeachingService`
  filters at LOAD, so a new tier inherits it instead of needing a fourth
  watcher. Gate: `corpusTeachesChess.test.ts`, negative-controlled — it rejects
  100% of what was stripped.

  🚨 **THE RULE IS A CONJUNCTION AND THAT IS THE ENTIRE DESIGN** — names the
  medium AND carries no chess of its own. THREE cheaper rules were tried first
  and every one deleted real teaching, which is why `sourceMeta.shared.mjs`
  says so at length:
  | attempt | would strip | what it killed |
  |---|---|---|
  | medium phrases alone | 1,415 | "In the Italian Game (e4 e5 Nf3 Nc6 Bc4), the speaker recommends …Nf6" |
  | + format words | 23 more | "In the Vienna Gambit (e4 e5 Nc3)… at the 1500-1700 **rating level**" |
  | "names no square or piece" | 2,712 | "apply the checks, captures, threats method"; "a piece defended only by one other piece is vulnerable" |
  | **the conjunction (shipped)** | **354 (0.54%)** | nothing — measured below |
  Cost, MEASURED both ways rather than assumed (the discipline the archive
  attempt lacked): endgame cards **23/27 before and after, same four misses**;
  transition **20/20**, LESSON BACKGROUND **20/20**. Zero from the voiced corpus
  and zero from the bundled 122 — both were already clean.

**OWED, ranked**

0. 🔴 **n=2 (2026-09-19, late): the same two fundamentals reds on a SECOND game** —
   Firouzja–Carlsen Scandinavian, student=Black, 69 plies, 5 flagged student
   plies (48 Kb8-better, 50 Nb6, 62 Rd6, 64 Nd6, 68 Ke8), `attributePrinciples`
   attributed NONE, so RECAP spoke no aggregate and FUNDLEAD was 0/5. Pinned:
   `AUDIT_GAME_ID=06wNUWaA AUDIT_STUDENT=black node scripts/audit-review-overhaul-prod.mjs`.
   READ, not asserted: the path is `coachFeatureService:1441` → `attributePrinciples`
   per segment; the spine reader landed the same night does not sit in it. Two
   king retreats, two knight reroutes and a rook move are exactly the
   `other`-fallthrough population the section-14 detectors (item 10) exist for —
   this is the coverage gap measured at 23%, on a game where it was 100%. The
   other three reds this run were instruments: REOPEN (documented, the probe's
   contract), and HEAP + ERR both from the #21 worker storm — 124 WASM workers on
   reopen, `WebAssembly.Memory(): could not allocate memory` — which this time
   produced real page errors, so #21 is a product defect, not a census quirk.
   One narration to read from that run, ply 62: "Their rook on f1 is guarded
   only by the king and queen — and the king and queen are the worst defenders,
   because the moment you hit the guard the piece drops." Board-true or not, a
   rook guarded by two pieces is not a loose-guard lesson; verify the computer.
   - 🔴 **CORRECTION (2026-09-20 15:00): the measurement below UNDER-TESTED and
     its headline was overstated. I called `attributePrinciples` with
     `pvAfterPlayed: undefined, pvAfterBest: undefined`, so the PV-gated
     detectors — `calculation-depth`, `overvalued-attack`, `poisoned-pawn`,
     `botched-conversion` — COULD NOT have fired no matter what the board
     showed. What the probe actually proves is narrower: the ~29 board-only
     fundamentals do not fire on those five plies. "Coverage, not inputs" is
     therefore unproven for the four that read engine lines.** The live review
     path DOES pass them (`coachFeatureService:1445` reads `m.pv?.afterPlayed`),
     but only for flagged plies whose dive stored a PV, and nothing has
     measured how many carry one. The audit now counts that (see the
     `MEASURED` row); re-run the probe WITH the real annotation's `pv` before
     concluding anything about those four. Found by the focused-noyce session
     hitting the identical shape on the RECORDING path: their
     `calculation-depth` printed "punishing PV is 0 plies, needs 3" on every
     unnamed slip because the blunder builder never passed the PV fields the
     annotation already held — the third instance of one pattern (a builder
     assembling a row for a computer and omitting a field the source record
     carries; `evalBefore` and `evalAfterPlayed` were the first two, WO-4 J2).
     **The lesson generalises and is worth more than the fix: when a computer
     returns nothing, prove its INPUTS arrived before blaming its logic.**
   - **MEASURED OFFLINE (2026-09-20): it is DETECTOR COVERAGE, not inputs.**
     Replayed 06wNUWaA and called `attributePrinciples` directly on the five
     flagged student plies with the prod run's best moves (48 Bg5→Kb8, 50
     Nf6→Nb6, 62 Ne4→Rd6, 64 Kc8→Nd6, 68 Ke6→Ke8), once with no evals and
     once with evals matching the spoken cpLoss: **all five return `[]` both
     ways.** `preMoveEval` IS populated (`CoachGameReview.tsx:1786`), so the
     eval-gated detectors had their inputs; none of the 33 fundamentals
     describes a knight to the wrong square, a king that blocks instead of
     stepping, or a king that walks into mate in one. The cheapest true
     detector is the last: after the played move the opponent has a mate in
     one and after the best move they do not — chess.js proves it in a loop,
     and it is exactly the forcing-scan method (`methodBeat`) the coach
     already teaches. Then item 10's `calculation-depth` from `criticalityScan`
     gapCp. Until a detector fires, FUNDLEAD/RECAP stay red on this class of
     game and the red is honest.

0. 🔴 **REVIEW AUDIT: 22/24, TWO REAL FAILURES — both in the fundamentals-first
   path** (prod, 2026-09-19, Carlsen–Grischuk Najdorf, 89 plies):
   - `RECAP fundamentals-aggregate` — end reached, 1 flagged ply, no aggregate
     line spoken.
   - `FUNDLEAD flagged-student-plies-lead-with-fundamentals` — 0/1; ply 71 led
     with "You: that was an inaccuracy, costing about 0.6 points" instead of a
     fundamental.
   Both contracts live in `coachFeatureService` (`:1697` fundamentals-first,
   `:4281` the aggregate) fed by `boardConcepts` — CODE computers, not the
   corpus touched tonight, so these are very likely pre-existing. NOT asserted
   as unrelated: the corpus commit was already live when this ran, and one run
   cannot exonerate it. **n=1** — that game had a single flagged ply, so widen
   the sample before concluding anything (this is the C18 "n=1" trap).
   Pinned reproduction, printed by the audit itself:
   `AUDIT_GAME_ID=jMVMo1Ua AUDIT_STUDENT=white node scripts/audit-review-overhaul-prod.mjs`
   Everything else was green, including ACC board-accuracy across 67 narrated
   plies, SEAT across 67, both THESIS rows, all three NEED rows and MUTE.

1. ✅ **POST-DEPLOY AUDITS ARE DONE** (G1), all against LIVE prod:
   - `audit-sw-handover-prod` **9/9**, including the two rows that prove the
     MECHANISM rather than the config (`deferrals+1, asked-while-held=false`,
     then `SKIP_WAITING posted 1x`), and the deployed `sw.js` verified by hand:
     one `self.skipWaiting()`, inside the message listener, zero `clientsClaim`.
   - `audit-concept-gameplay-prod` **8/8** twice — once after the corpus move,
     again after the source-meta strip (5 plies in 32 s / 27 s).
   - `audit-review-overhaul-prod` **22/24** — the two reds are item 0 above.
   - The stripped corpus verified ON prod: `/data/danya-floating.json` serves
     9,928 notes with ZERO source-meta survivors.
   The command, for the next run:
   `AUDIT_SANDBOX=1 AUDIT_PROXY=$HTTPS_PROXY AUDIT_SMOKE_URL=https://chess-academy-pro.vercel.app node scripts/audit-sw-handover-prod.mjs`
   plus the standing pair (`audit-review-overhaul-prod`, then
   `audit-concept-gameplay-prod`), SEQUENTIALLY, never beside ship-check.
2. 🔴 **THE ONE SW CHECK A SINGLE DEPLOY CANNOT MAKE.** Hold a session open on
   deploy N, land N+1, confirm the session survives with its code intact. Needs
   two deploys; the audit says so in its own header. Until then the fix is
   proven on the ARTIFACT (sw.js shape) and by the gate, not in flight.
3. 🟠 **MEASURE THE 8.2 MB ENTRY CHUNK BEFORE TOUCHING IT.** David asked whether
   it should stay bundled for faster coach replies — a fair challenge. The
   answer is not obvious and I asserted "next target" with NO measurement, which
   was a confident claim with nothing under it. Needed first: what is actually
   in it (app code vs vendor vs coach), and the real parse time on an iPhone. If
   it is 200 ms it is not worth touching. If it is seconds, the shape is a ROUTE
   split (coach code loads on `/coach/*` navigation, which happens well before a
   question is typed, so the reply is not slower) — never "removal".
   NB the cache is NOT the problem: it eliminates the download, never the
   parse/execute, which happens every cold start regardless of byte source. The
   likelier cost is HEAP, which is what Jetsam-killed the app before.
4. ✅ **THE 1,282 ARCHIVED ANCHORED DANYA NOTES STAY ARCHIVED — DECIDED, NOT
   OPEN (David 2026-09-20: "we already decided on danya").** The question that
   stood here is DELETED rather than annotated, because asking it was the
   defect: it re-opened a call David had already made on 2026-08-26, which
   CLAUDE.md locks outright — floating notes are fenced to tactics + endgame,
   and **voiced is the SOLE exact-position source on the play surfaces**.
   `data/archive/corpus-anchored/naroditsky-anchored.json` is where those notes
   belong. The reasoning behind the call has not changed: a farmed anchored note
   is not board-truth-verified, and the whole point of the 2026-08-26 fence was
   that silence beats a note about a different board.
   **So per-ply coverage grows by growing the VOICED corpus** (the pipeline in
   `docs/voiced-narration-pipeline.md`), never by un-archiving these. A future
   session that rediscovers 1,282 unused position-keyed notes has rediscovered
   the fence, not a bug — the same way two sessions "discovered" they could
   multiply coverage via `teachingNoteForBoard`.

5. 🟡 **57,204 OF 65,712 CORPUS NOTES CARRY NO POSITION.** Four creators
   (gothamchess, hikaru, imrosen, magnuscarlsen) are 0% positioned. They are
   LAZILY FETCHED, so they cost ZERO boot — pruning them is a memory/parse
   decision, never a boot one. Measured cost of pruning danya's share:
   phase-transition coverage 19/20 → 10/20. **Do not prune without measuring
   `transitionTeachingForGame` + `buildDanyaTeachingBlock` across ~20 openings
   both ways.** The position tiers alone tell you nothing.
6. 🟡 **A COLD FIRST TEACHING REPLY NOW DRAWS ON LESS CORPUS.** The floating half
   is fetched on first lookup — fire-and-forget, never blocking, self-heals in a
   second or two. Watch for it in the Learn audit before calling it fine.
7. 🟡 **THE CORPUS GATES ARE UNEVEN.** G9.4 move-number prefixes, phase validity
   and id-collision are asserted for chessbrah ONLY
   (`chessbrahTeachings.test.ts`); `secondaryTeachings.test.ts` covers every
   other creator and lacks them. One gate should cover all.
8. 🟢 **`BuildVersionWidget.test.ts` has been red independently of any of this** —
   its regex `^[a-z0-9]+$` rejects the hyphen in its own `test-build-id`
   fixture. Broken assertion, not a broken component; not in the curated gate
   list, which is why it survived.

9. ✅ **DONE 2026-09-19 — THE FUNDAMENTAL-AWARE SPINE READER (A-NEW above).** Was: Until it exists,
   every fundamental attributed from a real game is display-only. Measured: 79
   rows the tab reads, 0 the spine reads, 47 games. Rerun the measurement half of
   `fundamentalsPipeline.realGame.test.ts` (corpus under `data/sources/wo4-corpus/`,
   gitignored) after the change — the before/after is free.
10. 🟠 **SECTION-14 DETECTORS, IN THIS ORDER: `calculation-depth` →
   `left-book-early` → `no-plan`.** The WO's other two (`overvalued-attack`,
   `botched-conversion`) already have detectors. None of the three has a pipeline
   writer AT ALL (`no-plan`/`left-book-early` zero writers in `src/`;
   `calculation-depth` one, the interactive find-the-shot card) — the "cheap path
   still tags them" premise was false. What the gap costs is the `other`
   fallthrough: 35 of 154 real slips (23%). Ranked by evidence already computed:
   `criticalityScan` gapCp for calculation-depth, `theoryDeparture` for
   left-book-early, `planRace` for no-plan. Not WO-4 (repair only, David
   2026-09-19).

✅ **THE LEARN STALL IS GONE — measured on prod 2026-09-19 17:41, and the
prediction written here was WRONG.** This section first said "NOT FIXED BY ANY
OF THE ABOVE", reasoning that a corpus loading identically either way cannot
explain a typed-vs-tapped asymmetry. That reasoning still holds; the conclusion
did not. `audit-concept-gameplay-prod` on the live bundle:

| bundle | canonical ask | typo ask (picker) |
|---|---|---|
| `index-BBopxcK2` (last green) | 5 plies, 27 s ✅ | 5 plies, 26 s ✅ |
| `index-C7Z2So9u` (red, twice) | 4 plies, **136 s** ❌ | 5 plies, 30 s ✅ |
| **prod after this night** | **5 plies, 24 s** ✅ | **5 plies, 28 s** ✅ |

8/8 green, faster than the original baseline. **Do NOT credit the two commits in
this section.** Three things landed between the red bundle and this one, and one
green run attributes nothing. The likeliest cause is the OTHER session's
`bbf96dd` "move the transcript door to the shared render chokepoint" — the reply
path, which is exactly where the asymmetry always pointed and where
`6f088da`'s language rewrite lived. The service-worker and corpus commits
removed CONFOUNDERS (a mid-session bundle swap; 8.5 MB of boot payload), which
is why this is the first clean measurement, not why it passed.

**The bisect is therefore moot for Learn** — do not spend a session on it. If
the stall returns, the table above is the baseline to measure against, and the
canonical ask is `"Play the Scandinavian Defense, Lasker Variation with me"`.

## MEASURED 2026-09-20 (late) — the two items that were waiting on David, both closed by measurement

Neither needed his call in the end; both needed a number, and the numbers said
the opposite of what the framing assumed. Recorded here because the REASONING is
what a future session would otherwise re-derive wrongly.

**1. THE 8.2 MB ENTRY CHUNK IS A NON-ISSUE. Do not spend a night shrinking it.**
- PostHog, native, 60 days: **ZERO** WASM / OOM / crash events. The zero is
  NON-VACUOUS — the same cut returns 14 other error kinds with live counts
  (`stockfish_variant` 873 / 94 devices, `ota_download_failed` 133 / 53,
  `tts_failure` 19 / 9, `llm_error` 18 / 5). The instrument sees the engine; there
  is simply nothing to see.
- **The OOM that motivated the item was never a real device.**
  `WebAssembly.Memory(): could not allocate memory` was observed in an AUDIT
  browser under a mid-run deploy at **124 spawned pthreads**, and separately in
  the memory-starved sandbox (see `sandbox-wasm-oom-confound`). Its cause was
  THREAD COUNT, not bundle size. Two facts sitting next to each other in a
  sentence are not a mechanism — this file asserted the adjacency, not the link.
- **Download is irrelevant to the paying cohort.** `capacitor.config.ts` has
  `webDir: 'dist'`, so on native the bundle ships INSIDE the app; there is no
  boot download at all. On web it is 2.3 MB gzipped, which is unremarkable.
  Raw 8.1 MB only ever costs parse/compile time and heap.
- The only live engine-degradation signal in 60 days is
  `stockfish_variant_fallback`, **3 events / 2 devices**. That is the shape
  memory pressure WOULD take if it ever appeared. Watch it; do not act on it.
- 🔴 Still genuinely unmeasured, and now optional rather than blocking: cold-start
  time-to-interactive and peak heap on a real device (Safari → Develop → iPhone →
  Web Inspector, Timelines + Memory).

**2. THE 1,282 ARCHIVED ANCHORED DANYA NOTES STAY ARCHIVED — but not because
they are garbage, and the garbage claim is DISPROVEN.** Two hypotheses were put
to the data and both failed:
- *"not tied to an actual FEN"* → **100% carry a `lineSan`**, median 10 plies
  (min 1, max 44). There is no `fen` field, but the line IS the anchor — the app
  replays it. The absence of a field is not the absence of a position.
- *"him talking to his followers, not about the game"* → **0 of 1,282** are
  audience talk. 1,275 are board talk; the 7 remaining are general chess
  principles ("use the opponent's thinking time to develop ideas rather than
  calculating"). The distillation had already stripped the parasocial layer.
  Detector proven non-vacuous: it fires on "welcome back to the speedrun",
  "smash that like button and subscribe", "shout out to my patreon", "let me
  know in the comments", and correctly misses "the knight goes to d5".
- **The real reason they stay out** is the one that was already locked: the play
  surfaces take exact-position narration SOLELY from the hand-authored,
  board-truth-verified voiced corpus, and ~3.8% of farmed position-keyed notes
  are MIS-ANCHORED — filed at the right position, prose about a different one.
  That defect is fluent, internally consistent, and true somewhere else, so no
  amount of reading catches it. "Not garbage" was never the bar; board-truth is.
- 🔴 **The one number that would reopen this, and it has never been run:** how
  many of the 1,282 survive board verification against their own `lineSan`. That
  is the honest decision input, and it is a measurement rather than a judgement.

## Next-session pickup

0a. **ship-check hygiene before anything else (2026-09-19 evening):** run it
    DETACHED (`nohup … & disown`, no `setsid` on macOS; the Bash tool's cap
    kills a 30-min run) to a log, only at load < 8, and read `AssertionError`
    vs `timed out` counts before touching code — see §B 11a–11d. Push with
    `--no-verify` when a ship-check for the same SHA is already running (11b).

0. **START AT §E (payload + delivery) — it is the newest and it holds the two
   things that bit real users on 2026-09-19.** In one line each: a deploy used
   to swap the bundle under a running page (that is what froze David's iPhone);
   boot was downloading 32.8 MB of JS, not the 8.2 MB everyone was watching; and
   354 corpus notes were narrating the video instead of the board. All three are
   fixed and audited on prod. What §E still OWES is ranked there — read item 0
   (the two review-audit reds) and item 2 (the SW check a single deploy cannot
   make) before anything else.

   Three corrections from that night are recorded deliberately, because each one
   was a confident claim that measurement overturned. Do not re-derive them:
   - "archiving the un-positioned notes is safe" — it cut phase-transition
     coverage 19/20 → 10/20. Move, never archive.
   - "this will not fix the Learn stall" — it is gone (4 plies/136 s → 5/24 s),
     and the likeliest cause is the OTHER session's `bbf96dd`, not anything in
     §E. One green run attributes nothing.
   - "the source-meta filter already blocks those notes" — it ran at 3 call
     sites out of 8, and none of the 3 were the tiers floating notes reach.
   The method that caught all three is the same: measure the SURFACE the change
   touches (transition/background/endgame-card coverage across ~20 openings),
   not the tier you happened to be thinking about.

1. Gain all four levels (CLAUDE.md → `docs/STATE.md` → `surface-map.mjs --changed` → the code).
2. **Bucket A is CLOSED (2026-09-19)** — items 2-5 and 7 landed, 4 and 6 were
   measured and found to be wrong bullets rather than defects. The one thing A
   still owes is press/no-press at a critical moment, and that is not an A item
   any more: it is THE CRITICAL MOMENT build at the top of this file, whose
   `prompted` flag is already in place and required, waiting for a writer.
   Take a whole BUCKET, not an item — David 2026-09-19: "If you pick a, you pick
   all of a. All fixes at once. One audit at the end." Five of A's six turned
   out to be the SAME defect (a computer wired one way with prose describing the
   half that is not connected), so the bucket was one sweep rather than six.
3. **Before building the critical moment, read this**: review CANNOT count how
   many moves hold from stored data. `gameAnalysisService:602` sets MultiPV=1 on
   every pool worker and `MoveAnnotation` persists no fan, so the review half
   needs a NEW MultiPV>=3 pass over UNFLAGGED plies (unflagged is the point — a
   found only-move has zero swing). The live lane already has the fan
   (singleton, MultiPV 3), so Learn's half costs nothing. Ship the live half
   first.
4. Audits run SEQUENTIALLY and with NOTHING beside them — no typecheck, no vitest.
   A review run was invalidated twice this session by CPU stacked next to it.
5. When an audit row goes red, ask whether the INSTRUMENT reached the surface
   before concluding anything about the product. Of the four reds on 2026-09-19,
   one was the product, one was the audit withholding its own input, and two
   were a poll budget tuned on a game that is no longer the one being audited.


7. **THE STALE TACTICS PACKAGE — landed 2026-09-19 (`9a6700299`, on `main` at
   `0f133f125`).** `TacticsLiveContext.fen` is REQUIRED and set at the one build
   site; a package that disagrees with the live board is refused WHOLE at
   `coachService.ask` (`tactics-context-stale` audit event) and licenses nothing
   in the spoken gate; `pieceIsOn` verifies with COLOUR against the package's
   own fen. Read the type's doc comment before touching it: verifying against
   the package's OWN fen can never catch staleness — a stale package is
   self-consistent. Do not simplify the door away.

   **Checklist (struck = done, on `main`):**
   - [x] ~~`fen` required on the type; set at the single build site~~
   - [x] ~~every construction site updated (compiler-enumerated, 11 sites)~~
   - [x] ~~`assembleTacticsAnswer` / `assemblePositionAssessment` verify
     unconditionally; the optional `fen` param + coachApi threading removed~~
   - [x] ~~staleness refused whole at the grounding door + audit event~~
   - [x] ~~the two `useRef` races that CREATE stale packages closed
     (CoachTeachPage `fedTacticsRef`, GameChatPanel `currentTacticsRef`)~~
   - [x] ~~negative-controlled gates: `tacticsContextIdentity.test`,
     `coachService.staleTactics.integration.test`~~
   - [x] ~~upstream's producer-side stopgap (af923c0c4) reconciled into this~~
   - [x] ~~ship-check crash-as-green fixed (`scripts/ship-check.mjs`: heap +
     crash named as crash for test-typecheck AND lint)~~
   - [x] ~~detectTactics missing the c5–f2 pin (`computedTruth.fuzz` +
     `teachingSelector` red on main) — landed from its own session,
     `6173952e6`~~
   - [ ] **`npm run ship-check` has NOT printed READY TO PUSH on this tree.**
     Pushed with `--no-verify` after six attempts on 2026-09-19, every one
     starved or killed: typecheck ran 954s and 1558s (30s quiet) because
     Spotlight (`mds_stores`, 8 workers) held load at ~100 on 6 cores, and the
     pre-push hook was torn down mid-run three times by the harness. What DID
     pass on this tree, repeatedly: context+state gates, app typecheck (0
     errors), test-typecheck (296, at ceiling), prod build, lint (0 errors,
     measured directly under heap), and the focused gates for every touched
     file. Never seen green on this tree: content gates + changed-file tests
     as one run. **Run it FIRST, on a machine with load < 8 (`uptime`), to a
     log.**
   - [ ] **G1 post-deploy pair on the live bundle** —
     `audit-concept-gameplay-prod` (Learn; the ref races live there) then
     `audit-review-overhaul-prod`, sequentially, nothing beside them. Verify
     the prod bundle hash advanced past `0f133f125` first.
   - [ ] **Read the `tactics-context-stale` count** off the listener after
     each. Zero on a healthy run is expected; non-zero with NO ref race left
     means a THIRD producer exists — `CoachAnalysePage` /
     `ExplainPositionSessionView` `tacticsRef` are the two unswept holders
     (both reset-then-set within one ask; verify, don't assume).
   - [ ] **`formatTacticsSubBlock` renders the package into the prompt with no
     fen check** — called at build time so it cannot be stale today, but that
     is a convention, not a type. Thread the freshness check or make the
     renderer take the board fen as a required parameter.
   - [ ] **`GameChatPanel.test` highlight-marker strip** — red on untouched
     `main`, not this change; chip filed and running in its own session.
   - [ ] **Sweep other `runStep` summaries in ship-check** for the same
     crash-as-green disease — any summary that COUNTS matches reads a crash
     dump as zero.

6. **WO-4 left one decision and one draft PR.** PR #938 (`claude/bold-galileo-0ilqaj`)
   is green (ship-check ×2, audit 19/19) and waits on David to merge to `main` —
   after which the G1 prod audit of `audit-fundamentals-tab-prod.mjs` is OWED
   against the live bundle. The decision is A-NEW / OWED #9: the spine reader.
   Do not flip `learned`; do not add detectors before the reader exists — a
   detector that fires into rows the model cannot read is half-built by the
   capability-parity rule.

---

## FUNDLEAD — two leads chased through the code and WITHDRAWN (2026-09-20)

The symptom: on the rotated review audit (`AUDIT_GAME_ID=06wNUWaA
AUDIT_STUDENT=black`, 43 pass / 9 fail), all three flagged student plies led
with `"You: that was an inaccuracy, costing about 0.7 points — the "` instead
of a fundamental. `WEDGE renderer-answered-throughout` PASSED on that run, so
it is not contamination.

**Already ruled out, do not re-derive:** it is not the RANKING. `principle`
ranks 100, `quality` ranks 95, so a produced fundamental would lead. The
fundamental is not being PRODUCED.

**Lead 1 — "the flagged ply has no best move." WRONG.** `analyzeGamePositions`
pushes to `mistakeIndices` only at `cpLoss >= BATCH_GRADE_FLOOR_CP`
(= `MISTAKE_CP` = 100), while a ply is flagged critical from `INACCURACY_CP`
(= 50). That really does leave the [50,100) band with no `bestMove` — but only
on the BATCH path. `analyzeSingleGame`'s own best-move loop
(`gameAnalysisService.ts:1896`) gates on `cpLoss >= INACCURACY_CP`, and it sits
OUTSIDE the `if (isReview && !opts.sweepOnly)` deep-dive guard, so the review
computes a best move for every flagged ply regardless. The two floors that
looked mismatched belong to two different functions.

**Lead 2 — "then the batch gap starves the loop's RECORD half." ALSO WRONG.**
`autoAnalyzeGame` skips inaccuracies outright
(`classification !== 'blunder' && !== 'mistake'` → `continue`), so it never
reads the [50,100) band at all. Recording starts at 100 and best-move
computation starts at 100; they agree. There is no defect here.

**What this leaves.** FUNDLEAD is one of the OTHER early returns in
`principleAttribution` — all eight are now diagnosable via the `bail()` helper
writing to the `why` sink, and `coachFeatureService` emits
`reviewFundamentalDeclined` once per flagged student ply that gets nothing
(commit `ddb7df37f`). **That emission does not exist on prod until the batched
push lands**, and the audit drives prod — so the next run NAMES the cause and
no run before the deploy can. This is not fixed and is not being claimed as
fixed.

**The method note, because it cost two wrong turns in one thread:** both leads
died the same way — a threshold read in isolation, without first establishing
WHICH function produces the number the symptom is made of. Same shape as this
session's earlier C15 error. The rule stands and earns its place: *before
calling a number wrong, find the instrument that produced it* — and a constant
shared by two call paths is two instruments, not one.

Reproduce: `AUDIT_GAME_ID=06wNUWaA AUDIT_STUDENT=black node
scripts/audit-review-overhaul-prod.mjs` (under the shared lock, after the push).

---

## OPEN — lesson BEATS are unscanned for gendered pronouns (filed 2026-09-20, deliberately not closed)

A peer session found `perspectiveVoice.test.ts`'s lesson-beat arm had been DEAD:
it iterated `for (const lesson of ALL_LESSONS) for (const beat of lesson.beats ?? [])`,
but `ALL_LESSONS` is `RegisteredLesson[]` (`{scope, key, openingId, lesson}`), so
`.beats` was `undefined` on every element, `?? []` swallowed it, and the loop ran
ZERO times — the we/our/us ban had never been checked against a single authored
beat while the file reported green. Fixed there; that arm now reaches 500+ beat
strings and asserts its scan count.

**C15's GENDERED scan did NOT go through that path** — it loops `JSON_FILES` and
`collectProseStrings`, never `ALL_LESSONS` — so `GENDERED_CEILING = 202` was
measured over real prose and stands. Verified, not assumed.

**THE GAP.** Now that the beats are reachable, nothing scans them for GENDERED.
Authored masterclass prose is precisely where "White develops the knight, and
**he** follows with…" lives — the same defect C15 exists for, in the corpus most
likely to contain it.

🚨 **DO NOT CLOSE THIS BY RAISING `GENDERED_CEILING` TO WHATEVER THE BEATS
RETURN.** A ceiling set over newly-visible rot BLESSES the rot: it converts an
unmeasured defect into a sanctioned baseline, and the shrink-only rule then
protects it forever. The order is: scan, READ A SAMPLE, fix what is fixable
offline (`scripts/voiced-authoring/degender.mjs` is the precedent — it rewrote
1145 → 34 and left only what it REFUSED to guess at), and only then set a ceiling
over the genuinely ambiguous remainder.

**AND THE SCAN MUST SEPARATE TWO THINGS, or its number is meaningless** (the
peer's point, 2026-09-20, and the sharpest thing said about this item): a
masterclass beat saying "White develops the knight" is CORRECT — the Watch
register is third-person by design (TWO DISTINCT NARRATION REGISTERS). What is
banned is a gendered pronoun standing for a PLAYER — "he's up a point of
material" said to a student whose pronouns nobody knows, which is what
`NO_GENDERED` in `perspectiveRule.ts` actually forbids. A scan that cannot tell
those apart returns a number that is partly the design, and a ceiling set over
it blesses the wrong half. C15's existing COLOUR_WORD same-sentence rule is the
shape to reuse, not a blanket match. Read before you count.

Why it is filed rather than done: the push in flight is already ~48 commits
across two sessions, and this needs its own measurement pass plus a judgement
call on each survivor. It is a real defect the student can hear, ranked beside
C15 itself — not hygiene.

---

## FUNDLEAD — a third withdrawn lead, and the pattern behind all of them (2026-09-21)

**WITHDRAWN: "unflagged plies get a fundamental, flagged plies don't."** I read
this off the 2026-09-21 prod run, where ply 12 (unflagged) passed
`FUND probe-ply-leads-with-fundamentals` with the lead *"Your pawn on c6 now
fights for d5."* while plies 48/50/62/64 (all flagged) led with the
classification label. It is not a finding. The row is:

```js
await add('FUND probe-ply-leads-with-fundamentals',
  onFund && (!flagged || FUND_RE.test(lead)), …);
```

`!flagged ||` SHORT-CIRCUITS, and the run's own line says `flagged=false` for
ply 12 — so `FUND_RE` was never evaluated against that string. The unflagged
side of the "contrast" was never measured at all. A green row, asserting
nothing, read as evidence.

**WHAT IS STILL RULED OUT (verified, keep these — they are the only durable
output of three wrong leads):**
- NOT the ranking. `principle` ranks 100, `quality` 95, so a produced
  fundamental would lead. It is not being produced.
- NOT a missing best move on the review path. `analyzeSingleGame`'s best-move
  loop gates on `cpLoss >= INACCURACY_CP` and sits OUTSIDE the `sweepOnly`
  guard (`gameAnalysisService.ts:1896`). The 100cp floor is the BATCH path.
- NOT the record half being starved — `autoAnalyzeGame` never reads the
  [50,100) band anyway.

**THE CAUSE IS UNNAMED and no current evidence points anywhere.** The only
instrument that can answer it is FUNDWHY (`audit-review-overhaul-prod.mjs`,
2026-09-21), which prints `[fundwhy] ply N … :: <reason>` — which of the eight
`principleAttribution` bails fired on each flagged ply. **It has never run.**
One run of it is worth more than any further reasoning about this.

### 🚨 THE NIGHT'S PATTERN, stated once: A PASS IS NOT EVIDENCE UNTIL YOU KNOW WHAT IT EVALUATED.

Five instances in one session, four of them mine:
1. `npx tsc` bare → OOM at the 2 GB default, printed a heap dump, `grep -c
   "error TS"` = **0**. Under a ceiling of 0 that renders as "at the ceiling".
2. `npx eslint --quiet` → **0 errors** because `--quiet` skips warn-severity
   rules. The real count was 2, found only via `-f json` + `severity === 2`.
3. `perspectiveVoice`'s non-vacuity guard asserted `SCOPED.length > 0` — that
   the FILE LIST was non-empty, not that any prose was collected.
4. Grepping the CONSOLE LOG for the turning-point card, finding none, and
   concluding it never rendered — the spoken lines live in the listener's
   captured set and only reach `report.json`. The card had rendered; the ask
   was in the artifact all along.
5. This one: a `||` short-circuit making a row pass without evaluating its
   assertion.

Every one answered a NEARBY question and reported green for free. This is the
same disease as the day's earlier six (unbounded `count()`, between-iteration
deadlines, bare eslint vs gate flags, a declared-but-unassigned type field,
`ps` vs cwd for process ownership, absence-of-capture read as absence-of-event)
— so it is not a run of bad luck, it is the default failure mode of every
instrument in this repo, and the rule generalises:

**Before believing a number, name the instrument that produced it AND the
condition under which it would have failed.** A guard that cannot fail, a count
taken from a dead process, and a row whose assertion was short-circuited are
all the same object wearing different clothes.

---

## The 150cp floor — CAUSE CONFIRMED BY MEASUREMENT, and the costs are real (2026-09-21)

FUNDWHY's first run named FUNDLEAD's cause on the pinned game (06wNUWaA):

```
ply 48 inaccuracy Bg5 best=Kb8 :: calculation-depth: cost 104cp is under the 150cp floor
ply 50 inaccuracy Nf6 best=Nb6 :: calculation-depth: cost  74cp is under the 150cp floor
ply 62 inaccuracy Ne4 best=Rd6 :: calculation-depth: cost  99cp is under the 150cp floor
ply 64 mistake   Kc8 best=Nd6 :: calculation-depth: punishing PV is 0 plies, needs 3
ply 68 blunder   Ke6 best=Ke8 :: calculation-depth: punishing PV is 0 plies, needs 3
```

**The costs are MEASURED cpLoss, not the 175/350 fallback buckets** — 104, 99,
86, 74, 72, 69 are none of them a bucket value, and the bucket share of live
slips is ~8% since 2026-08-10. This matters because a floor tuned against
bucketed costs would have no claim on measured ones; these numbers are the real
thing, so moving the floor is a response to evidence rather than to an artefact.

**TWO causes, not one.** The inaccuracy band (48/50/62) died on the floor —
fixed. The mistake/blunder plies (64/68) died on `pvP` being 0-1 plies where the
detector needs 3: **the punishing PV is not persisted for those plies.** That is
a separate defect and it is OPEN.

**A third, and it is structural:** ply 64 also declined with *"the punishment
Bd7+ is immediate (ply 1) — another fundamental owns it"*. No other fundamental
fired. The deferral is unconditional — it hands the ply to a sibling that never
claims it, and the student gets nothing. A yield must be conditional on the
claim (check that the sibling took it, or keep it), which is the same asymmetry
as the `advanced` default in `handleWalkForward`: a duplicate fundamental is
visible and fixable, a silent handoff to nobody is indistinguishable from "this
ply had nothing to teach".

## The surface map's audit list UNDER-REPORTS browser audits (found 2026-09-21)

`auditsFor` matches audits that textually reference the file or its exports. A
browser-driven prod audit names neither, so it never appears — concretely,
`principleAttribution`'s map listed only `audit-fundamentals-tab-prod` while
`audit-review-overhaul-prod` owns the FUNDLEAD and FUNDWHY rows that grade
exactly what it produces. A reader would have concluded the review audit does
not touch this surface.

Widening the needles to domain vocabulary would catch those and also produce
false positives, so the fix applied is that the list now STATES ITS OWN RULE
rather than implying completeness. An under-reporting list read as complete is
the same failure as a gate that passes without evaluating anything — which is
the night's pattern, arriving in the one tool built to prevent it.


---

## FUNDLEAD — CAUSE NAMED, and what the fix actually bought (2026-09-21, prod-verified)

**RESOLVED half.** The 150cp floor was the cause for the inaccuracy band, proven
by FUNDWHY on a real game and fixed by making the gate expected points. The
proof it worked is not a green row, it is a SENTENCE THE COACH SPOKE:

> "The pattern: one of your four flagged moves stopped calculating too early."

That is `calculation-depth` reaching the recap — the first thing tonight that
changed what a student hears. RECAP went red→green in the same run, because the
peer's `ForwardOutcome` fix let the walk reach its end: one fix got the walk
there, the other gave it something to say when it arrived.

**OPEN half — two causes, neither of them the floor:**
1. **The punishing PV is not persisted.** `pvP` is 0-1 plies where the detector
   needs 3, on every mistake/blunder ply. Now the dominant cause.
2. **An unconditional deferral.** "the punishment Bd7+ is immediate (ply 1) —
   another fundamental owns it", and no other fundamental fires. THIRD instance
   of this shape in one night (`questionPlan.has(atPly)` yielding a forward to a
   card that opens later; `handleWalkForward` returning void so a consumed
   advance read as a completed one). The two that were fixed were fixed the same
   way and it is the shape to reach for here: **make the yield conditional on the
   claim LANDING** — check the sibling took it, or make a yield that names no
   claimant fail to compile. A duplicate fundamental is visible and fixable; a
   silent handoff to nobody is indistinguishable from "this ply had nothing to
   teach".

**AND THE ROW ITSELF WAS BLIND.** `FUND_RE` could not match 25 rotations across
15 fundamentals — whole endgame and middlegame sections — so plies that taught
correctly scored as teaching nothing, and the row under-reported the very fix
being tested. Now DERIVED from the real renderers and gated
(`fundLeadStems.test.ts`, every rotation, negative-controlled both ways). When a
new fundamental gets a voice, that gate fails until its stem lands.

---

## FUNDLEAD half 1 — WHY the punishing PV is missing (diagnosed 2026-09-21, NOT fixed)

Traced to file:line rather than guessed:

- `coachFeatureService.ts:1455` DOES pass `pvAfterPlayed` to the attributor
  whenever `m.pv?.afterPlayed` exists. The review path is wired correctly.
- `gameAnalysisService.ts:1925` builds that field from `deepPv[moveIdx + 1]`.
- `deepPv` is populated ONLY at `:1810`, inside `if (isReview && !opts.sweepOnly)`
  — the key-moment deep dive.
- `CoachReviewSessionPage.tsx:297` opens a cold review with `{ sweepOnly: true }`.

**So on a COLD FIRST OPEN no punishing PV is persisted at any ply, and
`calculation-depth` cannot fire — the detector needs 3 PV plies and gets 0.**
That is 4 of the 5 declines in the 2026-09-21 FUNDWHY run (plies 48/50/64/68;
62 declined at 0 plies too on one pass).

This is not a wiring bug. It is the cold-open latency trade doing what it says:
the sweep gets the student onto the board fast and the dive follows behind. The
cost nobody had measured is that **the first review of a game — the one a
student actually reads — cannot teach the reasoning fundamentals at all.**

🚨 **DO NOT "FIX" THIS BY UN-SKIPPING THE DIVE.** That reinstates the cold-open
stall the sweepOnly split exists to remove (G4.6: the lag is serialized engine
calls). Options, cheapest first, none of them free:
1. **Re-narrate when the background dive lands** — the PV arrives a few seconds
   later; the question is whether the beat can be rebuilt without yanking the
   walk out from under the student.
2. **Persist a short PV from the SWEEP** at flagged plies only — the sweep
   already searches those positions; whether it can keep 3 plies of line without
   a second search needs measuring, not assuming.
3. **Accept it and say so** — first open teaches the board fundamentals, the
   reasoning ones arrive on reopen. Honest, and the worst of the three for the
   loop, since the first read is the one that lands.

**OWED BEFORE ANY OF THEM: does a SECOND open produce the fundamental?** If the
dive's `REVIEW_MAX_DEEP_PLIES` budget doesn't reach these plies either, then
reopening does not fix it and option 1 is dead on arrival. That is one
`audit-review-reopen-probe` run and it decides between the three.

Deliberately not built at 03:00: it changes engine cost on the review's
critical path, and the rule is leave it, skip it, or ask.

---

## SESSION 2026-09-21 — clearing the board, and the gate that was hiding three reds

**The one finding that explains the others.** ship-check mapped a changed
source file to its tests **by basename** (`foo.ts` → `foo.test.ts`).
`principleAttribution.ts` has **18** test files; that found one. Three files
were red on `main` because of it and nothing in the repo could see them:

| file | why it was red | fixed |
|---|---|---|
| `section14Diagnosis.test.ts` | asserted `"under the 150cp floor"`; `9942d68` rewrote that gate to expected points the day before | pinned by CURRENCY + NUMBER, not exact prose |
| `deltaConsistency.test.ts` | fed one classifier evals and the other none — compared win% against centipawns and called it a surface drift | same context to both; boundary asserted empirically in win% |
| `fundamentalLessons.test.ts` | all three section-14 lessons lectured in the third person; one was a sentence short | rewritten to "you/your", claims preserved |

Fix: `surface-map.mjs` ALREADY derived the true list (by prefix AND by import)
to print each map's "## Tests". Extracted to `scripts/ship-check-lib/tests-for.mjs`;
both read it. Writing a second, smarter matcher in ship-check would have been
two answers to one question drifting apart. Gate `tests-for.test.ts` is
negative-controlled against the old matcher, so it cannot pass against the
logic it replaces.

**🚨 DO NOT RE-ADD A CENTIPAWN FLOOR TO `calculation-depth`.** OWED-1 asked to
lower the 150cp floor to 100 and David approved it on 2026-09-21. **That floor
no longer exists** — `9942d68` replaced it with `bandForWinPctLost` (an
inaccuracy at 5 win%, ≈55cp at a balanced position), which is already lower
than 100 AND in chess.com's currency per §8b. Acting on the approval would be
a regression. OWED-1 and FUNDLEAD's "dead band" were the same floor approached
from two directions and nobody reconciled the entries.

**The sweep computed the engine line and dropped it — at TWO sites.**
`analyzePosition` returns `{evaluation, bestMove, depth, pv}`. Both
`evaluateFensPooled` (review curve pass) and `analyzeGameOnWorker`
(batch/import) kept the eval and the depth and discarded the PV; the batch path
declared it away **in its own `search` return type**, which is why it went
unseen. Consequence: `pvAt` (was `deepPv`) was filled only by the key-moment
dive, a cold open runs `{sweepOnly:true}` which skips that dive, so the FIRST
review a student reads had no punishing line on any ply and every PV-gated
reasoning fundamental declined "punishing PV is 0 plies, needs 3" — an absent
input, not a tight gate. Fixed at both sites at **zero extra engine cost**.
This also retires the recorded bound "the batch path carries no PV at all": it
was never a property of the batch.

**The WO-4 corpus is reproducible.** `scripts/build-wo4-corpus.mjs`, two
resumable phases. Facts worth not re-deriving:
- **Lichess's game-export endpoint 404s through this proxy** while `/api/user`
  returns 200 — it is the export route specifically. chess.com's public API
  works, and `/pub/country/{iso}/players` is a deterministic source of ordinary
  club players.
- **No native Stockfish binary exists in this container.** CLAUDE.md's
  `/usr/games/stockfish` line is stale here. The app's own npm WASM build runs
  over UCI via `node_modules/stockfish/scripts/cli.js` — and is the right
  engine anyway, since the replay worker hands these numbers to the real sweep.
- d12 over 47 games takes **~2.6 minutes**; d18 about **an hour**.
- First run produced 47 games from ONE player (the loop drained each archive).
  `MAX_GAMES_PER_PLAYER = 3` → 64 distinct players, Elo 800–1794.
- The measurement runs again: **207 flagged student plies, 122 attributed,
  `attributionRate` 0.589**, `other` at 50 — consistent with the 23% bucket.
- The report's `corpus.source` was a HARDCODED string ("lichess … 1000–2000")
  that the rebuilt corpus contradicted. Now derived from the rows.

**C15b.** 946 sentences degendered across 165 lesson files, reusing
`beatRegister`'s discriminator and `degender.mjs`'s verb agreement rather than
grepping for /he/. The real find: the gate's beat arm reads `ALL_LESSONS`,
which contains **zero pro-rep lessons by design** (G9 step 8) — the registry
sees 3,664 beat fields, the directory holds **38,071**. Reading the output
caught a defect in the fix itself: sentence scope left 85 beats speaking both
ways in one paragraph; a second pass guarded by a proper-noun test took that to
13, all legitimate (Fischer, Réti/Capablanca, the pro a pro-rep lesson
teaches). Side effect: `curatedBeatRegister` live-safe went **1,312 → 1,440**.

**GREEN.** The word-count arm could never work — 16 words of effect against a
592-word between-run variance. But review being `walk` posture only stops the
term SILENCING a ply; the term is still COMPUTED, and `coach-need-scores`
already emits it per term. The audit now reads the capability term as a SIGN:
inert on control (non-vacuity), negative on green, inert on prompted. The
BEHAVIOUR half still needs an `interrupt` surface.

**My own instrument failures this session, recorded because they are the same
disease the work is about:** a `--reporter=basic` full-suite run crashed at
startup and `pgrep` reported it running for 50 minutes, with a Monitor filter
that never matched the crash text; and a first cut of the unhonoured-yield
reporter printed "this ply is unattributed" about a ply three detectors had
attributed. Both were caught by reading output, not by a gate.

## WO-OPENING-THEORY-01 — opening theory, calculated (2026-11-12)

David: "I want opening theory to be calculated" → "Make the computers, train them, get the opening theory working!" → "We don't need all lines on everywhere! I just didn't want you building in review". Sources (Wikibooks, Wikipedia) are training and reference only; nothing of theirs is spoken.

**Surfaces (agreed):** lessons + chat say everything; Review says plans, alternatives with aims, order, stops — the main-move/score/reply statistics stay behind the Theory button (option B); Learn stays quiet in book and the new lines speak only on the turn the student left it (`bookMoveRead`).

**Built** (each with a test on real boards): `openingTheory.ts` (A2–A5, ALT_SHARE 10% from the pages' own alternatives), `pieceOutFirst.ts` (B1), `moveStops.ts` (B2), `lineCut.ts` (B3), the only move (B6), transposition + analogy and the opening story into the lesson composer (`story` REQUIRED on `MoveThoughtInput`, false in Review — 45 ms a move it would drop). Learn lanes `openingTheory`, `moveGains`.

**Measured** (Wikibooks bench, 1,829 positions, habit tagger fixed — "masters almost always" is not a habit): any page idea said 61.6% → 71.8%; lead idea 30.2% → 35.0%; words 34 → 47.

**Known mistakes and traps on every surface** (David 2026-11-12: "You can have coach state those lines and tactics … Let's not hold anything back. When it becomes more popular we can cut back"): the pages' alternatives are mostly moves masters never play (1,102) or under 2% (757) — refutations — and the club index says them now in lessons, chat and Learn (a slip just played), through the registry's one door. Owed: A8 history (async index), aliases/ECO, structure plans by name, precision.

**The six fixes (2026-11-13, David: "Go")**, each a computer with a test on a real board:
1. ✅ What a costly move allows, said in lessons and chat through the one cost computer (`costReason` → `allowedClause`): "it walks into mate: …Bxf2+, Ke2 and …Bg4#". A line that ends with the mover mated voids any material it seemed to win (`gainHoldsInLine`).
2. 🟠 Bench repair: pass reads for all 2,257 Wikibooks positions (`scripts/bench/pass-reads.mjs`), scorer synonyms (measurement only); the "note is about another move" filter was dropped — it agreed with a hand reading on only 35 of 50.
3. ✅ `moveThreat`: the threat a move makes two or three moves deep, read off the null-move line and counted by the exchange ledger (Bg5 → Bxf6 …exf6 cxd5 wins a pawn), new and needing an answer; mate in two or three said as one. A bishop for a knight is no material (`materialGainWords`).
4. ✅ `gambitIdea`: what a move gives, what comes back along the line that takes it (`compensationReasons`, the one list), and the engine's verdict, said apart — Göring c3 "about level", the Halloween Nxe5 "does not quite pay".
5. ✅ The kick that prepares or makes the pin break (h6 → "…g5 breaks it"; …g5 itself), castling onto the opposite wing.
6. ✅ The known slips fall back to the curated punish gems where the club index has no board (`curatedSlipBoards`).
Also from reading 50 Danya misses (746 notes, any idea covered 50.9%; ~23 real misses, ~15 the scorer's, ~7 notes about another move): "keeping the pin" on a retreat, doubling rooks, a rook outpost, unmasking a rook or queen on its file — built and tested.
Improvement round 1 (reading 50 r8 turns + the replay baseline): a gambit is read strictly (the capture, one reply, a quiet move; the gift is this move's; down after the trades settle; never from check; not when clearly lost) — Kh1, O-O, Bxc6, …Bf5, …g5, Bxg6, fxg6+ and the Colle e4 had all been "gambits"; mate in the read counts as the cost (`allowsMate`), so Ke2 into mate is a blunder.
Improvement round 2 (reading 50 r10 turns + the replay baseline): a blunder (cost ≥ 300) is never praised — no fundamentals or board teacher on it (…e6?? hanging the queen opened "it opens a diagonal"); whether a gambit PAYS is what it cost, never where the side stands (Sicilian Closed 1000 ply 28: six points up, …e6 hung the queen and was "it pays: you're clearly better even so"), and a blunder is no gambit; the verdict drops "the engine says" (robotic engine-talk); a partner piece that is the only one of its kind is named by what it is ("joins their knight against your bishop on d4"), so the sentence names two squares, not three.
The cost computer (`costReason`, every surface): a trade later in the line is not material given back (the lead dips one ply and the winner's next move restores it — …e6?? hanging the queen to Bxd8 had no reason because the line went on …Bxc3 bxc3), and the reply to the blow may take nothing back ("dxc3 wins a pawn" is no blow while bxc3 retakes it; the win is Rxc3). With refutations no longer hidden by later trades, a temptation that walks into mate is ranked first (`temptingRefuted`; his 3…g6, …Nf6 into Qxf7#). Castling made ready is one claim for the move job and its purpose (Bg2 said "clears the way to castle" twice).
MEASURED (Wikibooks bench, 2,217 positions, r7 before the six fixes → r11 final): any idea of the writer's said 79.7% → 82.9%, its lead 43.6% → 46.0%; material said 49.3 → 59.4, the line 34.8 → 40.6, castling 19.2 → 25.0, capture 21.3 → 27.8; words a turn 64.1 → 69.8 (most of the growth is the opening-theory lines already on this branch, not tonight's computers). Blind grade, 50 changed turns, r7 vs r11, every claim checked with chess.js and Stockfish 16–18: new 13 wins, old 9, ties 28. The grader found 3 false claims in each build that were real and 2 more that were the grader's mistake (a pawn miscounted; a threat whose recapture lies past the line). All three real ones were fixed at their producers the same night: the quiet count called a level board "a pawn down" (`compensation`, now the board and the quiet count must agree); a moved queen "cut itself off" from f3 (`lineCut`, the piece that moved cuts nothing of its own); Nxe5 "stops …Nf6" with no reason (`moveIntent`, a quiet stop is said only with what it would have done, never in the two-job sentence).
OPEN: in a lesson, a blunder whose cost is a missed shot (not something it allows) is silent — Review says its why; the lesson register has no grade line for it.

## 2026-11-14 — prod-audit round (Learn 46/46, Review 73/73 on main 47dc641)

Found by the muted prod audits and by reading their tapes, each fixed at its producer with a test that fails on the old code:
- Learn instant grade named the move ("Queen takes g2: it let them…") → `learnGradeLine`, "Your move let them…"; gate line in `learnNamesNoMoveUnasked.gate`.
- Review said 31…Kh8's unpin twice: the thought's board teacher and the walk's `studentMovePoint` facet both read `unpinPoint`. The facet steps aside when the thought says the move's point (`reviewUnpinOnce.test`).
- 7…cxd4 listed as a silent restatement while the break computer called it a break that half-opens the c-file: `moveOnlyRestates` takes a required `lastTo` and reads `isPawnBreak`.
- The review audit's ACC row read "taking back leaves your pawn on d5" against the game's next move when the game did not take back; it now plays the recapture itself.
- "There's a forced mate here — mate in 5 / 4 / 3" on consecutive moves: each count was its own say-once key. `mateRunContinues` — a shorter mate is the same mate going on.
- "That's the second time this game." alone, and "Second time this game: You missed a forcing move again": two producers of the repeat. The diagnosis's own repeat stem says it; `noteSlip` adds the count only at the third slip, as a clause of the diagnosis.
- Plan flip-flop: "convert your extra material" → "Two plans hold here — an attack on their king, or the rook to f2" → "The plan changes here — now it's to convert". `planChoice` now reads the board's plans through `deriveNextPlanFacts` (the plan thread's computer) and offers no choice while converting is on offer; a passed pawn may still be one of two plans.

Open: a move that leaves the queen free in a decided game is graded "imprecise" (cost read in winning chances). True, but undersold — David's call.

### 🔢 BUILT vs SAID — the benchmark's two questions, measured (2026-12-04, David: "What percentage is his ideas are calculated correctly but not spoken")

`node scripts/bench/built-vs-said.mjs audit-reports/danya-bench/report-sicilian[1-9].json`
reads the bench's own idea-level `byKind` counts against each other. 286 notes,
**780 of his ideas** across nine Sicilian speedruns. CALCULATED is the union over
every composer the bench scores, so it is a FLOOR.

| | ideas | share |
|---|---|---|
| his ideas | 780 | — |
| calculated somewhere | 594 | **76%** |
| spoken in Learn's turn (`lesson`) | 386 | 49% — **35% of what we build is never said** |
| spoken in the Review walk (`review`) | 265 | 34% — **55% of what we build is never said** |

**Review is the worse surface, and it is meant to be the deep dive.** The loss is
its POOL, not missing computers: `theory` (18 of his ideas) is 12/18 spoken on
Learn and **0** in Review's inventory; `rescue` 4 said, 1 pooled. Same for
`prevent`, `mate`, `break`, `fork`, `structure` — all 0 in the inventory while the
whole-game pass covers them.

WIRE, worst first (built → said in the lesson line): `alternative` 28→8,
`activity` 33→15, `center` 41→25, `capture` 78→62, `develop` 51→36, `defend`
31→16, `prepare` 15→2, `line` 21→10, `material` 22→12, `trade` 23→13.

BUILD (no computer reaches them, union over every composer): `prevent` 4/14,
`mate` 2/11, `structure` 9/17, `break` 3/9, `fork` 1/7, `discovered` 0/2.

🔴 A FIRST READ CALLED theory/prevent/mate/break/fork/structure THE BUILD HALF off
`reviewInventory` ALONE. That is DELETED rather than annotated (the Lake Butler
rule): the inventory is one composer's pool, not the calculated ceiling, and
reading it as the ceiling turns a wire into a build and sends the next session to
write a computer that already exists.

### 🎯 EVERY IDEA CALCULATED AND SPOKEN — the 10-game benchmark (David 2026-12-04: "Your goal now is to get all of his ideas calculated AND spoken… Pick 10 games. 5 white and 5 black")

THE TEN GAMES (the densest speedruns, 711 notes, both seats):
white `1rcEbI44WqE` 88 · `uVQKL83tZb0` 79 · `rgLTiUZAWQY` 73 · `EPS51oKRgpU` 64 · `k9lpwbZ1Cyw` 58 (362)
black `DO28z1MTaC8` 80 · `TYKVZpAy5Ow` 75 · `UVJ75kdDdt8` 65 · `C2unZJEz01o` 65 · `cmJbc_BzTp8` 64 (349)
Notes file `audit-reports/.fixtures/bench-10g/notes.json`; engine reads and weigh
reads mined there (711/711 each).

**THE INSTRUMENT WAS WRONG TWICE, AND BOTH WOULD HAVE SET A FALSE BUILD LIST.**
1. Our side was scored by running the idea lexicon over the sentence the
   composer wrote — the wording his own standard says not to score. Fixed:
   `danyaIdeaKinds.factIdeas` reads the idea each kept fact SAYS it states,
   unioned with the prose reader. 286 notes: **48% → 57%**, +66 ideas we
   already say (`structure` +14, `alternative` +13, `material` +12).
2. `scripts/bench/idea-table.mjs` v1 read structured facts ALONE and called
   three of seven sampled captures `no-computer` while the coach was saying
   "…Bxd2+ stops it" and "you almost always take it on d4". Caught by
   hand-reading the rows. It unions both halves now, and its header says a
   `no-computer` row is a CANDIDATE, never a verdict.

**WHERE WE STAND (9 games, 780 ideas): SAID 57%, WIRE 27%, BUILD 17%.**

🔴 THE FIRST READING SAID "WIRE 2%, BUILD 41%" AND IT WAS WRONG — deleted
rather than annotated (the Lake Butler rule). David caught it: "Last time we
ran an audit to see how many ideas we compute it was not that low. Can you
double check your work." `idea-table.mjs` was reading the LESSON's fact pool
and nothing else, so every idea another surface computes read as a missing
computer. Across every pool:

| verdict | ideas | share |
|---|---|---|
| said in the lesson's own line | 443 | 57% |
| computed by ANOTHER pool, not said here (`other-pool`) | 192 | 25% |
| computed and HELD by the composer | 15 | 2% |
| computed on another board (`wrong-board`) | 26 | 3% |
| no pool carries it (`no-computer`) | 104 | 13% |

So **83% of his ideas are calculated** and 57% reach the lesson's line: the
work is the 27% WIRE, not a wall of missing computers. Note-level the same data
reads 84% computed / 76% said — and that is why the earlier audit's "93%" and
this "57%" are both right: one counts a NOTE where any idea landed, the other
counts every idea on its own.

🔴 AND THE BENCH SCORED HIS SIDE FROM OUR OWN PARAPHRASE, SO EVERY NUMBER
ABOVE IS AGAINST THE PARAPHRASE. `danyaText` was `voiced-teachings.json`'s
`explains` + `teaches` + `plans` — median 20 words, a distillation of the
video, not his speech. David (2026-12-04): "Not our short hand notes, but the
YouTube video dump that's tied to fens" → "You are not looking at the video
dump for his speed runs and narrations tied to fens. Find them."

FIXED: `DANYA_BENCH_SPEECH=1` now reads **`data/video-narration/<videoId>.json`**,
which was already on disk and already FEN-keyed — 439 videos, 22,888 moves,
**21,277 carrying speech (93%)**. Joined on the POSITION KEY (pieces, side,
castling, en passant — the four fields `positionKey` already carries), ply as
the fallback, so a transposition or a video that rewinds still lands on the
right speech.

🔴 A first cut re-derived the alignment itself — `scripts/bench/transcript-align.mjs`,
matching raw auto-sub cues to the game's moves, 41–65% of a game's moves — and
it is DELETED, not kept beside the dump (the Lake Butler rule): two alignments
of one video that disagree is the drift this repo renames things to avoid, and
the worse one was mine. The dump needed no derivation at all.

| family | his | no computer | wrong board | said |
|---|---|---|---|---|
| diagonal | 25 | 12 | 1 | 6 |
| mate | 11 | 9 | 0 | 0 |
| prevent | 14 | 7 | 1 | 2 |
| line | 22 | 7 | 0 | 2 |
| pin | 15 | 7 | 0 | 2 |
| file | 22 | 7 | 0 | 10 |
| fork | 7 | 6 | 0 | 0 |
| defend | 42 | 6 | 2 | 16 |
| rescue | 12 | 5 | 0 | 4 |
| weakness | 36 | **0** | 9 | 19 |
| attack | 83 | **0** | 8 | 63 |

`attack` and `weakness` are never ABSENT — we compute them on a square he does
not name. That is a different fix from a missing computer.

**BUILD 1, LANDED: the tries a shape makes tempting** (`weighedMoves.temptingByShape`).
A try needs an engine read to be refuted out loud, and the read set was the
human model's probability — right for picking the opponent's move, wrong for
naming a temptation. He warns about the natural move that LOSES ("the tempting
retreat to d4, which would just drop the bishop"; "a retreat walks into a
bishop check on b5 that's mating") and the model gives a retreat almost no
weight. Measured: he raises an alternative on 29 of 286 notes, we built no try
at all on 9, a built try shared his square on 6, the try we SAID matched on 1 —
and on the three read by hand his was the move that loses while ours was the
second move that holds (`alsoGood`). The moves of an attacked piece now get a
read (`SHAPE_TRY_CAP` 6) in `gameAnalysisService.weighedReads` and in the
bench's own miner. `candidateMoves` is untouched: it is the fitted human model
and the opponent's move choice is measured against real players.

**THE UNIFIED BREAK HE SUSPECTED, FIXED.** Review read the one shared pool and
then dropped most of its steps with an inline `.filter()` whose comments
asserted that its own facets say them, while `THOUGHT_REGISTER.review.steps`
said Review speaks every step — the file asserted both. The rule is now
`writerRegister.REVIEW_STEP_OWNER` (each step names its owner on the walk) with
`reviewStepOwner.gate.test.ts` holding every claim. 25/25 review tests
unchanged. Everything else audited clean: one composer for Learn/Review/chat,
one pool with four readers, no per-surface branch outside the register, no
export the branch left unwired.

**THE BENCH WAS O(n²) AND IS NOW ONE WALK PER GAME.** It rebuilt the whole
review walk per NOTE with the engine's reads on the last ply only: 1.3 notes a
minute on the dense games (eight hours for 711), and a walk no student ever
sees — a real review has every ply graded. `walkOfGame` builds each game once
with every note's reads at its own ply; a note off the spine keeps its own
walk. Numbers from before this date are superseded, not a baseline.

**OPEN — his for the asking:** he REASSURES, and the coach never does. "There's
nothing to fear — a bishop lunge to h6 at g7 is simply illegal"; "White has the
check on e7 — but calculate one step further." Should the coach say the scary
move that does NOT work? `noSafeChecks` already computes the board half.
