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
