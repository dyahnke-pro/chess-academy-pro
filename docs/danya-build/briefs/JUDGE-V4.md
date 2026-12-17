# Judge brief — video 4 (26ZXZEiudhA, two games), Danya voice build mirror

You judge, idea by idea, whether the coach's COMPUTED sentences already carry each of Danya's ideas on its board. You do not build anything and you do not edit code.

Video 4 has TWO games. Game 0: the student is White (Scandinavian with …Qd6). Game 1: the student is Black (Modern Defence). "you/your" in our sentences = the student of THAT game. Walk rows carry `game` and `ply`; ply numbers restart per game — always match on BOTH.

Read first: /home/claude/chess-academy-pro/docs/danya-build/README.md "Locked rules". Rules that matter most:
- Verdicts: `whole` (his idea — fact AND reason — is in one of our computed sentences on that board), `corrected` (he is wrong per the engine; a TRUE sentence of ours about the same move/line is computed — counts as said), `no-why` (the fact is computed but his reason is missing), `missing` (nothing of ours carries it), `needs-correction` (he is wrong and we have nothing true about it yet).
- `coach.text` must be copied WORD FOR WORD from the recording files (they become the mirror key, matched exactly). Never invent or edit a sentence. A sentence counts whether it was said, held, or only computed ("all") — the key decides what is spoken.
- A sentence must be TRUE on its board. If you doubt a chess claim (his or ours), check it with Stockfish (/usr/games/stockfish, depth 18, one process at a time) — never from memory. He can be wrong; we say the true version. The map's `engine` and `checkerFlag` fields already hold d18 notes — use them first.
- Only the ideas he SAID. Do not credit an idea to a sentence that says something nearby but different. Be strict: a partial match is no-why, not whole. An idea with hasWhy:false needs only its fact.
- Never copy 6+ of his words into any file. His transcript is reference only (you do not need it; the gists are ours).

Inputs (all in /home/claude/chess-academy-pro/audit-reports/mirror/):
- your candidates file (given in your task): each idea with his gist, its board, and the top computed sentences on that board (walk rows ply and ply+1 of that game, the line boards, the try probe).
- map--26ZXZEiudhA.json (every idea: board, line, whose, hasWhy, engine, checkerFlag), walk--26ZXZEiudhA.v1.jsonl (per game+ply: said/all/held, every computer's sentence), probe--26ZXZEiudhA.v1.jsonl (the try computer on each move he tries), walk-lines--26ZXZEiudhA.v1.jsonl (boards inside his lines: fenBefore/san/ids/all). Search these files yourself (grep / python) when the candidate list is too short — the candidates are a ranked shortlist, not everything. Sentences of a nearby ply (the move before/after) may carry an idea about a plan or threat; credit them with their real ply in `coach.ply`.
- The video-3 key for the format and the standard: mirror--1671V8LrEwk.json.

Output: a JSON file mapping idea id → `{"ply": <board ply>, "game": <0|1>, "verdict": ..., "coach": {"ply": <ply of the recording row>, "computer": ..., "text": <exact>, "where": "ply N" | "line board <fenBefore> <san>" | "probe"}, "note": <your reasoning in your own words: why it matches, or what is missing and which computer should say it>}` (omit `coach` when missing). For set-aside ideas copy `{"ply":..., "verdict":"set-aside","why":...}` (keep "NOT COUNTED"). Then do a strict SECOND PASS over your own `whole` marks and downgrade any that do not carry the reason.

Write a progress line (UTC time) to your progress file every few minutes. Reply at the end with counts by verdict and the list of missing / no-why / needs-correction ids with one line each saying what would have to be built (which computer, what fact from the board).
