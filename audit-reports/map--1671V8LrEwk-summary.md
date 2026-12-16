# Map of 1671V8LrEwk: summary (2026-12-16, UTC)

Video: *The Italian Game | The Sensei Speedrun*. He plays Black (the student). One game, 56 plies: Bizcreeper (1175) – SenseiDanya (970), 10+5, chess.com 33116376041. The line is the Italian with …Bc5, c3 …Nf6 d4 exd4 cxd4 …Bb4+ Bd2 and the side line …Nxe4. White gives up two pawns, then the exchange, and resigns after 28…d4 (bank t≈917.7 s). After the game (t 900–1133 s) he shows an endgame from another game (Rosentalis–McNab, from Hellsten's book), then the theory after …Nxe4 (Bxb4 …Nxb4 Bxf7+ …Kxf7 Qb3+ …Kf8 Qxb4+ …Qe7 Qxe7+ …Kxe7, equal).

Map: `audit-reports/map--1671V8LrEwk.json`, 103 records. Ids 0–93 are the gold ideas (`data/danya-gold-transcript/1671V8LrEwk.json`) in their order. Ids 94–102 are ideas in the transcript the gold lacks (`added`, `tEstimated`). Sources and checks are in `audit-reports/map-src-1671V8LrEwk/`: `recs_a.py` (live) and `recs_b.py` (review) hold every record, `build.py` replays and proves them, `engnotes.py` + `eng1.jsonl` hold the engine reads (Stockfish d18, multipv 3, 45 boards), `selfcheck.py` replays the finished map from the game record alone and re-verifies every screen claim, and `qg.py` is the six-word guard. Human lines: `audit-reports/human-lines-map--1671V8LrEwk.jsonl` (4).

## Counts

- **Mapped (board proven): 84.** By board kind: game boards 77, line boards 3 (the …Bc5 Nde4 …Bb6 Nd5 try, and two boards of the …Nxe4 review line), what-if boards 2 (#46, #96), general ideas tied to the board he says them on 2 (#83 the safety check before relaxing, #84 choose the luft pawn on purpose). As in the earlier maps, a try played from a game board stays a *game* board with `move`/`then`.
- **Set aside: 19.** Off-board: other game 9 (the Rosentalis–McNab example: #77–#79, #86–#88, #94, #95, #102), remark 5 (#80 repertoire advice, #81 his Sevian game, #85 the Hellsten book, #32 time-use advice, #97 the series' history), judgement 2 (#3 …Bc5 recommended, #75 the main line is dry), off-board: clock 2 (#91, #101), not-chess 1 (#92 the speedrun's premise).
- **Unmapped: 0.** By the map's rules the video is **100% mapped: 103 of 103** (94 of 94 gold ideas).
- **David's rulings applied (2026-12-16):** the Rosentalis example stays set aside; the what-ifs #46 and #96 are mapped on what-if boards; #60 stays mapped as read; #6, #8, #82 and #55 moved from set-aside to mapped as computable teaching points (see below).
- **hasWhy:false: 6.** #4 (c3 the main move), #7 (d4 the old main line), #18 (take with the knight on d2, not c3), #41 (rooks to the centre), #54 (kick the queen with …c6), #61 (the e-file first). He gives no reason for these; each note carries the reason to be computed from the board.
- 23 records are marked `continues`.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Boundary **898 s**. Evidence: the gold's gameEndsAt is 898. His words report the resignation at about 874 s. The bank's last move (28…d4) is stamped 917.7 s, but bank times trail his words here. After the game (900–1133 s) he shows the Rosentalis–McNab example and the …Nxe4 theory. No idea falls between 874 and 898 s. #86 and #94 (900.6 and 917.7 s, the Rosentalis example) are review; their evidence prefix now says so.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 88 | 78 | 10 | 0 |
| review | 15 | 6 | 9 | 0 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## How sure the boards are: screen-confirmed

- **76 of the 84 mapped boards are screen-confirmed** (`screenConfirmed`): the idea board, before or after the named move, is a board read off the video frames within 30 s of the idea. Sources are the bank timeline (every live board and the review line after …Nxe4) and the gold's frame reads (`set from screen`, `match`). `selfcheck.py` re-verifies all 86 screen claims (mapped and set aside), 0 failures.
- **The 8 without a frame read:** #46 and #96 (what-if boards, never on screen), #0 (the Italian is named at 133 s, long after the Bc4 board left the screen), #28 (a line he calculates out loud), #68 and #69 (near the end the bank trails his words by about 40 s, so the h5 and d4 boards appear later than he names them), #84 (said on the g6 board 45 s after it was shown), #89 (review remark about White's O-O). Each is fixed by the moves he names, in game order or replayed.

## Readings to check first

- **#0**: the gold put the opening name on the board after …Nxe4. Moved to the board where Bc4 is played.
- **#26**: he points at a square for a hypothetical black queen without naming it. The record keeps the board fact (Nde4 uncovers the d1 queen on d4) and does not pick the square.
- **#23**: the defence of d4 is not named; Nf3 (the d2 knight) is used, the move that keeps …Re8+ a check on the open e-file.
- **#60**: said while White was still to move after …Qxc3; the choice (…h6 or …Rfe8) is Black's next move and sits on the board after a4. "Over another pawn" is read as …Rfe8 before a pawn move like …h6, not a pawn grab.
- **#72**: the gold board was after …Kxf7; the discovered-check threat exists only after …Qe7, so it sits there (code proves Qa4 …Nc3+ is a discovered check).

## The six records mapped by David's rulings

- **#46** (what-if): the real board after …b6 with Black's king put back on e8 (`board.kind` `whatif`, `whatifChange` g8-e8, `from` the real board; legal, checked by code). Bb5 and Qa4 pin the loose c6 knight. Engine: the real board is −2.65, the what-if +5.62 for White. He is right.
- **#96** (what-if): the real board after Qd3 with the c6 pawn back on c7, and …Bf5 played. Engine: …Bf5 is still best (−5.05); White can take on d5 and Black stays far ahead. He is right.
- **#6**: masters database on this board: d3 10,207 games, d4 2,846.
- **#8**: opening database: 19 named lines after d4 (the longest runs to move 14), against 9 after d3 (to move 9).
- **#82**: masters database on board 13: …Bxd2+ 524 games, …Nxe4 182. Flagged: it is the less common answer, not unknown (about one master game in four).
- **#55**: on the …c6 board Black is about +3.2 (engine), so the sound …c6 is enough and there is no need to calculate …Qxc3.

## Where the engine disagrees with him (`checkerFlag`, 8)

- #82: …Nxe4 is the masters' second choice (182 of 710 games), not little known.

- #23: …Re8+ after Nf3 is fine (−1.85) but no stronger than calm …d5 (−2.22).
- #28: after …Bc5 Nde4 …Bb6, White's best is a4 (−1.62); Nd5 gives −2.13.
- #31: …d5 is the weakest of his three knight choices: cxd4 …dxc4 Nxc4 gives back a pawn (−1.92 against −2.54 for …Ne6).
- #38: …Bf5 is not clearly worse than …Be6 (−2.41 against −2.46).
- #49: of Qa4 and Qb5, only Qa4 wins the d4 pawn (−1.92); after Qb5 …Bf5 Black keeps it (−3.23).
- #53: …Qxc3 is the engine's best move (−3.52); after Rec1 …Qxa3 Rxc7 Black stays clearly winning (−3.91).
- #93: …Re1 is the best move (−6.26), but Black was already winning (−6.04 for …Nc4).

Where the engine agrees, the `engine` field says so: #9/#10 (the retreat …Bb6 lets d5 come, +1.74), #14/#15/#74 (…Nxe4 is the engine's top move, −0.20), #16/#17 (Nc3 poor, Bxb4 best), #18 (…Nxd2 −1.21 against …Nxc3 −0.42), #19 (castle or …Nxd4 equal), #27 (…Bc5 a little inaccurate), #33 (…d5 best), #43 (…Qxc3 Rxb7 costs a bit), #44 (…b6 best), #57 (…Bf5 far best), #59 (…g6 answers Ng5), #64 (…Rxe1 best), #71–#73 (the review line is equal).

## What was wrong in the gold (checked, not trusted)

- Many gold boards sat one ply early or late, because the frame read lags his words (#4, #34, #35, #40, #47, #58, #60, #61, #63, #64, #68, #69). Each record sits on the board its words describe.
- #2 had the start position as its board; it is the board after Bc4 with …Nf6 Ng5.
- #72 and #74: see above (the discovered check, and …Nxe4 named as an alternative on board 13).
- #83 and #84 had a placeholder board (ply 31); they sit on the g6 board where he says them.
- The gold lacked 9 ideas: #98 (Black is already a pawn up), #99 (a3 hits the b4 bishop), #100 (the second rook to e8), #96 (Bf5 even with the pawn on c7, set aside), #97 (the line came up before, set aside), #101 (his pace, set aside), #94, #95, #102 (Rosentalis example, set aside).

## Set-asides, the rule used

Same as videos 1, 2-old and 2. An idea with a real board half is mapped, even when phrased as a verdict. Set aside: verdicts with no board reason, popularity and the amount of theory, his own history, study and time-use advice, what-ifs about a different position, and the example from another game. Human lines (4): #32, #80 and #85 (set aside) and #55 (now mapped).

## For David to decide

Settled (David, 2026-12-16): the Rosentalis example stays set aside; #46 and #96 are mapped on what-if boards; #60 stays mapped as read. Nothing is open.

## Self-check

- `selfcheck.py` replays every record from the game record alone: `from.fen` is the game position, line/move/then are legal (check and mate marks verified), every `checks` token holds, and every `screenConfirmed` claim is backed by a frame read of that exact board within 30 s. It also runs the six-word guard. **Result: 103 records, 0 failures.** For what-if boards it applies the stated change to the real board, checks the position is legal and equals `board.fen` (a negative control with a wrong change fails).
- Six-word guard against his captions: **0 hits** (2 gists reworded to get there).
