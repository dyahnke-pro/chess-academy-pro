# Depth fit — how deep must Stockfish read before Danya's engine-type claims hold?

Generated 2026-12-17T01:28Z · Stockfish 16, 1 thread, 256MB hash, MultiPV 5 board read + single-move searchmoves read per named move, depths read from one iterative search to 24.

**Short answer.** Of 502 checkable claims in six videos, **74.9% match the engine at depth 24**. Of the ones that match, the median claim is already right (and stays right) from **depth 8**, the mean stable depth is **11**; 80.1% are settled by depth 14, 86.7% by 16 and 93.1% by 20. Over all claims: 60% right-and-stable at 14 (Learn), 64.9% at 16 (Review), 69.7% at 20 (cost read). 126 claims (25.1%) never agree by 24 — disagreements, counted separately.

So: depth 12–14 makes sense of three in four of the claims that ever match; past 16 adds only 10 points (50 claims), and 33 of those 50 never miss their threshold by more than 25cp at any depth from 14 up — a threshold flickering, not missing depth — only **17** claims truly need 18+.

## How it was measured

- Source: maps for the six videos; set-aside rows and rows classed opinion skipped; kinds evaluation, decision-weight, why-not-move, tactic-found, tactic-missed, threat-made, threat-answered, move-purpose. 747 candidate records; 502 were checkable against an engine read (the rest describe a plan, a square or a history and say nothing a number can settle).
- Each claim got a hand-written test from reading its gist (`depthfit/tests/<video>.txt`): a named move is best (within 30cp), costs ≥100cp (a mistake) or ≥30cp (not the best), costs less than n ("also fine"), one move beats another, or the eval from one side sits in a band (level <50, slightly better 50–149, clearly 150–299, winning ≥300), after a named move where the gist names one.
- Stockfish 16, 1 thread: one MultiPV-5 search to depth 24 per board (390 boards) and one single-move search per named move (362), every depth 8,10,…,24 read off the same iterative search. A claim agrees at a depth when all its tests hold; its stable depth is the shallowest depth from which it agrees at every deeper depth through 24.

## Per video and overall (strict thresholds)

| | claims | agree @12 | @14 | @16 | @20 | @24 | stable by 14 (Learn) | by 16 (Review) | by 20 (cost read) | median stable | mean stable | never by 24 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FRuDd_oXz4 (Four Knights Scotch) | 114 | 73.7% | 71.9% | 73.7% | 80.7% | 83.3% | 62.3% | 67.5% | 76.3% | 8 | 11.7 | 19 (16.7%) |
| 6si_sctYAS0 (French Advance) | 58 | 72.4% | 60.3% | 67.2% | 67.2% | 67.2% | 56.9% | 60.3% | 63.8% | 8 | 10.1 | 19 (32.8%) |
| 1671V8LrEwk (Italian) | 36 | 86.1% | 83.3% | 86.1% | 77.8% | 72.2% | 66.7% | 72.2% | 72.2% | 8 | 9.8 | 10 (27.8%) |
| 26ZXZEiudhA (Scandinavian) | 61 | 63.9% | 62.3% | 67.2% | 60.7% | 62.3% | 45.9% | 54.1% | 57.4% | 8 | 11.3 | 23 (37.7%) |
| 358seoKegqA (Scandinavian) | 112 | 74.1% | 74.1% | 76.8% | 77.7% | 72.3% | 61.6% | 65.2% | 67.9% | 8 | 10.5 | 31 (27.7%) |
| PmStO-m1Eu4 (Sicilian Bb5+) | 121 | 69.4% | 74.4% | 76% | 76.9% | 80.2% | 62.8% | 67.8% | 73.6% | 8 | 11.5 | 24 (19.8%) |
| **overall** | 502 | 72.3% | 71.3% | 74.3% | 74.9% | 74.9% | 60% | 64.9% | 69.7% | 8 | 11 | 126 (25.1%) |

"Stable by N" is over all claims (disagreements count as not right). Some videos lose agreement past depth 20 (1671V8LrEwk 86% at 16 → 72% at 24, 358seoKegqA 78% → 72%): deeper reads overturn a few of his calls that shallower reads backed. 64 claims flip between agree and disagree across depths without settling.

With 25cp of slack on every threshold (a test counts if it misses by under 25cp): agree at 24 86.7%, stable by 14 77.5%, by 16 79.5%, by 20 82.9%, mean stable depth 9.7, never 13.3%. The answer does not move: most claims are settled shallow; what is left is disagreement, not depth.

## Which kinds need the most depth

| kind | claims | mean stable depth | stable only at 18+ | never by 24 |
|---|---|---|---|---|
| threat-made | 12 | 11.3 | 2 (16.7%) | 3 |
| tactic-found | 89 | 11.9 | 12 (13.5%) | 16 |
| threat-answered | 18 | 9.9 | 2 (11.1%) | 1 |
| move-purpose | 56 | 11.2 | 6 (10.7%) | 11 |
| why-not-move | 79 | 11 | 8 (10.1%) | 32 |
| tactic-missed | 11 | 10.6 | 1 (9.1%) | 1 |
| evaluation | 183 | 10.7 | 15 (8.2%) | 50 |
| decision-weight | 54 | 10.9 | 4 (7.4%) | 12 |

By test: `best` claims (a named move is the move) have the highest mean stable depth (12.4) — finding the move is where depth matters; band claims (`ev`) settle at 10.7. Disagreements concentrate in `worse` ("not the right move", 51.9% never agree) and `bad` (35.2%): when he calls a move wrong, the engine at any depth often finds it within 30–100cp of best.

## Ten claims that only hold past depth 16 (in our words)

1. **FRuDd_oXz4 #106** — Black hunting perpetual check with the queen on g5 does not work: White walks the king to h2 and blocks the return check on h3 with the knight. Test: `ev Qg5+ b -50`. Board `r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20`. Agrees at 8✗ 10✗ 12✗ 14✗ 16✗ 18✗ 20✓ 22✓ 24✓; stable from 20. Margin (cp past the threshold) at 12/16/20/24: -50 / -50 / 10 / 82.
2. **FRuDd_oXz4 #119** — The rook move to e1 instead of the knight to h3 fails: after the rook check on g5 the king steps to f1 and Black gets the queen into h2. Test: `bad Rfe1 100`. Board `r5k1/p1p3pp/3p4/2pP1r1P/2P2p1q/5Q2/P1P2PK1/R4RN1 w - - 0 23`. Agrees at 8✗ 10✗ 12✗ 14✗ 16✗ 18✓ 20✓ 22✓ 24✓; stable from 18. Margin (cp past the threshold) at 12/16/20/24: -46 / -51 / 82 / 136.
3. **FRuDd_oXz4 #130** — Putting the rook on e4 looks active but is not the best move, because Black answers with the g-pawn push. Test: `worse Re4 30`. Board `5rk1/p1p3p1/3p3p/2pP3r/2P2p1q/5Q1N/P1P2PK1/4R2R w - - 0 26`. Agrees at 8✗ 10✓ 12✓ 14✓ 16✗ 18✗ 20✓ 22✓ 24✓; stable from 20. Margin (cp past the threshold) at 12/16/20/24: 108 / -30 / 9 / 30.
4. **FRuDd_oXz4 #268** — Black pushing the f-pawn here comes close to the game-losing mistake. Test: `bad f5 200`. Board `r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20`. Agrees at 8✓ 10✗ 12✓ 14✗ 16✗ 18✗ 20✓ 22✓ 24✓; stable from 20. Margin (cp past the threshold) at 12/16/20/24: 20 / -42 / 23 / 33.
5. **FRuDd_oXz4 #297** — With the rook on e1, Black wins on the spot with the bishop check on e2. Test: `best Be2+; ev Be2+ b 300`. Board `r5k1/p1p2ppp/3p4/2pPP1rP/2P2Qbq/3B4/P1P2P2/R3RKN1 b - - 0 24`. Agrees at 8✗ 10✓ 12✓ 14✗ 16✓ 18✗ 20✓ 22✓ 24✓; stable from 20. Margin (cp past the threshold) at 12/16/20/24: 15 / 6 / 6 / 30.
6. **FRuDd_oXz4 #329** — White moves the rook into e6 — indirect defence, and White's best. Test: `best Re6`. Board `5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P2P2/4RK1R w - - 0 27`. Agrees at 8✓ 10✓ 12✗ 14✓ 16✗ 18✗ 20✗ 22✗ 24✓; stable from 24. Margin (cp past the threshold) at 12/16/20/24: -7 / -20 / -4 / 8.
7. **6si_sctYAS0 #72** — Taking on e6 with the rook, with check, is better than the knight capture: the point is the pin it sets on the c6 knight. Test: `best Rxe6+`. Board `r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16`. Agrees at 8✗ 10✗ 12✓ 14✗ 16✗ 18✗ 20✓ 22✓ 24✓; stable from 20. Margin (cp past the threshold) at 12/16/20/24: 26 / -3 / 30 / 12.
8. **PmStO-m1Eu4 #212** — Black had a clean win with the knight check on e2 and then taking on c3, easy to miss while looking for mate. Test: `best Ne2+`. Board `r7/4kpp1/1pbN2p1/2b1p3/P3PnP1/2P2PKP/8/1R1R4 b - - 14 39`. Agrees at 8✗ 10✓ 12✗ 14✗ 16✗ 18✗ 20✗ 22✓ 24✓; stable from 22. Margin (cp past the threshold) at 12/16/20/24: -12 / -24 / -14 / 2.
9. **PmStO-m1Eu4 #318** — Black dropping the bishop to f6 would be worse: the second white knight lands on d6 and the bishop can no longer return to e7. Test: `worse Bf6 30`. Board `bnBr1rk1/4bppp/1pq5/1N2pN2/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 6 22`. Agrees at 8✗ 10✓ 12✗ 14✗ 16✗ 18✗ 20✗ 22✓ 24✓; stable from 22. Margin (cp past the threshold) at 12/16/20/24: -30 / -18 / -30 / 41.
10. **PmStO-m1Eu4 #319** — If Black gives the rook on c8 for the bishop and the knight retakes, White is simply winning. Test: `ev Rxc8 b -300`. Board `bnBr1rk1/5ppp/1pqN1b2/4pN2/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 8 23`. Agrees at 8✗ 10✗ 12✗ 14✗ 16✗ 18✓ 20✓ 22✓ 24✓; stable from 18. Margin (cp past the threshold) at 12/16/20/24: -19 / -2 / 49 / 63.

## Disagreements

126 claims never agree by 24; 64 of them did agree at some shallower depth. By test: best 32, bad 19, worse 28, ok 16, ev 42, cmp 6 (a claim with two tests can count twice). Full rows with every read are in depth-fit.json (`claims[].agree/margin/detail`).

## Caveats

- The tests are our reading of each gist; thresholds (30cp best, 100cp mistake, band edges) decide many near calls — see the 25cp-slack line.
- One iterative search per board reads every depth; a fresh search at each depth would differ slightly.
- Stockfish 16 single thread; the app's engine is a WASM build, so its depth-14 read is close but not identical.
