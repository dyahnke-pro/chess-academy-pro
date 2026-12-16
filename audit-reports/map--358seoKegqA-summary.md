# Map of 358seoKegqA — summary (2026-12-15, UTC)

Video: *Settle for a Draw!?! | Scandinavian Defense* (theory speedrun). He is White. One game, 136 plies, drawn; then a post-game review (t ≥ 2025 s) that is half engine review, half a talk about suspicion of cheating.

Map: `audit-reports/map--358seoKegqA.json` (357 records, ids 0–356, one per idea of the gold list). Sources and checker: `audit-reports/map-src-358seoKegqA/` (`recs_a..d.py` hold every record, `build.py` replays and proves them, `selfcheck.py` replays the finished map from the game record alone, `qg.py` is the six-word guard). Human lines: `audit-reports/human-lines-map--358seoKegqA.jsonl` (18).

## Counts

- **Mapped (board proven): 234** — game boards 194, line boards 14, general ideas tied to the board he says them on 26. (As in video 1, a try played from a game board stays a *game* board with `move`/`then`; *line* means the board itself is off the game.)
- **Set aside: 123** — judgement 46, remark 32, off-board: people 24, not-chess 8, off-board: clock 7, off-board: opponent-tendency 6. Most of the off-board ones are the review's cheating discussion (#257–#273, #332–#335, #342–#344, #352–#356).
- **Unmapped: 0.** Every idea is mapped or set aside with its reason, so by the map's own rules the video is **100% mapped: 357 of 357**. The interpretations to look at first are listed below; none of them is a guess between two boards, but they rest on my reading of a garbled caption or on a move he implies.
- 84 records are marked `continues`.
- 30 mapped ideas carry `hasWhy: false` (he gives no reason there, or the reason comes in a later record named in the note): #13, #16, #17, #59, #61, #77, #78, #80, #82, #101, #105, #121, #141, #179, #204, #208, #216, #220, #225, #226, #228, #231, #232, #238, #246, #283, #294, #300, #308, #319.

## How sure the boards are — the source timeline drifts

- **t ≤ 484 s (58 mapped):** the bank boards are real screen reads; each idea sits on the board on screen or on a line from it (`screen+words`). At t = 420–474 he had rewound the screen to the board after d5 (ply 13) to point at the d5 pawn; the bishop discussion there (#71–#77) is on the game board after castling (ply 22), noted on #71.
- **t ≥ 484.6 s (119 mapped, `words+game-order`):** the bank marks every later board `recovered` (inferred from move order at caption times, not read off the screen), and it **lags the game**: about 1 ply at t≈800, 5 by t≈1170, about 16 plies at the end (the game ends near t≈2030 while the bank says ply 120). So these boards are fixed by the moves he names, matched to the game order, and the screen ply is not used. Example that settles the direction of the drift: at t≈1166 he analyses "Kg2, then …e3" — only legal-and-meaningful after …Qe6+ (ply 62), while the bank shows ply 57.
- **Review (57 mapped, `words+replay`):** no screen read exists; boards are rebuilt from the moves he names and replayed. Engine checks (local Stockfish, depth 16–18) were run on every review board where he cites the engine.
- **Moves he implies but does not name (`inferredMoves`, 7 records):** #39 (Nc3 as the block to …Qa5+), #134 (the bishop recapture on e4 in the threat line), #280 (…e6 before White castles), #299 (…Rad8, engine reply), #313 (Qd1 as "covering f3", and a filler b3), #338–#339 (…a4 and the recaptures on b3 in the Ke7/Ke8 comparison; …a4 is the engine's choice at −2.80 and the only move that makes his "Rxb3+ wins on the spot" true).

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

## Where the engine disagrees with him (`checkerFlag`)

- #276 …c5 "top engine move": d18 has …Bf5 +0.37, …e6 +0.43, …c5 +0.57 (close).
- #294 "after Bg5 White is struggling": d18 +0.11 for White.
- #301 g3 "second best": not in d18's top three (Bd3 −0.49, Ne5 −0.80, Ne4 −0.92).
- #305 …Nd4 "top move": second (−1.21 against …Bh5 −1.51).
- #307 …Ne5 "the best move": among the best (…d3 −1.47, …Qf7 −1.45, …Ne5 −1.26).
- #319 Rf5 "wrong direction": a 0.06-pawn difference.
Where the engine agrees, the note says so (e.g. #172 Kg2 …e3 −2.0 vs Qg4 −0.1; #290 …Bxe6 +0.57 vs …fxe6 +0.17; #310 …Nf3+ −1.39; #327–#328 …Rc3 −2.75 then −2.98; #336/#341 …Ke8 −0.39 vs …Ke7 −0.07 and …Ke6 0.00; #349 …Ke7 −2.66).

## What was wrong in the gold (checked, not trusted)

- Of 234 mapped ideas, the gold board is kept for 148; 86 have a different board here (mostly the drifting live boards after t≈500 and all 14 'unreadable' review boards, which are cheating talk and set aside).
- Gold texts that misread his words (each record's evidence says what and why): #3, #28, #35, #84, #96, #126, #127, #171, #172, #175, #180, #210, #219, #234, #255, #256, #347.
- A read of the full transcript found no board idea missing from the gold list (the g3-overloaded point at t≈606 is folded into #97/#100).

## Set-asides, the rule used

Same rule as video 1: an idea with a real board half is mapped, even phrased as a verdict. Set aside only verdicts with no board reason (judgement), remarks about himself / the opponent / players in general, the clock, stream notes, and the review's accuracy scores and cheating discussion (off-board: people). 18 set-asides carry a human-line record (feelings, opponent praise, pace, study advice); none of the cheating talk was made a human line.

## For David to decide

1. The `inferredMoves` records (#39, #134, #280, #299, #313, #338, #339): accept as mapped, or hold them.
2. #120 (e5 outpost vs e6 target): accept the caption's e5.
3. The bare "keep improving / develop" plan records (#59, #101, #105): mapped as general plans with `hasWhy: false`; say if these should be set aside as having no board content.
4. The review's cheating discussion is set aside whole as off-board; confirm none of it should reach the coach.

## Self-check

- `selfcheck.py` replays every record from the game record alone: `from.fen` is the game position at `from.ply`; the line is legal and reaches `board.fen`; the move and the `then` moves are legal (check / mate marks verified); every `checks` token holds; six-word guard over every text field. **Result: 357 records, 0 failures.**
- Six-word guard against his captions: **0 hits** (19 gists reworded to get there; the guard counts square names as words, so it is strict).
- Fixed by the checker while building: #15 (board one ply early), #23, #56, #66, #106, #120, #121 (f2 attacked once, not twice), #148, #153, #167 (wrong piece/square facts in my own evidence).
