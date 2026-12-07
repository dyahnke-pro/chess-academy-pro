# THE WORD-BY-WORD STANDARD for gold (David 2026-12-07, LOCKED)

David: "line by line, move by move, word by word on the gold standard templates. Make sure
NOTHING is left out." This replaces "tag the moments": a tagger that reads moments can skip
a sentence and nobody can tell. A ledger cannot.

## Source
- His ORIGINAL English captions only (YouTube track `en-orig`). Never the `en` track: on
  videos with a dubbed audio track it is a machine translation ("tower" for rook).
- The bank is NOT the source of words: it kept 43% of them. Boards come from the bank,
  and past tracking loss from the recovered game (chess.com PGN).

## The ledger (`scripts/danya-gold/build-ledger.py`)
His whole transcript is cut into numbered pieces of ~30 words, each with its time and the
board on screen. For EVERY piece, in order, without skipping:
1. Read every word. Say to yourself what he claims, move by move: each move he plays,
   names, recommends, rejects; each threat, plan, evaluation, lesson, habit, practical
   remark, story, history, how much a choice matters.
2. For each claim: point `gold` to the gold idea that states it (index into the gold file;
   the same claim — same move/square/plan/point, same side), or ADD a new gold idea.
3. A piece with no teaching gets `none` with ONE allowed reason: greeting/sign-off,
   chat/viewer names, music/ads, clock-only noise, repeat of the piece before,
   unintelligible, thinking aloud with no claim. Anything else is a teaching piece.
   "Small talk", "advice", "general", "recap", "a try" are NOT reasons: those are ideas.
4. A claim that runs over two pieces belongs to both.
`check` must report 0 unaccounted pieces. A gold idea tied to no piece is re-placed or
explained.

## Each new idea (same fields as the gold files)
t (time of the words), fen (board he means; null + boardMissing + movePath when it is not
on screen), san, idea (our words, max 15, never 6+ of his words in a row), kind, about
(board/try/general), register (live while he plays the game, review after; the game's end is
where the game actually ends — "gg", "resigns", mate — not the last board the bank has),
source "ledger", engine check: every chess claim on a board through Stockfish (depth 18,
nice 19); `checkerFlag` with the engine-true version where he is wrong (Danya can make
mistakes, we won't).

## Who checks
Two passes are not enough by themselves. The LEAD reads every piece marked `none`, every
added idea, and a sample of mapped pieces, before any gold file changes.

## Never
Commit the ledger (it holds his words). Quote him. Drop an idea as small talk.
