# Map of 1671V8LrEwk: summary (2026-12-16, UTC)

Video: *The Italian Game | The Sensei Speedrun*. He plays Black (the student). One game, 56 plies: Bizcreeper (1175) – SenseiDanya (970), 10+5, chess.com 33116376041. The line is the Italian with …Bc5, c3 …Nf6 d4 exd4 cxd4 …Bb4+ Bd2 and the side line …Nxe4. White gives up two pawns, then the exchange, and resigns after 28…d4 (bank t≈917.7 s). After the game (t 900–1133 s) he shows an endgame from another game (Rosentalis–McNab, from Hellsten's book), then the theory after …Nxe4 (Bxb4 …Nxb4 Bxf7+ …Kxf7 Qb3+ …Kf8 Qxb4+ …Qe7 Qxe7+ …Kxe7, equal).

Map: `audit-reports/map--1671V8LrEwk.json`, 103 records. Ids 0–93 are the gold ideas (`data/danya-gold-transcript/1671V8LrEwk.json`) in their order. Ids 94–102 are ideas in the transcript the gold lacks (`added`, `tEstimated`). Sources and checks are in `audit-reports/map-src-1671V8LrEwk/`: `recs_a.py` (live) and `recs_b.py` (review) hold every record, `build.py` replays and proves them, `engnotes.py` + `eng1.jsonl` hold the engine reads (Stockfish d18, multipv 3, 45 boards), `selfcheck.py` replays the finished map from the game record alone and re-verifies every screen claim, and `qg.py` is the six-word guard. Human lines: `audit-reports/human-lines-map--1671V8LrEwk.jsonl` (4).

## Counts

- **Mapped (board proven): 78.** By board kind: game boards 73, line boards 3 (the …Bc5 Nde4 …Bb6 Nd5 try, and two boards of the …Nxe4 review line), general ideas tied to the board he says them on 2 (#83 the safety check before relaxing, #84 choose the luft pawn on purpose). As in the earlier maps, a try played from a game board stays a *game* board with `move`/`then`.
- **Set aside: 25.** Off-board: other game 9 (the Rosentalis–McNab example: #77–#79, #86–#88, #94, #95, #102), remark 9 (popularity of d3 and of …Nxe4, amount of theory, his Sevian game, the series' history, repertoire advice, time-use advice, his practical approach when ahead, the Hellsten book), judgement 2 (#3 …Bc5 recommended, #75 the main line is dry), what-if 2 (#46 king on e8, #96 pawn still on c7; the board half of each is mapped), off-board: clock 2, not-chess 1 (the speedrun's premise).
- **Unmapped: 0.** By the map's rules the video is **100% mapped: 103 of 103** (94 of 94 gold ideas).
- **hasWhy:false: 6.** #4 (c3 the main move), #7 (d4 the old main line), #18 (take with the knight on d2, not c3), #41 (rooks to the centre), #54 (kick the queen with …c6), #61 (the e-file first). He gives no reason for these; each note carries the reason to be computed from the board.
- 23 records are marked `continues`.

## How sure the boards are: screen-confirmed

- **72 of the 78 mapped boards are screen-confirmed** (`screenConfirmed`): the idea board, before or after the named move, is a board read off the video frames within 30 s of the idea. Sources are the bank timeline (every live board and the review line after …Nxe4) and the gold's frame reads (`set from screen`, `match`). `selfcheck.py` re-verifies all 88 screen claims (mapped and set aside), 0 failures.
- **The 6 without a frame read:** #0 (the Italian is named at 133 s, long after the Bc4 board left the screen), #28 (a line he calculates out loud), #68 and #69 (near the end the bank trails his words by about 40 s, so the h5 and d4 boards appear later than he names them), #84 (said on the g6 board 45 s after it was shown), #89 (review remark about White's O-O). Each is fixed by the moves he names, in game order or replayed.

## Readings to check first

- **#0**: the gold put the opening name on the board after …Nxe4. Moved to the board where Bc4 is played.
- **#26**: he points at a square for a hypothetical black queen without naming it. The record keeps the board fact (Nde4 uncovers the d1 queen on d4) and does not pick the square.
- **#23**: the defence of d4 is not named; Nf3 (the d2 knight) is used, the move that keeps …Re8+ a check on the open e-file.
- **#60**: said while White was still to move after …Qxc3; the choice (…h6 or …Rfe8) is Black's next move and sits on the board after a4. "Over another pawn" is read as …Rfe8 before a pawn move like …h6, not a pawn grab.
- **#72**: the gold board was after …Kxf7; the discovered-check threat exists only after …Qe7, so it sits there (code proves Qa4 …Nc3+ is a discovered check).

## Where the engine disagrees with him (`checkerFlag`, 7)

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

Same as videos 1, 2-old and 2. An idea with a real board half is mapped, even when phrased as a verdict. Set aside: verdicts with no board reason, popularity and the amount of theory, his own history, study and time-use advice, what-ifs about a different position, and the example from another game. Human lines (4) sit on set-aside records #32, #55, #80, #85.

## For David to decide

1. **The Rosentalis–McNab example (9 records).** The gold dropped it under your 2026-12-07 ruling ("example games from another board are cut"), and it is set aside here the same way. An older line in the README says other games get built. If you want them built, the board has to be read off the video (it is not in the bank) and the 9 records become line boards.
2. **#46 / #96 what-ifs** (king on e8; pawn on c7): set aside as a different position, each with its board half mapped.
3. **#60**: "over another pawn" read as …Rfe8 before …h6.

## Self-check

- `selfcheck.py` replays every record from the game record alone: `from.fen` is the game position, line/move/then are legal (check and mate marks verified), every `checks` token holds, and every `screenConfirmed` claim is backed by a frame read of that exact board within 30 s. It also runs the six-word guard. **Result: 103 records, 0 failures.**
- Six-word guard against his captions: **0 hits** (2 gists reworded to get there).
