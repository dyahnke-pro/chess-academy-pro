# V6B builder brief — video 6 (PmStO-m1Eu4, Sicilian, student BLACK, bench r8)

Read first, in full: `docs/builder-rules.md` (every HARD RULE holds) and
`docs/danya-build/OPINION-TEST.md`. This brief only says what is different for video 6.

## Your setup
- Your worktree and branch are given in your task. Push ONLY your branch
  (`git push --no-verify origin HEAD:<your branch>` — the pre-push hook runs an 11-minute
  ship-check; the build rules say no gate suites while building). Never push to main,
  never `git stash`, never `git add -A`.
- Bench: `data/danya-build-benchmark-r8` (seat `b`: you/your = Black, they/their = White).
  It now holds depth-20 reads of every game board and line board (reads-extra.jsonl).
- Env for every run: `DANYA_FACTS_DIR=data/danya-build-benchmark-r8 DANYA_RAW_FIRING=1
  NODE_OPTIONS=--max-old-space-size=1500` (paths relative to your worktree).
- CPU: 2 cores shared by two builders and the coordinator. At most ONE node process of
  yours at a time. **Every node start costs ~6 minutes of loading**, so BATCH: fix
  several rows, then walk all their plies in one run:
  `DANYA_NO_TRIES=1 npx tsx scripts/danya-gold/walk-dump.ts PmStO-m1Eu4 <out> <ply,ply,...>`
  (run it in the background, `> log 2>&1 &`, and poll; a foreground command dies at 2 min).
  Tries: `npx tsx scripts/danya-gold/probe-try.ts "<fen>" <san,...> b [regex]` (also a
  ~6 min start). Line boards: `scripts/danya-gold/walk-lines.ts` with
  `audit-reports/mirror/line-jobs--PmStO-m1Eu4.json`.
- Stockfish for truth checks: `/usr/games/stockfish` (python-chess is installed), depth 18.
- Tests: `npx vitest run <the test files you touched>` only. Never typecheck, never full vitest.

## Inputs
- Your rows: `audit-reports/mirror/worklist-v6b-<A|B>.json` — `gist` (his idea, our
  words), `note` (the judge: what we say now, what is missing), `verdict` (after the
  opinion test: an opinion half is already dropped — `opinionHalfDropped` — never build it),
  `fen`/`ply`/`line` (the board), `engine` (d18 on that board).
- Current coach text, with the deep reads: `audit-reports/mirror/walk--PmStO-m1Eu4.v1b.jsonl`
  (one row a ply: `said` = Review, `saidLive` = Learn, `all` = every computed fact, `held`).
  First-run line boards and tries: `walk-lines--PmStO-m1Eu4.v1.jsonl`, `probe--PmStO-m1Eu4.v1.jsonl`.
- False sentences of the first run (builder A only): `audit-reports/mirror/false-v6b.json`.

## What counts
A row is FIXED when the walk (or line walk / probe) on that board now produces a TRUE
sentence with the checkable half of his idea — said on its surface (play rows: Learn
`saidLive`; review rows: Review `said`) or at least computed in `all` (say which). A row
whose idea is false on the d18/d20 read is CORRECTED with the true statement. Never build
an opinion half. Never quote him. Never special-case a board.

## Order
False sentences first (builder A), then the cheapest rows. ~20 minutes a row at most,
then BLOCKED with what you found. A row that needs thoughtComposer.ts / coachDecider.ts /
hisVoice.ts / danyaIdeas.ts / reviewSegmentSteps* / src/test/danyaFactsOn.ts: write the
EXACT patch (file, old text, new text, why) into your progress log and mark it
BLOCKED-PATCH.

## Log
After each row (or false sentence, written `F<n>`), one line in
`audit-reports/mirror/progress-v6b-<A|B>.txt`:
`<Central time, TZ=America/Chicago date '+%-I:%M %p'> #id cause: … | FIXED|CORRECTED|ALREADY|BLOCKED|BLOCKED-PATCH | <computer> | <the new sentence>`
then commit (touched source + tests + `git add -f` the log) and push your branch.

## Regression (before you finish)
Videos 1–3 must not lose a said sentence or gain a false one. Every change must keep the
touched computers' existing tests green (a test that failed before your change: say so,
do not edit it). Prefer narrow changes: a new fact kind or a new computer over widening an
old one (builder-rules "New computer when a change would break something"). The
coordinator runs the full key-on regression of video 1 and the no-key plies of videos
2–3 after the merge; anything that regresses there is reverted.
