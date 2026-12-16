# Map of 26ZXZEiudhA: summary (2026-12-16, UTC)

Video title: *Grandmaster Naroditsky | Chess Speedrun | rated 2210*. Two games, both mapped (David, 2026-12-16: include the second game).

- **Game 0 (benchmark game), he plays White:** SenseiDanya (2216) – CrackrazorATM (2233), 5+0, chess.com 6017287136, 61 plies. Scandinavian with …Qd6; h3, a4, Ne2 and b3, knights rerouted to e5; after …f6 and …Qf4, Rxe6 and g3 trap the queen; Black resigns after 31.Nxd7. Live t≈8–535 s, review t≈540–965 s (including his 2015 game against Jakovenko).
- **Game 1 (second game), he plays Black — student seat b:** MiguelMejiaE (2197) – SenseiDanya (2224), 5+0, chess.com 6017411483, 88 plies, a Modern Defence (…Nxe4, Bxf7+ …Rxf7, Bf4?? …Rxf4, a won endgame, ladder mate 44…Rh3#). Live t≈979–1553 s, review t≈1578–1886 s. **Source:** api.chess.com monthly archive (senseidanya, 2020/12), the game's PGN with clocks; every move legal (python-chess); all 88 bank boards of that game agree with it. Stored as index 1 under 26ZXZEiudhA in `data/danya-build-benchmark-r1/clocks.json` (wt-r1, commit 8bf430d4, with `studentSeat: 'b'` on the game entry); bench engine reads (extra-reads.py `reads`, depth 12, MultiPV 5) for its 88 non-mate boards in `reads-extra.jsonl`. **The seats file holds one seat per video: game 1's student seat is b.**

Map: `audit-reports/map--26ZXZEiudhA.json`, 194 records. Ids 0–191 are the gold ideas in its order; 192–193 are added (`added`, `tEstimated`). Every board carries `board.game` (0 or 1) and `board.from.game`. Sources in `audit-reports/map-src-26ZXZEiudhA/`: `recs_a.py` (game 0 live), `recs_b.py` (game 0 review, Jakovenko, what-ifs), `recs_c.py` (game 1, specs start with `2/`), `build.py`, `engnotes.py` + `eng1.jsonl` (Stockfish d18, multipv 3: all 61 boards of game 0, 23 boards and 14 lines of game 1, 20 lines of game 0), `selfcheck.py`, `qg.py`. Human lines: `human-lines-map--26ZXZEiudhA.jsonl` (4).

## Counts

- **Mapped (board proven): 175.** Game 0: 98; game 1: 77. By board kind: game 130, line 6, general 39.
- **Set aside: 19.** Other game (Jakovenko 2015) 7, what-if about a position his words do not fix 4, remark 6, judgement 1, clock 1.
- **Unmapped: 0.** **100% mapped: 194 of 194** (192 of 192 gold ideas).
- **hasWhy:false: 23** (#2, #11, #12, #13, #15, #20, #25, #29, #30, #35, #37, #39, #45, #49, #68, #88, #125, #128, #147, #182, #188, #191, #193).
- Whose (mapped): {'opponent': 38, 'student': 137}. 68 records are marked `continues`.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Two games, each with its own play and review; `sectionGame` gives the game.
- **Game 0:** play to **535 s**, review 535–970 s. Evidence: gameEndsAt 535 (Black resigns after 31.Nxd7); the review opens at about 540 s.
- **Game 1:** play **970–1553 s**, review after 1553 s. Evidence: the second game's first move is in the bank at 979.0 s, and the 965–979 s talk introduces it. The mate …Rh3# is in the bank at 1552.9 s, where he says good game. The gold's secondGameEndsAt is 1565; no idea falls between 1553 and 1565 s.
- Counts by game: game 0 has 80 play and 36 review; game 1 has 58 play and 20 review.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 138 | 132 | 6 | 0 |
| review | 56 | 43 | 13 | 0 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## How sure the boards are: screen-confirmed

- **133 of 175 mapped boards are screen-confirmed** (game 0: 80; game 1: 53). `selfcheck.py` re-verifies every screen claim, 0 failures.
- Not counted as frame reads: every bank board marked `recovered` (rebuilt from a game record with interpolated times); that is all 88 bank boards of game 1, so game 1's screen evidence is the gold's frame reads only. The bank's game-0 frame reads at 373, 388 and 426 s are taken as they are (rook on e4; plies 44 and 46 with the wrong side to move).
- Without a frame read (fixed by the moves he names): game 0 [46, 53, 54, 58, 70, 71, 74, 76, 79, 80, 87, 88, 89, 96, 99, 100, 166, 183]; game 1 [114, 117, 118, 126, 131, 139, 140, 141, 144, 145, 148, 149, 150, 151, 154, 155, 156, 157, 158, 159, 172, 178, 179, 191].

## Readings to check first

- **#53 / #71 (game 0):** the gold had Re4 from a frame read; the record plays 22.Rxe6 from e1 and he says White takes the pawn, so #53 sits on Rxe6 and #71 (…Bf7 expected) after it. #101 (Re4 does not trap the queen) is a try on board 42.
- **#60:** the loose knights are d1 and e7. **#58:** the gold's …Qxg4 detail is dropped.
- **#124 / #154 (game 1):** the gold and the caption say …Nxc5; on the board the capture is 16…Nxe5 (board 31), after which Qxf4 runs into …Nd3+ uncovering the d6 queen on f4. Moved there.
- **#151, #152, #181, #149, #150, #153, #155, #156 (game 1 review):** he explains …Qd6 on the board where White plays Nd3 instead of Bf4 (the screen line Nd3 …Qd6); these sit on that line board (from board 20). In the game Bf4 came at once (#185).
- **#146:** without …h6, the knight trip is shown on the screen line …d5 Neg5 …Rf8 Qe2 (from board 15).
- **#145 / #191:** the Pirc-order Bd3 set-up is not a board of this game; mapped as a line from board 10 with Bd3 instead of Bc4. On that board the …Nxe4 trick fails (engine), see flags.
- **#178 / #143:** the promotion 39…h1=Q is not a check; the record has …Rc1+ drawing the king to d2 first, then promotion and …Qd1+ (gists say so).

## Where the engine disagrees with him (`checkerFlag`, 18)

- #5: d18 sees no trouble holding the pawn after d5 (+0.84, close to the best move); the game's h3 is less (+0.42)
- #30: Not equal choices for d18: Bd2 +0.84, Bxe7 +0.28
- #41: d18's best move here is Nxa6 (+0.85): after …Bc8, Bxd5 exd5 Nxc7 is +3.26 and after …Rdc8, +1.80. The knight is not stuck
- #42: After Nd3, d18 gives Black …Nc3 (Qc1 …Qxc1) at -0.40; Black played …Nce7 instead
- #58: The gold's specific capture (…Qxg4) is not on the board; g4 is guarded. Kept: ignore …Nc3 and take the queen
- #72: …Qxb2 is no real problem in that line: after Bb3 …Na5 Ba2 …Qxb2, d18 gives Bd2 +1.78 for White. b3 is still the best move (+0.81)
- #84: After Nd3, d18 gives Black …Nc3 (Qc1 …Qxc1) at -0.40; Black played …Nce7 instead
- #85: The worry was unfounded: after Nfe5 …b5, Bxd5 is +3.57 for White (d18)
- #86: d18's best move here is Nxa6 (+0.85): after …Bc8, Bxd5 exd5 Nxc7 is +3.26 and after …Rdc8, +1.80. The knight is not stuck
- #89: …f6 cost about 0.8 (+0.42 to +1.23); the move that lost was …Qf4 (+3.54 against +1.29 for …Qh5)
- #103: …c5 and …c6 give the queen squares but White stays winning (+4.12/+4.69, d18); the gold's note of a Black resource …fxg4 does not hold
- #108: d18 rates Bxf7+ as White's best move here (+0.09, Nxe4 -0.14): it is not a mistake, just no advantage
- #132: b3 is White's best try by d18 (-4.45 against -4.83 for the game's g4): it does not make the position collapse, Black just stays winning
- #145: On this board the trick fails: after Bd3 …Nxe4 Nxe4 …d5 the knight retreats and White keeps the piece (+4.11, d18); his line comes from a Pirc position the game never reached
- #146: In the line he shows (…d5 Neg5 …Rf8 Qe2) d18 gives Black the better game (-0.88): the knight's trip is not a real danger there
- #150: On this board the h6 pawn guards g5: Ng5 would lose the knight to …hxg5
- #161: d18's best move here is Nxa6 (+0.85): after …Bc8, Bxd5 exd5 Nxc7 is +3.26 and after …Rdc8, +1.80. The knight is not stuck
- #169: d18 rates Bxf7+ as White's best move here (+0.09, Nxe4 -0.14): it is not a mistake, just no advantage

Where the engine agrees, the `engine` field says so (game 1 examples: …Nxe4 best #144, …b6 #117, …Bf5 #186, …Nxe5 #124, …Bxe5 #126, Bf6/Bd6 equal #188, …g5 within 0.1 #190, …c4 not the most precise #189).

## Set-asides, one line each (for David to rule)

- #1 (remark): …Qd6 is a sound, recently popular branch of the Scandinavian.
- #8 (judgement): White did not want the bishop on b5 anyway.
- #19 (remark): a4 against …b5 is a common idea at grandmaster level.
- #69 (remark): The …Qd6 Scandinavian has become popular lately.
- #77 (off-board: clock): Low on the clock: keep the choices simple and play fast.
- #78 (remark): The …Qd6 Scandinavian now even has a book of its own.
- #90 (remark): Learn to spot mistakes you once made yourself in formative games.
- #91 (off-board: other game): He made an almost identical …f6 mistake against Jakovenko in 2015.
- #92 (off-board: other game): There, chasing a knight with …f6 weakened his e6 pawn.
- #93 (off-board: other game): There, the bishop guarding e6 had two heavy jobs at once.
- #94 (off-board: other game): There, Nxc6 and then Qxe6 wins pawns and the bishop.
- #95 (off-board: other game): Even his 2700-rated opponent missed the overloading shot there.
- #97 (what-if about a different position): Had …f6 come at another moment, e6 could not be won at once; White would centralise instead.
- #98 (what-if about a different position): In that case a queen trade after …Nc3 would not be bad for White.
- #116 (remark): Against unusual openings players err more; at this level the Modern is worth trying.
- #163 (off-board: other game): There, …f6 weakened e6 although a bishop seemed to guard it.
- #164 (off-board: other game): There, two pawns up against scattered black pieces, White was winning.
- #165 (what-if about a different position): In that earlier-…f6 case, no direct pawn win: just centralise the queen.
- #184 (what-if about a different position): In that earlier-…f6 case, Re4 would allow a knight fork on c3.

## Self-check

- `selfcheck.py` replays every record from the game records alone (game 0 or game 1 by `board.from.game`): `from.fen` is the game position, line/move/then are legal (check and mate marks verified), every `checks` token holds, every `screenConfirmed` claim is backed by a frame read within 30 s. **Result: 194 records, 0 failures.**
- Six-word guard against his captions: **0 hits** in the map and this summary.
