# V6B re-judge — video 6 (PmStO-m1Eu4), second run

You are the judge of the second run. Read `docs/danya-build/OPINION-TEST.md` first.
Never quote Naroditsky 6+ words. Never touch the held-out videos.

## Inputs (all under audit-reports/mirror/)
- First run: `judge-PmStO-m1Eu4-v1.json` (verdict + note per idea id),
  `mirror--PmStO-m1Eu4.json` (the coach text the first judge matched, per id),
  `map--PmStO-m1Eu4.json` (`records`: gist = his idea in our words, board, section),
  `opinion-PmStO-m1Eu4.json` (class checkable | mixed | opinion; `half_dropped` = the
  opinion half to ignore).
- Second-run recordings: game `walk--PmStO-m1Eu4.v3.jsonl` (per ply: `all` every computed
  fact, `said` Review, `saidLive` Learn), lines `walk-lines--PmStO-m1Eu4.v3.jsonl`, tries
  `probe--PmStO-m1Eu4.v2.jsonl`.
- What the builders say they fixed: `progress-v6b-A.txt`, `progress-v6b-B.txt`,
  `progress-v6b.txt` (each row id: status, the computer, the new sentence).

## What to judge (skip everything else — it carries over unchanged)
Work only on ids where `opinion` class is NOT `opinion`, and either:
1. **OPEN**: the opinion file's `new_verdict` is no-why / missing / needs-correction; or
2. **LOST**: the `new_verdict` is whole / corrected, but the mirror's `coach.text` no longer
   appears (exact substring, or its first 80 characters) anywhere in the v3 / lines-v3 /
   probe-v2 recordings. Write `scripts`-free: a python one-off is fine to find them.

For each such id, search the second-run recording at that board (game ply, line board, or
probe row) for a sentence that carries the CHECKABLE half of his idea (the gist minus
`half_dropped`). Verdicts, exactly the first judge's scale:
- `whole` — a sentence states the idea and its reason (computed in `all` counts; say whether
  it is said on its own surface: play → `saidLive`, review → `said`).
- `corrected` — his idea is false on the engine and we state the true version.
- `no-why` — the idea, not its reason. `missing` — not there. `needs-correction` — we say a
  false version.
Check doubtful chess with Stockfish (`/usr/games/stockfish`, python-chess installed,
depth 18). A sentence that is false on the engine never counts as said.

## Output
`audit-reports/mirror/judge-PmStO-m1Eu4-v2.json`: same shape as v1 — `{video, note, ideas:
{id: {ply, verdict, note, section, coach: {computer, text, where, saidOnSurface}}}, _false}`.
Copy every untouched id from v1 with its v1 verdict BUT set it to the opinion file's
`new_verdict` (that is the verdict after the opinion halves were dropped) and keep v1's
note. For each judged id write the new verdict, one-line note starting `[v2]`, and the
exact coach text copied from the recording. `_false`: every sentence you found false in
the second-run recordings at the boards you judged (text, where, why with the d18 numbers).

Write progress to `audit-reports/mirror/judge-PmStO-m1Eu4-v2.progress.txt` every ~15 ids
(Central time), commit with `git add -f` and `git commit --no-verify`, push with
`git push --no-verify origin HEAD:danya-v6b`. One python/stockfish process at a time.
