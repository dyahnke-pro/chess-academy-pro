# Builder rules (Danya voice build, locked video -FRuDd_oXz4) — read all before touching code

WHAT YOU ARE DOING: each row in your work list is one idea GM Naroditsky teaches at one board in this video. The app must compute that idea FROM THE BOARD (chess.js + the stored engine reads) and say it, in our own words, through the existing computers and the one renderer (`src/services/teachingSentence.ts`). Row fields: `id`, `ply`, `board` (fen, move, line), `gist` (our paraphrase of his idea), `verdict` (no-why = we say the idea but not his reason; missing = not said), maybe `coach` (what we say now) and notes.

HARD RULES
- Root cause only. Fix the computer that should produce the fact, so every board like it gets it. Never special-case one board or one fen. Never loosen an existing check. Never edit an existing test to make it pass.
- No computer may read his words or any of these files: map/gold/probe/mirror/work-list/transcript files. Facts come from the board and engine reads only.
- Truth: every new sentence must be TRUE. A claim that a move fails/wins needs the engine and the WHOLE line, not one ply. If the engine does not bear the idea out, say the corrected true version (David: "I will want the ideas said, just with correct statements").
- Before you log a row FIXED, check the new sentence on other real boards for falseness: a quick sample over the bench reads (data/danya-build-benchmark-r3) — one pass, not exhaustive.
- New function inputs are REQUIRED (no optional `?` for new inputs) so callers must answer.
- Do NOT edit: src/services/thoughtComposer.ts, coachDecider.ts, hisVoice.ts, danyaIdeas.ts, reviewSegmentSteps*, src/test/danyaFactsOn.ts. If a row needs one of them, log it as BLOCKED with the reason and move on.
- Never quote Naroditsky 6+ words in code, tests, comments, commits or logs. Never touch the held-out videos KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek.
- Sentence standard: verdict first, then the reason and the catch. "you/your" = the student (White in this video), "they/their" = the opponent, never "we". No move-number prefixes ("Nc3", not "2.Nc3"). One idea a sentence. Name the piece and square.
- Every run of a recorder/probe: env `DANYA_FACTS_DIR=/home/claude/wt-r1/data/danya-build-benchmark-r3 DANYA_RAW_FIRING=1 NODE_OPTIONS=--max-old-space-size=1200`. Two CPU cores are shared by three builders: at most ONE node process of yours at a time, and never `npm run typecheck`, never full vitest — run only the test files you touched (`npx vitest run <files>`). The coordinator runs typecheck at the merge.
- Probe one board: `npx tsx scripts/danya-gold/probe-try.ts "<fen>" <san,san,...> w [regex]` (seat is `w` or `b`). A recorder job left running when your turn ends is killed; keep each run under 10 minutes in the foreground.
- A test per fix on the row's board (fen in the test) plus a control board where the sentence must NOT fire.
- After EACH row: append one line to your progress log: `HH:MM #id cause: <one line> | FIXED|CORRECTED|ALREADY|BLOCKED | <computer> | <the new sentence>` (use `date -u +%H:%M`), then `git add` the touched source/test files (never `git add -A`, never the whole audit-reports folder; add the log with `git add -f <logfile>`), commit, and `git push origin HEAD`.
- Order: cheapest rows first. Do not spend more than ~20 minutes on one row; log BLOCKED with what you found and go on.
- STOP TIME: as given in your task (check `date -u`). At the stop time finish the row in hand, commit, push, and reply with a short list: each row id and its status.

## New computer when a change would break something (David 2026-12-16 5:20 PM CT)
If changing an existing computer to make a new row speak would break what it already says
(a regression on any finished video, a false sentence, or a lost idea), do NOT bend it:
build a new computer for the new case and leave the old one as it was. Same kind of fact
and nothing breaks → improve the old one. Never glue a second idea into an old sentence.
