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

## State of the locked video (-FRuDd_oXz4), updated 2026-12-15 11:25 PM CT — DONE as far as it can go
- **279 of 283 countable ideas said (98.6%).** Blocked, reasons given to David: #85/#86 (f4 not on that board, engine does not bear it out), #194 (needs a deep read of …Bf5 bxc3 …Bxc2 f3 …h5 Kf2), #195 (board not confirmed; …Rae8 illegal there).
- **The mirror key decides on a mirrored video** (`mirrorKey.ts`, env `DANYA_MIRROR_KEY`): at the composer (handover + after its re-admission passes, by fact id) and at the moment door (`coachDecider.decide` step 0). A fact matches in either register ("You play X — it" = "You played X — it" = "Your X") and without its standing tail.
- **Final pass with the key** (`audit-reports/mirror/final-*--FRuDd_oXz4.*`, measure `scripts/danya-gold/key-measure.py`): 136 of his sentences said over 85 moves, **0 extras**; every keyed game-board idea said (#8 #12 #293 need the try reads). Marks: every named move arrowed, every named square lit; the 53 "highlight-unnamed" are described squares, LIT by David's rule (21:30: "described squares should be highlighted").
- Builds today after the Opus switch: builders 10 (arrows/lines), 11 (Review's record reads the swapped order — one extra engine search per move past book; squareReads reads the engine line), 12 (alternatives' arrows, lines across sentences, harmlessWeakPawns split); coordinator: stock-phrase key by wording, `pawn-job` fundamental (#15), lit squares cut with trimmed words.
- **Open for the gates:** `marksSweep.gate` reads static arrows only (now 381 "unarrowed" that are drawn as lines) — needs to read `marks.lines`; `segmentNamedArrows` has no production caller (wire or delete, G8.5); Learn's `withNamedMarks` still flattens lines; `CoachGameReview` Play-line button offers the raw spoken line.
- **Next: video 2 = 6si_sctYAS0** (map done in wt-map3, branch danya-map3: 148 mapped, 21 set aside; three items for David: #118 implied moves, which pin at #70, #152 "extra pawn"). Bench r1. 358seoKegqA moved back in the order (no screen boards).
- Parked idea (README): his example game → the student's own recent game with the same motif (largest swing), in Review behind a button.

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
