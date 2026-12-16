# Hand-over — Danya voice build (written 2026-12-15, for the next model)

Read in this order: (1) `README.md` section "THE PLAN — READ THIS FIRST"; (2) this file; (3) `MIRROR-ORDER.md`.

## Where everything is
- **Docs / rules:** repo `/home/claude/chess-academy-pro`, branch `claude/danya-decision-test` (README, this file, MIRROR-ORDER).
- **Code + mirror data:** worktree `/home/claude/wt-r1` (local branch `danya-merge-all`, pushed as `origin/danya-build-r1`). Builders work in `/home/claude/wt-b1`, `/home/claude/wt-b2` on their own branches and are merged into wt-r1 by the coordinator.
- **`main` copy for comparison:** `/home/claude/wt-main` (origin/main).
- **Engine reads (bench):** `wt-r1/data/danya-build-benchmark-rN/` (`reads.jsonl`, `reads-extra.jsonl`, `try-reads-extra.jsonl`, `seats.json`, `clocks.json`). The locked video is in r3; its 171 boards (game + his lines) are read at depth 20, and 9 sharp boards have depth-18 every-move reads.
- **Mirror files:** `wt-r1/audit-reports/mirror/` (git-ignored: add each file with `git add -f <file>`, never the folder — it holds a 160 MB file elsewhere under audit-reports).
  - `map-<video>.json` — every idea of his placed on its board (the mapper's output).
  - `mirror-<video>.json` — THE KEY: per idea `{ply, verdict, coach:{ply,computer,text}, note}`.
  - `walk-<video>.v3.jsonl` (game, every computer's sentence per ply), `probe-<video>.v3.jsonl` (the try computer on each move he tries), `walk-lines-<video>.v3.jsonl` (boards inside his lines), `line-jobs-<video>.json` (those boards).
  - `sheet-<video>.md` (move by move: his idea, coach sentence, mark), `playback-<video>.md` (only the keyed sentences, in his order), `replay-<video>.json` (key sentences the fresh recording no longer says word for word).
  - `work-mirror-build-*.json` — work lists handed to builders.
- His transcript is reference only, outside the repo (`/home/claude/mirror-src/<video>/`). Never commit it, never quote 6+ words.

## The verdicts
`whole` (his idea, fact and reason, is said) · `corrected` (the engine does not bear him out; a true sentence about the same move/line is said — counts as mirrored) · `no-why` (fact said, reason or part missing) · `missing` · `needs-correction` · `set-aside` (off-board: clock, people, jokes) · `wait-map`.
Count only what was read off real output. A sentence in the key must exist word for word in the latest recording (`mirror-replay.py`).

## The loop for one video (all commands from `/home/claude/wt-r1`)
Env for every run: `DANYA_FACTS_DIR=/home/claude/wt-r1/data/danya-build-benchmark-rN DANYA_RAW_FIRING=1 NODE_OPTIONS=--max-old-space-size=1200`. Two CPU cores: at most two node processes at once. A job left running when the turn ends is killed — run in the foreground in chunks under 10 minutes.
1. **Map 100%** (a mapper agent): every idea on its board or set aside.
2. **Engine reads** for boards that lack them: `BENCH=<bench> python3 -I scripts/danya-gold/extra-reads.py reads|tries <fens.json>`; deep: `python3 -I scripts/danya-gold/deep-reads.py <fens.json> <out> 20` then append to `reads-extra.jsonl`; sharp line boards: `TRY_DEPTH=18 … extra-reads.py tries`.
3. **Record:** game `DANYA_NO_TRIES=1 npx tsx scripts/danya-gold/walk-dump.ts <video> <out> <plies,…>` (about 15 s a ply; 4 chunks, 2 in parallel); tries `npx tsx scripts/danya-gold/probe-map.ts <map> <out> w|b` (SEAT IS `w` OR `b`, not "white"); line boards `DANYA_NO_TRIES=1 npx tsx scripts/danya-gold/walk-lines.ts <jobs> <out> w|b 0/1`. One try by hand: `probe-try.ts "<fen>" <san,…> w [regex]`.
4. **Judge** every idea against the recording; write the key. Then a strict second pass on your own `whole` marks.
5. **Build** what is open: builders (max 3 agents, builders only build; they misjudge the clock — give a UTC stop time and resume them with SendMessage when they stop early). Root cause only, a test per fix on the row's board plus a control.
6. **Merge → `npm run typecheck` (never bare tsc) → tests of touched modules → re-record → read every new sentence on its board → re-mark → `mirror-replay.py` → `mirror-sheet.py` + `mirror-playback.py` → push `HEAD:danya-build-r1`.**
7. Send David the sheet when it is as good as it can get.

## State of the locked video (-FRuDd_oXz4), updated 2026-12-15 4:17 PM CT (switch to Opus)
Count it yourself: `python3 -c "import json,collections;print(collections.Counter(v['verdict'] for v in json.load(open('audit-reports/mirror/mirror--FRuDd_oXz4.json'))['ideas'].values()))"` in wt-r1.
- **The measurement (David 3:32 PM):** ideas said (whole or corrected) / ideas that should be said. Opinion or non-board-verifiable ideas are `set-aside` with `NOT COUNTED` in the reason (19 rows: #11, 19, 59, 96, 121, 128, 171, 185, 204, 206, 209, 211, 219, 251, 254, 277, 314, 315, 332).
- **209 of 283 = 74%** (193 whole + 16 corrected), all confirmed word for word against the v4 recording. 74 open: 52 no-why, 21 missing, 1 wait-map (#195, 25:09: the board on screen is unknown; David was asked). David 3:42 PM: **all 74 fixed on this pass**, then video 2.
- Latest recordings: `walk--FRuDd_oXz4.v4.jsonl`, `probe--FRuDd_oXz4.v4.jsonl`, `walk-lines--FRuDd_oXz4.v4.jsonl`. wt-r1 (`danya-merge-all`, pushed as `danya-build-r1`) has builders A–D and F merged; typecheck clean.
- **Builders 9a (wt-b1, open ideas) and 9b (wt-b2, arrows/highlights) and the video-2 mapper (wt-map2, branch danya-map2, progress-map2.txt) running.** Older note: three builders running, Fable builders hit the Fable usage limit at 22:25 UTC; relaunched on Opus with rules in `/home/claude/builder-rules.md`, stop at 23:55 UTC (5:55 PM CT).** Each commits per row and logs to its progress file. When all three are done: merge into wt-r1 (tryLines.ts / teachingSentence.ts conflicts likely: keep both sides), `npm run typecheck`, tests of touched modules, re-record (v5), read every new sentence on its board, re-mark, `mirror-replay.py`, sheet + playback, push `danya-build-r1`. Whatever stays open goes to the next round of builders.
  - **E** (relaunched on Opus 22:30 UTC as agent `a0056cf4fb0d911cf`), wt-b1, branch `danya-mirror-build6-b1`, `progress-build-E.txt`, list `work-mirror-build-6-engine.json` (25 engine-corrected rows; 11 done at 22:16 UTC).
  - **G** (Opus agent `ab95d64e79aab3cbb`), wt-b2, branch `danya-mirror-build7-b2`, `progress-build-G.txt`, list `work-mirror-build-7-G.json` (34 rows; 9 done).
  - **H** (Opus agent `ab6e66473be05f14c`), wt-b4, branch `danya-mirror-build7-b4`, `progress-build-H.txt`, list `work-mirror-build-7-H.json` (12 rows: the 9 depth-20 regressions + #216, #85, #86; 8 done).
- F's work (merged, not yet recorded): #39, #306, #281, #280, #351, #228/#229, plus three for NOT COUNTED ideas (#121, #254, #332). Check ply 47 for a possible clash between "Only your queen on f3 holds h3" and F's king-guard sentence; check ply 58 that "Your attack has no way in" no longer fires before the student's forced mate.
- #12's key had carried the fork sentence of another board (the move-5 line). On #12's own line the depth-20 read has Qd4/Qf3 level and Qg4 a clear step down; H is building the true sentence. The row was wrongly counted this morning.
- Depth-20 reads silenced 9 keyed sentences with no code change: computers that stated a board fact only inside the engine's favourite line. The fix is to read the fact from the board, not the line.
- Builder C made some new inputs optional; house rule is REQUIRED. Make them required when convenient.

## Known traps (each cost time today)
- A new computer's sentence can be TRUE on its test board and false elsewhere. Read every new sentence on real boards. Three false ones were caught today (README: "A claim that something fails needs the engine, and the whole line").
- The cached walk goes stale after fixes; re-record the touched plies.
- The full walk with every-move try reads takes 9+ minutes a ply: unsolved. Use `DANYA_NO_TRIES=1` for the game and `probe-map.ts` for tries.
- The machine clock and agent clocks drift; use `date -u`.
- The his-idea gate matches a claim as a contiguous substring: add wording AFTER an existing claim.

## The switch to the next model (David 2026-12-15 1:50 PM: "I want the same work continued. Ok to keep on branch for now")
The work stays on the build branch (`danya-build-r1`) at the switch; the same work continues: finish the locked video, then the videos in `MIRROR-ORDER.md`, in order. Nothing goes to main until the gates below are met and David says.

## Gates before main (none met yet)
1. The locked video mirrored and David has the sheet.
2. `src/services/moveThoughtFacts.test.ts`: 46/46 on main, 11 fail on the build. Cause: the lesson is handed everything (bar 0). Fix: talking rules rebuilt from the keys. Plus 8 old failures (pictureLedger 4, verdictTurnGrade 2, groundedAnswer 1, planIdeas.sequence 1). No test edited to pass.
3. `npm run ship-check` READY TO PUSH. Main only when David says.

## Standing rules (short)
Nothing to main until David says · held-out videos KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek never touched · no computer reads his words · root cause, never special-case a board, never loosen a check · update the README in the same commit as a rule change · 8-minute updates while work runs · short replies, plain words, no multiple-choice cards, US Central times · ask David only what the app should DO, never how to build it.
