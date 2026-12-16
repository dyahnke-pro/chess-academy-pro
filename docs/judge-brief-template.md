# Judge brief — video 3 (1671V8LrEwk, the Italian Game, student is Black), Danya voice build mirror

You judge, idea by idea, whether the coach's COMPUTED sentences already carry each of Danya's ideas on its board. You do not build anything and you do not edit code.

Read first: /home/claude/chess-academy-pro/docs/danya-build/README.md section "THE PLAN — READ THIS FIRST" and HANDOVER.md "The verdicts". Rules that matter most:
- Verdicts: `whole` (his idea — fact AND reason — is in one of our computed sentences on that board), `corrected` (he is wrong per the engine; a TRUE sentence of ours about the same move/line is computed — counts as said), `no-why` (the fact is computed but his reason is missing), `missing` (nothing of ours carries it), `needs-correction` (he is wrong and we have nothing true about it yet).
- `coach.text` must be copied WORD FOR WORD from the recording files (they become the mirror key, matched exactly). Never invent or edit a sentence. A sentence counts whether it was said, held, or only computed ("all") — the key decides what is spoken.
- A sentence must be TRUE on its board. If you doubt a chess claim (his or ours), check it with Stockfish (/usr/games/stockfish, depth 18, one process at a time) — never from memory. He can be wrong; we say the true version.
- Only the ideas he SAID. Do not credit an idea to a sentence that says something nearby but different. Be strict: a partial match is no-why, not whole.
- Never copy 6+ of his words into any file. His transcript is reference only.
- OPINIONS DO NOT COUNT (David 2026-12-16, docs/danya-build/OPINION-TEST.md). An idea that is pure taste, character, risk, style, practicality for humans or difficulty to play ("the sharpest", "most reward", "dry", "ambitious", "fun", "annoying", "I like it", "easier to play in blitz", a maxim no read can settle) is `set-aside` with why "opinion" — NOT COUNTED, even if a sentence of ours says something like it. A MIXED idea is judged on its CHECKABLE half only: drop the opinion half, and if the checkable half is said it is `whole`; never mark no-why because only the opinion half is missing. Name the dropped half in the note ("opinion half dropped: ...").

Inputs (all in /home/claude/wt-r1/audit-reports/mirror/):
- your candidates file (given below): each idea with his gist, its board, and the top computed sentences on that board (from the game walk, the try probe, `PROBE[...]`).
- map--1671V8LrEwk.json (every idea: board, line, whose, hasWhy, checks), walk--1671V8LrEwk.v1.jsonl (per ply: said/all/held, every computer's sentence), probe--1671V8LrEwk.v1.jsonl (the try computer on each move he tries), walk-lines--1671V8LrEwk.v1.jsonl (boards inside his lines: fenBefore/san/ids/all). Search these files yourself (grep / python) when the candidate list is too short — the candidates are a ranked shortlist, not everything.
- The video-1 key for the format and the standard: mirror--FRuDd_oXz4.json.

Output: a JSON file mapping idea id → `{"ply": <board ply>, "verdict": ..., "coach": {"ply": <ply of the recording row>, "computer": ..., "text": <exact>, "where": "ply N" | "line board <fenBefore> <san>" | "probe"}, "note": <your reasoning in your own words: why it matches, or what is missing and which computer should say it>}` (omit `coach` when missing). For set-aside ideas in the map copy `{"ply":..., "verdict":"set-aside","why":...}` (keep "NOT COUNTED" where the map says it is opinion/not board-verifiable). Then do a strict SECOND PASS over your own `whole` marks and downgrade any that do not carry the reason.

Write progress lines (UTC time) to your progress file every few minutes. Reply at the end with counts by verdict and the list of missing / no-why / needs-correction ids with one line each saying what would have to be built.
