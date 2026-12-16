# Session 2 — mirror video 4 (26ZXZEiudhA) end to end

David 12-16 11:06 CT: a second session may run to speed things up. Session 1 (coordinator) owns videos 1–3 and every merge into `danya-merge-all`. **Session 2 owns video 4 only.** Read docs/danya-build/README.md "THE PLAN" first; every rule there holds (nothing to main; never quote Danya 6+ words; held-out videos KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek never touched; root-cause fixes; never git stash; update the README on every rule change).

## Setup
- Clone, check out branch `danya-build-r1` (session 1 pushes it), create `danya-v4` from it. `npm ci`. Stockfish at /usr/games/stockfish (install `stockfish` if missing).
- Bench: data/danya-build-benchmark-r1 (game 0 = SenseiDanya White vs CrackrazorATM, game 1 = chess.com 6017411483, Modern, student Black; `studentSeat` per game in clocks.json; seats.json gives game 0's seat w — add `"26ZXZEiudhA":"w"` if missing).
- Map: audit-reports/mirror/map--26ZXZEiudhA.json (194 records, 175 mapped, 19 set aside; `board.game` says which game) + summary.

## Loop (same as videos 2 and 3)
1. **Record** (DANYA_RAW_FIRING=1 DANYA_FACTS_DIR=data/danya-build-benchmark-r1):
   game walk `DANYA_NO_TRIES=1 npx tsx scripts/danya-gold/walk-dump.ts 26ZXZEiudhA <out> <plies>` (walks both games; ply numbers restart per game, rows carry `game`); line jobs `node scripts/danya-gold/make-line-jobs.mjs <map> <jobs>` then `walk-lines.ts <jobs> <out> w 0/1` (and `b` for game-1 lines — check the script's seat argument); tries `probe-map.ts <map> <out> w|b`. "no read" errors → `BENCH=<bench> python3 -I scripts/danya-gold/extra-reads.py tries <fens.json>` then re-probe.
2. **Judge** with docs/judge-brief-template.md (swap in video 4's names): every idea → whole / corrected / no-why / missing / needs-correction; coach.text copied word for word from a recording; doubtful chess checked with Stockfish depth 18. Said % = (whole+corrected)/counted.
3. **Build**: up to 3 builders, rules in docs/builder-rules.md; false sentences first. Never edit thoughtComposer.ts, coachDecider.ts, hisVoice.ts, danyaIdeas.ts, reviewSegmentSteps*, src/test/danyaFactsOn.ts.
4. **Regression before handing back**: videos 1–3 must not lose a said sentence. Video 1: key-on walk (bench r3, DANYA_MIRROR_KEY=audit-reports/mirror/mirror-key--FRuDd_oXz4.json) measured with `python3 scripts/danya-gold/key-measure.py <walk files>` — target his 136, extra 0. Videos 2–3: compare said/all against their latest recordings.
5. **Hand back** to session 1: push `danya-v4`, write audit-reports/mirror/progress-v4.txt (score, open rows, every shared computer touched). Session 1 merges.

## Report to David
Every step lands → one short message (Central time from the machine clock: `TZ=America/Chicago date`).
