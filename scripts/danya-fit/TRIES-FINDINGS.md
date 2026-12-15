# Which lines he explores — first measurement (2026-12-15, 37 training videos, held-out untouched)

Data: 2,112 try ideas on game boards; the try move could be placed for 1,045 (the rest name only the reply); 621 boards with engine reads, 872 discussed tries. Club popularity (Lichess 1400–1800) only on 41 boards (rate-limited, and most middlegame boards have no data).

- HOW MANY: on a board where he discusses a try: one 71%, two 20%, three or more 9%.
- WHEN: he discusses a try on about 1 in 3 boards he speaks on. Flat against the engine gap best-to-second (33/31/35/29%), slightly less in decided games (25% vs 35%).
- WHICH (chance a candidate is discussed): the move actually played 45% vs 10% for any other; engine best 33% (51% when also played); capture 27%; attacks a bigger piece 25%; check 18%.
- NOT eval closeness: the gap to the best move has no effect (13/13/11/12% across 0–200cp; fitted weight 0.0). The cap's "second only if within 50cp" is not his criterion.
- Club popularity (41 boards, thin): >=40% of club games 36%, 15–40% 27%, 5–15% 13%, <5% 6%.
- 47% of his discussed tries are none of played / best / capture / check / attack — unexplained by these features.
- Model (logistic, leave-one-video-out): AUC 0.61; its top pick is a move he discusses on 39% of boards. Weak: no clean rule yet.

Next to test: "what a player of the student's level would play" (the app's humanMove model) as the feature for the unexplained half; label the try move on the 1,067 ideas where it is not named.

# Does he explore the "most human reply"? (2026-12-15, Builder A)

Feature: the app's own human-move model (`src/services/humanMove.ts`), P(move) for every legal move, from one Stockfish read of all legal moves at depth 10 (the depth the model was fitted on). Reader `scripts/danya-fit/human-probs.ts` (reads saved per board, `/home/claude/fit/human/probs.jsonl`), refit `scripts/danya-fit/tries-human.py`. Same table as above: 621 boards where he discusses a try, 7,435 candidate rows, 872 discussed tries, 27 videos; held-out videos not opened. Rating 1500 unless said; 1200 and 2100 give the same picture (every number within ~2 points), so the level of the player barely matters to this question. The seat's real rating was not used (not in the table).

His discussion rate by how human the move is (rating 1500):
- by rank: the most human move 35.0% (n=574), 2nd 24.0% (n=537), 3rd 19.1% (n=461), 4th or lower 7.7% (n=5,863).
- by probability: >=30% 40.2% (n=311), 10–30% 27.4% (n=773), <10% 8.4% (n=6,351).
So a human-likely move is 4–5 times more likely to be discussed than an unlikely one. But the other way round it is weak: of his 872 discussed tries only 23.1% are the most human move, 47.9% are in the human top three, and 38.6% have human probability >=10%. More than half of what he explores is a move the model gives under 10%.

Model, leave-one-video-out (27 videos, 621 boards):
- base features (played, engine best, in the engine's top lines, capture, check, attacks a bigger piece, master popularity, gap): AUC 0.605; top pick is a move he discusses on 39.5% of boards.
- base + human probability: AUC 0.704; top pick right on 41.1%.
- human probability alone: AUC 0.631; top pick right on 34.1%.
- without the "played" feature (which is only known after the move): base AUC 0.613, top pick 31.6%; with human AUC 0.697, top pick 38.0%.
The human feature lifts the ranking of all candidates clearly (AUC +0.10) and replaces most of what "played" gave when the move is not yet known (+6.4 points of top pick), but it moves the top pick by only 1.6 points when "played" is in.

The unexplained 47% (410 of 872 discussed tries that are not played / best / capture / check / attack):
- 7.1% are the most human move, 26.6% are in the human top three, 19.0% have probability >=10%, 2.0% >=30%.
- the same plain candidates he does NOT discuss (n=5,308): 1.7% / 10.4% / 5.3%.
So the human feature picks out about a fifth to a quarter of the unexplained half (19–27%, against a 5–10% base rate); about three quarters of it (roughly 300 tries, 35% of everything he explores) is still explained by nothing in the table.

Answer to the question: no, not as a rule. "The most human reply" is a real signal (35% vs 7.7%) and belongs in the decider's ranking, but he explores the most human move on only about a third of the boards where one is offered, and most of his tries are not human-likely moves at all. What is still missing is probably what the try SHOWS (the idea or tactic it illustrates), which no feature here measures.

Limits: depth-10 reads; the try move is placed for 1,045 of 2,112 try ideas (the rest name only the reply), so "discussed" undercounts; ratings fixed at 1200 / 1500 / 2100, not the real players'.
