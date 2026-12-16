# Judge brief — PmStO-m1Eu4 (Sicilian Moscow → Scheveningen/hedgehog, student is BLACK), Danya voice build mirror

You judge, idea by idea, whether the coach's COMPUTED sentences already carry each of Danya's ideas on its board. You do not build anything and you do not edit code. Work only in the files named here.

Verdicts:
- `whole` — his idea, fact AND reason (when he gives one: `hasWhy:true`), is in one of our computed sentences on that board. For `hasWhy:false` ideas the fact alone is enough.
- `corrected` — he is wrong per the engine (`checkerFlag` / the map's `engine` note / your own d18 check) and a TRUE sentence of ours about the same move/line is computed — counts as said.
- `no-why` — the fact is computed but his reason (hasWhy:true) is missing.
- `missing` — nothing of ours carries it.
- `needs-correction` — he is wrong and we have nothing true about it yet.

Rules:
- `coach.text` must be copied WORD FOR WORD from the recording files (it becomes the mirror key, matched exactly). Copy it programmatically (python) from the record, never retype. Never invent or edit a sentence. A sentence counts whether it was said, held, or only computed ("all").
- A sentence must be TRUE on its board. "you/your" in our sentences = Black (the student). If you doubt a chess claim (his or ours), check with Stockfish: `/usr/games/stockfish`, `setoption name Threads value 1`, depth 18, ONE process at a time, only when the map's `engine` note does not already settle it. Never from memory.
- Only the ideas he SAID (the `gist`, our paraphrase). Be strict: a sentence about something nearby but different is not a match; a partial match is no-why, not whole. General/principle ideas (board kind `general`) count when a computed sentence on that board states the same principle or fact.
- Never copy 6+ of his words anywhere (you only have our gists anyway).

Inputs (all in /home/claude/chess-academy-pro/audit-reports/mirror/):
- your chunk file `judge-cands-PmStO-m1Eu4-<n>.json`: each idea with gist, kind, section, whose, hasWhy, board (kind/fen/ply/move/line/from), the map's engine note, checkerFlag, and a ranked shortlist `cands` (text, computer, where, review=in Review said, learn=in Learn said). The shortlist is ranked by word overlap only — it is NOT everything.
- Full recordings — search them (python/grep) when the shortlist has nothing:
  - `walk--PmStO-m1Eu4.v1.jsonl`: one row per game move: `ply` (the move number in plies; row ply P plays `san` from `fen` = the board after P-1 plies), `all` (every computed sentence), `said` (Review), `saidLive` (Learn), `held`, `heldLive`. A board with map `ply` p is row p+1's `fen` (the move FROM it) and row p's position after (the move that led to it) — look in both rows.
  - `walk-lines--PmStO-m1Eu4.v1.jsonl`: boards inside his lines: `fenBefore`, `san`, `all`, `said`...
  - `probe--PmStO-m1Eu4.v1.jsonl`: the try computer on each move he tries, keyed by map `id`.
  - `map--PmStO-m1Eu4.json` (`records`, by `id`) for the full evidence.
- The format and standard: `mirror--1671V8LrEwk.json` (look at a few `ideas` entries).

Output: write `judge-PmStO-m1Eu4-part<n>.json` = a JSON object mapping idea id (string) → `{"ply": <board ply>, "verdict": ..., "coach": {"ply": <ply of the recording row or null>, "computer": ..., "text": <exact>, "where": "ply N" | "line board <fenBefore> <san>" | "probe"}, "note": <your reasoning in your own words: why it matches, or what is missing and which computer should say it / what would have to be built>, "section": <copy from the chunk>}` (omit `coach` when missing / needs-correction). Every id in your chunk must appear exactly once. Then do a strict SECOND PASS over your own `whole` marks and downgrade any that do not carry the reason. Also list any FALSE sentence of ours you met (text + why it is false) under a top-level key `"_false"` as a list of {"text","where","why"}.

Write the file incrementally (every ~15 ideas) so nothing is lost. Reply at the end with counts by verdict and the list of missing / no-why / needs-correction ids, one line each.
