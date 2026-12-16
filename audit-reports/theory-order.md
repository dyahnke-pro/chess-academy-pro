# Theory speedruns: which training videos they are, in order of readiness (2026-12-16, UTC)

**Source of truth (David 2026-12-16):** a video is a theory speedrun if it is on his playlist PLT1F2nOxLHOc80pNT3XH1xUDyeom46R3X. Fetched with yt-dlp on 2026-12-16: 81 entries. Held out, never touched: KNwKz9Ssi8c (on the playlist, entry 10), Y-a6cV08zDM, lLkqjBOGgek (not on it).

## Theory speedruns among the 37 training videos: 5

Before the playlist the known theory list was four (-FRuDd_oXz4, 358seoKegqA, 6si_sctYAS0, PmStO-m1Eu4). The playlist adds **J4WzTSR3hmo** (training #5, titled a "Top Gun" speedrun, but it is entry 1 of the theory playlist). The other 32 training videos are not on it.

Facts per video come from disk: gold list `wt-b1/data/danya-gold-<bench>/<id>.json`, game record `wt-r1/data/danya-build-benchmark-<bench>/clocks.json`, frame reads = bank boards in `haiku/bank-full/<id>.json` not marked recovered, maps in `*/audit-reports/map--<id>.json`.

| readiness | video | training # | playlist # | bench | ideas (gold) | game record | frame reads | map | what is missing to map / mirror it |
|---|---|---|---|---|---|---|---|---|---|
| 1 | -FRuDd_oXz4 (Four Knights) | 1 | 58 | r3 | 373 | 1 game, 85 plies (chess.com 79776002825) | 38 | yes, older method (2026-12-15: 302 mapped / 68 set aside / 3 unmapped in map--FRuDd_oXz4.json; MIRROR-ORDER says 372/373, #195 open) | the locked video, mirror in progress. Bring the map to the current method (screenConfirmed, what-ifs, board.game, engine d18) and close the open idea(s) |
| 2 | 358seoKegqA (Scandinavian) | 2 | 53 | r4 | 357 (+1 added) | 1 game, 136 plies (76621176643) | 26 | **current method (map6)**: 280 mapped / 78 set aside / 0 unmapped (after the 2026-12-16 verdict ruling) | ready to mirror |
| 3 | 6si_sctYAS0 (French Advance) | 3 | 9 | r1 | 166 gold + 3 added (169 in the map); a transcript gold list also exists | 1 game, 39 plies (frame-read game, no chess.com id) | 82 | yes on danya-map3 (154 / 15 / 0, 132 screen-confirmed), but without board.game, what-if pass or full d18 notes | upgrade to the current method (as done for 358seoKegqA today, about an hour); then mirror |
| 4 | J4WzTSR3hmo (French, Nimzowitsch) | 5 | 1 | r5 | 172 | 1 game, 71 plies (61454432179) | 23 | **current method (map6)**: 157 mapped / 15 set aside / 0 unmapped | ready to mirror |
| 5 | PmStO-m1Eu4 (Sicilian, the exchange) | 4 | 63 | r8 | 391 | 1 game, 78 plies (82021884419) | 20 | **current method (map6)**: 327 mapped / 64 set aside / 0 unmapped | ready to mirror |

Order rule used: most complete first (David 2026-12-15), so a map already in hand comes before one that has to be made, and the smaller unmapped one (J4Wz, 172 ideas) before the larger (PmStO, 391).

## Playlist videos that are not among the 37: 76

None of them has a gold idea list on disk (the only gold file found is for the held-out KNwKz9Ssi8c). 54 have a bank (frame reads and transcript chunks, plus a chess.com game id from which the record can be pulled), 13 have a bank without a game id, 8 have nothing on disk. Every one needs a gold list and a game record in a bench before it can be mapped.

| playlist # | video | title (start) | game record | frame reads | missing |
|---|---|---|---|---|---|
| 2 | 1Rejj6niwvo | Double Dose of Speedrun | no game id (frame-read boards only) | 44 | gold list; game record into a bench clocks.json (find the game first) |
| 3 | h-9MlTRN-fk | Opening Blunders!! | 1 game id(s) in the bank | 113 | gold list; game record into a bench clocks.json |
| 4 | IZN7fZFpzoc | Controlling Dark Squares | no game id (frame-read boards only) | 66 | gold list; game record into a bench clocks.json (find the game first) |
| 5 | Fz0_pECE5vo | Scandi as WHITE!? Chase The Queen! | no game id (frame-read boards only) | 46 | gold list; game record into a bench clocks.json (find the game first) |
| 6 | ILYWTV0uCio | Breaking Down The Trompowsky Attack | no game id (frame-read boards only) | 67 | gold list; game record into a bench clocks.json (find the game first) |
| 7 | GwJ8yk2hsT8 | Best Game So Far! Sacrifice to Win! | 1 game id(s) in the bank | 57 | gold list; game record into a bench clocks.json |
| 8 | PACqm__Sne8 | Finding Powerful Squares!! | no game id (frame-read boards only) | 70 | gold list; game record into a bench clocks.json (find the game first) |
| 10 | KNwKz9Ssi8c | held out: never touched | | | |
| 11 | C4xtj2rc0_k | Attacking the Kingside! | no game id (frame-read boards only) | 58 | gold list; game record into a bench clocks.json (find the game first) |
| 12 | Qe6L7y3bdjM | Forcing Positional Weaknesses | 1 game id(s) in the bank | 25 | gold list; game record into a bench clocks.json |
| 13 | 3Qw4AL8RDOw | Natural Developing Moves | 1 game id(s) in the bank | 16 | gold list; game record into a bench clocks.json |
| 14 | z92soIY1rSg | Checkmate! That's the Tactic! | 1 game id(s) in the bank | 63 | gold list; game record into a bench clocks.json |
| 15 | UDDLO-WuOmE | Wait!? Are You Cheating or NOT? | 1 game id(s) in the bank | 29 | gold list; game record into a bench clocks.json |
| 16 | GqdveDSL2SA | Miniature Game | nothing on disk |  | transcript, frame reads, game record and gold list |
| 17 | zprg2WbmgzQ | Exposing CHEATERS In the Caro-Kann Defense: Fantasy Variatio | 1 game id(s) in the bank | 28 | gold list; game record into a bench clocks.json |
| 18 | k4T6TJGOSA0 | Fantasy Variation Crash Course! | no game id (frame-read boards only) | 61 | gold list; game record into a bench clocks.json (find the game first) |
| 19 | o12epkA2jeE | What is The Bowdler Attack? | 1 game id(s) in the bank | 29 | gold list; game record into a bench clocks.json |
| 20 | TIpUDMzQVmU | TRAP THE QUEEN!! | nothing on disk |  | transcript, frame reads, game record and gold list |
| 21 | ugFdVSBkKoA | Fantasy Master Class! | nothing on disk |  | transcript, frame reads, game record and gold list |
| 22 | 9m3W5m6SkOY | Refuting Unsound Attacks | 1 game id(s) in the bank | 20 | gold list; game record into a bench clocks.json |
| 23 | gG_NzjqbyYo | Finding The Hippo Attack Annoying? TRY THIS!! | 1 game id(s) in the bank | 17 | gold list; game record into a bench clocks.json |
| 24 | 55gXMP9N5sM | What's a Tabia? | 1 game id(s) in the bank | 26 | gold list; game record into a bench clocks.json |
| 25 | fABTn305-Eg | Castle Queenside!!? | 1 game id(s) in the bank | 25 | gold list; game record into a bench clocks.json |
| 26 | 6nEI2p3ftgk | Understanding Positional Drawbacks | no game id (frame-read boards only) | 63 | gold list; game record into a bench clocks.json (find the game first) |
| 27 | 5MAKlJpkpsg | Defeat The Rossolimo Attack With G6!! | no game id (frame-read boards only) | 30 | gold list; game record into a bench clocks.json (find the game first) |
| 28 | bXAHcPB2hEk | Master Class for Attacking!! | 1 game id(s) in the bank | 33 | gold list; game record into a bench clocks.json |
| 29 | KwU9YZOZkQU | Unleashing Black's Tactical Power | 1 game id(s) in the bank | 82 | gold list; game record into a bench clocks.json |
| 30 | rMNFLg1gLoI | Avoid This Opening Trap!! | 1 game id(s) in the bank | 98 | gold list; game record into a bench clocks.json |
| 31 | Jt5bST3j-Cw | Strategize to Win: Isolating Weak Squares | 1 game id(s) in the bank | 82 | gold list; game record into a bench clocks.json |
| 32 | Oj04sSCzraE | Mastering the Maróczy Bind | 1 game id(s) in the bank | 13 | gold list; game record into a bench clocks.json |
| 33 | IEnsliJAt3U | IQP Strategy: Mastering Sicilian Defense | 1 game id(s) in the bank | 143 | gold list; game record into a bench clocks.json |
| 34 | OTPaZw39P-8 | Precision Defense | nothing on disk |  | transcript, frame reads, game record and gold list |
| 35 | rk_9n_Kj6EE | Masterclass: Victory with Tactical Play | 1 game id(s) in the bank | 48 | gold list; game record into a bench clocks.json |
| 36 | nSASokndzVQ | Mastering Alapin Sicilian Defense | 1 game id(s) in the bank | 91 | gold list; game record into a bench clocks.json |
| 37 | YzI6qI-33_U | Understanding the Accelerated Dragon!! | 1 game id(s) in the bank | 55 | gold list; game record into a bench clocks.json |
| 38 | 6uFhzy3VnXA | Crushing Through the Kingside | no game id (frame-read boards only) | 73 | gold list; game record into a bench clocks.json (find the game first) |
| 39 | kQHOIgVhyow | Mastering Transitions in The King’s Indian Opening | 1 game id(s) in the bank | 31 | gold list; game record into a bench clocks.json |
| 40 | LLidbvIUZ5I | Finegold Once Said "Never Play F5" | 1 game id(s) in the bank | 19 | gold list; game record into a bench clocks.json |
| 41 | nkDlJMpLezk | Best Game So Far!! | 1 game id(s) in the bank | 17 | gold list; game record into a bench clocks.json |
| 42 | kO23hnArI4Y | Winning with Strategy!! | 1 game id(s) in the bank | 36 | gold list; game record into a bench clocks.json |
| 43 | JXqgHjE14K4 | Taking Down the Wing Gambit!! | 1 game id(s) in the bank | 13 | gold list; game record into a bench clocks.json |
| 44 | EiH21nGiRGs | Obliterate the Open Sicilian! | 1 game id(s) in the bank | 31 | gold list; game record into a bench clocks.json |
| 45 | r7W4yl6y29c | Stunning Sicilian Showdown!! | 1 game id(s) in the bank | 40 | gold list; game record into a bench clocks.json |
| 46 | B7r1bgPEyIQ | CRUSHING the Modern Defense | 1 game id(s) in the bank | 116 | gold list; game record into a bench clocks.json |
| 47 | dqYU2XP72pM | Bishop & Knight for a Rook?! Sneaky!! | 1 game id(s) in the bank | 31 | gold list; game record into a bench clocks.json |
| 48 | O0JmBfMtiWs | The Power of Counterplay: Exploiting Weaknesses | 1 game id(s) in the bank | 14 | gold list; game record into a bench clocks.json |
| 49 | YXz0xSbhY70 | Win the Center, Win the Game!! | no game id (frame-read boards only) | 149 | gold list; game record into a bench clocks.json (find the game first) |
| 50 | f8alAsVJRc8 | The Value of Retreating Moves | 1 game id(s) in the bank | 14 | gold list; game record into a bench clocks.json |
| 51 | _X7t6o3o6JM | Elevate Your Elo to the Stars! | 1 game id(s) in the bank | 67 | gold list; game record into a bench clocks.json |
| 52 | UiNSl_OnvDQ | From Worse to Victory! Art of the Comeback!! | 1 game id(s) in the bank | 26 | gold list; game record into a bench clocks.json |
| 54 | G_V3C8LQ_ik | GM Naroditsky’s Speed Run | 1 game id(s) in the bank | 96 | gold list; game record into a bench clocks.json |
| 55 | 11hlPJYNX_s | Grandmasters Blunder Mate Too!! | nothing on disk |  | transcript, frame reads, game record and gold list |
| 56 | lryqtSMy4pY | What an End Game! Deep Analysis | 1 game id(s) in the bank | 173 | gold list; game record into a bench clocks.json |
| 57 | dqhX895Md84 | Exploiting the Bongcloud!! | no game id (frame-read boards only) | 54 | gold list; game record into a bench clocks.json (find the game first) |
| 59 | F7UDk49ESWs | Decisive Tactics, Brilliant Checkmate!! | 1 game id(s) in the bank | 99 | gold list; game record into a bench clocks.json |
| 60 | RzfG5SfKRak | London System Unveiled | 1 game id(s) in the bank | 151 | gold list; game record into a bench clocks.json |
| 61 | Q0CTfDwnd3A | Exploding the Center | 1 game id(s) in the bank | 42 | gold list; game record into a bench clocks.json |
| 62 | JKxlT73xpYo | How to Kill the French Defense | 1 game id(s) in the bank | 136 | gold list; game record into a bench clocks.json |
| 64 | Ov4J-FZWoQg | Mastering the Belgrade Gambit | 1 game id(s) in the bank | 44 | gold list; game record into a bench clocks.json |
| 65 | zEqoGIgzk1E | Unveiling the Strategy | 1 game id(s) in the bank | 88 | gold list; game record into a bench clocks.json |
| 66 | ecbOBKL_hos | Closed Sicilian Deconstructed | nothing on disk |  | transcript, frame reads, game record and gold list |
| 67 | ukVf_JfGTOw | The Power of a Knight on H7! | 1 game id(s) in the bank | 28 | gold list; game record into a bench clocks.json |
| 68 | 2jXSWOTKx8M | EPIC Endgame Analysis!! | 1 game id(s) in the bank | 114 | gold list; game record into a bench clocks.json |
| 69 | bFLEuc7G7YA | The Alapin Antidote: Smith-Mora's Downfall | 1 game id(s) in the bank | 70 | gold list; game record into a bench clocks.json |
| 70 | tWGrKGoNNEA | Mastering the Rubenstein Defense | 1 game id(s) in the bank | 87 | gold list; game record into a bench clocks.json |
| 71 | C6vYlx-lS6g | The Glek System Explained | 1 game id(s) in the bank | 36 | gold list; game record into a bench clocks.json |
| 72 | W8YPj9QMtEs | Amazing Game!! London System Analysis | 1 game id(s) in the bank | 17 | gold list; game record into a bench clocks.json |
| 73 | DnJl1cmihNQ | Two in One!! | 1 game id(s) in the bank | 65 | gold list; game record into a bench clocks.json |
| 74 | kWk-UW7GdnY | Sicilian - Alapin Variation In-Depth Analysis | 1 game id(s) in the bank | 85 | gold list; game record into a bench clocks.json |
| 75 | vbWQt7Qn_eQ | Restarting the Speedrun Soon!? | 1 game id(s) in the bank | 18 | gold list; game record into a bench clocks.json |
| 76 | ktoa6lk6qNk | Speedrun Is Back!! | 1 game id(s) in the bank | 107 | gold list; game record into a bench clocks.json |
| 77 | C2unZJEz01o | Strategic Warfare!! | 1 game id(s) in the bank | 65 | gold list; game record into a bench clocks.json |
| 78 | IHjt6amFgyE | Mastering the Dragodorf!! High Quality Game Vs NM!! | nothing on disk |  | transcript, frame reads, game record and gold list |
| 79 | Ust1WJO7KQ0 | Danya Defeats Exposed Cheater | 1 game id(s) in the bank | 126 | gold list; game record into a bench clocks.json |
| 80 | srNXYAsaX7I | Unlocking IQP Positions | nothing on disk |  | transcript, frame reads, game record and gold list |
| 81 | 6WyNj23mrCc | CRUSHING the Sicilian with the Alapin | no game id (frame-read boards only) | 162 | gold list; game record into a bench clocks.json (find the game first) |


Update 2026-12-16 (later): 358seoKegqA, PmStO-m1Eu4 and J4WzTSR3hmo are all mapped on the current method (danya-map6). Still to bring up to it: -FRuDd_oXz4 (old method, 3 unmapped) and 6si_sctYAS0 (danya-map3, no board.game, what-if pass or full d18 notes).
