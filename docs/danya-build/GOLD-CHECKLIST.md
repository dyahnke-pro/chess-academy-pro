# GOLD CHECKLIST — board accuracy per video (bar 99.6%, play + review boards)

Tick a column only with its number. Database sample games are excluded (`other-game`).
Phase 1 of `PLAN.md`. Accuracy = boards correct / boards checked, play and review separately.

How a board is checked (2026-12-08, board session): `screen-track.py pick` reads one frame every 5 s
and PICKS the board among the real game's positions (recover-boards) and legal lines 1–2 moves from
them or from a board already picked — it can never invent a board. A pick needs 63+/64 squares.
`repin-boards.py` pins each idea to the frame inside its stretch of talk. A pick is "sure" when the
run of frames on that board has a margin ≥ 2 (another board would need two more exact misreads);
every closer pick is looked at by eye, plus 10 random ideas a video. An idea that names a move and sits
one ply from the screen's board via that move keeps the tagger's board (`boardAdjacentVia`).
Held out (named, not counted): `unreadable` (no candidate reads 63+; a tie; an unmatched board in his
live-play layout = one of his games the chess.com archive lacks), `other-game` (a clear board far from
every candidate in a non-live layout: database samples) — excluded from training.
Candidates = the matched games plus every game of the same account in the session (session-games.py).
Reader (2026-12-08 evening): pool sampling made deterministic and 500 examples a label; every video
was re-picked with it (`pick2`) and the by-eye verdicts hold only for the pick they judged. Data: danya-build-data
`data/danya-build-backup/board-check/`.

| # | video | source | ideas | real game found | board check run | spot-check (10) | play acc | review acc | gold |
|---|---|---|---|---|---|---|---|---|---|
| 1 | -B2wrOqn5sQ | Haiku merged | 476 | [x] by hand: PogChamps 3 commentary, RainnWilson vs TurboFisto (Moistcr1tikal), 2 games (chess.com 7930996683, 7932323877) | [x] 803 frames; 22 ok, 441 fixed, 13 unreadable (his commentary of their game: the bank had no board) | [x] 10/10 | 100% (38/38) | 100% (425/425; 13 held out) | [x] |
| 2 | -FRuDd_oXz4 | Haiku merged | 373 | [x] 1 game, 38/38 bank moments placed | [x] 525 frames; 134 ok, 225 fixed, 14 unreadable (game 2 vs Calum_Miller is not in the chess.com archive: held out) | [x] 10/10 + 1 close | 100% (167/167; 0 held out) | 100% (192/192; 14 held out) | [x] |
| 3 | -Y5bZoD6TM0 | Haiku merged | 381 | [x] 1 game, 55/55 bank moments placed | [x] 597 frames; 137 ok, 150 fixed, 90 unreadable, 4 other-game | [x] 10/10 + 3 close (1 wrong, held) | 100.0% (96/96) | 100.0% (191/191; 90 held out, 4 sample excluded) | [x] |
| 4 | 0ipLPOAN_m8 | Haiku merged | 455 | [x] 1 game, 74/74 bank moments placed | [x] 683 frames; 176 ok, 153 fixed, 126 unreadable, 0 other-game | [x] 10/10 + 18 close (2 unsure, held) | 100.0% (298/298; 67 held out) | 100.0% (31/31; 59 held out) | [x] |
| 5 | 1671V8LrEwk | gold (5-game benchmark) | 94 | [x] 1 game, 39/45 bank moments placed | [x] 235 frames (final reader); 67 ok, 20 fixed, 2 unreadable, 5 other-game (McNab–Rozentalis sample) | [x] 10/10 + all close picks seen | 100% (82/82; 0 held out) | 100% (5/5; 2 held out, 5 sample excluded) | [x] |
| 6 | 1AMYr01rkHE | Haiku merged | 247 | [x] 1 game, 64/68 bank moments placed | [x] 354 frames; 91 ok, 151 fixed, 5 unreadable, 0 other-game | [x] 10/10 + all close picks seen | 100.0% (106/106; 5 held out) | 100.0% (136/136) | [x] |
| 7 | 1rcEbI44WqE | Haiku merged | 149 | [x] 1 game, 90/90 bank moments placed | [x] 243 frames; 126 ok, 23 fixed, 0 unreadable, 0 other-game | [x] 10/10 + 1 close | 100.0% (143/143) | 100.0% (6/6) | [x] |
| 8 | 1tbpB-Qrqds | Haiku merged | 361 | [x] 1 game, 20/20 bank moments placed | [x] 626 frames; 142 ok, 142 fixed, 71 unreadable, 6 other-game | [x] 10/10 + all close picks seen | 100.0% (215/215; 57 held out) | 100.0% (69/69; 14 held out, 6 sample excluded) | [x] |
| 9 | 25w0mYsx_Lk | Haiku merged | 160 | [x] 1 game, 23/23 bank moments placed | [x] 270 frames; 71 ok, 88 fixed, 1 unreadable, 0 other-game | [x] 10/10 + all close picks seen | 100.0% (122/122; 1 held out) | 100.0% (37/37) | [x] |
| 10 | 26ZXZEiudhA | gold (5-game benchmark) | 192 | [x] 1 game, 38/41 bank moments placed | [x] 381 frames; 99 ok, 83 fixed, 7 unreadable, 3 other-game | [x] 10/10 + all close picks seen | 100% (133/133; 3 held out) | 100% (49/49; 4 held out, 3 sample excluded) | [x] |
| 11 | 2Mys0GRUgM4 | gold (5-game benchmark) | 122 | [x] 1 game, 32/33 bank moments placed | [x] 253 frames; 94 ok, 25 fixed, 3 unreadable | [x] 10/10 + all close picks seen | 100% (108/108; 0 held out) | 100% (11/11; 3 held out) | [x] |
| 12 | 2cZZQyrF_HU | Haiku merged | 127 | [x] 1 game, 20/20 bank moments placed | [x] 336 frames; 58 ok, 57 fixed, 9 unreadable, 3 other-game | [x] 10/10 (other-game frames: a database game, by eye) | 100.0% (91/91) | 100.0% (24/24; 9 held out, 3 sample excluded) | [x] |
| 13 | 358seoKegqA | Haiku merged | 357 | [x] 1 game, 26/26 bank moments placed | [x] 623 frames; 122 ok, 221 fixed, 14 unreadable, 0 other-game | [x] 10/10 + 2 changed picks seen | 100.0% (260/260; 6 held out) | 100.0% (83/83; 8 held out) | [x] |
| 14 | 3XUh57mV8a8 | Haiku merged | 221 | [x] 1 game, 40/105 bank moments placed | [x] 277 frames; 77 ok, 121 fixed, 23 unreadable, 0 other-game | [x] 10/10 + all close picks seen | 100.0% (129/129; 3 held out) | 100.0% (69/69; 20 held out) | [x] |
| 15 | 3dnTa3IoD9g | Haiku merged | 279 | [~] the video reviews his OTB US Open rounds 6–7 (not on chess.com); the matched blitz game only shares the opening: its boards are held out | [x] 497 frames; 24 ok, 89 fixed, 166 unreadable, 0 other-game | [x] 10/10 + all close seen; 166 held out: boards of games outside chess.com (other board theme), by eye | 100.0% (34/34) | 100.0% (79/79; 166 held out) | [x] |
| 16 | 3nyxVHwDCTY | Haiku merged | 488 | [x] 1 game, 64/64 bank moments placed | [x] 716 frames; 159 ok, 291 fixed, 33 unreadable, 5 other-game | [x] 10/10 | 100.0% (199/199; 4 held out) | 100.0% (251/251; 29 held out, 5 sample excluded) | [x] |
| 17 | 475QvJRimkI | gold (5-game benchmark) | 293 | [x] 1 game, 39/39 bank moments placed | [x] 756 frames; 160 ok, 117 fixed, 16 unreadable | [x] 10/10 + all close picks seen (1 changed pick re-checked: right) | 100% (165/165; 3 held out) | 100% (112/112; 13 held out) | [x] |
| 18 | 6si_sctYAS0 | gold (5-game benchmark) | 168 gold + 248 Haiku | [x] 1 game, 48/82 bank moments placed | [x] 388 frames; 285 ok, 85 fixed, 46 unreadable (26 ties) | [x] 20/20 (gold+Haiku), no close picks | 100% (220/220; 1 held out) | 100% (150/150 incl. analysis lines; 45 held out) | [x] |
| 19 | 7f2sPY2U204 | Haiku merged | 315 | [x] 1 game, 61/61 bank moments placed | [x] 373 frames; 151 ok, 144 fixed, 3 unreadable, 17 other-game | [x] 9/9 (+1 held) + all close seen; samples = database game, by eye | 100.0% (211/211; 3 held out, 17 sample excluded) | 100.0% (84/84) | [x] |
| 20 | 8O4UG9NtUoM | Haiku merged | 157 | [x] 1 game, 26/31 bank moments placed | [x] 285 frames; 88 ok, 64 fixed, 3 unreadable, 2 other-game | [x] 10/10 | 100.0% (114/114) | 100.0% (38/38; 3 held out, 2 sample excluded) | [x] |
| 21 | 91lZ8sfu-XU | Haiku merged | 167 | [x] 1 game, 15/15 bank moments placed | [x] 198 frames; 87 ok, 75 fixed, 5 unreadable, 0 other-game | [x] 10/10 | 100.0% (114/114) | 100.0% (48/48; 5 held out) | [x] |
| 22 | AtNlFBWBWPw | Haiku merged | 282 | [x] 1 game, 43/47 bank moments placed | [x] 480 frames; 226 ok, 50 fixed, 6 unreadable, 0 other-game | [x] 9/9 + all close seen | 100.0% (232/232; 6 held out) | 100.0% (44/44) | [x] |
| 23 | CZC9BI_joNU | Haiku merged | 264 | [x] 2 games, 19/32 bank moments placed | [x] 443 frames; 63 ok, 199 fixed, 2 unreadable, 0 other-game | [x] 10/10 | 100.0% (251/251; 2 held out) | 100.0% (11/11) | [x] |
| 195 | D7sbbap9lIc | Haiku merged | 195 | [x] 1 game, 23/23 bank moments placed | [x] 266 frames; 86 ok, 88 fixed, 21 unreadable, 0 other-game | [x] 9/9 + all close seen | 100.0% (136/136; 2 held out) | 100.0% (38/38; 19 held out) | [x] |
| 25 | Dj_hLEdDpAg | Haiku merged | 325 | [x] 1 game, 49/65 bank moments placed | [x] 488 frames; 101 ok, 180 fixed, 41 unreadable, 3 other-game | [x] 10/10 + all close picks seen | 100.0% (222/222; 21 held out) | 100.0% (59/59; 20 held out, 3 sample excluded) | [x] |
| 26 | DqBi8Zt412s | Haiku merged | 213 | [x] 1 game, 30/46 bank moments placed | [x] 283 frames; 127 ok, 75 fixed, 11 unreadable, 0 other-game | [x] 10/10 + all close seen | 100.0% (117/117) | 100.0% (85/85; 11 held out) | [x] |
| 27 | EfHnGTCO1s4 | Haiku merged | 222 | [x] 1 game, 50/99 bank moments placed | [x] 375 frames; 135 ok, 82 fixed, 5 unreadable, 0 other-game | [x] 10/10 + all close picks seen (1 unsure, held) | 100.0% (80/80; 2 held out) | 100.0% (137/137; 3 held out) | [x] |
| 28 | HiCeU8tIh0U | Haiku merged | 148 | [x] 1 game (found by hand-session search: senseidanya, 2020-10-26) | [x] 244 frames; 53 ok, 74 fixed, 21 unreadable, 0 other-game | [x] 10/10 + all close picks seen | 100.0% (85/85; 5 held out) | 100.0% (42/42; 16 held out) | [x] |
| 29 | HvrXmUORIcQ | Haiku merged | 172 | [x] 1 game, 55/62 bank moments placed | [x] 233 frames; 149 ok, 18 fixed, 5 unreadable, 0 other-game | [x] 10/10 | 100.0% (149/149; 1 held out) | 100.0% (18/18; 4 held out) | [x] |
| 30 | INCkZzSMk98 | Haiku merged | 314 | [x] 1 game, 36/42 bank moments placed | [x] 396 frames; 70 ok, 227 fixed, 4 unreadable, 13 other-game | [x] 10/10 + all close picks seen | 100.0% (187/187) | 100.0% (110/110; 4 held out, 13 sample excluded) | [x] |
| 31 | J4WzTSR3hmo | Haiku merged | 172 | [x] 1 game, 23/23 bank moments placed | [x] 391 frames; 77 ok, 95 fixed, 0 unreadable, 0 other-game | [x] 10/10 | 100.0% (128/128) | 100.0% (44/44) | [x] |
| 32 | JzGMXud3GWE | Haiku merged | 283 | [x] 1 game, 16/16 bank moments placed | [x] 1458 frames; 3 ok, 280 fixed, 0 unreadable, 0 other-game | [x] 9/9 | 100.0% (63/63) | 100.0% (220/220) | [x] |
| 33 | KAH-POAsnyE | Haiku merged | 186 | [x] 1 game, 58/59 bank moments placed | [x] 296 frames; 108 ok, 78 fixed, 0 unreadable, 0 other-game | [x] 9/9 + all close picks seen | 100.0% (130/130) | 100.0% (56/56) | [x] |
| 34 | KPFxQ-DpG3E | Haiku merged | 208 | [x] 1 game, 26/26 bank moments placed | [x] 1091 frames; 1 ok, 206 fixed, 1 unreadable, 0 other-game | [x] 10/10 | 100.0% (123/123; 1 held out) | 100.0% (84/84) | [x] |
| 35 | KwbAHRLJ1RY | Haiku merged | 246 | [x] 1 game, 31/31 bank moments placed | [x] 444 frames; 192 ok, 18 fixed, 36 unreadable, 0 other-game | [x] 10/10 | 100.0% (208/208) | 100.0% (2/2; 36 held out) | [x] |
| 36 | Lkxw7bVvnHs | Haiku merged | 185 | [x] 1 game, 35/36 bank moments placed | [x] 300 frames; 115 ok, 70 fixed, 0 unreadable, 0 other-game | [x] 10/10 | 100.0% (137/137) | 100.0% (48/48) | [x] |
| 37 | MMELgpZ4CeQ | Haiku merged | 287 | [x] 1 game, 31/56 bank moments placed | [x] 446 frames; 88 ok, 151 fixed, 48 unreadable, 0 other-game | [x] 10/10 + all close picks seen | 100.0% (191/191; 22 held out) | 100.0% (48/48; 26 held out) | [x] |
| 38 | Mre1JH64oWs | Haiku merged | 128 | [x] 1 game, 20/23 bank moments placed | [x] 189 frames; 55 ok, 62 fixed, 11 unreadable, 0 other-game | [x] 9/9 | 100.0% (57/57) | 100.0% (60/60; 11 held out) | [x] |
| 39 | Nd2NeAbF3k8 | Haiku merged | 252 | [x] 1 game, 62/85 bank moments placed | [x] 316 frames; 182 ok, 61 fixed, 9 unreadable, 0 other-game | [x] 10/10 | 100.0% (163/163) | 100.0% (80/80; 9 held out) | [x] |
| 40 | Nl9vUi1_ha0 | Haiku merged | 314 | [x] 1 game, 38/79 bank moments placed | [x] 373 frames; 119 ok, 128 fixed, 63 unreadable, 4 other-game | [x] 9/9 | 100.0% (94/94) | 100.0% (153/153; 63 held out, 4 sample excluded) | [x] |
| 41 | OE2pJpVVzYw | Haiku merged | 189 | [x] 1 game, 29/29 bank moments placed | [x] 257 frames; 114 ok, 75 fixed, 0 unreadable, 0 other-game | [x] 10/10 | 100.0% (123/123) | 100.0% (66/66) | [x] |
| 42 | OMpuTbOzyoc | Haiku merged | 335 | [x] 1 game, 18/31 bank moments placed | [x] 422 frames; 143 ok, 190 fixed, 0 unreadable, 2 other-game | [x] 10/10 + all close picks seen (read without its own examples: they taught a king as a rook) | 100.0% (179/179) | 100.0% (154/154, 2 sample excluded) | [x] |
| 43 | PmStO-m1Eu4 | Haiku merged | 391 | [x] 1 game (found by hand, 2023-07-02) | [x] 741 frames; 86 ok, 284 fixed, 21 unreadable, 0 other-game | [x] 10/10 | 100.0% (224/224; 14 held out) | 100.0% (146/146; 7 held out) | [x] |
| 44 | QJ3YfBMrVls | Haiku merged | 213 | [x] 1 game, 42/42 bank moments placed | [x] 423 frames; 79 ok, 78 fixed, 34 unreadable, 22 other-game | [x] 10/10 | 100.0% (111/111; 2 held out) | 100.0% (46/46; 32 held out, 22 sample excluded) | [x] |
| 45 | QVw89_6fh2Y | Haiku merged | 266 | [x] 1 game, 66/73 bank moments placed | [x] 319 frames; 129 ok, 126 fixed, 7 unreadable, 4 other-game | [x] 10/10 | 100.0% (166/166) | 100.0% (89/89; 7 held out, 4 sample excluded) | [x] |
