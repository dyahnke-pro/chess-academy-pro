# Map check: 6si_sctYAS0, second independent pass (2026-12-16)

Method, as in the 358 check: I read every record against the transcript (all 34 chunks, live and review, end to end), checked whose idea it is against the side to move, replayed every board, re-read every hasWhy and set-aside, and searched the transcript for ideas with no record. I verified every screen claim against the frame reads (`selfcheck.py`).

## What the second pass changed

- **Boards.** #26 moved from "board 13 + …Qb6 then a4" to board 13 alone (the idea is the a4 plan said on the b3 board, not a try of …Qb6).
- **Wrong or over-strong gist.** #19 said d4 was "no longer attacked", but the c6 knight still hits it. Now: no *pawn* hits d4. #70 named the e-file pin as the pin he means; now neutral, with both facts in the note. #117 gained his third reason (g4 can later drive a knight from f5). #118 gained "…h5 can hit the g4 pawn later". #152 gained a note that material is level and the extra pawn is c4 falling next.
- **inferredMoves cleaned.** #123, #124 and #137 had moves marked as implied (…Nge7, …Rd8, …Be7, …Nf6) that are in fact in the frame-read lines, so the marks were removed. Only #118 keeps implied moves.
- **Missed ideas.** Added #167 (Nimzowitsch's opponents mostly did not take on d4, set aside as history) and #168 (his summary verdict, set aside). The first pass had already added #162 to #166.
- **Human lines.** Added two (#69 the opponent's pace, #158 his repertoire habit), for 5 in total.
- **Checked and kept.** Every mapped board is the board its words describe. In this video the live bank equals the game at every second, so none moved for drift. Every set-aside fits the rule. The four hasWhy:false records have no reason anywhere in the video; each is noted "reason to be computed from the board". The "whose" mismatches against the side to move (15) are all ideas about the other side's try (for example #122, White's plan after …Rd8), so they are right.

## Coordinator review of the set-asides (2026-12-16)

Six set-asides moved to mapped as computable teaching points, each engine-checked at depth 18 (and against the masters or club database where the idea is about frequency): #21, #110, #139, #141, #143 and #155. #139 and #155 gained flags. The other 15 stay set aside.

## Result

169 records: 154 mapped, 15 set aside, 0 unmapped. 132 mapped boards are screen-confirmed. Self-check 0 failures. Six-word guard 0 hits.
