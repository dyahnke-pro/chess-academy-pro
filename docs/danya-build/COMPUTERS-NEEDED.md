# Computers still needed — from the 5-game rerun (2026-12-07)

Rerun of the 561 benchmark ideas the old run found with no computer, on the merged
build (`danya-build-computers-merged`), every one hand-judged on its board:
**15 covered, 11 partly, 535 still uncovered.** lineTactics and squareReads fire on
almost every board and cover almost nothing: noise to quiet, not coverage.
Facts: `audit-reports/danya-benchmark-facts-rerun.jsonl` (wt-merged).

A box is ticked only when the computer is built, hand-checked on a real board, AND the
rerun shows his ideas in its group covered (number covered / group size).

| # | Computer (the claim it makes) | His ideas | Examples | Done |
|---|---|---|---|---|
| 1 | Line verdict: what a line ends in, in words (dry/sharp, edge→extra piece, compensation for the pawn) | 70 | "Bxd2+ Nbxd2 d5 leads to a dry, colourless position"; "ample compensation for g2" | [ ] |
| 2 | Why-not compare: the tempting move vs the played one, by what each gives the opponent | 68 | "Bb6 lets the other knight reach d5"; "Bf5 looks natural but is the worse square" | [ ] |
| 3 | Move purpose: prophylaxis (denies a square or move), activation, reroute | 67 | "h5 stops Ng4 and kills counterplay"; "activate the queen with Qf6" | [ ] |
| 4 | Piece plan: a multi-move route to a target (bishop to d3 at the king, pile on a weakness) | 66 | "if …Na5 the bishop drops to d3 aiming at the king" | [ ] |
| 5 | Deep tactic on the engine line (2+ moves, discoveries, forced trades) — replaces lineTactics' noise | 50 | "White must trade queens or face a discovered check" | [ ] |
| 6 | Candidate weight: two moves within a margin, and what decides between them | 19 | "h6 also fine; in slower play Rfe8 first" | [ ] |
| 7 | Square quality for a piece (good square, swing-back, shut in) | 19 | "Nc5 is good since it can swing back to d3" | [ ] |
| 8 | Threat answer: what defuses their threat, and why it is enough | 19 | "Qe1 takes the sting out of …exd4" | [ ] |
| 9 | Trade judgement: favourable/unfavourable trade by what stays on the board | 13 | "No need for Nxd7: White's knight is good, Black's bishop bad" | [ ] |
| 10 | King safety: escape routes, castled king's real safety | 11 | "king's escape path is e8-d8-c7; cut it off" | [ ] |
| 11 | Weakness and pawn breaks: what a break or push weakens or prepares | 16 | "Re1 discourages the …e5 break"; "g6 weakens dark squares, irrelevant without a dark bishop" | [ ] |
| 12 | Endgame technique: runner vs threats, when to stop caring about pawns | 8 | "ignore his threats, the h-pawn runs too fast" | [ ] |
| 13 | Plan change: the structure changed, so the plan changes | 4 | "…f6 changes everything; drop the c3/Nbd2 scheme" | [ ] |
| 14 | Opening identity / transposition / history (games database) | 28 | "…g6 points to the King's Indian or the Grünfeld" | [ ] |
| 15 | Practical and habit (clock, practical difficulty, study advice) — only where a board trigger exists | 76 | "low on the clock: simplify and play fast" | [ ] |
| 16 | Principle triggers (a stated principle applied to this board) | 45 | "a rim pawn is a fair price for full central control" | [ ] |
| 17 | Prediction: their likely reply (engine top + most-played at the rating), "he hopes for X" = a tempting losing reply | 41 (40 videos) | "expects Black to take on g5"; "hopes Black misses and plays f6" | [ ] |
| 18 | Opponent read: strength from rating / accuracy / time used, "the opponent is starting to crumble" from the eval trend | 45 | "the opponent found many good defensive resources" | [ ] |
| 19 | Theory and popularity: main move, second most popular, how theoretical, out of book (games database) | 53 | "Bc5 is the second most popular move"; "a6 is more popular per the database" | [ ] |
| 20 | Self-assessment: his own move cost (inaccuracy, missed win, sloppy opening) from the engine | 38 | "admits he erred after …Ba8"; "calls his opening play sloppy" | [ ] |
| 21 | Game summary: the game's stages and turning points (locked → maneuvering → d-file → rook trap) | 10 | "the game passed through several stages" | [ ] |
| 22 | Clock: time used / left, speed-up advice from the clocks | 7 | "has to speed up, time is short" | [ ] |
| 23 | Engine-match / accuracy read (top-move match rate, accuracy score) | 20 | "c4 is the engine's top move and hard to find" | [ ] |
| 24 | Question to the student: a computed fact said as a question first (the composer's form) | 27 | "what drawback does c4 carry?" | [ ] |
| 25 | Story / famous game: a famous game in the database with this structure or pattern | 43 | "a rook-sacrifice theme like Pillsbury's game" | [ ] |
| 26 | Taste / style: his own repertoire record (how often he plays a line, his score in it) | 14 | "these positions suit his aggressive style" | [ ] |
| 27 | Analogy: a fixed phrase bank keyed to an idea (knight on a3 = passenger in transit) | 10 | "the king is the captain of the Titanic" | [ ] |
| 28 | Viewer questions answered (chat/question box): his chat questions on their board, answered with his idea — needs the caption extraction pass first | ? | "what if White answers the b5 plan with a4?" | [ ] |
| — | Outside the bar (David 2026-12-08): meta (87) never spoken; fragments (21) no claim | 108 | "refers to the speedrun format" | n/a |
| — | Quiet lineTactics and squareReads to what is new on THIS board | noise | "Bxf7+ is the stock shot" said on board after board | [ ] |

Nothing here is cut as small talk (README locked rules): practical advice, habits,
history and principles all get built as triggered reads. The only valid exclusions are
false on the board / refuted by the engine, a board that does not exist, or not chess
teaching at all — each reviewed by hand and named.

## Tagging check (2026-12-08)
All 10,751 ideas in the 41 merged videos carry a kind (none untagged). The 595 in
`other`/`unknown`/`try` were read by hand: 179 were chess ideas with the wrong kind and are
re-kinded (`sub: re-kinded`, old kind kept in `kindWas`; 27 of them are `move-only` = only
names a move). The remaining 416 stay `other` with a `sub` tag: meta 87, theory-popularity
53, opponent-read 45, story-history 43, prediction 41, self-assessment 38,
question-to-viewers 27, fragment 21, cheat-analysis 20, taste-style 14, analogy-joke 10,
game-summary 10, clock 7. Rows 17–27 above are built from these.
