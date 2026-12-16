# Cloud session: first run + judge of one mirrored video

Read docs/danya-build/README.md "THE PLAN" and docs/builder-rules.md first. Rules hold: nothing to main; never git stash; never quote Danya 6+ words; held-out videos KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek never touched; do not edit thoughtComposer.ts, coachDecider.ts, hisVoice.ts, danyaIdeas.ts, reviewSegmentSteps*, src/test/danyaFactsOn.ts. Session 1 merges everything.

Setup: check out `danya-build-r1`, make your branch (named in your prompt), `npm ci`; install stockfish if `/usr/games/stockfish` is missing.

Steps for video V (bench B, seat S — from your prompt; map audit-reports/mirror/map--V.json, every record has `section` play|review):
1. Record (DANYA_RAW_FIRING=1 DANYA_FACTS_DIR=data/danya-build-benchmark-B):
   - game: `DANYA_NO_TRIES=1 npx tsx scripts/danya-gold/walk-dump.ts V audit-reports/mirror/walk--V.v1.jsonl <all plies, comma list>` (rows: said = Review, saidLive = Learn, held, heldLive, all)
   - lines: `node scripts/danya-gold/make-line-jobs.mjs <map> audit-reports/mirror/line-jobs--V.json` then `npx tsx scripts/danya-gold/walk-lines.ts <jobs> audit-reports/mirror/walk-lines--V.v1.jsonl S 0/1`
   - tries: `npx tsx scripts/danya-gold/probe-map.ts <map> audit-reports/mirror/probe--V.v1.jsonl S`; any "no read" → collect those boards' FENs from the map into a json list, `BENCH=$PWD/data/danya-build-benchmark-B python3 -I scripts/danya-gold/extra-reads.py tries <fens.json>`, re-probe.
2. Judge with docs/judge-brief-template.md (swap in V's names): every mapped idea → whole / corrected / no-why / missing / needs-correction, coach.text word for word from a recording, doubtful chess checked with Stockfish depth 18; set-asides copied; opinions are set aside and mixed ideas judged on their checkable half (docs/danya-build/OPINION-TEST.md). Keep each row's `section`. Write audit-reports/mirror/judge-V-v1.json and copy it to audit-reports/mirror/mirror--V.json as {"video","note","ideas"}.
3. Score: said % = (whole+corrected)/counted, overall and by section, with no opinion counted (classify with the opinion test into audit-reports/mirror/opinion-V.json, then `python3 scripts/danya-gold/score-no-opinion.py`); list open rows with what would have to be built; list false sentences computed. Without a key, also count each surface's said sentences that are no judged coach.text (the noise).
4. Commit with `git add -f` the files you made (audit-reports is gitignored), push your branch, and write audit-reports/mirror/progress-V.txt with the numbers and lists. Times in Central (`TZ=America/Chicago date`).
