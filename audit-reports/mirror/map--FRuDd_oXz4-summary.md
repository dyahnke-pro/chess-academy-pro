# Map of -FRuDd_oXz4 — summary (2026-12-15 10:20 CT)

Map: `audit-reports/map--FRuDd_oXz4.json` (373 records, ids 0–372). Sources and checker: `audit-reports/map-src/`. Human lines: `audit-reports/human-lines-map--FRuDd_oXz4.jsonl`.

## Counts

- **Mapped (board proven): 302** — game boards 165, line boards 109, general ideas tied to the board he says them on 28.
- **Set aside: 68** — remark 40, judgement 15, off-board: clock 6, not-chess 5, off-board: opponent-tendency 1, off-board: people 1. 24 of them carry a human-line record.
- **Unmapped: 3** (listed below). So the video is **not yet 100% mapped: 370 of 373**.
- 126 records are marked `continues` (same thought as an earlier idea on the same move).
- 21 mapped ideas carry `hasWhy: false`: he gives no reason at that moment (the note points to where his reason comes, if it does): #16, #22, #32, #60, #70, #93, #95, #98, #100, #138, #162, #163, #208, #240, #242, #246, #266, #283, #288, #289, #291.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Boundary **1178.5 s**. Evidence: the gold's gameEndsAt is 1178.5. The game record has 85 plies (chess.com 79776002825), and the bank's last move (ply 85) is at 1179.5 s. His words close the game at 1171–1178 s and the review opens at 1179.5 s, where he starts going through the mistakes. #164–#166 (1171–1178 s) are said while the last moves are played, so they count as play.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 167 | 125 | 40 | 2 |
| review | 206 | 177 | 28 | 1 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## Unmapped — link, exact reason, what would settle it

- **#124** [16:17](https://youtu.be/-FRuDd_oXz4?t=977) — A rook move to g1 comes to mind, so that the king gets a way out.
  - Reason: two rooks can go to g1 on this board (Rag1 and Rhg1) and he does not say which; the engine (d18) rates them the same (+1.6)
  - Would settle it: a frame of the video at 16:17 showing which rook he hovers or draws, otherwise nothing: his words do not decide it
- **#161** [19:17](https://youtu.be/-FRuDd_oXz4?t=1157) — He mentions a knight move to g5.
  - Reason: a two-word fragment in the time scramble ('a knight g5'); on the boards on screen at t=1157–1158 (after 35.Re1 and after 35…Rxc2) the knight can go to g5 but is simply taken by the h6 pawn, and he plays Nxf4 instead, so it is unclear whether he means Ng5 now or the later route Nf4–e6–g5 that was played
  - Would settle it: nothing in the sources; the sentence is not finished
- **#195** [25:09](https://youtu.be/-FRuDd_oXz4?t=1509) — If Black puts a rook on e8 (he says the a-rook), White simply answers f3, which defuses the discovered check on his own king; a forced line worth knowing.
  - Reason: the rook move he names (a-rook to e8) is not legal on the last board he names (after Bd2 the c8 bishop is still at home), so he is on a later board of the engine line that he does not spell out (after …Bf5 and the captures on c3 and c2 it becomes legal); more than one such board fits
  - Would settle it: a frame of the video at about 25:10 showing the board when he says it

## How sure the boards are

- **Live game (ids 0–166, t ≤ 19:39):** the board on screen at each second is known from the chunks; every idea sits on that board, or on a line from it whose moves he names. Records: 167.
- **Post-game review (ids 167–372):** there is **no screen read** for the review in any source (`bank-boards.json` stops at the end of the game; the gold's 14 'unreadable' boards and many 'fixed' ones were placeholders or guesses). Every review board here is rebuilt from the moves he names and replayed. I tried to fetch the video to read the boards by eye: the download was refused (HTTP 403 / bot check), and a retry with other player clients was blocked by this session's permission mode, so it was not done.
- **27 records contain moves he implies but does not name** (`inferredMoves`). They are mapped because his own words or the engine leave one reading, but the coordinator should look at these first:
  - #174–#183 (Sicilian pin variation): the first six plies of the pin variation are the standard order (he names only …Nf6, Nc3, …Bb4); …Nxc3 and …Rf8 are implied by the discovered check and by 'the rook is poorly defended'; in #183 the bishop's retreat square is not named (all three checked).
  - #184, #186, #187: after Qxb4 the knight's square is not named; …Nd5 (engine first choice, hits the queen) is used.
  - #190–#194: his queen retreat that hits the bishop and forces queens off is read as Qe5+ Qe7 Qxe7+ Kxe7 (engine first choice; the other retreat, Qg5, contradicts #195). #192–#194 are placed on the last board he names (after Bd2) though he is looking a move or two further.
  - #213, #214: 'Black has to go back' is read as …Nf6.
  - #232, #233: …fxe4 Bxe4 before the knight check on g4: **engine-inferred**. On the last board he names the check loses a piece; in the engine's best line it does exactly what he says.
  - #278: …Bg4 'first' is placed after …Qg5+ Kh2, the only board where Nh3 'counter-attacks the queen'.
  - #307, #308, #311: …Rxg1+ and Ke2 in the rook-on-b1 / rook-on-c1 comparison.
- The pin-variation boards (#174–#183) are written as a line from the game board after 1.e4 with `otherOpening` set; they are another opening, not this game. Whether the mirror should say them is David's call.

## What was wrong in the gold (checked, not trusted)

- Of the 302 mapped ideas, the gold board is kept for 142; **160 have a different board here** (all 14 placeholders, most of the review, and live ideas the gold pinned to the screen instead of to the move he names).
- Gold idea texts that misread his words (the record's note says what and why): #7, #11, #12, #13, #17, #34, #42, #54, #92, #99, #126, #128, #130, #136, #150, #167, #181, #182, #204, #214, #233, #262, #287, #291, #297, #299, #322, #333, #365.
- Recurring caption garbles settled by the board: 'knight takes c5' = Nxe5 (#12, #227), 'rookie six mate' = Re6 mate (#144), 'queen a6' = Qe6 (#337), 'five' = …f5 (#321), 'bishop P2' = …Be2+ (#299), 'rookie it' = …Re8 (#279).
- One idea of his has no gold record: in the 5.Nxe5 Nxe5 line, Black's …d5 is met by the queen taking g7 (noted at #188).

## Where the engine disagrees with him (`checkerFlag`)

- #42 [4:34](https://youtu.be/-FRuDd_oXz4?t=274): In the review he corrects this: after exf5 and the trades, g4 is met by the exchange sacrifice on f3 (#215–#216); engine d18 on that g4 board: about -0.8 for White. The right answer to …f5 is Ng5 (#224)
- #43 [4:34](https://youtu.be/-FRuDd_oXz4?t=274): His own review: g4 is answered by …Rxf3 and …Rf8 and Black is not worse (#215–#217); engine d18 -0.83
- #89 [11:51](https://youtu.be/-FRuDd_oXz4?t=711): It was not forced: Black played …Nf4, which he admits he missed (#91); in the review he calls …Nf4 Black's best (#240)
- #117 [15:29](https://youtu.be/-FRuDd_oXz4?t=929): Checked: after …Rg5+ the king has no square and White's only replies are to give up the queen on g4 or g3, so it is mate in a few moves rather than mate on the spot
- #149 [18:35](https://youtu.be/-FRuDd_oXz4?t=1115): Engine d18 on this board: Rxh6 +4.9, Rxg4 +4.0, Qc8+ +2.6; in the review he himself calls Qc8+ an unnecessary finesse (#343)
- #199 [25:40](https://youtu.be/-FRuDd_oXz4?t=1540): The end of the line is not named. Engine d20 after …Qxe4: Qg3 (threatening mate on g7) Qg6, Qxc7, +1.5, wins the c7 pawn; the direct route to g7 (Qxe4 Nxe4 Bxg7) loses a piece (-4.4). So which pawn falls is doubtful; the board of the try itself is certain
- #358 [42:26](https://youtu.be/-FRuDd_oXz4?t=2546): Engine d20 on this board: Nxe5 +0.31, d5 -0.04; a third of a pawn, so 'serious inaccuracy' is his engine's or the theory's verdict rather than a large swing

## Set-asides, re-judged

Rule used: an idea with a real board half is mapped, even when it is phrased as a verdict or is about a line the opponent could play. Set aside only: a verdict with no board reason (judgement), remarks about himself / the opponent / the viewers, the clock, stream notes and caption artefacts. Study advice and training anecdotes at the end (#316–#320, #369–#372) are set aside as human lines.
The earlier sheet counted 111 set aside; this map sets aside 68. The difference is ideas that have a board half and are now mapped.

## For David to decide

1. The 3 unmapped ideas: accept them as unmappable from the sources (two are unfinished fragments of his, one needs a video frame), or get a frame for #195 and #124.
2. The engine-inferred boards (#232, #233) and the other `inferredMoves` records: accept as mapped, or hold them until the review boards can be read off the video.
3. Whether the Sicilian pin-variation detour (#174–#183) is mirrored at all.
4. Verdict-only praise of a move with no reason (#226 set aside; #22, #240 mapped with `hasWhy: false` because he explains them later): one rule for these.
5. Study advice (#369–#372): human lines here; say if they should be built as ideas instead.

## Self-check

- `selfcheck.py` replays every record from the game record alone: `from.fen` is the game position at `from.ply`; the line is legal and reaches `board.fen`; the move and the `then` moves are legal (check / mate marks verified); every `checks` token (piece on square, empty square, threat, variation, attack count) holds. **Result: 373 records, 0 failures.**
- Six-word guard against his captions over every gist, evidence, reason and human line: **0 hits** (about 80 gists were reworded to get there).
- Hand re-read of 40 random mapped records (seed 20261215) against his words. Changed as a result: #331 (my wording had added a claim he does not make), #148 (note now gives the true material count: a knight for a pawn), #341 (note said nothing defends h1; the queen on e4 does). No board changed in that sample.
- Found and fixed earlier by the checker while building: #117 (rook to g5 is not mate on the spot, only forces queen interpositions), #276 (the g7 mate threat works only once the g4 bishop moves), #221, #230, #305, #322, #324, #340 (wrong square or check mark in my own evidence).
