# Map of 6si_sctYAS0: summary (2026-12-16, UTC)

Video: *Strong Moves, Tricky Lines! | French Defense, Adv. Nimzowitsch* (theory speedrun). He plays White. One game, 39 plies, White mates on move 20 (Qxd6#) at t≈915 s; after that comes a review (t 926–1915 s): the history of Nf3, the theory of the Nimzowitsch line after …cxd4, then the game's mistakes and the lines behind them.

Map: `audit-reports/map--6si_sctYAS0.json`, 169 records. Ids 0–161 are the gold ideas (`data/danya-gold-transcript/6si_sctYAS0.json`) in their order. Ids 162–168 are ideas in the transcript that the gold list lacks (`added`, `tEstimated`). Sources and checks are in `audit-reports/map-src-6si_sctYAS0/`: `recs_a.py` (live) and `recs_b.py` (review) hold every record, `build.py` replays and proves them, `engnotes.py` + `eng1.jsonl` hold the engine reads (Stockfish d18, multipv 3, 48 boards), `selfcheck.py` replays the finished map from the game record alone and re-verifies every screen claim, and `qg.py` is the six-word guard. Human lines: `audit-reports/human-lines-map--6si_sctYAS0.jsonl` (5).

## Counts

- **Mapped (board proven): 154.** By board kind: game boards 98, line boards 45, general ideas tied to the board he says them on 11. As in videos 1 and 2-old, a try played from a game board stays a *game* board with `move`/`then`. *Line* means the board itself is off the game.
- **Set aside: 15.** Remark 7 (#140, #142, #144, #145, #146, #147, #167), judgement 5 (#1, #81, #158, #160, #168), not-chess 1 (#164), off-board: clock 1 (#69), off-board: people 1 (#166).
- **Coordinator review (2026-12-16):** six former set-asides are now mapped as computable teaching points: #21, #110, #139, #141, #143, #155 (see below).
- **Unmapped: 0.** Every idea is mapped or set aside with its reason, so by the map's own rules the video is **100% mapped: 169 of 169** (162 of 162 gold ideas).
- **hasWhy:false: 4.** #79 (the g5 knight guarding the e6 rook), #112 (…b5 an inaccuracy), #135 (…Ne7-f5 typical), #137 (Qe2 the simplest answer to …Qb5). Each carries "reason to be computed from the board" and the computed reason in its note.
- 62 records are marked `continues`.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Boundary **915 s**. Evidence: the gold's gameEndsAt is 900, where he says the bishop check ends the game (901 s). The bank shows the mate Qxd6# at 915 s, and the review opens at 915 s, where he says they will quickly go over the game. No idea falls between 900.6 and 925.8 s, so either second gives the same split.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 88 | 82 | 6 | 0 |
| review | 81 | 72 | 9 | 0 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## How sure the boards are: screen-confirmed

- **132 of the 154 mapped boards are screen-confirmed** (`screenConfirmed`): the idea board, before or after the named move, is a board read off the video frames within 30 s of the idea. Live: 76 of 79. Review: 50 of 69. Sources are the bank timeline (every live board, and the review boards up to t≈1303), the gold's frame reads of analysis lines (`screenFen`, 17), and the gold's per-second frame checks (`match`). `selfcheck.py` re-verifies all 143 screen claims (132 mapped + 11 set-aside), with 0 failures.
- In this video the live bank does **not** lag the game. Every bank board is the game position at its second, from e6 at 48 s to Qxd6# at 915 s, so the live boards are the screen.
- **The 22 mapped boards without a frame read**: #50 #60 #77 (live lines he calculates out loud), #114 #116 #117 #118 #119 #120 #121 #122 #127 #129 #131 #132 #133 #148 #151 #153 #156 #157 #162 (review). They are fixed by the moves he names and replayed. Of them, #162's board was on screen at 1499.5 s, but that is not within 30 s of when he says it, and #116's final position was on screen at 1520.3 s.
- **The review lines come from the frames, not from guesses.** The analysis boards he shows (…Rd8/Qe2/Qb5/Nbd2/…Nd5 Ne4, the Ba3 idea, the Qe2 …Nxd4 line and Re1, …Kg8 Nxe6, …Nd8 c3 …Be7, the h5 version of the …Nf5/g4 fight, a4 …b4 c3 …b3) were each replayed from the game, and each reached exactly the frame read. The only moves he implies without naming are in **#118** (`inferredMoves`: c3 and "a developing move", taken as castling, with the knight going …Nge7 before …Nf5). The idea does not depend on them.

## Readings to check first

- **#162** (corrected 2026-12-16): the line is …Bd7 h4 …Nge7 h5 …Nf5, then g4. The earlier order (g4 before …Nf5) let the knight hang; both orders reach the same screen board.

- **#71**: the caption says "knight takes c6", but no White knight can reach c6. Only Nxe6 sets up the discovery on the e-file and lets the king answer …Kf7 and then …Kg8, as he describes. Mapped as Nxe6. Engine: Nxe6 …Kf7 +5.17 against Rxe6+ +6.63, so he is right that it is worse.
- **#70**: "walks right into the pin". The caption does not say which pin. The record states the facts (king behind e6 facing Re1, so Rxe6+ pins the c6 knight, #72) without choosing between the two readings.
- **#119 / #163**: the viewer's "a4 b4 b3" is read as a4 …b4 b3 …c3 (buried, engine −1.87) and, separately, a4 …b4 c3 …b3 (the frame read at 1578 s, engine −0.25: "not as disastrous"). This matches his two sentences.
- **#152**: he speaks of "an extra pawn", but material is level on the …Nd8 c3 …Be7 board. The note reads it as c4 falling once Nbd2 comes.
- **#78 / #80**: said on board 34–35, but the idea describes board 36 (Bf4+). It is placed there, with a note.

## The six mapped by the coordinator review (engine d18, databases)

| id | board | what checks it |
|---|---|---|
| #21 | game ply 11, move …b5 (`r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/5N2/PPP1BPPP/RNBQK2R b KQkq - 1 6`) | engine: …Nge7 +0.41, …b5 +0.47 (second choice), …Bd7 +0.49 |
| #110 | line from ply 7: …cxd4 Bd3 …Nc6 O-O …f6 (`r1bqkbnr/pp4pp/2n1pp2/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 0 7`) | engine: best before …f6 is …a6 −0.14; after …f6, Bb5 +0.11: about a quarter pawn worse, still close to level |
| #139 | line from ply 7 to h3 (`r1bqk2r/pp3pp1/1bn1p1p1/3pP3/3p4/1N3N1P/PPP2PP1/R1BQR1K1 b kq - 0 11`) | engine: …Rh5 +0.28, …Bd7 +0.32, …f6/…a6/…a5 +0.56 (flagged) |
| #141 | game ply 4, move e5 (`rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3`) | engine: Nc3 +0.39, e5 +0.33, Nd2 +0.31; masters: e5 15,864 games, third after Nc3 and Nd2 |
| #143 | general on game ply 34 (`2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18`) | engine: mate in 3, dxc6+ …Kc7 Bf4+ …Bd6 Qxd6# (the line he should see whole) |
| #155 | game ply 9, move …c4 (`r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/3B1N2/PPP2PPP/RNBQK2R b KQkq - 3 5`) | Lichess 1200–1600: …c4 4.2% (fifth); masters 2.2% (flagged) |

## Where the engine disagrees with him (`checkerFlag`, 9)

- #139: several moves stay close, but none fully equalises at depth 18 (…Rh5 +0.28 is the best).
- #155: …c4 is not very common at club level (4.2% of 1200–1600 games, the fifth choice), though about twice its master share.

- #60: he doubted White had a clear win after Qe2 …Nxd4; d18 gives +3.96 with Re1, which he finds himself in the review (#130).
- #89: he calls Bd3 "the" move after …cxd4; Nxd4 −0.05, Nbd2 −0.09 and Bd3 −0.10 are all equal.
- #111: he says the engine shows a sizeable White edge after …c4 Be2; d18 has +0.39.
- #112: he calls …b5 an inaccuracy; it is 0.04 behind the best move.
- #118: he says White has overreached after g4 …Nh4; d18 still gives +0.21 for White.
- #138: he says about +5; d18 gives +3.75 to +4.41.
- #161: he says the engine's top move is …h5; d18's top three are …Nb4, …Re8 and …h6 (his +4 is right).

Where the engine agrees, the record's `engine` field says so: #30 (…a6 fails, +2.19), #28/#33 (a4 at once, +1.41 best), #47 (castle first), #51 (…f6 worsens Black, +2.22 → +3.86), #71–#73, #76 (mate in 3 confirmed), #97 (castling loses to Bxh7+, +3.68), #101 (h3 the engine's move, small edge), #106 (Bb5 the best answer to …f6), #113 (…Qb6 costs about a pawn), #115/#156 (…Bd7 better than …Bb7), #119/#163, #123, #126, #127, #130 (Qc6+ only +0.67, Re1 +3.96), #152 (+2.98), #162 (…Nh6, knight back).

## What was wrong in the gold (checked, not trusted)

- #0 had the start position as its board; it is the board after …e6.
- #12 and #14 sat one ply late (Bb5 and the Greek-gift remark are about the boards before Bd3 / …c4).
- #30, #31 and #33 had the board before …Qb6 for ideas about the boards after a4 / the …Bb7 try. #31–#32 really are on the rewound board 13 (the bank shows his rewind at 366.5 s).
- #71's gold text repeats the caption's "Nxc6", which is impossible on the board.
- The review gold attached frame reads to neighbouring ideas, because the screen lags his words. #116's screenFen is the h5 board of the …Nf5/g4 comparison (now #162), not the …Bd7/axb5 board, and #117's is the …Bd7 a4 …a6 board, not the h-pawn push. Each record here sits on the board its words describe, and its screen claim is checked against the read that really shows that board.
- The gold lacked 7 ideas: #162 (with h5 in, g4 works because the rook controls h4), #163 (c3 …b3), #164 (he expects …Kg8, set aside), #165 (Ba3 next, hitting e7), #166 (cheaters, set aside), #167 (Nimzowitsch's opponents rarely took on d4, set aside), #168 (summary verdict, set aside).

## Set-asides, the rule used

The rule is the same as in videos 1 and 2-old. An idea with a real board half is mapped, even when it is phrased as a verdict. Bare development plans stay mapped as plans (#20, #42, #87, #92, #103). Set aside are verdicts with no board reason, remarks about history, popularity, himself or players in general, study advice, the opponent's pace, stream format, and the talk about cheaters (off-board: people). Human lines (5): #69, #140, #142, #158 (set aside) and #143 (now mapped).

## For David to decide

1. #118's implied moves (c3, castling, …Nge7 before …Nf5): accept, or hold.
2. #70 (which pin he means at the moment of …Ke7).
3. #152 ("extra pawn" read as c4 falling next).

## Self-check

- `selfcheck.py` replays every record from the game record alone. It checks that `from.fen` is the game position, that line/move/then are legal (check and mate marks verified), that every `checks` token holds, and that every `screenConfirmed` claim is backed by a frame read of that exact board within 30 s. It also runs the six-word guard. **Result: 169 records, 0 failures.**
- Six-word guard against his captions: **0 hits** (12 gists reworded to get there).
