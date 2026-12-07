# Transcript gold — one Naroditsky speedrun game

> **Standard (2026-12-07):** gold is built and checked WORD BY WORD with the ledger — see WORDBYWORD.md. A moment-by-moment pass is not enough.

Goal: list every chess IDEA he states, at the exact board he says it on, and whether our app computes / says it.

Input: /tmp/tgold/input/<VIDEO>.json
- `moments`: his video, beat by beat: `ply`, `t` (seconds), `fen` (board on screen, authoritative), `line` (moves played at that beat), `said` (raw auto-captions).
- `notes`: our app's lesson for the moves of the game: `san` (move played), `fenBefore`/`fenAfter`, and `computed` = every fact our computers produced for that move (`computer`, `text`, `said` = whether the lesson actually speaks it).

Do (read the WHOLE transcript, with each board, like watching the video):
1. For every moment, write the ideas he states about that position in YOUR OWN SHORT WORDS (never copy his sentences; ≤15 words each). One idea = one chess claim (a threat, a plan, why a move, why not another move, a weakness, the opening's name, a trap, "this decision doesn't matter", etc.). Skip chatter, greetings, opponent names, clock talk. Mark ideas about a hypothetical line (`try`) vs the board (`board`). Verify each idea against the FEN with python-chess or chess.js if unsure (pip/npm available).
2. Give each idea a `kind` from: opening-name, move-purpose, threat-made, threat-answered, tactic-found, tactic-missed, why-not-move, plan, plan-change, weakness, piece-square (good/bad square, outpost, reroute), trade, pawn-break, king-safety, decision-weight, evaluation, endgame-technique, other.
3. Match each idea to the note whose move it is about (by board: `fenBefore` or `fenAfter` equal in piece placement to the moment's `fen`, or the nearest move). Then fill `computedBy`: the computer names in that note's `computed` whose text carries the same idea (same claim, not just same squares); empty if none. `ourLineSaid`: true if one of those has `said: true`.
4. Be strict and honest. A fact that is true but is a different claim does not match.

Output: write /tmp/tgold/out/<VIDEO>.json (create it as you go, update after every ~10 moments so nothing is lost):
{"video": "...", "ideas": [{"t": 123.4, "fen": "...", "noteId": "vc-...|null", "san": "...", "idea": "...", "kind": "...", "about": "board|try", "computedBy": [], "ourLineSaid": false}], "summary": {"ideas": N, "computed": N, "said": N, "missingByKind": {"kind": N}}}

Rules: never quote his words in the output; never commit or copy the transcript anywhere else; work only in /tmp/tgold. Finish with a 5-line report: ideas found, computed, said, top 3 missing kinds with one example each.
