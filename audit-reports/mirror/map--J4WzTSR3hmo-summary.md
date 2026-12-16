# Map of J4WzTSR3hmo: summary (2026-12-16; hand pass)

Video: the first game of his fourth speedrun (French with …Nc6, called a "Top Gun" speedrun). It is on David's theory playlist. He plays **White** (account FrankfurtAirport): FrankfurtAirport–rockyMcmarley, 15+10, chess.com 61454432179, 1-0 by mate (36.Qg4#, 71 plies). The theme is punishing passive opening play. After the French with …Nc6 …d6 …h6 …b6, White plays d5 to open the e-file. Bxd7+, a3 and Qe2+ win the a6 knight. Simplification follows, then Nc6 with a discovered attack wins both rooks. The live game runs to about 1391 s; the review runs to about 1950 s.

Map: `audit-reports/map--J4WzTSR3hmo.json`, 172 records, ids 0–171 = the gold ideas (data/danya-gold-r5). Sources: `audit-reports/map-src-J4WzTSR3hmo/`, which holds:
- `recs_a..d.py`: every idea's board spec and our own gist
- `build.py`
- `eng18.py` + `eng18.jsonl`: Stockfish depth 18, multipv 3, on every record board
- `engnotes.py`, `finalize.py`, `selfcheck.py`, `qg.py`

Human lines: `human-lines-map--J4WzTSR3hmo.jsonl` (3). His words were read from the transcript chunks and the video's auto-captions, which were downloaded locally, used as reference only and not committed. The first-pass file from earlier today is replaced.

## Counts

- **Mapped: 158.** By board kind: game 67, general 88 (some on review lines), line 3.
- **Set aside: 14.** In the six categories: not-chess 8, remark 4, off-board 1 (people), opinion 1. #107 (the game is over) is now mapped as a board verdict (d18 +14.84).
- **Unmapped: 0. 100% mapped: 172 of 172.**
- **Screen-confirmed: 31.** Evidence: {'words+game-order': 90, 'screen+words': 31, 'words+replay': 36}.
- **hasWhy:false: 51.** Whose: {'both': 47, 'opponent': 23, 'student': 87}.
- **What-ifs: 0.** No idea fixes a hypothetical board.
- **Engine:** every mapped record has a depth-18 note; `checkerFlag` on 4.

## Sections: play and review

Every record has `section` ('play' = said while the game is played; 'review' = said after the game ended, including talk about the finished game). Boundary **1407 s**. Evidence: in the auto-captions he gives the mate Qg4# at about 1401–1405 s, and at about 1409–1412 s he says the first speedrun game is in the books. The gold's gameEndsAt is 1390.8, its last live idea. The bank's last move (ply 71) is at 1375.5 s. The review opens at 1421 s.

| section | records | mapped | set aside | unmapped |
|---|---|---|---|---|
| play | 129 | 122 | 7 | 0 |
| review | 43 | 36 | 7 | 0 |

Checked by `audit-reports/map-sections/sectioncheck.py` (every record has a section matching the boundary, no review record says "live game" and no play record says "post-game review", counts agree): 0 failures.

## Readings to check first

- **#111:** the gold had Rxe7; his words name the knight check Nd7+ (the game move). #112 Bd4+ is the second way he gives.
- **The review's alternatives at ply 15** (…Ne7 Re1, …Ne5 giving a pawn, …Nb8 Re1+) are mapped as lines from the game board, with his evaluations checked by the engine.
  - …Ne5 is the best of them (+1.77, against +2.71 for …Ne7), so his instinct is right.
- **#138** has implied moves (…dxe5, dxe5, …Nd7), listed in `inferredMoves`.
- **#146** names Qe2 and the knight going to d4 as follow-ups. They are not replayed as a line.

## Where the engine disagrees with him (`checkerFlag`)

- #11: c4 is d18's best move here (+1.02, against +0.69 for the game's Nc3); avoiding it is a matter of style, not strength
- #29: d18 prefers e5 here (+1.77); d5 is still strong (+1.40)
- #38: In that line Qe2 is much weaker by d18 (+0.55 against +2.85 for Bb5+)
- #143: d18 gives White +1.40 after d5: clearly better, not yet close to winning

Where the engine agrees, the `engine` field says so. Examples:
- Bb5+ before Re1 is the best move;
- Bxd7+ is the best move;
- a3 (+5.32) and Qe2+ are the best moves;
- …b6 was the real mistake (+1.66, against +0.81);
- Nxb8+ before Nxd5 is right;
- Nc6 with the discovered attack is the best move;
- Nd7+ and Bd4+ are equal.

## Set-asides (six categories: opinion, remark, not-chess, off-board, other game, garbled)

- #0 (not-chess): The theme of this speedrun: he plays the openings he recommends to most club players.
- #1 (not-chess): He expects to make opening mistakes and will go over the theory afterwards.
- #2 (not-chess): Every game will stress sound opening development.
- #5 (remark): Beginners play such moves a lot, so you need to know how to punish them.
- #102 (not-chess): Openings do matter at low ratings; he will teach opening ideas and how to punish bad ones.
- #109 (remark): He asks viewers which two moves pick up the bishop (answered in #111-#112).
- #128 (not-chess): He is laying groundwork now that he can refer to later against stronger players.
- #144 (remark): He asks the viewers where the c6 knight should go.
- #166 (not-chess): It was game one of his fourth speedrun, which centres on openings.
- #167 (remark): His repertoire: e4 as White, the King's Indian against d4, the Accelerated Dragon against e4.
- #168 (off-board / people): His opponent played well for the rating.
- #169 (opinion): A simple first game.
- #170 (not-chess): He will give recommendations against all the openings the student meets.
- #171 (not-chess): Concrete theory will come later, around 800-900.

## Self-check

`selfcheck.py` replays every record from the game record alone and verifies every screenConfirmed claim against a frame read within 30 s. It also runs the six-word guard against his captions; the gists were also checked against the full auto-captions. **Result: 172 records, 0 failures; 31 screen confirmations verified. qg.py: 0 hits.**
