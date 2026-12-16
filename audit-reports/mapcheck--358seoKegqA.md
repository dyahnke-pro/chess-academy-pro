# Map check — 358seoKegqA (video 2), independent pass, 2026-12-15

Every record was read against its chunk text (all 49 chunks, end to end, live and review), every board replayed with python-chess, engine claims priced with local Stockfish d18. Fixes are applied as overrides in `map-src-358seoKegqA/check/recs_z.py` on top of the mapper's `recs_a..d.py` (ids unchanged; one new id, 357). Changed records carry `mapCheck`. Engine output: `check/eng1.jsonl`, `check/eng2.jsonl`.

## Counts

| | before | after |
|---|---|---|
| records | 357 | 358 (+#357) |
| mapped | 234 (game 194 / line 14 / general 26) | 235 (game 165 / line 44 / general 26) |
| set aside | 123 | 123 |
| unmapped | 0 | 0 |
| hasWhy:false | 30 | 25 (each now noted "reason to be computed") |
| inferredMoves | 7 | 7 (#134 dropped, #316 added; each settled, below) |
| checkerFlag | 6 | 8 (+#54, +#232) |
| records changed | | 69 (incl. 25 that only gained the "reason to be computed" note) |

Self-check (`check/selfcheck2.py`, the mapper's replay plus id 357): 358 records, 0 failures. Six-word guard: 0 hits.

## What was wrong, and the fix

**Boards (point 1).** All live boards confirmed from the moves he names, including every record after t≈484.6 s, where the bank ply lags; the mapper's game-order boards are right. No board moved to a different game ply.

**Lines (point 3) — the real gap.** Lines were not lost, but 31 ideas about the position *inside* a try sat on the try's starting game board with the moves in `then`. Video 1 puts such an idea on the board it describes (kind `line`). Moved to line boards (from.ply unchanged): #39 #45 #49 #73 #74 #84 #94 #97 #100 #111 #129 #172 #174 #199 #202 #203 #248 #303 #310 #311 #313 #321 #323 #324 #326 #328 #329 #341; #131 moved to game board 42 (h3 after the played Ne4 …Bc6). Tries whose gist is about the try move itself stay game boards with move/then, as in video 1. Line boards: 14 → 44.
Two lines he names were missing and are added: #117 (Qc2 …Nd4 Nxd4 …cxd4), #232 (Ra4 …Kc8 Kxc6, "maybe it's lost"). #316 now carries his line …Nc2, Rxe6 …Qf8 losing the a1 rook (the engine's own line).

**Reasons (point 2).** Put in where he gives one later: #13, #17 (and #16 marked as having its purpose), #82 (Bg3 would hand Black the bishop pair and …Bf6 fights for d4, so take on e7), #208 (c5's point from the review: …Rb2 Rb4, …b6 cxb6). The other 25 give no reason anywhere I could find; per David's ruling they keep hasWhy:false with "reason to be computed from the board".

**Wrong gist.** #213: the rook going to d6 is White's, not Black's (still set aside, unfinished).

**Missed idea (point 5).** #357 (review): he forgot Black can stop Rb4 with …a5 (board 83, move …a5; engine top move). Nothing else missing: "Rad8 good / Re1 okay", "teetering", "letting me off the hook" are verdicts with no reason and would be set aside; "rookie two D3 Rook D2" (c012) is too garbled to place.

**Set-asides (point 4).** All 123 fit the rules; the cheating/accuracy talk stays set aside (off-board: people) per David. None moved back.

## Engine verdicts on live claims (d18)
Agrees: #97/#100 Nh4 …Nf4 (−2.31; gxf4 −4.02), #126 Bd5 fails (−6.46), #128/#130 Ne4 the move (−1.12 vs Nd5 −1.41), #147 …Ne5 (−1.23 vs game …Bxe4 −0.09), #157 …Qf6 and #163 …e5 top, #210 …a5 top, #219 …Rc2 top (−1.51), #222 …Rb2 not good for Black (−0.25 vs …Rc3 −3.04; …Rd2 +7.28), #316 Rxe3 forced (−0.06; every king move ≤ −3.59).
Disagrees / qualifies: **#54** "…fxe6 very bad" — …fxe6 +0.31 is the better recapture (…Bxe6 +0.72), flagged (he reverses himself in #166/#345). **#232** "Kxc6 maybe lost" — −0.06, a draw, flagged. #46 dxe6 vs Nc3 equal (+0.28/+0.34). #199 a4 …Ra2+ 0.00, #202 Rxe4 …Qc6 +0.05, #248 Ra4 …Kc6 0.00, #246 Rc1 0.00 (= "does not win") — noted, practical claims. #120 after …Nd4 Nxd4 cxd4 Black is better (−0.97/−1.46), noted.

## The uncertain items, decided
- **#120** e5 vs e6: kept e5. "sink our teeth into E5 *as a* …" needs a role noun for a square (outpost); e5 is the square no Black pawn can ever attack. Not a guess.
- **#39** Nc3: settled by the board — he then wants Be3 and Nf3, so the block cannot be on d2 (it would shut the c1 bishop); Nc3 is the only developing block left.
- **#134**: the inferred recapture is gone; the sequence now uses only game moves (Qd2 …Bxe4 Rxe4) before …Nxf2.
- **#280** (…e6 before O-O) and **#299** (…Rad8 before Be4): a Black move is needed and does not touch the idea; kept, the engine's moves.
- **#313** Qd1: settled by his words — the cover must leave c4 loose and e3 free; Qe2 and Nd2 guard c4, Re3 blocks e3.
- **#338/#339** …a4: kept; the engine's first choice (−2.80) and the only move that makes his "…Rxb3+ wins on the spot" true.
- **#316** Kg1: any king move; all lose, so the idea does not depend on it.
- **#59 #101 #105**: stay mapped as plans (David's ruling); hasWhy:false, reason to be computed.

## Still unsure
Nothing unmapped. Softest readings, all caption-dependent: #120 (above), #204/#205 (whether "maybe there … Kh3" refers to the same board as "here it doesn't make sense"; both placed on ply 78), #222 ("for my case" read as a freed square, likely "for my king").
