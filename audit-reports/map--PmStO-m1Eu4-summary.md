# Map of PmStO-m1Eu4: summary (2026-12-16; hand pass)

Video: the Sicilian theory speedrun on the exchange (on David's theory playlist; title in the map). He plays **Black** (account FrankfurtAirport): timo224–FrankfurtAirport, 15+10, chess.com 82021884419, 0-1, White resigned after 39…Ne2+ (78 plies). It is a Moscow (Bb5+ …Nd7, a4) that turns into a Scheveningen/hedgehog structure. The live game runs to about 2190 s; the review (to about 3630 s) is a long engine walk through the game plus a detour into Vaganian–Polgar.

Map: `audit-reports/map--PmStO-m1Eu4.json`, 391 records, ids 0–390 = the gold ideas (data/danya-gold-r8). Sources: `audit-reports/map-src-PmStO-m1Eu4/`: `recs_a..h.py` (one record per idea, board spec and our own gist), `build.py`, `eng18.py` + `eng18.jsonl` (Stockfish depth 18 multipv 3 on every record board), `engnotes.py`, `finalize.py`, `selfcheck.py`, `qg.py`. Human lines: `human-lines-map--PmStO-m1Eu4.jsonl` (4). The first pass from earlier today (`map--PmStO-m1Eu4.first-pass.json`) is replaced by this map.

## Counts

- **Mapped: 327.** By board kind: game 181, general 98, line 46, what-if 2.
- **Set aside: 64.** remark 32, off-board: other game 14, judgement 12, off-board: clock 4, not-chess 2.
- **Unmapped: 0. 100% mapped: 391 of 391.**
- **Screen-confirmed: 36** (only 20 frame reads exist, all before about 554 s). Evidence: {'screen+words': 36, 'words+game-order': 160, 'words+replay': 129}.
- **hasWhy:false: 169** (many are bare verdicts or move names in the review). Whose (mapped): {'student': 177, 'both': 45, 'opponent': 103}.
- **What-ifs: 2.** #227 and #228 sit on the real board after …b6 with White's c-pawn moved from c2 to c4 (checked legal): with the pawn on c4 the set-up is a Maroczy bind, and the Nd5 sacrifice he describes belongs to that structure.
- **Engine:** depth-18 note on all 327 mapped records; **checkerFlag on 10**.

## How the boards were found

- The bank's times after about 550 s are rebuilt from move order and lag the game by up to 15 plies, so every live board is fixed by the moves he names, matched to the game order (e.g. at 1326 s the bank still shows b4 while he is already on …Nb8).
- **The 24 review boards that are not positions of the game** (the first-pass "unmapped") are all rebuilt as **lines from game boards**, because his words name the moves:
  - the Bxd7 + Bf4 idea from ply 20 (#265–#272);
  - …Ne5 from ply 23 with Nc4 …Nxc4 Bxc4 …Bb7 Be3 …Bxe4 Nxe4 (#284–#290);
  - the f4 / …Nc6 / Qf2 / …d5 line (#291–#300);
  - …Rad8 Nxd6 …e5 (#302);
  - …Rxc8 Na7 (#311–#315);
  - …Bf6 Nbd6 …Rxc8 Nxc8 …Rxc8 Rd6 (#318–#322);
  - Nbd6 …Bxd6 Qg5 …g6 Qh6 with the mating finish (#324–#331);
  - Nd6 in the ending (#343–#347).
  - Every one of these lines replays legally from the game record. The gold's own boards for them match the replays where checked (e.g. #286 and #331).
- **Captions misheard and settled by the board:**
  - "95" = …Ne5 and "92" = Nd2;
  - "win a5" = …Qa5;
  - "knight b6" = Nb5–d6;
  - "the pawn just hangs" after b4 = e4 (…Ncxe4);
  - #95: the two pieces watching d5 are Black's (bishop and f6 knight), not White's as the gold had it;
  - #305: the outpost he means is d5.
- His words at about 905–949 s are missing from the transcript chunks; #82 and #83 were read with the gold list.

## Where the engine disagrees with him (`checkerFlag`)

- #104: d18 prefers …Bc6 (+1.38) to …Nc5 (+1.92): there was an alternative
- #119: …e5 at once is not better by d18: +0.58 against +0.41 for …Rad8 and +0.37 for …Rfd8
- #144: Na7 is not a draw by d18: +2.63, about the same as the game's Bc8 (+2.68)
- #267: d18 gives White only a small edge after …e5 (+0.58 against +0.20 for …Bc6), not a clear plus
- #252: d18 rates …a6 here as Black's best move (+0.15); any danger lies in the later play, not in the move
- #275: d18 rates …Rad8 as the best move here (+0.45); it is not a serious mistake (in the game, #301, he praised it)
- #305: Nd5 at once loses material for White by d18 (-5.28); White's best is Qe3 (+1.35), as played
- #330: After Rxd6 …Qc7 d18 still gives White +2.04: Black is not simply okay
- #352: a5 is d18's second choice (-1.28), clearly behind Nd6 (-0.37)
- #371: a5 is not better here by d18 (-3.75; h4 -2.92): White is lost anyway

Where the engine agrees, the `engine` field says so. Examples:
- …e5 at ply 27 (+1.36 against …Nc5 +0.19) was the real mistake;
- …Nb8 is the best move;
- Nbd6 at ply 44 wins (+4.16) while Qg3 throws it away (-1.09);
- Re1 was the decisive error (-2.89 against Nd6 -0.37);
- …Qf6 beat …Qg6;
- b6, …Bc5 and …Qc6 were the top choices.

Ruling 2026-12-16 applied: #252 (…a6 at once, flagged: d18 rates it best) and #256 (a tiny White edge after …Qc7, d18 agrees +0.36) are now mapped as board verdicts.

## Set-asides (one line each; David may rule on any)

- #7 (remark): He announces the reply that balances sharpness with soundness (#8).
- #60 (remark): In other openings the hedgehog usually comes from Nf3 and c4.
- #76 (judgement): Black is not just holding on here, and White is in real danger.
- #81 (judgement): In games of this kind White's position often caves in fast.
- #107 (judgement): With accurate play White should be better.
- #110 (judgement): His position is still solid, though tactics are coming.
- #114 (off-board: clock): He keeps the game complicated while watching his opponent's clock.
- #115 (off-board: clock): His opponent is using about a minute a move and will soon be short of time.
- #117 (judgement): Black has lost a pawn for little compensation.
- #122 (judgement): Unless White is very exact, this can turn quickly.
- #130 (judgement): Black is already playing with fire.
- #134 (off-board: clock): He would hate to win on time, and the complications show how strong players lose their way in long lines.
- #137 (off-board: clock): Making the opponent calculate under clock pressure can decide the game.
- #151 (judgement): Positions like this are beyond human calculation; the aim is just to outplay the other player.
- #196 (judgement): Black is now making real progress.
- #208 (judgement): He has seen an easier win, and a pretty mating idea he will not play.
- #210 (not-chess): Hunting that mate is not the point of the speedrun.
- #213 (remark): The Scheveningen takes its name from a Dutch town.
- #214 (remark): The Scheveningen is rare now; the Najdorf, and less so the Rauzer and Dragon, replaced it.
- #215 (remark): A garbled remark about …e6 in this structure; no board claim survives.
- #216 (remark): The Keres attack with g4 largely retired the Scheveningen (another opening line).
- #217 (remark): Keeping the e-pawn on e7 has a benefit there (Najdorf move orders, not this game).
- #219 (remark): In other openings the hedgehog is usually reached through Nf3 and c4.
- #220 (remark): The hedgehog can arise from many different openings.
- #221 (remark): He sets up a sample hedgehog on the screen; no moves are named.
- #222 (remark): The hedgehog is four pawns and four minor pieces (shown on a sample board, no moves named).
- #223 (remark): The sample board shows the classic hedgehog.
- #224 (remark): This exact position has probably come up many times before.
- #225 (remark): The moves he used to set it up are only rough.
- #231 (remark): He skips the alternatives to a4.
- #234 (remark): In the review: a4 has become hugely popular.
- #235 (not-chess): He switches to a stronger engine for the review.
- #236 (remark): An online search shows many 2023 games with a4.
- #237 (off-board: other game): Carlsen has played the a4 idea.
- #238 (remark): The first known a4 game was an obscure one from Norway.
- #239 (remark): A Hungarian grandmaster played it in the early 1970s.
- #240 (remark): Old ideas like this get picked up again until everyone plays them.
- #243 (remark): …a6 is the more popular move in the database.
- #244 (remark): …a6 and …g6 are the most played replies; Carlsen has met …g6 as well.
- #245 (remark): …e6 is only third in popularity but scores very well.
- #246 (off-board: other game): The game followed Nihal Sarin–Gukesh from a 2023 Titled Tuesday.
- #248 (off-board: other game): Against Nihal he played …a6 at once and Nihal's bishop dropped back.
- #249 (off-board: other game): In that game he should have played …Ne5.
- #250 (off-board: other game): There …Nc5 was wrong, because b4 sent the knight back.
- #251 (off-board: other game): There, once Bb2 covered the c4 knight, d6 could not be held.
- #254 (remark): d4 has dozens of database games, and castling is the main reply.
- #257 (remark): The real mistake came later.
- #258 (remark): …Qc7 has nine games in the database.
- #259 (remark): This is still mainline theory.
- #261 (off-board: other game): In that earlier game Black answered …Ne5 and lost.
- #269 (remark): The engine sharpens understanding fast with wild tactics.
- #282 (remark): There he would think about offering a draw.
- #285 (remark): He asks the viewers for the follow-up.
- #287 (remark): A garbled move name (a bishop to b4 is not possible there); the idea he means is #289.
- #332 (remark): A garbled defence in the mating line ('rook to d6' is not possible there); the board half is #327-#331.
- #355 (off-board: other game): He fast-forwards a game between two grandmasters (Vaganian–Polgar).
- #356 (off-board: other game): In that game Black has given up a rook and looks for the win.
- #357 (off-board: other game): There a decoy has to be set up first.
- #358 (off-board: other game): There the move is …Na1, not …Nxa3.
- #359 (off-board: other game): There …Na1 threatens …Nb3 mate.
- #360 (off-board: other game): There …Qc7+ or …Qc6 wins: White loses the queen or is mated.
- #361 (off-board: other game): The bishop-and-knight mating pattern from that game is worth knowing.
- #385 (judgement): There were other ways for White to convert at various points.
- #390 (judgement): If Black had to win, the plan would be to play the ending and outplay the opponent.

## Self-check

`selfcheck.py` replays every record from the game record alone: from.fen, every line/move/then with its check and mate marks, every `checks` token, and the what-if changes reaching board.fen. It verifies every screenConfirmed claim against a frame read within 30 s, and runs the six-word guard against his captions. **Result: 391 records, 0 failures; 36 screen confirmations verified. qg.py: 0 hits.**
