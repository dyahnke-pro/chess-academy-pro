# Map of 358seoKegqA: summary (2026-12-16, UTC; refreshed to the current method)

Video: the Scandinavian theory speedrun (on David's theory playlist; title in map.json). He is White. One game, 136 plies, drawn (clocks.json index 0, bench r4, chess.com 76621176643); then a post-game review (t ≥ 2025 s), half engine review, half a talk about suspected cheating.

Map: `audit-reports/map--358seoKegqA.json`, 358 records (ids 0–356 are the gold ideas in order; #357 is an idea the gold lacks, marked `added`). Sources: `audit-reports/map-src-358seoKegqA/` (the 2026-12-15 build, `recs_a..d.py`) and `map-src-358seoKegqA/v2/` (this refresh: `map-v1.json` the old map, `recs_e.py` the re-mapped set-asides and the what-if, `upgrade.py`, `eng18.py` + `eng18.jsonl` Stockfish depth 18 multipv 3 on every record board, `engnotes_e.py`, `selfcheck.py`). Human lines: `human-lines-map--358seoKegqA.jsonl` (18).

## Counts

- **Mapped (board proven): 260.** By board kind: game 186, line 45, general 28, what-if 1.
- **Set aside: 98.** off-board: people 24, judgement 31, remark 23, not-chess 7, off-board: clock 7, off-board: opponent tendency 6 (the old detailed reason is kept in `whyDetail`).
- **Unmapped: 0. 100% mapped: 358 of 358.**
- **Screen-confirmed: 45 of 260** mapped boards (#2, #5, #6, #7, #8, #13, #14, #15, #16, #17, #21, #22, #23, #24, #25, #26, #27, #28, #29, #30, #31, #32, #33, #34, #35, #38, #40, #41, #42, #43, #44, #46, #47, #54, #56, #57, #59, #60, #61, #62, #64, #65, #66, #67, #166). Words+game-order 152, words+replay 63.
- **hasWhy:false: 46.** Whose (mapped): student 167, opponent 87, both 6. 87 records are marked `continues`.
- **Engine:** every mapped record carries an `engine` note at depth 18 (auto from eng18.jsonl, hand-written for the re-mapped ones); `checkerFlag` on 11.

## What changed from the 2026-12-15 map

- **25 set-asides re-mapped** under the current rule (an idea sitting on a board he names is mapped, even as a verdict): #24, #41, #42, #75, #79, #81, #99, #113, #116, #125, #145, #170, #180, #192, #213, #214, #224, #227, #249, #250, #302, #325, #345, #347, #348. Each keeps its old reason in `setAsideBefore`. Mapped 235 → 260, set aside 123 → 98.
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

## Where the engine disagrees with him (`checkerFlag`, 11)

- #54: engine d18: …fxe6 +0.31 is the better recapture (…Bxe6 +0.72); he later reverses his view himself (#166, #345)
- #125: …Nd4 is d18's second choice: it costs about half a pawn (-1.07 against -1.56 for …Bh5) and Black stays better; not a real mistake
- #170: Not crushing: d18 has the position after …Qe6+ at -0.15
- #192: The game is not nearly over: d18 has the board after …Qe6 at -0.15, close to level
- #232: engine d18: after …Kc8 Kxc6 the position is −0.06, a draw, not lost for White
- #276: Engine d18 here: …Bf5 +0.37, …e6 +0.43, …c5 +0.57; all three are close, so 'top move' is his engine's reading
- #294: Engine d18 after Bg5: +0.11 for White, so 'struggling to equalize' is his engine's reading
- #301: Engine d18 here does not have g3 in its top three (Bd3 −0.49, Ne5 −0.80, Ne4 −0.92)
- #305: Engine d18: …Bh5 −1.51, …Nd4 −1.21; second best
- #307: Engine d18: …d3 −1.47, …Qf7 −1.45, …Ne5 −1.26; all close, so …Ne5 is among the best rather than the single best
- #319: Engine d18: Rf4 −0.07, Qf5 −0.10, Rf5 −0.13: a tiny difference

## Set-asides David may want to rule on (one line each)

- Verdicts that sit on the game board but name no move or square (kept set aside under the rule; mapping them would add 22 records with hasWhy:false): #95, #132, #135, #139, #160, #161, #176, #177, #178, #207, #212, #221, #230, #239, #241, #245, #256, #257, #279, #296, #333, #63.
- #211 and #243: "another very good move" / "Black finds the drawing move" refer to the move just played without naming it; they could sit on the Black move just played (…a5, ply 84; …Rb3, ply 122) if David counts that as naming it.
- #278: his engine's +0.2 on the review line board (d18 gives about +0.6) — a number on a named board; set aside as a verdict.
- #4: …Nf6 less popular than …Qxd5 — a popularity statistic on a named board (rule: popularity stays set aside).
- #151 and #285: announce reasons that are mapped in the next records.

## Self-check

`map-src-358seoKegqA/v2/selfcheck.py` replays every record from the game record alone (from.fen, line/move/then legality with check and mate marks, every `checks` token, the what-if change reaching board.fen), verifies every screenConfirmed claim against a frame read within 30 s, and runs the six-word guard against his captions. **Result: 358 records, 0 failures; 45 screen confirmations verified.** `qg.py` six-word guard: **0 hits.**
