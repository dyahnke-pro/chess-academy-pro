# Plan: train the decider and composer to speak like him on any game

Written 2026-12-16 ~10 PM CT, on David's ask: "gain context around what we have and put together
the best plan you can … really do your best". Nothing here is decided until David says so.

## 1. The goal, and the number that proves it

On a game the coach has never seen, with no answer key, the coach says the ideas he would say,
on the move he would say them, in his order, with nothing false and little extra.

Three numbers, measured separately because they have different causes and different fixes:

| number | question | what moves it |
|---|---|---|
| **coverage** | of his checkable ideas on this board, how many do our computers compute at all? | new/better computers (the mirror work) |
| **choice** | of the ideas we compute, how many does the decider pick to say? | the trained decider |
| **extras** | of what the coach says, how much is not his? | the trained decider (and the how-many rule) |

Plus **lead**: on boards where he speaks, is our first sentence his first idea? Spoken score =
coverage × choice. Today, on unseen video first runs, coverage is ~53–82% and choice is untrained
(the bar ships at 0, so it says everything → extras ~97%). The decider can never beat coverage:
both levers are needed, and every report gives both numbers.

Measured on **whole held-out videos**, no key, at the app's real depths (Learn 14, Review 16 +
the cost read). Never on boards of a video the model trained on (boards of one game leak).

## 2. What we already have (inventoried tonight)

| asset | size | quality | use |
|---|---|---|---|
| **Gold ideas** `data/danya-gold-r1..r8` | 37 videos, 9,266 ideas, each with FEN, board kind (game 7,287 / line 1,235 / none 744), register (live 5,956 / review 3,084), kind | hand-built word by word over full transcripts; boards read from the screen | clean positions and registers — the training core |
| **Mirror keys + judgements** | 6 videos (1–3 keyed; 4–6 judged, keys pending) | every idea matched by hand to our exact sentence | the only CLEAN idea→fact labels; the test of everything else |
| **Tagged corpus** (Drive `danya-speedrun-ideas.zip`) | 320 videos, 18,368 ideas: time, kind, squares (89%), moves (86%), atMove (41%), seat | paraphrased per video; no FEN | the big set |
| **Video bank** (git `09120f6:data/video-narration/`) | 438 videos: per ply `t`, `fen`, `line` | timeline of the game shown | joins tagged ideas to boards by timestamp: 13,906 ideas on a board across 283 videos (measured Dec 4) |
| **Voiced corpus** `public/data/voiced-teachings.json` | 7,583 notes, 419 videos, exact positions + seat | opening-only (median 21 plies) | seat per video; opening boards |
| **Bench reads** `data/danya-build-benchmark-*` | engine reads for the 37 gold videos' boards (mostly depth 12) + session 8's app-depth reads (partial) | | the walks run on these |
| **Concept map** (`report-concepts.md` in the zip) | 16,058 of 18,368 ideas mapped to a concept AND to the computers that compute it | | the auto-matcher's lookup table |
| **Old bar fit** `danya-idea-prior.json` | per-cell rates, AUC 0.677 on 168 notes | features = the fact's own type only | baseline to beat |
| **Research** RESEARCH-decider-composer.md (Dec 10) + tonight | | | method below |

## 3. The method (industry standard, fitted to our case)

This is **content selection**, the same problem as extractive summarization and sports-commentary
generation: from many candidate facts, choose the few a human expert says. The standard is:

1. **Score** each candidate for salience (supervised; learning-to-rank).
2. **Select** a set greedily, dropping redundancy (MMR / "one claim said once").
3. **Order** it (a second ranking).
4. Realise the words (our renderer + flow joins).

For scoring with small, hand-featured data, the workhorses are **logistic regression** and
**gradient-boosted trees trained to rank within a group** (LambdaMART). Both small, readable,
fast, no language model at runtime. The group here is **one board**: the model learns which of
THIS board's facts he picks, not a global "is this fact type good".

Kiddo's idea (Reciprocal Rank Fusion of several rankings) is the **no-training baseline**: fuse
rankings by engine swing, gap to the top move, stakes, novelty. The cross-encoder reranker stays
out of the coach (it reads words, not the board); allowed offline as a grader's aid.

## 4. The features (what the decider gets to look at, per fact on a board)

- The fact's own type: idea kind, computer, family (what the old bar used).
- **Its relation to the decision** — the Dec 4 hypothesis, never tested to a result:
  is it on the line separating the top moves? does it explain the gap between played and best?
  does it name the played move, the best move, a refuted try, the opponent's threat?
- The board: eval swing of the move, gap best→played, gap top-1→top-2 (a decision or not),
  phase, material, decided game (winning-chances rule), move number.
- Novelty: said before in this game? same family said on the last board? plan changed?
- Stakes: the existing `factStakes` value (cp at stake × plies).
- Seat: about his move / the opponent's / general. Register: live (Learn) vs review (Review).

## 5. The steps, in order

**Step 0 — finish the clean set.** Games 5 and 6 to the bar, then key 4, 5, 6 (board-tied keys,
opinion-free). Result: six clean videos. (In progress tonight.)

**Step 1 — first real number, no new data (1–2 days).**
- Export training rows from the key-on walks of videos 1–6: every fired fact on every walked board,
  with the features above and the label "his" (in the key on that board) / "not his".
- Baseline A: today's coach (says everything). Baseline B: Kiddo-style fused ranking, top-k.
- Fit logistic and boosted ranking, **leave-one-video-out** (train on 5, test on the 6th, rotate).
- Report coverage / choice / extras / lead per held-out video, Learn and Review separately.
- This also settles the Dec 4 question: do relation-to-decision features beat type-only features?

**Step 2 — the auto-matcher (1–2 days).** Matches each of his tagged ideas to the fired fact that
expresses it on its board: same board (or the line board built from his `moves`), concept→computer
map, squares overlap, moves named. Scored against the six hand keys: precision and recall of the
matching. This number says how much to trust labels on videos nobody judged by hand.

**Step 3 — fix the timestamp join before using the big set.** The Dec 4 join puts an idea on the
last move played before he said it. That is wrong for line ideas (he is analysing a variation:
13% of gold ideas) and for general ideas (8%). Measure the join against the 37 gold videos (25 are
also in the tagged set; all 37 have banks), then repair: an idea that names moves not played
goes to the line board built from those moves; an idea with no board stays out.

**Step 4 — the big walk (a scheduled job; David's call on when — cloud cost).**
- Engine reads at the app's depths for the boards of ~280 videos (~20k boards; on the order of
  tens of core-hours), then walk each video recording every fired fact per board. Several cloud
  sessions in parallel; checkpointed; no one session holds the run.
- Label with the auto-matcher. Expect noise; the six clean videos stay the test.

**Step 5 — train on the big set, test on clean held-out videos.**
- Same models as step 1, trained on ~280 noisy videos (+ the clean ones), never on the test videos.
- Separate fits for Learn (live register) and Review (review register).
- **How many to say**: learned per board (he says few facts on quiet moves, many at a decision) —
  a count model or a calibrated threshold, never a fixed cap (G4.5: a bar, not a cap).
- Redundancy: the existing one-claim-said-once rule.
- Gate to ship: beats both baselines on held-out videos, nothing false, extras well down,
  his lead idea first most of the time. Targets already agreed (Dec 10): ~85–90% of his board
  ideas said, ~60–70% at the moments he speaks, most important first, nothing false — on held-out.

**Step 6 — the composer.** Order = learning-to-rank on the order he speaks in (timestamps give it).
Then the flow joins (code picks the joining word from each fact's relation to the one before) and
the 1–2 human lines a game.

**Step 7 — the final run.** App depths, iOS Simulator on David's Mac, move-to-narration timing,
the three held-out videos (KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek) touched for the first time here.

## 6. Risks, said up front

- **Coverage caps everything.** If our computers don't compute an idea, no decider can say it.
  The mirror work stays alive in parallel: every miss the trained decider can't fix is a computer
  job, ranked by how often he says it (the concept report gives the counts).
- **Noisy labels teach the topic, not the argument.** The auto-matcher matches by kind and squares;
  it can't see whether our sentence carries his reason. The clean six catch that; the WHY rule stands.
- **Leakage.** Same opening across videos inflates scores; split by video, and report per opening family.
- **Small clean test.** Six videos is thin for a final verdict; the three held-out videos are the last word.
- **Register mix.** Training Learn on review talk would make Learn chatty; fit them apart.

## 7. Decisions (David 2026-12-16 ~10 PM CT)

- The measure: my call, and it stays: coverage / choice / extras, plus lead, with **false sentences = 0 as a gate**, not a number.
- Step 1 starts now, and uses ALL 37 gold videos (David 10:01 PM: "can you not use the 37 gold for step one?" — yes, and it is better): gold boards are exact and engine reads exist for all 37 (bench r1–r8), so walk all 37 and label by matching each gold idea to the fired fact on ITS board. The 6 hand-keyed videos stay clean: they measure the matcher's accuracy first and are the test set. None of the three held-out videos is in gold (checked). Caveat: 31 of the 37 have never been mirrored, so coverage on them is low (first runs 53–82%) — that limits how many positives there are, not whether choice can be learned.
- The big walk (step 4) waits until the mirroring is done: 95% on NEW videos with no new builds (coverage proven), so the walk records every computer we will ship.

## 7a. Old questions (answered above)

1. Approve the three-number report (coverage / choice / extras + lead) as THE measure.
2. Approve step 1 starting while games 5–6 finish (no new data, no sessions).
3. When to run the big walk (step 4) — it costs cloud time; it is the step that makes it learn.

## 8. Second pass against the inventory (2026-12-16 10:05 PM CT, after David: "i no longer trust that you have the best plan")

Why the first draft missed gold: it was built around the cleanest labels (the six keys) and treated
everything else as "later", instead of asking, asset by asset, what each could do NOW. Re-checked
every row of §2 that way. Changes:

1. **Step 1 uses all 37 gold videos** (above).
2. **The composer trains in step 1 too, not step 6.** Gold ideas carry their time `t`, so his ORDER
   on every board of 37 videos is already there. Order and selection are fitted together.
3. **A computer-gap report comes out of the same walk, for free.** Every gold idea no fired fact
   matches is a missing or wrong computer. Ranked by how often he says that kind across 37 videos,
   it is the mirroring's build list — so the mirroring stops being one video at a time.
4. ~~voiced corpus~~ **NOT used (David 10:05 PM: "i dont want you using the voice corpus notes. we have the actual narration transcripts. they are more precise").** Openings are covered from his transcripts instead: the video bank carries his narration tied to each ply's board. Transcripts stay reference only (gitignored, never shipped, never read by an app computer); the model learns from labels, never from his words.
5. **Reuse, don't rebuild:** `build-idea-training.mjs` (join), `fit-danya-bar-relational.py`
   (the relation features were drafted Dec 4 and never run), `fit-composer-order.py`.
6. **Depth caveat stated:** the 37 walks run on bench reads (mostly depth 12); the app reads Learn
   14 / Review 16. Step 1's numbers are for choosing the method; the final numbers come at app depth.

## 9. His voice maps (found 2026-12-16 10:15 PM CT, after David: "we have also done many maps of his voice style")

- `docs/danya-build/his-rates.json` — 61,418 spoken moments over 430 videos, how often he says each idea kind per moment / per ply. USE: the check on the trained decider (its per-kind say rates must match his) and the prior for how-many-to-say.
- `docs/naroditsky-voice-register.md`, `docs/DNA-outline.md`, `src/services/dnaRules.ts`, `hisVoice.ts` — the two registers and the DNA rules. USE: the composer and flow joins (step 6), not the decider.
- `docs/naroditsky-insight-catalogue.md` — insight types per speedrun with status. USE: the matcher's concept list next to `report-concepts.md`.
- `data/danya-gold-r1-wordsfit.json` — gold ideas re-fitted to their boards (329 fit / 65 refit / 21 misfit of 415). USE: board-placement accuracy check for the join.
- Drive `naroditsky-transcripts/` — 44 zip batches + `naroditsky_video_games.json` (Nov 26). The full transcript set; not yet pulled into this workspace. USE: the opening boards and the big set, in place of the bank's excerpts.
