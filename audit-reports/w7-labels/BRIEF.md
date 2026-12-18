# Grader brief (worker7)

You grade whether a chess coach app SAYS each of a streamer's (Danya's) teaching ideas on the board where he said it.
You change no code and run no tests. Read only what is named here.

Input: a packet file (JSON list). Each item: id, kind, file ("board" or "lesson"), idea (his idea, paraphrased),
fen (his board), moves (the move(s) played on the pair boards), nKept (how many sentences the app kept there),
sentences (the up-to-20 kept sentences most likely to carry the idea: on = the move it was read on,
ch = live|review, computer = the computer that wrote it, text).

If the 20 sentences do not settle it and you suspect the idea is said elsewhere, you MAY grep the full dump:
`grep -F '"san": "<move>"' audit-reports/w7-bulk-<round>-*.jsonl | grep -F '<fen>'` and read its "live"/"review"
arrays (each entry is "computer: text"). Do this only when needed.

## Labels
For file = "board":
- `<computer>` — a kept sentence states his idea INCLUDING ITS POINT (the why/consequence/verdict he gives). Use that sentence's computer name.
- `partial:<computer>` — his move or squares are named but without his point, or his idea appears only inside a played-out line (e.g. a tryLines/lineTactics "After … …" sequence).
- `none` — not said (also when a kept sentence says the opposite; say so in why).
- `board-doubt` — the idea is about a different board than the pair boards (say which: earlier/later move, the final position, etc.).
- `not-chess` — the idea is not a chess claim.

For file = "lesson" (kinds practical/principle/habit):
- `<computer>` — said on these boards.
- `remark` — a general remark (stream talk, psychology, study advice) no board fact could carry.
- `none` — a chess lesson that could be said but is not.

Be STRICT: the full label only when his POINT is said, not merely his move. A verdict idea ("a big mistake", "White is better")
needs a sentence with the same verdict on that move/position. An opening-name idea needs the same name.
`why`: one short sentence in your own words (max ~20 words). Never quote his idea at length.

## Output
Write a JSON list to the output path you are given: [{"id", "round", "file", "label", "why"}], one entry per packet item, every item exactly once.
Write the file with a short Python or the Write tool; validate it parses and has every id. Then reply with just: the file path and the label counts.
