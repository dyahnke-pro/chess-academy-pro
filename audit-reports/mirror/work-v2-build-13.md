# Builder 13 — video 2 (6si_sctYAS0): sentences that are FALSE or misleading on their board
Each was checked by a judge with Stockfish depth 18. Fix at the computer that produced it (root cause, every surface), with a test on the board plus a control. Boards: game plies from data/danya-build-benchmark-r1/clocks.json (6si_sctYAS0, game 0); line boards and probes in audit-reports/mirror/{walk,walk-lines,probe}--6si_sctYAS0.v1.jsonl.
1. Ply 15, depthClauses: "about equally good" for a4 / c3 / O-O — a4 is ~0.6 better at d18. Same "hardly mattered" wording on the …Rd8 c3 line board.
2. Probe #130: "Re1 is playable, a little below Ba3" — at d18 Re1 +4.0, Ba3 +2.7 (shallow read).
3. Probe after …cxd4: "Qxd4 is the engine's own choice here" and "Nxd4 is about as good as Qxd4" — at d18 Nxd4 is first (-0.02), Qxd4 -0.22.
4. Probe #97 (…O-O): "about two pawns worse" — d18 +3.5 after Bxh7+.
5. Line board after …Be7 (ids 60/130): "checks first — Qc6+" — Qc6+ …Kf7 only +0.6.
6. Ply 28, whyNotMove: "Ng5+ only chases the king" — Ng5+ wins e6 and is within 0.15 of best.
7. Ply 30: "Your queen on f3 could pin…" — the queen is on d1.
8. Plies 33 and 35: "finish developing before anything else" said with a forced win (mate in 3 at 35) on the board.
9. Ply 34: errorWhy calls …Rc8 "an inaccuracy" while saying it hands over mate in 3; and a "pin can often be broken" lesson said in a mating position.
10. Ply 19: "their the pawn" grammar slip.
11. Line board of #163: openingAnnouncementForGame says "This game is the Nimzo-Larsen Attack." — false.
Items 2–4 are reads: where the probe/try verdict rests on a shallow read, find why (the try reader's depth/which read it uses) — the bench has depth-12 fans; a verdict word must not outrun its read (README: "A claim that something fails needs the engine, and the whole line"). If the true fix needs a deeper read, make the read (BENCH=… python3 -I scripts/danya-gold/extra-reads.py) and say so.
