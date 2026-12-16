# Map check: 1671V8LrEwk, second independent pass (2026-12-16)

Method, as in the 6si check: I read every record against the transcript (all 20 chunks, live and review, end to end). For each record I checked whose idea it is against the side to move, replayed every board, re-read every hasWhy and set-aside, and searched the transcript for ideas with no record. `selfcheck.py` re-verified every screen claim against the frame reads.

## What the second pass changed

- **Boards.** #25 (the x-ray), #41 (rooks to the centre), #51, #52 and #90 (the queenside plan, the a5 knight, the rooks) had White's next move attached as their `move`. Each is about Black's position on the board he speaks on, so they now sit on that board with no move. #47 and #63 changed from "White's move, then a threat" to the board itself, with the black move checked as legal for the side not to move.
- **hasWhy re-read.** #41, #54 and #61 were marked as carrying a reason. He gives none (the rooks "to the centre", the "annoying" queen, the e-file "first"), so they are now hasWhy:false, with the reason to compute from the board in the note.
- **Missed ideas.** Added #98 (Black is already a pawn up after …Nxe4), #99 (a3 hits the b4 bishop, so its square needs care), #100 (the second rook to e8 too), #101 (his pace, set aside) and #102 (the end of the Rosentalis example, set aside). The first pass had already added #94–#97.
- **Fixed facts.** #15 named the b4 bishop as White's; it is Black's. #30 said d4 was empty; Black's knight stands there. #57 claimed two black guards of d5 after …Bf5; there is one (the c6 pawn), and the record now also proves Qxd5 …cxd5.
- **Wording.** Two gists shared six words with his captions and were reworded (#14, #52).
- **Engine reads added** for the moves he names but the first sweep did not score: …Nxc3 on board 15, …Bc5 and …Bf5, …d5 on board 23 (this gave the new flag on #31), …h6, …h5, …d4 and …Nb3.
- **Checked and kept.** Every mapped board is the board its words describe. Near the end the bank trails his words by about 40 s (h5 and d4), so #68 and #69 are not screen-confirmed; their boards are fixed by game order. The 9 Rosentalis records stay set aside under David's 2026-12-07 ruling and are listed for his call. The whose mismatches left against the side to move (#23, White's Nf3 answered by Black's …Re8+) are tries for the other side, so they are right.

## David's rulings (2026-12-16, applied after the second pass)

- Rosentalis–McNab example (#77, #78, #79, #86, #87, #94, #95, #102; #88 too): stays set aside.
- #46 and #96 mapped on what-if boards (new `whatif` kind with `whatifChange`), each legal, engine-checked, and verified by `selfcheck.py`.
- #60 stays mapped as read.
- #6, #8, #82 and #55 mapped as board ideas, using the masters database, the opening database and the engine on their boards. #82 gained a flag.
- Still set aside: #3, #32, #75, #80, #81, #85, #88, #91, #92, #97, #101.

## Result

103 records: 84 mapped, 19 set aside, 0 unmapped. 76 mapped boards are screen-confirmed. Self-check 0 failures. Six-word guard 0 hits.
