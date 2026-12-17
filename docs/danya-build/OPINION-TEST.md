# The opinion test (David 2026-12-16: "Drop the opinions from the percentages.")

The score is ideas said (whole, or corrected with a true statement) over ideas that should
be said. An OPINION never counts, in either direction.

- **CHECKABLE** — an engine read or the board itself can say true or false: material, mate,
  a threat, a square covered or attacked, a pawn weak by structure (isolated, backward,
  doubled, unguardable by a pawn), an eval or a better/worse comparison ("X is the best
  move", "White is a little better", "this loses a pawn"), a plan whose moves are legal and
  good on a read, a named opening, a move's purpose that the board shows.
- **OPINION** — taste, character, risk, style, practicality for humans, how hard a line is
  to play, how fun / annoying / ambitious / dry / drawish / solid-in-spirit it is, "I like
  it", "the sharpest choice", "most reward", "keeps the balance of risk", "the practical
  choice", or any judgement no read can settle.
- **MIXED** — a checkable claim with an opinion half. Drop the opinion half and judge the
  checkable half alone: a no-why whose only missing part is the opinion half becomes
  said; if the checkable half is missing, it stays missing.

Rows: `audit-reports/mirror/opinion-<video>.json` ({id: {class, half_dropped,
new_verdict, reason}}). Score with and without: `python3 scripts/danya-gold/score-no-opinion.py`.
Maps: split a mixed idea and set the opinion half aside (`setAsideBy: opinion`).

## For the MAP (every future map)

- Set aside as `opinion` (setAsideBy `opinion`, NOT COUNTED): taste, character, risk, style,
  practicality for humans, difficulty to play, his own preferences and feelings, the
  opponent's state of mind, and maxims with no board content ("small details matter",
  "one pawn is not worth much in the middlegame", "good moves follow one logic").
- SPLIT a mixed idea: map the checkable half as the idea (its gist names only what a read
  can settle) and record the opinion half in `opinionHalf` (set aside, not counted).
  Example: "…Bd7 is the safest block but dry and drawish" → idea "…Bd7 is a top block and
  the game stays level"; opinionHalf "dry, drawish".
- Keep as ideas: board verdicts that a read can check ("X is the best move", "White is a
  little better", "this loses a pawn"), plans whose moves a read can grade, named openings
  and structures, database frequencies, and METHOD habits that name a board check ("scan for
  forks before the grab", "count the queen's squares"). A habit that is only a mindset
  ("never know what job a piece will have", "mistakes come on autopilot") is opinion.

## First classification (2026-12-16)

Five judged videos re-scored: `python3 scripts/danya-gold/score-no-opinion.py`. Rows and
reasons: `scripts/danya-gold/opinion-rows.py` (writes the opinion-<video>.json files).

## Live impressions are opinion (David 2026-12-16 7:38 PM CT: "agreed")
A mid-game impression or uncertainty about the position — "he feels he is getting crushed",
"he is not convinced White can cash in", "he sees no good answer", "probably a draw",
"he does not know where he went wrong" — is him reacting at speed, not teaching. It counts as
OPINION and comes out of the count. A claim he states as a lesson stays a claim even when
hedged: "White should have played a5", "…f6 was the decisive mistake", "f4 has a flaw".

## The line in the coach's own voice (David 2026-12-16 9:18 PM CT: "Agreed")
Opinion is OUT when it poses as a board claim or is the reason given for a move. A light human
touch is IN ("nice", "that's annoying for them", an occasional "trust yourself"), ~1–2 a game,
never in place of the why.
