# Map of 26ZXZEiudhA: summary (2026-12-16, UTC)

Video title: *Grandmaster Naroditsky | Chess Speedrun | rated 2210*. He plays White (the student). Benchmark game, 61 plies: SenseiDanya (2216) – CrackrazorATM (2233), 5+0, chess.com 6017287136. Scandinavian with …Qd6; White plays h3, a4, Ne2 and b3, reroutes the knights to e5, and after …f6 and …Qf4 wins the e6 pawn with Rxe6 and traps the queen with g3; Black resigns after 31.Nxd7 (gold: game ends t≈535 s). Review of this game t≈540–965 s, including his 2015 game against Jakovenko. Then a second game (chess.com 6017411483, a Modern Defence, he plays Black, t≈979–1553 s, reviewed to ≈1886 s).

Map: `audit-reports/map--26ZXZEiudhA.json`, 194 records. Ids 0–191 are the gold ideas (`data/danya-gold-transcript/26ZXZEiudhA.json`) in its order. Ids 192–193 are ideas in the transcript the gold lacks (`added`, `tEstimated`). Sources and checks in `audit-reports/map-src-26ZXZEiudhA/`: `recs_a.py` (live game) and `recs_b.py` (review and second game) hold every record, `build.py` replays and proves them, `engnotes.py` + `eng1.jsonl` hold the engine reads (Stockfish d18, multipv 3, all 61 game boards + 20 try lines), `selfcheck.py` replays the finished map from the game record alone and re-verifies every screen claim, `qg.py` is the six-word guard. Human lines: `audit-reports/human-lines-map--26ZXZEiudhA.jsonl` (4).

## Counts

- **Mapped (board proven): 98.** By board kind: game boards 82, general ideas tied to the board he says them on 16. No line or what-if boards: every try (Re4, Nxa6, Nfe5, …c5, Bb3 …Na5) is played from a game board as `move`/`then`, as in the earlier maps.
- **Set aside: 96.** Off-board: other game 85 (the second game of the video 78; the Jakovenko 2015 game 7), what-if about a different position 4, remark 5, judgement 1, off-board: clock 1.
- **Unmapped: 0.** By the map's rules the video is **100% mapped: 194 of 194** (192 of 192 gold ideas).
- **hasWhy:false: 18** (#2, #11, #12, #13, #15, #20, #25, #29, #30, #35, #37, #39, #45, #49, #68, #88, #182, #193). Each note carries the reason to be computed from the board where one exists.
- Whose idea (mapped): student 73, opponent 25. 29 records are marked `continues`.

## How sure the boards are: screen-confirmed

- **80 of 98 mapped boards are screen-confirmed**: the idea board, before or after the named move, is a board read off the video frames within 30 s (the bank timeline's frame reads, gold `set from screen` / `match` reads, gold analysis-line screen reads). `selfcheck.py` re-verifies all 85 screen claims, 0 failures.
- **Not counted as frame reads:** the bank's boards marked `recovered` (rebuilt from the game record with interpolated times, which run ~40–120 s ahead of his words for plies 42–61). The bank's frame reads at 373, 388 and 426 s are taken as they are: 373 s shows the rook on e4 (a board that never occurred); 388 s and 426 s show the game placements of plies 44 and 46 with the wrong side to move. So #53, #54, #58, #71 are words+game-order.
- **The 18 without a frame read:** #46, #53, #54, #58, #71, #74, #76 (live, fixed by game order), #70, #79, #80, #87, #88, #89, #96, #99, #100, #166, #183 (review, replayed from the moves he names).

## Readings to check first

- **#53 / #71:** the gold put #53 on Re4 because a frame read showed the rook on e4. The chess.com record has 22.Rxe6 straight from e1, and his words at that moment are that White takes the pawn: #53 sits on Rxe6. #71 (he expected …Bf7) sits on the board after Rxe6, where …Bf7 hits the rook; the gold had it as a defence to Re4. #101 (Re4 does not trap the queen, it has d6) is a viewers' try and sits on Re4 from board 42; the engine agrees (…Qd6, −0.28).
- **#57:** he says Black must give the queen for two pieces on the g3 board (45), before Black finds …Nc3; kept there. #59 (…Nc3 saves it at a cost) and #58 (ignore …Nc3, take the queen) follow.
- **#60:** the two loose knights are d1 and e7 (not d5); both are attacked by the a1 and e6 rooks.
- **#58:** the gold's …Qxg4 detail is dropped (g4 is guarded by h3); the record keeps 'ignore …Nc3, take with gxf4'.
- **#192 (added):** he calls the game prophylactic (h3, a4); **#193 (added):** in the review he says the c5 knight had no other good square than d3.

## Where the engine disagrees with him (`checkerFlag`, 12)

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
- #161: d18's best move here is Nxa6 (+0.85): after …Bc8, Bxd5 exd5 Nxc7 is +3.26 and after …Rdc8, +1.80. The knight is not stuck

Where the engine agrees, the `engine` field says so: #11 (O-O best), #12, #13/#15 (Bg5 over Be3), #24/#25/#27 (b3 best +0.81), #32/#33 (Re1 best), #36 (Ne4 best), #37/#38 (Nc5 need not be rushed, …Bc8 best answer), #53 (Rxe6 +3.31), #55 (g3 +5.24), #58 (gxf4), #60/#61 (Nge5 +5.14, Rxd1 +4.22), #65 (Bc4), #66 (Rd7), #101 (Re4 …Qd6), #104 (c4), #183 (Nxa6 …Bc8 Bxd5 +3.26).

## Set-asides, one line each (for David to rule)

Rule used, as in the earlier maps: an idea with a real board half in this game is mapped; set aside are popularity/history remarks, verdicts with no board reason, clock advice, what-ifs about a position his words do not fix, and ideas about another game.

**About this game or general (18):**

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
- #163 (off-board: other game): There, …f6 weakened e6 although a bishop seemed to guard it.
- #164 (off-board: other game): There, two pawns up against scattered black pieces, White was winning.
- #165 (what-if about a different position): In that earlier-…f6 case, no direct pawn win: just centralise the queen.
- #184 (what-if about a different position): In that earlier-…f6 case, Re4 would allow a knight fork on c3.

**The video's second game, chess.com 6017411483, Modern Defence (78).** Set aside because it is not the benchmark game, so no board of this game can carry them. Many have a board on screen (the bank and the gold hold frame reads of that game); if David rules to map them, they need that game's record as a second board source. Several are general principles said during that game (#118, #128, #130, #131, #139, #153, #155–#158, #167, #168, #173, #175, #177).

- #105 (t 979.8): Modern: give White the centre, then snipe at it with pieces and pawns
- #106 (t 1006.3): Hypermodern play still requires completing development
- #107 (t 1017.4): With White's Bc4 and Nc3, ...Nxe4 then ...d5 regains the piece and equalises
- #108 (t 1038.1): Bxf7+ is popular but gives Black the f-file and the bishop pair
- #109 (t 1047.0): Bxf7+ does weaken Black's kingside a little
- #110 (t 1054.6): White's knight eyes g5 and the weak e6 square
- #111 (t 1072.2): ...h6 weakens the kingside, but stopping Ng5 comes first
- #112 (t 1082.2): ...d5 grabs the centre and drives the knight from e4 for good
- #113 (t 1088.6): ...d5 weakens e5, but the knights cover it and ...e5 can follow
- #114 (t 1098.1): Don't kick the c5 knight with ...b6; it would help him
- #115 (t 1106.2): Develop ...Nc6 and bring the queen to guard e5 more
- #116 (t 1123.7): Against unorthodox openings players blunder more; try the Modern at this level
- #117 (t 1132.8): After ...Qd6, ...b6 evicts the knight since d3 is covered
- #118 (t 1141.4): Even a piece up, finish developing before anything else
- #119 (t 1160.2): Keep an eye on the stranded rook; it has e4 and is defended
- #120 (t 1167.1): White's b3 knight is a sitting duck for the a-pawn
- #121 (t 1183.4): If White plays a4 himself, he weakens his queenside for us
- #122 (t 1167.1): Push ...a4-a3, drive the knight to a1, and lift the rook via a5-b5
- #123 (t 1213.7): With several captures available, check the tactics carefully
- #124 (t 1220.5): Taking with the knight works: ...Nd3+ wins the queen if Qxf4
- #125 (t 1228.6): Always consider the move that looks impossible; spend 10-15 seconds on it
- #126 (t 1238.8): A piece up, a queen trade suits Black; otherwise win another pawn
- #127 (t 1256.6): Put the bishop on f6 to keep the long diagonal
- #128 (t 1264.6): Even with queens off, keep attacking
- #129 (t 1283.3): ...c5 first stops the knight reaching d4 before ...a4
- #130 (t 1307.9): Prophylactic moves are the oil that runs the machine
- #131 (t 1317.0): Take away the opponent's retreat squares in advance when you can afford it
- #132 (t 1330.0): If White plays b3 he concedes c3 and his position collapses
- #133 (t 1338.0): Gather the data first: the bishop hangs and has few squares
- #134 (t 1349.0): A rook check pins his knight, so our rook is not hanging
- #135 (t 1377.5): ...c4 is a good trade: attack kept and the c-file opens to c3
- #136 (t 1394.2): ...Rc8 forces his rook passive; then just collect pawns
- #137 (t 1402.2): Endgame: turn on the vacuum cleaner, pick up the weak pawns
- #138 (t 1430.5): Targets: the f5 pawn just created and the h-pawn
- #139 (t 1440.5): In such endgames the ultimate goal is a passed pawn
- #140 (t 1447.6): Ignore his threats; the h-pawn runs too fast to be stopped
- #141 (t 1478.6): Don't be cavalier: still check whether he threatens your rook
- #142 (t 1520.5): Use a tactic to lure his king to c3, a checkable square
- #143 (t 1552.1): Then promote with check and finish with a ladder mate
- #144 (t 1578.4): Seeing Bc4 and Nf6, connect the dots: ...Nxe4 breaks his centre
- #145 (t 1599.4): Vs Bd3, take on e4, then ...Nd7-c5 hits the pawn; Black fine
- #146 (t 1646.9): Without ...h6, Ng5-e6 forces Black to give up the light bishop
- #147 (t 1639.8): A GM might just develop; ...h6 was to show prophylaxis
- #148 (t 1663.9): ...d5 after c3 sends the knight to a worse square
- #149 (t 1690.5): Not ...g5: too many kingside weaknesses
- #150 (t 1710.1): Ng5 with tempo on the rook would gain White time over e6
- #151 (t 1132.8): ...Qd6 controls e5 and stops Bf4, which would give two pieces for a rook
- #152 (t 1739.5): ...Qd6 also prepares ...e5, dissolving the weakness
- #153 (t 1749.2): At this level tempo and concreteness decide: right concept, wrong execution
- #154 (t 1758.6): ...Nxc5 was key: Qxf4 runs into ...Nd3+ discovering on the queen
- #155 (t 1777.5): Point counts (6 vs 5) miss that two pieces beat a rook in the middlegame
- #156 (t 1786.3): With nothing else left, a rook often beats two minors: it vacuums pawns
- #157 (t 1822.1): Before a move, ask where his piece goes next and take that square first
- #158 (t 1851.8): To judge a trade, weigh whether your piece beats his
- #159 (t 1868.1): Keeping the dark bishop on the long diagonal won the game
- #160 (t 1885.5): ...Rxc3 works because the bishop controls c3
- #167 (t 989.0): Hypermodern: let White take the centre, then attack it from a distance
- #168 (t 1017.4): Whenever you see Bc4 plus Nc3, think of the ...Nxe4, ...d5 trick
- #169 (t 1038.1): The Bxf7+ in-between move is common but not good for White
- #170 (t 1063.2): Stopping the knight reaching g5 matters more than a slight kingside weakening
- #171 (t 1098.1): White Nc5 is good since it can swing back to d3
- #172 (t 1098.1): ...b6 now would only help White; just develop with ...Nc6
- #173 (t 1149.9): Even a piece up, play precisely and complete development
- #174 (t 1191.1): Rook can lift via a5 to b5
- #175 (t 1206.6): Several ways to capture: put on the tactical hard hat and check each
- #176 (t 1283.3): ...a4 at once lets the knight settle on d4
- #177 (t 1276.4): Prophylaxis keeps the whole plan running smoothly
- #178 (t 1552.1): King on a checkable square lets us promote with check
- #179 (t 1618.0): Black liquidates White's centre and is fine; that is why ...Nxe4 is good
- #180 (t 1628.6): ...h6 was played to deny the knight g5
- #181 (t 1730.7): Bf4 would allow a capture netting two pieces for a rook
- #185 (t 1115.8): White's Bf4 simply hands the f7 rook a free bishop
- #186 (t 1149.9): ...Bf5 is a perfectly sound developing move here
- #187 (t 1198.5): Chasing the bishop with g4 or g3 just drops White's f3 knight
- #188 (t 1256.6): Bishop to f6 or d6: both fine, the choice hardly matters
- #189 (t 1386.4): ...c4 may not be the most precise, but Black stays completely winning
- #190 (t 1413.1): After White's Re3, ...g5 fixes the f5 pawn as a lone target
- #191 (t 1608.2): The Pirc move order often transposes into this Bd3 setup

## Self-check

- `selfcheck.py` replays every record from the game record alone: `from.fen` is the game position, line/move/then are legal (check and mate marks verified), every `checks` token holds, every `screenConfirmed` claim is backed by a frame read of that exact board within 30 s (recovered boards excluded). **Result: 194 records, 0 failures.**
- Six-word guard against his captions: **0 hits** (one gist reworded to get there).
