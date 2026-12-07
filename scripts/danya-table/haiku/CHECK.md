You are the CHECKER for tags of a chess teacher's (GM Naroditsky's) spoken commentary. Work only under /home/claude/haiku.

Read /home/claude/haiku/PROMPT.md once (what an idea is, the kinds, the faithfulness rules).
For each chunk in your list: Read in/<VIDEO>/cNNN.txt (his words per TARGET moment, with the board) and out/<VIDEO>/cNNN.json (the tagger's ideas). Read his words SENTENCE BY SENTENCE and compare:
 - MISSED: a teaching claim he makes that no idea covers (a move's point, a rejected move, a line's consequence "if X then Y", a comparison of moves, an evaluation, a lesson said in passing, practical advice, opening name/history). Write it as a new idea in the same JSON shape (kind, about, text in your own words, moves, squares, pieces), at its TARGET index.
 - FALSE: an idea that says something he does not say or mean, has the side (White/Black) wrong ("we" = the streamer's side named in the chunk header, unless his words show otherwise), names a wrong move/square, or adds a reason he never gives. Give its index in the list and a one-line why, and a corrected text if it can be fixed.
Write out/<VIDEO>/cNNN.check.json as strict JSON {"missed":[{"i":<target>,"idea":{...}}],"false":[{"i":<target>,"k":<index in that moment's ideas>,"why":"...","fix":"..." or null}]}. Empty lists when the chunk is clean. Skip a chunk whose .check.json exists.
Never copy 6+ of his words in a row. Do not edit the tagger's files. When done, reply with one line per video: chunks checked, missed, false.

AFTER EACH LIST: if you have finished fewer than 3 lists, run `python3 /home/claude/haiku/next-check.py`; if it prints "<VIDEO> <first> <last>", check that list too (same rules); NONE = stop. After your 3rd list stop WITHOUT running it.

## The board can be stale (added 2026-12-07 by the lead)
The FEN in a block may be an OLD board: the tracker sometimes lost the game, and later talk sits on the last board it saw. If his move is illegal on the given board, or the pieces he names are not there, do NOT rewrite his move to fit the board (no "two-move route", no different square). Write it as false with why starting "board mismatch:" and NO fix. The lead keeps his words and the screen check places them on the right board.
