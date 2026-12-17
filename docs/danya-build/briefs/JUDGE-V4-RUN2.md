# Second-run judge — video 4 (26ZXZEiudhA)

Same rules as docs/danya-build/briefs/JUDGE-V4.md (read it). This is the SECOND RUN: builders have changed the computers since the first run. The recordings are now `*.v2.jsonl` in audit-reports/mirror/ (walk--26ZXZEiudhA.v2.jsonl, walk-lines--26ZXZEiudhA.v2.jsonl, probe--26ZXZEiudhA.v2.jsonl). The v1 files are the first run.

Your candidates file holds, per idea, the v2 candidates AND `firstRun` (the first-run verdict, its exact sentence and the judge's note). For every counted idea:
- If the first-run verdict was whole/corrected: find the same sentence (or its extended form) in v2 and copy the v2 text WORD FOR WORD. If it no longer carries the idea, re-judge.
- If it was no-why / missing / needs-correction: a builder may have built it (the builder logs are audit-reports/mirror/builder-v4-b1.log … b4.log in the worktrees /home/claude/wt-v4b1 … wt-v4b4; same text in the merged branch). Re-judge strictly on v2: whole only if fact AND his reason are in one computed sentence on that board (or a corrected true version where he is wrong).
- Check any new sentence of ours you credit is TRUE on its board (Stockfish depth 18 at most one process, only when doubtful).
Output the same shape as the first run: {"video":"26ZXZEiudhA","part":"<part>","run":2,"ideas":{id:{ply,game,verdict,coach{ply,computer,text,where},note}}}. coach.text must be exactly in a v2 file (check by script before writing). Also list any sentence that looks FALSE in the v2 recordings on your boards.
Reply with counts by verdict, the ids still open (one line each: what is missing), and false sentences.
