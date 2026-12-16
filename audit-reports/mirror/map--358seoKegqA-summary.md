# Map of 358seoKegqA: summary (2026-12-16, UTC; refreshed to the current method)

Video: the Scandinavian theory speedrun (on David's theory playlist; title in map.json). He is White. One game, 136 plies, drawn (clocks.json index 0, bench r4, chess.com 76621176643); then a post-game review (t ≥ 2025 s), half engine review, half a talk about suspected cheating.

Map: `audit-reports/map--358seoKegqA.json`, 358 records (ids 0–356 are the gold ideas in order; #357 is an idea the gold lacks, marked `added`). Sources: `audit-reports/map-src-358seoKegqA/` (the 2026-12-15 build, `recs_a..d.py`) and `map-src-358seoKegqA/v2/` (this refresh: `map-v1.json` the old map, `recs_e.py` the re-mapped set-asides and the what-if, `upgrade.py`, `eng18.py` + `eng18.jsonl` Stockfish depth 18 multipv 3 on every record board, `engnotes_e.py`, `selfcheck.py`). Human lines: `human-lines-map--358seoKegqA.jsonl` (18).

## Counts

- **Mapped (board proven): 281.** By board kind: game 189, line 45, general 46, what-if 1.
- **Set aside: 77.** In the six categories: off-board 37 (people 24, clock 7, opponent tendency 6), remark 22, opinion 10, not-chess 7, other game 1 (#183), garbled 0 (the old detailed reason is kept in `whyDetail`).
- **Unmapped: 0. 100% mapped: 358 of 358.**
- **Screen-confirmed: 46 of 281** mapped boards (#2, #5, #6, #7, #8, #13, #14, #15, #16, #17, #21, #22, #23, #24, #25, #26, #27, #28, #29, #30, #31, #32, #33, #34, #35, #38, #40, #41, #42, #43, #44, #46, #47, #54, #56, #57, #59, #60, #61, #62, #64, #65, #66, #67, #166). Words+game-order 152, words+replay 63.
- **hasWhy:false: 67.** Whose (mapped): student 167, opponent 87, both 6. 87 records are marked `continues`.
- **Engine:** every mapped record carries an `engine` note at depth 18 (auto from eng18.jsonl, hand-written for the re-mapped ones); `checkerFlag` on 18.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Boundary **2017.6 s**. Evidence: the gold's gameEndsAt is 2017.6. The draw is final around 2020–2030 s by his words, where he says it is a draw and GG, and the review starts at 2025 s. #250–#256 (1984–2017.6 s) are said during the last checks before the draw, so they count as play. The bank's times run late here (its last ply is stamped 2125 s), so the bank is not used for the boundary.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 257 | 215 | 42 | 0 |
| review | 101 | 66 | 35 | 0 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## What changed from the 2026-12-15 map

- **25 set-asides re-mapped** under the current rule (an idea sitting on a board he names is mapped, even as a verdict): #24, #41, #42, #75, #79, #81, #99, #113, #116, #125, #145, #170, #180, #192, #213, #214, #224, #227, #249, #250, #302, #325, #345, #347, #348. Each keeps its old reason in `setAsideBefore`. Mapped 235 → 260 (then 280 after the verdict ruling), set aside 123 → 78.
- **One what-if board: #249** — the real board after …a2 (ply 126) with White's king moved a7→a8, checked legal by code. Real board 0.00 (draw); with the king on a8, Ra4 is +4.88 for White: d18 agrees with him.
- **Screen evidence is now the 30-second rule:** the only frame reads for this video are the 26 bank boards not marked recovered (30–420 s, plus one at 1123 s). The old map called 58 boards screen+words because they sat after a screen read in the chunks; 17 of those have no frame read of their exact board within 30 s (#19, #39, #45, #48–#52, #68–#74, #76, #77, mostly the stretch where he had rewound the screen to ply 13) and are now words+game-order; #166 gains a confirmation (the 1123 s read). Every claim is re-verified by selfcheck.
- `board.game` / `board.from.game` = 0 on every board; set-aside reasons normalised to the six categories; engine notes at depth 18 on all 260 mapped records (the old map had them only where he cites the engine).

## Readings to check first (caption garbles settled by the board)

- #35 'counter attack box Knight' = c4 hits the knight on d5 (not "boxes it in").
- #44 'A6 okay' = the game move …e6.
- #65 'Bishop B3 … b3 and Bishop E2' = Be3, and the b3/Bb2 fianchetto.
- #96 'play more drastically here' = the choice of g3 (said as g3 is played), not a later board.
- #120 'sink our teeth into E5 as a …' = e5 as an outpost after …Nd4 Nxd4 cxd4 (no Black d- or f-pawn can ever hit e5). If the word was e6 (the weak pawn) the record would change; nothing in the sources settles it beyond the caption.
- #134 'threatens Bishop before and Knight takes F2' = …Bc6 threatens …Bxe4 and then …Nxf2.
- #171–#175 the Qg4 / Kg2 …e3 passage is on board 62 (after …Qe6+), not the bank's ply 56–59.
- #188 'rookie five' = Re5 (the rook already stands on f5).
- #210 'day five' = …a5 (stops Rb4); the gold read d5.
- #219 'I didn't see this move' = …Rc2 hitting c5; the gold read a pawn push.
- #255–#256 'Rook c1, he's got Rook a3' = White's Rc1 met by …Ra3+ (engine 0.00); the gold read "Black came close to winning".
- #346 '95' = …Ne5; #347 is the gold's reversed duplicate, set aside.
- #126–#127: the gold had the Bd5 pin failing "for Black" and …Rxd5 as the tempting move; it is White's try and Black's refutation.

## Where the engine disagrees with him (`checkerFlag`, 18)

- #54: engine d18: …fxe6 +0.31 is the better recapture (…Bxe6 +0.72); he later reverses his view himself (#166, #345)
- #95: Not slightly better for White: d18 has Black better here (-0.83)
- #125: …Nd4 is d18's second choice: it costs about half a pawn (-1.07 against -1.56 for …Bh5) and Black stays better; not a real mistake
- #132: White is not fine here: d18 gives Black a clear edge (-1.26)
- #170: Not crushing: d18 has the position after …Qe6+ at -0.15
- #176: Not borderline lost: d18 has the position close to level (-0.10)
- #192: The game is not nearly over: d18 has the board after …Qe6 at -0.15, close to level
- #232: engine d18: after …Kc8 Kxc6 the position is −0.06, a draw, not lost for White
- #239: More than one move holds here: …Rc8 and …Rc3 are both 0.00 at depth 18
- #256: No win was near: every top move is 0.00 at depth 18
- #276: Engine d18 here: …Bf5 +0.37, …e6 +0.43, …c5 +0.57; all three are close, so 'top move' is his engine's reading
- #278: d18 gives White about +0.5 here, not +0.2 (his engine's figure)
- #294: Engine d18 after Bg5: +0.11 for White, so 'struggling to equalize' is his engine's reading
- #301: Engine d18 here does not have g3 in its top three (Bd3 −0.49, Ne5 −0.80, Ne4 −0.92)
- #305: Engine d18: …Bh5 −1.51, …Nd4 −1.21; second best
- #307: Engine d18: …d3 −1.47, …Qf7 −1.45, …Ne5 −1.26; all close, so …Ne5 is among the best rather than the single best
- #319: Engine d18: Rf4 −0.07, Qf5 −0.10, Rf5 −0.13: a tiny difference
- #333: It is White who must be precise here: only b4 holds (-0.02); Ra4 is -1.91

## Ruling applied (2026-12-16): board verdicts

A verdict that names no move is mapped as a general idea on the board he says it on when it can be checked (depth 18 agrees, or a checkerFlag gives the true version). Pure opinion stays set aside.
- **Mapped, engine agrees (13):** #135, #139, #161, #177, #207, #212, #221, #230, #241, #245, #257; and the two that praise the move just played: #211 (…a5) and #243 (…Rb3, the only drawing move).
- **Mapped with a checkerFlag (7):** #95 and #132 (Black is better, not White), #176 (close to level, not lost), #239 (two moves hold, not one), #256 (no win was near), #333 (it is White who must be precise), #278 (about +0.5, not his engine's +0.2).
- **Kept set aside as opinion (6):** #63 (moves play themselves), #160 (White can still try), #178 (if Black overreaches), #279 (easy to play), #296 (development normal and instructive), and #4 (popularity, per the rules).

## Re-check of the set-asides (2026-12-16, same rule as PmStO)

Only #9 sits on a checkable board verdict and is now mapped (his line gives White less than the principled moves: d18 +0.51 for Bb5+ against +0.75 for Nf3; agrees). The rest of the old 'judgement' bucket is pure opinion and stays set aside under 'opinion': #10, #11, #20, #63, #109, #160, #178, #258, #279, #296. The category name 'judgement' is gone.

## Self-check

`map-src-358seoKegqA/v2/selfcheck.py` replays every record from the game record alone (from.fen, line/move/then legality with check and mate marks, every `checks` token, the what-if change reaching board.fen), verifies every screenConfirmed claim against a frame read within 30 s, and runs the six-word guard against his captions. **Result: 358 records, 0 failures; 45 screen confirmations verified.** `qg.py` six-word guard: **0 hits.**
