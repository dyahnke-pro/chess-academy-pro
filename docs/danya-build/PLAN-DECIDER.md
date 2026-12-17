# Plan: train the decider and composer to speak like him on any game

Version 2, 2026-12-16 10:20 PM CT. Rewritten as one piece after David's corrections tonight
(use all 37 gold videos; no voiced corpus, use his transcripts; use the voice maps).

## 1. Goal

On a game the coach has never seen, with no answer key, the coach says the ideas he would say, on
the move he would say them, in his order, with nothing false and little extra.

## 2. The measure (my call, David agreed 10 PM)

Per held-out video, Learn and Review separately:

| number | question | fixed by |
|---|---|---|
| coverage | of his checkable ideas on a board, how many do our computers compute? | building computers (mirroring) |
| choice | of his ideas we compute, how many does the decider pick? | the trained decider |
| extras | of what the coach says, how much is not his? | the trained decider |
| lead | on boards where he speaks, is our first sentence his first idea? | the composer |

A false sentence is a gate, not a number: any false sentence fails the run.
Spoken score = coverage x choice. The decider can never beat coverage, so every report gives both.
Measured on whole videos the model never trained on (boards of one game leak), never with the key.

## 3. What we have, and what each is used for

| asset | what it is | used for |
|---|---|---|
| 37 gold videos (data/danya-gold-r1..r8) | 9,266 ideas, each on its exact board (game 7,287 / line 1,235 / none 744), with time, kind, register (live 5,956 / review 3,084) | the training core: selection AND order (his time gives his order) |
| 6 hand-keyed videos (1-3 keyed, 4-6 being keyed) | every idea matched by hand to our sentence | test set, and the check on the matcher |
| engine reads for all 37 (benchmark r1..r8) | mostly depth 12 | walking the 37 now |
| his-rates.json | 61,418 spoken moments over 430 videos; how often he says each idea kind | the check on the decider (say-rates per kind must match his); the start for how-many-to-say |
| concept map + insight catalogue | his idea kinds -> the computers that compute them | the matcher's lookup |
| gold board-fit (wordsfit) | 415 ideas re-placed on boards | measures the timestamp join |
| his transcripts (Drive naroditsky-transcripts, 44 batches + games file) | his narration with times | opening boards; later the big set. Reference only: never committed, shipped, or read by the app |
| tagged corpus (320 videos, 18,368 ideas) + video bank (438 videos) | ideas with time/squares/moves; boards with time | the big set (step 5) |
| voice register, DNA outline, dnaRules, hisVoice | how he says things | the composer and flow joins (step 4) |
| old bar fit (AUC 0.677) + fit scripts | | baseline; code reused |
| voiced corpus | our rewrite of his ideas | NOT used (David: transcripts are more precise) |

## 4. Method (industry standard)

Content selection, the same problem as summarization and sports commentary:
score each fact on a board -> select a few, dropping repeats -> order them -> word them (our
renderer, then flow joins). Scoring is a small ranking model trained per board (logistic regression
vs gradient-boosted ranking; keep the winner). A Kiddo-style fused ranking is the no-training
baseline. No language model at runtime.

Features per fact: its kind and computer; its ROLE IN THE DECISION (about the move played, the best
move, a refuted try, their threat; on the line separating the top moves; explains the gap); the board
(swing, gap best->played, gap top-1->top-2, phase, material, decided game); novelty (said already
this game? same family last board?); stakes; seat; register.

## 5. Steps

Step 1 - the matcher (starts tonight). For each gold idea, find the fired fact on its board that
expresses it (same board, or the line board from his moves; concept map; squares; moves named).
Checked against the hand keys of videos 1-3 first, then 4-6. Deliverable: the matcher's accuracy.
If it is low, I say so and why before anything is built on it.

Step 2 - walk and label all 37 gold videos on the existing reads, recording every fired fact on every
board, labelled by the matcher. Free output: the computer-gap list (every gold idea no fact matches,
ranked by how often he says that kind) = the mirroring's build list.

Step 3 - first trained decider. Train on gold, test on the keyed videos, rotate. Selection and order
fitted together. Against both baselines: coverage / choice / extras / lead per held-out video, and
say-rates per kind against his-rates. Answers the Dec 4 question: does a fact's role in the decision
beat its type alone?

Step 4 - composer. His order (from gold times) as a learned ranking; then flow joins; 1-2 human
lines a game.

Step 5 - the big walk (David's rule): only once mirroring reaches 95% on new videos with no new
builds, so the walk records the computers we will ship. ~280 videos from transcripts + bank at app
depths; several sessions; labelled by the proven matcher; retrain; test on the clean videos.

Step 6 - final run. App depths, iOS Simulator on David's Mac, move-to-narration timing, and the three
held-out videos touched for the first time.

## 6. Risks

- Coverage caps everything; step 2's gap list aims the mirroring at what he says most.
- The matcher can match the topic and miss the reason; the hand keys catch that; the WHY rule stands.
- Depth: steps 1-3 run on depth-12 reads to choose the method; real numbers come at app depth.
- Leakage: split by video; report per opening family.
- Register mix: Learn and Review fitted apart, so Learn never learns review talk.
- Six clean videos is a small test; the three held-out videos give the last word.
