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
| — | Quiet lineTactics and squareReads to what is new on THIS board | noise | "Bxf7+ is the stock shot" said on board after board | [ ] |

Nothing here is cut as small talk (README locked rules): practical advice, habits,
history and principles all get built as triggered reads. The only valid exclusions are
false on the board / refuted by the engine, a board that does not exist, or not chess
teaching at all — each reviewed by hand and named.
