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

## 10. The new measure and the rule decider (David 2026-12-16 11:09 PM: match his STYLE, not his sentence)

Measure (no sentence matching): his MIX of idea kinds (his-rates.json), his AMOUNT per board by phase
(1.7 / 2.4 / 1.2 from the 37 gold games), RELEVANCE (said only when its computer fires live),
MUST-SAYS (a real mistake is always addressed), TRUTH gate. Scripts: /home/claude/fit/two/style*.py.

| 5 keyed videos, today's code | today's coach (no key) | rule decider v3 |
|---|---|---|
| amount | 15.5 points a board | 1.5 (he ~1.6) |
| mix distance from his (0 = same) | 46% | 36% |
| real mistakes addressed (loss >= 1 pawn) | 24/43 | 43/43 |

## 11. Teaching research the decider follows (David 11:15 PM: "go with the research on why … add any other good research on chess teaching")

1. **The why is the strongest thing a coach says.** Explanation feedback beats right/wrong and beats the bare answer
   (meta-analysis, Van der Kleij et al. 2015: elaborated 0.49 vs correctness 0.05 vs correct answer 0.32); explanation
   transfers to new problems where the bare answer does not (Butler, Godbole & Marsh 2013); the gain is largest for
   weaker learners. RULE: every point the coach speaks carries its why; a point with no reason is not said.
2. **Feedback where there is no difficulty goes unused.** RULE: the move's why is said where the move matters
   (a decision, a mistake, a threat or its answer, a plan step); an obvious move (recapture, book move already
   explained, forced reply) gets none. This is what keeps the amount at his ~1.6 a board.
3. **Experts see meaningful patterns novices miss** (de Groot; How People Learn ch. 2). RULE: name the pattern
   (the motif, the structure, the plan) when one is on the board, not only the move.
4. **Strong players test their candidate moves by trying to refute them** (Cowley & Byrne 2004). RULE: the
   tempting move and why it fails (his "why-not", 6% of his ideas) is a first-class kind, not filler.
5. **Cognitive apprenticeship: make the expert's thinking visible, scaffold, then fade** (Collins et al.).
   RULE: think out loud (the Learn door), hints climb a ladder (MISTAKE-LADDER.md, parked), and a skill the
   student has proven goes quiet (the heat map's green).
6. **Self-explanation and prediction build principled understanding in chess novices** (de Bruin 2006).
   For later: the ladder asks before it tells.

## 12. CORRECTION 2026-12-16 11:20 PM CT — the mix numbers in §10 are retracted
Mapping OUR sentences to HIS idea kinds is unreliable: my hand map agrees with the gold kind on 23% of the 857
hand-keyed links; a map learned from the links, held out by video, 21%. So "mix distance 46% -> 36%" is not
trustworthy. Still standing (they do not use the map): amount 15.5 -> 1.5 points a board (he ~1.6), real mistakes
addressed 24/43 -> 43/43. His own mix IS solid: gold-37 (built word by word from his transcripts) matches the
430-video estimate within 1-3 points.
FIX (system change): every computer DECLARES which of his kinds a sentence teaches when it writes it (required
field), checked against the hand keys before any mix number is reported again.

## 13. His mix, measured in OUR vocabulary (2026-12-17 9 AM CT) — replaces the declared-kind plan
His gold kinds cannot be read off our sentences: held out by video, mapping our claim types to his kinds is no
better than always guessing the commonest kind, even with his kinds merged into 5 groups (37% vs 38%). The same
try-line verdict carries his "evaluation", "plan" or "why-not". So a declared his-kind per computer would fail the
same way. Instead his mix is measured in OUR vocabulary: for each of his keyed ideas, the role of the move the
carrying sentence is about (played / other move / reply / none) x the claim type (move job, try verdict, try
tactic, try plan, tempting, standing, plan, weakness, opening, line tactic). Held out by video (4 train, 1 test):

| | today's coach | rule decider |
|---|---|---|
| amount a board | 15.5 | 1.5 (he 1.6) |
| distance from HIS mix on the held-out video | 45% | 35% |
| real mistakes (loss >= 1 pawn) answered with why the move failed | 9/43 | 41/43 |

The floor: one of his videos differs from his other four by 34% on average, so 35% is about as close as his own
videos are to each other. Still off: the move's job is said more than he says it (42% vs 22% on PmStO). 5 videos is
small; the number firms up as keys 4-6 are built. Scripts: /home/claude/fit/two/decide5.py.
